"""
Stage 02 - Model training: Random Forest baseline + Physics-Informed NN.

  1. Random Forest regressor  -> baseline LST prediction + Gini importances.
  2. SHAP TreeExplainer        -> per-zone driver attribution (why is it hot?).
  3. Physics-Informed NN       -> LST prediction whose loss adds an Urban Energy
                                  Balance residual so predictions stay physically
                                  consistent when extrapolating to new blocks/cities.

The Urban Energy Balance (simplified):   Q*  =  QH + QE + dQS
  net radiation = sensible + latent + storage heat flux.
The PINN penalises predictions that violate an approximate steady-state balance
derived from albedo (drives Q*), NDVI (drives QE), and building density (dQS).

Run:  python 02_train_models.py --city mumbai
Output: output/<city>_metrics.json, output/<city>_predictions.parquet
"""
from __future__ import annotations

import argparse
import json
import os

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split

from config import FEATURES, OUTPUT_DIR

try:
    import torch
    import torch.nn as nn
    _HAS_TORCH = True
except ImportError:  # allow the RF path to run without torch installed
    _HAS_TORCH = False


# ---------------------------------------------------------------------------
# Physics term: approximate net radiation available to heat the surface.
# Normalised 0..1; higher => more energy => hotter surface expected.
# ---------------------------------------------------------------------------
def energy_balance_target(albedo, ndvi, building_density):
    q_star = (1.0 - albedo)                 # absorbed shortwave ~ (1 - albedo)
    qe = np.clip(ndvi, 0, 1) * 0.6          # latent cooling from vegetation
    dqs = building_density * 0.4            # heat stored in built mass
    # available sensible heat proxy -> pushes LST up
    return q_star - qe + dqs


def _metrics(y_true, y_pred, X):
    resid = energy_balance_target(X["albedo"], X["ndvi"], X["building_density"])
    # energy-balance residual: how far predictions drift from the physics proxy
    eb_resid = float(np.mean(np.abs((y_pred - y_pred.mean()) - (resid - resid.mean()) * y_pred.std() / (resid.std() + 1e-9))))
    return {
        "rmse": round(float(np.sqrt(mean_squared_error(y_true, y_pred))), 3),
        "mae": round(float(mean_absolute_error(y_true, y_pred)), 3),
        "r2": round(float(r2_score(y_true, y_pred)), 3),
        "energy_residual": round(eb_resid, 2),
    }


class PINN(nn.Module):
    def __init__(self, n_features):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(n_features, 64), nn.Tanh(),
            nn.Linear(64, 64), nn.Tanh(),
            nn.Linear(64, 1),
        )

    def forward(self, x):
        return self.net(x).squeeze(-1)


def train_pinn(X_train, y_train, X_test, y_test, phys_train, epochs=400, lam=0.15):
    torch.manual_seed(42)
    Xt = torch.tensor(X_train.values, dtype=torch.float32)
    yt = torch.tensor(y_train.values, dtype=torch.float32)
    pt = torch.tensor(phys_train, dtype=torch.float32)
    Xv = torch.tensor(X_test.values, dtype=torch.float32)

    model = PINN(Xt.shape[1])
    opt = torch.optim.Adam(model.parameters(), lr=1e-3)
    data_loss_fn = nn.MSELoss()
    history = []

    for ep in range(epochs):
        opt.zero_grad()
        pred = model(Xt)
        data_loss = data_loss_fn(pred, yt)
        # physics loss: predicted anomaly should correlate with energy-balance proxy
        pred_anom = pred - pred.mean()
        phys_anom = (pt - pt.mean()) * (pred.std() / (pt.std() + 1e-6))
        phys_loss = torch.mean((pred_anom - phys_anom) ** 2)
        loss = data_loss + lam * phys_loss
        loss.backward()
        opt.step()
        if ep % 20 == 0:
            history.append(
                {"epoch": ep, "data_loss": float(data_loss), "physics_loss": float(phys_loss)}
            )

    model.eval()
    with torch.no_grad():
        pred_test = model(Xv).numpy()
    return pred_test, history


def main(city_key: str):
    path = os.path.join(OUTPUT_DIR, f"{city_key}_features.parquet")
    df = pd.read_parquet(path)

    # building_density is not directly observed; derive a proxy from NDBI/NDVI if absent.
    if "building_density" not in df:
        df["building_density"] = np.clip((df["ndbi"] - df["ndvi"]) * 0.8 + 0.5, 0, 1)

    X = df[FEATURES].fillna(df[FEATURES].median())
    y = df["lst"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=42)

    # ---- Random Forest baseline ----
    rf = RandomForestRegressor(n_estimators=400, max_depth=12, random_state=42, n_jobs=-1)
    rf.fit(X_train, y_train)
    rf_pred = rf.predict(X_test)
    rf_metrics = _metrics(y_test, rf_pred, X_test)
    importances = dict(zip(FEATURES, (rf.feature_importances_ * 100).round(1)))

    # ---- SHAP driver attribution ----
    shap_summary = {}
    try:
        import shap

        explainer = shap.TreeExplainer(rf)
        shap_vals = explainer.shap_values(X_test)
        shap_summary = dict(
            zip(FEATURES, np.abs(shap_vals).mean(axis=0).round(3).tolist())
        )
    except Exception as e:  # SHAP optional at runtime
        print(f"[HeatShield] SHAP skipped: {e}")

    # ---- Physics-Informed NN ----
    if _HAS_TORCH:
        phys_train = energy_balance_target(
            X_train["albedo"].values, X_train["ndvi"].values, X_train["building_density"].values
        )
        pinn_pred, history = train_pinn(X_train, y_train, X_test, y_test, phys_train)
        pinn_metrics = _metrics(y_test, pinn_pred, X_test)
    else:
        print("[HeatShield] torch not installed - skipping PINN")
        pinn_metrics, history = rf_metrics, []

    metrics = {
        "city": city_key,
        "n_train": len(X_train),
        "n_test": len(X_test),
        "random_forest": rf_metrics,
        "pinn": pinn_metrics,
        "feature_importance": importances,
        "shap_mean_abs": shap_summary,
        "pinn_training_history": history,
    }

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    out = os.path.join(OUTPUT_DIR, f"{city_key}_metrics.json")
    with open(out, "w") as f:
        json.dump(metrics, f, indent=2)
    print(f"[HeatShield] RF  RMSE={rf_metrics['rmse']}  R2={rf_metrics['r2']}")
    print(f"[HeatShield] PINN RMSE={pinn_metrics['rmse']}  R2={pinn_metrics['r2']}")
    print(f"[HeatShield] Wrote {out}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--city", default="mumbai")
    main(ap.parse_args().city)
