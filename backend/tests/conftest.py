"""Shared fixtures: a small set of models trained once on synthetic data."""

from __future__ import annotations

import math

import pytest
from fastapi.testclient import TestClient

from jaldrishti_ml.api.main import create_app
from jaldrishti_ml.data.datasets import load_synthetic
from jaldrishti_ml.features.schema import TARGET_FAILURE
from jaldrishti_ml.training.train import train_all

SEED = 11
ROWS = 1500


@pytest.fixture(scope="session")
def training_data():
    return load_synthetic(n_sites=ROWS, n_borewells=ROWS, seed=SEED)


@pytest.fixture(scope="session")
def artifacts(tmp_path_factory, training_data):
    """Train into a temporary folder so tests never touch the real artifacts."""
    folder = tmp_path_factory.mktemp("artifacts")
    manifests = train_all(training_data, seed=SEED, artifacts_dir=folder)
    return folder, manifests


@pytest.fixture(scope="session")
def manifests(artifacts):
    return artifacts[1]


@pytest.fixture(scope="session")
def client(artifacts):
    with TestClient(create_app(artifacts_dir=artifacts[0])) as test_client:
        yield test_client


def _clean(record: dict) -> dict:
    """Drop empty values and bookkeeping columns so the record is a valid request body."""
    return {
        key: value
        for key, value in record.items()
        if not (value is None or (isinstance(value, float) and math.isnan(value)))
        and key not in ("is_synthetic",)
        and not key.endswith("_class")
        and key != "depth_to_water_zone_m"
    }


@pytest.fixture(scope="session")
def site_requests(training_data) -> list[dict]:
    """Complete site records from the synthetic data, as request bodies."""
    rows = training_data.sites.dropna().head(40).to_dict(orient="records")
    requests = []
    for row in rows:
        body = _clean(row)
        body["nearby_borewell_count"] = int(body["nearby_borewell_count"])
        requests.append(body)
    return requests


@pytest.fixture(scope="session")
def borewell_requests(training_data) -> list[dict]:
    borewell_fields = ("borewell_depth_m", "borewell_age_years", "pump_hours_per_day", "recent_yield_change_percent")
    rows = training_data.borewells.dropna().head(40).to_dict(orient="records")
    requests = []
    for row in rows:
        body = _clean({k: v for k, v in row.items() if k != TARGET_FAILURE})
        body["nearby_borewell_count"] = int(body["nearby_borewell_count"])
        body["borewell"] = {field: body.pop(field) for field in borewell_fields}
        requests.append(body)
    return requests
