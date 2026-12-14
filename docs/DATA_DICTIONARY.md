# Heat Shield — Weather Data Dictionary

All column names from `Weather Data/Weather Data.csv` (monthly) and `Weather Data/weather_daily.csv` (daily) are preserved verbatim in `data/weather/heatshield_weather.sqlite` and TypeScript interfaces (`lib/weather/types.ts`).

## 1. Location & Time Columns

| Column Name | Daily Table | Monthly Table | Type | Unit / Format | Notes |
|---|---|---|---|---|---|
| `city_id` | Yes | Yes | `TEXT` | slug | Lowercase city identifier (e.g., `thane`, `mumbai`). Primary key component. |
| `city` | Yes | Yes | `TEXT` | string | Display name of the Indian city. |
| `state` | Yes | Yes | `TEXT` | string | Indian state or union territory. |
| `country` | Yes | Yes | `TEXT` | string | Always `India`. |
| `latitude` | Yes | Yes | `REAL` | degrees_north | Approximate city-center WGS84 latitude. |
| `longitude` | Yes | Yes | `REAL` | degrees_east | Approximate city-center WGS84 longitude. |
| `date` | Yes | No | `TEXT` | `YYYY-MM-DD` | ISO calendar date (`2021-01-01` to `2025-12-31`). |
| `month_start` | No | Yes | `TEXT` | `YYYY-MM-01` | First day of the calendar month. |
| `days_in_month` | No | Yes | `INTEGER` | days | Calendar day count (`28`, `29`, `30`, or `31`). |
| `year` | Yes | Yes | `INTEGER` | calendar year | `2021` through `2025`. |
| `month` | Yes | Yes | `INTEGER` | `1`–`12` | Calendar month number. |

## 2. Weather Variables

| Concept | Daily Column | Monthly Column | Monthly Aggregation | Unit | Valid Range |
|---|---|---|---|---|---|
| Mean air temperature | `air_temp_mean_c` | `air_temp_mean_c` | Mean of daily means | `°C` | `[-15, 60]` |
| Minimum air temperature | `air_temp_min_c` | `air_temp_min_mean_c` | Mean of daily minima | `°C` | `[-15, 60]` |
| Maximum air temperature | `air_temp_max_c` | `air_temp_max_mean_c` | Mean of daily maxima | `°C` | `[-15, 60]` |
| Peak air temperature | *(daily max)* | `air_temp_peak_c` | Max of daily maxima | `°C` | `[-15, 60]` |
| Relative humidity | `humidity_pct` | `humidity_mean_pct` | Mean of daily values | `%` | `[0, 100]` |
| Rainfall | `rainfall_mm` | `rainfall_total_mm` | Sum of daily totals | `mm` | `>= 0` |
| Wind speed | `wind_speed_kmh` | `wind_speed_mean_kmh` | Mean of daily values | `km/h` | `>= 0` |
| Cloud cover | `cloud_cover_pct` | `cloud_cover_mean_pct` | Mean of daily values | `%` | `[0, 100]` |
| Solar radiation | `solar_radiation_mj_m2_day` | `solar_radiation_mean_mj_m2_day` | Mean of daily values | `MJ/m²/day` | `>= 0` |

## 3. Satellite Index Proxies (Monthly Only)

> **Important:** These fields are synthetic monthly heuristic proxies. They are **not** derived from satellite imagery and are **never** interpolated into daily records.

| Column Name | Daily Table | Monthly Table | Type | Unit | Valid Range |
|---|---|---|---|---|---|
| `lst_day_mean_c` | No | Yes | `REAL` | `°C` | Physical surface range |
| `lst_night_mean_c` | No | Yes | `REAL` | `°C` | Physical surface range |
| `ndvi` | No | Yes | `REAL` | dimensionless | `[-1, 1]` |
| `ndbi` | No | Yes | `REAL` | dimensionless | `[-1, 1]` |
| `ndwi` | No | Yes | `REAL` | dimensionless | `[-1, 1]` |

## 4. Air Pollution Variables

| Concept | Daily Column | Monthly Column | Monthly Aggregation | Unit | Valid Range |
|---|---|---|---|---|---|
| PM2.5 | `pm25_ug_m3` | `pm25_mean_ug_m3` | Mean of daily values | `µg/m³` | `>= 0` |
| PM10 | `pm10_ug_m3` | `pm10_mean_ug_m3` | Mean of daily values | `µg/m³` | `>= 0` |

## 5. Provenance & Metadata Columns

| Column Name | Daily Table | Monthly Table | Type | Allowed Value(s) |
|---|---|---|---|---|
| `data_status` | Yes | Yes | `TEXT` | `SYNTHETIC` |
| `source` | Yes | Yes | `TEXT` | `HeatShield synthetic generator v1` |

## 6. Derived ML Features (`data/weather/ml/`)

All derived ML features are computed strictly from past timestamps (`shift >= 1`) to prevent future-data leakage:

- **Calendar:** `month`, `season` (`winter`: Dec–Feb, `pre_monsoon`: Mar–May, `monsoon`: Jun–Sep, `post_monsoon`: Oct–Nov).
- **Daily causal features:** `temp_lag_1d_c`, `temp_roll_7d_past_c`, `temp_roll_30d_past_c`, `temp_trend_7d_vs_30d_c`.
- **Monthly causal features:** `temp_lag_1m_c`, `temp_roll_3m_past_c`, `temp_lag_12m_c`, `temp_yoy_lag_delta_c`, `lst_day_lag_1m_c`.
- **Governance tags:** `split` (`train` / `val` / `test`), `data_status` (`SYNTHETIC`), `ml_mode` (`EXPERIMENTAL_SYNTHETIC_DEMO`).

## 7. Explicitly Unsupported Variables

The following variables are **not** included in this dataset and must remain unavailable unless supplied by an authentic external provider:

- Validated `UTCI`
- Official `CPCB` / `US AQI`
- Measured waterlogging / flood depth (`cm`) or drainage capacity
- Daily or hourly satellite retrievals
- Hourly weather observations
- Live current weather and 48-hour forecasts
- Sub-city ward polygons and population exposure grids
