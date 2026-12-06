"""Borewell registration and monitoring records. A user only ever sees and changes their own."""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import date

from fastapi import APIRouter, Query, Request
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from jaldrishti_api.deps import CurrentCaller, Db, Paging, audit, paginate
from jaldrishti_api.errors import ApiError, not_found
from jaldrishti_api.models import Alert, Borewell, MonitoringRecord, point
from jaldrishti_api.monitoring.alerts import lock_user_records, sync_user_alerts
from jaldrishti_api.schemas import BorewellIn, BorewellUpdateIn, ReadingIn
from jaldrishti_api.serializers import borewell_out, reading_out

router = APIRouter(prefix="/api/borewells", tags=["borewells and monitoring"])


def open_rules_by_borewell(db: Session, user_id: uuid.UUID) -> dict[uuid.UUID, list[tuple[str, str]]]:
    """The open (rule, severity) pairs for each of a user's borewells; this is what its status is derived from."""
    rules: dict[uuid.UUID, list[tuple[str, str]]] = defaultdict(list)
    rows = db.execute(
        select(Alert.borewell_id, Alert.rule, Alert.severity).where(
            Alert.user_id == user_id, Alert.resolved_on.is_(None), Alert.borewell_id.is_not(None)
        )
    )
    for borewell_id, rule, severity in rows:
        rules[borewell_id].append((rule, severity))
    return rules


def own_borewell(db: Session, user_id: uuid.UUID, borewell_id: uuid.UUID) -> Borewell:
    """Fetch a borewell the caller owns. Someone else's borewell looks exactly like one that does not exist."""
    borewell = db.scalar(
        select(Borewell)
        .where(Borewell.id == borewell_id, Borewell.user_id == user_id)
        .options(selectinload(Borewell.readings))
    )
    if borewell is None:
        raise not_found("Borewell")
    return borewell


def _next_code(db: Session, user_id: uuid.UUID) -> str:
    codes = db.scalars(select(Borewell.code).where(Borewell.user_id == user_id)).all()
    highest = max((int("".join(filter(str.isdigit, code)) or 0) for code in codes), default=0)
    return f"BW-{highest + 1:03d}"


def _detail(db: Session, borewell: Borewell) -> dict:
    db.refresh(borewell)
    rules = open_rules_by_borewell(db, borewell.user_id)
    return borewell_out(borewell, rules.get(borewell.id, []), with_readings=True)


@router.get("")
def list_borewells(
    caller: CurrentCaller,
    db: Db,
    page: Paging,
    with_readings: bool = Query(False, description="Include every reading for each borewell"),
) -> dict:
    sync_user_alerts(db, caller.user.id)
    rules = open_rules_by_borewell(db, caller.user.id)
    statement = (
        select(Borewell)
        .where(Borewell.user_id == caller.user.id)
        .options(selectinload(Borewell.readings))
        .order_by(Borewell.code)
    )
    return paginate(db, statement, page, lambda b: borewell_out(b, rules.get(b.id, []), with_readings))


@router.post("", status_code=201)
def register_borewell(request: Request, body: BorewellIn, caller: CurrentCaller, db: Db) -> dict:
    # Two registrations sent together must not be given the same code.
    lock_user_records(db, caller.user.id)
    borewell = Borewell(
        user_id=caller.user.id,
        code=_next_code(db, caller.user.id),
        name=body.name,
        location_description=body.location_description,
        geom=point(body.latitude, body.longitude) if body.latitude is not None else None,
        drilling_depth_m=body.drilling_depth_m,
        borewell_type=body.borewell_type,
        installed_on=body.installed_on,
        pump_type=body.pump.type,
        pump_power_hp=body.pump.power_hp,
        pump_hours_per_day=body.pump.hours_per_day,
        critical_depth_m=body.critical_depth_m,
    )
    # One reading per day: a later entry for the same day replaces an earlier one.
    by_day = {reading.recorded_on: reading for reading in body.history}
    borewell.readings = [
        MonitoringRecord(
            recorded_on=reading.recorded_on, depth_m=reading.depth_m, kind=reading.kind, source="manual", created_by=caller.user.id
        )
        for reading in sorted(by_day.values(), key=lambda r: r.recorded_on)
    ]
    db.add(borewell)
    db.flush()
    audit(db, "borewell.registered", actor=caller.user, entity_type="borewell", entity_id=borewell.id, request=request)
    sync_user_alerts(db, caller.user.id)
    return _detail(db, borewell)


@router.get("/{borewell_id}")
def read_borewell(borewell_id: uuid.UUID, caller: CurrentCaller, db: Db) -> dict:
    borewell = own_borewell(db, caller.user.id, borewell_id)
    sync_user_alerts(db, caller.user.id)
    return _detail(db, borewell)


@router.patch("/{borewell_id}")
def update_borewell(borewell_id: uuid.UUID, body: BorewellUpdateIn, caller: CurrentCaller, db: Db) -> dict:
    borewell = own_borewell(db, caller.user.id, borewell_id)
    changes = body.model_dump(exclude_unset=True)

    for field in ("name", "location_description", "drilling_depth_m", "borewell_type"):
        if changes.get(field) is not None:
            setattr(borewell, field, changes[field])
    if "installed_on" in changes:
        if changes["installed_on"] and changes["installed_on"] > date.today():
            raise ApiError(422, "The installation date cannot be in the future.")
        borewell.installed_on = changes["installed_on"]
    if "latitude" in changes:
        borewell.geom = point(changes["latitude"], changes["longitude"]) if changes["latitude"] is not None else None
    if changes.get("pump") is not None:
        pump = changes["pump"]
        borewell.pump_type = pump.get("type")
        borewell.pump_power_hp = pump.get("power_hp")
        borewell.pump_hours_per_day = pump.get("hours_per_day")
    if "critical_depth_m" in changes:
        borewell.critical_depth_m = changes["critical_depth_m"]

    if borewell.critical_depth_m is not None and borewell.critical_depth_m > borewell.drilling_depth_m:
        raise ApiError(422, "The critical level must be above the bottom of the borewell.")
    deepest = max((reading.depth_m for reading in borewell.readings), default=0)
    if deepest > borewell.drilling_depth_m:
        raise ApiError(422, f"This borewell has a reading at {deepest} m, deeper than the drilling depth given.")

    db.flush()
    sync_user_alerts(db, caller.user.id)
    return _detail(db, borewell)


@router.delete("/{borewell_id}", status_code=204)
def delete_borewell(request: Request, borewell_id: uuid.UUID, caller: CurrentCaller, db: Db) -> None:
    borewell = own_borewell(db, caller.user.id, borewell_id)
    audit(db, "borewell.deleted", actor=caller.user, entity_type="borewell", entity_id=borewell.id, request=request)
    db.delete(borewell)
    db.flush()
    sync_user_alerts(db, caller.user.id)


# -------------------------------------------------------------------- readings


@router.get("/{borewell_id}/readings")
def list_readings(borewell_id: uuid.UUID, caller: CurrentCaller, db: Db, page: Paging) -> dict:
    """Monitoring records for one borewell, newest first."""
    own_borewell(db, caller.user.id, borewell_id)
    statement = (
        select(MonitoringRecord)
        .where(MonitoringRecord.borewell_id == borewell_id)
        .order_by(MonitoringRecord.recorded_on.desc())
    )
    return paginate(db, statement, page, reading_out)


@router.post("/{borewell_id}/readings", status_code=201)
def add_reading(borewell_id: uuid.UUID, body: ReadingIn, caller: CurrentCaller, db: Db) -> dict:
    """Record a water level entered by hand. A second entry for the same day replaces the first."""
    borewell = own_borewell(db, caller.user.id, borewell_id)
    if body.depth_m > borewell.drilling_depth_m:
        raise ApiError(
            422, f"Enter a depth between 0 and {borewell.drilling_depth_m:g} m (the depth of this borewell).", "validation_error"
        )

    existing = next((r for r in borewell.readings if r.recorded_on == body.recorded_on and r.source == "manual"), None)
    if existing:
        existing.depth_m, existing.kind = body.depth_m, body.kind
    else:
        borewell.readings.append(
            MonitoringRecord(
                recorded_on=body.recorded_on, depth_m=body.depth_m, kind=body.kind, source="manual", created_by=caller.user.id
            )
        )
    db.flush()
    sync_user_alerts(db, caller.user.id)
    return _detail(db, borewell)


@router.delete("/{borewell_id}/readings/{reading_id}")
def delete_reading(borewell_id: uuid.UUID, reading_id: uuid.UUID, caller: CurrentCaller, db: Db) -> dict:
    borewell = own_borewell(db, caller.user.id, borewell_id)
    reading = next((r for r in borewell.readings if r.id == reading_id), None)
    if reading is None:
        raise not_found("Reading")
    borewell.readings.remove(reading)
    db.flush()
    sync_user_alerts(db, caller.user.id)
    return _detail(db, borewell)
