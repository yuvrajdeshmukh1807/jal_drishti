"""Response shapes. Only the fields listed here ever leave the server (never password hashes or token hashes)."""

from __future__ import annotations

from jaldrishti_api.models import (
    Alert,
    Borewell,
    FarmerProfile,
    FarmLocation,
    GroundwaterPrediction,
    MonitoringRecord,
    PredictionModel,
    User,
)
from jaldrishti_api.monitoring.rules import status_from_rules


def user_out(user: User) -> dict:
    return {
        "id": str(user.id),
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "is_active": user.is_active,
        "created_at": user.created_at.isoformat(),
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
    }


def profile_out(profile: FarmerProfile | None) -> dict:
    return {
        "preferred_language": profile.preferred_language if profile else "en",
        "phone": profile.phone if profile else None,
        "notifications": {
            "email_enabled": bool(profile and profile.notify_email_enabled),
            "email": profile.notify_email if profile else None,
            "sms_enabled": bool(profile and profile.notify_sms_enabled),
            "phone": profile.notify_sms_phone if profile else None,
        },
    }


def farm_out(farm: FarmLocation) -> dict:
    return {
        "id": str(farm.id),
        "name": farm.name,
        "village": farm.village,
        "district": farm.district,
        "state": farm.state,
        "latitude": farm.latitude,
        "longitude": farm.longitude,
        "is_primary": farm.is_primary,
    }


def reading_out(reading: MonitoringRecord) -> dict:
    return {
        "id": str(reading.id),
        "recorded_on": reading.recorded_on.isoformat(),
        "depth_m": reading.depth_m,
        "source": reading.source,
        "kind": reading.kind,
    }


def borewell_out(borewell: Borewell, open_rules: list[tuple[str, str]], with_readings: bool = False) -> dict:
    measured = [r for r in borewell.readings if r.kind == "measured"]
    data = {
        "id": str(borewell.id),
        "code": borewell.code,
        "name": borewell.name,
        "location_description": borewell.location_description,
        "latitude": borewell.latitude,
        "longitude": borewell.longitude,
        "drilling_depth_m": borewell.drilling_depth_m,
        "borewell_type": borewell.borewell_type,
        "installed_on": borewell.installed_on.isoformat() if borewell.installed_on else None,
        "pump": {
            "type": borewell.pump_type,
            "power_hp": borewell.pump_power_hp,
            "hours_per_day": borewell.pump_hours_per_day,
        },
        "critical_depth_m": borewell.critical_depth_m,
        "monitoring_method": borewell.monitoring_method,
        "registered_on": borewell.created_at.date().isoformat(),
        "status": status_from_rules(open_rules),
        "reading_count": len(borewell.readings),
        "latest_measured": reading_out(measured[-1]) if measured else None,
    }
    if with_readings:
        data["readings"] = [reading_out(reading) for reading in borewell.readings]
    return data


def alert_out(alert: Alert, borewell_code: str | None = None) -> dict:
    return {
        "id": str(alert.id),
        "rule": alert.rule,
        "severity": alert.severity,
        "title": alert.title,
        "body": alert.body,
        "borewell_id": str(alert.borewell_id) if alert.borewell_id else None,
        "borewell_code": borewell_code,
        "recommendations": alert.recommendations,
        "action": alert.action,
        "raised_on": alert.raised_on.isoformat(),
        "read": alert.read_at is not None,
        "resolved_on": alert.resolved_on.isoformat() if alert.resolved_on else None,
        "deliveries": alert.deliveries,
    }


def prediction_out(prediction: GroundwaterPrediction, with_result: bool = True) -> dict:
    result = prediction.result or {}
    data = {
        "id": str(prediction.id),
        "kind": prediction.kind,
        "latitude": prediction.latitude,
        "longitude": prediction.longitude,
        "status": prediction.status,
        "summary": result.get("summary"),
        "model_name": prediction.model_name,
        "model_version": prediction.model_version,
        "demonstration_only": prediction.demonstration_only,
        "created_at": prediction.created_at.isoformat(),
    }
    if with_result:
        data["result"] = result
    return data


def model_out(model: PredictionModel) -> dict:
    return {
        "id": str(model.id),
        "name": model.name,
        "version": model.version,
        "task": model.task,
        "algorithm": model.algorithm,
        "demonstration_only": model.demonstration_only,
        "validated": model.validated,
        "training_data_kind": model.training_data_kind,
        "trained_at": model.trained_at.isoformat(),
        "is_active": model.is_active,
        "evaluation": model.evaluation,
    }
