# Weather Data — Heat Shield development dataset

**SYNTHETIC ONLY. NOT HISTORICAL OBSERVATIONS, SATELLITE RETRIEVALS, LIVE WEATHER OR VALIDATED PREDICTIONS.**

Period: 2021-01-01 to 2025-12-31, inclusive. Coverage: 20 selected Indian cities; approximate city-center coordinates, not ward boundaries or spatial pixels. All environmental values were generated using manually specified illustrative regional seasonal patterns and seeded random variation (seed 20261208). No actual historical weather or satellite observations were downloaded or used to calibrate the generator. Date labels do not establish historical accuracy.

## Files
- `Weather Data.csv`: 1,200 city-month rows, one per city per month, including simulated satellite-index proxies.
- `weather_daily.csv`: 36,520 city-day rows, including synthetic weather and particulate matter. Monthly weather/pollution summaries aggregate these daily values. No daily satellite values are fabricated in this table.
- `generate_weather_data.py`: reproducible generator, Python standard library only. Run from any directory with Python 3; it writes the two CSVs beside the script.

## Data dictionary
Both tables: `city_id`, `city`, `state`, `country`, `latitude`, `longitude` (approximate city-center decimal degrees), `year`, `month`, `data_status` (always SYNTHETIC), `source` (generator identifier). Date fields `date` and `month_start` are ISO calendar dates. `days_in_month` is calendar day count.

Daily weather: `air_temp_mean_c`, `air_temp_min_c`, `air_temp_max_c` (degrees Celsius); `humidity_pct` (relative humidity, percent); `rainfall_mm` (daily total); `wind_speed_kmh` (km/h); `cloud_cover_pct` (percent); `solar_radiation_mj_m2_day` (daily solar energy per square meter); `pm25_ug_m3`, `pm10_ug_m3` (synthetic particulate concentrations, micrograms per cubic meter).

Monthly weather: `air_temp_mean_c` (mean of daily means), `air_temp_min_mean_c` and `air_temp_max_mean_c` (means of daily minima and maxima), `air_temp_peak_c` (maximum daily maximum), `humidity_mean_pct`, `wind_speed_mean_kmh`, `cloud_cover_mean_pct`, `solar_radiation_mean_mj_m2_day`, `pm25_mean_ug_m3`, `pm10_mean_ug_m3` (means of daily values); `rainfall_total_mm` (sum of daily totals). Small rounding differences are possible.

Monthly satellite proxies: `lst_day_mean_c`, `lst_night_mean_c` (synthetic daytime and nighttime land surface temperatures, degrees Celsius); `ndvi` (synthetic vegetation index), `ndbi` (synthetic built-up index), `ndwi` (synthetic water index), all dimensionless in [-1,1]. They are generated through heuristic relationships, not calculated from satellite bands. They must not be represented as observations or interpreted as actual local conditions.

## Integration constraints
- Use for UI development, ETL tests, demo charts, and experimental model plumbing only. Display a conspicuous Synthetic / Demo label; do not use these data to advise real users, issue alerts, estimate exposure or recommend safe activity windows. A model trained on these values learns generator assumptions, not real environmental relationships. Scores on these fixtures do not validate real-world performance.
- No validated UTCI, official AQI, measured flood risk, population exposure, hourly observations or current/forecast data included. Leave those fields unavailable unless a separate authentic source or validated computation is available. Do not interpolate monthly satellite indices into fictitious daily observations.
- Keep separate from authentic weather and satellite data. Never fall back silently from live feeds to these fixtures. Block real alert delivery and production database writes in demo mode.
- Replace with verified observations/reanalysis and actual satellite-derived indices before enabling real-user planning. Validate models using independent real data and attach uncertainty and timestamps.
