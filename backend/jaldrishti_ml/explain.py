"""Explaining a single prediction in words a farmer can use.

Method: for each piece of information the user supplied, ask "what would the
model have said if this one thing had been typical for the area instead?" The
change in the answer is that input's contribution. It is a simple, honest
"what-if" comparison: it describes how the model behaves, not what causes
groundwater to be where it is, and inputs that move together can share or
hide each other's effect.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from jaldrishti_ml.features.schema import FEATURE_LABELS, FeatureSpec

#: Coordinates are used by the models but "your longitude" explains nothing to a farmer.
_NOT_EXPLAINED = {"latitude", "longitude"}
_MIN_PROBABILITY_SHIFT = 0.02
_MIN_DEPTH_SHIFT_M = 1.0
_MAX_FACTORS = 5


#: Stored as a share from 0 to 1, but read more naturally as a percentage.
_SHOWN_AS_PERCENT = {"nearby_success_rate"}


def _pretty(feature: str, value) -> str:
    if isinstance(value, str):
        return value.replace("_", " ")
    number = float(value)
    if feature in _SHOWN_AS_PERCENT:
        return f"{number * 100:.0f}%"
    if abs(number) >= 100 or number == int(number):
        return f"{number:.0f}"
    return f"{number:.2f}" if abs(number) < 1 else f"{number:.1f}"


def _describe(feature: str, value, quartiles: dict) -> str:
    """'Yearly rainfall is higher than usual for the area (820 mm)'."""
    label, unit = FEATURE_LABELS[feature]
    shown = f"{_pretty(feature, value)} {unit}".strip()
    if isinstance(value, str):
        return f"{label}: {shown}"
    low, high = quartiles[feature]
    if value > high:
        comparison = "higher than usual for the area"
    elif value < low:
        comparison = "lower than usual for the area"
    else:
        comparison = "about usual for the area"
    return f"{label} is {comparison} ({shown})"


def _what_if_rows(row: pd.DataFrame, features: list[str], baseline: dict) -> pd.DataFrame:
    """One copy of the row per feature, each with that feature set to its typical value."""
    copies = pd.concat([row] * len(features), ignore_index=True)
    for index, feature in enumerate(features):
        copies.loc[index, feature] = baseline[feature]
    return copies


def _supplied(row: pd.DataFrame, spec: FeatureSpec) -> list[str]:
    return [c for c in spec.columns if c not in _NOT_EXPLAINED and pd.notna(row.iloc[0][c])]


def classifier_factors(
    estimator, row: pd.DataFrame, spec: FeatureSpec, baseline: dict, quartiles: dict, class_index: int, outcome: str
) -> list[dict]:
    """Inputs that most moved the probability of the predicted class.

    `outcome` completes the sentence, e.g. "a high groundwater potential rating".
    """
    features = _supplied(row, spec)
    if not features:
        return []

    actual = estimator.predict_proba(row)[0, class_index]
    typical = estimator.predict_proba(_what_if_rows(row, features, baseline))[:, class_index]
    shifts = actual - typical

    factors = []
    for feature, shift in sorted(zip(features, shifts, strict=True), key=lambda item: -abs(item[1])):
        if abs(shift) < _MIN_PROBABILITY_SHIFT:
            continue
        supports = shift > 0
        description = _describe(feature, row.iloc[0][feature], quartiles)
        factors.append(
            {
                "feature": feature,
                "label": FEATURE_LABELS[feature][0],
                "value": row.iloc[0][feature],
                "effect": "supports" if supports else "works_against",
                "strength": round(float(abs(shift)), 3),
                "explanation": f"{description}. This {'points towards' if supports else 'points away from'} {outcome}.",
            }
        )
    return factors[:_MAX_FACTORS]


def depth_factors(estimator, row: pd.DataFrame, spec: FeatureSpec, baseline: dict, quartiles: dict) -> list[dict]:
    """Inputs that most moved the depth estimate, in metres."""
    features = _supplied(row, spec)
    if not features:
        return []

    actual = estimator.predict(row)[0]
    typical = estimator.predict(_what_if_rows(row, features, baseline))
    shifts = actual - typical

    factors = []
    for feature, shift in sorted(zip(features, shifts, strict=True), key=lambda item: -abs(item[1])):
        if abs(shift) < _MIN_DEPTH_SHIFT_M:
            continue
        deeper = shift > 0
        description = _describe(feature, row.iloc[0][feature], quartiles)
        factors.append(
            {
                "feature": feature,
                "label": FEATURE_LABELS[feature][0],
                "value": row.iloc[0][feature],
                "effect": "deeper" if deeper else "shallower",
                "strength": round(float(abs(shift)), 1),
                "explanation": (
                    f"{description}. This makes the estimate about {abs(shift):.0f} m "
                    f"{'deeper' if deeper else 'shallower'}."
                ),
            }
        )
    return factors[:_MAX_FACTORS]


def clean_values(factors: list[dict]) -> list[dict]:
    """Make factor values JSON-friendly (numpy scalars to plain Python)."""
    for factor in factors:
        value = factor["value"]
        if isinstance(value, np.generic):
            factor["value"] = value.item()
    return factors
