"""Versioned storage for trained models.

Layout:

    artifacts/
      <model name>/
        LATEST                  <- text file holding the current version
        <version>/
          model.joblib          <- the fitted model and everything prediction needs
          manifest.json         <- human-readable record: data, metrics, thresholds

A version is never overwritten. Training always writes a new folder and then
moves the LATEST pointer, so an earlier model can be restored by editing one
file.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib

from jaldrishti_ml import config


@dataclass
class ModelBundle:
    """A loaded model with its manifest."""

    name: str
    version: str
    #: estimator, spec, baseline, quartiles, ranges, train_coords_rad
    payload: dict[str, Any]
    manifest: dict[str, Any]

    @property
    def is_demonstration(self) -> bool:
        return bool(self.manifest.get("demonstration_only", True))


def _model_dir(name: str, artifacts_dir: Path | None = None) -> Path:
    return (artifacts_dir or config.ARTIFACTS_DIR) / name


def save(name: str, payload: dict[str, Any], manifest: dict[str, Any], artifacts_dir: Path | None = None) -> Path:
    version = manifest["version"]
    folder = _model_dir(name, artifacts_dir) / version
    folder.mkdir(parents=True, exist_ok=True)
    joblib.dump(payload, folder / "model.joblib", compress=3)
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=2, default=str), encoding="utf-8")
    (_model_dir(name, artifacts_dir) / "LATEST").write_text(version, encoding="utf-8")
    return folder


def latest_version(name: str, artifacts_dir: Path | None = None) -> str | None:
    pointer = _model_dir(name, artifacts_dir) / "LATEST"
    return pointer.read_text(encoding="utf-8").strip() if pointer.exists() else None


def load(name: str, version: str | None = None, artifacts_dir: Path | None = None) -> ModelBundle | None:
    """Load a model, or return None if it has not been trained yet."""
    version = version or latest_version(name, artifacts_dir)
    if not version:
        return None
    folder = _model_dir(name, artifacts_dir) / version
    if not (folder / "model.joblib").exists():
        return None
    return ModelBundle(
        name=name,
        version=version,
        payload=joblib.load(folder / "model.joblib"),
        manifest=json.loads((folder / "manifest.json").read_text(encoding="utf-8")),
    )
