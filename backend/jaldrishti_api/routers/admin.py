"""Administration. Every route here requires the admin role, and every change is written to the audit log."""

from __future__ import annotations

import json
import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Query, Request
from sqlalchemy import func, or_, select, text, update
from sqlalchemy.orm import selectinload

from jaldrishti_api import security
from jaldrishti_api.deps import AdminCaller, Db, Paging, audit, paginate
from jaldrishti_api.errors import ApiError, not_found
from jaldrishti_api.models import (
    Alert,
    AuditLog,
    Borewell,
    GeologicalRecord,
    GroundwaterPrediction,
    PredictionModel,
    User,
    UserSession,
)
from jaldrishti_api.routers.borewells import open_rules_by_borewell
from jaldrishti_api.schemas import AdminUserUpdateIn, GeologyImportIn
from jaldrishti_api.serializers import borewell_out, model_out, prediction_out, user_out
from jaldrishti_ml.data.sources import sources_for_status

router = APIRouter(prefix="/api/admin", tags=["administration"])

Search = Annotated[str | None, Query(max_length=120, description="Text to search for")]


def _like(value: str) -> str:
    escaped = value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped.lower()}%"


# ---------------------------------------------------------------------- summary


@router.get("/summary")
def summary(caller: AdminCaller, db: Db) -> dict:
    """Headline counts for the admin home page."""
    users, active_users, admins = db.execute(
        select(func.count(), func.count().filter(User.is_active), func.count().filter(User.role == "admin"))
    ).one()
    open_alerts, serious = db.execute(
        select(func.count(), func.count().filter(Alert.severity == "danger")).where(Alert.resolved_on.is_(None))
    ).one()
    predictions, declined = db.execute(
        select(func.count(), func.count().filter(GroundwaterPrediction.status != "ok"))
    ).one()
    return {
        "users": {"total": users, "active": active_users, "admins": admins},
        "borewells": db.scalar(select(func.count()).select_from(Borewell)),
        "alerts": {"open": open_alerts, "serious": serious},
        "predictions": {"total": predictions, "declined": declined},
        "geological_records": db.scalar(select(func.count()).select_from(GeologicalRecord)),
    }


# ------------------------------------------------------------------------ users


@router.get("/users")
def list_users(caller: AdminCaller, db: Db, page: Paging, q: Search = None) -> dict:
    borewells = select(Borewell.user_id, func.count().label("n")).group_by(Borewell.user_id).subquery()
    statement = select(User, func.coalesce(borewells.c.n, 0)).outerjoin(borewells, borewells.c.user_id == User.id)
    if q:
        statement = statement.where(or_(func.lower(User.email).like(_like(q)), func.lower(User.full_name).like(_like(q))))
    statement = statement.order_by(User.created_at.desc())
    return paginate(db, statement, page, lambda row: {**user_out(row[0]), "borewell_count": row[1]}, scalars=False)


@router.patch("/users/{user_id}")
def update_user(request: Request, user_id: uuid.UUID, body: AdminUserUpdateIn, caller: AdminCaller, db: Db) -> dict:
    """Activate or deactivate an account, or change its role."""
    user = db.get(User, user_id)
    if user is None:
        raise not_found("User")
    changes = body.model_dump(exclude_unset=True, exclude_none=True)
    if user.id == caller.user.id and (changes.get("is_active") is False or changes.get("role") == "farmer"):
        raise ApiError(400, "You cannot deactivate or demote your own account.", "self_change")

    if "is_active" in changes:
        user.is_active = changes["is_active"]
        if not user.is_active:
            # A deactivated user is signed out everywhere at once.
            db.execute(
                update(UserSession)
                .where(UserSession.user_id == user.id, UserSession.revoked_at.is_(None))
                .values(revoked_at=security.now())
            )
    if "role" in changes:
        user.role = changes["role"]
    audit(db, "admin.user_updated", actor=caller.user, entity_type="user", entity_id=user.id, detail=changes, request=request)
    db.flush()
    return user_out(user)


# -------------------------------------------------------------------- borewells


@router.get("/borewells")
def list_all_borewells(request: Request, caller: AdminCaller, db: Db, page: Paging, q: Search = None) -> dict:
    """Every registered borewell, with its owner. Viewing this list is itself recorded."""
    statement = select(Borewell, User.email, User.full_name).join(User, User.id == Borewell.user_id).options(selectinload(Borewell.readings))
    if q:
        pattern = _like(q)
        statement = statement.where(
            or_(func.lower(Borewell.name).like(pattern), func.lower(Borewell.code).like(pattern), func.lower(User.email).like(pattern))
        )
    statement = statement.order_by(Borewell.created_at.desc())
    audit(db, "admin.borewells_viewed", actor=caller.user, detail={"page": page.page, "q": q}, request=request)

    rule_cache: dict[uuid.UUID, dict] = {}

    def serialize(row) -> dict:
        borewell, email, name = row
        if borewell.user_id not in rule_cache:
            rule_cache[borewell.user_id] = open_rules_by_borewell(db, borewell.user_id)
        return {
            **borewell_out(borewell, rule_cache[borewell.user_id].get(borewell.id, [])),
            "owner": {"id": str(borewell.user_id), "email": email, "full_name": name},
        }

    return paginate(db, statement, page, serialize, scalars=False)


@router.delete("/borewells/{borewell_id}", status_code=204)
def delete_any_borewell(request: Request, borewell_id: uuid.UUID, caller: AdminCaller, db: Db) -> None:
    borewell = db.get(Borewell, borewell_id)
    if borewell is None:
        raise not_found("Borewell")
    audit(
        db,
        "admin.borewell_deleted",
        actor=caller.user,
        entity_type="borewell",
        entity_id=borewell.id,
        detail={"owner_id": str(borewell.user_id), "code": borewell.code},
        request=request,
    )
    db.delete(borewell)


# ------------------------------------------------------------------ predictions


@router.get("/predictions")
def list_all_predictions(
    caller: AdminCaller,
    db: Db,
    page: Paging,
    kind: Literal["potential", "depth", "failure_risk"] | None = None,
    status: Literal["ok", "insufficient_data"] | None = None,
) -> dict:
    """Prediction history across all users, newest first."""
    statement = select(GroundwaterPrediction, User.email).outerjoin(User, User.id == GroundwaterPrediction.user_id)
    if kind:
        statement = statement.where(GroundwaterPrediction.kind == kind)
    if status:
        statement = statement.where(GroundwaterPrediction.status == status)
    statement = statement.order_by(GroundwaterPrediction.created_at.desc())
    return paginate(
        db, statement, page, lambda row: {**prediction_out(row[0], with_result=False), "user_email": row[1]}, scalars=False
    )


@router.get("/models")
def list_models(caller: AdminCaller, db: Db) -> dict:
    """Every model version on record with its evaluation, and how each is being used."""
    models = db.scalars(select(PredictionModel).order_by(PredictionModel.name, PredictionModel.trained_at.desc())).all()
    usage = {
        (name, version): {"requests": total, "answered": answered}
        for name, version, total, answered in db.execute(
            select(
                GroundwaterPrediction.model_name,
                GroundwaterPrediction.model_version,
                func.count(),
                func.count().filter(GroundwaterPrediction.status == "ok"),
            ).group_by(GroundwaterPrediction.model_name, GroundwaterPrediction.model_version)
        )
    }
    return {
        "items": [
            {**model_out(model), "usage": usage.get((model.name, model.version), {"requests": 0, "answered": 0})}
            for model in models
        ],
        "note": "Scores for a demonstration model were measured on synthetic data and say nothing about real-world accuracy.",
    }


# ----------------------------------------------------------------- data sources


@router.get("/data-sources")
def data_sources(caller: AdminCaller, db: Db) -> dict:
    """External sources and what was found about each, plus the geological datasets actually loaded."""
    loaded = db.execute(
        select(
            GeologicalRecord.source,
            GeologicalRecord.source_kind,
            func.count(),
            func.min(GeologicalRecord.created_at),
        ).group_by(GeologicalRecord.source, GeologicalRecord.source_kind)
    ).all()
    return {
        "external_sources": sources_for_status(),
        "geological_datasets": [
            {"source": source, "source_kind": kind, "records": count, "imported_at": first.isoformat()}
            for source, kind, count, first in loaded
        ],
    }


@router.post("/geological-records/import", status_code=201)
def import_geology(request: Request, body: GeologyImportIn, caller: AdminCaller, db: Db) -> dict:
    """Load a GeoJSON FeatureCollection as geological records under one named source.

    Mark it `verified` only if the data comes from an authoritative source that
    permits this use. Verified records are shown as fact and may feed predictions.
    """
    inserted = 0
    for index, feature in enumerate(body.feature_collection["features"], start=1):
        geometry = feature.get("geometry") if isinstance(feature, dict) else None
        properties = (feature.get("properties") or {}) if isinstance(feature, dict) else {}
        if not isinstance(geometry, dict) or "type" not in geometry:
            raise ApiError(422, f"Feature {index} has no geometry.")
        name = str(properties.get("name") or f"{body.source} {index}")[:160]
        try:
            with db.begin_nested():
                row = db.execute(
                    text(
                        """
                        WITH shape AS (SELECT ST_SetSRID(ST_GeomFromGeoJSON(:geometry), 4326) AS geom)
                        INSERT INTO geological_records
                            (source, source_kind, record_type, name, description, properties, geom, imported_by)
                        SELECT :source, :source_kind, :record_type, :name, :description, CAST(:properties AS jsonb), geom, :user
                        FROM shape
                        WHERE ST_IsValid(geom) AND NOT ST_IsEmpty(geom)
                          AND ST_XMin(geom) >= -180 AND ST_XMax(geom) <= 180
                          AND ST_YMin(geom) >= -90 AND ST_YMax(geom) <= 90
                        RETURNING id
                        """
                    ),
                    {
                        "geometry": json.dumps(geometry),
                        "source": body.source,
                        "source_kind": body.source_kind,
                        "record_type": body.record_type,
                        "name": name,
                        "description": properties.get("description"),
                        "properties": json.dumps({k: v for k, v in properties.items() if k not in ("name", "description")}),
                        "user": caller.user.id,
                    },
                ).first()
        except Exception as error:  # malformed GeoJSON raises inside PostGIS
            raise ApiError(422, f"Feature {index} is not valid GeoJSON geometry.") from error
        if row is None:
            raise ApiError(422, f"Feature {index} has an invalid shape or coordinates outside the valid range.")
        inserted += 1

    audit(
        db,
        "admin.geology_imported",
        actor=caller.user,
        entity_type="geological_records",
        detail={"source": body.source, "source_kind": body.source_kind, "records": inserted},
        request=request,
    )
    return {"source": body.source, "source_kind": body.source_kind, "records": inserted}


@router.delete("/geological-records")
def delete_geology(request: Request, caller: AdminCaller, db: Db, source: Annotated[str, Query(min_length=1, max_length=120)]) -> dict:
    """Remove every geological record that came from one source."""
    removed = db.query(GeologicalRecord).filter(GeologicalRecord.source == source).delete()
    if removed == 0:
        raise not_found("Geological dataset")
    audit(db, "admin.geology_deleted", actor=caller.user, detail={"source": source, "records": removed}, request=request)
    return {"source": source, "records": removed}


# -------------------------------------------------------------------- analytics


@router.get("/analytics/regions")
def regional_analytics(caller: AdminCaller, db: Db) -> dict:
    """Totals by district. Districts with fewer than three farmers are merged, so no individual can be picked out."""
    rows = db.execute(
        text(
            """
            WITH owner_district AS (
                SELECT u.id AS user_id,
                       COALESCE(NULLIF(trim(f.district), ''), 'Not given') AS district,
                       f.state
                FROM users u
                LEFT JOIN farm_locations f ON f.user_id = u.id AND f.is_primary
                WHERE u.role = 'farmer'
            ),
            latest AS (
                SELECT DISTINCT ON (m.borewell_id) m.borewell_id, m.depth_m
                FROM monitoring_records m
                WHERE m.kind = 'measured'
                ORDER BY m.borewell_id, m.recorded_on DESC
            )
            SELECT d.district,
                   max(d.state) AS state,
                   count(DISTINCT d.user_id) AS farmers,
                   count(DISTINCT b.id) AS borewells,
                   count(DISTINCT l.borewell_id) AS borewells_measured,
                   round(avg(l.depth_m)::numeric, 1) AS avg_latest_depth_m,
                   count(DISTINCT a.id) FILTER (WHERE a.severity = 'danger') AS serious_alerts,
                   count(DISTINCT a.id) FILTER (WHERE a.severity = 'warning') AS warning_alerts,
                   ST_AsGeoJSON(ST_Centroid(ST_Collect(DISTINCT b.geom::geometry)), 3) AS centre
            FROM owner_district d
            LEFT JOIN borewells b ON b.user_id = d.user_id
            LEFT JOIN latest l ON l.borewell_id = b.id
            LEFT JOIN alerts a ON a.borewell_id = b.id AND a.resolved_on IS NULL
            GROUP BY d.district
            ORDER BY borewells DESC, d.district
            """
        )
    ).mappings().all()

    regions, small = [], {"farmers": 0, "borewells": 0, "borewells_measured": 0, "serious_alerts": 0, "warning_alerts": 0}
    for row in rows:
        if row["farmers"] < 3:
            for key in small:
                small[key] += row[key]
            continue
        centre = json.loads(row["centre"]) if row["centre"] else None
        regions.append(
            {
                "district": row["district"],
                "state": row["state"],
                "farmers": row["farmers"],
                "borewells": row["borewells"],
                "borewells_measured": row["borewells_measured"],
                "avg_latest_depth_m": float(row["avg_latest_depth_m"]) if row["avg_latest_depth_m"] is not None else None,
                "serious_alerts": row["serious_alerts"],
                "warning_alerts": row["warning_alerts"],
                "centre": {"latitude": centre["coordinates"][1], "longitude": centre["coordinates"][0]} if centre else None,
            }
        )
    return {
        "regions": regions,
        "other": small if small["farmers"] else None,
        "note": "Districts with fewer than three farmers are combined under 'other' and shown without an average depth or position.",
    }


# ------------------------------------------------------------------------ audit


@router.get("/audit-logs")
def audit_logs(caller: AdminCaller, db: Db, page: Paging, action: Search = None) -> dict:
    statement = select(AuditLog)
    if action:
        statement = statement.where(AuditLog.action.like(_like(action)))
    statement = statement.order_by(AuditLog.at.desc(), AuditLog.id.desc())
    return paginate(
        db,
        statement,
        page,
        lambda log: {
            "id": log.id,
            "at": log.at.isoformat(),
            "actor_email": log.actor_email,
            "action": log.action,
            "entity_type": log.entity_type,
            "entity_id": log.entity_id,
            "detail": log.detail,
        },
    )
