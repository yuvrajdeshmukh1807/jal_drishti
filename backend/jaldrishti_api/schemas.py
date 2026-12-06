"""Request bodies. Every field is validated here before anything touches the database."""

from __future__ import annotations

from datetime import date
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, field_validator, model_validator

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=240)]
OptionalText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^\+?\d[\d\s-]{8,14}$")]

Language = Literal["en", "hi", "mr"]
BorewellType = Literal["borewell", "tubewell", "dug_well", "dug_cum_borewell"]
PumpType = Literal["submersible", "jet", "centrifugal", "other"]
ReadingKind = Literal["measured", "estimated"]

_COMMON_PASSWORDS = {"password", "password1", "12345678", "123456789", "qwertyuiop", "11111111", "iloveyou"}


class Strict(BaseModel):
    """Unknown fields are rejected rather than silently ignored."""

    model_config = ConfigDict(extra="forbid")


def _check_password(value: str) -> str:
    if value.lower() in _COMMON_PASSWORDS or len(set(value)) < 4:
        raise ValueError("This password is too easy to guess. Choose a longer or less common one.")
    return value


# ------------------------------------------------------------------------ auth


class RegisterIn(Strict):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: Name

    _password = field_validator("password")(_check_password)


class LoginIn(Strict):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class PasswordChangeIn(Strict):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    _password = field_validator("new_password")(_check_password)


# --------------------------------------------------------------------- profile


class ProfileUpdateIn(Strict):
    full_name: Name | None = None
    preferred_language: Language | None = None
    phone: Phone | None = None


class NotificationPrefsIn(Strict):
    email_enabled: bool
    email: EmailStr | None = None
    sms_enabled: bool
    phone: Phone | None = None

    @model_validator(mode="after")
    def _need_contact(self) -> NotificationPrefsIn:
        if self.email_enabled and not self.email:
            raise ValueError("Enter an email address to receive email alerts.")
        if self.sms_enabled and not self.phone:
            raise ValueError("Enter a mobile number to receive SMS alerts.")
        return self


class Coordinates(Strict):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class FarmIn(Coordinates):
    name: Name
    village: OptionalText | None = None
    district: OptionalText | None = None
    state: OptionalText | None = None
    is_primary: bool = False


class FarmUpdateIn(Strict):
    name: Name | None = None
    village: OptionalText | None = None
    district: OptionalText | None = None
    state: OptionalText | None = None
    latitude: float | None = Field(None, ge=-90, le=90)
    longitude: float | None = Field(None, ge=-180, le=180)

    @model_validator(mode="after")
    def _both_or_neither(self) -> FarmUpdateIn:
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Send both latitude and longitude, or neither.")
        return self


# ------------------------------------------------------------------- borewells


class PumpIn(Strict):
    type: PumpType | None = None
    power_hp: float | None = Field(None, gt=0, le=100)
    hours_per_day: float | None = Field(None, ge=0, le=24)


class ReadingIn(Strict):
    recorded_on: date
    depth_m: float = Field(ge=0, le=1000)
    kind: ReadingKind = "measured"

    @field_validator("recorded_on")
    @classmethod
    def _not_future(cls, value: date) -> date:
        if value > date.today():
            raise ValueError("The date of a reading cannot be in the future.")
        return value

    @field_validator("depth_m")
    @classmethod
    def _one_decimal(cls, value: float) -> float:
        return round(value, 1)


class BorewellIn(Strict):
    name: Name
    location_description: ShortText
    latitude: float | None = Field(None, ge=-90, le=90)
    longitude: float | None = Field(None, ge=-180, le=180)
    drilling_depth_m: float = Field(gt=0, le=1000)
    borewell_type: BorewellType = "borewell"
    installed_on: date | None = None
    pump: PumpIn = Field(default_factory=PumpIn)
    critical_depth_m: float | None = Field(None, gt=0, le=1000)
    #: Past water levels known at registration.
    history: list[ReadingIn] = Field(default_factory=list, max_length=500)

    @model_validator(mode="after")
    def _consistent(self) -> BorewellIn:
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Send both latitude and longitude, or neither.")
        if self.installed_on and self.installed_on > date.today():
            raise ValueError("The installation date cannot be in the future.")
        if self.critical_depth_m is not None and self.critical_depth_m > self.drilling_depth_m:
            raise ValueError("The critical level must be above the bottom of the borewell.")
        if any(reading.depth_m > self.drilling_depth_m for reading in self.history):
            raise ValueError("A past water level cannot be deeper than the borewell itself.")
        return self


class BorewellUpdateIn(Strict):
    name: Name | None = None
    location_description: ShortText | None = None
    latitude: float | None = Field(None, ge=-90, le=90)
    longitude: float | None = Field(None, ge=-180, le=180)
    drilling_depth_m: float | None = Field(None, gt=0, le=1000)
    borewell_type: BorewellType | None = None
    installed_on: date | None = None
    pump: PumpIn | None = None
    #: Send null to switch the critical-level warning off.
    critical_depth_m: float | None = Field(None, gt=0, le=1000)

    @model_validator(mode="after")
    def _both_or_neither(self) -> BorewellUpdateIn:
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Send both latitude and longitude, or neither.")
        return self


class BorewellRiskIn(Strict):
    """What the farmer knows that the records do not hold. Everything else comes from the borewell's own record."""

    lithology: Literal["weathered_basalt", "vesicular_basalt", "massive_basalt", "sand_gravel", "granite", "sandstone"] | None = None
    annual_rainfall_mm: float | None = Field(None, ge=0, le=12000)
    monsoon_rainfall_mm: float | None = Field(None, ge=0, le=12000)
    #: Change in how much water the borewell gives, over about two years. Negative means less water.
    recent_yield_change_percent: float | None = Field(None, ge=-100, le=200)


# ----------------------------------------------------------------------- admin


class AdminUserUpdateIn(Strict):
    is_active: bool | None = None
    role: Literal["farmer", "admin"] | None = None


class GeologyImportIn(Strict):
    """A GeoJSON FeatureCollection to store as geological records under one named source."""

    source: Name
    source_kind: Literal["verified", "demo"]
    record_type: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=48)] = "lithology"
    feature_collection: dict[str, Any]

    @field_validator("feature_collection")
    @classmethod
    def _is_feature_collection(cls, value: dict) -> dict:
        features = value.get("features")
        if value.get("type") != "FeatureCollection" or not isinstance(features, list) or not features:
            raise ValueError("Send a GeoJSON FeatureCollection with at least one feature.")
        if len(features) > 2000:
            raise ValueError("At most 2000 features can be imported at once.")
        return value
