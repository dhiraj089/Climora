# Heat Shield India — Data Provenance & Classification Policy

## Standardized Data Classifications

Every Phase 3 environmental response attaches a top-level `dataClassification` and, where variables originate from different methods, per-variable `variableProvenance`:

| Classification | Meaning | Current Phase 3 Usage |
| --- | --- | --- |
| `OBSERVED` | Direct physical measurement or gazetteer reference | Open-Meteo GeoNames location coordinates |
| `REANALYSIS` | Historical meteorological reanalysis (e.g. ERA5-Land) | Reserved for future authentic historical integration |
| `SATELLITE_DERIVED` | Authentic Earth Observation remote sensing retrieval | Reserved for future Landsat/Sentinel-2/MODIS integration |
| `MODEL_ESTIMATED` | Numerical Weather Prediction (NWP) or CAMS atmospheric model output, or verified derived thermal indices | Open-Meteo current weather, CAMS current air quality, NOAA Heat Index, Stull Wet-Bulb |
| `FORECAST` | Future NWP or CAMS model forecast periods | Open-Meteo 48-hour weather forecast, daily summaries, 48-hour CAMS air quality forecast |
| `SYNTHETIC` | Programmatically generated development/demo data | Phase 2 5-year Weather Data (2021–2025, 20 cities) |
| `UNAVAILABLE` | Requested authentic variable or provider is unavailable or unconfigured | UTCI, Indian CPCB AQI, Satellite LST/NDVI/NDBI/NDWI, failed live requests without stale cache |

## Scientific Integrity Rules

1. **NWP Models vs. Direct Observations**: Current weather from Open-Meteo is classified as `MODEL_ESTIMATED`, never `OBSERVED`.
2. **US AQI vs. Indian CPCB AQI**: Open-Meteo `us_aqi` is explicitly labeled `US_EPA_AQI` with US EPA categories. Indian CPCB AQI is reported as `UNAVAILABLE` until official 24-hour/8-hour averaging and pollutant availability rules are implemented.
3. **Apparent Temperature vs. UTCI**: Open-Meteo `apparent_temperature` is never relabeled as UTCI. Authentic UTCI requires Mean Radiant Temperature (`Tmrt`) from directional shortwave and longwave radiation fluxes; because those inputs are unavailable from the standard forecast endpoint, `utciC` returns `null` with `classification: "UNAVAILABLE"`.
4. **Air/Soil Temperature vs. Satellite LST**: Open-Meteo `temperature_2m` and `soil_temperature_0cm` are never relabeled as satellite-derived Land Surface Temperature (LST). Current NDVI, NDBI, and NDWI are never fabricated from weather parameters.
5. **No Silent Synthetic Fallback**: When live APIs fail and no stale cache exists, the service returns `UNAVAILABLE` — never synthetic historical records or random numbers.
6. **Public Safety Separation**: Synthetic data and experimental ML outputs are strictly prohibited from driving real Twilio/public safety alerts.
