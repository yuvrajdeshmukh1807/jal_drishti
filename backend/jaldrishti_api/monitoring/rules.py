"""The early warning engine: plain rules, no machine learning.

Each rule looks at a borewell's MEASURED readings and either stays quiet or
returns one warning. Rules describe what has been observed ("3.2 m deeper than
a year ago"). They never say a borewell will fail and never name a date: a
falling level is a warning sign, not a verdict.

`evaluate` is a pure function of (subject, readings, today, config).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

from jaldrishti_api.monitoring.config import CONFIG, POST_MONSOON_MONTHS, PRE_MONSOON_MONTHS, MonitoringConfig
from jaldrishti_api.monitoring.stats import (
    Reading,
    change_over_year,
    latest,
    measured_only,
    reading_near,
    seasonal_by_year,
)

NOT_A_VERDICT = "This is a warning sign to act on, not a prediction that the borewell will fail."
SEVERITY_ORDER = {"danger": 0, "warning": 1, "info": 2}


@dataclass(frozen=True)
class Subject:
    """What the rules need to know about a borewell."""

    key: str
    #: The label the farmer knows it by, e.g. "BW-003".
    label: str
    critical_depth: float | None = None


@dataclass
class Warning:
    key: str
    rule: str
    severity: str
    title: str
    body: str
    action: str
    recommendations: list[str] = field(default_factory=list)


def _fmt(value: float) -> str:
    return str(int(value)) if float(value).is_integer() else f"{value:.1f}"


def _mean(values: list[float]) -> float:
    return sum(values) / len(values)


def _record_quality(subject: Subject, readings: list[Reading], measured: list[Reading]) -> Warning | None:
    if not readings:
        return Warning(
            f"{subject.key}:no_readings",
            "no_readings",
            "info",
            "No readings yet",
            f"{subject.label} has no water level readings. Add the first one to start monitoring it.",
            "add_reading",
            ["record_reading"],
        )
    if not measured:
        return Warning(
            f"{subject.key}:needs_measurements",
            "needs_measurements",
            "info",
            "Only estimated levels on record",
            f"{subject.label} has estimated water levels but no measured ones. Warnings are based on "
            "measurements only, so none can be raised yet.",
            "add_reading",
            ["measure_not_estimate"],
        )
    return None


def _data_outdated(subject: Subject, measured: list[Reading], today: date, config: MonitoringConfig) -> Warning | None:
    age = (today - measured[-1].day).days
    if age <= config.outdated_after_days:
        return None
    return Warning(
        f"{subject.key}:data_outdated",
        "data_outdated",
        "warning" if age > config.very_outdated_after_days else "info",
        "Monitoring data outdated",
        f"The last measured reading for {subject.label} was {age} days ago. Its condition today is not known.",
        "add_reading",
        ["record_reading"],
    )


def _rapid_decline(subject: Subject, measured: list[Reading], today: date, config: MonitoringConfig) -> Warning | None:
    yearly = change_over_year(measured, config.year_bracket_days, config.year_nearest_days)
    if yearly is None or yearly.change < config.rapid_decline_per_year:
        return None
    severe = yearly.change >= config.severe_decline_per_year
    return Warning(
        f"{subject.key}:rapid_decline",
        "rapid_decline",
        "danger" if severe else "warning",
        "Water level declining rapidly" if severe else "Water level declining",
        f"The water in {subject.label} is {_fmt(yearly.change)} m deeper than at this time last year "
        f"(about {_fmt(yearly.year_ago_depth)} m then, {_fmt(yearly.later.depth)} m now). {NOT_A_VERDICT}",
        "view_borewell",
        ["reduce_pumping", "monitor_more_often", "consult_expert", "recharge_practices"]
        if severe
        else ["monitor_more_often", "reduce_pumping", "recharge_practices"],
    )


def _critical_threshold(subject: Subject, measured: list[Reading], today: date, config: MonitoringConfig) -> Warning | None:
    critical = subject.critical_depth
    if critical is None:
        return None
    level = measured[-1].depth
    margin = max(config.approach_margin_min, critical * config.approach_margin_share)
    remaining = round(critical - level, 1)
    if remaining > margin:
        return None
    reached = remaining <= 0
    return Warning(
        f"{subject.key}:critical_threshold",
        "critical_threshold",
        "danger" if reached else "warning",
        "Water level has reached your critical level" if reached else "Water level approaching your critical level",
        (
            f"The water in {subject.label} is at {_fmt(level)} m, at or below the critical level of "
            f"{_fmt(critical)} m you set. {NOT_A_VERDICT}"
        )
        if reached
        else (
            f"The water in {subject.label} is at {_fmt(level)} m, within {_fmt(remaining)} m of the critical "
            f"level of {_fmt(critical)} m you set."
        ),
        "view_borewell",
        ["reduce_pumping", "consult_expert", "monitor_more_often"] if reached else ["monitor_more_often", "reduce_pumping"],
    )


def _unusual_seasonal(subject: Subject, measured: list[Reading], today: date, config: MonitoringConfig) -> Warning | None:
    """This season is behaving differently from earlier years: a weak monsoon recovery, or an unusually steep dry-season fall."""
    last = measured[-1]
    year, month = last.day.year, last.day.month
    seasons = {season.year: season for season in seasonal_by_year(measured)}

    def warning(body: str) -> Warning:
        return Warning(
            f"{subject.key}:unusual_seasonal",
            "unusual_seasonal",
            "warning",
            "Unusual seasonal decline",
            body,
            "view_borewell",
            ["recharge_practices", "monitor_more_often", "plan_irrigation"],
        )

    if month in POST_MONSOON_MONTHS:
        current = seasons[year].recovery if year in seasons else None
        earlier = [s.recovery for s in seasons.values() if s.year < year and s.recovery is not None]
        if current is None or len(earlier) < config.min_seasonal_years:
            return None
        usual = _mean(earlier)
        if usual - current < config.unusual_seasonal_metres or current > usual * config.poor_recovery_share:
            return None
        return warning(
            f"After this monsoon the water in {subject.label} rose by {_fmt(max(0.0, current))} m. In earlier years "
            f"it usually rose by about {_fmt(round(usual, 1))} m. It is starting the dry season lower than usual."
        )

    if month <= max(PRE_MONSOON_MONTHS):

        def fall_by(season_year: int, target: Reading | None) -> float | None:
            previous = seasons.get(season_year - 1)
            high = previous.post_monsoon if previous else None
            return target.depth - high if high is not None and target is not None else None

        current = fall_by(year, last)
        earlier = []
        for season_year in seasons:
            if season_year >= year:
                continue
            try:
                same_day = last.day.replace(year=season_year)
            except ValueError:  # 29 February
                same_day = last.day.replace(year=season_year, day=28)
            fall = fall_by(season_year, reading_near(measured, same_day, 31))
            if fall is not None:
                earlier.append(fall)
        if current is None or len(earlier) < config.min_seasonal_years:
            return None
        usual = _mean(earlier)
        if current - usual < config.unusual_seasonal_metres or current < usual * config.excess_fall_factor:
            return None
        return warning(
            f"Since the last monsoon the water in {subject.label} has fallen by {_fmt(round(current, 1))} m. "
            f"By this time of year it has usually fallen by about {_fmt(round(usual, 1))} m."
        )

    return None


_RULES = (_data_outdated, _rapid_decline, _critical_threshold, _unusual_seasonal)


def evaluate(subject: Subject, readings: list[Reading], today: date, config: MonitoringConfig = CONFIG) -> list[Warning]:
    """Every warning currently true for one borewell, most serious first."""
    measured = measured_only(readings)
    quality = _record_quality(subject, readings, measured)
    if quality:
        return [quality]
    warnings = [warning for rule in _RULES if (warning := rule(subject, measured, today, config))]
    return sorted(warnings, key=lambda warning: SEVERITY_ORDER[warning.severity])


def status_from_rules(open_rules: list[tuple[str, str]]) -> str:
    """One-word condition for a borewell, from its open (rule, severity) pairs."""
    rules = {rule for rule, _ in open_rules}
    if rules & {"no_readings", "needs_measurements"}:
        return "no-data"
    condition = [severity for rule, severity in open_rules if rule != "data_outdated"]
    if "danger" in condition:
        return "at-risk"
    if "warning" in condition:
        return "watch"
    if "data_outdated" in rules:
        return "needs-reading"
    return "healthy"


def latest_measured(readings: list[Reading]) -> Reading | None:
    return latest(measured_only(readings))
