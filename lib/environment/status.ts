/**
 * Heat Shield India — Live Data-Source Status Service.
 *
 * Reports authentic, verified connection status for:
 *   1. Historical Weather Data (Phase 2 SQLite 2021-2025 synthetic store)
 *   2. Open-Meteo Live Weather
 *   3. Open-Meteo 48-Hour Forecast
 *   4. Open-Meteo Air Quality (CAMS)
 *   5. India Location Search (Open-Meteo Geocoding)
 *   6. Future Satellite Data (LST / NDVI / NDBI / NDWI)
 *   7. Existing Environmental ML Models
 *
 * STRICT RULE: Never reports an external API as "Available" unless a real
 * request has succeeded. Never fabricates health-check results.
 */
import fs from "node:fs"
import { WEATHER_ML_MANIFEST_PATH, WEATHER_SQLITE_PATH, getWeatherDb } from "@/lib/weather/store"
import { getAirQuality } from "./air-quality"
import { getWeatherForecast48h } from "./forecast"
import { getProviderHealthRecord } from "./http"
import { DEFAULT_THANE_LOCATION, searchIndianLocations } from "./locations"
import { PROVIDERS } from "./provenance"
import type {
  DataSourceStatusEntry,
  LiveDataStatusPayload,
  SourceHealthStatus,
} from "./types"
import { getCurrentWeather } from "./weather"

function checkHistoricalSqliteStatus(): DataSourceStatusEntry {
  const checkedAt = new Date().toISOString()
  try {
    if (!fs.existsSync(WEATHER_SQLITE_PATH)) {
      return {
        id: "historical-weather-data",
        name: "Historical Weather Data (2021–2025)",
        category: "historical",
        status: "Unavailable",
        classification: "UNAVAILABLE",
        provider: PROVIDERS.HISTORICAL_SYNTHETIC.name,
        endpoint: "/api/environment/historical",
        lastCheckedAt: checkedAt,
        lastSuccessAt: null,
        latencyMs: null,
        details: "SQLite store not found on disk.",
        limitations: ["Run pipeline/weather_data_pipeline.py to rebuild the local store."],
      }
    }
    const start = Date.now()
    const db = getWeatherDb()
    const cityRow = db.prepare("SELECT COUNT(*) as c FROM cities").get() as { c: number }
    const monthlyRow = db.prepare("SELECT COUNT(*) as c FROM weather_monthly").get() as { c: number }
    const dailyRow = db.prepare("SELECT COUNT(*) as c FROM weather_daily").get() as { c: number }
    const latencyMs = Date.now() - start

    return {
      id: "historical-weather-data",
      name: "Historical Weather Data (2021–2025)",
      category: "historical",
      status: "Synthetic development data",
      classification: "SYNTHETIC",
      provider: PROVIDERS.HISTORICAL_SYNTHETIC.name,
      endpoint: "/api/environment/historical",
      lastCheckedAt: checkedAt,
      lastSuccessAt: checkedAt,
      latencyMs,
      details: `${cityRow.c} Indian cities, ${monthlyRow.c} monthly records, ${dailyRow.c} daily records (2021-01-01 to 2025-12-31).`,
      limitations: [
        "SYNTHETIC development dataset only; not authentic historical weather observations.",
      ],
    }
  } catch (err) {
    return {
      id: "historical-weather-data",
      name: "Historical Weather Data (2021–2025)",
      category: "historical",
      status: "Unavailable",
      classification: "UNAVAILABLE",
      provider: PROVIDERS.HISTORICAL_SYNTHETIC.name,
      endpoint: "/api/environment/historical",
      lastCheckedAt: checkedAt,
      lastSuccessAt: null,
      latencyMs: null,
      details: err instanceof Error ? err.message : "Failed to inspect local SQLite store.",
      limitations: [],
    }
  }
}

function checkExistingModelsStatus(): DataSourceStatusEntry {
  const checkedAt = new Date().toISOString()
  const manifestExists = fs.existsSync(WEATHER_ML_MANIFEST_PATH)
  return {
    id: "existing-environmental-models",
    name: "Existing Environmental Models",
    category: "models",
    status: manifestExists ? "Synthetic development data" : "Not configured",
    classification: manifestExists ? "SYNTHETIC" : "UNAVAILABLE",
    provider: "Heat Shield Experimental ML Foundation",
    endpoint: null,
    lastCheckedAt: checkedAt,
    lastSuccessAt: manifestExists ? checkedAt : null,
    latencyMs: 0,
    details: manifestExists
      ? "Experimental temporal train/val/test splits (2021–2025) prepared from synthetic Weather Data."
      : "ML manifest not found.",
    limitations: [
      "Experimental models trained on SYNTHETIC data are for development only and must not be used as official forecasts or public safety alerts.",
    ],
  }
}

function deriveProviderStatus(
  providerKey: string,
  liveResponse?: { ok: boolean; cache: { status: string }; error: { message: string } | null }
): { status: SourceHealthStatus; details: string } {
  if (liveResponse) {
    if (liveResponse.ok) {
      if (liveResponse.cache.status === "STALE") {
        return {
          status: "Stale",
          details: liveResponse.error?.message ?? "Serving stale cached response after upstream error.",
        }
      }
      if (liveResponse.cache.status === "CACHED") {
        return {
          status: "Cached",
          details: "Verified recent response served from application cache.",
        }
      }
      return {
        status: "Available",
        details: "Live upstream request succeeded.",
      }
    }
    return {
      status: "Unavailable",
      details: liveResponse.error?.message ?? "Upstream request failed.",
    }
  }

  const health = getProviderHealthRecord(providerKey)
  if (!health.lastCheckedAt) {
    return {
      status: "Unavailable",
      details: "Not yet verified in this server process. Call with ?probe=true to run a real connectivity check.",
    }
  }
  if (health.lastError) {
    return {
      status: health.lastSuccessAt ? "Stale" : "Unavailable",
      details: `Last request failed: ${health.lastError}`,
    }
  }
  return {
    status: "Available",
    details: `Last verified live request succeeded (${health.lastLatencyMs ?? 0}ms).`,
  }
}

/**
 * Returns transparent health status for all Heat Shield environmental data sources.
 * When `probeLive` is true, executes real requests against Open-Meteo endpoints
 * (using Thane as reference coordinates) to verify live connectivity.
 */
export async function getLiveDataStatus(options?: {
  probeLive?: boolean
}): Promise<LiveDataStatusPayload> {
  const probeLive = Boolean(options?.probeLive)
  const checkedAt = new Date().toISOString()

  let weatherRes: Awaited<ReturnType<typeof getCurrentWeather>> | undefined
  let forecastRes: Awaited<ReturnType<typeof getWeatherForecast48h>> | undefined
  let aqRes: Awaited<ReturnType<typeof getAirQuality>> | undefined
  let geoRes: Awaited<ReturnType<typeof searchIndianLocations>> | undefined

  if (probeLive) {
    ;[weatherRes, forecastRes, aqRes, geoRes] = await Promise.all([
      getCurrentWeather(DEFAULT_THANE_LOCATION),
      getWeatherForecast48h(DEFAULT_THANE_LOCATION, 48),
      getAirQuality(DEFAULT_THANE_LOCATION, 48),
      searchIndianLocations("Thane", 3),
    ])
  }

  const wHealth = getProviderHealthRecord("open_meteo_weather")
  const fHealth = getProviderHealthRecord("open_meteo_forecast")
  const aqHealth = getProviderHealthRecord("open_meteo_air_quality")
  const gHealth = getProviderHealthRecord("open_meteo_geocoding")

  const wStatus = deriveProviderStatus("open_meteo_weather", weatherRes)
  const fStatus = deriveProviderStatus("open_meteo_forecast", forecastRes)
  const aqStatus = deriveProviderStatus("open_meteo_air_quality", aqRes)
  const gStatus = deriveProviderStatus("open_meteo_geocoding", geoRes)

  const sources: DataSourceStatusEntry[] = [
    checkHistoricalSqliteStatus(),
    {
      id: "open-meteo-weather",
      name: "Open-Meteo Live Weather",
      category: "live_weather",
      status: wStatus.status,
      classification: wStatus.status === "Unavailable" ? "UNAVAILABLE" : "MODEL_ESTIMATED",
      provider: PROVIDERS.OPEN_METEO_WEATHER.name,
      endpoint: PROVIDERS.OPEN_METEO_WEATHER.endpoint,
      lastCheckedAt: wHealth.lastCheckedAt,
      lastSuccessAt: wHealth.lastSuccessAt,
      latencyMs: wHealth.lastLatencyMs,
      details: wStatus.details,
      limitations: [
        "NWP model estimate (~9–25 km grid); free tier is for non-commercial use only.",
      ],
    },
    {
      id: "open-meteo-forecast",
      name: "Open-Meteo 48-Hour Weather Forecast",
      category: "forecast",
      status: fStatus.status,
      classification: fStatus.status === "Unavailable" ? "UNAVAILABLE" : "FORECAST",
      provider: PROVIDERS.OPEN_METEO_FORECAST.name,
      endpoint: PROVIDERS.OPEN_METEO_FORECAST.endpoint,
      lastCheckedAt: fHealth.lastCheckedAt,
      lastSuccessAt: fHealth.lastSuccessAt,
      latencyMs: fHealth.lastLatencyMs,
      details: fStatus.details,
      limitations: [
        "Numerical weather model output (48 hourly steps from current IST hour); not an official IMD warning.",
      ],
    },
    {
      id: "open-meteo-air-quality",
      name: "Open-Meteo Air Quality (CAMS)",
      category: "air_quality",
      status: aqStatus.status,
      classification: aqStatus.status === "Unavailable" ? "UNAVAILABLE" : "MODEL_ESTIMATED",
      provider: PROVIDERS.OPEN_METEO_AIR_QUALITY.name,
      endpoint: PROVIDERS.OPEN_METEO_AIR_QUALITY.endpoint,
      lastCheckedAt: aqHealth.lastCheckedAt,
      lastSuccessAt: aqHealth.lastSuccessAt,
      latencyMs: aqHealth.lastLatencyMs,
      details: aqStatus.details,
      limitations: [
        "CAMS global model (~40 km grid), not local CPCB ground station telemetry; reports US EPA AQI, not Indian CPCB AQI.",
      ],
    },
    {
      id: "india-location-search",
      name: "India Location Search (Open-Meteo Geocoding)",
      category: "location_search",
      status: gStatus.status,
      classification: gStatus.status === "Unavailable" ? "UNAVAILABLE" : "OBSERVED",
      provider: PROVIDERS.OPEN_METEO_GEOCODING.name,
      endpoint: PROVIDERS.OPEN_METEO_GEOCODING.endpoint,
      lastCheckedAt: gHealth.lastCheckedAt,
      lastSuccessAt: gHealth.lastSuccessAt,
      latencyMs: gHealth.lastLatencyMs,
      details: gStatus.details,
      limitations: [
        "Restricted to India (countryCode=IN). Covers cities, towns, districts, and selected localities/postcodes via GeoNames.",
      ],
    },
    {
      id: "future-satellite-data",
      name: "Authentic Satellite Data (LST, NDVI, NDBI, NDWI)",
      category: "satellite",
      status: "Not configured",
      classification: "UNAVAILABLE",
      provider: PROVIDERS.SATELLITE_FUTURE.name,
      endpoint: "/api/geospatial/availability",
      lastCheckedAt: checkedAt,
      lastSuccessAt: null,
      latencyMs: null,
      details:
        "Phase 4 satellite & geospatial foundation ready (SATELLITE_PROVIDER_NOT_CONFIGURED). Validated 2021–2025 SYNTHETIC monthly indices are served separately via /api/geospatial/satellite.",
      limitations: [
        "Air temperature and shallow soil temperature are never substituted for satellite-derived LST.",
        "Synthetic 2021–2025 monthly proxies are never substituted when authentic SATELLITE_DERIVED observations are requested.",
      ],
    },
    checkExistingModelsStatus(),
  ]

  return {
    checkedAt,
    probedLive: probeLive,
    sources,
  }
}
