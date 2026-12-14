# Heat Shield India — Phase 3 Environmental API Documentation

All Phase 3 endpoints live under `/api/environment/` and return a standardized JSON envelope containing `location`, `coordinates`, `provider`, `dataClassification`, `modelTimestamp`, `timezone`, `fetchTimestamp`, `units`, `data`, `cache`, `freshness`, `spatialResolution`, `limitations`, and `error`.

---

## 1. India-Wide Location Search & Registry

`GET /api/environment/locations`

| Query Parameter | Description |
| --- | --- |
| `q` | Search query (2–100 chars) for any Indian city, town, district, or supported locality/postcode via Open-Meteo Geocoding (`countryCode=IN`). |
| `count` | Optional max results (1–25, default `10`). |
| `cityId` | Look up a single city from the 20-city historical registry (e.g. `thane`, `mumbai`, `delhi`). |
| `default=true` | Return only the default location (`Thane, Maharashtra`). |

- Without parameters, returns `defaultLocation` (Thane) and the 20-city `historicalRegistry`.
- Duplicate city names are disambiguated with `stateName` (and `districtName` when needed) in `displayName`.
- Each location includes `availability`: `{ historicalData, liveWeather, airQuality, satelliteData }`.

---

## 2. Live Current Weather & Heat Stress

`GET /api/environment/current`

| Query Parameter | Description |
| --- | --- |
| `cityId` | Historical registry city ID (default: `thane`). |
| `lat`, `lon` | Any Indian location coordinates (overrides `cityId`). |
| `name`, `state` | Optional display labels when querying by `lat`/`lon`. |
| `refresh=true` | Optional cache bypass to force a fresh upstream request. |

### Supported Weather Variables & Units
- **Current**: `temperature2m` (°C), `relativeHumidity2m` (%), `apparentTemperature` (°C), `dewPoint2m` (°C), `precipitation` (mm), `rain` (mm), `weatherCode` (WMO code + `weatherCondition`), `cloudCover` (%), `pressureMsl` (hPa), `surfacePressure` (hPa), `windSpeed10m` (km/h), `windDirection10m` (°), `windGusts10m` (km/h), `isDay` (boolean).
- **Current-Hour Supplemental**: `precipitationProbability` (%), `shortwaveRadiation` (W/m²), `uvIndex`, `soilTemperature0cm` (°C), `soilMoisture0To1cm` (m³/m³), `visibilityMeters` (m).
- **Daily Summary (3 days)**: `temperature2mMax`, `temperature2mMin`, `apparentTemperatureMax`, `apparentTemperatureMin`, `precipitationSum`, `precipitationProbabilityMax`, `windSpeed10mMax`, `sunrise`, `sunset`, `uvIndexMax`.
- **Heat Stress**: `apparentTemperatureC` (Open-Meteo NWP), `heatIndexC` (NOAA Rothfusz 1990, valid for T >= 26.7°C & RH >= 40%), `wetBulbTemperatureC` (Stull 2011), `utciC` (`UNAVAILABLE` — requires Tmrt), `environmentalHeatRisk`, `potentialOutdoorExposureRisk`.
- **Satellite Status**: Explicitly `UNAVAILABLE` (`lstDayC: null`, `lstNightC: null`, `ndvi: null`, `ndbi: null`, `ndwi: null`).

---

## 3. Real 48-Hour Weather Forecast

`GET /api/environment/forecast`

| Query Parameter | Description |
| --- | --- |
| `cityId` or `lat`/`lon` | Target Indian location (default: `thane`). |
| `hours` | Integer `1–96` (default: `48`). Always starts at the current `Asia/Kolkata` hour and returns `hours` consecutive hourly periods. |
| `refresh=true` | Optional cache bypass. |

- Classification: `FORECAST` (`forecastType: "NUMERICAL_WEATHER_MODEL_OUTPUT"`).
- Requests `forecast_days=4` (or more for >48h) so late-night requests still return a full 48 consecutive hours.

---

## 4. Live Air Quality (CAMS / US EPA AQI)

`GET /api/environment/air-quality`

| Query Parameter | Description |
| --- | --- |
| `cityId` or `lat`/`lon` | Target Indian location (default: `thane`). |
| `hours` | Hourly forecast length `1–96` (default: `48`). |
| `refresh=true` | Optional cache bypass. |

### Supported Variables & Units
- `pm25` (μg/m³), `pm10` (μg/m³), `carbonMonoxide` (μg/m³), `nitrogenDioxide` (μg/m³), `sulphurDioxide` (μg/m³), `ozone` (μg/m³), `usAqi` (US EPA AQI 0–500 + `usAqiCategory`).
- `aqiStandard.activeStandard`: `"US_EPA_AQI"`, `isIndianCpcbAqi`: `false`, `indianCpcbAqiStatus`: `"UNAVAILABLE"`.

---

## 5. Historical Synthetic Weather Bridge

`GET /api/environment/historical`

| Query Parameter | Description |
| --- | --- |
| `cityId` or `lat`/`lon` | Target location (must match one of the 20 historical registry cities, otherwise returns HTTP `404` with `dataClassification: "UNAVAILABLE"`). |
| `granularity` | `monthly` (default), `daily`, or `annual`. |
| `year`, `month`, `startDate`, `endDate`, `limit`, `offset` | Optional filters passed to the read-only SQLite store. |

- Classification: `SYNTHETIC` (`isSyntheticDevelopmentData: true`).

---

## 6. Live Data-Source Status

`GET /api/environment/status`

| Query Parameter | Description |
| --- | --- |
| `probe=true` | Executes real connectivity checks against Open-Meteo Weather, Forecast, Air Quality, and Geocoding endpoints (using Thane as reference) instead of reporting passive/unverified state. |

Returns status for all 7 data domains: `Available`, `Cached`, `Stale`, `Unavailable`, `Not configured`, or `Synthetic development data`.
