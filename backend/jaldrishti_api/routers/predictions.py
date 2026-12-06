"""Groundwater predictions: run the prediction engine and keep a history of every request.

The three POST paths are the ones the engine has always exposed. Here they
require a signed-in user, and every call is stored, including the ones the
engine declines.
"""

from __future__ import annotations

import uuid
from datetime import date
from typing import Any

from fastapi import APIRouter, Request
from pydantic import ValidationError
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from jaldrishti_api.deps import Caller, CurrentCaller, Db, Paging, paginate
from jaldrishti_api.errors import ApiError, not_found
from jaldrishti_api.models import FarmLocation, GroundwaterPrediction, PredictionModel, point
from jaldrishti_api.monitoring.alerts import readings_of
from jaldrishti_api.monitoring.config import CONFIG
from jaldrishti_api.monitoring.stats import Reading, change_over_year, level_at, measured_only, seasonal_by_year
from jaldrishti_api.routers.borewells import own_borewell
from jaldrishti_api.schemas import BorewellRiskIn
from jaldrishti_api.serializers import prediction_out
from jaldrishti_ml.api.schemas import FailureRiskRequest, SiteFeatures
from jaldrishti_ml.features.schema import CATEGORIES
from jaldrishti_ml.predict import ModelNotAvailable, PredictionService

router = APIRouter(prefix="/api", tags=["predictions"])


def _service(request: Request) -> PredictionService:
    return request.app.state.prediction_service


def _json_safe(values: dict[str, Any]) -> dict[str, Any]:
    return {key: (value.isoformat() if isinstance(value, date) else value) for key, value in values.items() if value is not None}


def enrich_from_geology(db: Session, values: dict[str, Any]) -> list[str]:
    """Fill in rock type and formation from VERIFIED geological records covering the point.

    Only verified records are used, and only values the model recognises. Demo
    records are never fed to a prediction. Returns the names of the sources used.
    """
    wanted = [field for field in ("lithology", "geological_formation") if values.get(field) is None]
    if not wanted:
        return []
    rows = db.execute(
        text(
            """
            SELECT source, properties
            FROM geological_records
            WHERE source_kind = 'verified'
              AND ST_Intersects(geom, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326))
            ORDER BY ST_Area(geom)
            """
        ),
        {"lat": values["latitude"], "lng": values["longitude"]},
    ).all()
    used: list[str] = []
    for source, properties in rows:
        for field in wanted:
            candidate = (properties or {}).get(field)
            if values.get(field) is None and candidate in CATEGORIES[field]:
                values[field] = candidate
                if source not in used:
                    used.append(source)
    return used


def _run(request: Request, db: Session, caller: Caller, kind: str, values: dict[str, Any]) -> dict:
    service = _service(request)
    enriched_from = enrich_from_geology(db, values)
    try:
        if kind == "potential":
            result = service.predict_potential(values)
        elif kind == "depth":
            result = service.predict_depth(values)
        else:
            result = service.predict_failure_risk(values)
    except ModelNotAvailable as error:
        raise ApiError(503, str(error), "model_unavailable") from error

    if enriched_from:
        result["data_sources"]["geology_filled_from"] = enriched_from

    record = GroundwaterPrediction(
        user_id=caller.user.id,
        kind=kind,
        geom=point(values["latitude"], values["longitude"]),
        features=_json_safe(values),
        status=result["status"],
        result=result,
        model_name=result["model"]["name"],
        model_version=result["model"]["version"],
        demonstration_only=bool(result["demonstration_only"]),
    )
    db.add(record)
    db.flush()
    return {**result, "prediction_id": str(record.id)}


@router.post("/predict/groundwater")
def predict_groundwater(request: Request, features: SiteFeatures, caller: CurrentCaller, db: Db) -> dict:
    """Groundwater potential at a location: low, moderate or high."""
    return _run(request, db, caller, "potential", features.model_dump())


@router.post("/predict/depth")
def predict_depth(request: Request, features: SiteFeatures, caller: CurrentCaller, db: Db) -> dict:
    """Estimated depth to the water-bearing zone, as a range in metres."""
    return _run(request, db, caller, "depth", features.model_dump())


@router.post("/predict/failure-risk")
def predict_failure_risk(request: Request, features: FailureRiskRequest, caller: CurrentCaller, db: Db) -> dict:
    """Risk that an existing borewell fails: low, moderate or high."""
    return _run(request, db, caller, "failure_risk", features.flat())


def yearly_trend(measured: list[Reading]) -> tuple[float, int] | None:
    """Average change in the measured level per year, over the longest span on record up to three years.

    Comparing the latest reading with the level on the same date in an earlier
    year removes the seasonal swing. A longer span says more about the trend
    than one year alone. Returns (metres per year, years compared); positive means deeper.
    """
    if not measured:
        return None
    latest = measured[-1]
    for years in (3, 2, 1):
        try:
            earlier_day = latest.day.replace(year=latest.day.year - years)
        except ValueError:  # 29 February
            earlier_day = latest.day.replace(year=latest.day.year - years, day=28)
        earlier = level_at(measured[:-1], earlier_day, CONFIG.year_bracket_days, CONFIG.year_nearest_days)
        if earlier is not None:
            return round((latest.depth - earlier) / years, 2), years
    return None


@router.post("/borewells/{borewell_id}/failure-risk")
def predict_own_borewell_risk(
    request: Request, borewell_id: uuid.UUID, body: BorewellRiskIn, caller: CurrentCaller, db: Db
) -> dict:
    """Failure risk for one of the caller's borewells, worked out from its own record.

    Depth, age and pumping hours come from the registration. Water levels come
    from MEASURED readings only: the latest pre- and post-monsoon levels and the
    average yearly change over up to three years. Estimated readings are never used. The answer
    says which of these were available.
    """
    borewell = own_borewell(db, caller.user.id, borewell_id)
    latitude, longitude, position_from = borewell.latitude, borewell.longitude, "borewell"
    if latitude is None or longitude is None:
        farm = db.scalar(select(FarmLocation).where(FarmLocation.user_id == caller.user.id, FarmLocation.is_primary))
        if farm is None:
            raise ApiError(
                422,
                "This borewell has no position, and no farm location is set. Choose your farm on the groundwater map first.",
                "position_missing",
            )
        latitude, longitude, position_from = farm.latitude, farm.longitude, "farm"

    measured = measured_only(readings_of(borewell))
    seasons = seasonal_by_year(measured)
    pre = next((season.pre_monsoon for season in reversed(seasons) if season.pre_monsoon is not None), None)
    post = next((season.post_monsoon for season in reversed(seasons) if season.post_monsoon is not None), None)
    yearly = change_over_year(measured, CONFIG.year_bracket_days, CONFIG.year_nearest_days)
    trend = yearly_trend(measured)
    age = round((date.today() - borewell.installed_on).days / 365.25, 1) if borewell.installed_on else None

    try:
        features = FailureRiskRequest(
            latitude=latitude,
            longitude=longitude,
            lithology=body.lithology,
            annual_rainfall_mm=body.annual_rainfall_mm,
            monsoon_rainfall_mm=body.monsoon_rainfall_mm,
            pre_monsoon_depth_m=pre,
            post_monsoon_depth_m=post,
            water_level_trend_m_per_year=max(-20.0, min(20.0, trend[0])) if trend else None,
            observations_as_of=measured[-1].day if measured else None,
            borewell={
                "borewell_depth_m": borewell.drilling_depth_m,
                "borewell_age_years": min(age, 100) if age is not None else None,
                "pump_hours_per_day": borewell.pump_hours_per_day,
                "recent_yield_change_percent": body.recent_yield_change_percent,
            },
        )
    except ValidationError as error:
        raise ApiError(422, "This borewell's record holds a value the risk estimate cannot use.") from error

    result = _run(request, db, caller, "failure_risk", features.flat())
    return {
        **result,
        "borewell_id": str(borewell.id),
        "from_records": {
            "position_from": position_from,
            "measured_readings": len(measured),
            "pre_monsoon_depth_m": pre,
            "post_monsoon_depth_m": post,
            "change_over_year_m": yearly.change if yearly else None,
            "trend_m_per_year": trend[0] if trend else None,
            "trend_over_years": trend[1] if trend else None,
            "last_measured_on": measured[-1].day.isoformat() if measured else None,
            "borewell_age_years": age,
            "pump_hours_per_day": borewell.pump_hours_per_day,
        },
    }


@router.get("/predictions")
def list_predictions(caller: CurrentCaller, db: Db, page: Paging) -> dict:
    """The signed-in user's own prediction history, newest first."""
    statement = (
        select(GroundwaterPrediction)
        .where(GroundwaterPrediction.user_id == caller.user.id)
        .order_by(GroundwaterPrediction.created_at.desc())
    )
    return paginate(db, statement, page, lambda p: prediction_out(p, with_result=False))


@router.get("/predictions/{prediction_id}")
def read_prediction(prediction_id: uuid.UUID, caller: CurrentCaller, db: Db) -> dict:
    prediction = db.scalar(
        select(GroundwaterPrediction).where(
            GroundwaterPrediction.id == prediction_id, GroundwaterPrediction.user_id == caller.user.id
        )
    )
    if prediction is None:
        raise not_found("Prediction")
    return prediction_out(prediction)


@router.get("/model/status")
def model_status(request: Request, caller: CurrentCaller) -> dict:
    """Which models are loaded, how they were trained and evaluated, and what data is connected."""
    return _service(request).status()


def sync_model_registry(db: Session, service: PredictionService) -> None:
    """Record the loaded model versions in `prediction_models` and mark them as the active ones."""
    from datetime import datetime

    for name, bundle in service.bundles.items():
        manifest = bundle.manifest
        db.query(PredictionModel).filter(PredictionModel.name == name).update({"is_active": False})
        model = db.scalar(select(PredictionModel).where(PredictionModel.name == name, PredictionModel.version == bundle.version))
        if model is None:
            model = PredictionModel(name=name, version=bundle.version)
            db.add(model)
        model.task = manifest["task"]
        model.algorithm = manifest["algorithm"]
        model.demonstration_only = bool(manifest["demonstration_only"])
        model.validated = bool(manifest["validated"])
        model.training_data_kind = manifest["training_data"]["kind"]
        model.trained_at = datetime.fromisoformat(manifest["created_at"])
        model.evaluation = manifest.get("evaluation", {})
        model.is_active = True
    db.flush()
