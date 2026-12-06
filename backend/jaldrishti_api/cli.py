"""Operator commands.

    python -m jaldrishti_api.cli create-admin --email admin@example.org --name "Admin Name"
    python -m jaldrishti_api.cli evaluate-alerts
    python -m jaldrishti_api.cli purge-sessions

`create-admin` is the only way to make an administrator: there is no default
admin account and no public route that grants the role. The password is typed
at a prompt, or read from the JALDRISHTI_ADMIN_PASSWORD environment variable.
"""

from __future__ import annotations

import argparse
import getpass
import os
import sys

from pydantic import ValidationError
from sqlalchemy import delete, select

from jaldrishti_api import security
from jaldrishti_api.db import session_factory
from jaldrishti_api.deps import audit
from jaldrishti_api.models import FarmerProfile, User, UserSession
from jaldrishti_api.monitoring.alerts import sync_user_alerts
from jaldrishti_api.schemas import RegisterIn


def create_admin(email: str, name: str) -> int:
    password = os.environ.get("JALDRISHTI_ADMIN_PASSWORD") or getpass.getpass("Password for the new administrator: ")
    try:
        details = RegisterIn(email=email, password=password, full_name=name)
    except ValidationError as error:
        print("Not created:", "; ".join(item["msg"].removeprefix("Value error, ") for item in error.errors()))
        return 1

    with session_factory()() as db:
        address = details.email.lower()
        user = db.scalar(select(User).where(User.email == address))
        if user:
            user.role, user.is_active = "admin", True
            user.password_hash = security.hash_password(details.password)
            action = "updated to administrator"
        else:
            user = User(email=address, password_hash=security.hash_password(details.password), full_name=details.full_name, role="admin")
            user.profile = FarmerProfile()
            db.add(user)
            action = "created"
        db.flush()
        audit(db, "cli.admin_created", actor=user, entity_type="user", entity_id=user.id)
        db.commit()
    print(f"Administrator {address} {action}.")
    return 0


def evaluate_alerts() -> int:
    """Re-run the warning rules for every user. Schedule this daily so alerts are raised while the app is closed."""
    with session_factory()() as db:
        user_ids = db.scalars(select(User.id).where(User.is_active)).all()
        for user_id in user_ids:
            sync_user_alerts(db, user_id)
        db.commit()
    print(f"Alerts evaluated for {len(user_ids)} users.")
    return 0


def purge_sessions() -> int:
    """Delete login sessions that expired or were revoked."""
    with session_factory()() as db:
        result = db.execute(
            delete(UserSession).where((UserSession.expires_at < security.now()) | UserSession.revoked_at.is_not(None))
        )
        db.commit()
    print(f"Removed {result.rowcount} old sessions.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="JalDrishti operator commands")
    commands = parser.add_subparsers(dest="command", required=True)
    admin = commands.add_parser("create-admin", help="Create an administrator, or promote an existing account")
    admin.add_argument("--email", required=True)
    admin.add_argument("--name", required=True)
    commands.add_parser("evaluate-alerts", help="Re-run the warning rules for every user")
    commands.add_parser("purge-sessions", help="Delete expired and revoked login sessions")
    args = parser.parse_args()

    if args.command == "create-admin":
        return create_admin(args.email, args.name)
    if args.command == "evaluate-alerts":
        return evaluate_alerts()
    return purge_sessions()


if __name__ == "__main__":
    sys.exit(main())
