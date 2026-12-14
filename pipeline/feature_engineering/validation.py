"""
Heat Shield India — Phase 5 Data Cleaning & Validation.

Loads the original synthetic datasets from `Weather Data/` without modifying them,
performs comprehensive schema, range, temporal, coordinate, unit, and provenance checks,
identifies statistical extremes without silently dropping genuine extremes, and writes
separate processed training tables to `data/ml_processed/`.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[2]
WEATHER_DATA_DIR = PROJECT_ROOT / "Weather Data"
MONTHLY_CSV_PATH = WEATHER_DATA_DIR / "Weather Data.csv"
DAILY_CSV_PATH = WEATHER_DATA_DIR / "weather_daily.csv"
PROCESSED_DIR = PROJECT_ROOT / "data" / "ml_processed"
METRICS_DIR = PROJECT_ROOT / "output" / "model_metrics"

INDIA_LAT_BOUNDS = (6.0, 38.0)
INDIA_LON_BOUNDS = (68.0, 98.0)

EXPECTED_MONTHLY_COLS = [
    "city_id",
    "city",
    "state",
    "country",
    "latitude",
    "longitude",
    "year",
    "month",
    "month_start",
    "days_in_month",
    "air_temp_mean_c",
    "air_temp_min_mean_c",
    "air_temp_max_mean_c",
    "air_temp_peak_c",
    "humidity_mean_pct",
    "rainfall_total_mm",
    "wind_speed_mean_kmh",
    "cloud_cover_mean_pct",
    "solar_radiation_mean_mj_m2_day",
    "lst_day_mean_c",
    "lst_night_mean_c",
    "ndvi",
    "ndbi",
    "ndwi",
    "pm25_mean_ug_m3",
    "pm10_mean_ug_m3",
    "data_status",
    "source",
]

EXPECTED_DAILY_COLS = [
    "city_id",
    "city",
    "state",
    "country",
    "latitude",
    "longitude",
    "date",
    "year",
    "month",
    "air_temp_mean_c",
    "air_temp_min_c",
    "air_temp_max_c",
    "humidity_pct",
    "rainfall_mm",
    "wind_speed_kmh",
    "cloud_cover_pct",
    "solar_radiation_mj_m2_day",
    "pm25_ug_m3",
    "pm10_ug_m3",
    "data_status",
    "source",
]


def load_raw_datasets() -> tuple[pd.DataFrame, pd.DataFrame]:
    """Load untouched monthly and daily datasets from `Weather Data/`."""
    if not MONTHLY_CSV_PATH.exists():
        raise FileNotFoundError(f"Monthly dataset not found: {MONTHLY_CSV_PATH}")
    if not DAILY_CSV_PATH.exists():
        raise FileNotFoundError(f"Daily dataset not found: {DAILY_CSV_PATH}")

    monthly_df = pd.read_csv(MONTHLY_CSV_PATH)
    daily_df = pd.read_csv(DAILY_CSV_PATH)
    return monthly_df, daily_df


def _check_numeric_infinities(df: pd.DataFrame) -> dict[str, int]:
    numeric_cols = df.select_dtypes(include=[np.number]).columns
    counts: dict[str, int] = {}
    for col in numeric_cols:
        inf_count = int(np.isinf(df[col].to_numpy(dtype=float, na_value=np.nan)).sum())
        if inf_count > 0:
            counts[col] = inf_count
    return counts


def _flag_unusual_observations(
    df: pd.DataFrame, columns: list[str], z_threshold: float = 4.0
) -> dict[str, dict[str, Any]]:
    """Identify extreme observations via robust z-score without removing them."""
    flagged: dict[str, dict[str, Any]] = {}
    for col in columns:
        if col not in df.columns:
            continue
        series = pd.to_numeric(df[col], errors="coerce").dropna()
        if series.empty:
            continue
        mean = float(series.mean())
        std = float(series.std())
        if std == 0:
            continue
        z = (series - mean).abs() / std
        n_flagged = int((z > z_threshold).sum())
        flagged[col] = {
            "count_above_4sigma": n_flagged,
            "min": round(float(series.min()), 4),
            "p01": round(float(series.quantile(0.01)), 4),
            "median": round(float(series.median()), 4),
            "p99": round(float(series.quantile(0.99)), 4),
            "max": round(float(series.max()), 4),
            "action": "RETAINED_GENUINE_EXTREME_CANDIDATE",
        }
    return flagged


def _validate_monthly(df: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, Any]]:
    ops: list[str] = []
    work = df.copy()

    missing_cols = [c for c in EXPECTED_MONTHLY_COLS if c not in work.columns]
    parsed_dates = pd.to_datetime(work["month_start"], errors="coerce")
    invalid_dates = int(parsed_dates.isna().sum())
    work["month_start_dt"] = parsed_dates
    ops.append("Parsed month_start into datetime column month_start_dt without mutating raw CSV.")

    missing_values = {k: int(v) for k, v in work[EXPECTED_MONTHLY_COLS].isna().sum().items() if v > 0}
    duplicates = int(work.duplicated(subset=["city_id", "year", "month"]).sum())

    invalid_coords = int(
        (
            (work["latitude"] < INDIA_LAT_BOUNDS[0])
            | (work["latitude"] > INDIA_LAT_BOUNDS[1])
            | (work["longitude"] < INDIA_LON_BOUNDS[0])
            | (work["longitude"] > INDIA_LON_BOUNDS[1])
        ).sum()
    )

    temp_inconsistent = int(
        (
            (work["air_temp_min_mean_c"] > work["air_temp_mean_c"] + 0.05)
            | (work["air_temp_mean_c"] > work["air_temp_max_mean_c"] + 0.05)
            | (work["air_temp_max_mean_c"] > work["air_temp_peak_c"] + 0.05)
        ).sum()
    )
    invalid_humidity = int(((work["humidity_mean_pct"] < 0) | (work["humidity_mean_pct"] > 100)).sum())
    negative_rainfall = int((work["rainfall_total_mm"] < 0).sum())
    invalid_ndvi = int(((work["ndvi"] < -1) | (work["ndvi"] > 1)).sum())
    invalid_ndbi = int(((work["ndbi"] < -1) | (work["ndbi"] > 1)).sum())
    invalid_ndwi = int(((work["ndwi"] < -1) | (work["ndwi"] > 1)).sum())
    invalid_cloud = int(((work["cloud_cover_mean_pct"] < 0) | (work["cloud_cover_mean_pct"] > 100)).sum())
    non_synthetic = int((work["data_status"].astype(str).str.upper() != "SYNTHETIC").sum())
    infinities = _check_numeric_infinities(work)

    work = work.sort_values(["city_id", "month_start_dt"]).reset_index(drop=True)
    ops.append("Sorted monthly records chronologically by (city_id, month_start_dt).")

    extremes = _flag_unusual_observations(
        work,
        [
            "air_temp_mean_c",
            "lst_day_mean_c",
            "lst_night_mean_c",
            "rainfall_total_mm",
            "humidity_mean_pct",
            "ndvi",
            "ndbi",
            "ndwi",
        ],
    )

    checks = {
        "missing_expected_columns": missing_cols,
        "missing_values_by_column": missing_values,
        "duplicate_city_year_month": duplicates,
        "invalid_dates": invalid_dates,
        "invalid_india_coordinates": invalid_coords,
        "temperature_order_violations": temp_inconsistent,
        "invalid_humidity_outside_0_100": invalid_humidity,
        "negative_rainfall_count": negative_rainfall,
        "invalid_ndvi_outside_neg1_1": invalid_ndvi,
        "invalid_ndbi_outside_neg1_1": invalid_ndbi,
        "invalid_ndwi_outside_neg1_1": invalid_ndwi,
        "invalid_cloud_cover_outside_0_100": invalid_cloud,
        "infinite_numeric_values": infinities,
        "non_synthetic_provenance_rows": non_synthetic,
    }

    passed = (
        len(missing_cols) == 0
        and len(missing_values) == 0
        and duplicates == 0
        and invalid_dates == 0
        and invalid_coords == 0
        and temp_inconsistent == 0
        and invalid_humidity == 0
        and negative_rainfall == 0
        and invalid_ndvi == 0
        and invalid_ndbi == 0
        and invalid_ndwi == 0
        and invalid_cloud == 0
        and len(infinities) == 0
        and non_synthetic == 0
    )

    report = {
        "source_path": str(MONTHLY_CSV_PATH.relative_to(PROJECT_ROOT)).replace("\\", "/"),
        "row_count": int(len(work)),
        "column_count": int(len(df.columns)),
        "city_count": int(work["city_id"].nunique()),
        "date_range": {
            "start": str(work["month_start_dt"].min().date()),
            "end": str(work["month_start_dt"].max().date()),
        },
        "data_classification": "SYNTHETIC",
        "provenance_note": "Synthetic development dataset generated by HeatShield synthetic generator v1; NOT verified historical weather or real satellite observations.",
        "passed": passed,
        "checks": checks,
        "unusual_observations_retained": extremes,
        "preprocessing_operations": ops,
    }
    return work, report


def _validate_daily(df: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, Any]]:
    ops: list[str] = []
    work = df.copy()

    missing_cols = [c for c in EXPECTED_DAILY_COLS if c not in work.columns]
    parsed_dates = pd.to_datetime(work["date"], errors="coerce")
    invalid_dates = int(parsed_dates.isna().sum())
    work["date_dt"] = parsed_dates
    ops.append("Parsed date into datetime column date_dt without mutating raw CSV.")

    missing_values = {k: int(v) for k, v in work[EXPECTED_DAILY_COLS].isna().sum().items() if v > 0}
    duplicates = int(work.duplicated(subset=["city_id", "date"]).sum())

    invalid_coords = int(
        (
            (work["latitude"] < INDIA_LAT_BOUNDS[0])
            | (work["latitude"] > INDIA_LAT_BOUNDS[1])
            | (work["longitude"] < INDIA_LON_BOUNDS[0])
            | (work["longitude"] > INDIA_LON_BOUNDS[1])
        ).sum()
    )

    temp_inconsistent = int(
        (
            (work["air_temp_min_c"] > work["air_temp_mean_c"] + 0.05)
            | (work["air_temp_mean_c"] > work["air_temp_max_c"] + 0.05)
        ).sum()
    )
    invalid_humidity = int(((work["humidity_pct"] < 0) | (work["humidity_pct"] > 100)).sum())
    negative_rainfall = int((work["rainfall_mm"] < 0).sum())
    invalid_cloud = int(((work["cloud_cover_pct"] < 0) | (work["cloud_cover_pct"] > 100)).sum())
    non_synthetic = int((work["data_status"].astype(str).str.upper() != "SYNTHETIC").sum())
    infinities = _check_numeric_infinities(work)

    work = work.sort_values(["city_id", "date_dt"]).reset_index(drop=True)
    ops.append("Sorted daily records chronologically by (city_id, date_dt).")
    ops.append("Verified satellite indices (LST/NDVI/NDBI/NDWI) are NOT fabricated at daily resolution.")

    extremes = _flag_unusual_observations(
        work,
        [
            "air_temp_mean_c",
            "air_temp_min_c",
            "air_temp_max_c",
            "humidity_pct",
            "rainfall_mm",
            "wind_speed_kmh",
            "solar_radiation_mj_m2_day",
        ],
    )

    checks = {
        "missing_expected_columns": missing_cols,
        "missing_values_by_column": missing_values,
        "duplicate_city_date": duplicates,
        "invalid_dates": invalid_dates,
        "invalid_india_coordinates": invalid_coords,
        "temperature_order_violations": temp_inconsistent,
        "invalid_humidity_outside_0_100": invalid_humidity,
        "negative_rainfall_count": negative_rainfall,
        "invalid_cloud_cover_outside_0_100": invalid_cloud,
        "infinite_numeric_values": infinities,
        "non_synthetic_provenance_rows": non_synthetic,
        "daily_satellite_columns_present": [
            c for c in ["lst_day_mean_c", "lst_night_mean_c", "ndvi", "ndbi", "ndwi"] if c in work.columns
        ],
    }

    passed = (
        len(missing_cols) == 0
        and len(missing_values) == 0
        and duplicates == 0
        and invalid_dates == 0
        and invalid_coords == 0
        and temp_inconsistent == 0
        and invalid_humidity == 0
        and negative_rainfall == 0
        and invalid_cloud == 0
        and len(infinities) == 0
        and non_synthetic == 0
        and len(checks["daily_satellite_columns_present"]) == 0
    )

    report = {
        "source_path": str(DAILY_CSV_PATH.relative_to(PROJECT_ROOT)).replace("\\", "/"),
        "row_count": int(len(work)),
        "column_count": int(len(df.columns)),
        "city_count": int(work["city_id"].nunique()),
        "date_range": {
            "start": str(work["date_dt"].min().date()),
            "end": str(work["date_dt"].max().date()),
        },
        "data_classification": "SYNTHETIC",
        "provenance_note": "Synthetic daily development dataset generated by HeatShield synthetic generator v1; NOT verified historical meteorological observations.",
        "passed": passed,
        "checks": checks,
        "unusual_observations_retained": extremes,
        "preprocessing_operations": ops,
    }
    return work, report


def validate_and_clean_datasets(write_outputs: bool = True) -> tuple[pd.DataFrame, pd.DataFrame, dict[str, Any]]:
    """Run full Phase 5 validation and write separate processed copies + validation report."""
    raw_monthly, raw_daily = load_raw_datasets()
    clean_monthly, monthly_report = _validate_monthly(raw_monthly)
    clean_daily, daily_report = _validate_daily(raw_daily)

    full_report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "phase": "Phase 5 — Machine Learning & Environmental Prediction Engine",
        "data_classification": "SYNTHETIC",
        "overall_passed": bool(monthly_report["passed"] and daily_report["passed"]),
        "original_datasets_preserved": True,
        "monthly": monthly_report,
        "daily": daily_report,
        "missing_optional_features": [
            "elevation_m (not present in synthetic Weather Data CSVs)",
            "terrain_slope_deg (not present in synthetic Weather Data CSVs)",
            "land_cover_class (not present in synthetic Weather Data CSVs)",
            "population_exposure (not present in synthetic Weather Data CSVs)",
            "soil_moisture (not present in synthetic Weather Data CSVs)",
            "drainage_network (not present in synthetic Weather Data CSVs)",
            "verified_historical_flood_events (not present; required for supervised flood modeling)",
            "mean_radiant_temperature_c (not present; required for authentic UTCI)",
        ],
    }

    if write_outputs:
        PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
        METRICS_DIR.mkdir(parents=True, exist_ok=True)
        clean_monthly.drop(columns=["month_start_dt"]).to_csv(
            PROCESSED_DIR / "monthly_cleaned.csv", index=False
        )
        clean_daily.drop(columns=["date_dt"]).to_csv(
            PROCESSED_DIR / "daily_cleaned.csv", index=False
        )
        with open(METRICS_DIR / "data_validation_report.json", "w", encoding="utf-8") as f:
            json.dump(full_report, f, indent=2)

    return clean_monthly, clean_daily, full_report
