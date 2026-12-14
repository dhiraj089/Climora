# Heat Shield — Weather Data Validation Report

- **Overall Status:** `PASSED` (`16 / 16` checks passed)
- **Data Status:** `SYNTHETIC` (`HeatShield synthetic generator v1`, seed `20261208`)
- **Source Files Validated (Read-Only):**
  - `Weather Data/Weather Data.csv` (`1,200` rows, `28` columns)
  - `Weather Data/weather_daily.csv` (`36,520` rows, `21` columns)
- **Machine-Readable Report:** `data/weather/validation_report.json`
- **Validation Script:** `pipeline/weather_data_pipeline.py`

## 1. Automated Integrity Checks (16 / 16 Passed)

| # | Check | Status | Key Result |
|---|---|---|---|
| 1 | `monthly_columns` | PASSED | Exact match (`28 / 28` expected columns) |
| 2 | `daily_columns` | PASSED | Exact match (`21 / 21` expected columns) |
| 3 | `missing_and_type_parse_errors` | PASSED | `0` monthly errors, `0` daily errors |
| 4 | `row_counts` | PASSED | `1,200` monthly rows, `36,520` daily rows |
| 5 | `twenty_unique_cities` | PASSED | Exact match to the 20 required Indian cities |
| 6 | `five_complete_years_twelve_months` | PASSED | Years `2021–2025`; all `100` city-years have `12` months (`60` months/city) |
| 7 | `valid_dates_and_range` | PASSED | `0` invalid dates; exact range `2021-01-01` to `2025-12-31` |
| 8 | `unique_keys_no_duplicates` | PASSED | `0` duplicate `(city_id, year, month)` or `(city_id, date)` keys |
| 9 | `valid_consistent_coordinates` | PASSED | `0` out-of-bounds coordinates; `0` per-city coordinate mismatches |
| 10 | `temperature_ranges_and_consistency` | PASSED | `0` range violations; `min <= mean <= max <= peak` holds everywhere |
| 11 | `nonnegative_rainfall` | PASSED | `0` negative rainfall values |
| 12 | `humidity_0_to_100` | PASSED | `0` humidity values outside `[0, 100]` |
| 13 | `satellite_indices_minus1_to_1` | PASSED | `0` NDVI, NDBI, or NDWI values outside `[-1, 1]` |
| 14 | `wind_cloud_solar_pm_bounds` | PASSED | `0` wind, cloud cover, solar radiation, PM2.5, or PM10 bound violations |
| 15 | `consistent_synthetic_provenance` | PASSED | 100% `data_status = 'SYNTHETIC'`, `source = 'HeatShield synthetic generator v1'` |
| 16 | `monthly_daily_aggregation_agreement` | PASSED | `0` day-count mismatches; all 11 overlapping metrics agree within tolerance |

## 2. Monthly-vs-Daily Cross-Table Agreement

Every monthly summary row was verified against the corresponding daily records grouped by `(city_id, year, month)`:

| Monthly Column | Daily Column | Aggregation | Tolerance | Max Abs Diff | Violations |
|---|---|---|---|---|---|
| `air_temp_mean_c` | `air_temp_mean_c` | `mean` | `0.02` | `0.005` | `0` |
| `air_temp_min_mean_c` | `air_temp_min_c` | `mean` | `0.02` | `0.005` | `0` |
| `air_temp_max_mean_c` | `air_temp_max_c` | `mean` | `0.02` | `0.005` | `0` |
| `air_temp_peak_c` | `air_temp_max_c` | `max` | `0.01` | `0.000` | `0` |
| `humidity_mean_pct` | `humidity_pct` | `mean` | `0.02` | `0.005` | `0` |
| `rainfall_total_mm` | `rainfall_mm` | `sum` | `0.05` | `0.000` | `0` |
| `wind_speed_mean_kmh` | `wind_speed_kmh` | `mean` | `0.02` | `0.005` | `0` |
| `cloud_cover_mean_pct` | `cloud_cover_pct` | `mean` | `0.02` | `0.005` | `0` |
| `solar_radiation_mean_mj_m2_day` | `solar_radiation_mj_m2_day` | `mean` | `0.02` | `0.005` | `0` |
| `pm25_mean_ug_m3` | `pm25_ug_m3` | `mean` | `0.02` | `0.005` | `0` |
| `pm10_mean_ug_m3` | `pm10_ug_m3` | `mean` | `0.02` | `0.005` | `0` |

## 3. Observed Value Ranges (Synthetic Dataset)

### Daily (`36,520` rows)
| Variable | Min | Max | Mean | Unit |
|---|---|---|---|---|
| `air_temp_mean_c` | `8.32` | `40.57` | `26.686` | `°C` |
| `air_temp_min_c` | `2.38` | `35.15` | `21.737` | `°C` |
| `air_temp_max_c` | `14.27` | `48.19` | `31.634` | `°C` |
| `humidity_pct` | `15.0` | `98.0` | `62.776` | `%` |
| `rainfall_mm` | `0.0` | `251.54` | `3.274` | `mm` |
| `wind_speed_kmh` | `0.5` | `23.5` | `8.253` | `km/h` |
| `cloud_cover_pct` | `0.0` | `100.0` | `40.250` | `%` |
| `solar_radiation_mj_m2_day` | `3.15` | `30.0` | `17.002` | `MJ/m²/day` |
| `pm25_ug_m3` | `3.0` | `240.81` | `43.583` | `µg/m³` |
| `pm10_ug_m3` | `4.14` | `494.49` | `79.521` | `µg/m³` |

### Monthly (`1,200` rows)
| Variable | Min | Max | Mean | Unit |
|---|---|---|---|---|
| `air_temp_mean_c` | `11.38` | `37.14` | `26.677` | `°C` |
| `air_temp_peak_c` | `20.54` | `48.19` | `35.334` | `°C` |
| `rainfall_total_mm` | `0.32` | `1582.48` | `99.650` | `mm` |
| `lst_day_mean_c` | `24.50` | `54.36` | `38.923` | `°C` |
| `lst_night_mean_c` | `7.62` | `34.21` | `23.346` | `°C` |
| `ndvi` | `0.106` | `0.690` | `0.362` | dimensionless |
| `ndbi` | `0.074` | `0.467` | `0.274` | dimensionless |
| `ndwi` | `-0.309` | `0.014` | `-0.175` | dimensionless |
| `pm25_mean_ug_m3` | `9.47` | `120.05` | `43.651` | `µg/m³` |
| `pm10_mean_ug_m3` | `17.01` | `222.37` | `79.644` | `µg/m³` |

## 4. Non-Invention Guarantee

No missing observations were invented, imputed, or backfilled. Monthly satellite proxies (`lst_day_mean_c`, `lst_night_mean_c`, `ndvi`, `ndbi`, `ndwi`) were not interpolated into daily rows.
