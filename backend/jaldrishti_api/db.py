"""Database engine and session handling."""

from __future__ import annotations

from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from jaldrishti_api.settings import get_settings


class Base(DeclarativeBase):
    pass


_engine: Engine | None = None
_factory: sessionmaker[Session] | None = None


def configure(database_url: str | None = None) -> Engine:
    """Create (or replace) the engine. Tests call this with the test database."""
    global _engine, _factory
    if _engine is not None:
        _engine.dispose()
    _engine = create_engine(database_url or get_settings().database_url, pool_pre_ping=True, future=True)
    _factory = sessionmaker(bind=_engine, expire_on_commit=False, autoflush=False)
    return _engine


def get_engine() -> Engine:
    return _engine or configure()


def session_factory() -> sessionmaker[Session]:
    if _factory is None:
        configure()
    assert _factory is not None
    return _factory


def get_db() -> Iterator[Session]:
    """One session per request. Commits on success, rolls back on any error."""
    session = session_factory()()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
