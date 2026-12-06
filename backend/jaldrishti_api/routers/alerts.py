"""Alert centre: the user's current and cleared alerts."""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, Query
from sqlalchemy import case, func, select, update

from jaldrishti_api import security
from jaldrishti_api.deps import CurrentCaller, Db, Paging, paginate
from jaldrishti_api.errors import not_found
from jaldrishti_api.models import Alert, Borewell
from jaldrishti_api.monitoring.alerts import sync_user_alerts
from jaldrishti_api.serializers import alert_out

router = APIRouter(prefix="/api/alerts", tags=["alerts"])

_SEVERITY_RANK = case((Alert.severity == "danger", 0), (Alert.severity == "warning", 1), else_=2)


@router.get("")
def list_alerts(
    caller: CurrentCaller,
    db: Db,
    page: Paging,
    state: Literal["active", "resolved"] = Query("active", description="Current alerts, or ones that have cleared"),
) -> dict:
    """Alerts for the signed-in user. Current alerts come most serious first; cleared ones newest first."""
    sync_user_alerts(db, caller.user.id)
    statement = (
        select(Alert, Borewell.code)
        .outerjoin(Borewell, Borewell.id == Alert.borewell_id)
        .where(Alert.user_id == caller.user.id)
    )
    if state == "active":
        statement = statement.where(Alert.resolved_on.is_(None)).order_by(_SEVERITY_RANK, Alert.raised_on.desc(), Alert.title)
    else:
        statement = statement.where(Alert.resolved_on.is_not(None)).order_by(Alert.resolved_on.desc(), Alert.updated_at.desc())
    return paginate(db, statement, page, lambda row: alert_out(row[0], row[1]), scalars=False)


@router.get("/summary")
def alert_summary(caller: CurrentCaller, db: Db) -> dict:
    """Counts for the bell and the navigation badge."""
    sync_user_alerts(db, caller.user.id)
    active, unread = db.execute(
        select(func.count(), func.count().filter(Alert.read_at.is_(None))).where(
            Alert.user_id == caller.user.id, Alert.resolved_on.is_(None)
        )
    ).one()
    return {"active": active, "unread": unread}


@router.post("/read-all", status_code=204)
def mark_all_read(caller: CurrentCaller, db: Db) -> None:
    db.execute(
        update(Alert)
        .where(Alert.user_id == caller.user.id, Alert.read_at.is_(None))
        .values(read_at=security.now())
    )


@router.post("/{alert_id}/read")
def mark_read(alert_id: uuid.UUID, caller: CurrentCaller, db: Db) -> dict:
    alert = db.scalar(select(Alert).where(Alert.id == alert_id, Alert.user_id == caller.user.id))
    if alert is None:
        raise not_found("Alert")
    if alert.read_at is None:
        alert.read_at = security.now()
    code = db.scalar(select(Borewell.code).where(Borewell.id == alert.borewell_id)) if alert.borewell_id else None
    return alert_out(alert, code)
