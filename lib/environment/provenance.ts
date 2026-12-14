/**
 * Heat Shield India — Data Provenance, Attribution & Provider Registry.
 *
 * Centralizes official provider endpoints, attribution text, licensing terms,
 * spatial resolution metadata, and WMO weather code descriptions.
 */
import type { ProviderAttribution } from "./types"

export const PROVIDERS: Record<
  | "OPEN_METEO_WEATHER"
  | "OPEN_METEO_FORECAST"
  | "OPEN_METEO_AIR_QUALITY"
  | "OPEN_METEO_GEOCODING"
  | "OPEN_METEO_ARCHIVE"
  | "HISTORICAL_SYNTHETIC"
  | "SATELLITE_FUTURE",
  ProviderAttribution
> = {
  OPEN_METEO_WEATHER: {
    name: "Open-Meteo Weather Forecast API",
    endpoint: "https://api.open-meteo.com/v1/forecast",
    documentationUrl: "https://open-meteo.com/en/docs",
    attribution: "Weather data by Open-Meteo.com (NWP models including ECMWF IFS, GFS, ICON).",
    license: "CC BY 4.0 (Free API tier for non-commercial use only)",
    commercialUseNote:
      "Commercial or high-volume production deployments require a paid Open-Meteo commercial API license.",
  },
  OPEN_METEO_FORECAST: {
    name: "Open-Meteo 48-Hour Weather Forecast API",
    endpoint: "https://api.open-meteo.com/v1/forecast",
    documentationUrl: "https://open-meteo.com/en/docs",
    attribution: "Numerical Weather Prediction (NWP) forecast data by Open-Meteo.com.",
    license: "CC BY 4.0 (Free API tier for non-commercial use only)",
    commercialUseNote:
      "Commercial or high-volume production deployments require a paid Open-Meteo commercial API license.",
  },
  OPEN_METEO_AIR_QUALITY: {
    name: "Open-Meteo Air Quality API (CAMS)",
    endpoint: "https://air-quality-api.open-meteo.com/v1/air-quality",
    documentationUrl: "https://open-meteo.com/en/docs/air-quality-api",
    attribution:
      "Air quality model estimates by Open-Meteo.com using Copernicus Atmosphere Monitoring Service (CAMS) global forecasts.",
    license: "CC BY 4.0 / Copernicus CAMS License (Free API tier for non-commercial use only)",
    commercialUseNote:
      "Commercial deployments require an Open-Meteo commercial plan and compliance with Copernicus CAMS attribution.",
  },
  OPEN_METEO_GEOCODING: {
    name: "Open-Meteo Geocoding API (GeoNames)",
    endpoint: "https://geocoding-api.open-meteo.com/v1/search",
    documentationUrl: "https://open-meteo.com/en/docs/geocoding-api",
    attribution: "Location search by Open-Meteo.com using GeoNames geographic database.",
    license: "CC BY 4.0 (GeoNames & Open-Meteo free non-commercial tier)",
    commercialUseNote:
      "Commercial deployments require an Open-Meteo commercial API license.",
  },
  OPEN_METEO_ARCHIVE: {
    name: "Open-Meteo Historical Weather API (ERA5 Reanalysis)",
    endpoint: "https://archive-api.open-meteo.com/v1/archive",
    documentationUrl: "https://open-meteo.com/en/docs/historical-weather-api",
    attribution:
      "Historical weather reanalysis data by Open-Meteo.com (ECMWF ERA5 / ERA5-Land reanalysis).",
    license: "CC BY 4.0 (Free API tier for non-commercial use only)",
    commercialUseNote:
      "Reanalysis model output, not direct weather-station observations. Commercial or high-volume use requires an Open-Meteo commercial license.",
  },
  HISTORICAL_SYNTHETIC: {
    name: "Heat Shield 5-Year Synthetic Weather Dataset (2021-2025)",
    endpoint: "local://data/weather/heatshield_weather.sqlite",
    documentationUrl: "docs/WEATHER_DATA.md",
    attribution: "HeatShield synthetic generator v1 (seed 20261208) — development and demonstration only.",
    license: "Internal project synthetic dataset",
    commercialUseNote:
      "SYNTHETIC development data only. Must never be presented as authentic historical weather observations or used for public safety advisories.",
  },
  SATELLITE_FUTURE: {
    name: "Google Earth Engine Satellite & Geospatial Foundation (Optional Provider)",
    endpoint: "/api/geospatial/availability",
    documentationUrl: "docs/SATELLITE_DATA.md",
    attribution:
      "Prepared for USGS/NASA Landsat 8/9, ESA Copernicus Sentinel-2, NASA MODIS, USGS SRTM, ESA WorldCover, and JRC GHSL.",
    license: "USGS/NASA Public Domain, Copernicus Open Data, ESA & JRC CC BY 4.0 (attribution required)",
    commercialUseNote:
      "Optional Earth Engine provider; reports SATELLITE_PROVIDER_NOT_CONFIGURED / UNAVAILABLE until authenticated. Synthetic 2021-2025 proxies are served separately.",
  },
}

/** Standard WMO Weather Interpretation Codes (WW) returned by Open-Meteo. */
export const WMO_WEATHER_CODES: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  56: "Light freezing drizzle",
  57: "Dense freezing drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Light freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snow fall",
  73: "Moderate snow fall",
  75: "Heavy snow fall",
  77: "Snow grains",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  85: "Slight snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  99: "Thunderstorm with heavy hail",
}

export function describeWmoWeatherCode(code: number | null): string | null {
  if (code === null) return null
  return WMO_WEATHER_CODES[code] ?? `WMO weather code ${code}`
}

/** Official US EPA AQI breakpoints & categories (explicitly NOT Indian CPCB AQI). */
export function describeUsAqiCategory(usAqi: number | null): string | null {
  if (usAqi === null) return null
  if (usAqi <= 50) return "Good (US EPA AQI)"
  if (usAqi <= 100) return "Moderate (US EPA AQI)"
  if (usAqi <= 150) return "Unhealthy for Sensitive Groups (US EPA AQI)"
  if (usAqi <= 200) return "Unhealthy (US EPA AQI)"
  if (usAqi <= 300) return "Very Unhealthy (US EPA AQI)"
  return "Hazardous (US EPA AQI)"
}
