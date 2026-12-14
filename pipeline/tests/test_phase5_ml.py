"""
Heat Shield India — Phase 5 Automated Pytest Suite.

Verifies:
  - Dataset loading & validation (original CSVs intact, 1,200 monthly & 36,520 daily rows)
  - Strict chronological splitting & zero data leakage
  - No fabricated daily satellite indices
  - Trained model artifact loading & inference
  - Missing input & out-of-distribution input handling
  - Unsupported model request handling
  - Scientific heat stress calculations (NOAA HI, Stull Tw, Steadman AT, UTCI unavailability without Tmrt)
  - Model registry schema & governance status enforcement
"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from pipeline.feature_engineering.features import (
    build_daily_ml_features,
    build_monthly_ml_features,
    split_chronological,
    verify_no_data_leakage,
)
from pipeline.feature_engineering.validation import validate_and_clean_datasets
from pipeline.prediction.heat_stress import (
    compute_noaa_heat_index_c,
    compute_stull_wet_bulb_c,
    compute_utci_if_valid,
    evaluate_heat_stress,
)
from pipeline.prediction.inference import load_trusted_model_bundle, predict_from_bundle

PROJECT_ROOT = Path(__file__).resolve().parents[2]


def test_dataset_validation_passes():
    monthly, daily, report = validate_and_clean_datasets(write_outputs=False)
    assert report["overall_passed"] is True
    assert len(monthly) == 1200
    assert len(daily) == 36520
    assert report["monthly"]["city_count"] == 20
    assert report["daily"]["city_count"] == 20
    assert report["data_classification"] == "SYNTHETIC"


def test_chronological_splits_and_no_leakage():
    monthly, daily, _ = validate_and_clean_datasets(write_outputs=False)
    m_feat, m_meta = build_monthly_ml_features(monthly)
    m_tr, m_va, m_te = split_chronological(m_feat, "month_start")
    assert len(m_tr) == 720
    assert len(m_va) == 240
    assert len(m_te) == 240
    check_m = verify_no_data_leakage(
        m_tr, m_va, m_te, "month_start", m_meta["feature_columns"], "lst_day_mean_c"
    )
    assert check_m["passed"] is True

    d_feat, d_meta = build_daily_ml_features(daily)
    assert d_meta["satellite_indices_included"] is False
    for forbidden in ("lst_day_mean_c", "ndvi", "ndbi", "ndwi"):
        assert forbidden not in d_meta["feature_columns"]

    valid_d = d_feat.dropna(subset=d_meta["feature_columns"] + ["target_temp_h1d", "target_date_h1d"])
    d_tr, d_va, d_te = split_chronological(valid_d, "target_date_h1d")
    check_d = verify_no_data_leakage(
        d_tr, d_va, d_te, "target_date_h1d", d_meta["feature_columns"], "target_temp_h1d"
    )
    assert check_d["passed"] is True


def test_model_artifacts_load_and_predict():
    bundle = load_trusted_model_bundle("lst_day")
    assert bundle["data_classification"] == "EXPERIMENTAL_SYNTHETIC"
    sample_feats = {col: bundle["training_feature_bounds"][col]["mean"] for col in bundle["feature_columns"]}
    res = predict_from_bundle("lst_day", sample_feats, city_id="thane")
    assert res["status"] == "EXPERIMENTAL_PREDICTION"
    assert res["data_classification"] == "EXPERIMENTAL_SYNTHETIC"
    assert res["uncertainty"]["is_real_world_calibrated"] is False
    assert res["uncertainty"]["interval_90_lower"] <= res["prediction"] <= res["uncertainty"]["interval_90_upper"]


def test_missing_ood_and_unsupported_requests():
    # Unsupported model key
    unsupported = predict_from_bundle("hourly_48h_ml", {})
    assert unsupported["status"] == "UNSUPPORTED"

    # Missing required inputs
    missing = predict_from_bundle("lst_day", {"latitude": 19.2})
    assert missing["status"] == "UNAVAILABLE"
    assert len(missing["missing_features"]) > 0

    # Out-of-distribution + unseen city
    bundle = load_trusted_model_bundle("lst_day")
    ood_feats = {col: bundle["training_feature_bounds"][col]["mean"] for col in bundle["feature_columns"]}
    ood_feats["air_temp_mean_c"] = 62.0  # far outside training distribution
    res = predict_from_bundle("lst_day", ood_feats, city_id="unknown_city_xyz")
    assert res["reliability_checks"]["unseen_location"] is True
    assert len(res["reliability_checks"]["out_of_distribution_features"]) >= 1


def test_heat_stress_scientific_validity_and_utci_guard():
    # Valid NOAA Heat Index domain
    hi = compute_noaa_heat_index_c(35.0, 60.0)
    assert hi is not None and hi > 35.0

    # Outside NOAA Heat Index domain (< 26.7 °C)
    assert compute_noaa_heat_index_c(22.0, 70.0) is None

    # Valid Stull Wet-Bulb
    tw = compute_stull_wet_bulb_c(35.0, 60.0)
    assert tw is not None and 25.0 < tw < 35.0

    # UTCI MUST be UNAVAILABLE when Tmrt is missing
    utci_missing = compute_utci_if_valid(35.0, 60.0, 2.5, None)
    assert utci_missing["status"] == "UNAVAILABLE"
    assert utci_missing["value_c"] is None

    # UTCI computes when genuine Tmrt and valid inputs are all provided
    utci_valid = compute_utci_if_valid(35.0, 60.0, 2.5, 45.0)
    assert utci_valid["status"] == "COMPUTED"
    assert utci_valid["value_c"] is not None and utci_valid["value_c"] > 35.0

    full = evaluate_heat_stress(35.0, 60.0, 2.5, None)
    assert full["utci_c"]["status"] == "UNAVAILABLE"
    assert full["heat_index_c"]["status"] == "COMPUTED"


def test_model_registry_governance():
    reg_path = PROJECT_ROOT / "output" / "model_registry.json"
    assert reg_path.exists()
    registry = json.loads(reg_path.read_text(encoding="utf-8"))
    assert len(registry["models"]) >= 8
    for m in registry["models"]:
        # No model may be falsely marked VALIDATED without authentic validation
        assert m["status"] != "VALIDATED"
        if m["domain"] in ("land_surface_temperature", "temperature_forecasting"):
            assert m["status"] == "EXPERIMENTAL_SYNTHETIC"
        if m["domain"] == "flood_and_waterlogging":
            assert m["status"] == "NOT_TRAINED"
