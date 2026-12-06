"""Keeps a user's stored alerts in step with what the warning rules say right now.

Called after every change to a borewell or its readings, and whenever alerts
are read, so time-based warnings ("monitoring data outdated") appear without
any new reading. For alerts to be raised while nobody is using the app, run
`python -m jaldrishti_api.cli evaluate-alerts` on a daily schedule.
"""

from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import select, text
from sqlalchemy.orm import Session, selectinload

from jaldrishti_api.models import Alert, Borewell, FarmerProfile
from jaldrishti_api.monitoring import notifications, recommendations
from jaldrishti_api.monitoring.rules import SEVERITY_ORDER, Subject, Warning, evaluate
from jaldrishti_api.monitoring.stats import Reading


def readings_of(borewell: Borewell) -> list[Reading]:
    return [Reading(r.recorded_on, r.depth_m, r.source, r.kind) for r in borewell.readings]


def warnings_for(borewell: Borewell, today: date) -> list[Warning]:
    subject = Subject(key=str(borewell.id), label=borewell.code, critical_depth=borewell.critical_depth_m)
    return evaluate(subject, readings_of(borewell), today)


def lock_user_records(db: Session, user_id: uuid.UUID) -> None:
    """Make requests that change one user's borewells or alerts take turns, until this transaction ends.

    A page load sends several requests at once. Without this, two of them could
    each decide the same alert is new and both try to store it.
    """
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"), {"key": str(user_id)})


def sync_user_alerts(db: Session, user_id: uuid.UUID, today: date | None = None) -> None:
    """Raise new alerts, refresh ones that are still true, and resolve ones that no longer are."""
    today = today or date.today()
    lock_user_records(db, user_id)
    borewells = db.scalars(
        select(Borewell).where(Borewell.user_id == user_id).options(selectinload(Borewell.readings))
    ).all()
    profile = db.get(FarmerProfile, user_id)

    open_alerts = {
        alert.key: alert
        for alert in db.scalars(select(Alert).where(Alert.user_id == user_id, Alert.resolved_on.is_(None)))
    }

    for borewell in borewells:
        for warning in warnings_for(borewell, today):
            advice = recommendations.describe(warning.recommendations, borewell.pump_hours_per_day)
            existing = open_alerts.pop(warning.key, None)
            if existing is None:
                # New: notify once, on every channel the user wants.
                db.add(
                    Alert(
                        user_id=user_id,
                        borewell_id=borewell.id,
                        key=warning.key,
                        rule=warning.rule,
                        severity=warning.severity,
                        title=warning.title,
                        body=warning.body,
                        recommendations=advice,
                        action=warning.action,
                        raised_on=today,
                        deliveries=notifications.dispatch(profile),
                    )
                )
                continue
            # Still true: refresh the wording. One that has become more serious counts as unread again.
            if SEVERITY_ORDER[warning.severity] < SEVERITY_ORDER[existing.severity]:
                existing.read_at = None
                existing.deliveries = notifications.dispatch(profile)
            existing.severity = warning.severity
            existing.title = warning.title
            existing.body = warning.body
            existing.recommendations = advice
            existing.action = warning.action

    # Whatever is left is no longer true.
    for alert in open_alerts.values():
        alert.resolved_on = today

    db.flush()
