"""Request and response shapes for the prediction API."""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

SoilType = Literal["black_cotton", "red_loam", "alluvial", "laterite", "sandy_loam"]
GeologicalFormation = Literal["deccan_trap", "alluvium", "granite_gneiss", "sedimentary"]
Lithology = Literal["weathered_basalt", "vesicular_basalt", "massive_basalt", "sand_gravel", "granite", "sandstone"]
AquiferType = Literal["unconfined", "semi_confined", "confined"]


class SiteFeatures(BaseModel):
    """What is known about a location. Only the coordinates are required.

    Leave out anything you do not know. Do not send guesses: a missing value
    is handled honestly, a guessed one is treated as fact.
    """

    model_config = ConfigDict(extra="forbid")

    latitude: float = Field(ge=-90, le=90, description="Decimal degrees")
    longitude: float = Field(ge=-180, le=180, description="Decimal degrees")

    # Terrain
    elevation_m: float | None = Field(None, ge=-100, le=9000, description="Height above sea level")
    slope_percent: float | None = Field(None, ge=0, le=100)
    drainage_density_km_per_km2: float | None = Field(None, ge=0, le=20)
    distance_to_stream_km: float | None = Field(None, ge=0, le=200)

    # Soil and geology
    soil_type: SoilType | None = None
    geological_formation: GeologicalFormation | None = None
    lithology: Lithology | None = Field(None, description="Rock type at the site")

    # Rainfall
    annual_rainfall_mm: float | None = Field(None, ge=0, le=12000, description="Long-term yearly average")
    monsoon_rainfall_mm: float | None = Field(None, ge=0, le=12000, description="June to September average")
    rainfall_variability_cv: float | None = Field(None, ge=0, le=3, description="Year-to-year variation (coefficient of variation)")

    # Aquifer
    aquifer_type: AquiferType | None = None
    aquifer_thickness_m: float | None = Field(None, ge=0, le=500)
    weathered_zone_thickness_m: float | None = Field(None, ge=0, le=200)

    # Groundwater levels
    pre_monsoon_depth_m: float | None = Field(None, ge=0, le=500, description="Depth to water before the monsoon")
    post_monsoon_depth_m: float | None = Field(None, ge=0, le=500, description="Depth to water after the monsoon")
    water_level_trend_m_per_year: float | None = Field(
        None, ge=-20, le=20, description="Positive means the water is getting deeper"
    )
    observations_as_of: date | None = Field(None, description="Date of the most recent water level reading")

    # Nearby borewells
    nearby_borewell_count: int | None = Field(None, ge=0, le=10000, description="Verified records within about 3 km")
    nearby_success_rate: float | None = Field(None, ge=0, le=1, description="Share of those that found water (0 to 1)")
    nearby_median_depth_m: float | None = Field(None, ge=0, le=1000)


class BorewellFeatures(BaseModel):
    """What is known about one existing borewell."""

    model_config = ConfigDict(extra="forbid")

    borewell_depth_m: float | None = Field(None, gt=0, le=1000, description="Drilled depth")
    borewell_age_years: float | None = Field(None, ge=0, le=100)
    pump_hours_per_day: float | None = Field(None, ge=0, le=24)
    recent_yield_change_percent: float | None = Field(
        None, ge=-100, le=200, description="Change in yield over the last two years; negative means a decline"
    )


class FailureRiskRequest(SiteFeatures):
    """A location plus the borewell at it."""

    borewell: BorewellFeatures = Field(default_factory=BorewellFeatures)

    def flat(self) -> dict[str, Any]:
        values = self.model_dump(exclude={"borewell"})
        values.update(self.borewell.model_dump())
        return values


class PredictionResponse(BaseModel):
    """Common envelope for all three predictions."""

    status: Literal["ok", "insufficient_data"]
    message: str = Field(description='"Insufficient data for a reliable prediction." when the engine declines')
    summary: str = Field(description="The result in plain language")

    demonstration_only: bool
    label: str | None = Field(description='"DEMONSTRATION ONLY" when the model was trained on synthetic data')
    notice: str | None

    prediction: dict[str, Any] | None = Field(description="The prediction, or null when declined")
    confidence: dict[str, Any] | None = Field(description="Calibrated probability or range, with a plain explanation")
    contributing_factors: list[dict[str, Any]] = Field(description="The inputs that most affected the result")
    reasons: list[str] = Field(description="Why the engine declined, if it did")
    what_would_help: list[str] = Field(description="Information that would allow a prediction")

    data_sources: dict[str, Any]
    model: dict[str, Any]
    data_freshness: dict[str, Any]
    limitations: list[str]
