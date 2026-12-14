"""
Heat Shield India — Phase 5 Safe Local Model Inference & Uncertainty Service.

Loads ONLY trusted locally generated joblib artifacts from `pipeline/models/`,
performs strict input validation (missing values, out-of-distribution checks,
unseen location checks, unsupported horizon checks), and attaches empirical
validation prediction intervals and explicit EXPERIMENTAL_SYNTHETIC provenance.
"""
from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = PROJECT_ROOT / "pipeline" / "models"

TRUSTED_ARTIFACTS = {
    "lst_day": MODELS_DIR / "lst_day_experimental.joblib",
    "lst_night": MODELS_DIR / "lst_night_experimental.joblib",
    "temp_forecast_1d": MODELS_DIR / "temp_forecast_1d_experimental.joblib",
    "temp_forecast_3d": MODELS_DIR / "temp_forecast_3d_experimental.joblib",
    "temp_forecast_7d": MODELS_DIR / "temp_forecast_7d_experimental.joblib",
}


def load_trusted_model_bundle(model_key: str) -> dict[str, Any]:
    if model_key not in TRUSTED_ARTIFACTS:
        raise ValueError(f"Unsupported model key: {model_key}")
    path = TRUSTED_ARTIFACTS[model_key]
    if not path.exists():
        raise FileNotFoundError(f"Model artifact not found: {path}")
    return joblib.load(path)


def predict_from_bundle(
    model_key: str,
    features: dict[str, Any],
    city_id: str | None = None,
    input_timestamp: str | None = None,
) -> dict[str, Any]:
    """Run validated inference with OOD detection and empirical 90% prediction interval."""
    if model_key not in TRUSTED_ARTIFACTS:
        return {
            "status": "UNSUPPORTED",
            "model_key": model_key,
            "reason": f"Requested model '{model_key}' is not supported.",
            "supported_models": sorted(TRUSTED_ARTIFACTS.keys()),
        }

    bundle = load_trusted_model_bundle(model_key)
    required_features: list[str] = bundle["feature_columns"]
    feature_bounds: dict[str, dict[str, float]] = bundle.get("training_feature_bounds", {})
    supported_cities: list[str] = bundle.get("supported_cities", [])

    # Missing or non-finite feature check
    missing = []
    non_finite = []
    for col in required_features:
        val = features.get(col)
        if val is None:
            missing.append(col)
        else:
            try:
                fval = float(val)
                if not np.isfinite(fval):
                    non_finite.append(col)
            except (TypeError, ValueError):
                non_finite.append(col)

    if missing or non_finite:
        return {
            "status": "UNAVAILABLE",
            "model_id": bundle["model_id"],
            "model_version": bundle["model_version"],
            "data_classification": "EXPERIMENTAL_SYNTHETIC",
            "validation_status": "EXPERIMENTAL_SYNTHETIC",
            "reason": "Missing or invalid required input features.",
            "missing_features": missing,
            "invalid_features": non_finite,
        }

    # Out-of-distribution & unseen location checks
    ood_flags: list[dict[str, Any]] = []
    for col in required_features:
        fval = float(features[col])
        bounds = feature_bounds.get(col)
        if bounds:
            if fval < bounds["min"] or fval > bounds["max"]:
                ood_flags.append(
                    {
                        "feature": col,
                        "value": fval,
                        "training_min": bounds["min"],
                        "training_max": bounds["max"],
                    }
                )

    unseen_location = bool(city_id and supported_cities and city_id.lower() not in supported_cities)

    X = pd.DataFrame([{col: float(features[col]) for col in required_features}])
    pred = float(bundle["model"].predict(X)[0])
    halfwidth = float(bundle.get("empirical_interval_90_halfwidth", 0.0))

    warnings: list[str] = [
        "Trained on SYNTHETIC development data (2021-2023); NOT validated on real-world observations.",
    ]
    if unseen_location:
        warnings.append(
            f"Location '{city_id}' was not in the 20-city synthetic training registry; extrapolation uncertainty is elevated."
        )
    if ood_flags:
        warnings.append(
            f"{len(ood_flags)} input feature(s) fall outside the synthetic training distribution."
        )

    return {
        "status": "EXPERIMENTAL_PREDICTION",
        "prediction_timestamp": datetime.now(timezone.utc).isoformat(),
        "input_timestamp": input_timestamp,
        "location": city_id or "custom",
        "model_id": bundle["model_id"],
        "model_name": bundle["model_name"],
        "model_version": bundle["model_version"],
        "target_variable": bundle["target_variable"],
        "data_classification": "EXPERIMENTAL_SYNTHETIC",
        "validation_status": "EXPERIMENTAL_SYNTHETIC",
        "prediction": round(pred, 3),
        "units": bundle.get("units", "°C"),
        "uncertainty": {
            "method": "Empirical 90% split-conformal interval from 2024 synthetic validation residuals",
            "interval_90_lower": round(pred - halfwidth, 3),
            "interval_90_upper": round(pred + halfwidth, 3),
            "halfwidth": round(halfwidth, 3),
            "is_real_world_calibrated": False,
        },
        "reliability_checks": {
            "unseen_location": unseen_location,
            "out_of_distribution_features": ood_flags,
        },
        "known_limitations": warnings,
    }
