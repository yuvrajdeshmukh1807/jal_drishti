"""Registration, login, token refresh, logout and password change."""

from __future__ import annotations

import uuid
from datetime import timedelta

from fastapi import APIRouter, Request, Response
from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from jaldrishti_api import security
from jaldrishti_api.deps import CurrentCaller, Db, audit, client_ip, limiter
from jaldrishti_api.errors import ApiError
from jaldrishti_api.models import AuditLog, FarmerProfile, User, UserSession
from jaldrishti_api.schemas import LoginIn, PasswordChangeIn, RegisterIn
from jaldrishti_api.serializers import user_out
from jaldrishti_api.settings import get_settings

router = APIRouter(prefix="/api/auth", tags=["authentication"])
AUTH_LIMIT = get_settings().rate_limit_auth
REFRESH_LIMIT = get_settings().rate_limit_refresh
#: How long the token a refresh replaced is still recognised, for tabs that refreshed at the same moment.
ROTATION_GRACE = timedelta(seconds=30)


def _start_session(db: Session, user: User, request: Request, response: Response) -> dict:
    """Create a session row, set the refresh cookie, and return the access token payload."""
    refresh_token, refresh_hash = security.new_refresh_token()
    session = UserSession(
        user_id=user.id,
        refresh_token_hash=refresh_hash,
        expires_at=security.refresh_expiry(),
        user_agent=(request.headers.get("user-agent") or "")[:255] or None,
        ip=client_ip(request),
    )
    db.add(session)
    db.flush()
    access_token, expires_in = security.create_access_token(user.id, session.id, user.role)
    security.set_refresh_cookie(response, refresh_token)
    return {"user": user_out(user), "access_token": access_token, "token_type": "bearer", "expires_in": expires_in}


@router.post("/register", status_code=201)
@limiter.limit(AUTH_LIMIT)
def register(request: Request, response: Response, body: RegisterIn, db: Db) -> dict:
    """Create a farmer account and sign in. Administrator accounts are created from the command line only."""
    email = body.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise ApiError(409, "An account with this email already exists. Try signing in instead.", "email_taken")

    user = User(email=email, password_hash=security.hash_password(body.password), full_name=body.full_name, role="farmer")
    user.profile = FarmerProfile()
    db.add(user)
    try:
        db.flush()
    except IntegrityError as error:  # the same email registered at the same moment
        db.rollback()
        raise ApiError(409, "An account with this email already exists. Try signing in instead.", "email_taken") from error
    user.last_login_at = security.now()
    audit(db, "auth.register", actor=user, entity_type="user", entity_id=user.id, request=request)
    return _start_session(db, user, request, response)


@router.post("/login")
@limiter.limit(AUTH_LIMIT)
def login(request: Request, response: Response, body: LoginIn, db: Db) -> dict:
    email = body.email.lower()
    settings = get_settings()
    # Guessing is limited per account as well as per address: an attacker with many addresses is still slowed.
    recent_failures = db.scalar(
        select(func.count())
        .select_from(AuditLog)
        .where(
            AuditLog.actor_email == email,
            AuditLog.action == "auth.login_failed",
            AuditLog.at > security.now() - timedelta(minutes=settings.login_failure_window_minutes),
        )
    )
    if (recent_failures or 0) >= settings.login_max_failures:
        raise ApiError(
            429,
            f"Too many failed attempts. Please wait {settings.login_failure_window_minutes} minutes and try again.",
            "too_many_attempts",
        )
    user = db.scalar(select(User).where(User.email == email))
    # Same message and same work whether the email or the password is wrong.
    if not security.verify_password(body.password, user.password_hash if user else None) or user is None:
        audit(db, "auth.login_failed", actor_email=email, request=request)
        db.commit()
        raise ApiError(401, "Incorrect email or password.", "invalid_credentials")
    if not user.is_active:
        audit(db, "auth.login_blocked", actor=user, request=request)
        db.commit()
        raise ApiError(403, "This account has been deactivated. Contact support.", "account_inactive")

    if security.needs_rehash(user.password_hash):
        user.password_hash = security.hash_password(body.password)
    user.last_login_at = security.now()
    audit(db, "auth.login", actor=user, request=request)
    return _start_session(db, user, request, response)


@router.post("/refresh")
@limiter.limit(REFRESH_LIMIT)
def refresh(request: Request, response: Response, db: Db) -> dict:
    """Exchange the refresh cookie for a new access token. The refresh token is replaced each time."""
    token = request.cookies.get(security.REFRESH_COOKIE)
    presented = security.hash_refresh_token(token) if token else None
    # The row is locked, so two requests carrying the same cookie are handled one after the other.
    session = (
        db.scalar(
            select(UserSession)
            .where(or_(UserSession.refresh_token_hash == presented, UserSession.previous_refresh_token_hash == presented))
            .with_for_update()
        )
        if presented
        else None
    )
    # The replaced token is honoured only briefly; after that it is as good as unknown.
    superseded = session is not None and session.refresh_token_hash != presented
    if superseded and (session.rotated_at is None or security.now() - session.rotated_at > ROTATION_GRACE):
        session = None
    user = db.get(User, session.user_id) if session else None
    if (
        session is None
        or user is None
        or session.revoked_at is not None
        or session.expires_at <= security.now()
        or not user.is_active
    ):
        security.clear_refresh_cookie(response)
        error = ApiError(401, "Your session has ended. Please sign in again.", "session_expired")
        raise error

    access_token, expires_in = security.create_access_token(user.id, session.id, user.role)
    if not superseded:
        new_token, new_hash = security.new_refresh_token()
        session.previous_refresh_token_hash = session.refresh_token_hash
        session.rotated_at = security.now()
        session.refresh_token_hash = new_hash
        session.expires_at = security.refresh_expiry()
        security.set_refresh_cookie(response, new_token)
    # Otherwise another request has just replaced the token and the browser already holds the new cookie.
    return {"user": user_out(user), "access_token": access_token, "token_type": "bearer", "expires_in": expires_in}


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Db) -> None:
    """End this login. The session is revoked, so its access token stops working immediately.

    The session is found from the refresh cookie and from the access token, so
    logout works even if one of them is missing or stale.
    """
    sessions: dict = {}
    token = request.cookies.get(security.REFRESH_COOKIE)
    if token:
        by_cookie = db.scalar(
            select(UserSession).where(UserSession.refresh_token_hash == security.hash_refresh_token(token))
        )
        if by_cookie:
            sessions[by_cookie.id] = by_cookie

    scheme, _, bearer = (request.headers.get("authorization") or "").partition(" ")
    payload = security.decode_access_token(bearer) if scheme.lower() == "bearer" and bearer else None
    if payload:
        try:
            by_token = db.get(UserSession, uuid.UUID(payload["sid"]))
        except (ValueError, KeyError):
            by_token = None
        if by_token:
            sessions[by_token.id] = by_token

    for session in sessions.values():
        if session.revoked_at is None:
            session.revoked_at = security.now()
            audit(db, "auth.logout", actor=db.get(User, session.user_id), request=request)
    security.clear_refresh_cookie(response)


@router.get("/me")
def me(caller: CurrentCaller) -> dict:
    return user_out(caller.user)


@router.post("/change-password", status_code=204)
@limiter.limit(AUTH_LIMIT)
def change_password(request: Request, body: PasswordChangeIn, caller: CurrentCaller, db: Db) -> None:
    """Change the password and sign out every other device."""
    user = caller.user
    if not security.verify_password(body.current_password, user.password_hash):
        raise ApiError(400, "The current password is not correct.", "invalid_credentials")
    user.password_hash = security.hash_password(body.new_password)
    db.execute(
        update(UserSession)
        .where(UserSession.user_id == user.id, UserSession.id != caller.session_id, UserSession.revoked_at.is_(None))
        .values(revoked_at=security.now())
    )
    audit(db, "auth.password_changed", actor=user, request=request)
