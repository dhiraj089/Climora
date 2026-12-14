/**
 * Heat Shield India — Historical Weather Data Bridge (Phase 2 -> Phase 3).
 *
 * Wraps the existing Phase 2 read-only SQLite services (`lib/weather/services.ts`)
 * into the standardized Phase 3 `EnvironmentalApiResponse` envelope while
 * strictly preserving the `SYNTHETIC` classification and separating it from
 * live API data and future satellite observations.
 */
import {
  getAnnualEnvironmentalSummaries,
  getDailyWeatherHistory,
  getMonthlyWeatherHistory,
} from "@/lib/weather/services"
import type {
  AnnualEnvironmentalSummary,
  StandardWeatherResponse,
  WeatherDailyRecord,
  WeatherMonthlyRecord,
} from "@/lib/weather/types"
import { CACHE_TTL_SECONDS, buildCacheMetadata } from "./cache"
import { PROVIDERS } from "./provenance"
import type {
  EnvironmentalApiResponse,
  EnvironmentalLocation,
} from "./types"

const INDIA_TIMEZONE = "Asia/Kolkata"

export interface HistoricalEnvironmentPayload {
  granularity: "monthly" | "daily" | "annual"
  historicalCityId: string
  recordCount: number
  periodStart: string
  periodEnd: string
  isSyntheticDevelopmentData: true
  records: Partial<WeatherMonthlyRecord>[] | Partial<WeatherDailyRecord>[] | AnnualEnvironmentalSummary[]
}

/**
 * Retrieves Phase 2 synthetic historical data (2021-2025) for a location.
 * Returns UNAVAILABLE cleanly if the location is not in the 20-city historical registry.
 */
export function getHistoricalEnvironmentData(params: {
  location: EnvironmentalLocation
  granularity?: "monthly" | "daily" | "annual"
  year?: number
  month?: number
  startDate?: string
  endDate?: string
  limit?: number
  offset?: number
}): EnvironmentalApiResponse<HistoricalEnvironmentPayload> {
  const fetchTimestamp = new Date().toISOString()
  const granularity = params.granularity ?? "monthly"
  const { location } = params

  if (!location.historicalCityId) {
    return {
      ok: false,
      location,
      coordinates: { latitude: location.latitude, longitude: location.longitude },
      provider: PROVIDERS.HISTORICAL_SYNTHETIC,
      dataClassification: "UNAVAILABLE",
      modelTimestamp: null,
      timezone: INDIA_TIMEZONE,
      fetchTimestamp,
      units: {},
      data: null,
      cache: buildCacheMetadata({
        status: "UNAVAILABLE",
        ttlSeconds: CACHE_TTL_SECONDS.historicalLocal,
        cachedAtMs: null,
        expiresAtMs: null,
      }),
      freshness: "UNAVAILABLE",
      spatialResolution: "City-center point (20-city historical registry only)",
      limitations: [
        `Location '${location.displayName}' is not part of the 20-city 2021–2025 synthetic historical dataset.`,
        "Live weather, 48-hour forecast, and air quality remain available via Open-Meteo for any Indian location.",
      ],
      error: {
        code: "HISTORICAL_DATA_NOT_AVAILABLE_FOR_LOCATION",
        message: `No historical dataset records exist for '${location.displayName}'.`,
        httpStatus: 404,
        retryable: false,
      },
    }
  }

  try {
    const filter = {
      cityId: location.historicalCityId,
      year: params.year,
      month: params.month,
      startDate: params.startDate,
      endDate: params.endDate,
      limit: params.limit,
      offset: params.offset,
    }

    let raw:
      | StandardWeatherResponse<Partial<WeatherMonthlyRecord>>
      | StandardWeatherResponse<Partial<WeatherDailyRecord>>
      | StandardWeatherResponse<AnnualEnvironmentalSummary>

    if (granularity === "daily") {
      raw = getDailyWeatherHistory(filter)
    } else if (granularity === "annual") {
      raw = getAnnualEnvironmentalSummaries(filter)
    } else {
      raw = getMonthlyWeatherHistory(filter)
    }

    const nowMs = Date.now()
    return {
      ok: true,
      location,
      coordinates: { latitude: location.latitude, longitude: location.longitude },
      provider: PROVIDERS.HISTORICAL_SYNTHETIC,
      dataClassification: "SYNTHETIC",
      modelTimestamp: "2021-01-01 to 2025-12-31",
      timezone: INDIA_TIMEZONE,
      fetchTimestamp,
      units: raw.units,
      data: {
        granularity,
        historicalCityId: location.historicalCityId,
        recordCount: raw.recordCount,
        periodStart: raw.requestedPeriod.availableStartDate,
        periodEnd: raw.requestedPeriod.availableEndDate,
        isSyntheticDevelopmentData: true,
        records: raw.records,
      },
      cache: buildCacheMetadata({
        status: "CACHED",
        ttlSeconds: CACHE_TTL_SECONDS.historicalLocal,
        cachedAtMs: nowMs,
        expiresAtMs: nowMs + CACHE_TTL_SECONDS.historicalLocal * 1000,
      }),
      freshness: "HISTORICAL_STATIC",
      spatialResolution: "Approximate city-center coordinates (20 selected Indian cities)",
      limitations: [
        ...raw.limitations,
        "SYNTHETIC development dataset — strictly separated from live Open-Meteo APIs and future satellite observations.",
      ],
      error: null,
    }
  } catch (err) {
    return {
      ok: false,
      location,
      coordinates: { latitude: location.latitude, longitude: location.longitude },
      provider: PROVIDERS.HISTORICAL_SYNTHETIC,
      dataClassification: "UNAVAILABLE",
      modelTimestamp: null,
      timezone: INDIA_TIMEZONE,
      fetchTimestamp,
      units: {},
      data: null,
      cache: buildCacheMetadata({
        status: "UNAVAILABLE",
        ttlSeconds: CACHE_TTL_SECONDS.historicalLocal,
        cachedAtMs: null,
        expiresAtMs: null,
      }),
      freshness: "UNAVAILABLE",
      spatialResolution: "City-center point",
      limitations: ["Failed to query local read-only SQLite historical weather store."],
      error: {
        code: "HISTORICAL_STORE_ERROR",
        message: err instanceof Error ? err.message : "Failed to read historical weather store.",
        httpStatus: 500,
        retryable: false,
      },
    }
  }
}
