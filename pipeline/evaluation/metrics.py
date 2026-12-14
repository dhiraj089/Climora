"""
Heat Shield India — Phase 5 Standardized Regression Evaluation Metrics.

Computes MAE, RMSE, R2, Mean Bias, residual distribution quantiles,
empirical conformal prediction intervals, and grouped breakdowns
by city and meteorological season.
"""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score


def compute_regression_metrics(
    y_true: np.ndarray | pd.Series, y_pred: np.ndarray | pd.Series
) -> dict[str, Any]:
    yt = np.asarray(y_true, dtype=float)
    yp = np.asarray(y_pred, dtype=float)
    residuals = yp - yt  # positive = overprediction
    abs_err = np.abs(residuals)

    mae = float(mean_absolute_error(yt, yp))
    rmse = float(np.sqrt(mean_squared_error(yt, yp)))
    r2 = float(r2_score(yt, yp))
    mean_bias = float(np.mean(residuals))

    return {
        "n_samples": int(len(yt)),
        "mae": round(mae, 4),
        "rmse": round(rmse, 4),
        "r2": round(r2, 4),
        "mean_bias": round(mean_bias, 4),
        "residuals": {
            "std": round(float(np.std(residuals)), 4),
            "p05": round(float(np.percentile(residuals, 5)), 4),
            "p25": round(float(np.percentile(residuals, 25)), 4),
            "median": round(float(np.median(residuals)), 4),
            "p75": round(float(np.percentile(residuals, 75)), 4),
            "p95": round(float(np.percentile(residuals, 95)), 4),
            "abs_p90": round(float(np.percentile(abs_err, 90)), 4),
            "max_abs": round(float(np.max(abs_err)), 4),
        },
    }


def compute_empirical_interval_halfwidth(
    y_true: np.ndarray | pd.Series,
    y_pred: np.ndarray | pd.Series,
    coverage: float = 0.90,
) -> float:
    """Split-conformal empirical absolute residual quantile on validation set."""
    yt = np.asarray(y_true, dtype=float)
    yp = np.asarray(y_pred, dtype=float)
    abs_err = np.abs(yp - yt)
    n = len(abs_err)
    if n == 0:
        return 0.0
    q_level = min(1.0, np.ceil((n + 1) * coverage) / n)
    return round(float(np.quantile(abs_err, q_level)), 4)


def compute_grouped_metrics(
    df: pd.DataFrame,
    group_col: str,
    y_true: np.ndarray | pd.Series,
    y_pred: np.ndarray | pd.Series,
) -> dict[str, dict[str, Any]]:
    """Compute MAE, RMSE, R2, and Mean Bias per group (e.g., city_id or season)."""
    tmp = pd.DataFrame(
        {
            "group": df[group_col].values,
            "y_true": np.asarray(y_true, dtype=float),
            "y_pred": np.asarray(y_pred, dtype=float),
        }
    )
    results: dict[str, dict[str, Any]] = {}
    for g, sub in tmp.groupby("group", sort=True):
        m = compute_regression_metrics(sub["y_true"], sub["y_pred"])
        results[str(g)] = {
            "n_samples": m["n_samples"],
            "mae": m["mae"],
            "rmse": m["rmse"],
            "r2": m["r2"],
            "mean_bias": m["mean_bias"],
        }
    return results
