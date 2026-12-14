# Heat Shield — Centralized Weather Data Overview

> **DATA CLASSIFICATION: `SYNTHETIC` ONLY**  
> Not authentic historical observations, satellite retrievals, live weather, or validated forecasts.  
> Source: `HeatShield synthetic generator v1` (reproducible seed `20261208`).

## 1. Dataset Summary

| Attribute | Value |
|---|---|
| Historical Period | `2021-01-01` to `2025-12-31` (5 complete calendar years, including 2024 leap year) |
| Geographic Coverage | 20 selected Indian cities (approximate city-center WGS84 coordinates) |
| Monthly Records (`Weather Data/Weather Data.csv`) | `1,200` (20 cities × 60 months) |
| Daily Records (`Weather Data/weather_daily.csv`) | `36,520` (20 cities × 1,826 days) |
| Centralized Storage | `data/weather/heatshield_weather.sqlite` (indexed, read-only at runtime) |
| Provenance Status | `data_status = "SYNTHETIC"` on 100% of records |

## 2. Supported Indian Cities (20)

Thane, Mumbai, Delhi, Pune, Ahmedabad, Surat, Nagpur, Bengaluru, Chennai, Hyderabad, Kolkata, Jaipur, Lucknow, Patna, Bhopal, Indore, Bhubaneswar, Guwahati, Kochi, and Chandigarh.

> **Coverage Limitation:** This registry represents 20 selected Indian cities at approximate city-center points. It does **not** cover all Indian cities, districts, or sub-city ward polygons. The registry (`lib/weather/cities.ts`) is designed to be extensible for future cities and authentic geospatial layers.

## 3. Synthetic Generation Methodology

The original generator (`Weather Data/generate_weather_data.py`, preserved unchanged with seed `20261208`) creates reproducible synthetic weather and environmental series using:

1. **Regional climate profiles** (`west_coast`, `north`, `interior`, `dry`, `plateau`, `east_coast`, `east_humid`) specifying illustrative monthly temperature, rainfall, relative humidity, and diurnal temperature span baselines.
2. **City-specific offsets and scaling** (temperature offset, rainfall scale, baseline NDVI/NDBI, pollution scale).
3. **Daily weather & particulate generation**: AR(1)-style temperature noise, gamma-distributed wet-day rainfall totals scaled to monthly targets, cloud cover, wind speed, solar radiation, and synthetic PM2.5/PM10 concentrations.
4. **Monthly aggregation**: Monthly weather and particulate fields are aggregated directly from the generated daily rows (means, sum for rainfall, max for peak temperature).
5. **Monthly satellite-index proxies**: `lst_day_mean_c`, `lst_night_mean_c`, `ndvi`, `ndbi`, and `ndwi` are generated at **monthly** granularity using heuristic moisture/built-up formulas. They are **never** interpolated into daily records.

## 4. Storage Architecture

- **Original Raw CSVs (Immutable):** `Weather Data/Weather Data.csv` and `Weather Data/weather_daily.csv` remain completely untouched.
- **Centralized Read-Only SQLite Store:** `data/weather/heatshield_weather.sqlite` built by `pipeline/weather_data_pipeline.py` with tables `cities`, `weather_monthly`, `weather_daily`, and `dataset_metadata`, indexed by `(city_id, year, month)`, `(city_id, date)`, `(state, date)`, and `(year, month)`.
- **Server-Side Access:** Accessed via Node.js 24 built-in `node:sqlite` (`lib/weather/store.ts`) in strictly read-only mode so the full 36,520-row table is never dumped to the browser.

## 5. Available API Endpoints

All endpoints return a standardized JSON envelope containing `location`, `requestedPeriod`, `units`, `dataSource`, `dataStatus`, `isSynthetic`, `recordCount`, `records`, and `limitations`.

| Endpoint | Purpose | Key Query Parameters |
|---|---|---|
| `GET /api/weather/overview` | Dataset metadata, validation status, variable catalog, providers, ML manifest | — |
| `GET /api/weather/cities` | Available Indian cities registry | `city`, `cities`, `state` |
| `GET /api/weather/daily` | Paginated daily weather & PM history | `city`, `cities`, `state`, `year`, `month`, `startDate`, `endDate`, `variables`, `limit`, `offset` |
| `GET /api/weather/monthly` | Monthly weather, PM & satellite-proxy history | `city`, `cities`, `state`, `year`, `month`, `startDate`, `endDate`, `variables`, `limit`, `offset` |
| `GET /api/weather/annual` | Annual environmental summaries | `city`, `cities`, `state`, `year`, `startDate`, `endDate` |
| `GET /api/weather/trends` | Environmental time-series trends | `metric` (`temperature`, `rainfall`, `lst`, `ndvi`, `ndbi`, `ndwi`, `air_pollution`), `granularity` (`monthly`, `annual`), city/date filters |
| `GET /api/weather/compare` | Multi-city environmental comparison | `cities`, `state`, `year`, `month`, `startDate`, `endDate` |

## 6. Known Limitations & Governance Rules

- **No silent fallback:** Authentic live, forecast, and satellite provider interfaces (`lib/weather/providers.ts`) return `dataStatus: "UNAVAILABLE"` with `silentFallbackBlocked: true` when unconfigured — they never silently substitute synthetic records.
- **No public safety actions on synthetic data:** `assertAuthenticDataForPublicSafety()` blocks real alerts (e.g., Twilio SMS/WhatsApp), safety advisories, and production DB writes when `dataStatus === "SYNTHETIC"`.
- **Unsupported variables:** Validated UTCI, official CPCB/US AQI, measured waterlogging depth, hourly observations, live weather, 48h forecasts, and ward-level exposure are not present in this dataset.

## 7. Future Authentic Data Replacement Process

1. Implement concrete adapters for `HistoricalDataProvider`, `LiveObservationProvider`, `WeatherForecastProvider`, and `SatelliteObservationProvider` in `lib/weather/providers.ts` backed by verified sources (e.g., IMD, ERA5-Land, CPCB, Landsat 8/9, Sentinel-2, MODIS/ECOSTRESS).
2. Ingest authentic datasets into separate tables/stores tagged with `HISTORICAL_OBSERVATION`, `LIVE_OBSERVATION`, `FORECAST`, or `SATELLITE_OBSERVATION` — never overwrite `SYNTHETIC` provenance labels.
3. Retrain and validate ML models against independent authentic observations before transitioning `ml_mode` out of `EXPERIMENTAL_SYNTHETIC_DEMO`.
