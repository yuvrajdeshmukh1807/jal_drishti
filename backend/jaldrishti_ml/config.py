"""Settings and decision thresholds for the prediction engine.

Every number that decides whether the engine answers or declines lives here,
so it can be reviewed and changed in one place.
"""

from __future__ import annotations

import os
from dataclasses import asdict, dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = Path(os.environ.get("JALDRISHTI_ARTIFACTS_DIR", BACKEND_DIR / "artifacts"))

#: The exact message returned whenever the engine declines to predict.
INSUFFICIENT_MESSAGE = "Insufficient data for a reliable prediction."

#: Shown on every result that comes from a model trained on synthetic data.
DEMONSTRATION_LABEL = "DEMONSTRATION ONLY"
DEMONSTRATION_NOTICE = (
    "DEMONSTRATION ONLY. This result comes from a model trained on synthetic data created to test the "
    "software. It has not been scientifically validated and does not describe real groundwater conditions. "
    "Do not use it to decide where or how deep to drill."
)

#: Apply to every prediction, including future ones from validated models.
STANDING_LIMITATIONS = (
    "A prediction is an estimate, not a guarantee. Groundwater can change sharply over short distances.",
    "Before drilling, have the site checked on the ground by a qualified hydrogeologist.",
)
FAILURE_RISK_LIMITATIONS = (
    "A risk level is an estimate, not a guarantee. A borewell can fail, or keep working, against the odds.",
    "Before spending on deepening or a new borewell, have this one checked by a qualified professional.",
)


@dataclass(frozen=True)
class Thresholds:
    """Rules for when the engine will answer. Conservative by design."""

    # --- Is the location one the model has seen data near? ---------------
    #: The nearest training record must be within this distance.
    max_nearest_km: float = 10.0
    #: ...and at least this many training records must lie within `neighbourhood_km`.
    min_neighbours: int = 5
    neighbourhood_km: float = 15.0

    # --- Has the request supplied enough evidence? ------------------------
    #: Share of the model's input features that must be present.
    min_feature_coverage: float = 0.5
    #: Nearby borewell records count as local evidence only from this many.
    min_nearby_borewells: int = 3

    # --- Is the model's own answer clear enough? --------------------------
    #: A class prediction is withheld if its calibrated probability is below this.
    min_class_probability: float = 0.5
    #: A depth estimate is withheld if its range is wider than this share of the estimate...
    max_relative_interval_width: float = 1.0
    #: ...or wider than this many metres.
    max_interval_width_m: float = 80.0

    # --- Confidence wording ------------------------------------------------
    high_probability: float = 0.75
    medium_probability: float = 0.6
    #: Level of the depth range, e.g. 0.8 means "8 times in 10 the truth should fall inside".
    interval_level: float = 0.8

    # --- Freshness ---------------------------------------------------------
    #: Water-level observations older than this are flagged as stale.
    stale_observation_days: int = 730

    def as_dict(self) -> dict:
        return asdict(self)


THRESHOLDS = Thresholds()

#: Edge of a spatial block in degrees (about 11 km). Evaluation holds out whole
#: blocks so that a test site is never right beside a training site.
SPATIAL_BLOCK_DEGREES = 0.1
