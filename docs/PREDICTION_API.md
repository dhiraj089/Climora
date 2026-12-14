# Heat Shield India — Phase 5 Prediction & Model API Reference

All Phase 5 prediction endpoints return a standardized metadata envelope containing:
`location`, `predictionTimestamp`, `targetPeriod`, `inputDataSources`, `dataClassification`, `modelName`, `modelVersion`, `results`, `units`, `uncertainty`, `validationStatus`, and `knownLimitations`.

## Endpoints

| Endpoint | Method | Production Availability | Description |
|---|---|---|---|
| `/api/models` | `GET` | Enabled (read-only) | Returns `output/model_registry.json`. Pass `?includeMetrics=true` for full validation/test reports. |
| `/api/models/explainability` | `GET` | Disabled in prod by default | Returns SHAP global importance & local per-city drivers (`?modelId=lst_day_experimental_v1&city=thane`). |
| `/api/predictions/heat-stress` | `GET` | Enabled | Computes NOAA Heat Index, Stull Wet-Bulb, and Steadman Apparent Temp from live weather (`?city=thane`) or explicit inputs (`?airTempC=36&rhPct=62&windKmh=10`). UTCI returns `UNAVAILABLE` unless genuine `Tmrt` is provided. |
| `/api/predictions/lst` | `GET` | Disabled in prod by default | Returns precomputed `EXPERIMENTAL_SYNTHETIC` monthly daytime/nighttime LST estimates (`?city=thane`). |
| `/api/predictions/temperature` | `GET` | Disabled in prod by default | Returns precomputed `EXPERIMENTAL_SYNTHETIC` 1d/3d/7d daily temperature forecasts (`?city=thane&horizon=1`). Rejects unsupported/hourly horizons; authentic 48h hourly forecasts remain at `/api/environment/forecast`. |
| `/api/predictions/hotspots` | `GET` | Gated when authentic rasters absent | City-level experimental thermal comparison separating absolute LST, SUHI anomaly, 2m air temp, and human heat stress. Never fabricates street/ward hotspots. |
| `/api/predictions/flood` | `GET` | Enabled (readiness + rainfall indicator) | Reports IMD-scale heavy rainfall indicator from authentic Phase 3 NWP forecast while explicitly marking supervised flood probability & observed waterlogging as `NOT_TRAINED` / `UNAVAILABLE`. |
| `/api/predictions/cooling` | `GET` | Enabled (qualitative + labeled sensitivity) | Qualitative cooling intervention catalog (`?city=thane&intervention=tree_planting`) + clearly labeled experimental sensitivity without inventing cooling °C, tree counts, or budgets. |
| `/api/recommendations` | `GET` | Enabled | Persona-aware environmental recommendations (`?city=thane&persona=outdoor_worker`) grounded strictly in authentic Phase 3 live weather, 48h forecast, air quality, and scientific heat stress. |

## Gemini AI Context Preparation
`lib/predictions/gemini-context.ts` exports `buildGeminiEnvironmentalContext()` for Phase 6 integration, separating `authenticLiveContext` from `experimentalResearchContext` and enforcing that Gemini explains verified environmental information rather than inventing measurements.
