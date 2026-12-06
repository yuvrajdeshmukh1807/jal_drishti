"""The migration can be undone and re-applied, and the result matches the models. Runs last."""

from __future__ import annotations

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import inspect, text

from jaldrishti_api.db import Base
from tests.api.conftest import alembic_config

EXPECTED = {
    "users",
    "user_sessions",
    "farmer_profiles",
    "farm_locations",
    "borewells",
    "monitoring_records",
    "alerts",
    "groundwater_predictions",
    "geological_records",
    "prediction_models",
    "audit_logs",
}


def test_migration_round_trip_matches_the_models(engine, database_url):
    config = alembic_config(database_url)

    command.downgrade(config, "base")
    assert EXPECTED.isdisjoint(inspect(engine).get_table_names())

    command.upgrade(config, "head")
    assert EXPECTED <= set(inspect(engine).get_table_names())

    with engine.connect() as connection:
        spatial = dict(connection.execute(text("SELECT f_table_name, type FROM geography_columns")).all())
        assert spatial == {"borewells": "Point", "farm_locations": "Point", "groundwater_predictions": "Point"}
        assert connection.execute(text("SELECT type FROM geometry_columns WHERE f_table_name = 'geological_records'")).scalar() == "GEOMETRY"
        gist = connection.execute(text("SELECT count(*) FROM pg_indexes WHERE indexdef ILIKE '%USING gist%' AND schemaname = 'public'")).scalar()
        assert gist >= 4

        context = MigrationContext.configure(
            connection, opts={"include_object": lambda o, n, t, r, c: not (t == "table" and n == "spatial_ref_sys")}
        )
        assert compare_metadata(context, Base.metadata) == []
