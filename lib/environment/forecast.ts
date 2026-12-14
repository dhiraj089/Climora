/**
 * Heat Shield India — Real 48-Hour Weather Forecast Service (Open-Meteo).
 *
 * Endpoint: https://api.open-meteo.com/v1/forecast
 *
 * Requests 4 forecast days (96 hourly steps in Asia/Kolkata) and slices the
 * exact next N consecutive hours (default 48) starting from the current IST
 * hour so it NEVER returns fewer than 48 hours even late at night.
 *
 * Preserves authentic provider NWP output. Never fabricates forecast values.
 */
import {
  CACHE_TTL_SECONDS,
  buildCacheMetadata,
  coordinateCacheKey,
  envCache,
} from "./cache"
import { fetchOfficialProviderJson, ProviderHttpError } from "./http"
import { PROVIDERS, describeWmoWeatherCode } from "./provenance"
import type {
  EnvironmentalApiResponse,
  EnvironmentalLocation,
  Forecast48hPayload,
  HourlyForecastPoint,
} from "./types"
import { finiteNumberOrNull } from "./validation"
import {
  CURRENT_WEATHER_UNITS,
  OPEN_METEO_DAILY_VARS,
  OPEN_METEO_HOURLY_VARS,
  parseDailySummaries,
  type OpenMeteoWeatherRawResponse,
} from "./weather"

const FORECAST_ENDPOINT = "https://api.open-meteo.com/v1/forecast"
const INDIA_TIMEZONE = "Asia/Kolkata"

const FORECAST_SPATIAL_RESOLUTION =
  "~9–25 km NWP grid (Open-Meteo best-match blend: ECMWF IFS / GFS / ICON for India)"

const FORECAST_LIMITATIONS = [
  "Forecast data is Numerical Weather Prediction (NWP) model output from Open-Meteo, not an official India Meteorological Department (IMD) public warning.",
  "Forecast uncertainty increases with lead time across the 48-hour horizon.",
  "Grid resolution (~9–25 km) smooths localized urban microclimates and convective rainfall spikes.",
]

/** Formats current wall-clock hour in Asia/Kolkata as "YYYY-MM-DDTHH:00" for direct comparison with Open-Meteo hourly timestamps. */
export function getCurrentIstHourKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(now)

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00"
  const hour = get("hour") === "24" ? "00" : get("hour")
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:00`
}

interface CachedForecastBundle {
  payload: Forecast48hPayload
  modelTimestamp: string
  timezone: string
  timezoneAbbreviation: string
  elevationMeters: number | null
}

/**
 * Retrieves the next `hours` (default 48) consecutive hourly weather forecast periods
 * starting from the current IST hour.
 */
export async function getWeatherForecast48h(
  location: EnvironmentalLocation,
  hours = 48,
  options?: { bypassCache?: boolean }
): Promise<EnvironmentalApiResponse<Forecast48hPayload>> {
  const fetchTimestamp = new Date().toISOString()
  const safeHours = Math.min(Math.max(Math.trunc(hours) || 48, 1), 96)
  const cacheKey = coordinateCacheKey(
    "weather:forecast",
    location.latitude,
    location.longitude,
    `${safeHours}h`
  )

  if (!options?.bypassCache) {
    const fresh = envCache.getFresh<CachedForecastBundle>(cacheKey)
    if (fresh) {
      return {
        ok: true,
        location: {
          ...location,
          elevationMeters: location.elevationMeters ?? fresh.value.elevationMeters,
        },
        coordinates: { latitude: location.latitude, longitude: location.longitude },
        provider: PROVIDERS.OPEN_METEO_FORECAST,
        dataClassification: "FORECAST",
        modelTimestamp: fresh.value.modelTimestamp,
        timezone: fresh.value.timezone,
        timezoneAbbreviation: fresh.value.timezoneAbbreviation,
        fetchTimestamp,
        units: CURRENT_WEATHER_UNITS,
        data: fresh.value.payload,
        cache: buildCacheMetadata({
          status: "CACHED",
          ttlSeconds: CACHE_TTL_SECONDS.forecast48h,
          cachedAtMs: fresh.entry.cachedAtMs,
          expiresAtMs: fresh.entry.expiresAtMs,
        }),
        freshness: "CACHED",
        spatialResolution: FORECAST_SPATIAL_RESOLUTION,
        limitations: FORECAST_LIMITATIONS,
        error: null,
      }
    }
  }

  try {
    // Request enough days so slicing from current IST hour always yields >= safeHours
    const forecastDays = Math.min(Math.max(Math.ceil(safeHours / 24) + 2, 4), 7)

    const url = new URL(FORECAST_ENDPOINT)
    url.searchParams.set("latitude", String(location.latitude))
    url.searchParams.set("longitude", String(location.longitude))
    url.searchParams.set("hourly", OPEN_METEO_HOURLY_VARS.join(","))
    url.searchParams.set("daily", OPEN_METEO_DAILY_VARS.join(","))
    url.searchParams.set("temperature_unit", "celsius")
    url.searchParams.set("wind_speed_unit", "kmh")
    url.searchParams.set("precipitation_unit", "mm")
    url.searchParams.set("timezone", INDIA_TIMEZONE)
    url.searchParams.set("forecast_days", String(forecastDays))

    const bundle = await envCache.dedupe(cacheKey, async (): Promise<CachedForecastBundle> => {
      const { data } = await fetchOfficialProviderJson<OpenMeteoWeatherRawResponse>(
        url.toString(),
        {
          providerKey: "open_meteo_forecast",
          timeoutMs: 8000,
          maxRetries: 2,
        }
      )

      const hourly = data.hourly
      const times = Array.isArray(hourly?.time) ? hourly.time : []
      if (times.length === 0) {
        throw new ProviderHttpError({
          code: "EMPTY_RESPONSE",
          message: "Open-Meteo returned no hourly forecast periods.",
          retryable: true,
        })
      }

      const currentHourKey = getCurrentIstHourKey()
      let startIndex = times.findIndex((t) => t >= currentHourKey)
      if (startIndex === -1) {
        startIndex = Math.max(0, times.length - safeHours)
      }

      const endIndex = Math.min(startIndex + safeHours, times.length)
      const getNum = (key: string, idx: number, decimals = 2): number | null => {
        const arr = hourly?.[key]
        return Array.isArray(arr) ? finiteNumberOrNull(arr[idx], decimals) : null
      }

      const points: HourlyForecastPoint[] = []
      for (let i = startIndex; i < endIndex; i++) {
        const code = getNum("weather_code", i, 0)
        const isDayRaw = getNum("is_day", i, 0)
        points.push({
          time: times[i],
          hourOffset: i - startIndex,
          temperature2m: getNum("temperature_2m", i, 1),
          apparentTemperature: getNum("apparent_temperature", i, 1),
          relativeHumidity2m: getNum("relative_humidity_2m", i, 0),
          dewPoint2m: getNum("dew_point_2m", i, 1),
          precipitation: getNum("precipitation", i, 2),
          rain: getNum("rain", i, 2),
          precipitationProbability: getNum("precipitation_probability", i, 0),
          windSpeed10m: getNum("wind_speed_10m", i, 1),
          windDirection10m: getNum("wind_direction_10m", i, 0),
          windGusts10m: getNum("wind_gusts_10m", i, 1),
          cloudCover: getNum("cloud_cover", i, 0),
          pressureMsl: getNum("pressure_msl", i, 1),
          surfacePressure: getNum("surface_pressure", i, 1),
          shortwaveRadiation: getNum("shortwave_radiation", i, 1),
          uvIndex: getNum("uv_index", i, 2),
          soilTemperature0cm: getNum("soil_temperature_0cm", i, 1),
          soilMoisture0To1cm: getNum("soil_moisture_0_to_1cm", i, 3),
          visibilityMeters: getNum("visibility", i, 0),
          weatherCode: code,
          weatherCondition: describeWmoWeatherCode(code),
          isDay: isDayRaw === null ? null : isDayRaw === 1,
        })
      }

      const daily = parseDailySummaries(data)

      return {
        payload: {
          forecastType: "NUMERICAL_WEATHER_MODEL_OUTPUT",
          requestedHours: safeHours,
          returnedHours: points.length,
          startTime: points[0]?.time ?? null,
          endTime: points[points.length - 1]?.time ?? null,
          hourly: points,
          daily,
        },
        modelTimestamp: points[0]?.time ?? fetchTimestamp,
        timezone: data.timezone ?? INDIA_TIMEZONE,
        timezoneAbbreviation: data.timezone_abbreviation ?? "GMT+5:30",
        elevationMeters: finiteNumberOrNull(data.elevation, 1),
      }
    })

    const entry = envCache.set(cacheKey, bundle, CACHE_TTL_SECONDS.forecast48h)
    return {
      ok: true,
      location: {
        ...location,
        elevationMeters: location.elevationMeters ?? bundle.elevationMeters,
      },
      coordinates: { latitude: location.latitude, longitude: location.longitude },
      provider: PROVIDERS.OPEN_METEO_FORECAST,
      dataClassification: "FORECAST",
      modelTimestamp: bundle.modelTimestamp,
      timezone: bundle.timezone,
      timezoneAbbreviation: bundle.timezoneAbbreviation,
      fetchTimestamp,
      units: CURRENT_WEATHER_UNITS,
      data: bundle.payload,
      cache: buildCacheMetadata({
        status: options?.bypassCache ? "BYPASS" : "LIVE",
        ttlSeconds: CACHE_TTL_SECONDS.forecast48h,
        cachedAtMs: entry.cachedAtMs,
        expiresAtMs: entry.expiresAtMs,
      }),
      freshness: "FRESH",
      spatialResolution: FORECAST_SPATIAL_RESOLUTION,
      limitations: FORECAST_LIMITATIONS,
      error: null,
    }
  } catch (err) {
    const httpErr = err instanceof ProviderHttpError ? err : null
    const stale = envCache.getStale<CachedForecastBundle>(cacheKey)
    if (stale) {
      return {
        ok: true,
        location: {
          ...location,
          elevationMeters: location.elevationMeters ?? stale.value.elevationMeters,
        },
        coordinates: { latitude: location.latitude, longitude: location.longitude },
        provider: PROVIDERS.OPEN_METEO_FORECAST,
        dataClassification: "FORECAST",
        modelTimestamp: stale.value.modelTimestamp,
        timezone: stale.value.timezone,
        timezoneAbbreviation: stale.value.timezoneAbbreviation,
        fetchTimestamp,
        units: CURRENT_WEATHER_UNITS,
        data: stale.value.payload,
        cache: buildCacheMetadata({
          status: "STALE",
          ttlSeconds: CACHE_TTL_SECONDS.forecast48h,
          cachedAtMs: stale.entry.cachedAtMs,
          expiresAtMs: stale.entry.expiresAtMs,
          staleFallbackUsed: true,
        }),
        freshness: "STALE",
        spatialResolution: FORECAST_SPATIAL_RESOLUTION,
        limitations: [
          ...FORECAST_LIMITATIONS,
          "Live forecast provider failed; returning last valid cached forecast marked STALE.",
        ],
        error: {
          code: httpErr?.code ?? "PROVIDER_ERROR",
          message: httpErr?.message ?? "Live forecast request failed; serving stale cached data.",
          httpStatus: httpErr?.httpStatus,
          retryable: httpErr?.retryable ?? true,
          providerMessage: httpErr?.providerMessage,
        },
      }
    }

    return {
      ok: false,
      location,
      coordinates: { latitude: location.latitude, longitude: location.longitude },
      provider: PROVIDERS.OPEN_METEO_FORECAST,
      dataClassification: "UNAVAILABLE",
      modelTimestamp: null,
      timezone: INDIA_TIMEZONE,
      fetchTimestamp,
      units: CURRENT_WEATHER_UNITS,
      data: null,
      cache: buildCacheMetadata({
        status: "UNAVAILABLE",
        ttlSeconds: CACHE_TTL_SECONDS.forecast48h,
        cachedAtMs: null,
        expiresAtMs: null,
      }),
      freshness: "UNAVAILABLE",
      spatialResolution: FORECAST_SPATIAL_RESOLUTION,
      limitations: [
        ...FORECAST_LIMITATIONS,
        "No cached forecast exists; synthetic values are strictly NOT substituted.",
      ],
      error: {
        code: httpErr?.code ?? "PROVIDER_UNAVAILABLE",
        message: httpErr?.message ?? "Forecast provider is currently unavailable.",
        httpStatus: httpErr?.httpStatus ?? 503,
        retryable: httpErr?.retryable ?? true,
        providerMessage: httpErr?.providerMessage,
      },
    }
  }
}
