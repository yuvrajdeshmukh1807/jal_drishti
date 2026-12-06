"""The signed-in user's own profile, notification choices and farm locations."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Request
from sqlalchemy import select, update
from sqlalchemy.orm import Session, selectinload

from jaldrishti_api.deps import CurrentCaller, Db, Paging, audit, paginate
from jaldrishti_api.errors import not_found
from jaldrishti_api.models import Alert, Borewell, FarmerProfile, FarmLocation, User, point
from jaldrishti_api.monitoring import notifications
from jaldrishti_api.monitoring.alerts import sync_user_alerts
from jaldrishti_api.routers.borewells import open_rules_by_borewell
from jaldrishti_api.schemas import FarmIn, FarmUpdateIn, NotificationPrefsIn, ProfileUpdateIn
from jaldrishti_api.serializers import alert_out, borewell_out, farm_out, profile_out, user_out

router = APIRouter(prefix="/api", tags=["profile and farms"])


def _profile(db: Session, user: User) -> FarmerProfile:
    profile = db.get(FarmerProfile, user.id)
    if profile is None:
        profile = FarmerProfile(user_id=user.id)
        db.add(profile)
        db.flush()
    return profile


def _primary_farm(db: Session, user_id: uuid.UUID) -> FarmLocation | None:
    return db.scalar(select(FarmLocation).where(FarmLocation.user_id == user_id, FarmLocation.is_primary))


def _own_farm(db: Session, user_id: uuid.UUID, farm_id: uuid.UUID) -> FarmLocation:
    farm = db.scalar(select(FarmLocation).where(FarmLocation.id == farm_id, FarmLocation.user_id == user_id))
    if farm is None:
        raise not_found("Farm location")
    return farm


def _account(db: Session, user: User) -> dict:
    profile = db.get(FarmerProfile, user.id)
    farm = _primary_farm(db, user.id)
    return {"user": user_out(user), "profile": profile_out(profile), "farm": farm_out(farm) if farm else None}


@router.get("/me")
def read_account(caller: CurrentCaller, db: Db) -> dict:
    """Who is signed in, their preferences, and their primary farm."""
    return _account(db, caller.user)


#: How much the dashboard loads in one go. A farmer with more than this still reaches the rest through the list routes.
DASHBOARD_BOREWELLS = 100
DASHBOARD_ACTIVE_ALERTS = 100
DASHBOARD_RESOLVED_ALERTS = 30


@router.get("/me/dashboard")
def read_dashboard(caller: CurrentCaller, db: Db) -> dict:
    """Everything the dashboard shows for the signed-in user, in one request.

    The warning rules are run once, then the account, its borewells with their
    readings, and its current and cleared alerts are returned together.
    """
    user = caller.user
    sync_user_alerts(db, user.id)
    profile = db.get(FarmerProfile, user.id)
    borewells = db.scalars(
        select(Borewell)
        .where(Borewell.user_id == user.id)
        .options(selectinload(Borewell.readings))
        .order_by(Borewell.code)
        .limit(DASHBOARD_BOREWELLS)
    ).all()
    codes = {borewell.id: borewell.code for borewell in borewells}
    rules = open_rules_by_borewell(db, user.id)
    severity_rank = {"danger": 0, "warning": 1}
    active = db.scalars(
        select(Alert).where(Alert.user_id == user.id, Alert.resolved_on.is_(None)).limit(DASHBOARD_ACTIVE_ALERTS)
    ).all()
    active.sort(key=lambda alert: alert.title)
    active.sort(key=lambda alert: alert.raised_on, reverse=True)
    active.sort(key=lambda alert: severity_rank.get(alert.severity, 2))
    resolved = db.scalars(
        select(Alert)
        .where(Alert.user_id == user.id, Alert.resolved_on.is_not(None))
        .order_by(Alert.resolved_on.desc(), Alert.updated_at.desc())
        .limit(DASHBOARD_RESOLVED_ALERTS)
    ).all()
    return {
        **_account(db, user),
        "borewells": [borewell_out(b, rules.get(b.id, []), with_readings=True) for b in borewells],
        "alerts": {
            "active": [alert_out(alert, codes.get(alert.borewell_id)) for alert in active],
            "resolved": [alert_out(alert, codes.get(alert.borewell_id)) for alert in resolved],
        },
        "channels": notifications.channel_status(profile),
    }


@router.patch("/me")
def update_account(body: ProfileUpdateIn, caller: CurrentCaller, db: Db) -> dict:
    changes = body.model_dump(exclude_unset=True)
    profile = _profile(db, caller.user)
    if "full_name" in changes and changes["full_name"]:
        caller.user.full_name = changes["full_name"]
    if "preferred_language" in changes and changes["preferred_language"]:
        profile.preferred_language = changes["preferred_language"]
    if "phone" in changes:
        profile.phone = changes["phone"]
    db.flush()
    return _account(db, caller.user)


@router.put("/me/notifications")
def update_notifications(body: NotificationPrefsIn, caller: CurrentCaller, db: Db) -> dict:
    """Which channels alerts should be sent on. Email and SMS are saved but not yet connected."""
    profile = _profile(db, caller.user)
    profile.notify_email_enabled = body.email_enabled
    profile.notify_email = str(body.email).lower() if body.email else None
    profile.notify_sms_enabled = body.sms_enabled
    profile.notify_sms_phone = body.phone
    db.flush()
    return {**profile_out(profile)["notifications"], "channels": notifications.channel_status(profile)}


@router.get("/me/notifications/channels")
def notification_channels(caller: CurrentCaller, db: Db) -> list[dict]:
    """Each channel, whether it is actually connected, and whether this user has asked for it."""
    return notifications.channel_status(db.get(FarmerProfile, caller.user.id))


# ----------------------------------------------------------------------- farms


@router.get("/farms")
def list_farms(caller: CurrentCaller, db: Db, page: Paging) -> dict:
    statement = (
        select(FarmLocation)
        .where(FarmLocation.user_id == caller.user.id)
        .order_by(FarmLocation.is_primary.desc(), FarmLocation.created_at)
    )
    return paginate(db, statement, page, farm_out)


@router.post("/farms", status_code=201)
def create_farm(request: Request, body: FarmIn, caller: CurrentCaller, db: Db) -> dict:
    user_id = caller.user.id
    # The first farm is the primary one; so is any farm sent as primary.
    make_primary = body.is_primary or _primary_farm(db, user_id) is None
    if make_primary:
        db.execute(update(FarmLocation).where(FarmLocation.user_id == user_id).values(is_primary=False))
    farm = FarmLocation(
        user_id=user_id,
        name=body.name,
        village=body.village or None,
        district=body.district or None,
        state=body.state or None,
        geom=point(body.latitude, body.longitude),
        is_primary=make_primary,
    )
    db.add(farm)
    db.flush()
    db.refresh(farm)
    audit(db, "farm.created", actor=caller.user, entity_type="farm_location", entity_id=farm.id, request=request)
    return farm_out(farm)


@router.patch("/farms/{farm_id}")
def update_farm(farm_id: uuid.UUID, body: FarmUpdateIn, caller: CurrentCaller, db: Db) -> dict:
    farm = _own_farm(db, caller.user.id, farm_id)
    changes = body.model_dump(exclude_unset=True)
    for field in ("name", "village", "district", "state"):
        if field in changes:
            setattr(farm, field, changes[field] or (farm.name if field == "name" else None))
    if changes.get("latitude") is not None:
        farm.geom = point(changes["latitude"], changes["longitude"])
    db.flush()
    db.refresh(farm)
    return farm_out(farm)


@router.post("/farms/{farm_id}/primary")
def make_primary_farm(farm_id: uuid.UUID, caller: CurrentCaller, db: Db) -> dict:
    farm = _own_farm(db, caller.user.id, farm_id)
    db.execute(update(FarmLocation).where(FarmLocation.user_id == caller.user.id).values(is_primary=False))
    db.flush()
    farm.is_primary = True
    db.flush()
    db.refresh(farm)
    return farm_out(farm)


@router.delete("/farms/{farm_id}", status_code=204)
def delete_farm(request: Request, farm_id: uuid.UUID, caller: CurrentCaller, db: Db) -> None:
    farm = _own_farm(db, caller.user.id, farm_id)
    audit(db, "farm.deleted", actor=caller.user, entity_type="farm_location", entity_id=farm.id, request=request)
    db.delete(farm)
