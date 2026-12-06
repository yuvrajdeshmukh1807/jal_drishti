"""Initial schema: accounts, farms, borewells, monitoring, alerts, predictions, geology, models, audit.

Revision ID: 0001
Revises:
Create Date: 2026-12-06
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geography, Geometry
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

UUID_PK = dict(primary_key=True, server_default=sa.text("gen_random_uuid()"))
NOW = sa.text("now()")
EMPTY_LIST = sa.text("'[]'::jsonb")
EMPTY_OBJECT = sa.text("'{}'::jsonb")


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
    ]


def _point(nullable: bool) -> sa.Column:
    return sa.Column("geom", Geography("POINT", srid=4326, spatial_index=False), nullable=nullable)


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")

    op.create_table(
        "users",
        sa.Column("id", UUID(as_uuid=True), **UUID_PK),
        sa.Column("email", sa.String(320), nullable=False, unique=True),
        sa.Column("password_hash", sa.Text, nullable=False),
        sa.Column("full_name", sa.String(120), nullable=False),
        sa.Column("role", sa.String(16), nullable=False, server_default="farmer"),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default=sa.text("true")),
        *_timestamps(),
        sa.Column("last_login_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("role IN ('farmer', 'admin')", name="ck_users_role"),
        sa.CheckConstraint("email = lower(email)", name="ck_users_email_lower"),
    )

    op.create_table(
        "user_sessions",
        sa.Column("id", UUID(as_uuid=True), **UUID_PK),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("refresh_token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True)),
        sa.Column("user_agent", sa.String(255)),
        sa.Column("ip", sa.String(64)),
    )
    op.create_index("ix_user_sessions_user_id", "user_sessions", ["user_id"])

    op.create_table(
        "farmer_profiles",
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("preferred_language", sa.String(8), nullable=False, server_default="en"),
        sa.Column("phone", sa.String(32)),
        sa.Column("notify_email_enabled", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column("notify_email", sa.String(320)),
        sa.Column("notify_sms_enabled", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column("notify_sms_phone", sa.String(32)),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
    )

    op.create_table(
        "farm_locations",
        sa.Column("id", UUID(as_uuid=True), **UUID_PK),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("village", sa.String(120)),
        sa.Column("district", sa.String(120)),
        sa.Column("state", sa.String(120)),
        _point(nullable=False),
        sa.Column("is_primary", sa.Boolean, nullable=False, server_default=sa.text("false")),
        *_timestamps(),
    )
    op.create_index("ix_farm_locations_user_id", "farm_locations", ["user_id"])
    op.create_index("ix_farm_locations_district", "farm_locations", ["district"])
    op.create_index("ix_farm_locations_geom", "farm_locations", ["geom"], postgresql_using="gist")
    op.create_index(
        "uq_farm_locations_primary", "farm_locations", ["user_id"], unique=True, postgresql_where=sa.text("is_primary")
    )

    op.create_table(
        "borewells",
        sa.Column("id", UUID(as_uuid=True), **UUID_PK),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("farm_location_id", UUID(as_uuid=True), sa.ForeignKey("farm_locations.id", ondelete="SET NULL")),
        sa.Column("code", sa.String(16), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("location_description", sa.String(240), nullable=False),
        _point(nullable=True),
        sa.Column("drilling_depth_m", sa.Float, nullable=False),
        sa.Column("borewell_type", sa.String(24), nullable=False, server_default="borewell"),
        sa.Column("installed_on", sa.Date),
        sa.Column("pump_type", sa.String(24)),
        sa.Column("pump_power_hp", sa.Float),
        sa.Column("pump_hours_per_day", sa.Float),
        sa.Column("critical_depth_m", sa.Float),
        sa.Column("monitoring_method", sa.String(16), nullable=False, server_default="manual"),
        *_timestamps(),
        sa.UniqueConstraint("user_id", "code", name="uq_borewells_user_code"),
        sa.CheckConstraint(
            "borewell_type IN ('borewell', 'tubewell', 'dug_well', 'dug_cum_borewell')", name="ck_borewells_type"
        ),
        sa.CheckConstraint("drilling_depth_m > 0 AND drilling_depth_m <= 1000", name="ck_borewells_depth"),
        sa.CheckConstraint("critical_depth_m IS NULL OR critical_depth_m > 0", name="ck_borewells_critical"),
    )
    op.create_index("ix_borewells_user_id", "borewells", ["user_id"])
    op.create_index("ix_borewells_geom", "borewells", ["geom"], postgresql_using="gist")

    op.create_table(
        "monitoring_records",
        sa.Column("id", UUID(as_uuid=True), **UUID_PK),
        sa.Column("borewell_id", UUID(as_uuid=True), sa.ForeignKey("borewells.id", ondelete="CASCADE"), nullable=False),
        sa.Column("recorded_on", sa.Date, nullable=False),
        sa.Column("depth_m", sa.Float, nullable=False),
        sa.Column("source", sa.String(16), nullable=False, server_default="manual"),
        sa.Column("kind", sa.String(16), nullable=False, server_default="measured"),
        sa.Column("created_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
        sa.UniqueConstraint("borewell_id", "recorded_on", "source", name="uq_monitoring_day_source"),
        sa.CheckConstraint("source IN ('manual', 'sensor')", name="ck_monitoring_source"),
        sa.CheckConstraint("kind IN ('measured', 'estimated')", name="ck_monitoring_kind"),
        sa.CheckConstraint("depth_m >= 0 AND depth_m <= 1000", name="ck_monitoring_depth"),
    )
    op.create_index("ix_monitoring_borewell_day", "monitoring_records", ["borewell_id", "recorded_on"])

    op.create_table(
        "alerts",
        sa.Column("id", UUID(as_uuid=True), **UUID_PK),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("borewell_id", UUID(as_uuid=True), sa.ForeignKey("borewells.id", ondelete="CASCADE")),
        sa.Column("key", sa.String(96), nullable=False),
        sa.Column("rule", sa.String(32), nullable=False),
        sa.Column("severity", sa.String(16), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("body", sa.Text, nullable=False),
        sa.Column("recommendations", JSONB, nullable=False, server_default=EMPTY_LIST),
        sa.Column("action", sa.String(24), nullable=False),
        sa.Column("raised_on", sa.Date, nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True)),
        sa.Column("resolved_on", sa.Date),
        sa.Column("deliveries", JSONB, nullable=False, server_default=EMPTY_LIST),
        *_timestamps(),
        sa.CheckConstraint("severity IN ('danger', 'warning', 'info')", name="ck_alerts_severity"),
    )
    op.create_index(
        "uq_alerts_open", "alerts", ["user_id", "key"], unique=True, postgresql_where=sa.text("resolved_on IS NULL")
    )
    op.create_index("ix_alerts_user_open", "alerts", ["user_id", "resolved_on"])

    op.create_table(
        "groundwater_predictions",
        sa.Column("id", UUID(as_uuid=True), **UUID_PK),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("kind", sa.String(16), nullable=False),
        _point(nullable=False),
        sa.Column("features", JSONB, nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("result", JSONB, nullable=False),
        sa.Column("model_name", sa.String(32), nullable=False),
        sa.Column("model_version", sa.String(64), nullable=False),
        sa.Column("demonstration_only", sa.Boolean, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
        sa.CheckConstraint("kind IN ('potential', 'depth', 'failure_risk')", name="ck_predictions_kind"),
    )
    op.create_index("ix_predictions_user_created", "groundwater_predictions", ["user_id", "created_at"])
    op.create_index("ix_predictions_geom", "groundwater_predictions", ["geom"], postgresql_using="gist")

    op.create_table(
        "geological_records",
        sa.Column("id", UUID(as_uuid=True), **UUID_PK),
        sa.Column("source", sa.String(120), nullable=False),
        sa.Column("source_kind", sa.String(16), nullable=False),
        sa.Column("record_type", sa.String(48), nullable=False, server_default="lithology"),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("description", sa.Text),
        sa.Column("properties", JSONB, nullable=False, server_default=EMPTY_OBJECT),
        sa.Column("geom", Geometry("GEOMETRY", srid=4326, spatial_index=False), nullable=False),
        sa.Column("imported_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
        sa.CheckConstraint("source_kind IN ('verified', 'demo')", name="ck_geology_source_kind"),
    )
    op.create_index("ix_geological_records_geom", "geological_records", ["geom"], postgresql_using="gist")
    op.create_index("ix_geological_records_source", "geological_records", ["source"])

    op.create_table(
        "prediction_models",
        sa.Column("id", UUID(as_uuid=True), **UUID_PK),
        sa.Column("name", sa.String(32), nullable=False),
        sa.Column("version", sa.String(64), nullable=False),
        sa.Column("task", sa.String(160), nullable=False),
        sa.Column("algorithm", sa.String(160), nullable=False),
        sa.Column("demonstration_only", sa.Boolean, nullable=False),
        sa.Column("validated", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column("training_data_kind", sa.String(24), nullable=False),
        sa.Column("trained_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("evaluation", JSONB, nullable=False, server_default=EMPTY_OBJECT),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column("registered_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
        sa.UniqueConstraint("name", "version", name="uq_prediction_models_version"),
    )

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.BigInteger, primary_key=True, autoincrement=True),
        sa.Column("at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
        sa.Column("actor_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("actor_email", sa.String(320)),
        sa.Column("action", sa.String(64), nullable=False),
        sa.Column("entity_type", sa.String(48)),
        sa.Column("entity_id", sa.String(64)),
        sa.Column("detail", JSONB, nullable=False, server_default=EMPTY_OBJECT),
        sa.Column("ip", sa.String(64)),
    )
    op.create_index("ix_audit_logs_at", "audit_logs", ["at"])
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"])


def downgrade() -> None:
    for table in (
        "audit_logs",
        "prediction_models",
        "geological_records",
        "groundwater_predictions",
        "alerts",
        "monitoring_records",
        "borewells",
        "farm_locations",
        "farmer_profiles",
        "user_sessions",
        "users",
    ):
        op.drop_table(table)
    # PostGIS is left installed: other objects in the database may depend on it.
