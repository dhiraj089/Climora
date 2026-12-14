# Heat Shield — Centralized Weather Data Pipeline

## 1. Architecture Overview

```
Weather Data/ (Read-Only Raw Source)
├── Weather Data.csv          (1,200 monthly rows)
├── weather_daily.csv         (36,520 daily rows)
└── generate_weather_data.py  (seed 20261208, preserved unchanged)
              │
              ▼  python pipeline/weather_data_pipeline.py
data/weather/ (Centralized Processed Store)
├── heatshield_weather.sqlite (indexed SQLite DB: cities, weather_monthly, weather_daily, dataset_metadata)
├── validation_report.json    (16 automated integrity checks)
├── city_registry.json        (20 Indian cities metadata)
└── ml/
    ├── ml_manifest.json
    ├── train_2021_2023_daily.csv    (21,900 rows)
    ├── val_2024_daily.csv           (7,320 rows)
    ├── test_2025_daily.csv          (7,300 rows)
    ├── train_2021_2023_monthly.csv  (720 rows)
    ├── val_2024_monthly.csv         (240 rows)
    └── test_2025_monthly.csv        (240 rows)
              │
              ▼  lib/weather/ (Server-Side Node.js Read-Only Services)
├── store.ts           (node:sqlite read-only singleton)
├── cities.ts          (India 20-city extensible registry)
├── variables.ts       (variable catalog, units, unsupported list)
├── services.ts        (cities, daily, monthly, annual, trends, compare, overview)
├── providers.ts       (strict separation of live/forecast/satellite/synthetic)
├── ml.ts              (ML manifest accessor)
└── page-connectors.ts (reusable contracts for all 14 dashboard pages)
              │
              ▼  app/api/weather/* (Next.js App Router API Routes)
├── /api/weather/overview
├── /api/weather/cities
├── /api/weather/daily
├── /api/weather/monthly
├── /api/weather/annual
├── /api/weather/trends
└── /api/weather/compare
```

## 2. Running the ETL & Validation Pipeline

The pipeline uses Python 3 standard library only (zero external packages required):

```bash
python pipeline/weather_data_pipeline.py
```

Stages executed:
1. **Parse & Type-Check:** Loads both CSVs without altering them; rejects missing values or non-numeric entries.
2. **Validate (16 Checks):** Verifies schema, row counts, 20 cities, 5 complete years, 12 months/year, valid ISO dates, uniqueness, coordinates, physical bounds, provenance consistency, and monthly-vs-daily aggregation agreement.
3. **Build Centralized SQLite Store:** Writes `data/weather/heatshield_weather.sqlite` with primary keys, foreign keys, and composite indexes for fast city/state/year/month/date-range queries.
4. **Build ML Chronological Splits:** Computes strictly causal lagged/rolling temperature features and splits chronologically:
   - **Training:** `2021`–`2023`
   - **Validation:** `2024`
   - **Testing:** `2025`

## 3. Existing Datasets & UI Preservation

- Legacy datasets in `public/data/` (`thane.json`, `mumbai.json`, `delhi.json`, `ahmedabad.json`, `historical_2015_2026.json`) and `output/metrics_2015_2026.json` are preserved untouched.
- Existing UI components (`app/page.tsx`, `components/dashboard/*`, `components/intro/*`) are preserved untouched.
- Existing alert infrastructure (`app/api/alerts/route.js`, `services/twilioService.js`) is untouched and never invoked by weather data services.

## 4. Provider Separation & Live Integration Path

`lib/weather/providers.ts` defines six separate provider interfaces:
1. `HistoricalDataProvider`
2. `LiveObservationProvider`
3. `WeatherForecastProvider`
4. `SatelliteObservationProvider`
5. `ModelEstimateProvider`
6. `SyntheticDemoDataProvider`

Unconfigured live/forecast/satellite providers explicitly return `ProviderUnavailableResponse` (`dataStatus: "UNAVAILABLE"`, `silentFallbackBlocked: true`) so authentic pages never silently display synthetic data.
