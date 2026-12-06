"""Session rotation grace and an index for counting failed sign-ins.

* user_sessions.previous_refresh_token_hash / rotated_at: when two tabs refresh
  at the same moment with the same cookie, the second is recognised for a few
  seconds instead of being signed out.
* audit_logs (actor_email, at): failed sign-ins for one email are counted on
  every login attempt.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-07
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("user_sessions", sa.Column("previous_refresh_token_hash", sa.String(64), nullable=True))
    op.add_column("user_sessions", sa.Column("rotated_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index("ix_user_sessions_previous_refresh_token_hash", "user_sessions", ["previous_refresh_token_hash"])
    op.create_index("ix_audit_logs_actor_email_at", "audit_logs", ["actor_email", "at"])


def downgrade() -> None:
    op.drop_index("ix_audit_logs_actor_email_at", table_name="audit_logs")
    op.drop_index("ix_user_sessions_previous_refresh_token_hash", table_name="user_sessions")
    op.drop_column("user_sessions", "rotated_at")
    op.drop_column("user_sessions", "previous_refresh_token_hash")
