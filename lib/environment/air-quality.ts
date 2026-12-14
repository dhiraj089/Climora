/**
 * Heat Shield India — Live Air Quality Service (Open-Meteo / CAMS).
 *
 * Endpoint: https://air-quality-api.open-meteo.com/v1/air-quality
 *
 * Strictly enforces:
 *   - Explicit US AQI labeling (`US_EPA_AQI`); NEVER mislabels US AQI as India's
 *     official CPCB AQI or applies Indian AQI categories to US AQI numbers.
 *   - Explicit CAMS model-estimated classification (`MODEL_ESTIMATED` / `FORECAST`),
 *     NOT physical local street-level monitoring station readings.
 *   - Full attribution to Open-Meteo and Copernicus Atmosphere Monitoring Service (CAMS).
 */
import {
  CACHE_TTL_SECONDS,
  buildCacheMetadata,
  coordinateCacheKey,
  envCache,
} from "./cache"
import { getCurrentIstHourKey } from "./forecast"
import { fetchOfficialProviderJson, ProviderHttpError } from "./http"
import { PROVIDERS, describeUsAqiCategory } from "./provenance"
import type {
  AirQualityMetrics,
  AirQualityPayload,
  EnvironmentalApiResponse,
  EnvironmentalLocation,
  VariableProvenance,
} from "./types"
import { finiteNumberOrNull, stringOrNull } from "./validation"

const AIR_QUALITY_ENDPOINT = "https://air-quality-api.open-meteo.com/v1/air-quality"
const INDIA_TIMEZONE = "Asia/Kolkata"

export const OPEN_METEO_AQ_VARS = [
  "pm2_5",
  "pm10",
  "carbon_monoxide",
  "nitrogen_dioxide",
  "sulphur_dioxide",
  "ozone",
  "ammonia",
  "dust",
  "aerosol_optical_depth",
  "us_aqi",
  "european_aqi",
  "us_aqi_pm2_5",
  "us_aqi_pm10",
  "us_aqi_nitrogen_dioxide",
  "us_aqi_ozone",
  "us_aqi_sulphur_dioxide",
  "us_aqi_carbon_monoxide",
] as const

export const AIR_QUALITY_UNITS: Record<string, string> = {
  pm25: "μg/m³",
  pm10: "μg/m³",
  carbonMonoxide: "μg/m³",
  nitrogenDioxide: "μg/m³",
  sulphurDioxide: "μg/m³",
  ozone: "μg/m³",
  ammonia: "μg/m³",
  dust: "μg/m³",
  aerosolOpticalDepth: "unitless",
  usAqi: "US EPA AQI (0-500)",
  europeanAqi: "European AQI",
}

const AQ_SPATIAL_RESOLUTION =
  "~40 km global grid (Copernicus Atmosphere Monitoring Service / CAMS global atmospheric composition forecast)"

const AQ_LIMITATIONS = [
  "Air quality values are model-estimated atmospheric composition outputs from Copernicus CAMS (~40 km grid), NOT physical local CPCB/MPCB ground station measurements.",
  "Coarse spatial resolution cannot represent street-level traffic emissions, industrial plumes, or hyperlocal dust hotspots.",
  "AQI reported is US EPA AQI (`us_aqi`). It is NOT India's official CPCB National Air Quality Index (NAQI); Indian AQI categories must NOT be applied to these values.",
]

const AQ_VARIABLE_PROVENANCE: Record<string, VariableProvenance> = {
  currentAirQuality: {
    classification: "MODEL_ESTIMATED",
    provider: "Open-Meteo Air Quality API (Copernicus CAMS)",
    unit: "μg/m³ / US EPA AQI",
    spatialResolution: AQ_SPATIAL_RESOLUTION,
  },
  hourlyForecast: {
    classification: "FORECAST",
    provider: "Open-Meteo Air Quality API (Copernicus CAMS)",
    unit: "μg/m³ / US EPA AQI",
    spatialResolution: AQ_SPATIAL_RESOLUTION,
  },
  indianCpcbAqi: {
    classification: "UNAVAILABLE",
    provider: "None",
    unit: "CPCB NAQI",
    note: "Official CPCB AQI requires 24-hour/8-hour sub-index averaging and minimum pollutant availability rules; not computed from US AQI.",
  },
}

interface OpenMeteoAirQualityRawResponse {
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
}

interface CachedAirQualityBundle {
  payload: AirQualityPayload
  modelTimestamp: string
  timezone: string
  timezoneAbbreviation: string
}

/**
 * Fetches live model-estimated air quality + 48-hour hourly AQ forecast
 * from Open-Meteo Air Quality API (CAMS).
 */
export async function getAirQuality(
  location: EnvironmentalLocation,
  forecastHours = 48,
  options?: { bypassCache?: boolean }
): Promise<EnvironmentalApiResponse<AirQualityPayload>> {
  const fetchTimestamp = new Date().toISOString()
  const safeHours = Math.min(Math.max(Math.trunc(forecastHours) || 48, 1), 96)
  const cacheKey = coordinateCacheKey(
    "air-quality",
    location.latitude,
    location.longitude,
    `${safeHours}h`
  )

  if (!options?.bypassCache) {
    const fresh = envCache.getFresh<CachedAirQualityBundle>(cacheKey)
    if (fresh) {
      return {
        ok: true,
        location,
        coordinates: { latitude: location.latitude, longitude: location.longitude },
        provider: PROVIDERS.OPEN_METEO_AIR_QUALITY,
        dataClassification: "MODEL_ESTIMATED",
        variableProvenance: AQ_VARIABLE_PROVENANCE,
        modelTimestamp: fresh.value.modelTimestamp,
        timezone: fresh.value.timezone,
        timezoneAbbreviation: fresh.value.timezoneAbbreviation,
        fetchTimestamp,
        units: AIR_QUALITY_UNITS,
        data: fresh.value.payload,
        cache: buildCacheMetadata({
          status: "CACHED",
          ttlSeconds: CACHE_TTL_SECONDS.airQuality,
          cachedAtMs: fresh.entry.cachedAtMs,
          expiresAtMs: fresh.entry.expiresAtMs,
        }),
        freshness: "CACHED",
        spatialResolution: AQ_SPATIAL_RESOLUTION,
        limitations: AQ_LIMITATIONS,
        error: null,
      }
    }
  }

  try {
    const forecastDays = Math.min(Math.max(Math.ceil(safeHours / 24) + 2, 4), 5)
    const url = new URL(AIR_QUALITY_ENDPOINT)
    url.searchParams.set("latitude", String(location.latitude))
    url.searchParams.set("longitude", String(location.longitude))
    url.searchParams.set("current", OPEN_METEO_AQ_VARS.join(","))
    url.searchParams.set("hourly", OPEN_METEO_AQ_VARS.join(","))
    url.searchParams.set("timezone", INDIA_TIMEZONE)
    url.searchParams.set("past_days", "1")
    url.searchParams.set("forecast_days", String(forecastDays))

    const bundle = await envCache.dedupe(cacheKey, async (): Promise<CachedAirQualityBundle> => {
      const { data } = await fetchOfficialProviderJson<OpenMeteoAirQualityRawResponse>(
        url.toString(),
        {
          providerKey: "open_meteo_air_quality",
          timeoutMs: 8000,
          maxRetries: 2,
        }
      )

      const cur = data.current
      if (!cur || typeof cur !== "object") {
        throw new ProviderHttpError({
          code: "EMPTY_RESPONSE",
          message: "Open-Meteo Air Quality API returned an empty current block.",
          retryable: true,
        })
      }

      const currentTime = stringOrNull(cur.time) ?? fetchTimestamp
      const currentUsAqi = finiteNumberOrNull(cur.us_aqi, 0)

      const current: AirQualityMetrics = {
        time: currentTime,
        pm25: finiteNumberOrNull(cur.pm2_5, 1),
        pm10: finiteNumberOrNull(cur.pm10, 1),
        carbonMonoxide: finiteNumberOrNull(cur.carbon_monoxide, 1),
        nitrogenDioxide: finiteNumberOrNull(cur.nitrogen_dioxide, 1),
        sulphurDioxide: finiteNumberOrNull(cur.sulphur_dioxide, 1),
        ozone: finiteNumberOrNull(cur.ozone, 1),
        ammonia: finiteNumberOrNull(cur.ammonia, 1),
        dust: finiteNumberOrNull(cur.dust, 1),
        aerosolOpticalDepth: finiteNumberOrNull(cur.aerosol_optical_depth, 2),
        europeanAqi: finiteNumberOrNull(cur.european_aqi, 0),
        usAqi: currentUsAqi,
        usAqiCategory: describeUsAqiCategory(currentUsAqi),
        subIndices: {
          pm25: finiteNumberOrNull(cur.us_aqi_pm2_5, 0),
          pm10: finiteNumberOrNull(cur.us_aqi_pm10, 0),
          nitrogenDioxide: finiteNumberOrNull(cur.us_aqi_nitrogen_dioxide, 0),
          ozone: finiteNumberOrNull(cur.us_aqi_ozone, 0),
          sulphurDioxide: finiteNumberOrNull(cur.us_aqi_sulphur_dioxide, 0),
          carbonMonoxide: finiteNumberOrNull(cur.us_aqi_carbon_monoxide, 0),
        },
      }

      const hourly = data.hourly
      const times = Array.isArray(hourly?.time) ? hourly.time : []
      const currentHourKey = getCurrentIstHourKey()
      let startIdx = times.findIndex((t) => t >= currentHourKey)
      if (startIdx === -1) startIdx = 0
      const endIdx = Math.min(startIdx + safeHours, times.length)
      const historyStartIdx = Math.max(0, startIdx - 24)

      const getNum = (key: string, idx: number, decimals = 1): number | null => {
        const arr = hourly?.[key]
        return Array.isArray(arr) ? finiteNumberOrNull(arr[idx], decimals) : null
      }

      const buildPoint = (i: number): AirQualityMetrics => {
        const aqi = getNum("us_aqi", i, 0)
        return {
          time: times[i],
          pm25: getNum("pm2_5", i, 1),
          pm10: getNum("pm10", i, 1),
          carbonMonoxide: getNum("carbon_monoxide", i, 1),
          nitrogenDioxide: getNum("nitrogen_dioxide", i, 1),
          sulphurDioxide: getNum("sulphur_dioxide", i, 1),
          ozone: getNum("ozone", i, 1),
          ammonia: getNum("ammonia", i, 1),
          dust: getNum("dust", i, 1),
          aerosolOpticalDepth: getNum("aerosol_optical_depth", i, 2),
          europeanAqi: getNum("european_aqi", i, 0),
          usAqi: aqi,
          usAqiCategory: describeUsAqiCategory(aqi),
          subIndices: {
            pm25: getNum("us_aqi_pm2_5", i, 0),
            pm10: getNum("us_aqi_pm10", i, 0),
            nitrogenDioxide: getNum("us_aqi_nitrogen_dioxide", i, 0),
            ozone: getNum("us_aqi_ozone", i, 0),
            sulphurDioxide: getNum("us_aqi_sulphur_dioxide", i, 0),
            carbonMonoxide: getNum("us_aqi_carbon_monoxide", i, 0),
          },
        }
      }

      const hourlyHistory: AirQualityMetrics[] = []
      for (let i = historyStartIdx; i < startIdx; i++) {
        hourlyHistory.push(buildPoint(i))
      }

      const hourlyForecast: AirQualityMetrics[] = []
      for (let i = startIdx; i < endIdx; i++) {
        hourlyForecast.push(buildPoint(i))
      }

      return {
        payload: {
          current,
          hourlyHistory,
          hourlyForecast,
          aqiStandard: {
            activeStandard: "US_EPA_AQI",
            isIndianCpcbAqi: false,
            indianCpcbAqiStatus: "UNAVAILABLE",
            note:
              "Values follow the US EPA AQI scale as provided by Open-Meteo (`us_aqi`). " +
              "They are NOT Indian CPCB AQI values and must not be categorized using Indian CPCB breakpoints.",
          },
          modelResolutionNote: AQ_SPATIAL_RESOLUTION,
        },
        modelTimestamp: currentTime,
        timezone: data.timezone ?? INDIA_TIMEZONE,
        timezoneAbbreviation: data.timezone_abbreviation ?? "GMT+5:30",
      }
    })

    const entry = envCache.set(cacheKey, bundle, CACHE_TTL_SECONDS.airQuality)
    return {
      ok: true,
      location,
      coordinates: { latitude: location.latitude, longitude: location.longitude },
      provider: PROVIDERS.OPEN_METEO_AIR_QUALITY,
      dataClassification: "MODEL_ESTIMATED",
      variableProvenance: AQ_VARIABLE_PROVENANCE,
      modelTimestamp: bundle.modelTimestamp,
      timezone: bundle.timezone,
      timezoneAbbreviation: bundle.timezoneAbbreviation,
      fetchTimestamp,
      units: AIR_QUALITY_UNITS,
      data: bundle.payload,
      cache: buildCacheMetadata({
        status: options?.bypassCache ? "BYPASS" : "LIVE",
        ttlSeconds: CACHE_TTL_SECONDS.airQuality,
        cachedAtMs: entry.cachedAtMs,
        expiresAtMs: entry.expiresAtMs,
      }),
      freshness: "FRESH",
      spatialResolution: AQ_SPATIAL_RESOLUTION,
      limitations: AQ_LIMITATIONS,
      error: null,
    }
  } catch (err) {
    const httpErr = err instanceof ProviderHttpError ? err : null
    const stale = envCache.getStale<CachedAirQualityBundle>(cacheKey)
    if (stale) {
      return {
        ok: true,
        location,
        coordinates: { latitude: location.latitude, longitude: location.longitude },
        provider: PROVIDERS.OPEN_METEO_AIR_QUALITY,
        dataClassification: "MODEL_ESTIMATED",
        variableProvenance: AQ_VARIABLE_PROVENANCE,
        modelTimestamp: stale.value.modelTimestamp,
        timezone: stale.value.timezone,
        timezoneAbbreviation: stale.value.timezoneAbbreviation,
        fetchTimestamp,
        units: AIR_QUALITY_UNITS,
        data: stale.value.payload,
        cache: buildCacheMetadata({
          status: "STALE",
          ttlSeconds: CACHE_TTL_SECONDS.airQuality,
          cachedAtMs: stale.entry.cachedAtMs,
          expiresAtMs: stale.entry.expiresAtMs,
          staleFallbackUsed: true,
        }),
        freshness: "STALE",
        spatialResolution: AQ_SPATIAL_RESOLUTION,
        limitations: [
          ...AQ_LIMITATIONS,
          "Live air quality provider failed; returning last valid cached CAMS estimate marked STALE.",
        ],
        error: {
          code: httpErr?.code ?? "PROVIDER_ERROR",
          message: httpErr?.message ?? "Live air quality request failed; serving stale cached data.",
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
      provider: PROVIDERS.OPEN_METEO_AIR_QUALITY,
      dataClassification: "UNAVAILABLE",
      modelTimestamp: null,
      timezone: INDIA_TIMEZONE,
      fetchTimestamp,
      units: AIR_QUALITY_UNITS,
      data: null,
      cache: buildCacheMetadata({
        status: "UNAVAILABLE",
        ttlSeconds: CACHE_TTL_SECONDS.airQuality,
        cachedAtMs: null,
        expiresAtMs: null,
      }),
      freshness: "UNAVAILABLE",
      spatialResolution: AQ_SPATIAL_RESOLUTION,
      limitations: [
        ...AQ_LIMITATIONS,
        "No cached air quality exists; synthetic historical PM values are strictly NOT substituted.",
      ],
      error: {
        code: httpErr?.code ?? "PROVIDER_UNAVAILABLE",
        message: httpErr?.message ?? "Air quality provider is currently unavailable.",
        httpStatus: httpErr?.httpStatus ?? 503,
        retryable: httpErr?.retryable ?? true,
        providerMessage: httpErr?.providerMessage,
      },
    }
  }
}
