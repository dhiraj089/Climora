# Heat Shield India — Phase 5 Machine Learning & Environmental Prediction Engine

## 1. Overview & Scientific Governance

Phase 5 establishes a centralized, reproducible, scientifically transparent machine learning and environmental prediction engine for **Heat Shield India** without altering the existing dashboard UI.

### Strict Data & Modeling Integrity Principles
- **Synthetic Training Data Disclosure:** All experimental ML models in Phase 5 are trained on `Weather Data/Weather Data.csv` (1,200 monthly rows) and `Weather Data/weather_daily.csv` (36,520 daily rows), covering 20 Indian cities from `2021-01-01` to `2025-12-31`. These datasets are **SYNTHETIC** (`data_status = SYNTHETIC`) and were not calibrated against real historical meteorological or satellite observations.
- **No Premature Validation Claims:** No ML model trained on synthetic data is marked `VALIDATED`. All trained ML models are registered as `EXPERIMENTAL_SYNTHETIC` and are disabled in production by default.
- **Temporal Resolution Integrity:** Monthly satellite-index proxies (`lst_day_mean_c`, `lst_night_mean_c`, `ndvi`, `ndbi`, `ndwi`) remain strictly at monthly resolution and are never interpolated or fabricated into daily or hourly records.
- **Authentic Forecasts Preserved:** Real user-facing 48-hour hourly weather forecasts remain exclusively powered by the Phase 3 Open-Meteo NWP service (`/api/environment/forecast`).
- **Deterministic Scientific Formulas:** Human heat stress calculations (NOAA Rothfusz Heat Index, Stull Wet-Bulb, Steadman Apparent Temperature, and Bröde et al. UTCI) use established equations rather than unnecessary ML surrogates. UTCI returns `UNAVAILABLE` whenever genuine Mean Radiant Temperature (`Tmrt`) is missing; LST is never substituted for `Tmrt`.
- **No Fabricated Flood Models:** Because verified historical flood/waterlogging incident labels, high-resolution DEM/slope grids, soil moisture, and drainage networks are not yet integrated, the supervised flood model is honestly registered as `NOT_TRAINED`.

---

## 2. Existing ML System Audit (Pre-Phase 5)

| Existing Artifact / Script | Classification | Audit Finding | Action Taken |
|---|---|---|---|
| `pipeline/02_train_models.py` | Experimental / Incomplete | Defines Random Forest, optional SHAP, and PyTorch PINN; requires `output/<city>_features.parquet` (absent) and `torch` (not installed). | Preserved untouched. |
| `pipeline/acquire_and_train_2015_2026.py` | Synthetic-derived / Legacy | Fetches Open-Meteo ERA5 archive for 4 cities, derives synthetic NDVI/NDBI/albedo/LST/UTCI/AQI heuristics, uses random 80/20 split (non-chronological), writes `output/metrics_2015_2026.json`, saves no model artifacts. | Preserved untouched. |
| `pipeline/03_optimize.py` | Hardcoded Heuristic | Uses simplified UTCI proxy (`lst - air_temp`) and fixed cooling intervention specs (`SPECS`). | Preserved untouched. |
| `output/metrics_2015_2026.json` & `lib/model-metrics.ts` | Legacy Snapshot | Static metrics from prior 4-city run; not overwritten. | Preserved untouched. |
| `forecast_output.json` | Legacy Static Snapshot | 2026-08-02 Thane snapshot with heuristic UTCI/AQI. | Preserved untouched. |
| `lib/environment/heat-stress.ts` | Scientifically Validated Formula | Implements NOAA Rothfusz (1990) Heat Index and Stull (2011) Wet-Bulb; properly marks UTCI `UNAVAILABLE`. | Reused & extended in Phase 5. |

---

## 3. Architecture & Production Deployment Separation

To remain compatible with Next.js and future serverless (e.g., Vercel) deployment:
1. **Offline Python Training & Evaluation (`pipeline/`)**: Runs locally or in scheduled batch/CI jobs using isolated `.venv` (`pipeline/requirements-ml.txt`). Produces versioned `.joblib` artifacts (`pipeline/models/`), evaluation JSONs (`output/model_metrics/`), SHAP explanations + PNG plots (`output/explanations/`), precomputed city predictions (`output/predictions/`), and `output/model_registry.json`.
2. **Next.js Read-Only API Layer (`lib/predictions/`, `lib/recommendations/`, `app/api/`)**: Never trains models or shells out to Python during HTTP requests. Serves deterministic scientific heat stress, flood readiness, cooling guidance, authentic live-weather recommendations, and gated precomputed experimental artifacts.
3. **Future Production Real-Time Python Inference**: When authentic observational models are validated and dynamic per-request Python inference (or `pythermalcomfort` UTCI with live `Tmrt` fluxes) is needed in production, a dedicated stateless Python inference microservice (e.g., FastAPI container) will be required alongside Next.js serverless routes.
