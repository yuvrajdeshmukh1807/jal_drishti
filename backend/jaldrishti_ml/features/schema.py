"""The features the engine understands, and which model uses which.

Features are organised into *evidence groups* (terrain, geology, rainfall...).
Groups are what the engine reasons about when deciding whether a request
carries enough information, and what it reports back as "data sources used".
"""

from __future__ import annotations

from dataclasses import dataclass, field

# --------------------------------------------------------------------------
# Allowed values for categorical features
# --------------------------------------------------------------------------

SOIL_TYPES = ("black_cotton", "red_loam", "alluvial", "laterite", "sandy_loam")
GEOLOGICAL_FORMATIONS = ("deccan_trap", "alluvium", "granite_gneiss", "sedimentary")
LITHOLOGIES = (
    "weathered_basalt",
    "vesicular_basalt",
    "massive_basalt",
    "sand_gravel",
    "granite",
    "sandstone",
)
AQUIFER_TYPES = ("unconfined", "semi_confined", "confined")

CATEGORIES: dict[str, tuple[str, ...]] = {
    "soil_type": SOIL_TYPES,
    "geological_formation": GEOLOGICAL_FORMATIONS,
    "lithology": LITHOLOGIES,
    "aquifer_type": AQUIFER_TYPES,
}

# --------------------------------------------------------------------------
# Evidence groups
# --------------------------------------------------------------------------


@dataclass(frozen=True)
class EvidenceGroup:
    key: str
    #: Plain-language name shown to users.
    label: str
    features: tuple[str, ...]
    #: Where this kind of information would come from in a real deployment.
    typical_source: str


EVIDENCE_GROUPS: tuple[EvidenceGroup, ...] = (
    EvidenceGroup("location", "Location", ("latitude", "longitude"), "Chosen on the map"),
    EvidenceGroup(
        "terrain",
        "Terrain",
        ("elevation_m", "slope_percent", "drainage_density_km_per_km2", "distance_to_stream_km"),
        "Elevation model and drainage maps",
    ),
    EvidenceGroup("soil", "Soil", ("soil_type",), "Soil survey maps"),
    EvidenceGroup(
        "geology",
        "Geology and rock type",
        ("geological_formation", "lithology"),
        "Geological Survey of India maps",
    ),
    EvidenceGroup(
        "rainfall",
        "Rainfall history",
        ("annual_rainfall_mm", "monsoon_rainfall_mm", "rainfall_variability_cv"),
        "India Meteorological Department gridded rainfall",
    ),
    EvidenceGroup(
        "aquifer",
        "Aquifer characteristics",
        ("aquifer_type", "aquifer_thickness_m", "weathered_zone_thickness_m"),
        "Central Ground Water Board aquifer mapping",
    ),
    EvidenceGroup(
        "groundwater_levels",
        "Groundwater level history",
        ("pre_monsoon_depth_m", "post_monsoon_depth_m", "water_level_trend_m_per_year"),
        "Central Ground Water Board monitoring wells (India-WRIS)",
    ),
    EvidenceGroup(
        "nearby_borewells",
        "Nearby borewell records",
        ("nearby_borewell_count", "nearby_success_rate", "nearby_median_depth_m"),
        "Verified local drilling records",
    ),
    EvidenceGroup(
        "borewell",
        "This borewell",
        ("borewell_depth_m", "borewell_age_years", "pump_hours_per_day", "recent_yield_change_percent"),
        "The farmer's own records",
    ),
)

GROUPS_BY_KEY = {group.key: group for group in EVIDENCE_GROUPS}
GROUP_OF_FEATURE = {feature: group.key for group in EVIDENCE_GROUPS for feature in group.features}

# --------------------------------------------------------------------------
# Plain-language feature names and units, for explanations
# --------------------------------------------------------------------------

FEATURE_LABELS: dict[str, tuple[str, str]] = {
    # feature: (label, unit)
    "latitude": ("Location (north-south)", "°"),
    "longitude": ("Location (east-west)", "°"),
    "elevation_m": ("Height of the land", "m"),
    "slope_percent": ("Slope of the land", "%"),
    "drainage_density_km_per_km2": ("Density of streams in the area", "km per sq km"),
    "distance_to_stream_km": ("Distance to the nearest stream", "km"),
    "soil_type": ("Soil type", ""),
    "geological_formation": ("Geological formation", ""),
    "lithology": ("Rock type", ""),
    "annual_rainfall_mm": ("Yearly rainfall", "mm"),
    "monsoon_rainfall_mm": ("Monsoon rainfall", "mm"),
    "rainfall_variability_cv": ("How much rainfall varies from year to year", ""),
    "aquifer_type": ("Type of aquifer", ""),
    "aquifer_thickness_m": ("Thickness of the water-bearing layer", "m"),
    "weathered_zone_thickness_m": ("Thickness of weathered rock", "m"),
    "pre_monsoon_depth_m": ("Water level before the monsoon", "m below ground"),
    "post_monsoon_depth_m": ("Water level after the monsoon", "m below ground"),
    "water_level_trend_m_per_year": ("How fast the water level is falling", "m per year"),
    "nearby_borewell_count": ("Number of nearby borewell records", ""),
    "nearby_success_rate": ("Share of nearby borewells that found water", ""),
    "nearby_median_depth_m": ("Typical depth of nearby borewells", "m"),
    "borewell_depth_m": ("Depth of this borewell", "m"),
    "borewell_age_years": ("Age of this borewell", "years"),
    "pump_hours_per_day": ("Hours of pumping each day", "hours"),
    "recent_yield_change_percent": ("Change in yield over the last two years", "%"),
}

# --------------------------------------------------------------------------
# Which model uses which features
# --------------------------------------------------------------------------


@dataclass(frozen=True)
class FeatureSpec:
    """Input columns for one model."""

    numeric: tuple[str, ...]
    categorical: tuple[str, ...]
    #: Evidence groups this model draws on, in reporting order.
    groups: tuple[str, ...] = field(default=())

    @property
    def columns(self) -> list[str]:
        return [*self.numeric, *self.categorical]


_SITE_NUMERIC = (
    "latitude",
    "longitude",
    "elevation_m",
    "slope_percent",
    "drainage_density_km_per_km2",
    "distance_to_stream_km",
    "annual_rainfall_mm",
    "monsoon_rainfall_mm",
    "rainfall_variability_cv",
    "aquifer_thickness_m",
    "weathered_zone_thickness_m",
    "pre_monsoon_depth_m",
    "post_monsoon_depth_m",
    "water_level_trend_m_per_year",
    "nearby_borewell_count",
    "nearby_success_rate",
    "nearby_median_depth_m",
)
_SITE_CATEGORICAL = ("soil_type", "geological_formation", "lithology", "aquifer_type")
_SITE_GROUPS = ("location", "terrain", "soil", "geology", "rainfall", "aquifer", "groundwater_levels", "nearby_borewells")

#: Potential and depth both describe the ground at a site, so they share inputs.
SITE_SPEC = FeatureSpec(numeric=_SITE_NUMERIC, categorical=_SITE_CATEGORICAL, groups=_SITE_GROUPS)

#: Failure risk is about one borewell and how it is used. It is a different
#: question from potential: a borewell in a high-potential zone can still fail
#: if it is shallow, over-pumped, or the water level is falling. It therefore
#: has its own inputs. Coordinates are deliberately not predictors here (they
#: are still used to check the location is one the model knows).
FAILURE_SPEC = FeatureSpec(
    numeric=(
        "annual_rainfall_mm",
        "monsoon_rainfall_mm",
        "rainfall_variability_cv",
        "aquifer_thickness_m",
        "weathered_zone_thickness_m",
        "pre_monsoon_depth_m",
        "post_monsoon_depth_m",
        "water_level_trend_m_per_year",
        "nearby_borewell_count",
        "nearby_success_rate",
        "borewell_depth_m",
        "borewell_age_years",
        "pump_hours_per_day",
        "recent_yield_change_percent",
    ),
    categorical=("lithology", "aquifer_type"),
    groups=("location", "geology", "rainfall", "aquifer", "groundwater_levels", "nearby_borewells", "borewell"),
)

POTENTIAL_CLASSES = ("low", "moderate", "high")
FAILURE_CLASSES = ("low", "moderate", "high")

TARGET_POTENTIAL = "potential_class"
TARGET_DEPTH = "depth_to_water_zone_m"
TARGET_FAILURE = "failure_risk_class"

MODEL_NAMES = ("potential", "depth", "failure_risk")
