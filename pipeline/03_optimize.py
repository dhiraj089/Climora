"""
Stage 03 - UTCI classification, cooling-scenario simulation & spatial optimization.

Consumes the feature table + model outputs and produces the exact `zones.json`
schema the web dashboard consumes (see lib/types.ts -> Zone and lib/real-data.ts).

  * computes a reduced UTCI and risk class (parity with lib/synthetic-data.ts)
  * simulates 4 cooling interventions per zone (parity with lib/scenarios.ts)
  * solves a budgeted allocation with scipy.optimize.linprog (LP relaxation of the
    greedy knapsack used in lib/optimization.ts) as the exact reference solver

Run:  python 03_optimize.py --city mumbai --budget-lakh 500
Output: output/<city>_zones.json   (copy to the web app's public/data/)
"""
from __future__ import annotations

import argparse
import json
import os

import numpy as np
import pandas as pd
from scipy.optimize import linprog

from config import OUTPUT_DIR, UTCI_HIGH, UTCI_MEDIUM


def compute_utci(air_temp, lst, humidity):
    radiant = 0.42 * (lst - air_temp)
    humid = 0.06 * (humidity - 50.0)
    return air_temp + radiant + humid


def classify(utci):
    if utci >= UTCI_HIGH:
        return "high"
    if utci >= UTCI_MEDIUM:
        return "medium"
    return "low"


# Intervention specs mirror lib/scenarios.ts exactly.
SPECS = {
    "greening": dict(label="Urban Greening", max_cool=4.2, cost=35),
    "cool-roofs": dict(label="Cool Roofs", max_cool=2.8, cost=18),
    "permeable": dict(label="Permeable Pavements", max_cool=1.6, cost=42),
    "water-bodies": dict(label="Water Bodies", max_cool=2.3, cost=60),
}


def clamp(x, lo=0.0, hi=1.0):
    return max(lo, min(hi, x))


def simulate(z, kind):
    s = SPECS[kind]
    if kind == "greening":
        headroom = clamp(1 - max(z["ndvi"], 0) / 0.6)
        feas = clamp(1 - z["building_density"] * 0.7)
    elif kind == "cool-roofs":
        headroom = clamp((0.22 - z["albedo"]) / 0.14) * clamp(z["building_density"])
        feas = clamp(0.5 + z["building_density"] * 0.5)
    elif kind == "permeable":
        headroom = clamp(max(z["ndbi"], 0) / 0.5)
        feas = clamp(0.8 - z["building_density"] * 0.3)
    else:  # water-bodies
        headroom = clamp(0.6 - z["building_density"] * 0.3 + max(0.1 - max(z["ndvi"], 0), 0))
        feas = clamp(0.7 - z["building_density"] * 0.4)
    delta = round(s["max_cool"] * headroom * (0.6 + 0.4 * feas), 2)
    cost = round(s["cost"] * (1.4 - 0.4 * feas), 1)
    return dict(type=kind, label=s["label"], deltaT=delta, costLakh=cost,
               feasibility=round(feas, 2), efficiency=round(delta / cost, 4) if cost else 0)


RISK_WEIGHT = {"high": 1.0, "medium": 0.6, "low": 0.25}


def optimize_lp(zones, budget_lakh, min_risk="medium"):
    """Exact LP relaxation: maximise sum(priority_i * x_i) s.t. sum(cost_i x_i) <= B."""
    order = {"low": 0, "medium": 1, "high": 2}
    elig = [z for z in zones if order[z["riskClass"]] >= order[min_risk]]
    best = []
    for z in elig:
        opts = sorted((simulate(z, k) for k in SPECS), key=lambda o: -o["efficiency"])
        best.append((z, opts[0]))

    costs = np.array([b["costLakh"] for _, b in best])
    priority = np.array(
        [b["deltaT"] * (z["population"] / 1000) * RISK_WEIGHT[z["riskClass"]] for z, b in best]
    )
    # linprog minimises, so negate the objective; x in [0,1] with one budget constraint.
    res = linprog(
        c=-priority,
        A_ub=[costs],
        b_ub=[budget_lakh],
        bounds=[(0, 1)] * len(best),
        method="highs",
    )
    chosen = [(best[i], res.x[i]) for i in range(len(best)) if res.x[i] > 0.5]
    chosen.sort(key=lambda t: -(t[0][1]["deltaT"] * t[0][0]["population"]))
    plan = []
    spent = 0.0
    for rank, ((z, opt), _) in enumerate(chosen, start=1):
        spent += opt["costLakh"]
        plan.append(dict(zoneId=z["id"], zoneName=z["name"], lat=z["lat"], lon=z["lon"],
                         intervention=opt, rank=rank, cumulativeCostLakh=round(spent, 1),
                         peopleCooled=z["population"]))
    return plan


def main(city_key: str, budget_lakh: float):
    df = pd.read_parquet(os.path.join(OUTPUT_DIR, f"{city_key}_features.parquet"))
    if "building_density" not in df:
        df["building_density"] = np.clip((df["ndbi"] - df["ndvi"]) * 0.8 + 0.5, 0, 1)
    if "air_temp" not in df:
        df["air_temp"] = 28 + (df["lst"] - 30) * 0.3

    zones = []
    for _, r in df.iterrows():
        utci = round(compute_utci(r["air_temp"], r["lst"], r.get("humidity", 70)), 2)
        zones.append(
            dict(
                id=str(r["id"]), name=r.get("name", f"Cell {r['id']}"),
                lat=round(r["lat"], 4), lon=round(r["lon"], 4),
                lst=round(r["lst"], 2), airTemp=round(r["air_temp"], 2),
                humidity=round(float(r.get("humidity", 70)), 1),
                ndvi=round(r["ndvi"], 3), ndbi=round(r["ndbi"], 3),
                albedo=round(r["albedo"], 3), buildingDensity=round(r["building_density"], 3),
                population=int(r.get("population", 8000)),
                utci=utci, riskClass=classify(utci),
            )
        )

    plan = optimize_lp(zones, budget_lakh)
    payload = {"city": city_key, "source": "real", "zones": zones, "plan": plan,
               "budgetLakh": budget_lakh}

    out = os.path.join(OUTPUT_DIR, f"{city_key}_zones.json")
    with open(out, "w") as f:
        json.dump(payload, f, indent=2)
    print(f"[HeatShield] {len(zones)} zones, {len(plan)} planned actions -> {out}")
    print(f"[HeatShield] Copy to the web app:  cp {out} public/data/{city_key}_zones.json")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--city", default="mumbai")
    ap.add_argument("--budget-lakh", type=float, default=500)
    a = ap.parse_args()
    main(a.city, a.budget_lakh)
