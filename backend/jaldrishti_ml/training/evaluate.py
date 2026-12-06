"""Evaluation metrics for the three models."""

from __future__ import annotations

import numpy as np
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    log_loss,
    mean_absolute_error,
    precision_recall_fscore_support,
    root_mean_squared_error,
)


def expected_calibration_error(y_true: np.ndarray, probabilities: np.ndarray, classes: np.ndarray, bins: int = 10) -> float:
    """How far stated confidence is from actual accuracy, on average (0 is perfect).

    Predictions are grouped by the confidence of their top class. In each
    group, the gap between average confidence and the share that were right is
    measured, and the gaps are averaged weighted by group size.
    """
    confidence = probabilities.max(axis=1)
    predicted = classes[probabilities.argmax(axis=1)]
    correct = (predicted == y_true).astype(float)

    edges = np.linspace(0.0, 1.0, bins + 1)
    error = 0.0
    for low, high in zip(edges[:-1], edges[1:], strict=True):
        in_bin = (confidence > low) & (confidence <= high)
        if in_bin.any():
            error += in_bin.mean() * abs(correct[in_bin].mean() - confidence[in_bin].mean())
    return float(error)


def classification_metrics(y_true, probabilities: np.ndarray, classes, label_order: tuple[str, ...]) -> dict:
    """Accuracy, per-class precision / recall / F1, confusion matrix and calibration."""
    y_true = np.asarray(y_true)
    classes = np.asarray(classes)
    predicted = classes[probabilities.argmax(axis=1)]

    precision, recall, f1, support = precision_recall_fscore_support(
        y_true, predicted, labels=list(label_order), zero_division=0
    )
    macro = precision_recall_fscore_support(y_true, predicted, labels=list(label_order), average="macro", zero_division=0)

    return {
        "accuracy": round(float(accuracy_score(y_true, predicted)), 4),
        "macro": {
            "precision": round(float(macro[0]), 4),
            "recall": round(float(macro[1]), 4),
            "f1": round(float(macro[2]), 4),
        },
        "per_class": {
            label: {
                "precision": round(float(precision[index]), 4),
                "recall": round(float(recall[index]), 4),
                "f1": round(float(f1[index]), 4),
                "support": int(support[index]),
            }
            for index, label in enumerate(label_order)
        },
        "confusion_matrix": {
            "labels": list(label_order),
            "note": "Rows are the true class, columns the predicted class.",
            "matrix": confusion_matrix(y_true, predicted, labels=list(label_order)).tolist(),
        },
        "calibration": {
            "expected_calibration_error": round(expected_calibration_error(y_true, probabilities, classes), 4),
            "log_loss": round(float(log_loss(y_true, probabilities, labels=list(classes))), 4),
            "note": "Expected calibration error near 0 means the stated probabilities match how often the model is right.",
        },
    }


def regression_metrics(y_true, lower: np.ndarray, median: np.ndarray, upper: np.ndarray, interval_level: float) -> dict:
    """MAE and RMSE of the middle estimate, plus whether the range is as reliable as it claims."""
    y_true = np.asarray(y_true, dtype=float)
    inside = (y_true >= lower) & (y_true <= upper)

    return {
        "mae_m": round(float(mean_absolute_error(y_true, median)), 2),
        "rmse_m": round(float(root_mean_squared_error(y_true, median)), 2),
        "interval": {
            "target_coverage": interval_level,
            "actual_coverage": round(float(inside.mean()), 4),
            "mean_width_m": round(float((upper - lower).mean()), 2),
            "note": "Actual coverage should be close to the target. Much lower means the range is over-confident.",
        },
    }
