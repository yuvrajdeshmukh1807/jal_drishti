"""Borewell registration, monitoring records, server-side warnings, alerts and reports."""

from __future__ import annotations

from datetime import date, timedelta

from tests.api.conftest import BOREWELL, monthly_history


def _register(account, **overrides) -> dict:
    response = account.post("/api/borewells", json={**BOREWELL, **overrides})
    assert response.status_code == 201, response.text
    return response.json()


def _alerts(account, state="active") -> list[dict]:
    return account.get(f"/api/alerts?state={state}&page_size=100").json()["items"]


def test_register_a_borewell_and_read_it_back(farmer):
    history = monthly_history(6)
    created = _register(farmer, critical_depth_m=96, history=history)

    assert created["code"] == "BW-001"
    assert abs(created["latitude"] - 19.8012) < 1e-6 and abs(created["longitude"] - 75.8636) < 1e-6  # PostGIS round trip
    assert created["pump"] == {"type": "submersible", "power_hp": 5, "hours_per_day": 9}
    assert created["reading_count"] == 6 and [r["recorded_on"] for r in created["readings"]] == [h["recorded_on"] for h in history]
    assert all(r["source"] == "manual" and r["kind"] == "measured" for r in created["readings"])
    assert created["registered_on"] == date.today().isoformat()

    second = _register(farmer, name="Orchard borewell")
    assert second["code"] == "BW-002"

    listed = farmer.get("/api/borewells").json()
    assert [b["code"] for b in listed["items"]] == ["BW-001", "BW-002"]
    assert "readings" not in listed["items"][0]
    assert listed["page"] == {"page": 1, "page_size": 20, "total": 2, "pages": 1}
    assert "readings" in farmer.get("/api/borewells?with_readings=true").json()["items"][0]


def test_borewell_input_is_validated(farmer):
    def rejected(**overrides) -> str:
        response = farmer.post("/api/borewells", json={**BOREWELL, **overrides})
        assert response.status_code == 422, response.text
        return str(response.json()["error"]["details"])

    assert "above the bottom" in rejected(critical_depth_m=500)
    assert "both latitude and longitude" in rejected(longitude=None)
    assert "future" in rejected(installed_on=(date.today() + timedelta(days=2)).isoformat())
    assert "future" in rejected(history=[{"recorded_on": (date.today() + timedelta(days=1)).isoformat(), "depth_m": 10}])
    assert "deeper than the borewell" in rejected(history=[{"recorded_on": "2024-01-01", "depth_m": 300}])
    rejected(drilling_depth_m=-4)
    rejected(borewell_type="swimming_pool")
    rejected(unexpected_field=1)
    assert farmer.get("/api/borewells").json()["page"]["total"] == 0


def test_readings_can_be_added_replaced_removed_and_paged(farmer):
    borewell = _register(farmer)
    path = f"/api/borewells/{borewell['id']}/readings"
    today = date.today().isoformat()

    assert farmer.post(path, json={"recorded_on": today, "depth_m": 500}).status_code == 422  # deeper than the bore
    assert farmer.post(path, json={"recorded_on": today, "depth_m": 31.26}).json()["readings"][-1]["depth_m"] == 31.3

    # A second entry for the same day replaces the first rather than duplicating it.
    replaced = farmer.post(path, json={"recorded_on": today, "depth_m": 40, "kind": "estimated"}).json()
    assert replaced["reading_count"] == 1 and replaced["readings"][0]["kind"] == "estimated"
    assert replaced["latest_measured"] is None  # an estimate is not a measurement

    for day in ("2025-01-10", "2025-02-10", "2025-03-10", "2025-04-10"):
        assert farmer.post(path, json={"recorded_on": day, "depth_m": 30}).status_code == 201

    page = farmer.get(f"{path}?page_size=2&page=2").json()
    assert page["page"] == {"page": 2, "page_size": 2, "total": 5, "pages": 3}
    assert [r["recorded_on"] for r in page["items"]] == ["2025-03-10", "2025-02-10"]  # newest first
    assert farmer.get(f"{path}?page_size=500").status_code == 422  # page size is capped

    reading_id = page["items"][0]["id"]
    assert farmer.delete(f"{path}/{reading_id}").json()["reading_count"] == 4
    assert farmer.delete(f"{path}/{reading_id}").status_code == 404


def test_a_rapidly_declining_borewell_raises_alerts_with_advice(farmer):
    history = monthly_history(48, base=30, per_year=5)
    latest = history[-1]["depth_m"]
    borewell = _register(farmer, history=history, critical_depth_m=round(latest + 2))

    assert borewell["status"] == "at-risk"
    alerts = _alerts(farmer)
    by_rule = {alert["rule"]: alert for alert in alerts}
    assert set(by_rule) == {"rapid_decline", "critical_threshold"}
    assert alerts[0]["severity"] == "danger"  # most serious first

    decline = by_rule["rapid_decline"]
    assert decline["title"] == "Water level declining rapidly"
    assert decline["borewell_code"] == "BW-001" and decline["borewell_id"] == borewell["id"]
    assert "m deeper than at this time last year" in decline["body"]
    assert "not a prediction that the borewell will fail" in decline["body"]
    assert decline["read"] is False and decline["raised_on"] == date.today().isoformat()
    assert decline["deliveries"] == [{"channel": "in_app", "status": "delivered"}]

    advice = {item["id"]: item for item in decline["recommendations"]}
    assert {"reduce_pumping", "monitor_more_often", "consult_expert", "recharge_practices"} <= set(advice)
    assert "9 hours a day" in advice["reduce_pumping"]["detail"]  # uses this borewell's own pumping hours

    # No warning ever names a failure date.
    import re

    for alert in alerts:
        assert not re.search(r"will fail (on|by|in) |\b20\d\d\b", alert["body"])

    assert farmer.get("/api/alerts/summary").json() == {"active": 2, "unread": 2}


def test_estimates_never_raise_warnings(farmer):
    borewell = _register(farmer, history=monthly_history(48, per_year=6, kind="estimated"))
    assert borewell["status"] == "no-data"
    assert [alert["rule"] for alert in _alerts(farmer)] == ["needs_measurements"]


def test_an_outdated_record_is_flagged_and_clears_when_a_reading_is_added(farmer):
    stale_end = date.today() - timedelta(days=100)
    borewell = _register(farmer, history=monthly_history(12, end=stale_end))
    assert borewell["status"] == "needs-reading"
    outdated = _alerts(farmer)
    assert [a["rule"] for a in outdated] == ["data_outdated"] and "days ago" in outdated[0]["body"]

    # A new reading in line with the same season a year earlier: nothing else to warn about.
    year_ago = min(borewell["readings"], key=lambda r: abs((date.fromisoformat(r["recorded_on"]) - (date.today() - timedelta(days=365))).days))
    updated = farmer.post(
        f"/api/borewells/{borewell['id']}/readings",
        json={"recorded_on": date.today().isoformat(), "depth_m": year_ago["depth_m"]},
    ).json()
    assert updated["status"] == "healthy"
    assert _alerts(farmer) == []
    cleared = _alerts(farmer, "resolved")
    assert [a["rule"] for a in cleared] == ["data_outdated"] and cleared[0]["resolved_on"] == date.today().isoformat()


def test_the_critical_level_can_be_changed_and_switched_off(farmer):
    history = monthly_history(24)
    latest = history[-1]["depth_m"]
    borewell = _register(farmer, history=history)
    path = f"/api/borewells/{borewell['id']}"
    assert _alerts(farmer) == []

    near = farmer.patch(path, json={"critical_depth_m": latest + 1}).json()
    assert near["status"] == "watch" and _alerts(farmer)[0]["title"] == "Water level approaching your critical level"

    reached = farmer.patch(path, json={"critical_depth_m": latest - 1}).json()
    assert reached["status"] == "at-risk"
    alert = _alerts(farmer)[0]
    assert alert["title"] == "Water level has reached your critical level" and alert["read"] is False

    assert farmer.patch(path, json={"critical_depth_m": 999}).status_code == 422
    assert farmer.patch(path, json={"critical_depth_m": None}).json()["status"] == "healthy"
    assert farmer.patch(path, json={"drilling_depth_m": 5}).status_code == 422  # shallower than its own readings


def test_alerts_can_be_marked_read(farmer):
    _register(farmer, history=monthly_history(48, per_year=5), critical_depth_m=40)
    first, second = _alerts(farmer)[:2]

    assert farmer.post(f"/api/alerts/{first['id']}/read").json()["read"] is True
    assert farmer.get("/api/alerts/summary").json()["unread"] == 1
    assert farmer.post("/api/alerts/read-all").status_code == 204
    assert farmer.get("/api/alerts/summary").json() == {"active": 2, "unread": 0}
    assert farmer.post("/api/alerts/00000000-0000-0000-0000-000000000000/read").status_code == 404
    assert second["id"]


def test_notification_choices_are_saved_and_nothing_claims_to_be_sent(farmer):
    missing = farmer.put("/api/me/notifications", json={"email_enabled": True, "sms_enabled": False})
    assert missing.status_code == 422

    saved = farmer.put(
        "/api/me/notifications", json={"email_enabled": True, "email": "Asha@Example.org", "sms_enabled": True, "phone": "98765 43210"}
    ).json()
    assert saved["email"] == "asha@example.org" and saved["sms_enabled"] is True
    channels = {c["id"]: c for c in saved["channels"]}
    assert channels["in_app"]["connected"] is True
    assert channels["email"] == {**channels["email"], "connected": False, "wanted": True}
    assert "not connected" in channels["sms"]["reason"]

    _register(farmer, history=monthly_history(48, per_year=5))
    deliveries = _alerts(farmer)[0]["deliveries"]
    assert [(d["channel"], d["status"]) for d in deliveries] == [("in_app", "delivered"), ("email", "not_sent"), ("sms", "not_sent")]


def test_the_risk_report_summarises_every_borewell(farmer):
    _register(farmer, name="Steady", history=monthly_history(36))
    _register(farmer, name="Falling", history=monthly_history(48, per_year=5))
    _register(farmer, name="New")

    report = farmer.get("/api/reports/borewell-risk").json()
    assert report["borewell_count"] == 3 and report["needing_attention"] == 2
    rows = {row["name"]: row for row in report["borewells"]}
    assert rows["Steady"]["status"] == "healthy" and rows["Steady"]["warnings"] == []
    assert abs(rows["Steady"]["change_over_year_m"]) < 0.5
    assert rows["Falling"]["status"] == "at-risk" and rows["Falling"]["change_over_year_m"] >= 4
    assert any(item["id"] == "consult_expert" for item in rows["Falling"]["recommendations"])
    assert rows["New"]["status"] == "no-data" and rows["New"]["last_measured_on"] is None
    assert "does not predict" in report["note"]


def test_deleting_a_borewell_removes_its_readings_and_alerts(farmer):
    borewell = _register(farmer, history=monthly_history(48, per_year=5))
    assert _alerts(farmer)
    assert farmer.delete(f"/api/borewells/{borewell['id']}").status_code == 204
    assert farmer.get(f"/api/borewells/{borewell['id']}").status_code == 404
    assert _alerts(farmer) == [] and _alerts(farmer, "resolved") == []
