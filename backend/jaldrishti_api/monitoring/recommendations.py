"""Practical next steps attached to warnings. Advice a farmer can act on, in plain words."""

from __future__ import annotations

HEAVY_PUMPING_HOURS = 8

CATALOGUE: dict[str, tuple[str, str]] = {
    "record_reading": (
        "Record a water level reading",
        "Measure the depth to water and add it. One reading a month is enough to keep the record useful.",
    ),
    "measure_not_estimate": (
        "Take a measured reading",
        "Estimates help fill in the past, but warnings need a real measurement. Measure from the ground down to "
        "the water surface.",
    ),
    "monitor_more_often": (
        "Monitor the water level more often",
        "Measure every two weeks until the level steadies, so a further fall is noticed early.",
    ),
    "reduce_pumping": (
        "Reduce excessive pumping",
        "Pump for fewer hours and give the borewell time to recover between runs. Water at night or early "
        "morning to lose less to evaporation.",
    ),
    "recharge_practices": (
        "Consider seasonal recharge practices",
        "Before the next monsoon, think about a farm pond, a recharge pit near the borewell, or bunds that hold "
        "rainwater on the field so more of it soaks in.",
    ),
    "plan_irrigation": (
        "Plan irrigation for a dry season",
        "Prioritise the crops that need water most, and consider drip or mulching to make each litre go further.",
    ),
    "consult_expert": (
        "Consult local groundwater experts",
        "Speak to your district groundwater office or a hydrogeologist before spending on deepening or a new borewell.",
    ),
}


def describe(ids: list[str], pump_hours_per_day: float | None = None) -> list[dict]:
    """Full recommendations for a list of ids, in order and without repeats."""
    seen: list[str] = []
    for item in ids:
        if item in CATALOGUE and item not in seen:
            seen.append(item)

    result = []
    for item in seen:
        title, detail = CATALOGUE[item]
        if item == "reduce_pumping" and pump_hours_per_day is not None and pump_hours_per_day >= HEAVY_PUMPING_HOURS:
            detail = f"This borewell is pumped for about {pump_hours_per_day:g} hours a day, which is heavy use. {detail}"
        result.append({"id": item, "title": title, "detail": detail})
    return result
