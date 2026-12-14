# Heat Shield India — Phase 5 Centralized Model Registry

The centralized model registry is stored at `output/model_registry.json` and exposed via `GET /api/models`.

## Supported Lifecycle Statuses
- `NOT_TRAINED`
- `EXPERIMENTAL_SYNTHETIC`
- `AWAITING_REAL_DATA_VALIDATION`
- `VALIDATED` (strictly forbidden without independent authentic-data validation)
- `DISABLED`
- `UNAVAILABLE`

## Registered Models & Services (9 Entries)

| Model ID | Domain | Algorithm | Artifact Path | Status | Deployment Eligibility |
|---|---|---|---|---|---|
| `lst_day_experimental_v1` | Land Surface Temperature | `linear_regression` | `pipeline/models/lst_day_experimental.joblib` | `EXPERIMENTAL_SYNTHETIC` | Experimental only (disabled in prod) |
| `lst_night_experimental_v1` | Land Surface Temperature | `linear_regression` | `pipeline/models/lst_night_experimental.joblib` | `EXPERIMENTAL_SYNTHETIC` | Experimental only (disabled in prod) |
| `temp_forecast_1d_experimental_v1` | Temperature Forecasting | `xgboost` | `pipeline/models/temp_forecast_1d_experimental.joblib` | `EXPERIMENTAL_SYNTHETIC` | Experimental only (disabled in prod) |
| `temp_forecast_3d_experimental_v1` | Temperature Forecasting | `xgboost` | `pipeline/models/temp_forecast_3d_experimental.joblib` | `EXPERIMENTAL_SYNTHETIC` | Experimental only (disabled in prod) |
| `temp_forecast_7d_experimental_v1` | Temperature Forecasting | `xgboost` | `pipeline/models/temp_forecast_7d_experimental.joblib` | `EXPERIMENTAL_SYNTHETIC` | Experimental only (disabled in prod) |
| `human_heat_stress_scientific_v1` | Human Heat Stress | Deterministic formulas (NOAA 1990, Stull 2011, Steadman 1994, Bröde 2012 UTCI) | None (deterministic) | `AWAITING_REAL_DATA_VALIDATION` | Approved scientific formula with documented limitations |
| `urban_heat_hotspot_analysis_v1` | Urban Heat Hotspots | Threshold & anomaly classifier | None (reads geospatial catalog) | `EXPERIMENTAL_SYNTHETIC` | Experimental only (disabled in prod) |
| `flood_waterlogging_susceptibility_v1` | Flood & Waterlogging | Supervised model not trained | None | `NOT_TRAINED` | Disabled (heavy rainfall indicator only) |
| `cooling_intervention_scenario_v1` | Cooling Interventions | Qualitative planning + experimental sensitivity | None | `EXPERIMENTAL_SYNTHETIC` | Experimental only (disabled in prod) |

## Governance Rules Enforced
1. Only trusted locally generated `.joblib` files in `pipeline/models/` may be loaded by `pipeline/prediction/inference.py`.
2. Experimental endpoints return HTTP `403` in production (`NODE_ENV=production`) unless explicitly opted in via `ENABLE_EXPERIMENTAL_ML=true`.
3. Synthetic models are never wired into public safety recommendations.
