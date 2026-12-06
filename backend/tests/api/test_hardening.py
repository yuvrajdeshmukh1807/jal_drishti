"""Behaviour under concurrency and abuse: parallel requests, repeated guesses, oversized uploads."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import text

from jaldrishti_api import db as database
from jaldrishti_api import security
from jaldrishti_api.routers.me import DASHBOARD_BOREWELLS
from jaldrishti_api.settings import get_settings
from tests.api.conftest import PASSWORD

BOREWELL = {"name": "North field", "location_description": "By the neem tree", "drilling_depth_m": 80}


def test_parallel_page_requests_raise_each_alert_once(farmer, engine):
    """A page load sends several requests together. Each runs the rules; none may fail, and no alert may be doubled."""
    assert farmer.post("/api/borewells", json=BOREWELL).status_code == 201
    paths = [
        "/api/me/dashboard",
        "/api/borewells?with_readings=true",
        "/api/alerts?state=active",
        "/api/alerts?state=resolved",
        "/api/alerts/summary",
        "/api/reports/borewell-risk",
    ]
    for _ in range(4):
        with engine.begin() as connection:  # as if the alert had just become due
            connection.execute(text("DELETE FROM alerts"))
        with ThreadPoolExecutor(len(paths)) as pool:
            statuses = list(pool.map(lambda path: farmer.get(path).status_code, paths))
        assert statuses == [200] * len(paths)
        with engine.begin() as connection:
            assert connection.execute(text("SELECT count(*) FROM alerts WHERE resolved_on IS NULL")).scalar() == 1


def test_borewells_registered_together_get_different_codes(farmer):
    with ThreadPoolExecutor(4) as pool:
        responses = list(pool.map(lambda _: farmer.post("/api/borewells", json=BOREWELL), range(4)))
    assert [response.status_code for response in responses] == [201] * 4
    assert sorted(response.json()["code"] for response in responses) == ["BW-001", "BW-002", "BW-003", "BW-004"]


def test_two_tabs_refreshing_at_once_both_stay_signed_in(farmer, new_client):
    cookie = farmer.client.cookies.get(security.REFRESH_COOKIE)

    def refresh(_):
        client = new_client()
        client.cookies.set(security.REFRESH_COOKIE, cookie)
        return client.post("/api/auth/refresh")

    with ThreadPoolExecutor(2) as pool:
        first, second = pool.map(refresh, range(2))
    assert first.status_code == 200 and second.status_code == 200
    # Exactly one of them replaced the token; the other was told to keep using the browser's cookie.
    replaced = [response for response in (first, second) if "set-cookie" in response.headers]
    assert len(replaced) == 1

    # The token that is now current keeps working.
    client = new_client()
    client.cookies.set(security.REFRESH_COOKIE, replaced[0].cookies.get(security.REFRESH_COOKIE))
    assert client.post("/api/auth/refresh").status_code == 200


def test_a_replaced_refresh_token_stops_working_after_the_grace_period(farmer, new_client, engine):
    old = farmer.client.cookies.get(security.REFRESH_COOKIE)
    assert farmer.client.post("/api/auth/refresh").status_code == 200
    with engine.begin() as connection:  # as if a minute had passed
        connection.execute(text("UPDATE user_sessions SET rotated_at = rotated_at - interval '1 minute'"))
    client = new_client()
    client.cookies.set(security.REFRESH_COOKIE, old)
    response = client.post("/api/auth/refresh")
    assert response.status_code == 401 and response.json()["error"]["code"] == "session_expired"


def test_repeated_wrong_passwords_lock_the_account_for_a_while(farmer, new_client, engine):
    limit = get_settings().login_max_failures
    client = new_client()
    for _ in range(limit):
        assert client.post("/api/auth/login", json={"email": farmer.email, "password": "wrong password"}).status_code == 401
    # Now even the right password is refused, from any browser.
    blocked = new_client().post("/api/auth/login", json={"email": farmer.email, "password": PASSWORD})
    assert blocked.status_code == 429 and blocked.json()["error"]["code"] == "too_many_attempts"
    # Other accounts are not affected, and the existing session carries on.
    assert farmer.get("/api/me").status_code == 200

    with engine.begin() as connection:  # once the window has passed
        connection.execute(text("UPDATE audit_logs SET at = at - interval '1 day'"))
    assert new_client().post("/api/auth/login", json={"email": farmer.email, "password": PASSWORD}).status_code == 200


def test_oversized_requests_are_refused(farmer):
    huge = {**BOREWELL, "name": "x" * 400_000}
    response = farmer.post("/api/borewells", json=huge)
    assert response.status_code == 413 and response.json()["error"]["code"] == "too_large"
    # Sent in pieces with no declared length, it is still counted.
    chunks = (b'{"name": "' + b"x" * 400_000 + b'"}' for _ in range(1))
    streamed = farmer.client.post(
        "/api/borewells", content=chunks, headers={**farmer.headers, "Content-Type": "application/json"}
    )
    assert streamed.status_code == 413


def test_the_dashboard_returns_only_the_callers_records_in_one_request(farmer, register):
    other = register("ravi@example.org", "Ravi Kale")
    assert other.post("/api/borewells", json={**BOREWELL, "name": "Ravi's well"}).status_code == 201
    created = farmer.post(
        "/api/borewells",
        json={**BOREWELL, "history": [{"recorded_on": "2024-01-10", "depth_m": 20.0, "kind": "measured"}]},
    ).json()

    body = farmer.get("/api/me/dashboard").json()
    assert body["user"]["email"] == farmer.email and body["farm"] is None
    assert [borewell["id"] for borewell in body["borewells"]] == [created["id"]]
    assert body["borewells"][0]["readings"][0]["depth_m"] == 20.0
    assert [alert["rule"] for alert in body["alerts"]["active"]] == ["data_outdated"]
    assert all(alert["borewell_id"] == created["id"] for alert in body["alerts"]["active"])
    assert body["alerts"]["resolved"] == [] or all(alert["borewell_id"] == created["id"] for alert in body["alerts"]["resolved"])
    assert {channel["id"] for channel in body["channels"]} == {"in_app", "email", "sms"}
    assert "Ravi" not in str(body)
    assert DASHBOARD_BOREWELLS >= 100

    assert database.get_engine() is not None
    assert farmer.client.get("/api/me/dashboard").status_code == 401  # no token, no data


def test_failure_risk_for_a_borewell_uses_its_own_measured_record(farmer, register):
    other = register("ravi@example.org", "Ravi Kale")
    history = [{"recorded_on": f"{year}-{month:02d}-15", "depth_m": depth, "kind": "measured"}
               for year in (2025, 2026) for month, depth in ((5, 34.0), (11, 24.0))]
    history.append({"recorded_on": "2026-04-01", "depth_m": 70.0, "kind": "estimated"})
    created = farmer.post(
        "/api/borewells",
        json={**BOREWELL, "latitude": 19.85, "longitude": 75.9, "installed_on": "2018-06-01",
              "pump": {"type": "submersible", "power_hp": 5, "hours_per_day": 6}, "history": history},
    ).json()
    path = f"/api/borewells/{created['id']}/failure-risk"

    # Someone else's borewell does not exist as far as this route is concerned.
    assert other.post(path, json={}).status_code == 404
    assert farmer.client.post(path, json={}).status_code == 401
    assert farmer.post(path, json={"lithology": "marble"}).status_code == 422

    body = farmer.post(path, json={"lithology": "weathered_basalt", "annual_rainfall_mm": 720}).json()
    assert body["model"]["name"] == "failure_risk" and body["demonstration_only"] is True
    assert body["status"] in ("ok", "insufficient_data")
    used = body["from_records"]
    # The estimated 70 m reading is ignored: only measured levels are passed on.
    assert used == {**used, "position_from": "borewell", "measured_readings": 4, "pre_monsoon_depth_m": 34.0,
                    "post_monsoon_depth_m": 24.0, "last_measured_on": "2026-11-15", "pump_hours_per_day": 6}
    assert "will fail on" not in str(body).lower()
    # It is stored in the caller's history, and nobody else's.
    assert farmer.get("/api/predictions").json()["items"][0]["kind"] == "failure_risk"
    assert other.get("/api/predictions").json()["page"]["total"] == 0


def test_failure_risk_needs_a_position_from_the_borewell_or_the_farm(farmer):
    created = farmer.post("/api/borewells", json=BOREWELL).json()
    path = f"/api/borewells/{created['id']}/failure-risk"
    refused = farmer.post(path, json={})
    assert refused.status_code == 422 and refused.json()["error"]["code"] == "position_missing"
    assert farmer.post("/api/farms", json={"name": "Home", "latitude": 19.85, "longitude": 75.9}).status_code == 201
    assert farmer.post(path, json={}).json()["from_records"]["position_from"] == "farm"


def test_failure_risk_trend_is_averaged_over_the_years_on_record(farmer):
    """Three years of readings falling 2 m a year: the trend passed on is 2 m a year, not one year's change alone."""
    history = [{"recorded_on": f"{year}-11-15", "depth_m": 10.0 + 2.0 * (year - 2023), "kind": "measured"} for year in (2023, 2024, 2025, 2026)]
    created = farmer.post("/api/borewells", json={**BOREWELL, "latitude": 19.85, "longitude": 75.9, "history": history}).json()
    used = farmer.post(f"/api/borewells/{created['id']}/failure-risk", json={}).json()["from_records"]
    assert used["trend_m_per_year"] == 2.0 and used["trend_over_years"] == 3
    assert used["change_over_year_m"] == 2.0
