"""
Heat Shield India — Phase 5 Model 1: Experimental Land Surface Temperature (LST) Estimation.

Trains and evaluates experimental daytime (`lst_day_mean_c`) and nighttime (`lst_night_mean_c`)
monthly LST estimation models using strictly chronological splits:
  - Train:      2021-01-01 to 2023-12-31
  - Validation: 2024-01-01 to 2024-12-31
  - Test:       2025-01-01 to 2025-12-31 (isolated from model selection)

Compares:
  1. Seasonal Climatology Baseline (city + month mean fit on train)
  2. Linear Regression (StandardScaler + Ridge/LinearRegression)
  3. Random Forest Regressor
  4. Gradient Boosting Regressor
  5. XGBoost Regressor

Also performs:
  - Expanding-window temporal cross-validation (2021 -> 2022, 2021-2022 -> 2023)
  - Geographical holdout experiment (4 held-out cities across climate zones)

STRICT GOVERNANCE:
  All models trained here are labeled EXPERIMENTAL_SYNTHETIC. They learn synthetic
  generator relationships and MUST NOT be represented as real satellite observations
  or deployed for public-facing current LST estimates without authentic validation.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBRegressor

from pipeline.evaluation.metrics import (
    compute_empirical_interval_halfwidth,
    compute_grouped_metrics,
    compute_regression_metrics,
)
from pipeline.feature_engineering.features import (
    build_monthly_ml_features,
    split_chronological,
    verify_no_data_leakage,
)

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = PROJECT_ROOT / "pipeline" / "models"
METRICS_DIR = PROJECT_ROOT / "output" / "model_metrics"
RANDOM_SEED = 42
GEO_HOLDOUT_CITIES = ["jaipur", "kochi", "guwahati", "chandigarh"]


def _build_candidates() -> dict[str, Any]:
    return {
        "linear_regression": Pipeline(
            [
                ("scaler", StandardScaler()),
                ("regressor", LinearRegression()),
            ]
        ),
        "random_forest": RandomForestRegressor(
            n_estimators=200,
            max_depth=10,
            min_samples_leaf=2,
            random_state=RANDOM_SEED,
            n_jobs=-1,
        ),
        "gradient_boosting": GradientBoostingRegressor(
            n_estimators=200,
            learning_rate=0.05,
            max_depth=4,
            subsample=0.85,
            random_state=RANDOM_SEED,
        ),
        "xgboost": XGBRegressor(
            n_estimators=250,
            learning_rate=0.05,
            max_depth=4,
            subsample=0.85,
            colsample_bytree=0.85,
            reg_lambda=1.0,
            random_state=RANDOM_SEED,
            n_jobs=4,
            verbosity=0,
        ),
    }


def _seasonal_climatology_predict(
    train_df: pd.DataFrame, eval_df: pd.DataFrame, target_col: str
) -> np.ndarray:
    city_month = train_df.groupby(["city_id", "month"])[target_col].mean()
    month_fallback = train_df.groupby("month")[target_col].mean().to_dict()
    global_fallback = float(train_df[target_col].mean())

    preds = []
    for _, row in eval_df.iterrows():
        key = (row["city_id"], row["month"])
        if key in city_month.index:
            preds.append(float(city_month.loc[key]))
        else:
            preds.append(float(month_fallback.get(row["month"], global_fallback)))
    return np.asarray(preds, dtype=float)


def _train_single_lst_target(
    feat_df: pd.DataFrame,
    feature_cols: list[str],
    target_col: str,
    model_id: str,
    model_name: str,
    artifact_filename: str,
) -> dict[str, Any]:
    train_df, val_df, test_df = split_chronological(feat_df, "month_start")
    leakage_check = verify_no_data_leakage(
        train_df, val_df, test_df, "month_start", feature_cols, target_col
    )

    X_train, y_train = train_df[feature_cols], train_df[target_col]
    X_val, y_val = val_df[feature_cols], val_df[target_col]
    X_test, y_test = test_df[feature_cols], test_df[target_col]

    # 1. Seasonal Climatology Baseline
    clim_val_pred = _seasonal_climatology_predict(train_df, val_df, target_col)
    clim_test_pred = _seasonal_climatology_predict(train_df, test_df, target_col)

    candidate_results: dict[str, Any] = {
        "seasonal_climatology_baseline": {
            "algorithm": "City-Month Seasonal Mean (Train 2021-2023)",
            "validation": compute_regression_metrics(y_val, clim_val_pred),
            "test": compute_regression_metrics(y_test, clim_test_pred),
        }
    }

    # 2. ML Algorithms
    fitted_models: dict[str, Any] = {}
    val_predictions: dict[str, np.ndarray] = {}
    for algo_key, estimator in _build_candidates().items():
        estimator.fit(X_train, y_train)
        v_pred = estimator.predict(X_val)
        fitted_models[algo_key] = estimator
        val_predictions[algo_key] = v_pred
        candidate_results[algo_key] = {
            "algorithm": type(estimator).__name__
            if not isinstance(estimator, Pipeline)
            else "StandardScaler + LinearRegression",
            "validation": compute_regression_metrics(y_val, v_pred),
        }

    # Select best ML model strictly using validation RMSE (test remains isolated!)
    ml_keys = list(fitted_models.keys())
    best_algo = min(ml_keys, key=lambda k: candidate_results[k]["validation"]["rmse"])
    best_model = fitted_models[best_algo]
    best_val_pred = val_predictions[best_algo]

    # Evaluate all ML models on test AFTER selection for transparent comparison reporting
    for algo_key, estimator in fitted_models.items():
        t_pred = estimator.predict(X_test)
        candidate_results[algo_key]["test"] = compute_regression_metrics(y_test, t_pred)

    best_test_pred = best_model.predict(X_test)
    best_val_metrics = candidate_results[best_algo]["validation"]
    best_test_metrics = candidate_results[best_algo]["test"]
    interval_90_hw = compute_empirical_interval_halfwidth(y_val, best_val_pred, coverage=0.90)

    # Expanding-window temporal CV inside training years (2021 -> 2022, 2021-2022 -> 2023)
    expanding_cv = []
    for val_year in (2022, 2023):
        tr_sub = train_df[train_df["year"] < val_year]
        va_sub = train_df[train_df["year"] == val_year]
        cv_est = _build_candidates()[best_algo]
        cv_est.fit(tr_sub[feature_cols], tr_sub[target_col])
        cv_pred = cv_est.predict(va_sub[feature_cols])
        expanding_cv.append(
            {
                "train_years": sorted(tr_sub["year"].unique().tolist()),
                "val_year": int(val_year),
                "metrics": compute_regression_metrics(va_sub[target_col], cv_pred),
            }
        )

    # Geographical holdout experiment (train on 16 cities 2021-2023, evaluate on 4 unseen cities 2024-2025)
    geo_train = feat_df[
        (feat_df["year"] <= 2023) & (~feat_df["city_id"].isin(GEO_HOLDOUT_CITIES))
    ]
    geo_eval = feat_df[
        (feat_df["year"] >= 2024) & (feat_df["city_id"].isin(GEO_HOLDOUT_CITIES))
    ]
    geo_est = _build_candidates()[best_algo]
    geo_est.fit(geo_train[feature_cols], geo_train[target_col])
    geo_pred = geo_est.predict(geo_eval[feature_cols])
    geo_metrics = compute_regression_metrics(geo_eval[target_col], geo_pred)
    geo_by_city = compute_grouped_metrics(geo_eval, "city_id", geo_eval[target_col], geo_pred)

    # Grouped breakdowns on isolated 2025 test set
    test_by_city = compute_grouped_metrics(test_df, "city_id", y_test, best_test_pred)
    test_by_season = compute_grouped_metrics(test_df, "season", y_test, best_test_pred)

    # Training feature bounds for OOD detection at inference time
    feature_bounds = {
        col: {
            "min": round(float(X_train[col].min()), 4),
            "max": round(float(X_train[col].max()), 4),
            "mean": round(float(X_train[col].mean()), 4),
        }
        for col in feature_cols
    }

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    artifact_path = MODELS_DIR / artifact_filename
    bundle = {
        "model_id": model_id,
        "model_name": model_name,
        "algorithm": best_algo,
        "model_version": "1.0.0-experimental",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "data_classification": "EXPERIMENTAL_SYNTHETIC",
        "validation_status": "EXPERIMENTAL_SYNTHETIC",
        "target_variable": target_col,
        "units": "°C",
        "feature_columns": feature_cols,
        "training_feature_bounds": feature_bounds,
        "supported_cities": sorted(train_df["city_id"].unique().tolist()),
        "empirical_interval_90_halfwidth": interval_90_hw,
        "validation_metrics": best_val_metrics,
        "test_metrics": best_test_metrics,
        "model": best_model,
    }
    joblib.dump(bundle, artifact_path)

    return {
        "model_id": model_id,
        "model_name": model_name,
        "target_variable": target_col,
        "data_classification": "EXPERIMENTAL_SYNTHETIC",
        "validation_status": "EXPERIMENTAL_SYNTHETIC",
        "artifact_path": str(artifact_path.relative_to(PROJECT_ROOT)).replace("\\", "/"),
        "selected_algorithm": best_algo,
        "selection_criterion": "Lowest validation RMSE on 2024 chronological split",
        "split_counts": {
            "train_2021_2023": int(len(train_df)),
            "validation_2024": int(len(val_df)),
            "test_2025": int(len(test_df)),
        },
        "leakage_check": leakage_check,
        "empirical_interval_90_halfwidth_c": interval_90_hw,
        "candidate_comparison": candidate_results,
        "expanding_window_cv": expanding_cv,
        "geographical_holdout_experiment": {
            "held_out_cities": GEO_HOLDOUT_CITIES,
            "train_rows": int(len(geo_train)),
            "eval_rows": int(len(geo_eval)),
            "overall": geo_metrics,
            "by_city": geo_by_city,
        },
        "test_breakdown_by_city": test_by_city,
        "test_breakdown_by_season": test_by_season,
        "disclaimer": (
            "EXPERIMENTAL_SYNTHETIC_MODEL: Metrics reflect fit to the synthetic Weather Data "
            "generator (2021-2025) and do NOT establish real-world satellite LST accuracy."
        ),
    }


def train_and_evaluate_lst_models(monthly_df: pd.DataFrame) -> dict[str, Any]:
    """Train both daytime and nighttime experimental monthly LST models."""
    feat_df, feat_meta = build_monthly_ml_features(monthly_df)
    feature_cols = feat_meta["feature_columns"]

    day_report = _train_single_lst_target(
        feat_df=feat_df,
        feature_cols=feature_cols,
        target_col="lst_day_mean_c",
        model_id="lst_day_experimental_v1",
        model_name="Experimental Monthly Daytime LST Estimator",
        artifact_filename="lst_day_experimental.joblib",
    )

    night_report = _train_single_lst_target(
        feat_df=feat_df,
        feature_cols=feature_cols,
        target_col="lst_night_mean_c",
        model_id="lst_night_experimental_v1",
        model_name="Experimental Monthly Nighttime LST Estimator",
        artifact_filename="lst_night_experimental.joblib",
    )

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "data_classification": "EXPERIMENTAL_SYNTHETIC",
        "feature_metadata": feat_meta,
        "models": {
            "lst_day": day_report,
            "lst_night": night_report,
        },
    }

    METRICS_DIR.mkdir(parents=True, exist_ok=True)
    with open(METRICS_DIR / "lst_evaluation_report.json", "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    return report
