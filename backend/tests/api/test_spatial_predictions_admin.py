"""Farms and PostGIS lookups, geological data, stored predictions, model registry and regional analytics."""

from __future__ import annotations

from tests.api.conftest import BOREWELL, monthly_history

# A square around the sample point (19.80, 75.86) and one well away from it.
NEAR = {"type": "Polygon", "coordinates": [[[75.80, 19.75], [75.92, 19.75], [75.92, 19.85], [75.80, 19.85], [75.80, 19.75]]]}
FAR = {"type": "Polygon", "coordinates": [[[73.0, 18.0], [73.1, 18.0], [73.1, 18.1], [73.0, 18.1], [73.0, 18.0]]]}


def _collection(*features) -> dict:
    return {"type": "FeatureCollection", "features": list(features)}


def _feature(geometry: dict, **properties) -> dict:
    return {"type": "Feature", "geometry": geometry, "properties": properties}


def test_farm_locations_and_the_primary_farm(farmer):
    first = farmer.post(
        "/api/farms", json={"name": "Home farm", "village": "Indewadi", "district": "Jalna", "state": "Maharashtra", "latitude": 19.799, "longitude": 75.865}
    )
    assert first.status_code == 201
    home = first.json()
    assert home["is_primary"] is True  # the first farm becomes the primary one
    assert abs(home["latitude"] - 19.799) < 1e-6 and abs(home["longitude"] - 75.865) < 1e-6

    second = farmer.post("/api/farms", json={"name": "River plot", "latitude": 19.9, "longitude": 75.9}).json()
    assert second["is_primary"] is False
    assert farmer.get("/api/me").json()["farm"]["name"] == "Home farm"

    assert farmer.post(f"/api/farms/{second['id']}/primary").json()["is_primary"] is True
    farms = farmer.get("/api/farms").json()["items"]
    assert [(f["name"], f["is_primary"]) for f in farms] == [("River plot", True), ("Home farm", False)]

    moved = farmer.patch(f"/api/farms/{home['id']}", json={"latitude": 20.1, "longitude": 76.2, "district": "Aurangabad"}).json()
    assert abs(moved["latitude"] - 20.1) < 1e-6 and moved["district"] == "Aurangabad"
    assert farmer.patch(f"/api/farms/{home['id']}", json={"latitude": 20.1}).status_code == 422
    assert farmer.post("/api/farms", json={"name": "Nowhere", "latitude": 123, "longitude": 75}).status_code == 422
    assert farmer.delete(f"/api/farms/{home['id']}").status_code == 204


def test_geological_records_are_imported_queried_by_location_and_removed(farmer, admin):
    imported = admin.post(
        "/api/admin/geological-records/import",
        json={
            "source": "Test survey",
            "source_kind": "demo",
            "feature_collection": _collection(
                _feature(NEAR, name="Weathered basalt", description="Hard rock broken down near the surface.", lithology="weathered_basalt"),
                _feature(FAR, name="Granite"),
            ),
        },
    )
    assert imported.status_code == 201 and imported.json()["records"] == 2

    inside = farmer.get("/api/geo/point?lat=19.80&lng=75.86").json()
    assert [g["name"] for g in inside["geology"]] == ["Weathered basalt"]
    assert inside["geology"][0]["source"] == "Test survey" and inside["geology"][0]["source_kind"] == "demo"
    availability = {item["key"]: item for item in inside["availability"]}
    assert availability["geology"]["status"] == "demo" and availability["rainfall"]["status"] == "none"

    outside = farmer.get("/api/geo/point?lat=21.5&lng=78.0").json()
    assert outside["geology"] == [] and {i["status"] for i in outside["availability"]} == {"none"}

    layer = farmer.get("/api/geo/geology?bbox=75.5,19.5,76.2,20.2").json()
    assert layer["type"] == "FeatureCollection" and len(layer["features"]) == 1
    assert layer["features"][0]["geometry"]["type"] == "Polygon"
    assert layer["features"][0]["properties"]["name"] == "Weathered basalt"
    assert farmer.get("/api/geo/geology?bbox=1,2,3").status_code == 422
    assert farmer.get("/api/geo/point?lat=200&lng=75").status_code == 422

    datasets = admin.get("/api/admin/data-sources").json()
    assert datasets["geological_datasets"][0] == {**datasets["geological_datasets"][0], "source": "Test survey", "source_kind": "demo", "records": 2}
    connected = [s["id"] for s in datasets["external_sources"] if s["status"] == "in_use"]
    assert connected == ["synthetic"]

    assert admin.delete("/api/admin/geological-records?source=Test survey").json()["records"] == 2
    assert admin.delete("/api/admin/geological-records?source=Test survey").status_code == 404
    assert farmer.get("/api/geo/point?lat=19.80&lng=75.86").json()["geology"] == []


def test_bad_geometry_is_rejected_and_nothing_is_stored(admin):
    def rejected(collection) -> None:
        response = admin.post(
            "/api/admin/geological-records/import",
            json={"source": "Bad", "source_kind": "demo", "feature_collection": collection},
        )
        assert response.status_code == 422, response.text

    rejected({"type": "FeatureCollection", "features": []})
    rejected({"type": "Feature"})
    rejected(_collection({"type": "Feature", "properties": {}}))
    rejected(_collection(_feature({"type": "Polygon", "coordinates": "nonsense"})))
    # A bow-tie polygon crosses itself, and one feature is far outside the valid range.
    rejected(_collection(_feature({"type": "Polygon", "coordinates": [[[0, 0], [1, 1], [1, 0], [0, 1], [0, 0]]]})))
    rejected(_collection(_feature(NEAR), _feature({"type": "Point", "coordinates": [500, 500]})))
    assert admin.get("/api/admin/data-sources").json()["geological_datasets"] == []


def test_predictions_are_stored_per_user_and_visible_to_admin(register, admin, site_requests, borewell_requests):
    asha = register("asha@example.org", "Asha")
    ravi = register("ravi@example.org", "Ravi")

    results = [asha.post("/api/predict/groundwater", json=body).json() for body in site_requests[:8]]
    answered = [r for r in results if r["status"] == "ok"]
    assert answered and all(r["demonstration_only"] and r["label"] == "DEMONSTRATION ONLY" for r in results)
    assert all(r["prediction_id"] for r in results)

    declined = asha.post("/api/predict/depth", json={"latitude": site_requests[0]["latitude"], "longitude": site_requests[0]["longitude"]}).json()
    assert declined["status"] == "insufficient_data" and declined["message"] == "Insufficient data for a reliable prediction."
    risk = asha.post("/api/predict/failure-risk", json=borewell_requests[0]).json()
    assert risk["model"]["name"] == "failure_risk"

    history = asha.get("/api/predictions?page_size=5").json()
    assert history["page"]["total"] == 10 and len(history["items"]) == 5
    assert history["items"][0]["kind"] == "failure_risk"  # newest first
    assert {item["kind"] for item in asha.get("/api/predictions?page_size=100").json()["items"]} == {"potential", "depth", "failure_risk"}

    detail = asha.get(f"/api/predictions/{declined['prediction_id']}").json()
    assert detail["status"] == "insufficient_data" and detail["result"]["reasons"]
    assert ravi.get(f"/api/predictions/{declined['prediction_id']}").status_code == 404
    assert ravi.get("/api/predictions").json()["items"] == []

    everything = admin.get("/api/admin/predictions?page_size=100").json()
    assert everything["page"]["total"] == 10 and {i["user_email"] for i in everything["items"]} == {"asha@example.org"}
    assert admin.get("/api/admin/predictions?status=insufficient_data&kind=depth").json()["page"]["total"] == 1
    assert admin.get("/api/admin/predictions?kind=nonsense").status_code == 422

    assert asha.post("/api/predict/groundwater", json={"latitude": 19.8, "longitude": 75.9, "lithology": "cheese"}).status_code == 422
    assert asha.get("/api/model/status").json()["demonstration_only"] is True


def test_only_verified_geology_is_used_to_fill_in_a_prediction(farmer, admin, site_requests):
    body = {k: v for k, v in site_requests[0].items() if k not in ("lithology", "geological_formation")}
    whole_region = {"type": "Polygon", "coordinates": [[[75.0, 19.0], [77.0, 19.0], [77.0, 21.0], [75.0, 21.0], [75.0, 19.0]]]}

    def load(kind: str, source: str) -> None:
        response = admin.post(
            "/api/admin/geological-records/import",
            json={
                "source": source,
                "source_kind": kind,
                "feature_collection": _collection(
                    _feature(whole_region, name="Basalt", lithology="weathered_basalt", geological_formation="deccan_trap")
                ),
            },
        )
        assert response.status_code == 201

    load("demo", "Demo geology")
    demo_only = farmer.post("/api/predict/groundwater", json=body).json()
    assert "geology_filled_from" not in demo_only["data_sources"]
    stored = farmer.get(f"/api/predictions/{demo_only['prediction_id']}").json()
    assert demo_only["status"] == "insufficient_data" and "geology" in " ".join(stored["result"]["reasons"])

    load("verified", "Verified geology")
    filled = farmer.post("/api/predict/groundwater", json=body).json()
    assert filled["data_sources"]["geology_filled_from"] == ["Verified geology"]
    geology = next(group for group in filled["data_sources"]["inputs"] if group["group"] == "geology")
    assert geology["provided"] is True and set(geology["fields_given"]) == {"geological_formation", "lithology"}


def test_model_registry_and_usage(farmer, admin, site_requests):
    farmer.post("/api/predict/groundwater", json=site_requests[0])
    farmer.post("/api/predict/groundwater", json={"latitude": 19.8, "longitude": 75.9})

    models = admin.get("/api/admin/models").json()
    by_name = {m["name"]: m for m in models["items"] if m["is_active"]}
    assert set(by_name) == {"potential", "depth", "failure_risk"}
    potential = by_name["potential"]
    assert potential["demonstration_only"] is True and potential["validated"] is False
    assert potential["training_data_kind"] == "synthetic" and "-demo." in potential["version"]
    assert potential["evaluation"]["test"]["accuracy"] > 0.4 and potential["evaluation"]["cross_validation"]["folds"] == 5
    assert potential["usage"]["requests"] == 2 and potential["usage"]["answered"] <= 1
    assert by_name["depth"]["evaluation"]["test"]["mae_m"] > 0
    assert "synthetic data" in models["note"]


def test_regional_analytics_hide_small_groups(register, admin):
    for index, name in enumerate(["asha", "ravi", "meena"]):
        farmer = register(f"{name}@example.org", name.title())
        farmer.post("/api/farms", json={"name": "Farm", "district": "Jalna", "state": "Maharashtra", "latitude": 19.8, "longitude": 75.86})
        farmer.post(
            "/api/borewells",
            json={**BOREWELL, "latitude": 19.80 + index * 0.01, "history": monthly_history(48, base=30 + index, per_year=5 if index == 0 else 0)},
        )
    loner = register("solo@example.org", "Solo")
    loner.post("/api/farms", json={"name": "Farm", "district": "Beed", "latitude": 18.99, "longitude": 75.76})
    loner.post("/api/borewells", json=BOREWELL)

    analytics = admin.get("/api/admin/analytics/regions").json()
    assert [region["district"] for region in analytics["regions"]] == ["Jalna"]  # Beed has one farmer, so it is not listed
    jalna = analytics["regions"][0]
    assert jalna["farmers"] == 3 and jalna["borewells"] == 3 and jalna["borewells_measured"] == 3
    assert jalna["serious_alerts"] == 1 and 25 < jalna["avg_latest_depth_m"] < 60
    assert abs(jalna["centre"]["latitude"] - 19.81) < 0.01 and abs(jalna["centre"]["longitude"] - 75.8636) < 0.01  # PostGIS centroid
    assert analytics["other"] == {"farmers": 1, "borewells": 1, "borewells_measured": 0, "serious_alerts": 0, "warning_alerts": 0}

    totals = admin.get("/api/admin/summary").json()
    assert totals["users"] == {"total": 5, "active": 5, "admins": 1} and totals["borewells"] == 4
    assert totals["alerts"]["serious"] == 1
