"""Thresholds for the early warning rules.

Sensible starting points, not established standards. They should be reviewed
with a hydrogeologist and tuned against real borewell histories.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class MonitoringConfig:
    #: No measured reading for this many days: the record is out of date.
    outdated_after_days: int = 60
    #: ...and for this many: seriously out of date.
    very_outdated_after_days: int = 120

    #: Deeper than a year ago by at least this much (metres): declining.
    rapid_decline_per_year: float = 2.0
    #: ...and by at least this much: declining rapidly.
    severe_decline_per_year: float = 4.0
    #: The level a year ago is read between two measured readings no further apart than this...
    year_bracket_days: int = 62
    #: ...or, failing that, from a single reading within this many days of exactly a year ago.
    year_nearest_days: int = 16

    #: "Approaching" the critical level means within this share of it...
    approach_margin_share: float = 0.1
    #: ...or within this many metres, whichever is larger.
    approach_margin_min: float = 3.0

    #: Earlier years needed before a season can be called unusual.
    min_seasonal_years: int = 2
    #: A season is unusual when it differs from the usual by at least this many metres...
    unusual_seasonal_metres: float = 2.0
    #: ...and the monsoon recovery is at most this share of the usual recovery.
    poor_recovery_share: float = 0.75
    #: ...or the dry-season fall is at least this multiple of the usual fall.
    excess_fall_factor: float = 1.4


CONFIG = MonitoringConfig()

#: Months treated as before and after the monsoon when comparing seasons.
PRE_MONSOON_MONTHS = (3, 4, 5, 6)
POST_MONSOON_MONTHS = (10, 11, 12)
