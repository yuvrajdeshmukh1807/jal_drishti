"""Fixtures for the platform API tests.

These run against a real PostgreSQL database with PostGIS (TEST_DATABASE_URL).
The database is migrated once with Alembic, and its tables are emptied before
every test. Never point TEST_DATABASE_URL at a database whose contents matter.
"""

from __future__ import annotations

import os

# Must be set before anything from jaldrishti_api is imported.
os.environ["ENVIRONMENT"] = "test"
os.environ["RATE_LIMIT_ENABLED"] = "false"

from datetime import date  # noqa: E402

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from jaldrishti_api import db as database  # noqa: E402
from jaldrishti_api import security  # noqa: E402
from jaldrishti_api.main import create_app  # noqa: E402
from jaldrishti_api.models import FarmerProfile, User  # noqa: E402
from jaldrishti_api.settings import BACKEND_DIR, get_settings  # noqa: E402

PASSWORD = "correct horse battery"
#: Emptied before each test. `prediction_models` is filled once at start-up and kept.
TABLES = (
    "audit_logs, geological_records, groundwater_predictions, alerts, monitoring_records, borewells, "
    "farm_locations, farmer_profiles, user_sessions, users"
)


def alembic_config(url: str) -> Config:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.attributes["database_url"] = url
    config.attributes["configure_logging"] = False
    return config


@pytest.fixture(scope="session")
def database_url() -> str:
    url = get_settings().test_database_url
    if not url:
        pytest.skip("TEST_DATABASE_URL is not set; the API tests need a PostgreSQL database with PostGIS.")
    if url == get_settings().database_url:
        pytest.fail("TEST_DATABASE_URL must not be the same database as DATABASE_URL: the tests empty it.")
    return url


@pytest.fixture(scope="session")
def engine(database_url):
    engine = database.configure(database_url)
    config = alembic_config(database_url)
    command.downgrade(config, "base")
    command.upgrade(config, "head")
    yield engine
    engine.dispose()


@pytest.fixture(scope="session")
def app(engine, artifacts):
    """The API with models trained on synthetic data into a temporary folder."""
    application = create_app(artifacts_dir=artifacts[0])
    with TestClient(application):
        yield application


@pytest.fixture(autouse=True)
def clean_tables(engine):
    with engine.begin() as connection:
        connection.execute(text(f"TRUNCATE {TABLES} RESTART IDENTITY CASCADE"))
    yield


@pytest.fixture
def new_client(app):
    """Factory for independent browsers: each has its own cookies."""
    return lambda: TestClient(app)


class Account:
    """A signed-in user with a ready-to-use client."""

    def __init__(self, client: TestClient, payload: dict, email: str):
        self.client = client
        self.email = email
        self.id = payload["user"]["id"]
        self.token = payload["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}

    def get(self, path: str, **kwargs):
        return self.client.get(path, headers=self.headers, **kwargs)

    def post(self, path: str, json=None, **kwargs):
        return self.client.post(path, json=json, headers=self.headers, **kwargs)

    def patch(self, path: str, json=None):
        return self.client.patch(path, json=json, headers=self.headers)

    def put(self, path: str, json=None):
        return self.client.put(path, json=json, headers=self.headers)

    def delete(self, path: str, **kwargs):
        return self.client.delete(path, headers=self.headers, **kwargs)


@pytest.fixture
def register(new_client):
    def _register(email: str = "asha@example.org", name: str = "Asha Patil") -> Account:
        client = new_client()
        response = client.post("/api/auth/register", json={"email": email, "password": PASSWORD, "full_name": name})
        assert response.status_code == 201, response.text
        return Account(client, response.json(), email)

    return _register


@pytest.fixture
def farmer(register) -> Account:
    return register()


@pytest.fixture
def admin(new_client) -> Account:
    """An administrator, created the way the CLI does (there is no API route that grants the role)."""
    with database.session_factory()() as session:
        user = User(email="admin@example.org", password_hash=security.hash_password(PASSWORD), full_name="Site Admin", role="admin")
        user.profile = FarmerProfile()
        session.add(user)
        session.commit()
    client = new_client()
    response = client.post("/api/auth/login", json={"email": "admin@example.org", "password": PASSWORD})
    assert response.status_code == 200, response.text
    return Account(client, response.json(), "admin@example.org")


def monthly_history(months: int, base: float = 30, amplitude: float = 5, per_year: float = 0, end: date | None = None, kind: str = "measured") -> list[dict]:
    """Monthly readings on the 15th, deepest in May, ending last month (or at `end`)."""
    import math

    end = end or date.today()
    end_index = end.year * 12 + end.month - 1 - 1  # last full month
    readings = []
    for index in range(months):
        absolute = end_index - (months - 1 - index)
        year, month = divmod(absolute, 12)
        seasonal = amplitude * math.cos(((month + 1 - 5) / 12) * math.pi * 2)
        depth = base + seasonal + per_year * (index / 12)
        readings.append({"recorded_on": f"{year}-{month + 1:02d}-15", "depth_m": round(depth, 1), "kind": kind})
    return readings


BOREWELL = {
    "name": "Home field borewell",
    "location_description": "North field, beside the farmhouse",
    "latitude": 19.8012,
    "longitude": 75.8636,
    "drilling_depth_m": 120,
    "borewell_type": "borewell",
    "installed_on": "2014-03-10",
    "pump": {"type": "submersible", "power_hp": 5, "hours_per_day": 9},
}
