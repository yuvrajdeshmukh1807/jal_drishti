"""A farmer sees only their own records, and only administrators reach the admin routes."""

from __future__ import annotations

from datetime import date

from sqlalchemy import select, update

from jaldrishti_api import db as database
from jaldrishti_api.models import AuditLog, User
from tests.api.conftest import BOREWELL, monthly_history

ADMIN_ROUTES = (
    "/api/admin/summary",
    "/api/admin/users",
    "/api/admin/borewells",
    "/api/admin/predictions",
    "/api/admin/models",
    "/api/admin/data-sources",
    "/api/admin/analytics/regions",
    "/api/admin/audit-logs",
)


def test_one_farmer_cannot_see_or_change_another_farmers_records(register):
    asha = register("asha@example.org", "Asha")
    ravi = register("ravi@example.org", "Ravi")

    borewell = asha.post("/api/borewells", json={**BOREWELL, "history": monthly_history(48, per_year=5)}).json()
    farm = asha.post("/api/farms", json={"name": "Home farm", "latitude": 19.8, "longitude": 75.86, "district": "Jalna"}).json()
    alert = asha.get("/api/alerts").json()["items"][0]
    reading = borewell["readings"][0]
    base = f"/api/borewells/{borewell['id']}"

    # To Ravi, Asha's records look exactly like records that do not exist.
    assert ravi.get(base).status_code == 404
    assert ravi.patch(base, json={"name": "Mine now"}).status_code == 404
    assert ravi.delete(base).status_code == 404
    assert ravi.get(f"{base}/readings").status_code == 404
    assert ravi.post(f"{base}/readings", json={"recorded_on": date.today().isoformat(), "depth_m": 1}).status_code == 404
    assert ravi.delete(f"{base}/readings/{reading['id']}").status_code == 404
    assert ravi.post(f"/api/alerts/{alert['id']}/read").status_code == 404
    assert ravi.patch(f"/api/farms/{farm['id']}", json={"name": "x"}).status_code == 404
    assert ravi.delete(f"/api/farms/{farm['id']}").status_code == 404

    # His own lists are empty, and nothing of Asha's leaks through shared endpoints.
    assert ravi.get("/api/borewells").json()["items"] == []
    assert ravi.get("/api/alerts").json()["items"] == []
    assert ravi.get("/api/farms").json()["items"] == []
    assert ravi.get("/api/reports/borewell-risk").json()["borewell_count"] == 0
    assert ravi.get("/api/me").json()["farm"] is None
    nearby = ravi.get("/api/geo/point?lat=19.8012&lng=75.8636").json()
    assert nearby["own_borewells_nearby"] == 0  # Asha's borewell at this very spot is not counted for Ravi

    # Asha's data is untouched.
    assert asha.get(base).json()["name"] == BOREWELL["name"]
    assert asha.get("/api/geo/point?lat=19.8012&lng=75.8636").json()["own_borewells_nearby"] == 1


def test_only_administrators_reach_admin_routes(farmer, admin):
    for path in ADMIN_ROUTES:
        refused = farmer.get(path)
        assert refused.status_code == 403, path
        assert refused.json()["error"]["code"] == "forbidden"
        assert admin.get(path).status_code == 200, path

    assert farmer.patch(f"/api/admin/users/{admin.id}", json={"role": "farmer"}).status_code == 403
    assert farmer.delete("/api/admin/geological-records?source=x").status_code == 403


def test_the_role_is_checked_against_the_database_on_every_request(farmer):
    """The token still says 'farmer', but permission follows the stored role, in both directions."""
    assert farmer.get("/api/admin/summary").status_code == 403
    with database.session_factory()() as session:
        session.execute(update(User).where(User.email == farmer.email).values(role="admin"))
        session.commit()
    assert farmer.get("/api/admin/summary").status_code == 200
    with database.session_factory()() as session:
        session.execute(update(User).where(User.email == farmer.email).values(role="farmer"))
        session.commit()
    assert farmer.get("/api/admin/summary").status_code == 403


def test_admin_can_manage_users_and_a_deactivated_user_is_signed_out(register, admin, new_client):
    asha = register("asha@example.org", "Asha Patil")
    register("ravi@example.org", "Ravi Kulkarni")
    asha.post("/api/borewells", json=BOREWELL)

    users = admin.get("/api/admin/users?page_size=2").json()
    assert users["page"]["total"] == 3 and users["page"]["pages"] == 2 and len(users["items"]) == 2
    found = admin.get("/api/admin/users?q=ASHA").json()["items"]
    assert [u["email"] for u in found] == ["asha@example.org"] and found[0]["borewell_count"] == 1
    assert "password_hash" not in found[0]
    assert admin.get("/api/admin/users?q=100%25").json()["items"] == []  # wildcards in a search are treated as text

    deactivated = admin.patch(f"/api/admin/users/{asha.id}", json={"is_active": False})
    assert deactivated.status_code == 200 and deactivated.json()["is_active"] is False
    assert asha.get("/api/me").status_code == 401  # signed out everywhere, immediately
    blocked = new_client().post("/api/auth/login", json={"email": asha.email, "password": "correct horse battery"})
    assert blocked.status_code == 403 and blocked.json()["error"]["code"] == "account_inactive"

    assert admin.patch(f"/api/admin/users/{asha.id}", json={"is_active": True, "role": "admin"}).json()["role"] == "admin"
    assert admin.patch(f"/api/admin/users/{admin.id}", json={"is_active": False}).status_code == 400  # not yourself
    assert admin.patch(f"/api/admin/users/{admin.id}", json={"role": "farmer"}).status_code == 400
    assert admin.patch("/api/admin/users/00000000-0000-0000-0000-000000000000", json={"is_active": False}).status_code == 404

    with database.session_factory()() as session:
        logged = session.scalars(select(AuditLog).where(AuditLog.action == "admin.user_updated")).all()
        assert len(logged) == 2 and logged[0].actor_email == "admin@example.org"


def test_admin_borewell_access_is_recorded(register, admin):
    asha = register("asha@example.org", "Asha")
    borewell = asha.post("/api/borewells", json={**BOREWELL, "history": monthly_history(48, per_year=5)}).json()

    listed = admin.get("/api/admin/borewells?q=home").json()["items"]
    assert len(listed) == 1
    assert listed[0]["owner"]["email"] == "asha@example.org" and listed[0]["status"] == "at-risk"

    assert admin.delete(f"/api/admin/borewells/{borewell['id']}").status_code == 204
    assert asha.get("/api/borewells").json()["items"] == []

    actions = [log["action"] for log in admin.get("/api/admin/audit-logs?page_size=50").json()["items"]]
    assert "admin.borewells_viewed" in actions and "admin.borewell_deleted" in actions
    only_deletes = admin.get("/api/admin/audit-logs?action=borewell_deleted").json()["items"]
    assert {log["action"] for log in only_deletes} == {"admin.borewell_deleted"}
