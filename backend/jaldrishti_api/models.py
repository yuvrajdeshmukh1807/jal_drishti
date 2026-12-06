"""Database tables.

Spatial columns use PostGIS:

* `geography(Point, 4326)` for single positions (farms, borewells, predictions),
  so distances come out in metres without projecting.
* `geometry(Geometry, 4326)` for geological records, which are polygons and
  lines queried by intersection.

Latitude and longitude are exposed as read-only attributes computed by PostGIS
from the stored point, so there is one source of truth for a position.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime

from geoalchemy2 import Geography, Geometry, WKTElement
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    cast,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from jaldrishti_api.db import Base

ROLES = ("farmer", "admin")
BOREWELL_TYPES = ("borewell", "tubewell", "dug_well", "dug_cum_borewell")
PUMP_TYPES = ("submersible", "jet", "centrifugal", "other")
READING_SOURCES = ("manual", "sensor")
READING_KINDS = ("measured", "estimated")
SEVERITIES = ("danger", "warning", "info")
PREDICTION_KINDS = ("potential", "depth", "failure_risk")
SOURCE_KINDS = ("verified", "demo")


def _in(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(value) for value in values)})"


def point(latitude: float, longitude: float) -> WKTElement:
    """A PostGIS point from latitude and longitude (note the x, y order is longitude, latitude)."""
    return WKTElement(f"POINT({longitude} {latitude})", srid=4326)


def _uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))


def _created() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


def _updated() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class User(Base):
    __tablename__ = "users"
    __table_args__ = (CheckConstraint(_in("role", ROLES), name="ck_users_role"),)

    id: Mapped[uuid.UUID] = _uuid_pk()
    #: Always stored in lower case.
    email: Mapped[str] = mapped_column(String(320), unique=True, nullable=False)
    #: Argon2id hash. The password itself is never stored.
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False, server_default="farmer")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    created_at: Mapped[datetime] = _created()
    updated_at: Mapped[datetime] = _updated()
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    profile: Mapped[FarmerProfile | None] = relationship(back_populates="user", cascade="all, delete-orphan", uselist=False)


class UserSession(Base):
    """One signed-in device. Revoking the row ends that login immediately."""

    __tablename__ = "user_sessions"

    id: Mapped[uuid.UUID] = _uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    #: SHA-256 of the refresh token. The token itself is only ever held by the browser.
    refresh_token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    #: The token this one replaced, accepted for a few seconds so that two tabs
    #: refreshing at the same moment do not sign each other out.
    previous_refresh_token_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    rotated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _created()
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    user_agent: Mapped[str | None] = mapped_column(String(255))
    ip: Mapped[str | None] = mapped_column(String(64))


class FarmerProfile(Base):
    __tablename__ = "farmer_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    preferred_language: Mapped[str] = mapped_column(String(8), nullable=False, server_default="en")
    phone: Mapped[str | None] = mapped_column(String(32))
    notify_email_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    notify_email: Mapped[str | None] = mapped_column(String(320))
    notify_sms_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    notify_sms_phone: Mapped[str | None] = mapped_column(String(32))
    updated_at: Mapped[datetime] = _updated()

    user: Mapped[User] = relationship(back_populates="profile")


class FarmLocation(Base):
    __tablename__ = "farm_locations"
    __table_args__ = (
        Index("ix_farm_locations_geom", "geom", postgresql_using="gist"),
        # At most one primary farm per user.
        Index("uq_farm_locations_primary", "user_id", unique=True, postgresql_where=text("is_primary")),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    village: Mapped[str | None] = mapped_column(String(120))
    district: Mapped[str | None] = mapped_column(String(120), index=True)
    state: Mapped[str | None] = mapped_column(String(120))
    geom = mapped_column(Geography("POINT", srid=4326, spatial_index=False), nullable=False)
    is_primary: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    created_at: Mapped[datetime] = _created()
    updated_at: Mapped[datetime] = _updated()

    latitude: Mapped[float] = column_property(func.ST_Y(cast(geom, Geometry)))
    longitude: Mapped[float] = column_property(func.ST_X(cast(geom, Geometry)))


class Borewell(Base):
    __tablename__ = "borewells"
    __table_args__ = (
        UniqueConstraint("user_id", "code", name="uq_borewells_user_code"),
        CheckConstraint(_in("borewell_type", BOREWELL_TYPES), name="ck_borewells_type"),
        CheckConstraint("drilling_depth_m > 0 AND drilling_depth_m <= 1000", name="ck_borewells_depth"),
        CheckConstraint("critical_depth_m IS NULL OR critical_depth_m > 0", name="ck_borewells_critical"),
        Index("ix_borewells_geom", "geom", postgresql_using="gist"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    farm_location_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("farm_locations.id", ondelete="SET NULL"))
    #: Short label unique within the owner's account, e.g. "BW-003".
    code: Mapped[str] = mapped_column(String(16), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    location_description: Mapped[str] = mapped_column(String(240), nullable=False)
    geom = mapped_column(Geography("POINT", srid=4326, spatial_index=False), nullable=True)
    drilling_depth_m: Mapped[float] = mapped_column(Float, nullable=False)
    borewell_type: Mapped[str] = mapped_column(String(24), nullable=False, server_default="borewell")
    installed_on: Mapped[date | None] = mapped_column(Date)
    pump_type: Mapped[str | None] = mapped_column(String(24))
    pump_power_hp: Mapped[float | None] = mapped_column(Float)
    pump_hours_per_day: Mapped[float | None] = mapped_column(Float)
    critical_depth_m: Mapped[float | None] = mapped_column(Float)
    monitoring_method: Mapped[str] = mapped_column(String(16), nullable=False, server_default="manual")
    created_at: Mapped[datetime] = _created()
    updated_at: Mapped[datetime] = _updated()

    latitude: Mapped[float | None] = column_property(func.ST_Y(cast(geom, Geometry)))
    longitude: Mapped[float | None] = column_property(func.ST_X(cast(geom, Geometry)))

    readings: Mapped[list[MonitoringRecord]] = relationship(
        back_populates="borewell", cascade="all, delete-orphan", order_by="MonitoringRecord.recorded_on"
    )
    owner: Mapped[User] = relationship()


class MonitoringRecord(Base):
    """One water level reading. `kind` separates what was measured from what was estimated."""

    __tablename__ = "monitoring_records"
    __table_args__ = (
        UniqueConstraint("borewell_id", "recorded_on", "source", name="uq_monitoring_day_source"),
        CheckConstraint(_in("source", READING_SOURCES), name="ck_monitoring_source"),
        CheckConstraint(_in("kind", READING_KINDS), name="ck_monitoring_kind"),
        CheckConstraint("depth_m >= 0 AND depth_m <= 1000", name="ck_monitoring_depth"),
        Index("ix_monitoring_borewell_day", "borewell_id", "recorded_on"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    borewell_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("borewells.id", ondelete="CASCADE"), nullable=False)
    recorded_on: Mapped[date] = mapped_column(Date, nullable=False)
    depth_m: Mapped[float] = mapped_column(Float, nullable=False)
    source: Mapped[str] = mapped_column(String(16), nullable=False, server_default="manual")
    kind: Mapped[str] = mapped_column(String(16), nullable=False, server_default="measured")
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = _created()

    borewell: Mapped[Borewell] = relationship(back_populates="readings")


class Alert(Base):
    __tablename__ = "alerts"
    __table_args__ = (
        CheckConstraint(_in("severity", SEVERITIES), name="ck_alerts_severity"),
        # Only one open alert per rule and subject.
        Index("uq_alerts_open", "user_id", "key", unique=True, postgresql_where=text("resolved_on IS NULL")),
        Index("ix_alerts_user_open", "user_id", "resolved_on"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    borewell_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("borewells.id", ondelete="CASCADE"))
    #: "<borewell id>:<rule>". Identifies the condition, so it is not raised twice.
    key: Mapped[str] = mapped_column(String(96), nullable=False)
    rule: Mapped[str] = mapped_column(String(32), nullable=False)
    severity: Mapped[str] = mapped_column(String(16), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    recommendations: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    action: Mapped[str] = mapped_column(String(24), nullable=False)
    raised_on: Mapped[date] = mapped_column(Date, nullable=False)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolved_on: Mapped[date | None] = mapped_column(Date)
    #: What happened on each notification channel, e.g. in_app delivered, email not sent.
    deliveries: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    created_at: Mapped[datetime] = _created()
    updated_at: Mapped[datetime] = _updated()


class GroundwaterPrediction(Base):
    """Every prediction request and its outcome, including the ones that were declined."""

    __tablename__ = "groundwater_predictions"
    __table_args__ = (
        CheckConstraint(_in("kind", PREDICTION_KINDS), name="ck_predictions_kind"),
        Index("ix_predictions_user_created", "user_id", "created_at"),
        Index("ix_predictions_geom", "geom", postgresql_using="gist"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    geom = mapped_column(Geography("POINT", srid=4326, spatial_index=False), nullable=False)
    #: The inputs the model was given.
    features: Mapped[dict] = mapped_column(JSONB, nullable=False)
    #: 'ok' or 'insufficient_data'.
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    #: The full response returned to the user.
    result: Mapped[dict] = mapped_column(JSONB, nullable=False)
    model_name: Mapped[str] = mapped_column(String(32), nullable=False)
    model_version: Mapped[str] = mapped_column(String(64), nullable=False)
    demonstration_only: Mapped[bool] = mapped_column(Boolean, nullable=False)
    created_at: Mapped[datetime] = _created()

    latitude: Mapped[float] = column_property(func.ST_Y(cast(geom, Geometry)))
    longitude: Mapped[float] = column_property(func.ST_X(cast(geom, Geometry)))


class GeologicalRecord(Base):
    """A mapped geological unit or feature, from a named source. `source_kind` says whether it may be shown as fact."""

    __tablename__ = "geological_records"
    __table_args__ = (
        CheckConstraint(_in("source_kind", SOURCE_KINDS), name="ck_geology_source_kind"),
        Index("ix_geological_records_geom", "geom", postgresql_using="gist"),
        Index("ix_geological_records_source", "source"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    source: Mapped[str] = mapped_column(String(120), nullable=False)
    source_kind: Mapped[str] = mapped_column(String(16), nullable=False)
    record_type: Mapped[str] = mapped_column(String(48), nullable=False, server_default="lithology")
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    properties: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    geom = mapped_column(Geometry("GEOMETRY", srid=4326, spatial_index=False), nullable=False)
    imported_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = _created()


class PredictionModel(Base):
    """A trained model version known to this deployment, with its evaluation."""

    __tablename__ = "prediction_models"
    __table_args__ = (UniqueConstraint("name", "version", name="uq_prediction_models_version"),)

    id: Mapped[uuid.UUID] = _uuid_pk()
    name: Mapped[str] = mapped_column(String(32), nullable=False)
    version: Mapped[str] = mapped_column(String(64), nullable=False)
    task: Mapped[str] = mapped_column(String(160), nullable=False)
    algorithm: Mapped[str] = mapped_column(String(160), nullable=False)
    demonstration_only: Mapped[bool] = mapped_column(Boolean, nullable=False)
    validated: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    training_data_kind: Mapped[str] = mapped_column(String(24), nullable=False)
    trained_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    evaluation: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    #: True for the version currently answering requests.
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    registered_at: Mapped[datetime] = _created()


class AuditLog(Base):
    """Who did what, and when. Never holds passwords, tokens or reading values."""

    __tablename__ = "audit_logs"
    __table_args__ = (Index("ix_audit_logs_at", "at"), Index("ix_audit_logs_actor_email_at", "actor_email", "at"))

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    at: Mapped[datetime] = _created()
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    actor_email: Mapped[str | None] = mapped_column(String(320))
    action: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    entity_type: Mapped[str | None] = mapped_column(String(48))
    entity_id: Mapped[str | None] = mapped_column(String(64))
    detail: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    ip: Mapped[str | None] = mapped_column(String(64))
