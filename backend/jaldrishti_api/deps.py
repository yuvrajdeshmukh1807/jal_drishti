"""Shared request dependencies: who is calling, what they may do, and pagination."""

from __future__ import annotations

import math
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated, Any

from fastapi import Depends, Query, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from jaldrishti_api import security
from jaldrishti_api.db import get_db
from jaldrishti_api.errors import ApiError
from jaldrishti_api.models import AuditLog, User, UserSession
from jaldrishti_api.settings import get_settings

Db = Annotated[Session, Depends(get_db)]

_settings = get_settings()

#: Per-client request limits. In-memory, so each server process counts separately;
#: use a shared store (Redis) when running more than one process.
limiter = Limiter(
    key_func=get_remote_address,
    default_limits=[_settings.rate_limit_default],
    enabled=_settings.rate_limit_enabled,
)

_bearer = HTTPBearer(auto_error=False)


@dataclass
class Caller:
    """The authenticated user and the session their token belongs to."""

    user: User
    session_id: uuid.UUID

    @property
    def is_admin(self) -> bool:
        return self.user.role == "admin"


def client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def get_caller(
    db: Db, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
) -> Caller:
    """Require a valid access token whose session has not been revoked and whose user is active."""
    unauthenticated = ApiError(401, "Please sign in to continue.")
    if credentials is None:
        raise unauthenticated
    payload = security.decode_access_token(credentials.credentials)
    if payload is None:
        raise unauthenticated

    try:
        user_id, session_id = uuid.UUID(payload["sub"]), uuid.UUID(payload["sid"])
    except (ValueError, KeyError) as error:
        raise unauthenticated from error

    row = db.execute(
        select(User, UserSession)
        .join(UserSession, UserSession.user_id == User.id)
        .where(User.id == user_id, UserSession.id == session_id)
    ).first()
    if row is None:
        raise unauthenticated
    user, session = row
    if session.revoked_at is not None or session.expires_at <= security.now() or not user.is_active:
        raise unauthenticated
    return Caller(user=user, session_id=session.id)


CurrentCaller = Annotated[Caller, Depends(get_caller)]


def require_role(*roles: str) -> Callable[[Caller], Caller]:
    """Allow only the given roles. The role is read from the database on every request, not trusted from the token."""

    def check(caller: CurrentCaller) -> Caller:
        if caller.user.role not in roles:
            raise ApiError(403, "You do not have permission to do this.")
        return caller

    return check


AdminCaller = Annotated[Caller, Depends(require_role("admin"))]


# ------------------------------------------------------------------ pagination


@dataclass
class Page:
    page: int
    page_size: int

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size


def page_params(
    page: Annotated[int, Query(ge=1, description="Page number, starting at 1")] = 1,
    page_size: Annotated[int, Query(ge=1, le=100, description="Items per page, at most 100")] = 20,
) -> Page:
    return Page(page=page, page_size=page_size)


Paging = Annotated[Page, Depends(page_params)]


def paginate(db: Session, statement: Select, page: Page, serialize: Callable[[Any], dict], scalars: bool = True) -> dict:
    """Run a list query one page at a time. Every list endpoint returns this same shape."""
    total = db.scalar(select(func.count()).select_from(statement.order_by(None).subquery())) or 0
    result = db.execute(statement.limit(page.page_size).offset(page.offset))
    rows = result.scalars().all() if scalars else result.all()
    return {
        "items": [serialize(row) for row in rows],
        "page": {
            "page": page.page,
            "page_size": page.page_size,
            "total": total,
            "pages": max(1, math.ceil(total / page.page_size)),
        },
    }


# ----------------------------------------------------------------------- audit


def audit(
    db: Session,
    action: str,
    *,
    actor: User | None = None,
    actor_email: str | None = None,
    entity_type: str | None = None,
    entity_id: Any = None,
    detail: dict | None = None,
    request: Request | None = None,
) -> None:
    """Record an action. Never pass passwords, tokens or measurement values in `detail`."""
    db.add(
        AuditLog(
            actor_id=actor.id if actor else None,
            actor_email=actor.email if actor else actor_email,
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id) if entity_id is not None else None,
            detail=detail or {},
            ip=client_ip(request) if request else None,
        )
    )
