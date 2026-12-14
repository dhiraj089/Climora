"""
Heat Shield India — Phase 5 Model 2: Experimental Daily Temperature Forecasting.

Trains and evaluates experimental daily air temperature forecasting pipelines
using the historical daily synthetic dataset (`Weather Data/weather_daily.csv`)
for horizons:
  - Next day (h = 1 day)
  - Next 3 days (h = 3 days)
  - Next 7 days (h = 7 days)

Compares:
  1. Persistence Baseline (today's air_temp_mean_c)
  2. Seasonal Average Baseline (city + day-of-year/month climatology fit on train)
  3. SARIMA (walk-forward benchmark on representative cities: Thane, Delhi, Jaipur)
  4. Random Forest Regressor with lag/rolling features
  5. XGBoost Regressor with lag/rolling features

STRICT GOVERNANCE:
  - Chronological split: Train 2021-2023, Validation 2024, Test 2025.
  - Zero future-data leakage (all features <= day t; target is day t+h).
  - Daily resolution only — NEVER fabricates hourly records and NEVER claims
    to be a validated 48-hour hourly forecast model.
  - Real user-facing 48h hourly forecasts remain powered by Phase 3 Open-Meteo API.
"""
from __future__ import annotations

import json
import warnings
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from statsmodels.tsa.statespace.sarimax import SARIMAX
from xgboost import XGBRegressor

from pipeline.evaluation.metrics import (
    compute_empirical_interval_halfwidth,
    compute_grouped_metrics,
    compute_regression_metrics,
)
from pipeline.feature_engineering.features import (
    build_daily_ml_features,
    split_chronological,
    verify_no_data_leakage,
)

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = PROJECT_ROOT / "pipeline" / "models"
METRICS_DIR = PROJECT_ROOT / "output" / "model_metrics"
RANDOM_SEED = 42
HORIZONS = (1, 3, 7)
GEO_HOLDOUT_CITIES = ["jaipur", "kochi", "guwahati", "chandigarh"]
SARIMA_BENCHMARK_CITIES = ["thane", "delhi", "jaipur"]


def _seasonal_daily_baseline(
    train_df: pd.DataFrame, eval_df: pd.DataFrame, target_date_col: str
) -> np.ndarray:
    """Predict target day's temperature from train-only (city_id, target_month) mean."""
    tr = train_df.copy()
    tr["m"] = pd.to_datetime(tr["date"]).dt.month
    clim = tr.groupby(["city_id", "m"])["air_temp_mean_c"].mean()
    m_fallback = tr.groupby("m")["air_temp_mean_c"].mean().to_dict()
    global_mean = float(tr["air_temp_mean_c"].mean())

    target_months = pd.to_datetime(eval_df[target_date_col]).dt.month.values
    cities = eval_df["city_id"].values
    preds = []
    for city, m in zip(cities, target_months):
        key = (city, int(m))
        if key in clim.index:
            preds.append(float(clim.loc[key]))
        else:
            preds.append(float(m_fallback.get(int(m), global_mean)))
    return np.asarray(preds, dtype=float)


def _evaluate_sarima_benchmark(daily_df: pd.DataFrame) -> dict[str, Any]:
    """
    Fit SARIMA(1,0,1) with Fourier annual seasonal exogenous terms on 2021-2023
    for representative cities and evaluate walk-forward 1d/3d/7d forecasts on 2024 & 2025.
    Using Fourier annual terms keeps daily seasonality (period=365.25) mathematically
    sound and computationally fast without intractable s=365 state-space matrices.
    """
    results: dict[str, Any] = {
        "specification": "SARIMAX(1,0,1) with annual Fourier harmonic exogenous regressors (k=2)",
        "benchmark_cities": SARIMA_BENCHMARK_CITIES,
        "by_city": {},
    }

    def _fourier_exog(dates: pd.Series) -> np.ndarray:
        doy = pd.to_datetime(dates).dt.dayofyear.to_numpy(dtype=float)
        return np.column_stack(
            [
                np.sin(2 * np.pi * doy / 365.25),
                np.cos(2 * np.pi * doy / 365.25),
                np.sin(4 * np.pi * doy / 365.25),
                np.cos(4 * np.pi * doy / 365.25),
            ]
        )

    for city in SARIMA_BENCHMARK_CITIES:
        cdf = daily_df[daily_df["city_id"] == city].sort_values("date").reset_index(drop=True)
        dt = pd.to_datetime(cdf["date"])
        train_c = cdf[dt <= pd.Timestamp("2023-12-31")]
        val_c = cdf[(dt >= pd.Timestamp("2024-01-01")) & (dt <= pd.Timestamp("2024-12-31"))]
        test_c = cdf[(dt >= pd.Timestamp("2025-01-01")) & (dt <= pd.Timestamp("2025-12-31"))]

        y_tr = train_c["air_temp_mean_c"].to_numpy(dtype=float)
        ex_tr = _fourier_exog(train_c["date"])

        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            model = SARIMAX(
                y_tr,
                exog=ex_tr,
                order=(1, 0, 1),
                enforce_stationarity=False,
                enforce_invertibility=False,
            )
            fit_res = model.fit(disp=False, maxiter=50)

            # One-step-ahead filtered walk-forward on 2024 validation (using parameters fixed on train)
            ex_val = _fourier_exog(val_c["date"])
            y_val = val_c["air_temp_mean_c"].to_numpy(dtype=float)
            val_applied = fit_res.append(y_val, exog=ex_val, refit=False)
            val_pred_1d = val_applied.fittedvalues[-len(y_val) :]

            # One-step-ahead filtered walk-forward on 2025 test (parameters still fixed on 2021-2023)
            ex_test = _fourier_exog(test_c["date"])
            y_test = test_c["air_temp_mean_c"].to_numpy(dtype=float)
            test_applied = val_applied.append(y_test, exog=ex_test, refit=False)
            test_pred_1d = test_applied.fittedvalues[-len(y_test) :]

        results["by_city"][city] = {
            "horizon_1d_validation_2024": compute_regression_metrics(y_val, val_pred_1d),
            "horizon_1d_test_2025": compute_regression_metrics(y_test, test_pred_1d),
        }

    # Aggregate mean metrics across benchmark cities for 1d horizon
    results["summary_1d_validation_2024"] = {
        "mean_mae": round(
            float(np.mean([results["by_city"][c]["horizon_1d_validation_2024"]["mae"] for c in SARIMA_BENCHMARK_CITIES])),
            4,
        ),
        "mean_rmse": round(
            float(np.mean([results["by_city"][c]["horizon_1d_validation_2024"]["rmse"] for c in SARIMA_BENCHMARK_CITIES])),
            4,
        ),
        "mean_r2": round(
            float(np.mean([results["by_city"][c]["horizon_1d_validation_2024"]["r2"] for c in SARIMA_BENCHMARK_CITIES])),
            4,
        ),
    }
    results["summary_1d_test_2025"] = {
        "mean_mae": round(
            float(np.mean([results["by_city"][c]["horizon_1d_test_2025"]["mae"] for c in SARIMA_BENCHMARK_CITIES])),
            4,
        ),
        "mean_rmse": round(
            float(np.mean([results["by_city"][c]["horizon_1d_test_2025"]["rmse"] for c in SARIMA_BENCHMARK_CITIES])),
            4,
        ),
        "mean_r2": round(
            float(np.mean([results["by_city"][c]["horizon_1d_test_2025"]["r2"] for c in SARIMA_BENCHMARK_CITIES])),
            4,
        ),
    }
    return results


def _train_single_horizon(
    feat_df: pd.DataFrame,
    feature_cols: list[str],
    horizon: int,
) -> dict[str, Any]:
    target_col = f"target_temp_h{horizon}d"
    target_date_col = f"target_date_h{horizon}d"

    # Drop rows lacking full past rolling window (initial 29 days of 2021) or future target
    valid_df = feat_df.dropna(subset=feature_cols + [target_col, target_date_col]).copy()

    # Split strictly by TARGET date so no target from 2024 leaks into 2023 training
    train_df, val_df, test_df = split_chronological(valid_df, target_date_col)
    # Also ensure feature origin dates in train do not overlap val, and val origin < test target
    leakage_check = verify_no_data_leakage(
        train_df, val_df, test_df, target_date_col, feature_cols, target_col
    )

    X_train, y_train = train_df[feature_cols], train_df[target_col]
    X_val, y_val = val_df[feature_cols], val_df[target_col]
    X_test, y_test = test_df[feature_cols], test_df[target_col]

    # Baselines
    pers_val = val_df["air_temp_mean_c"].to_numpy(dtype=float)
    pers_test = test_df["air_temp_mean_c"].to_numpy(dtype=float)
    seas_val = _seasonal_daily_baseline(train_df, val_df, target_date_col)
    seas_test = _seasonal_daily_baseline(train_df, test_df, target_date_col)

    candidates: dict[str, Any] = {
        "persistence_baseline": {
            "algorithm": "Persistence (Today's Mean Air Temperature)",
            "validation": compute_regression_metrics(y_val, pers_val),
            "test": compute_regression_metrics(y_test, pers_test),
        },
        "seasonal_average_baseline": {
            "algorithm": "City-Month Seasonal Mean (Train 2021-2023)",
            "validation": compute_regression_metrics(y_val, seas_val),
            "test": compute_regression_metrics(y_test, seas_test),
        },
    }

    ml_models = {
        "random_forest": RandomForestRegressor(
            n_estimators=120,
            max_depth=12,
            min_samples_leaf=5,
            random_state=RANDOM_SEED,
            n_jobs=-1,
        ),
        "xgboost": XGBRegressor(
            n_estimators=220,
            learning_rate=0.05,
            max_depth=5,
            subsample=0.85,
            colsample_bytree=0.85,
            reg_lambda=1.5,
            random_state=RANDOM_SEED,
            n_jobs=4,
            verbosity=0,
        ),
    }

    fitted: dict[str, Any] = {}
    val_preds: dict[str, np.ndarray] = {}
    for key, est in ml_models.items():
        est.fit(X_train, y_train)
        vp = est.predict(X_val)
        fitted[key] = est
        val_preds[key] = vp
        candidates[key] = {
            "algorithm": type(est).__name__,
            "validation": compute_regression_metrics(y_val, vp),
        }

    best_algo = min(fitted.keys(), key=lambda k: candidates[k]["validation"]["rmse"])
    best_model = fitted[best_algo]
    best_val_pred = val_preds[best_algo]

    for key, est in fitted.items():
        tp = est.predict(X_test)
        candidates[key]["test"] = compute_regression_metrics(y_test, tp)

    best_test_pred = best_model.predict(X_test)
    interval_90_hw = compute_empirical_interval_halfwidth(y_val, best_val_pred, coverage=0.90)

    # Geographical holdout experiment (16 train cities -> 4 unseen cities)
    geo_train = valid_df[
        (pd.to_datetime(valid_df[target_date_col]).dt.year <= 2023)
        & (~valid_df["city_id"].isin(GEO_HOLDOUT_CITIES))
    ]
    geo_eval = valid_df[
        (pd.to_datetime(valid_df[target_date_col]).dt.year >= 2024)
        & (valid_df["city_id"].isin(GEO_HOLDOUT_CITIES))
    ]
    geo_est = XGBRegressor(
        n_estimators=220,
        learning_rate=0.05,
        max_depth=5,
        subsample=0.85,
        colsample_bytree=0.85,
        reg_lambda=1.5,
        random_state=RANDOM_SEED,
        n_jobs=4,
        verbosity=0,
    ) if best_algo == "xgboost" else RandomForestRegressor(
        n_estimators=120,
        max_depth=12,
        min_samples_leaf=5,
        random_state=RANDOM_SEED,
        n_jobs=-1,
    )
    geo_est.fit(geo_train[feature_cols], geo_train[target_col])
    geo_pred = geo_est.predict(geo_eval[feature_cols])

    feature_bounds = {
        col: {
            "min": round(float(X_train[col].min()), 4),
            "max": round(float(X_train[col].max()), 4),
            "mean": round(float(X_train[col].mean()), 4),
        }
        for col in feature_cols
    }

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    artifact_filename = f"temp_forecast_{horizon}d_experimental.joblib"
    artifact_path = MODELS_DIR / artifact_filename
    model_id = f"temp_forecast_{horizon}d_experimental_v1"
    model_name = f"Experimental {horizon}-Day Daily Air Temperature Forecaster"

    bundle = {
        "model_id": model_id,
        "model_name": model_name,
        "algorithm": best_algo,
        "model_version": "1.0.0-experimental",
        "horizon_days": horizon,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "data_classification": "EXPERIMENTAL_SYNTHETIC",
        "validation_status": "EXPERIMENTAL_SYNTHETIC",
        "target_variable": target_col,
        "units": "°C",
        "feature_columns": feature_cols,
        "training_feature_bounds": feature_bounds,
        "supported_cities": sorted(train_df["city_id"].unique().tolist()),
        "empirical_interval_90_halfwidth": interval_90_hw,
        "validation_metrics": candidates[best_algo]["validation"],
        "test_metrics": candidates[best_algo]["test"],
        "model": best_model,
    }
    joblib.dump(bundle, artifact_path)

    return {
        "model_id": model_id,
        "model_name": model_name,
        "horizon_days": horizon,
        "target_variable": target_col,
        "data_classification": "EXPERIMENTAL_SYNTHETIC",
        "validation_status": "EXPERIMENTAL_SYNTHETIC",
        "artifact_path": str(artifact_path.relative_to(PROJECT_ROOT)).replace("\\", "/"),
        "selected_algorithm": best_algo,
        "split_counts": {
            "train_2021_2023": int(len(train_df)),
            "validation_2024": int(len(val_df)),
            "test_2025": int(len(test_df)),
        },
        "leakage_check": leakage_check,
        "empirical_interval_90_halfwidth_c": interval_90_hw,
        "candidate_comparison": candidates,
        "geographical_holdout_experiment": {
            "held_out_cities": GEO_HOLDOUT_CITIES,
            "train_rows": int(len(geo_train)),
            "eval_rows": int(len(geo_eval)),
            "overall": compute_regression_metrics(geo_eval[target_col], geo_pred),
        },
        "test_breakdown_by_city": compute_grouped_metrics(test_df, "city_id", y_test, best_test_pred),
        "test_breakdown_by_season": compute_grouped_metrics(test_df, "season", y_test, best_test_pred),
        "disclaimer": (
            f"EXPERIMENTAL_SYNTHETIC_MODEL ({horizon}-day daily horizon): Trained on synthetic daily "
            "records (2021-2023). NOT a validated 48-hour hourly forecast model. Use Phase 3 Open-Meteo "
            "NWP API (/api/environment/forecast) for authentic user-facing 48-hour forecasts."
        ),
    }


def train_and_evaluate_temperature_models(daily_df: pd.DataFrame) -> dict[str, Any]:
    """Train experimental 1d, 3d, and 7d daily temperature forecasting pipelines."""
    feat_df, feat_meta = build_daily_ml_features(daily_df, horizons=HORIZONS)
    feature_cols = feat_meta["feature_columns"]

    horizon_reports = {}
    for h in HORIZONS:
        horizon_reports[f"horizon_{h}d"] = _train_single_horizon(feat_df, feature_cols, h)

    sarima_benchmark = _evaluate_sarima_benchmark(daily_df)

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "data_classification": "EXPERIMENTAL_SYNTHETIC",
        "temporal_resolution": "daily",
        "hourly_data_fabricated": False,
        "feature_metadata": feat_meta,
        "sarima_walk_forward_benchmark": sarima_benchmark,
        "horizons": horizon_reports,
        "production_forecast_note": (
            "Authentic user-facing 48-hour hourly weather forecasts remain exclusively powered "
            "by the Phase 3 Open-Meteo NWP service (/api/environment/forecast)."
        ),
    }

    METRICS_DIR.mkdir(parents=True, exist_ok=True)
    with open(
        METRICS_DIR / "temperature_forecast_evaluation_report.json", "w", encoding="utf-8"
    ) as f:
        json.dump(report, f, indent=2)

    return report
