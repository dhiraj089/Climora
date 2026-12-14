"""
Heat Shield India — Phase 5 SHAP Model Explainability Engine.

Generates genuine SHAP explanations for the selected trained experimental models:
  - Uses the correct model-specific explainer:
      * `shap.TreeExplainer` for tree ensembles (RandomForest, GradientBoosting, XGBoost)
      * `shap.LinearExplainer` for LinearRegression pipelines
  - Uses representative training background samples to keep runtime bounded.
  - Computes global mean |SHAP| feature importance, local per-city prediction
    explanations (positive & negative contributions), and one-at-a-time feature
    sensitivity checks.
  - Saves structured JSON outputs to `output/explanations/` and matplotlib PNG
    summary/bar plots to `output/explanations/plots/`.

STRICT GOVERNANCE:
  - Never fabricates SHAP values.
  - Explicitly labels all explanations as EXPERIMENTAL_SYNTHETIC.
  - Explicitly disclaims that SHAP feature attribution is statistical model
    explanation, NOT proof of physical or environmental causation.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import matplotlib
import numpy as np
import pandas as pd
from sklearn.pipeline import Pipeline

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import shap  # noqa: E402

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = PROJECT_ROOT / "pipeline" / "models"
EXPLANATIONS_DIR = PROJECT_ROOT / "output" / "explanations"
PLOTS_DIR = EXPLANATIONS_DIR / "plots"


def _compute_shap_for_bundle(
    bundle_path: Path,
    train_df: pd.DataFrame,
    eval_df: pd.DataFrame,
    output_stem: str,
    max_background: int = 120,
    max_eval: int = 120,
) -> dict[str, Any]:
    bundle = joblib.load(bundle_path)
    model = bundle["model"]
    feature_cols: list[str] = bundle["feature_columns"]

    X_train_all = train_df[feature_cols].dropna()
    X_eval_all = eval_df[feature_cols].dropna()

    bg_sample = X_train_all.sample(n=min(max_background, len(X_train_all)), random_state=42)
    eval_sample = X_eval_all.sample(n=min(max_eval, len(X_eval_all)), random_state=42)

    use_xgb_native_treeshap = False
    if isinstance(model, Pipeline):
        scaler = model.named_steps["scaler"]
        reg = model.named_steps["regressor"]
        bg_scaled = scaler.transform(bg_sample)
        eval_scaled = scaler.transform(eval_sample)
        explainer = shap.LinearExplainer(reg, bg_scaled)
        shap_values = np.asarray(explainer.shap_values(eval_scaled), dtype=float)
        base_value = float(np.asarray(explainer.expected_value).reshape(-1)[0])
        explainer_type = "shap.LinearExplainer"
    else:
        try:
            explainer = shap.TreeExplainer(model)
            shap_values = np.asarray(explainer.shap_values(eval_sample), dtype=float)
            ev = np.asarray(explainer.expected_value).reshape(-1)
            base_value = float(ev[0])
            explainer_type = "shap.TreeExplainer"
        except Exception:
            # XGBoost 3.x serializes base_score as bracketed vector string;
            # use XGBoost's native exact TreeSHAP (`pred_contribs=True`).
            import xgboost as xgb

            booster = model.get_booster()
            contribs = booster.predict(xgb.DMatrix(eval_sample), pred_contribs=True)
            shap_values = np.asarray(contribs[:, :-1], dtype=float)
            base_value = float(contribs[0, -1])
            explainer_type = "XGBoost Native Exact TreeSHAP (pred_contribs=True)"
            use_xgb_native_treeshap = True

    # Global feature importance
    mean_abs = np.abs(shap_values).mean(axis=0)
    mean_signed = shap_values.mean(axis=0)
    total_abs = float(mean_abs.sum()) or 1.0

    global_importance = []
    for idx, col in enumerate(feature_cols):
        global_importance.append(
            {
                "feature": col,
                "mean_abs_shap": round(float(mean_abs[idx]), 4),
                "mean_signed_shap": round(float(mean_signed[idx]), 4),
                "relative_importance_pct": round(float(mean_abs[idx] / total_abs * 100.0), 2),
            }
        )
    global_importance.sort(key=lambda r: r["mean_abs_shap"], reverse=True)

    # Local explanations: one latest eval row per representative city (up to 10 cities)
    local_explanations: list[dict[str, Any]] = []
    latest_per_city = (
        eval_df.dropna(subset=feature_cols)
        .groupby("city_id", sort=True)
        .tail(1)
        .head(10)
    )
    if not latest_per_city.empty:
        X_local = latest_per_city[feature_cols]
        preds_local = model.predict(X_local)
        if isinstance(model, Pipeline):
            local_sv = np.asarray(
                explainer.shap_values(model.named_steps["scaler"].transform(X_local)),
                dtype=float,
            )
        elif use_xgb_native_treeshap:
            import xgboost as xgb

            local_contribs = model.get_booster().predict(xgb.DMatrix(X_local), pred_contribs=True)
            local_sv = np.asarray(local_contribs[:, :-1], dtype=float)
        else:
            local_sv = np.asarray(explainer.shap_values(X_local), dtype=float)

        for i, (_, row) in enumerate(latest_per_city.iterrows()):
            contribs = [
                {
                    "feature": col,
                    "feature_value": round(float(row[col]), 4),
                    "shap_contribution": round(float(local_sv[i, j]), 4),
                    "direction": "positive" if local_sv[i, j] >= 0 else "negative",
                }
                for j, col in enumerate(feature_cols)
            ]
            contribs.sort(key=lambda c: abs(c["shap_contribution"]), reverse=True)
            local_explanations.append(
                {
                    "city_id": str(row["city_id"]),
                    "city": str(row.get("city", row["city_id"])),
                    "reference_date": str(row.get("month_start", row.get("date", ""))),
                    "base_value": round(base_value, 4),
                    "predicted_value": round(float(preds_local[i]), 4),
                    "top_positive_drivers": [c for c in contribs if c["shap_contribution"] > 0][:5],
                    "top_negative_drivers": [c for c in contribs if c["shap_contribution"] < 0][:5],
                    "top_contributions": contribs[:8],
                }
            )

    # One-at-a-time model sensitivity check (+1 SD perturbation on top 6 features)
    sensitivity: list[dict[str, Any]] = []
    baseline_pred = float(model.predict(eval_sample).mean())
    for item in global_importance[:6]:
        col = item["feature"]
        std = float(X_train_all[col].std())
        if std <= 0:
            continue
        perturbed = eval_sample.copy()
        perturbed[col] = perturbed[col] + std
        delta = float(model.predict(perturbed).mean()) - baseline_pred
        sensitivity.append(
            {
                "feature": col,
                "perturbation": f"+1 SD ({round(std, 4)})",
                "mean_prediction_delta": round(delta, 4),
                "units": bundle.get("units", "°C"),
                "interpretation_note": "Statistical model sensitivity only; NOT proof of physical causation.",
            }
        )

    # Generate matplotlib plots (bar + beeswarm summary)
    PLOTS_DIR.mkdir(parents=True, exist_ok=True)
    bar_plot_path = PLOTS_DIR / f"{output_stem}_shap_bar.png"
    summary_plot_path = PLOTS_DIR / f"{output_stem}_shap_summary.png"

    top10 = global_importance[:10][::-1]
    fig, ax = plt.subplots(figsize=(8, 4.8))
    ax.barh([x["feature"] for x in top10], [x["mean_abs_shap"] for x in top10], color="#4a7c59")
    ax.set_xlabel(f"Mean |SHAP value| ({bundle.get('units', '°C')})")
    ax.set_title(f"{bundle['model_name']} — Global Feature Importance (EXPERIMENTAL_SYNTHETIC)")
    ax.grid(axis="x", alpha=0.25)
    plt.tight_layout()
    fig.savefig(bar_plot_path, dpi=140)
    plt.close(fig)

    plt.figure(figsize=(8.5, 5.2))
    shap.summary_plot(shap_values, eval_sample, max_display=10, show=False)
    plt.title(f"{bundle['model_name']} — SHAP Summary (EXPERIMENTAL_SYNTHETIC)")
    plt.tight_layout()
    plt.savefig(summary_plot_path, dpi=140, bbox_inches="tight")
    plt.close()

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "model_id": bundle["model_id"],
        "model_name": bundle["model_name"],
        "model_version": bundle["model_version"],
        "algorithm": bundle["algorithm"],
        "explainer_type": explainer_type,
        "data_classification": "EXPERIMENTAL_SYNTHETIC",
        "validation_status": "EXPERIMENTAL_SYNTHETIC",
        "background_sample_size": int(len(bg_sample)),
        "explained_sample_size": int(len(eval_sample)),
        "base_value": round(base_value, 4),
        "units": bundle.get("units", "°C"),
        "global_feature_importance": global_importance,
        "local_explanations": local_explanations,
        "model_sensitivity_analysis": sensitivity,
        "plots": {
            "bar_plot": str(bar_plot_path.relative_to(PROJECT_ROOT)).replace("\\", "/"),
            "summary_plot": str(summary_plot_path.relative_to(PROJECT_ROOT)).replace("\\", "/"),
        },
        "causal_disclaimer": (
            "SHAP attributions quantify how this EXPERIMENTAL_SYNTHETIC model weights input "
            "features on synthetic data. They do NOT establish physical or environmental causation."
        ),
    }

    EXPLANATIONS_DIR.mkdir(parents=True, exist_ok=True)
    out_json = EXPLANATIONS_DIR / f"{output_stem}_shap.json"
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)

    return payload


def generate_shap_explanations(
    monthly_feat_df: pd.DataFrame,
    daily_feat_df: pd.DataFrame,
) -> dict[str, Any]:
    """Generate SHAP explanations for LST Day, LST Night, and 1-Day Temperature Forecaster."""
    m_train = monthly_feat_df[monthly_feat_df["year"] <= 2023]
    m_test = monthly_feat_df[monthly_feat_df["year"] == 2025]

    d_train = daily_feat_df[daily_feat_df["year"] <= 2023]
    d_test = daily_feat_df[daily_feat_df["year"] == 2025]

    results = {
        "lst_day": _compute_shap_for_bundle(
            MODELS_DIR / "lst_day_experimental.joblib",
            m_train,
            m_test,
            "lst_day",
        ),
        "lst_night": _compute_shap_for_bundle(
            MODELS_DIR / "lst_night_experimental.joblib",
            m_train,
            m_test,
            "lst_night",
        ),
        "temp_forecast_1d": _compute_shap_for_bundle(
            MODELS_DIR / "temp_forecast_1d_experimental.joblib",
            d_train,
            d_test,
            "temp_forecast_1d",
        ),
    }
    return results
