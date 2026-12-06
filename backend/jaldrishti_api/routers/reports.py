"""Reports built from the user's own records."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from jaldrishti_api.deps import CurrentCaller, Db
from jaldrishti_api.models import Alert, Borewell
from jaldrishti_api.monitoring.alerts import readings_of, sync_user_alerts
from jaldrishti_api.monitoring.config import CONFIG
from jaldrishti_api.monitoring.rules import status_from_rules
from jaldrishti_api.monitoring.stats import change_over_year, measured_only

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("/borewell-risk")
def borewell_risk_report(caller: CurrentCaller, db: Db) -> dict:
    """For each borewell: its condition, the warning signs seen, what to do, and how the level has changed.

    Based on fixed rules applied to measured readings. It describes warning
    signs; it does not predict whether or when a borewell will fail.
    """
    sync_user_alerts(db, caller.user.id)
    borewells = db.scalars(
        select(Borewell)
        .where(Borewell.user_id == caller.user.id)
        .options(selectinload(Borewell.readings))
        .order_by(Borewell.code)
    ).all()
    alerts = db.scalars(
        select(Alert).where(Alert.user_id == caller.user.id, Alert.resolved_on.is_(None), Alert.borewell_id.is_not(None))
    ).all()

    rows = []
    for borewell in borewells:
        own = [alert for alert in alerts if alert.borewell_id == borewell.id]
        measured = measured_only(readings_of(borewell))
        yearly = change_over_year(measured, CONFIG.year_bracket_days, CONFIG.year_nearest_days)
        advice: list[dict] = []
        for alert in own:
            advice.extend(item for item in alert.recommendations if item["id"] not in {a["id"] for a in advice})
        rows.append(
            {
                "borewell_id": str(borewell.id),
                "code": borewell.code,
                "name": borewell.name,
                "status": status_from_rules([(alert.rule, alert.severity) for alert in own]),
                "warnings": [{"rule": a.rule, "severity": a.severity, "title": a.title, "body": a.body} for a in own],
                "recommendations": advice,
                "change_over_year_m": yearly.change if yearly else None,
                "last_measured_on": measured[-1].day.isoformat() if measured else None,
                "latest_depth_m": measured[-1].depth if measured else None,
            }
        )

    return {
        "generated_on": date.today().isoformat(),
        "borewell_count": len(rows),
        "needing_attention": sum(1 for row in rows if row["status"] != "healthy"),
        "borewells": rows,
        "note": "Based on fixed rules applied to measured readings. It describes warning signs. It does not predict "
        "whether or when a borewell will fail.",
    }
