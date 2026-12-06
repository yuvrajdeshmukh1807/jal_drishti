"""Figures derived from a borewell's readings. Everything here uses MEASURED readings only."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

from jaldrishti_api.monitoring.config import POST_MONSOON_MONTHS, PRE_MONSOON_MONTHS


@dataclass(frozen=True)
class Reading:
    """A water level reading, independent of how it is stored."""

    day: date
    depth: float
    source: str = "manual"
    kind: str = "measured"


def measured_only(readings: list[Reading]) -> list[Reading]:
    return sorted((r for r in readings if r.kind == "measured"), key=lambda r: r.day)


def latest(readings: list[Reading]) -> Reading | None:
    return readings[-1] if readings else None


def reading_near(readings: list[Reading], day: date, tolerance_days: int) -> Reading | None:
    """The reading closest to `day`, if one lies within the tolerance."""
    best, best_gap = None, None
    for reading in readings:
        gap = abs((reading.day - day).days)
        if gap <= tolerance_days and (best_gap is None or gap < best_gap):
            best, best_gap = reading, gap
    return best


def level_at(measured: list[Reading], day: date, bracket_days: int, nearest_days: int) -> float | None:
    """The measured level on a given day.

    Groundwater swings by metres within a season, so "the nearest reading" can
    be a month out and give a false change. Where there is a measured reading
    either side of the day, the level is read off the straight line between
    them. Otherwise a single reading is accepted only if it is very close.
    """
    before = [r for r in measured if r.day <= day]
    after = [r for r in measured if r.day > day]
    if before and after and (after[0].day - before[-1].day).days <= bracket_days:
        earlier, later = before[-1], after[0]
        share = (day - earlier.day).days / (later.day - earlier.day).days
        return round(earlier.depth + (later.depth - earlier.depth) * share, 1)
    nearest = reading_near(measured, day, nearest_days)
    return nearest.depth if nearest else None


@dataclass(frozen=True)
class YearChange:
    #: The measured level one year before `later`, read between readings where needed.
    year_ago_depth: float
    later: Reading

    @property
    def change(self) -> float:
        """Positive means the water is deeper now."""
        return round(self.later.depth - self.year_ago_depth, 1)


def change_over_year(measured: list[Reading], bracket_days: int, nearest_days: int) -> YearChange | None:
    """Change against the level exactly a year before the latest measured reading.

    Comparing a full year apart removes the seasonal swing.
    """
    last = latest(measured)
    if last is None:
        return None
    try:
        year_ago = last.day.replace(year=last.day.year - 1)
    except ValueError:  # 29 February
        year_ago = last.day - timedelta(days=365)
    depth = level_at(measured[:-1], year_ago, bracket_days, nearest_days)
    return YearChange(depth, last) if depth is not None else None

@dataclass(frozen=True)
class SeasonalYear:
    year: int
    #: Deepest measured level before the monsoon.
    pre_monsoon: float | None
    #: Shallowest measured level after the monsoon.
    post_monsoon: float | None

    @property
    def recovery(self) -> float | None:
        if self.pre_monsoon is None or self.post_monsoon is None:
            return None
        return round(self.pre_monsoon - self.post_monsoon, 1)


def seasonal_by_year(measured: list[Reading]) -> list[SeasonalYear]:
    seasons = []
    for year in sorted({r.day.year for r in measured}):
        in_year = [r for r in measured if r.day.year == year]
        pre = [r.depth for r in in_year if r.day.month in PRE_MONSOON_MONTHS]
        post = [r.depth for r in in_year if r.day.month in POST_MONSOON_MONTHS]
        seasons.append(SeasonalYear(year, max(pre) if pre else None, min(post) if post else None))
    return seasons
