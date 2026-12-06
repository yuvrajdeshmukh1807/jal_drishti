"""Classifiers for groundwater potential and borewell failure risk.

Both use the same recipe (a random forest whose probabilities are calibrated)
but they are separate models with separate inputs and separate targets. See
`features.schema` for why failure risk is not the same question as potential.
"""

from __future__ import annotations

from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import RandomForestClassifier
from sklearn.pipeline import Pipeline

from jaldrishti_ml.features.schema import FeatureSpec
from jaldrishti_ml.models.preprocess import build_preprocessor


def build_classifier(spec: FeatureSpec, random_state: int = 0) -> CalibratedClassifierCV:
    """A random forest wrapped in probability calibration.

    A raw forest's "80%" is not a real 80%: its scores are systematically too
    extreme or too timid. Calibration refits the scores against held-out folds
    so that, across many predictions given 80%, about 8 in 10 are right. That
    is what lets the API report a probability without misleading anyone. How
    well it worked is measured at evaluation time (see `expected_calibration_error`).
    """
    forest = Pipeline(
        [
            ("prepare", build_preprocessor(spec)),
            (
                "forest",
                RandomForestClassifier(
                    n_estimators=200,
                    min_samples_leaf=3,
                    class_weight="balanced",
                    n_jobs=-1,
                    random_state=random_state,
                ),
            ),
        ]
    )
    return CalibratedClassifierCV(estimator=forest, method="isotonic", cv=5)
