"""SYNTHETIC data, for software testing only.

Nothing produced here is a measurement. The generator invents sites and
borewells from made-up rules so that the training pipeline, the evaluation
code and the API can be exercised end to end before real datasets are
connected. The rules are loosely shaped like hard-rock hydrogeology (deeper
weathering and more rainfall help; steep slopes and massive rock do not) so
that the models have something learnable, but the numbers have no scientific
standing and must never be read as findings about any real place.

Every row carries `is_synthetic = True`, and any model trained on this data
is marked as a demonstration model that has not been validated.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from jaldrishti_ml.features.schema import TARGET_DEPTH, TARGET_FAILURE, TARGET_POTENTIAL

#: The invented sites all fall in this box (a patch of Maharashtra around Jalna).
REGION = {"lat_min": 19.55, "lat_max": 20.15, "lng_min": 75.55, "lng_max": 76.25}

_LITHOLOGY_SCORE = {"sand_gravel": 1.0, "weathered_basalt": 0.7, "vesicular_basalt": 0.5, "massive_basalt": 0.15}
_LITHOLOGY_DEPTH_OFFSET = {"sand_gravel": -20.0, "weathered_basalt": -8.0, "vesicular_basalt": 6.0, "massive_basalt": 22.0}

#: Columns that may be blanked out, to make sure missing values are handled.
_MAY_BE_MISSING_NUMERIC = (
    "elevation_m",
    "slope_percent",
    "drainage_density_km_per_km2",
    "distance_to_stream_km",
    "monsoon_rainfall_mm",
    "rainfall_variability_cv",
    "aquifer_thickness_m",
    "weathered_zone_thickness_m",
    "post_monsoon_depth_m",
    "water_level_trend_m_per_year",
)
_MAY_BE_MISSING_CATEGORICAL = ("soil_type", "aquifer_type")


@dataclass(frozen=True)
class SyntheticData:
    sites: pd.DataFrame
    borewells: pd.DataFrame


def _zscore(values: np.ndarray) -> np.ndarray:
    return (values - np.nanmean(values)) / (np.nanstd(values) + 1e-9)


def _flip_to_adjacent(rng: np.random.Generator, codes: np.ndarray, share: float) -> np.ndarray:
    """Move a share of labels one class up or down, so the classes are not perfectly separable."""
    flipped = codes.copy()
    chosen = rng.random(codes.size) < share
    step = rng.choice([-1, 1], size=codes.size)
    flipped[chosen] = np.clip(codes[chosen] + step[chosen], 0, 2)
    return flipped


def _generate_sites(rng: np.random.Generator, n: int) -> pd.DataFrame:
    lat = rng.uniform(REGION["lat_min"], REGION["lat_max"], n)
    lng = rng.uniform(REGION["lng_min"], REGION["lng_max"], n)
    # A smooth surface over the region, so nearby sites resemble each other.
    surface = np.sin((lat - REGION["lat_min"]) * 6.0) + np.cos((lng - REGION["lng_min"]) * 5.0)

    formation = rng.choice(["deccan_trap", "alluvium"], size=n, p=[0.85, 0.15])
    basalt = rng.choice(["weathered_basalt", "vesicular_basalt", "massive_basalt"], size=n, p=[0.45, 0.25, 0.30])
    lithology = np.where(formation == "alluvium", "sand_gravel", basalt)
    lith_score = np.vectorize(_LITHOLOGY_SCORE.get)(lithology).astype(float)

    soil = np.where(
        formation == "alluvium",
        rng.choice(["alluvial", "sandy_loam"], size=n, p=[0.7, 0.3]),
        rng.choice(["black_cotton", "red_loam", "laterite"], size=n, p=[0.6, 0.25, 0.15]),
    )

    elevation = 480 + 90 * surface + rng.normal(0, 25, n)
    slope = np.clip(rng.gamma(2.0, 1.6, n), 0, 25)
    drainage = np.clip(rng.normal(1.8, 0.6, n), 0.2, 4.0)
    stream_distance = np.clip(rng.exponential(1.5, n), 0, 8)

    annual_rain = np.clip(rng.normal(700, 110, n) + 40 * surface, 350, 1200)
    monsoon_rain = annual_rain * np.clip(rng.normal(0.82, 0.04, n), 0.65, 0.95)
    rain_cv = np.clip(rng.normal(0.27, 0.06, n), 0.1, 0.5)

    aquifer_type = np.select(
        [lithology == "sand_gravel", lithology == "weathered_basalt", lithology == "vesicular_basalt"],
        [
            np.full(n, "unconfined"),
            rng.choice(["unconfined", "semi_confined"], size=n, p=[0.7, 0.3]),
            rng.choice(["semi_confined", "confined"], size=n, p=[0.7, 0.3]),
        ],
        default=rng.choice(["confined", "semi_confined"], size=n, p=[0.5, 0.5]),
    )
    weathered = np.clip(rng.normal(4 + 14 * lith_score, 4, n), 0, 40)
    aquifer_thickness = np.clip(rng.normal(8 + 25 * lith_score, 6, n), 1, 60)

    # Hidden "how good is the ground here" value that the targets derive from.
    quality = _zscore(
        1.3 * lith_score
        + 0.035 * weathered
        + 0.02 * aquifer_thickness
        + 0.0016 * (annual_rain - 700)
        - 0.05 * slope
        - 0.12 * stream_distance
        + 0.15 * (drainage - 1.8)
        + rng.normal(0, 0.35, n)
    )

    potential_code = np.where(quality > 0.55, 2, np.where(quality < -0.55, 0, 1))
    potential_code = _flip_to_adjacent(rng, potential_code, share=0.06)

    pre_monsoon = np.clip(14 - 4.5 * quality + 0.01 * (elevation - 480) + rng.normal(0, 2.5, n), 2, 45)
    recharge_rise = np.clip(rng.normal(5 + 0.004 * (annual_rain - 700), 1.5, n), 0.5, 15)
    post_monsoon = np.clip(pre_monsoon - recharge_rise, 0.5, 40)
    trend = np.clip(rng.normal(0.35 - 0.15 * quality, 0.3, n), -1.0, 2.5)

    depth_offset = np.vectorize(_LITHOLOGY_DEPTH_OFFSET.get)(lithology).astype(float)
    depth = np.clip(
        38 + 2.2 * pre_monsoon + depth_offset - 0.5 * weathered + 0.04 * (elevation - 480) + rng.normal(0, 9, n),
        15,
        220,
    )

    nearby_count = rng.poisson(6 + 3 * (quality > 0)).astype(float)
    nearby_count[rng.random(n) < 0.08] = 0
    has_nearby = nearby_count > 0
    nearby_success = np.where(has_nearby, np.clip(0.55 + 0.18 * quality + rng.normal(0, 0.12, n), 0, 1), np.nan)
    nearby_depth = np.where(has_nearby, depth + rng.normal(0, 12, n), np.nan)

    frame = pd.DataFrame(
        {
            "latitude": lat.round(5),
            "longitude": lng.round(5),
            "elevation_m": elevation.round(1),
            "slope_percent": slope.round(2),
            "drainage_density_km_per_km2": drainage.round(2),
            "distance_to_stream_km": stream_distance.round(2),
            "soil_type": soil,
            "geological_formation": formation,
            "lithology": lithology,
            "annual_rainfall_mm": annual_rain.round(0),
            "monsoon_rainfall_mm": monsoon_rain.round(0),
            "rainfall_variability_cv": rain_cv.round(3),
            "aquifer_type": aquifer_type,
            "aquifer_thickness_m": aquifer_thickness.round(1),
            "weathered_zone_thickness_m": weathered.round(1),
            "pre_monsoon_depth_m": pre_monsoon.round(1),
            "post_monsoon_depth_m": post_monsoon.round(1),
            "water_level_trend_m_per_year": trend.round(2),
            "nearby_borewell_count": nearby_count,
            "nearby_success_rate": np.round(nearby_success, 2),
            "nearby_median_depth_m": np.round(nearby_depth, 1),
            TARGET_POTENTIAL: np.array(["low", "moderate", "high"])[potential_code],
            TARGET_DEPTH: depth.round(1),
        }
    )
    return frame


def _blank_some_values(rng: np.random.Generator, frame: pd.DataFrame) -> pd.DataFrame:
    """Remove a small share of optional values, as real records always have gaps."""
    frame = frame.copy()
    for column in _MAY_BE_MISSING_NUMERIC:
        if column in frame:
            frame.loc[rng.random(len(frame)) < 0.06, column] = np.nan
    for column in _MAY_BE_MISSING_CATEGORICAL:
        if column in frame:
            frame[column] = frame[column].astype(object)
            frame.loc[rng.random(len(frame)) < 0.04, column] = None
    return frame


def _generate_borewells(rng: np.random.Generator, n: int) -> pd.DataFrame:
    frame = _generate_sites(rng, n)

    borewell_depth = np.clip(frame[TARGET_DEPTH].to_numpy() + rng.normal(12, 18, n), 20, 300)
    age = np.clip(rng.gamma(2.0, 4.5, n), 0, 40)
    pump_hours = np.clip(rng.normal(5, 2.2, n), 0.5, 16)

    # Heavier pumping pulls the water level down faster.
    trend = np.clip(frame["water_level_trend_m_per_year"].to_numpy() + 0.12 * (pump_hours - 5), -1.0, 3.0)
    yield_change = np.clip(-6 * trend - 1.2 * (pump_hours - 5) + rng.normal(0, 8, n), -90, 30)

    # Share of the borewell that still stands in water before the monsoon.
    headroom = (borewell_depth - frame["pre_monsoon_depth_m"].to_numpy()) / borewell_depth
    nearby_success = frame["nearby_success_rate"].fillna(frame["nearby_success_rate"].mean()).to_numpy()

    risk = (
        1.1 * _zscore(trend)
        + 0.5 * _zscore(pump_hours)
        - 1.0 * _zscore(headroom)
        + 0.35 * _zscore(age)
        - 0.6 * _zscore(nearby_success)
        - 0.3 * _zscore(frame["annual_rainfall_mm"].to_numpy())
        + rng.normal(0, 0.7, n)
    )
    low_cut, high_cut = np.quantile(risk, [0.35, 0.70])
    risk_code = np.where(risk > high_cut, 2, np.where(risk < low_cut, 0, 1))
    risk_code = _flip_to_adjacent(rng, risk_code, share=0.05)

    frame["water_level_trend_m_per_year"] = trend.round(2)
    frame["borewell_depth_m"] = borewell_depth.round(1)
    frame["borewell_age_years"] = age.round(1)
    frame["pump_hours_per_day"] = pump_hours.round(1)
    frame["recent_yield_change_percent"] = yield_change.round(1)
    frame[TARGET_FAILURE] = np.array(["low", "moderate", "high"])[risk_code]
    return frame.drop(columns=[TARGET_POTENTIAL, TARGET_DEPTH])


def generate(n_sites: int = 4000, n_borewells: int = 4000, seed: int = 42) -> SyntheticData:
    """Create the two synthetic tables. The same seed always gives the same data."""
    rng = np.random.default_rng(seed)
    sites = _blank_some_values(rng, _generate_sites(rng, n_sites))
    borewells = _blank_some_values(rng, _generate_borewells(rng, n_borewells))
    for frame in (sites, borewells):
        frame["is_synthetic"] = True
    return SyntheticData(sites=sites, borewells=borewells)
