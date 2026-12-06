"""The warning rules on their own, without the database."""

from __future__ import annotations

import math
import re
from datetime import date, timedelta

from jaldrishti_api.monitoring.config import CONFIG
from jaldrishti_api.monitoring.recommendations import describe
from jaldrishti_api.monitoring.rules import Subject, evaluate, status_from_rules
from jaldrishti_api.monitoring.stats import Reading, change_over_year, level_at, measured_only, seasonal_by_year

TODAY = date(2026, 12, 6)
SUBJECT = Subject(key="b1", label="BW-T")


def series(months, base=30.0, amplitude=5.0, per_year=0.0, end=(2026, 11), kind="measured", shape=None) -> list[Reading]:
    """Monthly readings on the 15th, deepest in May, shallowest in November."""
    end_index = end[0] * 12 + end[1] - 1
    readings = []
    for back in range(months - 1, -1, -1):
        year, month = divmod(end_index - back, 12)
        depth = base + amplitude * math.cos(((month + 1 - 5) / 12) * math.pi * 2) + per_year * ((months - 1 - back) / 12)
        if shape:
            depth = shape(back, depth)
        readings.append(Reading(date(year, month + 1, 15), round(depth, 1), "manual", kind))
    return readings


def rules(readings, today=TODAY, subject=SUBJECT) -> list[str]:
    return [warning.rule for warning in evaluate(subject, readings, today)]


def test_statistics_use_measured_readings_only():
    assert abs(change_over_year(measured_only(series(36, per_year=3)), 62, 16).change - 3) < 0.3
    assert change_over_year(measured_only(series(36, per_year=3, kind="estimated")), 62, 16) is None
    season = next(s for s in seasonal_by_year(series(36)) if s.year == 2025)
    assert season.recovery is not None and 9 < season.recovery < 11


def test_the_level_a_year_ago_is_read_between_readings_not_taken_from_the_nearest_one():
    readings = series(13, end=(2026, 8))  # August 2025 to August 2026, no long-term change
    # A reading a month away is in a different part of the season: it must not be used on its own.
    assert level_at(readings[1:], date(2025, 8, 15), 62, 16) is None
    assert level_at(readings, date(2025, 8, 30), 62, 16) == round((readings[0].depth + readings[1].depth) / 2, 1)
    assert change_over_year(readings[1:], 62, 16) is None
    assert rules(readings[1:], today=date(2026, 8, 20)) == []  # no false "declining" warning from seasonal change
    assert abs(change_over_year(readings, 62, 16).change) < 0.2


def test_a_steady_recently_measured_borewell_raises_nothing():
    assert evaluate(Subject("b1", "BW-T", critical_depth=80), series(48), TODAY) == []
    assert status_from_rules([]) == "healthy"


def test_decline_and_rapid_decline():
    declining = evaluate(SUBJECT, series(48, per_year=2.5), TODAY)
    assert [(w.rule, w.severity) for w in declining] == [("rapid_decline", "warning")]

    rapid = next(w for w in evaluate(SUBJECT, series(48, per_year=5), TODAY) if w.rule == "rapid_decline")
    assert rapid.severity == "danger" and rapid.title == "Water level declining rapidly"
    assert status_from_rules([(rapid.rule, rapid.severity)]) == "at-risk"


def test_no_warning_names_a_failure_date():
    for warning in evaluate(Subject("b1", "BW-T", critical_depth=40), series(48, per_year=6), TODAY):
        assert not re.search(r"will fail (on|by|in) |\b20\d\d\b", warning.body)
    first = evaluate(Subject("b1", "BW-T", critical_depth=40), series(48, per_year=6), TODAY)[0]
    assert "not a prediction that the borewell will fail" in first.body


def test_critical_level_approaching_then_reached():
    readings = series(24)  # the latest reading, in November, is about 25 m
    assert "critical_threshold" not in rules(readings, subject=Subject("b1", "BW-T", critical_depth=60))
    assert "critical_threshold" not in rules(readings)
    approaching = evaluate(Subject("b1", "BW-T", critical_depth=27), readings, TODAY)
    assert [(w.rule, w.severity) for w in approaching] == [("critical_threshold", "warning")]
    reached = evaluate(Subject("b1", "BW-T", critical_depth=24), readings, TODAY)
    assert reached[0].severity == "danger"


def test_unusual_season_weak_recovery_and_steep_fall():
    weak = series(48, shape=lambda back, depth: 35 - (35 - depth) * 0.35 if back < 6 else depth)
    seasonal = next(w for w in evaluate(SUBJECT, weak, TODAY) if w.rule == "unusual_seasonal")
    assert "usually rose by about" in seasonal.body

    steep = series(48, end=(2026, 4), shape=lambda back, depth: depth + 5 if back < 4 else depth)
    assert "unusual_seasonal" in rules(steep, today=date(2026, 4, 20))
    assert "unusual_seasonal" not in rules(series(48, end=(2026, 4)), today=date(2026, 4, 20))

    too_short = series(10, shape=lambda back, depth: 35 - (35 - depth) * 0.3 if back < 6 else depth)
    assert "unusual_seasonal" not in rules(too_short)


def test_outdated_record_and_missing_measurements():
    readings = series(24)
    last = readings[-1].day
    assert "data_outdated" not in rules(readings, today=last + timedelta(days=CONFIG.outdated_after_days))
    stale = evaluate(SUBJECT, readings, last + timedelta(days=70))
    assert [(w.rule, w.severity) for w in stale] == [("data_outdated", "info")]
    assert status_from_rules([("data_outdated", "info")]) == "needs-reading"
    assert evaluate(SUBJECT, readings, last + timedelta(days=200))[0].severity == "warning"

    assert rules([]) == ["no_readings"]
    assert rules(series(48, per_year=6, kind="estimated")) == ["needs_measurements"]
    assert status_from_rules([("needs_measurements", "info")]) == "no-data"


def test_recommendations_are_unique_and_mention_heavy_pumping():
    advice = describe(["reduce_pumping", "monitor_more_often", "reduce_pumping", "unknown"], pump_hours_per_day=10)
    assert [item["id"] for item in advice] == ["reduce_pumping", "monitor_more_often"]
    assert "10 hours a day" in advice[0]["detail"]
    assert "hours a day" not in describe(["reduce_pumping"], pump_hours_per_day=3)[0]["detail"]
