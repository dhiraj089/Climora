/**
 * Heat Shield India — Authentic Live Weather Service (Open-Meteo).
 *
 * Endpoint: https://api.open-meteo.com/v1/forecast
 *
 * Retrieves verified current, current-hour supplemental, and daily variables
 * with explicit units (°C, km/h, mm, %, hPa, W/m²) in Asia/Kolkata timezone.
 *
 * Classifies NWP model outputs accurately as MODEL_ESTIMATED / FORECAST
 * (never mislabels numerical weather models as direct weather station OBSERVED).
 */
import {
  CACHE_TTL_SECONDS,
  buildCacheMetadata,
  coordinateCacheKey,
  envCache,
} from "./cache"
import { buildHeatStressAssessment } from "./heat-stress"
import { fetchOfficialProviderJson, ProviderHttpError } from "./http"
import { PROVIDERS, describeWmoWeatherCode } from "./provenance"
import { buildUnavailableSatellitePayload } from "./satellite"
import type {
  CurrentWeatherPayload,
  CurrentWeatherValues,
  DailyWeatherSummary,
  EnvironmentalApiResponse,
  EnvironmentalLocation,
  VariableProvenance,
} from "./types"
import { finiteNumberOrNull, stringOrNull } from "./validation"

const WEATHER_ENDPOINT = "https://api.open-meteo.com/v1/forecast"
const INDIA_TIMEZONE = "Asia/Kolkata"

export const OPEN_METEO_CURRENT_VARS = [
  "temperature_2m",
  "relative_humidity_2m",
  "apparent_temperature",
  "dew_point_2m",
  "precipitation",
  "rain",
  "weather_code",
  "cloud_cover",
  "pressure_msl",
  "surface_pressure",
  "wind_speed_10m",
  "wind_direction_10m",
  "wind_gusts_10m",
  "is_day",
] as const

export const OPEN_METEO_HOURLY_VARS = [
  "temperature_2m",
  "relative_humidity_2m",
  "apparent_temperature",
  "dew_point_2m",
  "precipitation",
  "rain",
  "weather_code",
  "cloud_cover",
  "pressure_msl",
  "surface_pressure",
  "wind_speed_10m",
  "wind_direction_10m",
  "wind_gusts_10m",
  "is_day",
  "precipitation_probability",
  "shortwave_radiation",
  "uv_index",
  "soil_temperature_0cm",
  "soil_moisture_0_to_1cm",
  "visibility",
] as const

export const OPEN_METEO_DAILY_VARS = [
  "temperature_2m_max",
  "temperature_2m_min",
  "apparent_temperature_max",
  "apparent_temperature_min",
  "precipitation_sum",
  "precipitation_probability_max",
  "wind_speed_10m_max",
  "sunrise",
  "sunset",
  "uv_index_max",
] as const

export const CURRENT_WEATHER_UNITS: Record<string, string> = {
  temperature2m: "°C",
  relativeHumidity2m: "%",
  apparentTemperature: "°C",
  dewPoint2m: "°C",
  precipitation: "mm",
  rain: "mm",
  weatherCode: "WMO code",
  cloudCover: "%",
  pressureMsl: "hPa",
  surfacePressure: "hPa",
  windSpeed10m: "km/h",
  windDirection10m: "°",
  windGusts10m: "km/h",
  precipitationProbability: "%",
  shortwaveRadiation: "W/m²",
  uvIndex: "index",
  soilTemperature0cm: "°C",
  soilMoisture0To1cm: "m³/m³",
  visibilityMeters: "m",
  heatIndexC: "°C",
  wetBulbTemperatureC: "°C",
}

const WEATHER_SPATIAL_RESOLUTION =
  "~9–25 km NWP grid (Open-Meteo best-match blend: ECMWF IFS / GFS / ICON for India)"

const WEATHER_LIMITATIONS = [
  "Current weather values are Numerical Weather Prediction (NWP) model estimates/nowcasts, not direct local meteorological station readings.",
  "Spatial resolution (~9–25 km) does not resolve street-level microclimates or urban canyon heat islands.",
  "Satellite LST, NDVI, NDBI, and NDWI are UNAVAILABLE from Open-Meteo; air and soil temperatures are never substituted as satellite LST.",
  "UTCI is UNAVAILABLE because directional radiation inputs required for Mean Radiant Temperature (Tmrt) are not provided by this endpoint.",
]

const CURRENT_VARIABLE_PROVENANCE: Record<string, VariableProvenance> = {
  currentWeather: {
    classification: "MODEL_ESTIMATED",
    provider: "Open-Meteo Weather Forecast API (NWP)",
    unit: "See units map",
    spatialResolution: WEATHER_SPATIAL_RESOLUTION,
  },
  dailySummary: {
    classification: "FORECAST",
    provider: "Open-Meteo Weather Forecast API (NWP)",
    unit: "See units map",
    spatialResolution: WEATHER_SPATIAL_RESOLUTION,
  },
  heatIndexC: {
    classification: "MODEL_ESTIMATED",
    provider: "Derived via NOAA Rothfusz (1990) from Open-Meteo T & RH",
    unit: "°C",
  },
  wetBulbTemperatureC: {
    classification: "MODEL_ESTIMATED",
    provider: "Derived via Stull (2011) from Open-Meteo T & RH",
    unit: "°C",
  },
  utciC: {
    classification: "UNAVAILABLE",
    provider: "None",
    unit: "°C",
    note: "Requires directional radiation / Mean Radiant Temperature (Tmrt).",
  },
  satelliteMetrics: {
    classification: "UNAVAILABLE",
    provider: "Pending authentic satellite pipeline",
    unit: "°C / index",
    note: "LST, NDVI, NDBI, NDWI are not derived from weather APIs.",
  },
}

export interface OpenMeteoWeatherRawResponse {
  latitude: number
  longitude: number
  elevation?: number
  timezone?: string
  timezone_abbreviation?: string
  current?: Record<string, unknown>
  hourly?: {
    time?: string[]
    [key: string]: unknown
  }
  daily?: {
    time?: string[]
    [key: string]: unknown
  }
}

export function parseDailySummaries(raw: OpenMeteoWeatherRawResponse): DailyWeatherSummary[] {
  const daily = raw.daily
  const times = Array.isArray(daily?.time) ? daily.time : []
  const getNum = (key: string, idx: number, decimals = 2): number | null => {
    const arr = daily?.[key]
    return Array.isArray(arr) ? finiteNumberOrNull(arr[idx], decimals) : null
  }
  const getStr = (key: string, idx: number): string | null => {
    const arr = daily?.[key]
    return Array.isArray(arr) ? stringOrNull(arr[idx]) : null
  }

  return times.map((date, idx) => ({
    date,
    temperature2mMax: getNum("temperature_2m_max", idx, 1),
    temperature2mMin: getNum("temperature_2m_min", idx, 1),
    apparentTemperatureMax: getNum("apparent_temperature_max", idx, 1),
    apparentTemperatureMin: getNum("apparent_temperature_min", idx, 1),
    precipitationSum: getNum("precipitation_sum", idx, 2),
    precipitationProbabilityMax: getNum("precipitation_probability_max", idx, 0),
    windSpeed10mMax: getNum("wind_speed_10m_max", idx, 1),
    sunrise: getStr("sunrise", idx),
    sunset: getStr("sunset", idx),
    uvIndexMax: getNum("uv_index_max", idx, 2),
  }))
}

/** Finds the hourly index closest to (and <=) the current timestamp string "YYYY-MM-DDTHH:MM". */
function findMatchingHourIndex(hourlyTimes: string[], currentTime: string): number {
  if (hourlyTimes.length === 0) return -1
  const currentHourPrefix = currentTime.slice(0, 13) // "YYYY-MM-DDTHH"
  const exactIdx = hourlyTimes.findIndex((t) => t.startsWith(currentHourPrefix))
  if (exactIdx !== -1) return exactIdx
  return 0
}

interface CachedWeatherBundle {
  payload: CurrentWeatherPayload
  modelTimestamp: string
  timezone: string
  timezoneAbbreviation: string
  elevationMeters: number | null
}

/**
 * Fetches live current weather + daily summary for any Indian location.
 */
export async function getCurrentWeather(
  location: EnvironmentalLocation,
  options?: { bypassCache?: boolean }
): Promise<EnvironmentalApiResponse<CurrentWeatherPayload>> {
  const fetchTimestamp = new Date().toISOString()
  const cacheKey = coordinateCacheKey("weather:current", location.latitude, location.longitude)

  if (!options?.bypassCache) {
    const fresh = envCache.getFresh<CachedWeatherBundle>(cacheKey)
    if (fresh) {
      const enrichedLocation: EnvironmentalLocation = {
        ...location,
        elevationMeters: location.elevationMeters ?? fresh.value.elevationMeters,
      }
      return {
        ok: true,
        location: enrichedLocation,
        coordinates: { latitude: location.latitude, longitude: location.longitude },
        provider: PROVIDERS.OPEN_METEO_WEATHER,
        dataClassification: "MODEL_ESTIMATED",
        variableProvenance: CURRENT_VARIABLE_PROVENANCE,
        modelTimestamp: fresh.value.modelTimestamp,
        timezone: fresh.value.timezone,
        timezoneAbbreviation: fresh.value.timezoneAbbreviation,
        fetchTimestamp,
        units: CURRENT_WEATHER_UNITS,
        data: fresh.value.payload,
        cache: buildCacheMetadata({
          status: "CACHED",
          ttlSeconds: CACHE_TTL_SECONDS.currentWeather,
          cachedAtMs: fresh.entry.cachedAtMs,
          expiresAtMs: fresh.entry.expiresAtMs,
        }),
        freshness: "CACHED",
        spatialResolution: WEATHER_SPATIAL_RESOLUTION,
        limitations: WEATHER_LIMITATIONS,
        error: null,
      }
    }
  }

  try {
    const url = new URL(WEATHER_ENDPOINT)
    url.searchParams.set("latitude", String(location.latitude))
    url.searchParams.set("longitude", String(location.longitude))
    url.searchParams.set("current", OPEN_METEO_CURRENT_VARS.join(","))
    url.searchParams.set("hourly", OPEN_METEO_HOURLY_VARS.join(","))
    url.searchParams.set("daily", OPEN_METEO_DAILY_VARS.join(","))
    url.searchParams.set("temperature_unit", "celsius")
    url.searchParams.set("wind_speed_unit", "kmh")
    url.searchParams.set("precipitation_unit", "mm")
    url.searchParams.set("timezone", INDIA_TIMEZONE)
    url.searchParams.set("forecast_days", "3")

    const bundle = await envCache.dedupe(cacheKey, async (): Promise<CachedWeatherBundle> => {
      const { data } = await fetchOfficialProviderJson<OpenMeteoWeatherRawResponse>(
        url.toString(),
        {
          providerKey: "open_meteo_weather",
          timeoutMs: 8000,
          maxRetries: 2,
        }
      )

      const cur = data.current
      if (!cur || typeof cur !== "object") {
        throw new ProviderHttpError({
          code: "EMPTY_RESPONSE",
          message: "Open-Meteo returned an empty current weather block.",
          retryable: true,
        })
      }

      const currentTime = stringOrNull(cur.time) ?? fetchTimestamp
      const hourlyTimes = Array.isArray(data.hourly?.time) ? data.hourly.time : []
      const hIdx = findMatchingHourIndex(hourlyTimes, currentTime)
      const hourlyNum = (key: string, decimals = 2): number | null => {
        if (hIdx < 0) return null
        const arr = data.hourly?.[key]
        return Array.isArray(arr) ? finiteNumberOrNull(arr[hIdx], decimals) : null
      }

      const weatherCode = finiteNumberOrNull(cur.weather_code, 0)
      const isDayRaw = finiteNumberOrNull(cur.is_day, 0)
      const temp2m = finiteNumberOrNull(cur.temperature_2m, 1)
      const rh2m = finiteNumberOrNull(cur.relative_humidity_2m, 0)
      const apparentTemp = finiteNumberOrNull(cur.apparent_temperature, 1)

      const current: CurrentWeatherValues = {
        time: currentTime,
        intervalSeconds: finiteNumberOrNull(cur.interval, 0),
        temperature2m: temp2m,
        relativeHumidity2m: rh2m,
        apparentTemperature: apparentTemp,
        dewPoint2m: finiteNumberOrNull(cur.dew_point_2m, 1),
        precipitation: finiteNumberOrNull(cur.precipitation, 2),
        rain: finiteNumberOrNull(cur.rain, 2),
        weatherCode,
        weatherCondition: describeWmoWeatherCode(weatherCode),
        cloudCover: finiteNumberOrNull(cur.cloud_cover, 0),
        pressureMsl: finiteNumberOrNull(cur.pressure_msl, 1),
        surfacePressure: finiteNumberOrNull(cur.surface_pressure, 1),
        windSpeed10m: finiteNumberOrNull(cur.wind_speed_10m, 1),
        windDirection10m: finiteNumberOrNull(cur.wind_direction_10m, 0),
        windGusts10m: finiteNumberOrNull(cur.wind_gusts_10m, 1),
        isDay: isDayRaw === null ? null : isDayRaw === 1,
        precipitationProbability: hourlyNum("precipitation_probability", 0),
        shortwaveRadiation: hourlyNum("shortwave_radiation", 1),
        uvIndex: hourlyNum("uv_index", 2),
        soilTemperature0cm: hourlyNum("soil_temperature_0cm", 1),
        soilMoisture0To1cm: hourlyNum("soil_moisture_0_to_1cm", 3),
        visibilityMeters: hourlyNum("visibility", 0),
      }

      const daily = parseDailySummaries(data)
      const heatStress = buildHeatStressAssessment({
        temperature2m: temp2m,
        relativeHumidity2m: rh2m,
        apparentTemperature: apparentTemp,
      })

      return {
        payload: {
          current,
          today: daily[0] ?? null,
          daily,
          heatStress,
          satelliteStatus: buildUnavailableSatellitePayload(),
        },
        modelTimestamp: currentTime,
        timezone: data.timezone ?? INDIA_TIMEZONE,
        timezoneAbbreviation: data.timezone_abbreviation ?? "GMT+5:30",
        elevationMeters: finiteNumberOrNull(data.elevation, 1),
      }
    })

    const entry = envCache.set(cacheKey, bundle, CACHE_TTL_SECONDS.currentWeather)
    const enrichedLocation: EnvironmentalLocation = {
      ...location,
      elevationMeters: location.elevationMeters ?? bundle.elevationMeters,
    }

    return {
      ok: true,
      location: enrichedLocation,
      coordinates: { latitude: location.latitude, longitude: location.longitude },
      provider: PROVIDERS.OPEN_METEO_WEATHER,
      dataClassification: "MODEL_ESTIMATED",
      variableProvenance: CURRENT_VARIABLE_PROVENANCE,
      modelTimestamp: bundle.modelTimestamp,
      timezone: bundle.timezone,
      timezoneAbbreviation: bundle.timezoneAbbreviation,
      fetchTimestamp,
      units: CURRENT_WEATHER_UNITS,
      data: bundle.payload,
      cache: buildCacheMetadata({
        status: options?.bypassCache ? "BYPASS" : "LIVE",
        ttlSeconds: CACHE_TTL_SECONDS.currentWeather,
        cachedAtMs: entry.cachedAtMs,
        expiresAtMs: entry.expiresAtMs,
      }),
      freshness: "FRESH",
      spatialResolution: WEATHER_SPATIAL_RESOLUTION,
      limitations: WEATHER_LIMITATIONS,
      error: null,
    }
  } catch (err) {
    const httpErr = err instanceof ProviderHttpError ? err : null

    // Failure rule 1: Return last valid cached value clearly labeled as STALE
    const stale = envCache.getStale<CachedWeatherBundle>(cacheKey)
    if (stale) {
      return {
        ok: true,
        location: {
          ...location,
          elevationMeters: location.elevationMeters ?? stale.value.elevationMeters,
        },
        coordinates: { latitude: location.latitude, longitude: location.longitude },
        provider: PROVIDERS.OPEN_METEO_WEATHER,
        dataClassification: "MODEL_ESTIMATED",
        variableProvenance: CURRENT_VARIABLE_PROVENANCE,
        modelTimestamp: stale.value.modelTimestamp,
        timezone: stale.value.timezone,
        timezoneAbbreviation: stale.value.timezoneAbbreviation,
        fetchTimestamp,
        units: CURRENT_WEATHER_UNITS,
        data: stale.value.payload,
        cache: buildCacheMetadata({
          status: "STALE",
          ttlSeconds: CACHE_TTL_SECONDS.currentWeather,
          cachedAtMs: stale.entry.cachedAtMs,
          expiresAtMs: stale.entry.expiresAtMs,
          staleFallbackUsed: true,
        }),
        freshness: "STALE",
        spatialResolution: WEATHER_SPATIAL_RESOLUTION,
        limitations: [
          ...WEATHER_LIMITATIONS,
          "Live weather provider failed; returning last valid cached response clearly marked STALE.",
        ],
        error: {
          code: httpErr?.code ?? "PROVIDER_ERROR",
          message: httpErr?.message ?? "Live weather request failed; serving stale cached data.",
          httpStatus: httpErr?.httpStatus,
          retryable: httpErr?.retryable ?? true,
          providerMessage: httpErr?.providerMessage,
        },
      }
    }

    // Failure rule 4: No cached value exists -> UNAVAILABLE (never synthetic fallback)
    return {
      ok: false,
      location,
      coordinates: { latitude: location.latitude, longitude: location.longitude },
      provider: PROVIDERS.OPEN_METEO_WEATHER,
      dataClassification: "UNAVAILABLE",
      modelTimestamp: null,
      timezone: INDIA_TIMEZONE,
      fetchTimestamp,
      units: CURRENT_WEATHER_UNITS,
      data: null,
      cache: buildCacheMetadata({
        status: "UNAVAILABLE",
        ttlSeconds: CACHE_TTL_SECONDS.currentWeather,
        cachedAtMs: null,
        expiresAtMs: null,
      }),
      freshness: "UNAVAILABLE",
      spatialResolution: WEATHER_SPATIAL_RESOLUTION,
      limitations: [
        ...WEATHER_LIMITATIONS,
        "No cached live weather exists; synthetic historical data is strictly NOT substituted.",
      ],
      error: {
        code: httpErr?.code ?? "PROVIDER_UNAVAILABLE",
        message: httpErr?.message ?? "Live weather provider is currently unavailable.",
        httpStatus: httpErr?.httpStatus ?? 503,
        retryable: httpErr?.retryable ?? true,
        providerMessage: httpErr?.providerMessage,
      },
    }
  }
}
