"""The API answers when it should, declines when it should, and never hides what it is."""

from __future__ import annotations

from fastapi.testclient import TestClient

from jaldrishti_ml.api.main import create_app
from jaldrishti_ml.config import DEMONSTRATION_LABEL, INSUFFICIENT_MESSAGE

ENVELOPE_KEYS = {
    "status",
    "message",
    "summary",
    "demonstration_only",
    "label",
    "notice",
    "prediction",
    "confidence",
    "contributing_factors",
    "reasons",
    "what_would_help",
    "data_sources",
    "model",
    "data_freshness",
    "limitations",
}


def _post(client, path: str, bodies: list[dict]) -> list[dict]:
    results = []
    for body in bodies:
        response = client.post(path, json=body)
        assert response.status_code == 200, response.text
        results.append(response.json())
    return results


def _assert_envelope(result: dict) -> None:
    assert ENVELOPE_KEYS <= set(result)
    assert result["demonstration_only"] is True
    assert result["label"] == DEMONSTRATION_LABEL
    assert "DEMONSTRATION ONLY" in result["notice"]
    assert result["model"]["version"] and result["model"]["validated"] is False
    assert result["data_freshness"]["training_data_as_of"]
    assert any("synthetic" in text.lower() for text in result["limitations"])
    assert any("not a guarantee" in text.lower() for text in result["limitations"])
    assert {s["status"] for s in result["data_sources"]["external_sources"]} == {"in_use", "not_connected"}


# ---------------------------------------------------------------- status


def test_status_reports_models_metrics_and_sources(client):
    body = client.get("/api/model/status").json()
    assert body["ready"] is True
    assert body["demonstration_only"] is True
    assert set(body["models"]) == {"potential", "depth", "failure_risk"}
    for model in body["models"].values():
        assert model["loaded"] and model["validated"] is False
        assert model["training_data"]["kind"] == "synthetic"
        assert "test" in model["evaluation"] and "cross_validation" in model["evaluation"]
    connected = [s for s in body["data_sources"] if s["status"] == "in_use"]
    assert [s["id"] for s in connected] == ["synthetic"]
    assert body["decision_thresholds"]["min_class_probability"] == 0.5


def test_untrained_service_says_so(tmp_path):
    with TestClient(create_app(artifacts_dir=tmp_path)) as empty:
        assert empty.get("/api/model/status").json()["ready"] is False
        response = empty.post("/api/predict/groundwater", json={"latitude": 19.8, "longitude": 75.9})
        assert response.status_code == 503
        assert "not been trained" in response.json()["detail"]


# ----------------------------------------------------------- predictions


def test_groundwater_prediction(client, site_requests):
    results = _post(client, "/api/predict/groundwater", site_requests)
    answered = [r for r in results if r["status"] == "ok"]
    assert answered, "expected at least one confident prediction from complete records"

    for result in results:
        _assert_envelope(result)

    for result in answered:
        prediction = result["prediction"]
        assert prediction["class"] in {"low", "moderate", "high"}
        assert abs(sum(prediction["class_probabilities"].values()) - 1) < 0.01
        # The reported confidence is the calibrated probability, never above it.
        assert result["confidence"]["probability"] == prediction["class_probabilities"][prediction["class"]]
        assert result["confidence"]["probability"] >= 0.5
        assert result["confidence"]["level"] in {"low", "medium", "high"}
        assert result["summary"]
        for factor in result["contributing_factors"]:
            assert factor["effect"] in {"supports", "works_against"}
            assert factor["explanation"].endswith(".")

    # Uncertain cases are declined rather than given a weak label.
    for result in results:
        if result["status"] == "insufficient_data":
            assert result["message"] == INSUFFICIENT_MESSAGE
            assert result["prediction"] is None and result["reasons"]


def test_depth_prediction_has_an_ordered_range(client, site_requests):
    results = _post(client, "/api/predict/depth", site_requests)
    answered = [r for r in results if r["status"] == "ok"]
    assert answered

    for result in answered:
        _assert_envelope(result)
        prediction = result["prediction"]
        lower, upper = prediction["range_m"]["lower"], prediction["range_m"]["upper"]
        assert 0 <= lower <= prediction["estimated_depth_m"] <= upper
        assert result["confidence"]["interval_level"] == 0.8
        assert result["confidence"]["range_width_m"] == upper - lower or abs(result["confidence"]["range_width_m"] - (upper - lower)) <= 1
        for factor in result["contributing_factors"]:
            assert factor["effect"] in {"deeper", "shallower"}


def test_failure_risk_prediction(client, borewell_requests):
    results = _post(client, "/api/predict/failure-risk", borewell_requests)
    answered = [r for r in results if r["status"] == "ok"]
    assert answered

    for result in answered:
        _assert_envelope(result)
        assert result["prediction"]["class"] in {"low", "moderate", "high"}
        assert result["model"]["name"] == "failure_risk"
        groups = {item["group"] for item in result["data_sources"]["inputs"]}
        assert "borewell" in groups


# -------------------------------------------------------------- declining


def test_declines_outside_the_area_it_knows(client, site_requests):
    far_away = {**site_requests[0], "latitude": 18.5204, "longitude": 73.8567}  # Pune, well outside the box
    for path in ("/api/predict/groundwater", "/api/predict/depth"):
        result = client.post(path, json=far_away).json()
        assert result["status"] == "insufficient_data"
        assert result["message"] == INSUFFICIENT_MESSAGE
        assert result["prediction"] is None and result["confidence"] is None
        assert "km from the nearest place" in result["reasons"][0]
        assert result["what_would_help"]
        _assert_envelope(result)


def test_declines_with_coordinates_only(client, site_requests):
    only_location = {"latitude": site_requests[0]["latitude"], "longitude": site_requests[0]["longitude"]}
    result = client.post("/api/predict/groundwater", json=only_location).json()
    assert result["status"] == "insufficient_data"
    assert result["message"] == INSUFFICIENT_MESSAGE
    text = " ".join(result["reasons"])
    assert "geology" in text and "rainfall" in text
    assert "no local observations" in text


def test_declines_without_local_observations(client, site_requests):
    body = {
        k: v
        for k, v in site_requests[0].items()
        if k not in ("pre_monsoon_depth_m", "post_monsoon_depth_m", "water_level_trend_m_per_year", "nearby_success_rate", "nearby_median_depth_m")
    }
    body["nearby_borewell_count"] = 1
    result = client.post("/api/predict/depth", json=body).json()
    assert result["status"] == "insufficient_data"
    assert any("no local observations" in reason for reason in result["reasons"])


def test_failure_risk_declines_without_the_borewell(client, borewell_requests):
    body = {**borewell_requests[0], "borewell": {}}
    result = client.post("/api/predict/failure-risk", json=body).json()
    assert result["status"] == "insufficient_data"
    assert any("depth of the borewell" in reason for reason in result["reasons"])


def test_declines_when_inputs_are_unlike_training_data(client, site_requests):
    body = {**site_requests[0], "annual_rainfall_mm": 9000, "elevation_m": 4000, "slope_percent": 90}
    result = client.post("/api/predict/groundwater", json=body).json()
    assert result["status"] == "insufficient_data"
    assert any("far outside" in reason for reason in result["reasons"])


def test_stale_readings_are_flagged(client, site_requests):
    body = {**site_requests[0], "observations_as_of": "2015-06-01"}
    result = client.post("/api/predict/depth", json=body).json()
    assert result["data_freshness"]["observations_as_of"] == "2015-06-01"
    assert any("years old" in text for text in result["limitations"])


# ------------------------------------------------------------- validation


def test_rejects_invalid_requests(client):
    assert client.post("/api/predict/groundwater", json={"longitude": 75.9}).status_code == 422
    assert client.post("/api/predict/groundwater", json={"latitude": 123, "longitude": 75.9}).status_code == 422
    bad_category = {"latitude": 19.8, "longitude": 75.9, "lithology": "cheese"}
    assert client.post("/api/predict/groundwater", json=bad_category).status_code == 422
    unknown_field = {"latitude": 19.8, "longitude": 75.9, "magic": 1}
    assert client.post("/api/predict/groundwater", json=unknown_field).status_code == 422
