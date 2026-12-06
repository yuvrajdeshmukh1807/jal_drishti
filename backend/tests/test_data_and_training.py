"""The synthetic data is labelled and repeatable, and training records what it should."""

from __future__ import annotations

import json

import pandas as pd
import pytest

from jaldrishti_ml import registry
from jaldrishti_ml.data import synthetic
from jaldrishti_ml.data.datasets import load_real, load_synthetic
from jaldrishti_ml.features.schema import (
    FAILURE_SPEC,
    SITE_SPEC,
    TARGET_DEPTH,
    TARGET_FAILURE,
    TARGET_POTENTIAL,
)


def test_synthetic_data_is_repeatable_and_labelled():
    first = synthetic.generate(n_sites=200, n_borewells=200, seed=3)
    second = synthetic.generate(n_sites=200, n_borewells=200, seed=3)
    pd.testing.assert_frame_equal(first.sites, second.sites)
    pd.testing.assert_frame_equal(first.borewells, second.borewells)

    assert first.sites["is_synthetic"].all()
    assert first.borewells["is_synthetic"].all()
    assert set(SITE_SPEC.columns) <= set(first.sites.columns)
    assert set(FAILURE_SPEC.columns) <= set(first.borewells.columns)
    assert set(first.sites[TARGET_POTENTIAL]) == {"low", "moderate", "high"}
    assert set(first.borewells[TARGET_FAILURE]) == {"low", "moderate", "high"}
    assert first.sites[TARGET_DEPTH].between(15, 220).all()


def test_synthetic_bundle_is_marked_as_demonstration():
    data = load_synthetic(n_sites=50, n_borewells=50, seed=1)
    assert data.kind == "synthetic"
    assert data.is_demonstration
    assert "SYNTHETIC" in data.provenance["warning"]


def test_real_data_is_refused_without_provenance(tmp_path):
    data = synthetic.generate(n_sites=30, n_borewells=30, seed=1)
    sites, borewells, provenance = tmp_path / "sites.csv", tmp_path / "borewells.csv", tmp_path / "provenance.json"
    data.sites.to_csv(sites, index=False)
    data.borewells.to_csv(borewells, index=False)

    provenance.write_text(json.dumps({"sources": ["somewhere"]}), encoding="utf-8")
    with pytest.raises(ValueError, match="without provenance"):
        load_real(sites, borewells, provenance)

    provenance.write_text(
        json.dumps(
            {
                "sources": ["Example agency"],
                "licence": "Example licence",
                "coverage": "Example district",
                "data_as_of": "2026-01-01",
                "collected_by": "Example team",
            }
        ),
        encoding="utf-8",
    )
    loaded = load_real(sites, borewells, provenance)
    assert loaded.kind == "real"
    assert not loaded.is_demonstration


def test_manifests_record_evaluation_and_honesty_flags(manifests):
    assert set(manifests) == {"potential", "depth", "failure_risk"}

    for name, manifest in manifests.items():
        assert manifest["demonstration_only"] is True
        assert manifest["validated"] is False
        assert "-demo." in manifest["version"]
        assert manifest["training_data"]["kind"] == "synthetic"
        assert "SYNTHETIC" in manifest["evaluation"]["note"]
        assert manifest["evaluation"]["split"]["test_rows"] > 0
        assert manifest["evaluation"]["cross_validation"]["folds"] == 5
        assert manifest["global_importance"], name

    for name in ("potential", "failure_risk"):
        test = manifests[name]["evaluation"]["test"]
        assert 0.4 < test["accuracy"] <= 1
        assert set(test["per_class"]) == {"low", "moderate", "high"}
        for scores in test["per_class"].values():
            assert {"precision", "recall", "f1", "support"} <= set(scores)
        matrix = test["confusion_matrix"]["matrix"]
        assert len(matrix) == 3 and all(len(row) == 3 for row in matrix)
        assert sum(map(sum, matrix)) == manifests[name]["evaluation"]["split"]["test_rows"]
        # Stated probabilities should be close to observed accuracy.
        assert test["calibration"]["expected_calibration_error"] < 0.1

    depth = manifests["depth"]["evaluation"]["test"]
    assert 0 < depth["mae_m"] <= depth["rmse_m"]
    # The range should contain the truth roughly as often as it claims.
    assert abs(depth["interval"]["actual_coverage"] - depth["interval"]["target_coverage"]) < 0.1


def test_the_two_classifiers_are_different_models(manifests):
    potential = set(manifests["potential"]["features"]["numeric"])
    failure = set(manifests["failure_risk"]["features"]["numeric"])
    assert "borewell_depth_m" in failure and "borewell_depth_m" not in potential
    assert "latitude" in potential and "latitude" not in failure


def test_registry_loads_the_latest_version(artifacts):
    folder, manifests = artifacts
    for name, manifest in manifests.items():
        bundle = registry.load(name, artifacts_dir=folder)
        assert bundle is not None
        assert bundle.version == manifest["version"]
        assert bundle.is_demonstration
    assert registry.load("potential", artifacts_dir=folder / "nowhere") is None
