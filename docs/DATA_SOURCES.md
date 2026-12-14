# Heat Shield India — Environmental Data Sources

## Active Live Providers (Phase 3)

### 1. Open-Meteo Weather Forecast API
- **Official Endpoint**: `https://api.open-meteo.com/v1/forecast`
- **Documentation**: `https://open-meteo.com/en/docs`
- **Coverage**: Global / India-wide at any valid coordinate.
- **Spatial Resolution**: ~9–25 km Numerical Weather Prediction (NWP) grid (best-match blend of ECMWF IFS, NOAA GFS, DWD ICON).
- **Timezone**: Explicitly requested in `Asia/Kolkata` (`GMT+5:30`).
- **Classification**: `MODEL_ESTIMATED` (current weather nowcast/analysis) and `FORECAST` (hourly/daily forecast).
- **Licensing**: Free tier is CC BY 4.0 for **non-commercial use only**. Commercial deployments require a paid Open-Meteo commercial API license.

### 2. Open-Meteo Air Quality API (Copernicus CAMS)
- **Official Endpoint**: `https://air-quality-api.open-meteo.com/v1/air-quality`
- **Documentation**: `https://open-meteo.com/en/docs/air-quality-api`
- **Coverage**: Global / India-wide.
- **Spatial Resolution**: ~40 km global grid (Copernicus Atmosphere Monitoring Service — CAMS).
- **Classification**: `MODEL_ESTIMATED` (current) and `FORECAST` (hourly).
- **Standards & Limitations**:
  - Reports **US EPA AQI** (`us_aqi`), NOT India's official CPCB National Air Quality Index (NAQI).
  - Model-estimated atmospheric composition at ~40 km resolution cannot represent street-level pollution or replace physical CPCB/MPCB ground monitoring stations.
- **Attribution**: Open-Meteo.com & Copernicus Atmosphere Monitoring Service (CAMS).

### 3. Open-Meteo Geocoding API (GeoNames)
- **Official Endpoint**: `https://geocoding-api.open-meteo.com/v1/search`
- **Documentation**: `https://open-meteo.com/en/docs/geocoding-api`
- **Geographic Restriction**: Filtered to India via `countryCode=IN`.
- **Coverage & Limitations**: Covers Indian cities, towns, districts, and selected sub-city localities/postal codes from GeoNames. Street-level addresses and municipal ward boundaries are not universally indexed.

---

## Preserved Historical Development Dataset (Phase 2)

- **Files**:
  - `Weather Data/Weather Data.csv` (1,200 monthly records)
  - `Weather Data/weather_daily.csv` (36,520 daily records)
  - `Weather Data/generate_weather_data.py`
  - `Weather Data/README.md`
  - `data/weather/heatshield_weather.sqlite` (read-only SQLite store)
- **Period**: `2021-01-01` to `2025-12-31` across 20 selected Indian cities.
- **Classification**: `SYNTHETIC` (development, historical UI demonstration, and experimental ML only).
- **Limitations**: Must never be described as authentic historical weather observations or used for public safety advisories. Monthly LST/NDVI/NDBI/NDWI columns are synthetic proxies.

---

## Planned Future Satellite Data Integration

- **Target Variables**: Daytime LST, Nighttime LST, NDVI, NDBI, NDWI, acquisition date, spatial resolution, cloud coverage, quality flags.
- **Planned Sensors**: NASA/USGS Landsat 8/9 (30m optical / 100m thermal), ESA Sentinel-2 (10–20m optical), NASA MODIS / ECOSTRESS LST.
- **Phase 3 Status**: `Not configured` / `UNAVAILABLE`. Open-Meteo air temperature and `soil_temperature_0cm` are strictly **never** relabeled as satellite-derived LST.
