"""Train, evaluate and save the three models.

    python -m jaldrishti_ml.training.train                 # synthetic data (demonstration models)
    python -m jaldrishti_ml.training.train --samples 2000 --seed 7
    python -m jaldrishti_ml.training.train --sites sites.csv --borewells borewells.csv --provenance provenance.json

How the models are checked
--------------------------
Groundwater data is spatial: a site right beside a training site is easy to
predict and tells you little about a new village. So the data is divided into
blocks of about 11 km. The test set is 20% of the *blocks*, and
cross-validation also keeps whole blocks together. Scores are therefore for
places the model has not seen, which is the honest measure.
"""

from __future__ import annotations

import argparse
import json
import platform
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
import pandas as pd
import sklearn
from sklearn.inspection import permutation_importance
from sklearn.model_selection import GroupKFold, GroupShuffleSplit, cross_validate

from jaldrishti_ml import __version__, config, registry
from jaldrishti_ml.data.datasets import TrainingData, load_real, load_synthetic
from jaldrishti_ml.features.schema import (
    FAILURE_CLASSES,
    FAILURE_SPEC,
    FEATURE_LABELS,
    POTENTIAL_CLASSES,
    SITE_SPEC,
    TARGET_DEPTH,
    TARGET_FAILURE,
    TARGET_POTENTIAL,
    FeatureSpec,
)
from jaldrishti_ml.models.classifiers import build_classifier
from jaldrishti_ml.models.depth import build_depth_model
from jaldrishti_ml.models.preprocess import prepare_frame
from jaldrishti_ml.training.evaluate import classification_metrics, regression_metrics

TEST_SHARE = 0.2
CV_FOLDS = 5

SYNTHETIC_EVALUATION_NOTE = (
    "These scores were measured on SYNTHETIC data. They show that the software works and nothing more. "
    "They say nothing about how well groundwater can be predicted at real locations."
)


def spatial_blocks(frame: pd.DataFrame) -> np.ndarray:
    """A block label per row: sites in the same ~11 km square share a label."""
    size = config.SPATIAL_BLOCK_DEGREES
    lat = np.floor(frame["latitude"].to_numpy() / size).astype(int)
    lng = np.floor(frame["longitude"].to_numpy() / size).astype(int)
    return np.char.add(np.char.add(lat.astype(str), "_"), lng.astype(str))


def _split(frame: pd.DataFrame, seed: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    groups = spatial_blocks(frame)
    splitter = GroupShuffleSplit(n_splits=1, test_size=TEST_SHARE, random_state=seed)
    train_index, test_index = next(splitter.split(frame, groups=groups))
    return train_index, test_index, groups


def _reference_values(X: pd.DataFrame, spec: FeatureSpec) -> dict:
    """Typical values and ranges from the training data, used to explain and sanity-check inputs."""
    baseline, quartiles, ranges = {}, {}, {}
    for column in spec.numeric:
        values = X[column].dropna()
        baseline[column] = float(values.median())
        quartiles[column] = (float(values.quantile(0.25)), float(values.quantile(0.75)))
        ranges[column] = (float(values.quantile(0.01)), float(values.quantile(0.99)))
    for column in spec.categorical:
        baseline[column] = X[column].dropna().mode().iloc[0]
    return {"baseline": baseline, "quartiles": quartiles, "ranges": ranges}


def _importance(estimator, X_test: pd.DataFrame, y_test, scoring: str, seed: int) -> list[dict]:
    """Which inputs the model leans on overall (drop in score when an input is shuffled)."""
    result = permutation_importance(estimator, X_test, y_test, scoring=scoring, n_repeats=5, random_state=seed, n_jobs=-1)
    ranked = sorted(zip(X_test.columns, result.importances_mean, strict=True), key=lambda item: -item[1])
    return [
        {"feature": feature, "label": FEATURE_LABELS[feature][0], "importance": round(float(score), 4)}
        for feature, score in ranked[:8]
        if score > 0
    ]


def _manifest(name: str, task: str, algorithm: str, data: TrainingData, spec: FeatureSpec, frame: pd.DataFrame) -> dict:
    created = datetime.now(UTC)
    stage = "demo" if data.is_demonstration else "real"
    return {
        "name": name,
        # Code version, stage, training time (UTC) and a hash of the training data.
        "version": f"{__version__}-{stage}.{created:%Y%m%d%H%M%S}.{data.fingerprint()}",
        "created_at": created.isoformat(timespec="seconds"),
        "task": task,
        "algorithm": algorithm,
        "demonstration_only": data.is_demonstration,
        # Never set by training. Validation is a human decision recorded separately.
        "validated": False,
        "validation_note": (
            "Trained on synthetic data. Not scientifically validated."
            if data.is_demonstration
            else "Trained on real data but not yet independently validated against field outcomes."
        ),
        "training_data": {
            "kind": data.kind,
            "fingerprint": data.fingerprint(),
            "rows": int(len(frame)),
            "provenance": data.provenance,
        },
        "features": {"numeric": list(spec.numeric), "categorical": list(spec.categorical)},
        "coverage": {
            "lat_min": float(frame["latitude"].min()),
            "lat_max": float(frame["latitude"].max()),
            "lng_min": float(frame["longitude"].min()),
            "lng_max": float(frame["longitude"].max()),
            "training_points": int(len(frame)),
        },
        "thresholds": config.THRESHOLDS.as_dict(),
        "library_versions": {
            "python": platform.python_version(),
            "scikit-learn": sklearn.__version__,
            "numpy": np.__version__,
            "pandas": pd.__version__,
        },
    }


def _evaluation_header(train_rows: int, test_rows: int, data: TrainingData) -> dict:
    return {
        "split": {
            "method": f"Spatial blocks of about {config.SPATIAL_BLOCK_DEGREES * 111:.0f} km; {TEST_SHARE:.0%} of blocks held out for testing",
            "train_rows": train_rows,
            "test_rows": test_rows,
        },
        "note": SYNTHETIC_EVALUATION_NOTE if data.is_demonstration else "Measured on held-out real data.",
    }


def _cv_summary(scores: dict, mapping: dict[str, tuple[str, float]]) -> dict:
    """Mean and spread across folds. `mapping` is result name -> (scorer key, sign)."""
    summary = {"folds": CV_FOLDS, "method": "Grouped by spatial block, so each fold tests on unseen areas"}
    for name, (key, sign) in mapping.items():
        values = sign * scores[f"test_{key}"]
        summary[name] = {"mean": round(float(values.mean()), 4), "std": round(float(values.std()), 4)}
    return summary


def train_classifier(
    name: str,
    task: str,
    data: TrainingData,
    frame: pd.DataFrame,
    spec: FeatureSpec,
    target: str,
    label_order: tuple[str, ...],
    seed: int,
    artifacts_dir: Path | None,
) -> dict:
    train_index, test_index, groups = _split(frame, seed)
    X = prepare_frame(frame, spec)
    y = frame[target].to_numpy()
    X_train, X_test, y_train, y_test = X.iloc[train_index], X.iloc[test_index], y[train_index], y[test_index]

    cv = cross_validate(
        build_classifier(spec, seed),
        X_train,
        y_train,
        groups=groups[train_index],
        cv=GroupKFold(n_splits=CV_FOLDS),
        scoring=["accuracy", "f1_macro"],
    )

    model = build_classifier(spec, seed).fit(X_train, y_train)
    probabilities = model.predict_proba(X_test)

    manifest = _manifest(name, task, "Random forest with isotonic probability calibration", data, spec, frame)
    manifest["classes"] = list(label_order)
    manifest["evaluation"] = {
        **_evaluation_header(len(train_index), len(test_index), data),
        "test": classification_metrics(y_test, probabilities, model.classes_, label_order),
        "cross_validation": _cv_summary(cv, {"accuracy": ("accuracy", 1.0), "f1_macro": ("f1_macro", 1.0)}),
    }
    manifest["global_importance"] = _importance(model, X_test, y_test, "f1_macro", seed)

    # Training uses every core; answering one request at a time is faster on one.
    for calibrated in model.calibrated_classifiers_:
        calibrated.estimator.named_steps["forest"].set_params(n_jobs=1)

    coords = np.radians(frame.iloc[train_index][["latitude", "longitude"]].to_numpy())
    payload = {"estimator": model, "spec": spec, "train_coords_rad": coords, **_reference_values(X_train, spec)}
    registry.save(name, payload, manifest, artifacts_dir)
    return manifest


def train_depth(data: TrainingData, seed: int, artifacts_dir: Path | None) -> dict:
    name, spec, frame = "depth", SITE_SPEC, data.sites
    level = config.THRESHOLDS.interval_level
    train_index, test_index, groups = _split(frame, seed)
    X = prepare_frame(frame, spec)
    y = frame[TARGET_DEPTH].to_numpy(dtype=float)
    X_train, X_test, y_train, y_test = X.iloc[train_index], X.iloc[test_index], y[train_index], y[test_index]

    cv = cross_validate(
        build_depth_model(spec, level, seed),
        X_train,
        y_train,
        groups=groups[train_index],
        cv=GroupKFold(n_splits=CV_FOLDS),
        scoring=["neg_mean_absolute_error", "neg_root_mean_squared_error"],
    )

    model = build_depth_model(spec, level, seed).fit(X_train, y_train)
    lower, median, upper = model.predict_interval(X_test)

    manifest = _manifest(
        name,
        "Depth to the water-bearing zone, in metres, with a range",
        "Gradient-boosted quantile regression with a conformal range",
        data,
        spec,
        frame,
    )
    manifest["evaluation"] = {
        **_evaluation_header(len(train_index), len(test_index), data),
        "test": regression_metrics(y_test, lower, median, upper, level),
        "cross_validation": _cv_summary(
            cv, {"mae_m": ("neg_mean_absolute_error", -1.0), "rmse_m": ("neg_root_mean_squared_error", -1.0)}
        ),
    }
    manifest["global_importance"] = _importance(model, X_test, y_test, "neg_mean_absolute_error", seed)

    coords = np.radians(frame.iloc[train_index][["latitude", "longitude"]].to_numpy())
    payload = {"estimator": model, "spec": spec, "train_coords_rad": coords, **_reference_values(X_train, spec)}
    registry.save(name, payload, manifest, artifacts_dir)
    return manifest


def train_all(data: TrainingData, seed: int = 42, artifacts_dir: Path | None = None) -> dict[str, dict]:
    """Train all three models and return their manifests."""
    return {
        "potential": train_classifier(
            "potential",
            "Groundwater potential: low, moderate or high",
            data,
            data.sites,
            SITE_SPEC,
            TARGET_POTENTIAL,
            POTENTIAL_CLASSES,
            seed,
            artifacts_dir,
        ),
        "depth": train_depth(data, seed, artifacts_dir),
        "failure_risk": train_classifier(
            "failure_risk",
            "Borewell failure risk: low, moderate or high",
            data,
            data.borewells,
            FAILURE_SPEC,
            TARGET_FAILURE,
            FAILURE_CLASSES,
            seed,
            artifacts_dir,
        ),
    }


def _print_summary(manifests: dict[str, dict]) -> None:
    for name, manifest in manifests.items():
        test = manifest["evaluation"]["test"]
        cv = manifest["evaluation"]["cross_validation"]
        print(f"\n{name}  (version {manifest['version']})")
        if "accuracy" in test:
            print(f"  test accuracy {test['accuracy']:.3f} | macro precision {test['macro']['precision']:.3f} "
                  f"recall {test['macro']['recall']:.3f} F1 {test['macro']['f1']:.3f}")
            print(f"  cross-validation accuracy {cv['accuracy']['mean']:.3f} +/- {cv['accuracy']['std']:.3f} | "
                  f"F1 {cv['f1_macro']['mean']:.3f} +/- {cv['f1_macro']['std']:.3f}")
            print(f"  calibration error {test['calibration']['expected_calibration_error']:.3f}")
            print(f"  confusion matrix {test['confusion_matrix']['labels']}: {test['confusion_matrix']['matrix']}")
        else:
            print(f"  test MAE {test['mae_m']} m | RMSE {test['rmse_m']} m")
            print(f"  cross-validation MAE {cv['mae_m']['mean']:.2f} +/- {cv['mae_m']['std']:.2f} m | "
                  f"RMSE {cv['rmse_m']['mean']:.2f} +/- {cv['rmse_m']['std']:.2f} m")
            interval = test["interval"]
            print(f"  range: target coverage {interval['target_coverage']:.0%}, actual {interval['actual_coverage']:.1%}, "
                  f"mean width {interval['mean_width_m']} m")
    first = next(iter(manifests.values()))
    if first["demonstration_only"]:
        print(f"\n{config.DEMONSTRATION_LABEL}: {SYNTHETIC_EVALUATION_NOTE}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Train the JalDrishti prediction models.")
    parser.add_argument("--samples", type=int, default=4000, help="Synthetic rows per table")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--sites", type=Path, help="CSV of real site records")
    parser.add_argument("--borewells", type=Path, help="CSV of real borewell records")
    parser.add_argument("--provenance", type=Path, help="JSON describing the real data's source, licence and coverage")
    parser.add_argument("--artifacts", type=Path, default=None, help="Where to save models (default: backend/artifacts)")
    args = parser.parse_args()

    real_args = [args.sites, args.borewells, args.provenance]
    if any(real_args):
        if not all(real_args):
            parser.error("Real data needs all of --sites, --borewells and --provenance.")
        data = load_real(args.sites, args.borewells, args.provenance)
    else:
        data = load_synthetic(n_sites=args.samples, n_borewells=args.samples, seed=args.seed)

    print(f"Training on {data.kind} data: {len(data.sites)} sites, {len(data.borewells)} borewells")
    manifests = train_all(data, seed=args.seed, artifacts_dir=args.artifacts)
    _print_summary(manifests)

    report = (args.artifacts or config.ARTIFACTS_DIR) / "last_training_report.json"
    report.write_text(json.dumps(manifests, indent=2, default=str), encoding="utf-8")
    print(f"\nSaved models and manifests under {report.parent}")


if __name__ == "__main__":
    main()
