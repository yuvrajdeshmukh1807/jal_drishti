"""Registration, login, sessions, logout and password handling."""

from __future__ import annotations

from sqlalchemy import select, text

from jaldrishti_api import db as database
from jaldrishti_api import security
from jaldrishti_api.deps import limiter
from jaldrishti_api.models import AuditLog, User, UserSession
from tests.api.conftest import PASSWORD


def _error(response) -> dict:
    body = response.json()
    assert set(body) == {"error"} and {"code", "message", "details"} <= set(body["error"])
    return body["error"]


def test_register_signs_in_and_hashes_the_password(new_client):
    client = new_client()
    response = client.post(
        "/api/auth/register", json={"email": "Asha@Example.org", "password": PASSWORD, "full_name": "  Asha Patil "}
    )
    assert response.status_code == 201
    body = response.json()
    assert body["user"]["email"] == "asha@example.org"  # stored in lower case
    assert body["user"]["full_name"] == "Asha Patil"
    assert body["user"]["role"] == "farmer"
    assert body["token_type"] == "bearer" and body["expires_in"] > 0
    assert "password" not in str(body).lower().replace("password_hash", "")

    cookie = response.headers["set-cookie"]
    assert "jaldrishti_refresh=" in cookie and "HttpOnly" in cookie and "SameSite=strict" in cookie and "Path=/api/auth" in cookie

    with database.session_factory()() as session:
        user = session.scalar(select(User).where(User.email == "asha@example.org"))
        assert user.password_hash.startswith("$argon2id$") and PASSWORD not in user.password_hash
        token_hash = session.scalar(select(UserSession.refresh_token_hash))
        assert len(token_hash) == 64 and token_hash not in cookie  # only a hash of the refresh token is stored

    me = client.get("/api/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200 and me.json()["user"]["email"] == "asha@example.org"
    assert me.json()["farm"] is None


def test_register_rejects_bad_input_with_a_consistent_error(new_client, farmer):
    client = new_client()
    duplicate = client.post("/api/auth/register", json={"email": farmer.email, "password": PASSWORD, "full_name": "Again"})
    assert duplicate.status_code == 409 and _error(duplicate)["code"] == "email_taken"

    weak = client.post("/api/auth/register", json={"email": "b@example.org", "password": "password", "full_name": "B"})
    assert weak.status_code == 422
    error = _error(weak)
    assert error["code"] == "validation_error" and error["details"][0]["field"] == "password"

    short = client.post("/api/auth/register", json={"email": "not-an-email", "password": "abc", "full_name": ""})
    assert short.status_code == 422 and {d["field"] for d in _error(short)["details"]} == {"email", "password", "full_name"}

    # Nobody can give themselves a role at sign-up.
    sneaky = client.post(
        "/api/auth/register", json={"email": "c@example.org", "password": PASSWORD, "full_name": "C", "role": "admin"}
    )
    assert sneaky.status_code == 422


def test_login_gives_the_same_answer_for_a_wrong_email_and_a_wrong_password(new_client, farmer):
    client = new_client()
    wrong_password = client.post("/api/auth/login", json={"email": farmer.email, "password": "not the password"})
    unknown_email = client.post("/api/auth/login", json={"email": "nobody@example.org", "password": PASSWORD})
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert _error(wrong_password) == _error(unknown_email)

    good = client.post("/api/auth/login", json={"email": farmer.email.upper(), "password": PASSWORD})
    assert good.status_code == 200 and good.json()["user"]["id"] == farmer.id

    with database.session_factory()() as session:
        actions = session.scalars(select(AuditLog.action)).all()
        assert {"auth.register", "auth.login_failed", "auth.login"} <= set(actions)


def test_protected_routes_need_a_valid_token(new_client, farmer):
    client = new_client()
    for path in ("/api/me", "/api/borewells", "/api/alerts", "/api/predictions", "/api/reports/borewell-risk", "/api/model/status"):
        assert client.get(path).status_code == 401, path
        assert client.get(path, headers={"Authorization": "Bearer not.a.token"}).status_code == 401, path
    assert _error(client.get("/api/me"))["code"] == "not_authenticated"

    # A token signed with a different secret is refused.
    import jwt

    forged = jwt.encode({"sub": farmer.id, "sid": farmer.id, "type": "access", "exp": 9999999999}, "x" * 40, algorithm="HS256")
    assert client.get("/api/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_refresh_rotates_the_token_and_logout_ends_the_session_at_once(farmer):
    client = farmer.client
    old_cookie = client.cookies.get("jaldrishti_refresh")

    refreshed = client.post("/api/auth/refresh")
    assert refreshed.status_code == 200
    new_token = refreshed.json()["access_token"]
    assert client.cookies.get("jaldrishti_refresh") != old_cookie

    # The replaced token is honoured for a few seconds only (for tabs that refreshed together), then never again.
    with database.get_engine().begin() as connection:
        connection.execute(text("UPDATE user_sessions SET rotated_at = rotated_at - interval '1 minute'"))
    client.cookies.set("jaldrishti_refresh", old_cookie, path="/api/auth")
    assert client.post("/api/auth/refresh").status_code == 401

    assert client.get("/api/me", headers={"Authorization": f"Bearer {new_token}"}).status_code == 200

    # Sign in again, then log out: the access token dies immediately, not at expiry.
    client.cookies.clear()
    login = client.post("/api/auth/login", json={"email": farmer.email, "password": PASSWORD}).json()
    headers = {"Authorization": f"Bearer {login['access_token']}"}
    assert client.get("/api/me", headers=headers).status_code == 200
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/me", headers=headers).status_code == 401
    assert client.post("/api/auth/refresh").status_code == 401


def test_logout_works_from_the_access_token_alone(new_client, farmer):
    """Even without the cookie (for example, blocked by the browser), logging out ends the session."""
    other = new_client()
    login = other.post("/api/auth/login", json={"email": farmer.email, "password": PASSWORD}).json()
    headers = {"Authorization": f"Bearer {login['access_token']}"}
    other.cookies.clear()
    assert other.post("/api/auth/logout", headers=headers).status_code == 204
    assert other.get("/api/me", headers=headers).status_code == 401
    assert farmer.get("/api/me").status_code == 200  # the other device is unaffected


def test_changing_the_password_signs_out_other_devices(new_client, farmer):
    other = new_client()
    other_login = other.post("/api/auth/login", json={"email": farmer.email, "password": PASSWORD}).json()
    other_headers = {"Authorization": f"Bearer {other_login['access_token']}"}

    wrong = farmer.post("/api/auth/change-password", json={"current_password": "nope", "new_password": "a brand new phrase"})
    assert wrong.status_code == 400
    changed = farmer.post("/api/auth/change-password", json={"current_password": PASSWORD, "new_password": "a brand new phrase"})
    assert changed.status_code == 204

    assert farmer.get("/api/me").status_code == 200  # this device stays signed in
    assert other.get("/api/me", headers=other_headers).status_code == 401
    assert other.post("/api/auth/login", json={"email": farmer.email, "password": PASSWORD}).status_code == 401
    assert other.post("/api/auth/login", json={"email": farmer.email, "password": "a brand new phrase"}).status_code == 200


def test_login_is_rate_limited(new_client):
    """Per address, whichever accounts are tried. (The per-account limit is tested separately.)"""
    client = new_client()
    limiter.enabled = True
    limiter.reset()
    try:
        statuses = [
            client.post("/api/auth/login", json={"email": f"nobody{attempt}@example.org", "password": "wrong"}).status_code
            for attempt in range(14)
        ]
    finally:
        limiter.enabled = False
        limiter.reset()
    assert statuses[:10] == [401] * 10
    assert 429 in statuses[10:]


def test_security_headers_and_cors(new_client):
    client = new_client()
    response = client.get("/health")
    assert response.json() == {"status": "ok", "database": "ok", "postgis": response.json()["postgis"]}
    assert response.headers["x-content-type-options"] == "nosniff" and response.headers["x-frame-options"] == "DENY"

    allowed = client.options(
        "/api/me", headers={"Origin": "http://localhost:5180", "Access-Control-Request-Method": "GET"}
    )
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5180"
    assert allowed.headers.get("access-control-allow-credentials") == "true"
    refused = client.options("/api/me", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"})
    assert "access-control-allow-origin" not in refused.headers


def test_password_helpers():
    hashed = security.hash_password("a long passphrase")
    assert security.verify_password("a long passphrase", hashed)
    assert not security.verify_password("wrong", hashed)
    assert not security.verify_password("anything", None)  # unknown user: still does the work, still fails
