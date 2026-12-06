"""Shared input handling for all three models."""

from __future__ import annotations

from collections.abc import Mapping

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

from jaldrishti_ml.features.schema import FeatureSpec


def prepare_frame(data: pd.DataFrame | Mapping, spec: FeatureSpec) -> pd.DataFrame:
    """Return exactly the model's columns, in order, with consistent types.

    Missing columns are added as empty. Numbers become floats and categories
    become plain objects with NaN for "not given", whatever arrived.
    """
    frame = pd.DataFrame([data]) if isinstance(data, Mapping) else data
    frame = frame.reindex(columns=spec.columns)
    for column in spec.numeric:
        frame[column] = pd.to_numeric(frame[column], errors="coerce").astype(float)
    for column in spec.categorical:
        values = frame[column].astype(object)
        frame[column] = values.where(values.notna(), np.nan)
    return frame


def build_preprocessor(spec: FeatureSpec) -> ColumnTransformer:
    """Fill gaps and encode categories.

    Missing numbers are filled with the training median and flagged, so the
    model can learn that "not measured" is itself informative. Categories the
    model never saw are ignored rather than causing an error.
    """
    numeric = SimpleImputer(strategy="median", add_indicator=True)
    categorical = Pipeline(
        [
            ("fill", SimpleImputer(strategy="constant", fill_value="not_given")),
            ("encode", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )
    return ColumnTransformer(
        [("numeric", numeric, list(spec.numeric)), ("categorical", categorical, list(spec.categorical))],
        verbose_feature_names_out=False,
    )
