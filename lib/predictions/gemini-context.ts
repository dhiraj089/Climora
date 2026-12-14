/**
 * Heat Shield India — Phase 5 Structured Gemini AI Environmental Context Builder.
 *
 * Prepares a strictly provenance-labeled environmental context payload for the
 * existing Gemini AI assistant (for future integration in Phase 6 without
 * modifying the existing chatbot UI during Phase 5).
 *
 * STRICT GOVERNANCE:
 *   - Gemini explains existing environmental data; it NEVER invents measurements
 *     or replaces scientific prediction models.
 *   - Authentic live weather, 48h forecast, air quality, and scientific heat
 *     stress are strictly separated from EXPERIMENTAL_SYNTHETIC model outputs.
 *   - Official IMD/NDMA weather and emergency warnings always take priority.
 */
import {
  getAirQuality,
  getCurrentWeather,
  getWeatherForecast48h,
  resolveLocationFromParams,
} from "@/lib/environment"
import { getSatelliteAvailability } from "@/lib/geospatial"
import { evaluateScientificHeatStress } from "./heat-stress-service"
import { getModelRegistry, getShapExplanation } from "./registry"

export interface GeminiEnvironmentalContext {
  generatedAt: string
  selectedCity: {
    locationId: string
    displayName: string
    stateName: string | null
    latitude: number
    longitude: number
  }
  authoritativeGuidancePriority: string
  authenticLiveContext: {
    currentWeather: unknown
    forecast48hSummary: unknown
    airQuality: unknown
    scientificHeatStress: unknown
    authenticSatelliteStatus: unknown
  }
  experimentalResearchContext: {
    warning: string
    allowedForPublicSafetyGuidance: false
    modelRegistrySummary: Array<{
      modelId: string
      domain: string
      status: string
      deploymentEligibility: string
    }>
    lstDayTopShapDrivers: unknown[]
  }
  assistantInstructions: string[]
}

export async function buildGeminiEnvironmentalContext(params: {
  city?: string | null
  lat?: number | null
  lon?: number | null
}): Promise<GeminiEnvironmentalContext | null> {
  const resolved = resolveLocationFromParams({
    cityId: params.city ?? undefined,
    lat: params.lat ?? undefined,
    lon: params.lon ?? undefined,
  })
  const location = resolved.location
  if (!location) return null

  const [currentWeather, forecast48h, airQuality] = await Promise.all([
    getCurrentWeather(location).catch(() => null),
    getWeatherForecast48h(location).catch(() => null),
    getAirQuality(location).catch(() => null),
  ])

  const curr = currentWeather?.data?.current ?? null
  const heatStress = evaluateScientificHeatStress({
    cityId: location.historicalCityId,
    displayName: location.displayName,
    state: location.stateName,
    latitude: location.latitude,
    longitude: location.longitude,
    airTempC: curr?.temperature2m ?? null,
    relativeHumidityPct: curr?.relativeHumidity2m ?? null,
    windSpeed10mKmh: curr?.windSpeed10m ?? null,
    nwpApparentTempC: curr?.apparentTemperature ?? null,
    inputDataSources: curr
      ? ["Open-Meteo NWP current weather (MODEL_ESTIMATED)"]
      : ["Live weather unavailable"],
  })

  const satStatus = getSatelliteAvailability()
  const registry = getModelRegistry()
  const lstShap = getShapExplanation("lst_day_experimental_v1") as Record<string, any> | null

  const hourly = forecast48h?.data?.hourly ?? []
  const rain24h = hourly
    .slice(0, 24)
    .reduce((acc, h) => acc + (h.precipitation ?? 0), 0)
  const rain48h = hourly
    .slice(0, 48)
    .reduce((acc, h) => acc + (h.precipitation ?? 0), 0)

  return {
    generatedAt: new Date().toISOString(),
    selectedCity: {
      locationId: location.locationId,
      displayName: location.displayName,
      stateName: location.stateName,
      latitude: location.latitude,
      longitude: location.longitude,
    },
    authoritativeGuidancePriority:
      "Official IMD (India Meteorological Department), NDMA, and local municipal emergency warnings always take priority over all model outputs.",
    authenticLiveContext: {
      currentWeather: currentWeather?.ok && curr
        ? {
            fetchTimestamp: currentWeather.fetchTimestamp,
            freshness: currentWeather.freshness,
            classification: currentWeather.dataClassification,
            current: curr,
          }
        : { status: "UNAVAILABLE" },
      forecast48hSummary: forecast48h?.ok && forecast48h.data
        ? {
            fetchTimestamp: forecast48h.fetchTimestamp,
            freshness: forecast48h.freshness,
            returnedHours: forecast48h.data.returnedHours,
            totalPrecipitation24hMm: Math.round(rain24h * 100) / 100,
            totalPrecipitation48hMm: Math.round(rain48h * 100) / 100,
          }
        : { status: "UNAVAILABLE" },
      airQuality: airQuality?.ok && airQuality.data
        ? {
            fetchTimestamp: airQuality.fetchTimestamp,
            freshness: airQuality.freshness,
            current: airQuality.data.current,
            aqiStandard: airQuality.data.aqiStandard,
          }
        : { status: "UNAVAILABLE" },
      scientificHeatStress: heatStress,
      authenticSatelliteStatus: satStatus,
    },
    experimentalResearchContext: {
      warning:
        "EXPERIMENTAL_SYNTHETIC models are trained on synthetic 2021-2023 data. NEVER present their outputs as real-world measurements or public safety advice.",
      allowedForPublicSafetyGuidance: false,
      modelRegistrySummary: (registry?.models ?? []).map((m) => ({
        modelId: m.model_id,
        domain: m.domain,
        status: m.status,
        deploymentEligibility: m.deployment_eligibility,
      })),
      lstDayTopShapDrivers: (lstShap?.global_feature_importance ?? []).slice(0, 5),
    },
    assistantInstructions: [
      "Explain ONLY the verified measurements, scientific heat stress calculations, and authentic forecasts present in authenticLiveContext.",
      "Never fabricate missing numbers, UTCI values, flood probabilities, or street-level hotspots.",
      "Always cite data timestamps and clearly label stale or unavailable sources.",
      "Never use experimentalResearchContext to give public safety or emergency advice.",
      "Defer to official IMD/NDMA advisories for heatwaves, heavy rainfall, and air quality emergencies.",
    ],
  }
}
