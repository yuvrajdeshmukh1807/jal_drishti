"""The prediction service: decides whether to answer, answers, and explains.

Every request goes through the same gates before any model is asked:

1. Is the location near places the model has training data for?
2. Did the request supply enough evidence, including something local?
3. Are the inputs like anything the model has seen?

and one gate afterwards:

4. Is the model's own answer clear enough to be worth giving?

Failing any gate returns "Insufficient data for a reliable prediction." with
plain reasons and what would help. The engine would rather decline than guess.
"""

from __future__ import annotations

from datetime import date
from pathlib import Path
from typing import Any

import numpy as np
from sklearn.neighbors import BallTree

from jaldrishti_ml import config, explain, registry
from jaldrishti_ml.data.sources import sources_for_status
from jaldrishti_ml.features.schema import FEATURE_LABELS, GROUPS_BY_KEY, MODEL_NAMES, FeatureSpec
from jaldrishti_ml.models.preprocess import prepare_frame

EARTH_RADIUS_KM = 6371.0

POTENTIAL_SUMMARY = {
    "high": "The ground here looks favourable for a borewell.",
    "moderate": "A borewell here may find water, but the yield could be limited or seasonal.",
    "low": "The ground here looks unfavourable. A borewell here has a higher chance of a poor yield.",
}
FAILURE_SUMMARY = {
    "low": "This borewell shows few warning signs at the moment. Keep recording its water level.",
    "moderate": "This borewell shows some warning signs. Measure its water level regularly and avoid long pumping hours.",
    "high": "This borewell shows strong warning signs of failing. Reduce pumping where you can and plan for another water source.",
}
CONFIDENCE_WORDS = {
    "high": "The model is fairly sure of this.",
    "medium": "The model is moderately sure of this.",
    "low": "The model is not very sure of this.",
}


class ModelNotAvailable(RuntimeError):
    """Raised when a model has not been trained yet."""


class PredictionService:
    def __init__(self, artifacts_dir: Path | None = None, thresholds: config.Thresholds = config.THRESHOLDS):
        self.artifacts_dir = artifacts_dir
        self.thresholds = thresholds
        self.bundles: dict[str, registry.ModelBundle] = {}
        self._trees: dict[str, BallTree] = {}
        self.reload()

    # ------------------------------------------------------------------
    # Loading and status
    # ------------------------------------------------------------------

    def reload(self) -> None:
        self.bundles.clear()
        self._trees.clear()
        for name in MODEL_NAMES:
            bundle = registry.load(name, artifacts_dir=self.artifacts_dir)
            if bundle:
                self.bundles[name] = bundle
                self._trees[name] = BallTree(bundle.payload["train_coords_rad"], metric="haversine")

    def _bundle(self, name: str) -> registry.ModelBundle:
        if name not in self.bundles:
            raise ModelNotAvailable(
                f"The {name.replace('_', ' ')} model has not been trained yet. "
                "Run: python -m jaldrishti_ml.training.train"
            )
        return self.bundles[name]

    def status(self) -> dict:
        models = {}
        for name in MODEL_NAMES:
            bundle = self.bundles.get(name)
            if not bundle:
                models[name] = {"loaded": False, "message": "Not trained yet."}
                continue
            manifest = bundle.manifest
            models[name] = {
                "loaded": True,
                "version": bundle.version,
                "task": manifest["task"],
                "algorithm": manifest["algorithm"],
                "trained_at": manifest["created_at"],
                "demonstration_only": manifest["demonstration_only"],
                "validated": manifest["validated"],
                "validation_note": manifest["validation_note"],
                "training_data": {
                    "kind": manifest["training_data"]["kind"],
                    "rows": manifest["training_data"]["rows"],
                    "data_as_of": manifest["training_data"]["provenance"].get("data_as_of"),
                },
                "coverage": manifest["coverage"],
                "evaluation": manifest["evaluation"],
                "global_importance": manifest.get("global_importance", []),
            }

        demonstration = any(m.get("demonstration_only") for m in models.values())
        return {
            "service": "JalDrishti prediction engine",
            "ready": len(self.bundles) == len(MODEL_NAMES),
            "demonstration_only": demonstration,
            "notice": config.DEMONSTRATION_NOTICE if demonstration else None,
            "models": models,
            "decision_thresholds": self.thresholds.as_dict(),
            "data_sources": sources_for_status(),
            "limitations": list(config.STANDING_LIMITATIONS),
        }

    # ------------------------------------------------------------------
    # Gates
    # ------------------------------------------------------------------

    def _coverage_reasons(self, name: str, latitude: float, longitude: float) -> tuple[list[str], list[str]]:
        tree = self._trees[name]
        point = np.radians([[latitude, longitude]])
        nearest_km = float(tree.query(point, k=1)[0][0][0] * EARTH_RADIUS_KM)
        neighbours = int(tree.query_radius(point, r=self.thresholds.neighbourhood_km / EARTH_RADIUS_KM, count_only=True)[0])

        reasons, helps = [], []
        if nearest_km > self.thresholds.max_nearest_km:
            reasons.append(
                f"This location is about {nearest_km:.0f} km from the nearest place the model has data for. "
                "It can only speak for the area it was trained on."
            )
            helps.append("Groundwater and borewell records from this area need to be added before it can be assessed.")
        elif neighbours < self.thresholds.min_neighbours:
            reasons.append(
                f"Only {neighbours} records exist within {self.thresholds.neighbourhood_km:.0f} km of this location, "
                "which is too few to rely on."
            )
            helps.append("More local records are needed around this location.")
        return reasons, helps

    def _evidence(self, values: dict, spec: FeatureSpec) -> dict:
        """Which evidence groups the request filled in."""
        provided = {feature for feature in spec.columns if values.get(feature) is not None}
        if values.get("latitude") is not None and values.get("longitude") is not None:
            provided |= {"latitude", "longitude"}
        groups = {}
        for key in spec.groups:
            group = GROUPS_BY_KEY[key]
            relevant = [f for f in group.features if f in spec.columns or key == "location"]
            given = [f for f in relevant if f in provided]
            groups[key] = {"label": group.label, "provided": bool(given), "fields_given": given, "typical_source": group.typical_source}
        coverage = len([f for f in spec.columns if f in provided]) / len(spec.columns)
        return {"groups": groups, "feature_coverage": coverage}

    def _range_problems(self, values: dict, ranges: dict) -> list[str]:
        """Numeric inputs far outside anything in the training data."""
        problems = []
        for feature, (low, high) in ranges.items():
            value = values.get(feature)
            if value is None or feature in ("latitude", "longitude"):
                continue
            slack = 0.25 * (high - low)
            if value < low - slack or value > high + slack:
                problems.append(feature)
        return problems

    def _site_evidence_reasons(self, values: dict, evidence: dict) -> tuple[list[str], list[str]]:
        groups = evidence["groups"]
        reasons, helps = [], []

        missing = [groups[key]["label"].lower() for key in ("geology", "rainfall") if not groups[key]["provided"]]
        if missing:
            reasons.append(f"No information was given about: {' and '.join(missing)}.")
            helps.append("Geology and rainfall information for this location.")

        nearby = values.get("nearby_borewell_count") or 0
        has_levels = groups["groundwater_levels"]["provided"]
        if not has_levels and nearby < self.thresholds.min_nearby_borewells:
            reasons.append(
                "There are no local observations for this spot: no groundwater level readings and fewer than "
                f"{self.thresholds.min_nearby_borewells} nearby borewell records."
            )
            helps.append("Water level readings from a nearby well, or records of nearby borewells.")

        if evidence["feature_coverage"] < self.thresholds.min_feature_coverage:
            reasons.append(
                f"Only {evidence['feature_coverage']:.0%} of the information the model uses was provided, "
                f"below the {self.thresholds.min_feature_coverage:.0%} it needs."
            )
        return reasons, helps

    def _borewell_evidence_reasons(self, values: dict, evidence: dict) -> tuple[list[str], list[str]]:
        groups = evidence["groups"]
        reasons, helps = [], []

        if values.get("borewell_depth_m") is None:
            reasons.append("The depth of the borewell was not given.")
            helps.append("The drilled depth of this borewell.")
        if not groups["groundwater_levels"]["provided"]:
            reasons.append("There are no water level readings for this borewell or its area.")
            helps.append("At least one water level reading, and ideally readings over several seasons.")
        usage = [values.get(f) for f in ("borewell_age_years", "pump_hours_per_day", "recent_yield_change_percent")]
        if all(value is None for value in usage):
            reasons.append("Nothing was given about how the borewell is used or how its yield has changed.")
            helps.append("The borewell's age, daily pumping hours, or how its yield has changed.")
        if evidence["feature_coverage"] < self.thresholds.min_feature_coverage:
            reasons.append(
                f"Only {evidence['feature_coverage']:.0%} of the information the model uses was provided, "
                f"below the {self.thresholds.min_feature_coverage:.0%} it needs."
            )
        return reasons, helps

    # ------------------------------------------------------------------
    # Response assembly
    # ------------------------------------------------------------------

    def _envelope(
        self, bundle: registry.ModelBundle, evidence: dict, observations_as_of: date | None, site: bool
    ) -> dict[str, Any]:
        manifest = bundle.manifest
        demonstration = bundle.is_demonstration
        training = manifest["training_data"]

        freshness_note = None
        limitations = []
        if demonstration:
            limitations.append("Trained on synthetic data for software testing. Not scientifically validated.")
            freshness_note = "The training data is synthetic, so its date is when it was generated, not when anything was measured."
        elif not manifest["validated"]:
            limitations.append("This model has not yet been independently validated against field outcomes.")
        if observations_as_of:
            age_days = (date.today() - observations_as_of).days
            if age_days > self.thresholds.stale_observation_days:
                limitations.append(
                    f"The water level readings supplied are about {age_days // 365} years old. Conditions may have changed."
                )
        limitations.extend(config.STANDING_LIMITATIONS if site else config.FAILURE_RISK_LIMITATIONS)

        return {
            "demonstration_only": demonstration,
            "label": config.DEMONSTRATION_LABEL if demonstration else None,
            "notice": config.DEMONSTRATION_NOTICE if demonstration else None,
            "data_sources": {
                "inputs": [{"group": key, **details} for key, details in evidence["groups"].items()],
                "share_of_inputs_provided": round(evidence["feature_coverage"], 2),
                "training_data": {"kind": training["kind"], "sources": training["provenance"].get("sources", [])},
                "external_sources": [
                    {"id": s["id"], "name": s["name"], "provider": s["provider"], "status": s["status"]}
                    for s in sources_for_status()
                ],
            },
            "model": {
                "name": bundle.name,
                "version": bundle.version,
                "trained_at": manifest["created_at"],
                "validated": manifest["validated"],
            },
            "data_freshness": {
                "training_data_as_of": training["provenance"].get("data_as_of"),
                "observations_as_of": observations_as_of.isoformat() if observations_as_of else None,
                "note": freshness_note,
            },
            "limitations": limitations,
        }

    @staticmethod
    def _insufficient(envelope: dict, reasons: list[str], helps: list[str]) -> dict:
        return {
            "status": "insufficient_data",
            "message": config.INSUFFICIENT_MESSAGE,
            "summary": config.INSUFFICIENT_MESSAGE + " " + reasons[0],
            "prediction": None,
            "confidence": None,
            "contributing_factors": [],
            "reasons": reasons,
            "what_would_help": list(dict.fromkeys(helps)),
            **envelope,
        }

    def _confidence_level(self, probability: float, feature_coverage: float) -> str:
        if probability >= self.thresholds.high_probability:
            level = "high"
        elif probability >= self.thresholds.medium_probability:
            level = "medium"
        else:
            level = "low"
        # Thin inputs cap the wording, whatever the probability says.
        if level == "high" and feature_coverage < 0.75:
            level = "medium"
        return level

    def _pre_checks(self, name: str, values: dict, site: bool) -> tuple[registry.ModelBundle, dict, dict, list[str], list[str]]:
        bundle = self._bundle(name)
        spec: FeatureSpec = bundle.payload["spec"]
        evidence = self._evidence(values, spec)
        envelope = self._envelope(bundle, evidence, values.get("observations_as_of"), site)

        reasons, helps = self._coverage_reasons(name, values["latitude"], values["longitude"])
        more_reasons, more_helps = (
            self._site_evidence_reasons(values, evidence) if site else self._borewell_evidence_reasons(values, evidence)
        )
        reasons += more_reasons
        helps += more_helps

        odd = self._range_problems(values, bundle.payload["ranges"])
        if len(odd) >= 2:
            names = ", ".join(FEATURE_LABELS[f][0].lower() for f in odd[:3])
            reasons.append(f"Several values are far outside anything the model was trained on ({names}).")
            helps.append("Check these values. If they are right, this site is unlike the ones the model knows.")
        elif odd:
            envelope["limitations"].insert(
                0,
                f"{FEATURE_LABELS[odd[0]][0]} is outside the range the model was trained on, so this result is less reliable.",
            )
        return bundle, evidence, envelope, reasons, helps

    # ------------------------------------------------------------------
    # Predictions
    # ------------------------------------------------------------------

    def _classify(self, name: str, values: dict, site: bool, summaries: dict, outcome_text: str, noun: str) -> dict:
        bundle, evidence, envelope, reasons, helps = self._pre_checks(name, values, site)
        if reasons:
            return self._insufficient(envelope, reasons, helps)

        payload = bundle.payload
        estimator, spec = payload["estimator"], payload["spec"]
        row = prepare_frame(values, spec)
        probabilities = estimator.predict_proba(row)[0]
        best = int(probabilities.argmax())
        label, probability = str(estimator.classes_[best]), float(probabilities[best])

        if probability < self.thresholds.min_class_probability:
            return self._insufficient(
                envelope,
                [
                    f"The evidence does not point clearly to one answer: the most likely {noun} "
                    f"has only a {probability:.0%} chance of being right."
                ],
                ["More local observations, such as water level readings over several seasons."],
            )

        level = self._confidence_level(probability, evidence["feature_coverage"])
        factors = explain.classifier_factors(
            estimator, row, spec, payload["baseline"], payload["quartiles"], best, outcome_text.format(label=label)
        )
        return {
            "status": "ok",
            "message": "Prediction available.",
            "summary": f"{summaries[label]} {CONFIDENCE_WORDS[level]}",
            "prediction": {
                "class": label,
                "class_probabilities": {
                    str(c): round(float(p), 3) for c, p in zip(estimator.classes_, probabilities, strict=True)
                },
            },
            "confidence": {
                "level": level,
                "probability": round(probability, 3),
                "explanation": (
                    f"Out of 100 {'sites' if site else 'borewells'} that look like this one to the model, about {probability * 100:.0f} would "
                    f"be expected to have this {noun}. The probability is calibrated on held-out data."
                ),
            },
            "contributing_factors": explain.clean_values(factors),
            "reasons": [],
            "what_would_help": [],
            **envelope,
        }

    def predict_potential(self, values: dict) -> dict:
        return self._classify(
            "potential", values, True, POTENTIAL_SUMMARY, "a {label} groundwater potential rating", "rating"
        )

    def predict_failure_risk(self, values: dict) -> dict:
        return self._classify(
            "failure_risk", values, False, FAILURE_SUMMARY, "a {label} risk of failure", "risk level"
        )

    def predict_depth(self, values: dict) -> dict:
        bundle, evidence, envelope, reasons, helps = self._pre_checks("depth", values, True)
        if reasons:
            return self._insufficient(envelope, reasons, helps)

        payload = bundle.payload
        estimator, spec = payload["estimator"], payload["spec"]
        row = prepare_frame(values, spec)
        lower, median, upper = (float(part[0]) for part in estimator.predict_interval(row))
        width = upper - lower
        level_share = self.thresholds.interval_level

        too_wide = width > self.thresholds.max_interval_width_m or width > self.thresholds.max_relative_interval_width * median
        if too_wide:
            return self._insufficient(
                envelope,
                [f"The possible depth range is too wide to be useful ({lower:.0f} to {upper:.0f} m)."],
                ["Depths of nearby borewells and local water level readings would narrow the range."],
            )

        relative = width / median
        level = "high" if relative < 0.35 else "medium" if relative < 0.7 else "low"
        if level == "high" and evidence["feature_coverage"] < 0.75:
            level = "medium"

        factors = explain.depth_factors(estimator, row, spec, payload["baseline"], payload["quartiles"])
        return {
            "status": "ok",
            "message": "Prediction available.",
            "summary": (
                f"The water-bearing zone is most likely around {median:.0f} m deep. "
                f"It could reasonably be anywhere from {lower:.0f} to {upper:.0f} m."
            ),
            "prediction": {
                "estimated_depth_m": round(median),
                "range_m": {"lower": round(lower), "upper": round(upper)},
                "unit": "metres below ground level",
            },
            "confidence": {
                "level": level,
                "interval_level": level_share,
                "range_width_m": round(width),
                "method": "Quantile regression with a conformal range",
                "explanation": (
                    f"For about {level_share * 10:.0f} in 10 sites like the ones the model was tested on, the true "
                    "depth fell inside a range like this one. A narrower range means more confidence."
                ),
            },
            "contributing_factors": explain.clean_values(factors),
            "reasons": [],
            "what_would_help": [],
            **envelope,
        }
