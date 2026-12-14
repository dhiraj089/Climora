"""
Heat Shield India — Phase 5 Master Training, Evaluation, SHAP & Registry Pipeline.

Executes the full reproducible offline ML pipeline:
  1. Validates & cleans `Weather Data/Weather Data.csv` and `Weather Data/weather_daily.csv`
     (preserving original CSVs untouched).
  2. Builds leakage-free chronological features (Train 2021-2023, Val 2024, Test 2025).
  3. Trains & evaluates Model 1 (Daytime & Nighttime LST) + saves joblib artifacts.
  4. Trains & evaluates Model 2 (1d, 3d, 7d Daily Temperature Forecast + SARIMA benchmark).
  5. Generates genuine SHAP explanations & matplotlib plots.
  6. Precomputes experimental predictions per city for Next.js serverless compatibility.
  7. Writes centralized `output/model_registry.json` covering all 6 Phase 5 model domains.

Usage:
  .\\.venv\\Scripts\\python.exe -m pipeline.training.run_all
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd

from pipeline.explainability.shap_analysis import generate_shap_explanations
from pipeline.feature_engineering.features import (
    build_daily_ml_features,
    build_monthly_ml_features,
)
from pipeline.feature_engineering.validation import validate_and_clean_datasets
from pipeline.prediction.inference import predict_from_bundle
from pipeline.training.train_lst import train_and_evaluate_lst_models
from pipeline.training.train_temperature import train_and_evaluate_temperature_models

PROJECT_ROOT = Path(__file__).resolve().parents[2]
OUTPUT_DIR = PROJECT_ROOT / "output"
PREDICTIONS_DIR = OUTPUT_DIR / "predictions"
METRICS_DIR = OUTPUT_DIR / "model_metrics"


def _build_precomputed_predictions(
    monthly_feat_df: pd.DataFrame,
    daily_feat_df: pd.DataFrame,
    lst_report: dict[str, Any],
    temp_report: dict[str, Any],
) -> dict[str, Any]:
    """
    Precompute latest-period experimental predictions for all 20 cities so Next.js
    API routes can serve structured experimental outputs without shelling out to
    Python at request time (preserving Vercel/serverless architecture separation).
    """
    lst_feature_cols = lst_report["feature_metadata"]["feature_columns"]
    daily_feature_cols = temp_report["feature_metadata"]["feature_columns"]

    latest_monthly = (
        monthly_feat_df.sort_values(["city_id", "month_start"])
        .groupby("city_id", sort=True)
        .tail(1)
    )
    latest_daily = (
        daily_feat_df.dropna(subset=daily_feature_cols)
        .sort_values(["city_id", "date"])
        .groupby("city_id", sort=True)
        .tail(1)
    )

    lst_by_city: dict[str, Any] = {}
    for _, row in latest_monthly.iterrows():
        cid = str(row["city_id"])
        feats = {col: float(row[col]) for col in lst_feature_cols}
        day_pred = predict_from_bundle("lst_day", feats, city_id=cid, input_timestamp=str(row["month_start"]))
        night_pred = predict_from_bundle("lst_night", feats, city_id=cid, input_timestamp=str(row["month_start"]))
        lst_by_city[cid] = {
            "city_id": cid,
            "city": str(row["city"]),
            "state": str(row["state"]),
            "latitude": float(row["latitude"]),
            "longitude": float(row["longitude"]),
            "reference_month": str(row["month_start"]),
            "observed_synthetic_lst_day_c": round(float(row["lst_day_mean_c"]), 3),
            "observed_synthetic_lst_night_c": round(float(row["lst_night_mean_c"]), 3),
            "ndvi": round(float(row["ndvi"]), 4),
            "ndbi": round(float(row["ndbi"]), 4),
            "ndwi": round(float(row["ndwi"]), 4),
            "air_temp_mean_c": round(float(row["air_temp_mean_c"]), 3),
            "lst_day_prediction": day_pred,
            "lst_night_prediction": night_pred,
        }

    temp_by_city: dict[str, Any] = {}
    for _, row in latest_daily.iterrows():
        cid = str(row["city_id"])
        feats = {col: float(row[col]) for col in daily_feature_cols}
        horizons_out = {}
        for h in (1, 3, 7):
            horizons_out[f"{h}d"] = predict_from_bundle(
                f"temp_forecast_{h}d",
                feats,
                city_id=cid,
                input_timestamp=str(row["date"]),
            )
        temp_by_city[cid] = {
            "city_id": cid,
            "city": str(row["city"]),
            "state": str(row["state"]),
            "latitude": float(row["latitude"]),
            "longitude": float(row["longitude"]),
            "origin_date": str(row["date"]),
            "origin_air_temp_mean_c": round(float(row["air_temp_mean_c"]), 3),
            "horizons": horizons_out,
        }

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "data_classification": "EXPERIMENTAL_SYNTHETIC",
        "validation_status": "EXPERIMENTAL_SYNTHETIC",
        "production_use_allowed": False,
        "warning": (
            "Precomputed from EXPERIMENTAL_SYNTHETIC models trained on synthetic 2021-2023 "
            "Weather Data fixtures. Do NOT present as authentic satellite LST or operational "
            "weather forecasts."
        ),
        "lst_monthly_by_city": lst_by_city,
        "temperature_daily_by_city": temp_by_city,
    }

    PREDICTIONS_DIR.mkdir(parents=True, exist_ok=True)
    with open(PREDICTIONS_DIR / "precomputed_experimental_predictions.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    return payload


def _build_model_registry(
    lst_report: dict[str, Any],
    temp_report: dict[str, Any],
    shap_report: dict[str, Any],
) -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    lst_day = lst_report["models"]["lst_day"]
    lst_night = lst_report["models"]["lst_night"]
    supported_20_cities = sorted(lst_day["test_breakdown_by_city"].keys())

    models = [
        {
            "model_id": lst_day["model_id"],
            "model_name": lst_day["model_name"],
            "domain": "land_surface_temperature",
            "algorithm": lst_day["selected_algorithm"],
            "model_version": "1.0.0-experimental",
            "training_timestamp": now_iso,
            "training_data_source": "Weather Data/Weather Data.csv (SYNTHETIC)",
            "training_period": "2021-01-01 to 2023-12-31",
            "validation_period": "2024-01-01 to 2024-12-31",
            "test_period": "2025-01-01 to 2025-12-31",
            "target_variable": "lst_day_mean_c",
            "input_features": lst_report["feature_metadata"]["feature_columns"],
            "supported_locations": supported_20_cities,
            "validation_results": lst_day["candidate_comparison"][lst_day["selected_algorithm"]]["validation"],
            "test_results": lst_day["candidate_comparison"][lst_day["selected_algorithm"]]["test"],
            "model_artifact_path": lst_day["artifact_path"],
            "shap_explanation_path": "output/explanations/lst_day_shap.json",
            "intended_usage": "Experimental pipeline verification and offline research only.",
            "known_limitations": [
                "Trained solely on synthetic monthly Weather Data fixtures; not calibrated to MODIS/Landsat observations.",
                "Monthly resolution only; cannot produce verified daily or street-level LST.",
                "Cannot be used for public-facing current LST estimates until validated on authentic satellite data.",
            ],
            "status": "EXPERIMENTAL_SYNTHETIC",
            "deployment_eligibility": "EXPERIMENTAL_ONLY_DISABLED_IN_PRODUCTION",
        },
        {
            "model_id": lst_night["model_id"],
            "model_name": lst_night["model_name"],
            "domain": "land_surface_temperature",
            "algorithm": lst_night["selected_algorithm"],
            "model_version": "1.0.0-experimental",
            "training_timestamp": now_iso,
            "training_data_source": "Weather Data/Weather Data.csv (SYNTHETIC)",
            "training_period": "2021-01-01 to 2023-12-31",
            "validation_period": "2024-01-01 to 2024-12-31",
            "test_period": "2025-01-01 to 2025-12-31",
            "target_variable": "lst_night_mean_c",
            "input_features": lst_report["feature_metadata"]["feature_columns"],
            "supported_locations": supported_20_cities,
            "validation_results": lst_night["candidate_comparison"][lst_night["selected_algorithm"]]["validation"],
            "test_results": lst_night["candidate_comparison"][lst_night["selected_algorithm"]]["test"],
            "model_artifact_path": lst_night["artifact_path"],
            "shap_explanation_path": "output/explanations/lst_night_shap.json",
            "intended_usage": "Experimental pipeline verification and nocturnal urban heat research only.",
            "known_limitations": [
                "Trained solely on synthetic monthly Weather Data fixtures.",
                "Requires validation against authentic MODIS/Landsat nighttime LST before production use.",
            ],
            "status": "EXPERIMENTAL_SYNTHETIC",
            "deployment_eligibility": "EXPERIMENTAL_ONLY_DISABLED_IN_PRODUCTION",
        },
    ]

    for h in (1, 3, 7):
        h_rep = temp_report["horizons"][f"horizon_{h}d"]
        sel = h_rep["selected_algorithm"]
        models.append(
            {
                "model_id": h_rep["model_id"],
                "model_name": h_rep["model_name"],
                "domain": "temperature_forecasting",
                "algorithm": sel,
                "model_version": "1.0.0-experimental",
                "training_timestamp": now_iso,
                "training_data_source": "Weather Data/weather_daily.csv (SYNTHETIC)",
                "training_period": "2021-01-01 to 2023-12-31",
                "validation_period": "2024-01-01 to 2024-12-31",
                "test_period": "2025-01-01 to 2025-12-31",
                "target_variable": h_rep["target_variable"],
                "input_features": temp_report["feature_metadata"]["feature_columns"],
                "supported_locations": supported_20_cities,
                "validation_results": h_rep["candidate_comparison"][sel]["validation"],
                "test_results": h_rep["candidate_comparison"][sel]["test"],
                "model_artifact_path": h_rep["artifact_path"],
                "shap_explanation_path": "output/explanations/temp_forecast_1d_shap.json" if h == 1 else None,
                "intended_usage": f"Experimental {h}-day daily temperature forecasting research only.",
                "known_limitations": [
                    "Trained on synthetic daily records; NOT a validated 48-hour hourly forecast model.",
                    "Authentic user-facing 48-hour forecasts must use Phase 3 Open-Meteo NWP API.",
                ],
                "status": "EXPERIMENTAL_SYNTHETIC",
                "deployment_eligibility": "EXPERIMENTAL_ONLY_DISABLED_IN_PRODUCTION",
            }
        )

    # Non-ML scientific formula service & readiness entries
    models.extend(
        [
            {
                "model_id": "human_heat_stress_scientific_v1",
                "model_name": "Scientific Human Heat Stress Formula Service (HI, Wet-Bulb, Apparent Temp, UTCI)",
                "domain": "human_heat_stress",
                "algorithm": "Deterministic biometeorological formulas (NOAA Rothfusz 1990, Stull 2011, Steadman 1994, Bröde et al. 2012 UTCI)",
                "model_version": "1.0.0",
                "training_timestamp": None,
                "training_data_source": "Peer-reviewed biometeorological equations (no ML training required)",
                "training_period": "N/A",
                "target_variable": "heat_index_c, wet_bulb_temperature_c, apparent_temperature_c, utci_c",
                "input_features": [
                    "air_temp_c",
                    "relative_humidity_pct",
                    "wind_speed_10m_ms",
                    "mean_radiant_temp_c (required for UTCI; never substituted with LST)",
                ],
                "supported_locations": ["India-wide (any valid meteorological coordinates)"],
                "validation_results": None,
                "test_results": None,
                "model_artifact_path": None,
                "intended_usage": "Production-safe scientific heat stress calculation within documented formula validity bounds.",
                "known_limitations": [
                    "UTCI returns UNAVAILABLE unless genuine Mean Radiant Temperature (Tmrt) is supplied.",
                    "NOAA Heat Index applies only for T >= 26.7 °C and RH >= 40%.",
                    "Not a substitute for official IMD heatwave alerts or clinical advice.",
                ],
                "status": "AWAITING_REAL_DATA_VALIDATION",
                "deployment_eligibility": "APPROVED_SCIENTIFIC_FORMULA_WITH_LIMITATIONS",
            },
            {
                "model_id": "urban_heat_hotspot_analysis_v1",
                "model_name": "Urban Heat Hotspot Analysis Service",
                "domain": "urban_heat_hotspots",
                "algorithm": "Geospatial anomaly & vegetation-deficit threshold classifier",
                "model_version": "1.0.0-experimental",
                "training_timestamp": None,
                "training_data_source": "Phase 4 Geospatial Catalog (currently synthetic city-level monthly proxies; authentic GEE rasters not yet configured)",
                "training_period": "2021-01-01 to 2025-12-31 (synthetic reference)",
                "target_variable": "surface_temp_anomaly_c, suhi_intensity_c, hotspot_class",
                "input_features": ["lst_day_mean_c", "ndvi", "ndbi", "ndwi", "air_temp_mean_c"],
                "supported_locations": supported_20_cities,
                "validation_results": None,
                "test_results": None,
                "model_artifact_path": None,
                "intended_usage": "Experimental city-level thermal comparison; street-level hotspots require authentic Landsat/Sentinel/MODIS rasters.",
                "known_limitations": [
                    "Cannot classify city-level monthly synthetic data as verified street-level or ward-level hotspots.",
                    "Authentic Google Earth Engine / Landsat LST rasters are not yet configured.",
                ],
                "status": "EXPERIMENTAL_SYNTHETIC",
                "deployment_eligibility": "EXPERIMENTAL_ONLY_DISABLED_IN_PRODUCTION",
            },
            {
                "model_id": "flood_waterlogging_susceptibility_v1",
                "model_name": "Flood & Waterlogging Susceptibility Readiness Service",
                "domain": "flood_and_waterlogging",
                "algorithm": "Supervised flood model NOT TRAINED (missing verified historical flood/waterlogging labels, DEM/slope, drainage, soil moisture)",
                "model_version": "0.1.0-readiness",
                "training_timestamp": None,
                "training_data_source": "None (verified historical flood labels unavailable)",
                "training_period": "N/A",
                "target_variable": "flood_probability (UNAVAILABLE)",
                "input_features": [
                    "current_rainfall_mm (available via Phase 3 Open-Meteo)",
                    "forecast_rainfall_48h_mm (available via Phase 3 Open-Meteo)",
                    "elevation_dem (MISSING)",
                    "terrain_slope (MISSING)",
                    "soil_moisture (MISSING)",
                    "drainage_network (MISSING)",
                    "verified_flood_incident_labels (MISSING)",
                ],
                "supported_locations": [],
                "validation_results": None,
                "test_results": None,
                "model_artifact_path": None,
                "intended_usage": "Heavy rainfall awareness and data-readiness reporting only; does NOT predict flood probability or road safety.",
                "known_limitations": [
                    "No supervised flood model trained because verified historical flood/waterlogging labels are unavailable.",
                    "Rainfall alone is never presented as a verified flood prediction.",
                ],
                "status": "NOT_TRAINED",
                "deployment_eligibility": "DISABLED",
            },
            {
                "model_id": "cooling_intervention_scenario_v1",
                "model_name": "Urban Cooling Intervention Scenario Analysis Service",
                "domain": "cooling_interventions",
                "algorithm": "Qualitative planning framework + experimental LST model sensitivity comparison",
                "model_version": "1.0.0-experimental",
                "training_timestamp": None,
                "training_data_source": "Literature-grounded qualitative guidance + experimental synthetic LST sensitivity",
                "training_period": "N/A",
                "target_variable": "qualitative_suitability, experimental_model_sensitivity_delta_c",
                "input_features": ["lst_day_mean_c", "ndvi", "ndbi", "ndwi", "air_temp_mean_c", "humidity_mean_pct"],
                "supported_locations": supported_20_cities,
                "validation_results": None,
                "test_results": None,
                "model_artifact_path": None,
                "intended_usage": "Qualitative urban cooling planning guidance and experimental feature-sensitivity exploration.",
                "known_limitations": [
                    "Feature perturbation in an ML model is statistical sensitivity, NOT proof of physical cooling causation.",
                    "Does not invent tree counts, implementation budgets, water savings, or guaranteed temperature reductions.",
                ],
                "status": "EXPERIMENTAL_SYNTHETIC",
                "deployment_eligibility": "EXPERIMENTAL_ONLY_DISABLED_IN_PRODUCTION",
            },
        ]
    )

    registry = {
        "schema_version": "1.0.0",
        "generated_at": now_iso,
        "project": "Heat Shield India — Phase 5 Machine Learning & Environmental Prediction Engine",
        "supported_statuses": [
            "NOT_TRAINED",
            "EXPERIMENTAL_SYNTHETIC",
            "AWAITING_REAL_DATA_VALIDATION",
            "VALIDATED",
            "DISABLED",
            "UNAVAILABLE",
        ],
        "governance_policy": {
            "validated_status_requires_authentic_independent_data": True,
            "experimental_endpoints_disabled_in_production_by_default": True,
            "synthetic_models_blocked_from_public_safety_recommendations": True,
        },
        "models": models,
    }

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT_DIR / "model_registry.json", "w", encoding="utf-8") as f:
        json.dump(registry, f, indent=2)

    return registry


def run_all() -> dict[str, Any]:
    print("[Phase 5] Step 1/6: Validating and cleaning Weather Data datasets...")
    clean_monthly, clean_daily, val_report = validate_and_clean_datasets(write_outputs=True)
    assert val_report["overall_passed"], "Dataset validation failed! Inspect data_validation_report.json."
    print(
        f"  Monthly rows={val_report['monthly']['row_count']} ({val_report['monthly']['city_count']} cities), "
        f"Daily rows={val_report['daily']['row_count']} ({val_report['daily']['city_count']} cities)"
    )

    print("[Phase 5] Step 2/6: Training & evaluating Model 1 (Daytime & Nighttime LST)...")
    lst_report = train_and_evaluate_lst_models(clean_monthly)
    for k in ("lst_day", "lst_night"):
        m = lst_report["models"][k]
        sel = m["selected_algorithm"]
        t = m["candidate_comparison"][sel]["test"]
        print(f"  {k}: selected={sel} | Test MAE={t['mae']} RMSE={t['rmse']} R2={t['r2']}")

    print("[Phase 5] Step 3/6: Training & evaluating Model 2 (1d, 3d, 7d Daily Temp + SARIMA)...")
    temp_report = train_and_evaluate_temperature_models(clean_daily)
    for h in (1, 3, 7):
        hm = temp_report["horizons"][f"horizon_{h}d"]
        sel = hm["selected_algorithm"]
        t = hm["candidate_comparison"][sel]["test"]
        print(f"  temp_{h}d: selected={sel} | Test MAE={t['mae']} RMSE={t['rmse']} R2={t['r2']}")

    print("[Phase 5] Step 4/6: Generating genuine SHAP explanations & plots...")
    monthly_feat_df, _ = build_monthly_ml_features(clean_monthly)
    daily_feat_df, _ = build_daily_ml_features(clean_daily)
    shap_report = generate_shap_explanations(monthly_feat_df, daily_feat_df)
    print(f"  Generated SHAP outputs for: {', '.join(shap_report.keys())}")

    print("[Phase 5] Step 5/6: Precomputing experimental predictions for Next.js API layer...")
    precomputed = _build_precomputed_predictions(monthly_feat_df, daily_feat_df, lst_report, temp_report)
    print(f"  Precomputed predictions for {len(precomputed['lst_monthly_by_city'])} cities.")

    print("[Phase 5] Step 6/6: Populating centralized output/model_registry.json...")
    registry = _build_model_registry(lst_report, temp_report, shap_report)
    print(f"  Registered {len(registry['models'])} models in output/model_registry.json.")

    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "validation_passed": val_report["overall_passed"],
        "models_registered": len(registry["models"]),
        "shap_models_explained": list(shap_report.keys()),
    }
    with open(METRICS_DIR / "phase5_summary.json", "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    return summary


if __name__ == "__main__":
    run_all()
