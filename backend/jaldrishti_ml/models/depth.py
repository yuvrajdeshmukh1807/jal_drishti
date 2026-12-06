"""Depth estimation with an honest range.

The model does not return a single number and pretend to know it. It predicts
a low, a middle and a high estimate (quantile regression), then widens the
range using errors measured on data it did not train on (conformal
calibration). The result is a range that, on data like the training data,
contains the true depth about as often as it claims to.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, RegressorMixin, clone
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.model_selection import train_test_split

from jaldrishti_ml.features.schema import FeatureSpec
from jaldrishti_ml.models.preprocess import build_preprocessor


class ConformalQuantileRegressor(RegressorMixin, BaseEstimator):
    """Gradient-boosted quantile regression with a conformalised interval.

    Parameters
    ----------
    numeric, categorical:
        Input column names.
    interval_level:
        Target coverage of the range, e.g. 0.8 for "8 times in 10".
    calibration_fraction:
        Share of the training data held back to measure how wide the range
        really needs to be.
    """

    def __init__(
        self,
        numeric: tuple[str, ...] = (),
        categorical: tuple[str, ...] = (),
        interval_level: float = 0.8,
        calibration_fraction: float = 0.2,
        n_estimators: int = 200,
        random_state: int = 0,
    ):
        self.numeric = numeric
        self.categorical = categorical
        self.interval_level = interval_level
        self.calibration_fraction = calibration_fraction
        self.n_estimators = n_estimators
        self.random_state = random_state

    def fit(self, X: pd.DataFrame, y):
        y = np.asarray(y, dtype=float)
        spec = FeatureSpec(numeric=tuple(self.numeric), categorical=tuple(self.categorical))
        X_fit, X_cal, y_fit, y_cal = train_test_split(
            X, y, test_size=self.calibration_fraction, random_state=self.random_state
        )

        self.preprocessor_ = build_preprocessor(spec).fit(X_fit)
        features = self.preprocessor_.transform(X_fit)

        tail = (1 - self.interval_level) / 2
        base = GradientBoostingRegressor(
            n_estimators=self.n_estimators, max_depth=3, learning_rate=0.08, subsample=0.9, random_state=self.random_state
        )
        self.models_ = {}
        for name, quantile in (("lower", tail), ("median", 0.5), ("upper", 1 - tail)):
            model = clone(base).set_params(loss="quantile", alpha=quantile)
            self.models_[name] = model.fit(features, y_fit)

        # Conformal step: how far outside the raw range do held-back truths fall?
        lower, _, upper = self._raw(X_cal)
        miss = np.maximum(lower - y_cal, y_cal - upper)
        rank = min(1.0, np.ceil((len(y_cal) + 1) * self.interval_level) / len(y_cal))
        self.margin_ = float(np.quantile(miss, rank, method="higher"))
        self.n_features_in_ = X.shape[1]
        return self

    def _raw(self, X: pd.DataFrame) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        features = self.preprocessor_.transform(X)
        stacked = np.vstack([self.models_[name].predict(features) for name in ("lower", "median", "upper")])
        # Quantile models are fitted separately and can cross; keep them in order.
        ordered = np.sort(stacked, axis=0)
        return ordered[0], ordered[1], ordered[2]

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        """The middle estimate."""
        return self._raw(X)[1]

    def predict_interval(self, X: pd.DataFrame) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """(lower, middle, upper). The range is widened by the calibrated margin and never goes below ground."""
        lower, median, upper = self._raw(X)
        return np.maximum(lower - self.margin_, 0.0), median, upper + self.margin_


def build_depth_model(spec: FeatureSpec, interval_level: float, random_state: int = 0) -> ConformalQuantileRegressor:
    return ConformalQuantileRegressor(
        numeric=spec.numeric,
        categorical=spec.categorical,
        interval_level=interval_level,
        random_state=random_state,
    )
