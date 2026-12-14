/**
 * Heat Shield India — Phase 6.4 Environmental Intelligence Map Aggregator Service.
 *
 * Unifies:
 *   - Phase 2: 2021–2025 20-city Synthetic Weather & Satellite-Proxy SQLite Archive
 *   - Phase 3: Authentic Open-Meteo Live/Past NWP Weather & Copernicus CAMS Air Quality
 *   - Phase 4: Google Earth Engine Authentic Satellite Availability & Observations
 *   - Phase 5: Scientific Heat Stress, Flood/Waterlogging Readiness, Cooling Scenarios
 *   - Phase 6.1.1: 36-Region (28 States + 8 UTs) India Monitoring Registry
 *   - Phase 6.3: Authentic Open-Meteo ERA5 Historical Reanalysis (for non-archive cities)
 *
 * STRICT SCIENTIFIC INTEGRITY:
 *   - Never fabricates hotspot counts, affected population, or cooling °C reductions.
 *   - Never substitutes 2m air temperature as Land Surface Temperature (LST).
 *   - Never applies CPCB AQI categories to US EPA AQI numbers.
 *   - Never presents synthetic 2021–2025 values as verified real observations.
 *   - Never shows missing data as Low severity.
 */
import { getSatelliteAvailability, getLatestValidSatelliteObservation } from "@/lib/geospatial"
import { analyzeCoolingInterventionScenario } from "@/lib/predictions/cooling-service"
import { evaluateFloodAndWaterloggingReadiness } from "@/lib/predictions/flood-service"
import { THANE_AREAS } from "@/lib/thane-areas"
import { getWeatherDb, toPlainRows } from "@/lib/weather/store"
import { indiaCityRegistry } from "@/lib/weather/cities"
import { CACHE_TTL_SECONDS, envCache } from "./cache"
import { buildHeatStressAssessment } from "./heat-stress"
import type { HeatPulseServiceState } from "./heat-pulse"
import { fetchOfficialProviderJson } from "./http"
import {
  ALL_36_INDIA_REGIONS,
  getAllIndiaLocations,
  getIndiaLocationById,
  getLocationsForState,
  getNationalRepresentativeLocations,
  normalizeIndianRegionName,
} from "./india-registry"
import { describeUsAqiCategory } from "./provenance"
import type { DataClassification, EnvironmentalLocation } from "./types"
import { finiteNumberOrNull } from "./validation"
import type {
  CoolingPotentialSubcard,
  EnvironmentalMapLayer,
  FiveYearPatternPoint,
  HeatMapPayload,
  HeatMapPoint,
  HeatMapTimeMode,
  HeatSubVariable,
  LayerLegendSpec,
  MapInterventionRow,
  MapScope,
  MapSeverityTier,
} from "./heat-map-types"

const WEATHER_ENDPOINT = "https://api.open-meteo.com/v1/forecast"
const AIR_QUALITY_ENDPOINT = "https://air-quality-api.open-meteo.com/v1/air-quality"
const ERA5_ARCHIVE_ENDPOINT = "https://archive-api.open-meteo.com/v1/archive"
const INDIA_TIMEZONE = "Asia/Kolkata"
const BATCH_CHUNK_SIZE = 25
const HIGH_HEAT_DAY_THRESHOLD_C = 40.0

const PRIORITY_NATIONAL_LABEL_IDS = new Set([
  "delhi",
  "jaipur",
  "lucknow",
  "ahmedabad",
  "bhopal",
  "kolkata",
  "mumbai",
  "nagpur",
  "hyderabad",
  "bengaluru",
  "chennai",
])

export const SEVERITY_COLORS: Record<MapSeverityTier, string> = {
  low: "#61AF50",
  moderate: "#F4CF43",
  high: "#F28A24",
  severe: "#E43B45",
  extreme: "#8A36B2",
  unavailable: "#94A3B8",
}

const MONTH_NAMES = [
  "Full Year",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const

export interface HeatMapQueryParams {
  state?: string | null
  cityId?: string | null
  locality?: string | null
  lat?: number | null
  lon?: number | null
  customName?: string | null
  layer?: EnvironmentalMapLayer
  heatSubVariable?: HeatSubVariable
  timeMode?: HeatMapTimeMode
  year?: number
  month?: number
  syntheticDemoMode?: boolean
  fiveYearTrend?: boolean
}

function round1(v: number | null): number | null {
  if (v === null || !Number.isFinite(v)) return null
  return Math.round(v * 10) / 10
}

function round2(v: number | null): number | null {
  if (v === null || !Number.isFinite(v)) return null
  return Math.round(v * 100) / 100
}

function round3(v: number | null): number | null {
  if (v === null || !Number.isFinite(v)) return null
  return Math.round(v * 1000) / 1000
}

function meanOf(values: Array<number | null>): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v))
  if (valid.length === 0) return null
  return valid.reduce((a, b) => a + b, 0) / valid.length
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

function getCurrentIstMonth(): number {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: INDIA_TIMEZONE,
      month: "numeric",
    }).formatToParts(new Date())
    const m = Number(parts.find((p) => p.type === "month")?.value)
    if (Number.isInteger(m) && m >= 1 && m <= 12) return m
  } catch {
    // fallback below
  }
  return new Date().getMonth() + 1
}

function resolveRegionArtworkKey(loc: EnvironmentalLocation): string {
  const city = loc.cityName.toLowerCase()
  const state = (loc.stateName ?? "").toLowerCase()
  if (city.includes("delhi") || state === "delhi") return "delhi"
  if (city.includes("mumbai") || city.includes("thane") || city.includes("navi mumbai")) return "mumbai"
  if (city.includes("jaipur") || city.includes("jodhpur") || state === "rajasthan") return "rajasthan"
  if (city.includes("bengaluru") || city.includes("mysuru")) return "bengaluru"
  if (city.includes("hyderabad")) return "hyderabad"
  if (city.includes("kolkata")) return "kolkata"
  if (
    state.includes("ladakh") ||
    state.includes("himachal") ||
    state.includes("uttarakhand") ||
    state.includes("sikkim") ||
    state.includes("arunachal") ||
    state.includes("jammu")
  ) {
    return "himalaya"
  }
  if (
    state.includes("kerala") ||
    state.includes("goa") ||
    state.includes("andaman") ||
    state.includes("lakshadweep") ||
    city.includes("chennai") ||
    city.includes("kochi") ||
    city.includes("visakhapatnam")
  ) {
    return "coastal"
  }
  return "generic"
}

/**
 * Layer-specific documented scientific severity classification.
 * Missing data ALWAYS maps to "unavailable" (never "low").
 */
function classifyLayerSeverity(params: {
  layer: EnvironmentalMapLayer
  heatSubVariable: HeatSubVariable
  value: number | null
  heatStressRefTempC: number | null
  isMonthlyRainfall: boolean
}): { tier: MapSeverityTier; label: string; glowWeight: number } {
  const { layer, heatSubVariable, value, heatStressRefTempC, isMonthlyRainfall } = params

  if (value === null || !Number.isFinite(value)) {
    return { tier: "unavailable", label: "Unavailable", glowWeight: 0 }
  }

  if (layer === "heat") {
    if (heatSubVariable === "lst") {
      // Surface thermal intensity (LST), explicitly separate from human health risk
      const weight = clamp01((value - 22) / 28)
      if (value < 30) return { tier: "low", label: "Low Surface Intensity", glowWeight: Math.max(0.12, weight) }
      if (value < 36) return { tier: "moderate", label: "Moderate Surface Heat", glowWeight: weight }
      if (value < 42) return { tier: "high", label: "High Surface Heat", glowWeight: weight }
      if (value < 47) return { tier: "severe", label: "Severe Surface Heat", glowWeight: weight }
      return { tier: "extreme", label: "Extreme Surface Heat", glowWeight: 1 }
    }
    // Air Temp / Human Heat Stress using NOAA HI / Apparent Temp thresholds when available
    const stressVal = heatStressRefTempC ?? value
    const weight = clamp01((stressVal - 18) / 28)
    if (stressVal < 27) return { tier: "low", label: "Low", glowWeight: Math.max(0.1, weight * 0.45) }
    if (stressVal < 32) return { tier: "moderate", label: "Moderate", glowWeight: Math.max(0.35, weight) }
    if (stressVal < 39) return { tier: "high", label: "High", glowWeight: Math.max(0.58, weight) }
    if (stressVal < 46) return { tier: "severe", label: "Severe", glowWeight: Math.max(0.8, weight) }
    return { tier: "extreme", label: "Extreme", glowWeight: 1 }
  }

  if (layer === "vegetation") {
    // Lower NDVI => higher urban vegetation deficit severity
    const weight = clamp01((0.65 - value) / 0.65)
    if (value >= 0.5) return { tier: "low", label: "Dense Canopy", glowWeight: 0.18 }
    if (value >= 0.35) return { tier: "moderate", label: "Moderate Vegetation", glowWeight: 0.4 }
    if (value >= 0.22) return { tier: "high", label: "Low Vegetation", glowWeight: 0.62 }
    if (value >= 0.1) return { tier: "severe", label: "Sparse Vegetation", glowWeight: 0.82 }
    return { tier: "extreme", label: "Critical Deficit", glowWeight: Math.max(0.92, weight) }
  }

  if (layer === "built_up") {
    const weight = clamp01((value + 0.1) / 0.55)
    if (value < 0.0) return { tier: "low", label: "Low Built-up", glowWeight: 0.18 }
    if (value < 0.15) return { tier: "moderate", label: "Moderate Built-up", glowWeight: 0.42 }
    if (value < 0.28) return { tier: "high", label: "High Built-up", glowWeight: 0.65 }
    if (value < 0.4) return { tier: "severe", label: "Dense Impervious", glowWeight: 0.84 }
    return { tier: "extreme", label: "Intense Urban Core", glowWeight: Math.max(0.95, weight) }
  }

  if (layer === "rainfall") {
    if (isMonthlyRainfall) {
      const weight = clamp01(value / 450)
      if (value < 25) return { tier: "low", label: "Dry / Light", glowWeight: 0.16 }
      if (value < 100) return { tier: "moderate", label: "Moderate Monthly", glowWeight: 0.38 }
      if (value < 250) return { tier: "high", label: "Heavy Monthly", glowWeight: 0.64 }
      if (value < 450) return { tier: "severe", label: "Very Heavy Monthly", glowWeight: 0.84 }
      return { tier: "extreme", label: "Extreme Monthly", glowWeight: Math.max(0.95, weight) }
    }
    // IMD 24h rainfall intensity classes
    const weight = clamp01(value / 120)
    if (value < 2.5) return { tier: "low", label: "Dry / Trace", glowWeight: value > 0 ? 0.2 : 0.08 }
    if (value < 15.6) return { tier: "moderate", label: "Light Rain", glowWeight: 0.4 }
    if (value < 64.5) return { tier: "high", label: "Moderate Rain", glowWeight: 0.65 }
    if (value < 115.6) return { tier: "severe", label: "Heavy Rain (IMD)", glowWeight: 0.86 }
    return { tier: "extreme", label: "Very Heavy+ (IMD)", glowWeight: Math.max(0.96, weight) }
  }

  if (layer === "aqi") {
    // Official US EPA AQI breakpoints (explicitly US EPA, never CPCB!)
    const weight = clamp01(value / 250)
    if (value <= 50) return { tier: "low", label: "Good (US EPA)", glowWeight: 0.2 }
    if (value <= 100) return { tier: "moderate", label: "Moderate (US EPA)", glowWeight: 0.42 }
    if (value <= 150) return { tier: "high", label: "USG (US EPA)", glowWeight: 0.65 }
    if (value <= 200) return { tier: "severe", label: "Unhealthy (US EPA)", glowWeight: 0.85 }
    return { tier: "extreme", label: "Very Unhealthy+ (US EPA)", glowWeight: Math.max(0.96, weight) }
  }

  // Waterlogging: IMD 24h Rainfall Trigger Indicator (strictly NOT flood probability)
  const weight = clamp01(value / 150)
  if (value < 15.6) return { tier: "low", label: "Low Rain Indicator", glowWeight: value > 0 ? 0.18 : 0.08 }
  if (value < 64.5) return { tier: "moderate", label: "Moderate Rain Indicator", glowWeight: 0.45 }
  if (value < 115.6) return { tier: "high", label: "Heavy Rain Trigger", glowWeight: 0.7 }
  if (value < 204.5) return { tier: "severe", label: "Very Heavy Trigger", glowWeight: 0.88 }
  return { tier: "extreme", label: "Extreme Rain Trigger", glowWeight: Math.max(0.96, weight) }
}

function buildLegendSpec(params: {
  layer: EnvironmentalMapLayer
  heatSubVariable: HeatSubVariable
  timeMode: HeatMapTimeMode
  syntheticDemoMode: boolean
  satelliteConfigured: boolean
}): LayerLegendSpec {
  const { layer, heatSubVariable, timeMode, syntheticDemoMode, satelliteConfigured } = params
  const isHistorical = timeMode === "historical"

  if (layer === "heat") {
    if (heatSubVariable === "lst") {
      return {
        layer,
        title: "Land Surface Temperature (LST)",
        variableName: "Daytime Land Surface Temperature",
        unit: "°C",
        classification: satelliteConfigured
          ? "SATELLITE_DERIVED"
          : syntheticDemoMode || isHistorical
          ? "SYNTHETIC"
          : "UNAVAILABLE",
        source: satelliteConfigured
          ? "Google Earth Engine (Landsat 8/9 C2 L2 & MODIS MOD11A2)"
          : syntheticDemoMode || isHistorical
          ? "Weather Data 2021–2025 Synthetic LST Proxy (Demo Mode)"
          : "Google Earth Engine (Not Configured)",
        methodologyNote:
          "Surface thermal intensity reflects radiative ground temperature, distinct from 2m ambient air temperature and human heat risk. Missing cells render neutral.",
        isInterpolatedVisualization: true,
        thresholds: [
          { tier: "low", label: "Low", color: SEVERITY_COLORS.low, criteria: "< 30°C surface" },
          { tier: "moderate", label: "Moderate", color: SEVERITY_COLORS.moderate, criteria: "30 – 35.9°C" },
          { tier: "high", label: "High", color: SEVERITY_COLORS.high, criteria: "36 – 41.9°C" },
          { tier: "severe", label: "Severe", color: SEVERITY_COLORS.severe, criteria: "42 – 46.9°C" },
          { tier: "extreme", label: "Extreme", color: SEVERITY_COLORS.extreme, criteria: "≥ 47°C" },
        ],
      }
    }

    return {
      layer,
      title: "Air Temperature & Thermal Stress",
      variableName: "2m Air Temperature (Glow scaled by NOAA Heat Index / Apparent Temp)",
      unit: "°C",
      classification: isHistorical
        ? syntheticDemoMode
          ? "SYNTHETIC"
          : "REANALYSIS"
        : "MODEL_ESTIMATED",
      source: isHistorical
        ? syntheticDemoMode
          ? "Weather Data 2021–2025 Synthetic Archive (20 cities)"
          : "Open-Meteo ERA5 Reanalysis / 2021–2025 Archive"
        : "Open-Meteo NWP Forecast & Nowcast (~9–25 km grid)",
      methodologyNote:
        "Point-anchored thermal glow visualization (estimated spatial blend between monitored locations — not continuous satellite pixels). Classified via NOAA Heat Index / Steadman Apparent Temperature thresholds; NOT official IMD warnings.",
      isInterpolatedVisualization: true,
      thresholds: [
        { tier: "low", label: "Low", color: SEVERITY_COLORS.low, criteria: "Feels like < 27°C" },
        { tier: "moderate", label: "Moderate", color: SEVERITY_COLORS.moderate, criteria: "27 – 31.9°C" },
        { tier: "high", label: "High", color: SEVERITY_COLORS.high, criteria: "32 – 38.9°C" },
        { tier: "severe", label: "Severe", color: SEVERITY_COLORS.severe, criteria: "39 – 45.9°C" },
        { tier: "extreme", label: "Extreme", color: SEVERITY_COLORS.extreme, criteria: "≥ 46°C" },
      ],
    }
  }

  if (layer === "vegetation") {
    return {
      layer,
      title: "Vegetation Health (NDVI)",
      variableName: "Normalized Difference Vegetation Index (-1 to 1)",
      unit: "NDVI",
      classification: satelliteConfigured
        ? "SATELLITE_DERIVED"
        : syntheticDemoMode || isHistorical
        ? "SYNTHETIC"
        : "UNAVAILABLE",
      source: satelliteConfigured
        ? "Google Earth Engine (Sentinel-2 SR / MODIS MOD13Q1)"
        : syntheticDemoMode || isHistorical
        ? "Weather Data 2021–2025 Synthetic NDVI Proxy (Demo Mode)"
        : "Google Earth Engine (Not Configured)",
      methodologyNote:
        "NDVI indicates vegetation greenness (-1 to 1), not exact tree canopy percentage. Severity tiers reflect urban canopy deficit; water/missing observations are masked.",
      isInterpolatedVisualization: false,
      thresholds: [
        { tier: "low", label: "Low Deficit", color: SEVERITY_COLORS.low, criteria: "NDVI ≥ 0.50" },
        { tier: "moderate", label: "Moderate", color: SEVERITY_COLORS.moderate, criteria: "0.35 – 0.49" },
        { tier: "high", label: "High Deficit", color: SEVERITY_COLORS.high, criteria: "0.22 – 0.34" },
        { tier: "severe", label: "Severe Deficit", color: SEVERITY_COLORS.severe, criteria: "0.10 – 0.21" },
        { tier: "extreme", label: "Extreme Deficit", color: SEVERITY_COLORS.extreme, criteria: "< 0.10" },
      ],
    }
  }

  if (layer === "built_up") {
    return {
      layer,
      title: "Built-up Surface Index (NDBI)",
      variableName: "Normalized Difference Built-up Index (-1 to 1)",
      unit: "NDBI",
      classification: satelliteConfigured
        ? "SATELLITE_DERIVED"
        : syntheticDemoMode || isHistorical
        ? "SYNTHETIC"
        : "UNAVAILABLE",
      source: satelliteConfigured
        ? "Google Earth Engine (Sentinel-2 SR / Landsat 8–9)"
        : syntheticDemoMode || isHistorical
        ? "Weather Data 2021–2025 Synthetic NDBI Proxy (Demo Mode)"
        : "Google Earth Engine (Not Configured)",
      methodologyNote:
        "NDBI is a spectral built-up proxy distinct from surveyed building density or exact impervious surface percentage.",
      isInterpolatedVisualization: false,
      thresholds: [
        { tier: "low", label: "Low", color: SEVERITY_COLORS.low, criteria: "NDBI < 0.00" },
        { tier: "moderate", label: "Moderate", color: SEVERITY_COLORS.moderate, criteria: "0.00 – 0.14" },
        { tier: "high", label: "High", color: SEVERITY_COLORS.high, criteria: "0.15 – 0.27" },
        { tier: "severe", label: "Severe", color: SEVERITY_COLORS.severe, criteria: "0.28 – 0.39" },
        { tier: "extreme", label: "Extreme", color: SEVERITY_COLORS.extreme, criteria: "≥ 0.40" },
      ],
    }
  }

  if (layer === "rainfall") {
    return {
      layer,
      title: isHistorical ? "Historical Monthly Rainfall" : "Rainfall Accumulation (24h)",
      variableName: isHistorical ? "Monthly Rainfall Total" : "24-Hour Precipitation Accumulation",
      unit: "mm",
      classification: isHistorical
        ? syntheticDemoMode
          ? "SYNTHETIC"
          : "REANALYSIS"
        : "FORECAST",
      source: isHistorical
        ? "Weather Data 2021–2025 Archive / ERA5 Reanalysis"
        : "Open-Meteo NWP Precipitation Forecast / Nowcast (~9–25 km)",
      methodologyNote:
        "Follows IMD 24-hour rainfall intensity thresholds for live/forecast data. Distinguishes observed/reanalysis vs forecast precipitation.",
      isInterpolatedVisualization: false,
      thresholds: isHistorical
        ? [
            { tier: "low", label: "Dry/Light", color: SEVERITY_COLORS.low, criteria: "< 25 mm/mo" },
            { tier: "moderate", label: "Moderate", color: SEVERITY_COLORS.moderate, criteria: "25 – 99 mm" },
            { tier: "high", label: "Heavy", color: SEVERITY_COLORS.high, criteria: "100 – 249 mm" },
            { tier: "severe", label: "Very Heavy", color: SEVERITY_COLORS.severe, criteria: "250 – 449 mm" },
            { tier: "extreme", label: "Extreme", color: SEVERITY_COLORS.extreme, criteria: "≥ 450 mm" },
          ]
        : [
            { tier: "low", label: "Dry/Trace", color: SEVERITY_COLORS.low, criteria: "< 2.5 mm/24h" },
            { tier: "moderate", label: "Light", color: SEVERITY_COLORS.moderate, criteria: "2.5 – 15.5 mm" },
            { tier: "high", label: "Moderate", color: SEVERITY_COLORS.high, criteria: "15.6 – 64.4 mm" },
            { tier: "severe", label: "Heavy (IMD)", color: SEVERITY_COLORS.severe, criteria: "64.5 – 115.5 mm" },
            { tier: "extreme", label: "Very Heavy+", color: SEVERITY_COLORS.extreme, criteria: "≥ 115.6 mm" },
          ],
    }
  }

  if (layer === "aqi") {
    return {
      layer,
      title: "Air Quality (US EPA AQI · CAMS)",
      variableName: "US EPA Air Quality Index (0–500) & PM2.5 / PM10",
      unit: "US AQI",
      classification: isHistorical ? "SYNTHETIC" : "MODEL_ESTIMATED",
      source: isHistorical
        ? "Weather Data 2021–2025 Synthetic PM2.5/PM10 Archive (Not Official AQI)"
        : "Open-Meteo Air Quality API — Copernicus CAMS (~40 km global grid)",
      methodologyNote:
        "Displays US EPA AQI categories strictly (NEVER applies Indian CPCB NAQI labels to US AQI). Coarse ~40 km CAMS model output does not represent street-level sensors.",
      isInterpolatedVisualization: false,
      thresholds: [
        { tier: "low", label: "Good", color: SEVERITY_COLORS.low, criteria: "US AQI 0 – 50" },
        { tier: "moderate", label: "Moderate", color: SEVERITY_COLORS.moderate, criteria: "51 – 100" },
        { tier: "high", label: "USG", color: SEVERITY_COLORS.high, criteria: "101 – 150" },
        { tier: "severe", label: "Unhealthy", color: SEVERITY_COLORS.severe, criteria: "151 – 200" },
        { tier: "extreme", label: "Very Unhealthy+", color: SEVERITY_COLORS.extreme, criteria: "> 200" },
      ],
    }
  }

  // Waterlogging
  return {
    layer,
    title: "Waterlogging & Rainfall Trigger Readiness",
    variableName: "24h Forecast Rainfall Trigger (NOT Verified Flood Map)",
    unit: "mm/24h",
    classification: "FORECAST",
    source: "Open-Meteo NWP Precipitation + Phase 5 Flood Readiness Service",
    methodologyNote:
      "Observed municipal waterlogging feeds are UNAVAILABLE and supervised flood susceptibility is NOT TRAINED (missing DEM/drainage). Zero rainfall does NOT guarantee flood-free roads.",
    isInterpolatedVisualization: false,
    thresholds: [
      { tier: "low", label: "Low Trigger", color: SEVERITY_COLORS.low, criteria: "< 15.6 mm/24h" },
      { tier: "moderate", label: "Moderate", color: SEVERITY_COLORS.moderate, criteria: "15.6 – 64.4 mm" },
      { tier: "high", label: "Heavy Trigger", color: SEVERITY_COLORS.high, criteria: "64.5 – 115.5 mm" },
      { tier: "severe", label: "Very Heavy", color: SEVERITY_COLORS.severe, criteria: "115.6 – 204.4 mm" },
      { tier: "extreme", label: "Extreme Trigger", color: SEVERITY_COLORS.extreme, criteria: "≥ 204.5 mm" },
    ],
  }
}

/**
 * Fetches batched Open-Meteo current + past/daily weather for up to N locations.
 */
interface RawLiveWeatherPoint {
  airTempC: number | null
  apparentTempC: number | null
  humidityPct: number | null
  rainCurrentMm: number | null
  rain24hMm: number | null
  pastPeriodMeanTempC: number | null
  pastPeriodRainMm: number | null
  windSpeedKmh: number | null
  cloudCoverPct: number | null
  elevationMeters: number | null
}

async function fetchBatchedOpenMeteoWeather(
  locations: EnvironmentalLocation[],
  timeMode: HeatMapTimeMode
): Promise<Map<string, RawLiveWeatherPoint>> {
  const result = new Map<string, RawLiveWeatherPoint>()
  if (locations.length === 0) return result

  const pastDays =
    timeMode === "yesterday"
      ? 1
      : timeMode === "last7d"
      ? 7
      : timeMode === "last30d"
      ? 30
      : 1

  const chunks: EnvironmentalLocation[][] = []
  for (let i = 0; i < locations.length; i += BATCH_CHUNK_SIZE) {
    chunks.push(locations.slice(i, i + BATCH_CHUNK_SIZE))
  }

  await Promise.all(
    chunks.map(async (chunk) => {
      const cacheKey = `hm-wx:${timeMode}:${chunk.map((l) => l.locationId).join(",")}`
      const cached = envCache.getFresh<Array<[string, RawLiveWeatherPoint]>>(cacheKey)
      if (cached) {
        for (const [k, v] of cached.value) result.set(k, v)
        return
      }

      const url = new URL(WEATHER_ENDPOINT)
      url.searchParams.set("latitude", chunk.map((l) => l.latitude.toFixed(4)).join(","))
      url.searchParams.set("longitude", chunk.map((l) => l.longitude.toFixed(4)).join(","))
      url.searchParams.set(
        "current",
        "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,cloud_cover,wind_speed_10m"
      )
      url.searchParams.set(
        "daily",
        "temperature_2m_mean,temperature_2m_max,precipitation_sum"
      )
      url.searchParams.set("timezone", INDIA_TIMEZONE)
      url.searchParams.set("past_days", String(pastDays))
      url.searchParams.set("forecast_days", "2")

      try {
        const resp = await fetchOfficialProviderJson<unknown>(url.toString(), {
          providerKey: "open_meteo_weather",
          timeoutMs: 12000,
        })
        const raw = resp.data
        const items: Array<Record<string, any>> = Array.isArray(raw) ? raw : [raw as Record<string, any>]
        const chunkEntries: Array<[string, RawLiveWeatherPoint]> = []

        chunk.forEach((loc, idx) => {
          const item = items[idx]
          if (!item) return
          const curr = item.current ?? {}
          const daily = item.daily ?? {}
          const dMeans: number[] = Array.isArray(daily.temperature_2m_mean)
            ? daily.temperature_2m_mean.filter((x: unknown): x is number => typeof x === "number" && Number.isFinite(x))
            : []
          const dRain: number[] = Array.isArray(daily.precipitation_sum)
            ? daily.precipitation_sum.filter((x: unknown): x is number => typeof x === "number" && Number.isFinite(x))
            : []

          // Today's forecast 24h precipitation is at index `pastDays`
          const todayRainIdx = Math.min(pastDays, Math.max(0, dRain.length - 1))
          const forecastRain24h = dRain[todayRainIdx] ?? null

          // Past period slice excludes forecast days at the end
          const pastTemps = dMeans.slice(0, pastDays)
          const pastRains = dRain.slice(0, pastDays)

          const entry: RawLiveWeatherPoint = {
            airTempC: finiteNumberOrNull(curr.temperature_2m),
            apparentTempC: finiteNumberOrNull(curr.apparent_temperature),
            humidityPct: finiteNumberOrNull(curr.relative_humidity_2m),
            rainCurrentMm: finiteNumberOrNull(curr.rain ?? curr.precipitation),
            rain24hMm: finiteNumberOrNull(forecastRain24h),
            pastPeriodMeanTempC: pastTemps.length > 0 ? round1(meanOf(pastTemps)) : null,
            pastPeriodRainMm:
              pastRains.length > 0
                ? round1(pastRains.reduce((a, b) => a + b, 0))
                : null,
            windSpeedKmh: finiteNumberOrNull(curr.wind_speed_10m),
            cloudCoverPct: finiteNumberOrNull(curr.cloud_cover),
            elevationMeters: finiteNumberOrNull(item.elevation),
          }
          result.set(loc.locationId, entry)
          chunkEntries.push([loc.locationId, entry])
        })

        if (chunkEntries.length > 0) {
          envCache.set(cacheKey, chunkEntries, CACHE_TTL_SECONDS.currentWeather)
        }
      } catch {
        // Stale cache fallback if available
        const stale = envCache.getStale<Array<[string, RawLiveWeatherPoint]>>(cacheKey)
        if (stale) {
          for (const [k, v] of stale.value) result.set(k, v)
        }
      }
    })
  )

  return result
}

interface RawLiveAqPoint {
  usAqi: number | null
  pm25: number | null
  pm10: number | null
}

async function fetchBatchedOpenMeteoAq(
  locations: EnvironmentalLocation[]
): Promise<Map<string, RawLiveAqPoint>> {
  const result = new Map<string, RawLiveAqPoint>()
  if (locations.length === 0) return result

  const chunks: EnvironmentalLocation[][] = []
  for (let i = 0; i < locations.length; i += BATCH_CHUNK_SIZE) {
    chunks.push(locations.slice(i, i + BATCH_CHUNK_SIZE))
  }

  await Promise.all(
    chunks.map(async (chunk) => {
      const cacheKey = `hm-aq:${chunk.map((l) => l.locationId).join(",")}`
      const cached = envCache.getFresh<Array<[string, RawLiveAqPoint]>>(cacheKey)
      if (cached) {
        for (const [k, v] of cached.value) result.set(k, v)
        return
      }

      const url = new URL(AIR_QUALITY_ENDPOINT)
      url.searchParams.set("latitude", chunk.map((l) => l.latitude.toFixed(4)).join(","))
      url.searchParams.set("longitude", chunk.map((l) => l.longitude.toFixed(4)).join(","))
      url.searchParams.set("current", "us_aqi,pm2_5,pm10")
      url.searchParams.set("timezone", INDIA_TIMEZONE)

      try {
        const resp = await fetchOfficialProviderJson<unknown>(url.toString(), {
          providerKey: "open_meteo_air_quality",
          timeoutMs: 12000,
        })
        const raw = resp.data
        const items: Array<Record<string, any>> = Array.isArray(raw) ? raw : [raw as Record<string, any>]
        const chunkEntries: Array<[string, RawLiveAqPoint]> = []

        chunk.forEach((loc, idx) => {
          const item = items[idx]
          if (!item?.current) return
          const entry: RawLiveAqPoint = {
            usAqi: finiteNumberOrNull(item.current.us_aqi),
            pm25: finiteNumberOrNull(item.current.pm2_5),
            pm10: finiteNumberOrNull(item.current.pm10),
          }
          result.set(loc.locationId, entry)
          chunkEntries.push([loc.locationId, entry])
        })

        if (chunkEntries.length > 0) {
          envCache.set(cacheKey, chunkEntries, CACHE_TTL_SECONDS.airQuality)
        }
      } catch {
        const stale = envCache.getStale<Array<[string, RawLiveAqPoint]>>(cacheKey)
        if (stale) {
          for (const [k, v] of stale.value) result.set(k, v)
        }
      }
    })
  )

  return result
}

interface SyntheticMonthlySummaryRow {
  city_id: string
  air_temp_mean_c: number | null
  air_temp_peak_c: number | null
  humidity_mean_pct: number | null
  rainfall_total_mm: number | null
  wind_speed_mean_kmh: number | null
  cloud_cover_mean_pct: number | null
  lst_day_mean_c: number | null
  lst_night_mean_c: number | null
  ndvi: number | null
  ndbi: number | null
  ndwi: number | null
  pm25_mean_ug_m3: number | null
  pm10_mean_ug_m3: number | null
}

/**
 * Queries the Phase 2 SQLite 2021–2025 synthetic weather archive for a given month (or full year)
 * and year, plus 5-year equivalent-month baseline averages and 2025 values.
 */
function querySyntheticArchiveLookup(targetYear: number, targetMonth: number): {
  periodByCity: Map<string, SyntheticMonthlySummaryRow>
  baseline5YrByCity: Map<string, SyntheticMonthlySummaryRow>
  lastYear2025ByCity: Map<string, SyntheticMonthlySummaryRow>
} {
  const periodByCity = new Map<string, SyntheticMonthlySummaryRow>()
  const baseline5YrByCity = new Map<string, SyntheticMonthlySummaryRow>()
  const lastYear2025ByCity = new Map<string, SyntheticMonthlySummaryRow>()

  try {
    const db = getWeatherDb()
    const isMonthSpecific = targetMonth >= 1 && targetMonth <= 12

    // 1. Selected historical period
    const periodSql = isMonthSpecific
      ? `SELECT city_id, air_temp_mean_c, air_temp_peak_c, humidity_mean_pct, rainfall_total_mm,
                wind_speed_mean_kmh, cloud_cover_mean_pct, lst_day_mean_c, lst_night_mean_c,
                ndvi, ndbi, ndwi, pm25_mean_ug_m3, pm10_mean_ug_m3
         FROM weather_monthly WHERE year = ? AND month = ?`
      : `SELECT city_id,
                AVG(air_temp_mean_c) AS air_temp_mean_c,
                MAX(air_temp_peak_c) AS air_temp_peak_c,
                AVG(humidity_mean_pct) AS humidity_mean_pct,
                SUM(rainfall_total_mm) AS rainfall_total_mm,
                AVG(wind_speed_mean_kmh) AS wind_speed_mean_kmh,
                AVG(cloud_cover_mean_pct) AS cloud_cover_mean_pct,
                AVG(lst_day_mean_c) AS lst_day_mean_c,
                AVG(lst_night_mean_c) AS lst_night_mean_c,
                AVG(ndvi) AS ndvi,
                AVG(ndbi) AS ndbi,
                AVG(ndwi) AS ndwi,
                AVG(pm25_mean_ug_m3) AS pm25_mean_ug_m3,
                AVG(pm10_mean_ug_m3) AS pm10_mean_ug_m3
         FROM weather_monthly WHERE year = ? GROUP BY city_id`

    const periodRows = toPlainRows<SyntheticMonthlySummaryRow>(
      isMonthSpecific
        ? db.prepare(periodSql).all(targetYear, targetMonth)
        : db.prepare(periodSql).all(targetYear)
    )
    for (const r of periodRows) periodByCity.set(r.city_id.toLowerCase(), r)

    // 2. Equivalent-period 5-Year Average (2021–2025)
    const baseSql = isMonthSpecific
      ? `SELECT city_id,
                AVG(air_temp_mean_c) AS air_temp_mean_c,
                AVG(air_temp_peak_c) AS air_temp_peak_c,
                AVG(humidity_mean_pct) AS humidity_mean_pct,
                AVG(rainfall_total_mm) AS rainfall_total_mm,
                AVG(wind_speed_mean_kmh) AS wind_speed_mean_kmh,
                AVG(cloud_cover_mean_pct) AS cloud_cover_mean_pct,
                AVG(lst_day_mean_c) AS lst_day_mean_c,
                AVG(lst_night_mean_c) AS lst_night_mean_c,
                AVG(ndvi) AS ndvi,
                AVG(ndbi) AS ndbi,
                AVG(ndwi) AS ndwi,
                AVG(pm25_mean_ug_m3) AS pm25_mean_ug_m3,
                AVG(pm10_mean_ug_m3) AS pm10_mean_ug_m3
         FROM weather_monthly WHERE year BETWEEN 2021 AND 2025 AND month = ? GROUP BY city_id`
      : `SELECT city_id,
                AVG(air_temp_mean_c) AS air_temp_mean_c,
                MAX(air_temp_peak_c) AS air_temp_peak_c,
                AVG(humidity_mean_pct) AS humidity_mean_pct,
                SUM(rainfall_total_mm) / 5.0 AS rainfall_total_mm,
                AVG(wind_speed_mean_kmh) AS wind_speed_mean_kmh,
                AVG(cloud_cover_mean_pct) AS cloud_cover_mean_pct,
                AVG(lst_day_mean_c) AS lst_day_mean_c,
                AVG(lst_night_mean_c) AS lst_night_mean_c,
                AVG(ndvi) AS ndvi,
                AVG(ndbi) AS ndbi,
                AVG(ndwi) AS ndwi,
                AVG(pm25_mean_ug_m3) AS pm25_mean_ug_m3,
                AVG(pm10_mean_ug_m3) AS pm10_mean_ug_m3
         FROM weather_monthly WHERE year BETWEEN 2021 AND 2025 GROUP BY city_id`

    const baseRows = toPlainRows<SyntheticMonthlySummaryRow>(
      isMonthSpecific ? db.prepare(baseSql).all(targetMonth) : db.prepare(baseSql).all()
    )
    for (const r of baseRows) baseline5YrByCity.set(r.city_id.toLowerCase(), r)

    // 3. Last Year (2025) equivalent period
    const y2025Rows = toPlainRows<SyntheticMonthlySummaryRow>(
      isMonthSpecific
        ? db.prepare(periodSql).all(2025, targetMonth)
        : db.prepare(periodSql).all(2025)
    )
    for (const r of y2025Rows) lastYear2025ByCity.set(r.city_id.toLowerCase(), r)
  } catch (err) {
    console.error("[heat-map-service] SQLite synthetic lookup failed:", err)
  }

  return { periodByCity, baseline5YrByCity, lastYear2025ByCity }
}

/**
 * Fetches 5-Year Pattern (2021–2025) for the selected location:
 *  - Uses Phase 2 SQLite (Weather Data.csv + weather_daily.csv) for 20 archive cities (SYNTHETIC).
 *  - Uses Open-Meteo ERA5 Reanalysis for non-archive Indian locations (REANALYSIS).
 */
async function fetchFiveYearPatternForLocation(loc: EnvironmentalLocation): Promise<{
  available: boolean
  classification: DataClassification
  sourceLabel: string
  records: FiveYearPatternPoint[]
  monthBaselineAirTempC: Map<number, { avg5Yr: number; y2025: number }>
  monthBaselineRainMm: Map<number, { avg5Yr: number; y2025: number }>
  unavailableReason: string | null
}> {
  const monthBaselineAirTempC = new Map<number, { avg5Yr: number; y2025: number }>()
  const monthBaselineRainMm = new Map<number, { avg5Yr: number; y2025: number }>()

  // 1. Check 20-city local synthetic archive first if matched
  if (loc.historicalCityId) {
    try {
      const db = getWeatherDb()
      const cid = loc.historicalCityId.toLowerCase()
      const monthlyAgg = toPlainRows<{
        year: number
        peak_temp: number | null
        mean_temp: number | null
        lst_day: number | null
        lst_night: number | null
        ndvi: number | null
        ndbi: number | null
        ndwi: number | null
        rain_total: number | null
        pm25: number | null
        pm10: number | null
      }>(
        db
          .prepare(
            `SELECT year,
                    MAX(air_temp_peak_c) AS peak_temp,
                    AVG(air_temp_mean_c) AS mean_temp,
                    AVG(lst_day_mean_c) AS lst_day,
                    AVG(lst_night_mean_c) AS lst_night,
                    AVG(ndvi) AS ndvi,
                    AVG(ndbi) AS ndbi,
                    AVG(ndwi) AS ndwi,
                    SUM(rainfall_total_mm) AS rain_total,
                    AVG(pm25_mean_ug_m3) AS pm25,
                    AVG(pm10_mean_ug_m3) AS pm10
             FROM weather_monthly
             WHERE city_id = ? AND year BETWEEN 2021 AND 2025
             GROUP BY year ORDER BY year ASC`
          )
          .all(cid)
      )

      const dailyHeatDays = toPlainRows<{ year: number; heat_days: number }>(
        db
          .prepare(
            `SELECT year,
                    SUM(CASE WHEN air_temp_max_c >= ? THEN 1 ELSE 0 END) AS heat_days
             FROM weather_daily
             WHERE city_id = ? AND year BETWEEN 2021 AND 2025
             GROUP BY year ORDER BY year ASC`
          )
          .all(HIGH_HEAT_DAY_THRESHOLD_C, cid)
      )

      const heatDayMap = new Map(dailyHeatDays.map((r) => [r.year, r.heat_days]))
      const years: Array<2021 | 2022 | 2023 | 2024 | 2025> = [2021, 2022, 2023, 2024, 2025]
      const byYear = new Map(monthlyAgg.map((r) => [r.year, r]))

      const records: FiveYearPatternPoint[] = years.map((yr) => {
        const row = byYear.get(yr)
        return {
          year: yr,
          peakAirTempC: round1(row?.peak_temp ?? null),
          meanAirTempC: round1(row?.mean_temp ?? null),
          highHeatDays: heatDayMap.get(yr) ?? 0,
          lstDayMeanC: round1(row?.lst_day ?? null),
          lstNightMeanC: round1(row?.lst_night ?? null),
          ndvi: round3(row?.ndvi ?? null),
          ndbi: round3(row?.ndbi ?? null),
          ndwi: round3(row?.ndwi ?? null),
          rainfallTotalMm: round1(row?.rain_total ?? null),
          pm25Mean: round1(row?.pm25 ?? null),
          pm10Mean: round1(row?.pm10 ?? null),
        }
      })

      if (monthlyAgg.length > 0) {
        return {
          available: true,
          classification: "SYNTHETIC",
          sourceLabel: "Weather Data 2021–2025 Archive (SYNTHETIC Demo)",
          records,
          monthBaselineAirTempC,
          monthBaselineRainMm,
          unavailableReason: null,
        }
      }
    } catch (err) {
      console.error("[heat-map-service] 5-year SQLite error:", err)
    }
  }

  // 2. For Indian locations outside the 20-city archive, fetch authentic 2021–2025 ERA5 reanalysis
  const cacheKey = `hm-era5-5yr:${loc.latitude.toFixed(3)}:${loc.longitude.toFixed(3)}`
  const cached = envCache.getFresh<{
    records: FiveYearPatternPoint[]
    monthAir: Array<[number, { avg5Yr: number; y2025: number }]>
    monthRain: Array<[number, { avg5Yr: number; y2025: number }]>
  }>(cacheKey)

  if (cached) {
    return {
      available: true,
      classification: "REANALYSIS",
      sourceLabel: "Open-Meteo Historical Archive (ECMWF ERA5 Reanalysis)",
      records: cached.value.records,
      monthBaselineAirTempC: new Map(cached.value.monthAir),
      monthBaselineRainMm: new Map(cached.value.monthRain),
      unavailableReason: null,
    }
  }

  try {
    const url = new URL(ERA5_ARCHIVE_ENDPOINT)
    url.searchParams.set("latitude", loc.latitude.toFixed(4))
    url.searchParams.set("longitude", loc.longitude.toFixed(4))
    url.searchParams.set("start_date", "2021-01-01")
    url.searchParams.set("end_date", "2025-12-31")
    url.searchParams.set("daily", "temperature_2m_max,temperature_2m_mean,precipitation_sum")
    url.searchParams.set("timezone", INDIA_TIMEZONE)

    const resp = await fetchOfficialProviderJson<{
      daily?: {
        time?: string[]
        temperature_2m_max?: Array<number | null>
        temperature_2m_mean?: Array<number | null>
        precipitation_sum?: Array<number | null>
      }
    }>(url.toString(), {
      providerKey: "open_meteo_archive",
      timeoutMs: 14000,
    })

    const raw = resp.data
    const times = raw?.daily?.time ?? []
    const tMax = raw?.daily?.temperature_2m_max ?? []
    const tMean = raw?.daily?.temperature_2m_mean ?? []
    const rain = raw?.daily?.precipitation_sum ?? []

    if (times.length > 0) {
      const years: Array<2021 | 2022 | 2023 | 2024 | 2025> = [2021, 2022, 2023, 2024, 2025]
      const byYear = new Map<
        number,
        { peaks: number[]; means: number[]; heatDays: number; rainSum: number }
      >()
      const byMonth = new Map<
        number,
        { allTemps: number[]; y2025Temps: number[]; yearRainSums: Map<number, number> }
      >()

      for (const yr of years) {
        byYear.set(yr, { peaks: [], means: [], heatDays: 0, rainSum: 0 })
      }
      for (let m = 1; m <= 12; m++) {
        byMonth.set(m, { allTemps: [], y2025Temps: [], yearRainSums: new Map() })
      }

      for (let i = 0; i < times.length; i++) {
        const dt = times[i]
        const yr = Number(dt.slice(0, 4))
        const mo = Number(dt.slice(5, 7))
        const yBucket = byYear.get(yr)
        const mBucket = byMonth.get(mo)
        const mx = finiteNumberOrNull(tMax[i])
        const mn = finiteNumberOrNull(tMean[i])
        const rn = finiteNumberOrNull(rain[i])

        if (yBucket) {
          if (mx !== null) {
            yBucket.peaks.push(mx)
            if (mx >= HIGH_HEAT_DAY_THRESHOLD_C) yBucket.heatDays += 1
          }
          if (mn !== null) yBucket.means.push(mn)
          if (rn !== null) yBucket.rainSum += rn
        }
        if (mBucket) {
          if (mn !== null) {
            mBucket.allTemps.push(mn)
            if (yr === 2025) mBucket.y2025Temps.push(mn)
          }
          if (rn !== null) {
            mBucket.yearRainSums.set(yr, (mBucket.yearRainSums.get(yr) ?? 0) + rn)
          }
        }
      }

      const records: FiveYearPatternPoint[] = years.map((yr) => {
        const b = byYear.get(yr)!
        return {
          year: yr,
          peakAirTempC: b.peaks.length > 0 ? round1(Math.max(...b.peaks)) : null,
          meanAirTempC: b.means.length > 0 ? round1(meanOf(b.means)) : null,
          highHeatDays: b.heatDays,
          lstDayMeanC: null,
          lstNightMeanC: null,
          ndvi: null,
          ndbi: null,
          ndwi: null,
          rainfallTotalMm: round1(b.rainSum),
          pm25Mean: null,
          pm10Mean: null,
        }
      })

      for (let m = 1; m <= 12; m++) {
        const mb = byMonth.get(m)!
        const avgT = meanOf(mb.allTemps)
        const y25T = meanOf(mb.y2025Temps)
        if (avgT !== null) {
          monthBaselineAirTempC.set(m, {
            avg5Yr: round1(avgT) ?? avgT,
            y2025: round1(y25T ?? avgT) ?? avgT,
          })
        }
        const yrRains = Array.from(mb.yearRainSums.values())
        const avgR = meanOf(yrRains)
        if (avgR !== null) {
          monthBaselineRainMm.set(m, {
            avg5Yr: round1(avgR) ?? avgR,
            y2025: round1(mb.yearRainSums.get(2025) ?? avgR) ?? avgR,
          })
        }
      }

      envCache.set(
        cacheKey,
        {
          records,
          monthAir: Array.from(monthBaselineAirTempC.entries()),
          monthRain: Array.from(monthBaselineRainMm.entries()),
        },
        CACHE_TTL_SECONDS.historicalLocal
      )

      return {
        available: true,
        classification: "REANALYSIS",
        sourceLabel: "Open-Meteo Historical Archive (ECMWF ERA5 Reanalysis)",
        records,
        monthBaselineAirTempC,
        monthBaselineRainMm,
        unavailableReason: null,
      }
    }
  } catch (err) {
    console.error("[heat-map-service] ERA5 5-year fetch failed:", err)
  }

  return {
    available: false,
    classification: "UNAVAILABLE",
    sourceLabel: "Unavailable",
    records: [],
    monthBaselineAirTempC,
    monthBaselineRainMm,
    unavailableReason: `2021–2025 historical series is temporarily unavailable for ${loc.displayName}.`,
  }
}

function buildCoolingPotentialCards(params: {
  selectedLoc: EnvironmentalLocation
  point: HeatMapPoint
  syntheticDemoMode: boolean
}): HeatMapPayload["selectedLocation"]["coolingPotential"] {
  const { selectedLoc, point, syntheticDemoMode } = params
  const hasThermalEvidence = point.airTempC !== null || point.lstDayC !== null
  const highHeat =
    (point.heatIndexC ?? point.apparentTempC ?? point.airTempC ?? 0) >= 34 ||
    (point.lstDayC ?? 0) >= 38
  const lowNdvi = point.ndvi !== null && point.ndvi < 0.3
  const highNdbi = point.ndbi !== null && point.ndbi > 0.2
  const humidCoastal = (point.humidityPct ?? 0) >= 68

  // Query Phase 5 experimental cooling scenario service when city is in archive
  let ndviSensNote: string | null = null
  let ndbiSensNote: string | null = null
  let ndwiSensNote: string | null = null

  if (selectedLoc.historicalCityId && syntheticDemoMode) {
    const scenarioResp = analyzeCoolingInterventionScenario({
      cityId: selectedLoc.historicalCityId,
    })
    const scenarios = (scenarioResp.results?.scenarios as Array<Record<string, any>>) ?? []
    const treeItem = scenarios.find((s) => s.interventionId === "tree_planting")
    const roofItem = scenarios.find((s) => s.interventionId === "cool_roofs")
    const blueItem = scenarios.find((s) => s.interventionId === "water_sensitive_urban_planning")

    if (treeItem?.statisticalModelSensitivity?.syntheticModelDeltaC !== undefined) {
      const d = Number(treeItem.statisticalModelSensitivity.syntheticModelDeltaC)
      if (Number.isFinite(d)) {
        ndviSensNote = `Experimental Scenario: ${d > 0 ? "+" : ""}${d.toFixed(2)}°C synthetic model sensitivity`
      }
    }
    if (roofItem?.statisticalModelSensitivity?.syntheticModelDeltaC !== undefined) {
      const d = Number(roofItem.statisticalModelSensitivity.syntheticModelDeltaC)
      if (Number.isFinite(d)) {
        ndbiSensNote = `Experimental Scenario: ${d > 0 ? "+" : ""}${d.toFixed(2)}°C synthetic model sensitivity`
      }
    }
    if (blueItem?.statisticalModelSensitivity?.syntheticModelDeltaC !== undefined) {
      const d = Number(blueItem.statisticalModelSensitivity.syntheticModelDeltaC)
      if (Number.isFinite(d)) {
        ndwiSensNote = `Experimental Scenario: ${d > 0 ? "+" : ""}${d.toFixed(2)}°C synthetic model sensitivity`
      }
    }
  }

  const cards: CoolingPotentialSubcard[] = [
    {
      id: "tree_canopy",
      title: "Tree Canopy Gain",
      statusLabel: !hasThermalEvidence
        ? "Not Assessed"
        : lowNdvi || highHeat
        ? "High Suitability"
        : "Moderate",
      subtitle:
        point.ndvi !== null
          ? `NDVI ${point.ndvi.toFixed(2)} (${point.satelliteClassification === "SYNTHETIC" ? "synthetic" : "sat"})`
          : "Requires satellite NDVI",
      experimentalSensitivityNote: ndviSensNote,
      classification: ndviSensNote
        ? "EXPERIMENTAL_SCENARIO"
        : hasThermalEvidence
        ? "QUALITATIVE_GUIDANCE"
        : "UNAVAILABLE",
    },
    {
      id: "cool_roof",
      title: "Cool Roof Coverage",
      statusLabel: !hasThermalEvidence
        ? "Not Assessed"
        : highNdbi || highHeat
        ? "High Suitability"
        : "Moderate",
      subtitle:
        point.ndbi !== null
          ? `NDBI ${point.ndbi.toFixed(2)} built-up proxy`
          : "High solar exposure roofs",
      experimentalSensitivityNote: ndbiSensNote,
      classification: ndbiSensNote
        ? "EXPERIMENTAL_SCENARIO"
        : hasThermalEvidence
        ? "QUALITATIVE_GUIDANCE"
        : "UNAVAILABLE",
    },
    {
      id: "blue_green",
      title: "Blue-Green Infra",
      statusLabel: !hasThermalEvidence
        ? "Not Assessed"
        : humidCoastal
        ? "Stormwater Focus"
        : highHeat
        ? "High Suitability"
        : "Moderate",
      subtitle: humidCoastal
        ? "Humid air: drainage co-benefit"
        : "Evaporative & bioswale buffer",
      experimentalSensitivityNote: ndwiSensNote,
      classification: ndwiSensNote
        ? "EXPERIMENTAL_SCENARIO"
        : hasThermalEvidence
        ? "QUALITATIVE_GUIDANCE"
        : "UNAVAILABLE",
    },
    {
      id: "total_potential",
      title: "Total Potential",
      statusLabel: "Not Assessed",
      subtitle: "Non-additive; needs CFD",
      experimentalSensitivityNote: null,
      classification: "UNAVAILABLE",
    },
  ]

  return {
    classification:
      ndviSensNote || ndbiSensNote
        ? "EXPERIMENTAL_SCENARIO"
        : hasThermalEvidence
        ? "QUALITATIVE_GUIDANCE"
        : "UNAVAILABLE",
    methodologyNote:
      "Displays literature-grounded qualitative suitability from Phase 5 Cooling Service. Verified site-level °C cooling reductions require calibrated microclimate modeling (e.g., ENVI-met / CFD) and are never fabricated.",
    nonAdditiveDisclaimer:
      "Separate cooling interventions cannot be linearly added to estimate a combined °C reduction; combined outcomes require a coupled urban energy-balance model.",
    cards,
  }
}

function buildRecommendedInterventions(params: {
  point: HeatMapPoint
}): HeatMapPayload["selectedLocation"]["recommendedInterventions"] {
  const { point } = params
  const hasLiveOrHistData = point.airTempC !== null || point.lstDayC !== null
  const stressTemp = point.heatIndexC ?? point.apparentTempC ?? point.airTempC
  const isHot = stressTemp !== null && stressTemp >= 35
  const isWarm = stressTemp !== null && stressTemp >= 29
  const lowVeg = point.ndvi !== null && point.ndvi < 0.3
  const denseBuilt = point.ndbi !== null && point.ndbi > 0.2
  const highHumidity = (point.humidityPct ?? 0) >= 72
  const heavyRain = (point.forecastRain24hMm ?? point.rainfallMm ?? 0) >= 35

  const greenPriority: MapInterventionRow["priority"] = !hasLiveOrHistData
    ? "Not Assessed"
    : isHot || lowVeg
    ? "High Priority"
    : isWarm
    ? "Medium Priority"
    : "Low Priority"

  const roofPriority: MapInterventionRow["priority"] = !hasLiveOrHistData
    ? "Not Assessed"
    : isHot || denseBuilt
    ? "High Priority"
    : isWarm
    ? "Medium Priority"
    : "Low Priority"

  const waterPriority: MapInterventionRow["priority"] = !hasLiveOrHistData
    ? "Not Assessed"
    : heavyRain
    ? "High Priority"
    : isHot && !highHumidity
    ? "High Priority"
    : isWarm
    ? "Medium Priority"
    : "Low Priority"

  const rows: MapInterventionRow[] = [
    {
      id: "urban_greening",
      title: "Urban Greening & Shade Corridors",
      description: hasLiveOrHistData
        ? "Expand pedestrian shade corridors and assess native canopy expansion in heat-exposed transit zones."
        : "General planning option: evaluate shaded corridors once local thermal & NDVI data are available.",
      priority: greenPriority,
      basis:
        stressTemp !== null
          ? `Thermal stress ${stressTemp.toFixed(1)}°C${point.ndvi !== null ? ` · NDVI ${point.ndvi.toFixed(2)}` : ""}`
          : "Insufficient local environmental telemetry",
      isLocationSpecific: hasLiveOrHistData,
    },
    {
      id: "cool_roofs",
      title: "Cool Roofs & Reflective Surfaces",
      description: hasLiveOrHistData
        ? "Assess high-albedo reflective roofing on public buildings, schools, and dense residential terraces."
        : "General planning option: evaluate reflective roof suitability for unconditioned structures.",
      priority: roofPriority,
      basis:
        point.ndbi !== null
          ? `Built-up proxy NDBI ${point.ndbi.toFixed(2)} · Air ${point.airTempC?.toFixed(1) ?? "—"}°C`
          : stressTemp !== null
          ? `Ambient air ${point.airTempC?.toFixed(1) ?? "—"}°C (surface NDBI pending GEE)`
          : "Insufficient local environmental telemetry",
      isLocationSpecific: hasLiveOrHistData,
    },
    {
      id: "water_mist",
      title: "Water & Mist Cooling Zones",
      description: highHumidity
        ? "Prioritize drinking-water kiosks, ventilated shade, and permeable bioswales (misting is less effective in high humidity)."
        : "Evaluate shaded drinking-water kiosks and water-sensitive cooling spaces near transit hubs and markets.",
      priority: waterPriority,
      basis:
        point.humidityPct !== null
          ? `RH ${Math.round(point.humidityPct)}%${heavyRain ? " · Heavy rain trigger active" : ""}`
          : "General planning guidance pending humidity telemetry",
      isLocationSpecific: hasLiveOrHistData,
    },
  ]

  return {
    subtitle: "Based on available environmental conditions & 5-year risk analysis",
    disclaimer:
      "Planning priorities are indicative guidance derived from available NWP/archive signals — not confirmed municipal projects, costed budgets, or guaranteed cooling outcomes.",
    rows,
  }
}

/**
 * Main Phase 6.4 Environmental Intelligence Map payload builder.
 */
export async function getEnvironmentalIntelligenceMapData(
  params: HeatMapQueryParams = {}
): Promise<HeatMapPayload> {
  const activeLayer: EnvironmentalMapLayer = params.layer ?? "heat"
  const heatSubVariable: HeatSubVariable = params.heatSubVariable ?? "air_temp"
  const timeMode: HeatMapTimeMode = params.timeMode ?? "live"
  const historicalYear = Math.min(2025, Math.max(2021, params.year ?? 2025))
  const historicalMonth =
    params.month !== undefined && params.month >= 0 && params.month <= 12
      ? params.month
      : timeMode === "historical"
      ? 5 // Peak pre-monsoon May default when inspecting historical archive
      : getCurrentIstMonth()
  const syntheticDemoMode = Boolean(params.syntheticDemoMode || timeMode === "historical")
  const fiveYearTrendEnabled = params.fiveYearTrend ?? true

  // 1. Determine Geographical Scope & Monitored Location Set
  const canonicalState = params.state ? normalizeIndianRegionName(params.state) : null
  const registryCity = params.cityId ? getIndiaLocationById(params.cityId) : null

  let customLocation: EnvironmentalLocation | null = null
  if (
    !registryCity &&
    params.lat !== null &&
    params.lat !== undefined &&
    params.lon !== null &&
    params.lon !== undefined &&
    Number.isFinite(params.lat) &&
    Number.isFinite(params.lon)
  ) {
    const labelName = params.customName?.trim() || `${params.lat.toFixed(3)}°N, ${params.lon.toFixed(3)}°E`
    customLocation = {
      locationId: `custom-${params.lat.toFixed(4)}-${params.lon.toFixed(4)}`,
      cityName: labelName,
      stateName: canonicalState ?? "India",
      districtName: null,
      localityName: params.locality ?? null,
      displayName: canonicalState ? `${labelName}, ${canonicalState}` : labelName,
      country: "India",
      countryCode: "IN",
      latitude: params.lat,
      longitude: params.lon,
      timezone: INDIA_TIMEZONE,
      elevationMeters: null,
      historicalCityId: null,
      availability: {
        historicalData: false,
        liveWeather: true,
        airQuality: true,
        satelliteData: false,
      },
      source: "open_meteo_geocoding",
    }
  }

  let scope: MapScope = "national"
  let scopeLocations: EnvironmentalLocation[] = []

  if (canonicalState) {
    scope = "state"
    scopeLocations = getLocationsForState(canonicalState)
  } else {
    scope = "national"
    scopeLocations = getNationalRepresentativeLocations()
  }

  const primarySelectedLoc: EnvironmentalLocation =
    customLocation ??
    registryCity ??
    (canonicalState && scopeLocations.length > 0
      ? scopeLocations.find((l) => l.isCapital) ?? scopeLocations[0]
      : getIndiaLocationById("delhi") ?? scopeLocations[0])

  if (registryCity || customLocation) {
    scope = params.locality ? "locality" : "city"
    // Keep surrounding state/national context points on map while ensuring selected city is included
    if (!scopeLocations.some((l) => l.locationId === primarySelectedLoc.locationId)) {
      scopeLocations = [primarySelectedLoc, ...scopeLocations]
    }
  }

  // If Thane is selected, also expose authentic Thane localities for the Locality dropdown
  const isThaneSelected = primarySelectedLoc.locationId.toLowerCase() === "thane"
  const availableLocalities = isThaneSelected
    ? THANE_AREAS.map((a) => ({
        id: a.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        name: a.name,
        latitude: a.lat,
        longitude: a.lon,
      }))
    : []

  // If a specific Thane locality was chosen, ensure its coordinate is selected
  let effectiveSelectedLoc = primarySelectedLoc
  if (params.locality && availableLocalities.length > 0) {
    const matchedLocality = availableLocalities.find(
      (l) => l.id === params.locality || l.name.toLowerCase() === params.locality?.toLowerCase()
    )
    if (matchedLocality) {
      effectiveSelectedLoc = {
        ...primarySelectedLoc,
        locationId: `thane-${matchedLocality.id}`,
        localityName: matchedLocality.name,
        displayName: `${matchedLocality.name}, Thane, Maharashtra`,
        latitude: matchedLocality.latitude,
        longitude: matchedLocality.longitude,
      }
      if (!scopeLocations.some((l) => l.locationId === effectiveSelectedLoc.locationId)) {
        scopeLocations = [effectiveSelectedLoc, ...scopeLocations]
      }
    }
  }

  // 2. Check Phase 4 Authentic Satellite Provider Status
  const satAvailability = getSatelliteAvailability()
  const satelliteConfigured = satAvailability.authenticSatelliteAvailable

  // 3. Fetch Live/Recent NWP Weather, CAMS Air Quality, Synthetic Archive Lookup, and Selected 5-Year Pattern in parallel
  const currentCalendarMonth = timeMode === "historical" ? historicalMonth : getCurrentIstMonth()
  const syntheticLookup = querySyntheticArchiveLookup(historicalYear, currentCalendarMonth)

  const [liveWeatherMap, liveAqMap, fiveYearPattern] = await Promise.all([
    timeMode === "historical"
      ? Promise.resolve(new Map<string, RawLiveWeatherPoint>())
      : fetchBatchedOpenMeteoWeather(scopeLocations, timeMode),
    timeMode === "historical"
      ? Promise.resolve(new Map<string, RawLiveAqPoint>())
      : fetchBatchedOpenMeteoAq(scopeLocations),
    fetchFiveYearPatternForLocation(effectiveSelectedLoc),
  ])

  const lastUpdatedAt = new Date().toISOString()

  // 4. Assemble Monitored Map Points with strict provenance
  const points: HeatMapPoint[] = scopeLocations.map((loc) => {
    const histKey = loc.historicalCityId?.toLowerCase() ?? null
    const synthPeriod = histKey ? syntheticLookup.periodByCity.get(histKey) ?? null : null
    const synthBase5Yr = histKey ? syntheticLookup.baseline5YrByCity.get(histKey) ?? null : null
    const synth2025 = histKey ? syntheticLookup.lastYear2025ByCity.get(histKey) ?? null : null
    const authSat = satelliteConfigured ? getLatestValidSatelliteObservation(loc) : null

    const wx = liveWeatherMap.get(loc.locationId) ?? null
    const aq = liveAqMap.get(loc.locationId) ?? null

    // Resolve meteorology according to timeMode
    let airTempC: number | null = null
    let apparentTempC: number | null = null
    let humidityPct: number | null = null
    let rainfallMm: number | null = null
    let forecastRain24hMm: number | null = null
    let windSpeedKmh: number | null = null
    let cloudCoverPct: number | null = null
    let usAqi: number | null = null
    let pm25: number | null = null
    let pm10: number | null = null

    if (timeMode === "historical") {
      if (synthPeriod) {
        airTempC = round1(synthPeriod.air_temp_mean_c)
        humidityPct = round1(synthPeriod.humidity_mean_pct)
        rainfallMm = round1(synthPeriod.rainfall_total_mm)
        windSpeedKmh = round1(synthPeriod.wind_speed_mean_kmh)
        cloudCoverPct = round1(synthPeriod.cloud_cover_mean_pct)
        pm25 = round1(synthPeriod.pm25_mean_ug_m3)
        pm10 = round1(synthPeriod.pm10_mean_ug_m3)
      } else if (
        loc.locationId === effectiveSelectedLoc.locationId &&
        fiveYearPattern.available &&
        fiveYearPattern.classification === "REANALYSIS"
      ) {
        const yrRec = fiveYearPattern.records.find((r) => r.year === historicalYear)
        const moAir = fiveYearPattern.monthBaselineAirTempC.get(historicalMonth)
        const moRain = fiveYearPattern.monthBaselineRainMm.get(historicalMonth)
        airTempC = historicalMonth === 0 ? yrRec?.meanAirTempC ?? null : moAir?.avg5Yr ?? yrRec?.meanAirTempC ?? null
        rainfallMm = historicalMonth === 0 ? yrRec?.rainfallTotalMm ?? null : moRain?.avg5Yr ?? null
      }
    } else if (wx) {
      airTempC =
        timeMode === "live"
          ? round1(wx.airTempC)
          : round1(wx.pastPeriodMeanTempC ?? wx.airTempC)
      apparentTempC = round1(wx.apparentTempC)
      humidityPct = round1(wx.humidityPct)
      rainfallMm =
        timeMode === "live"
          ? round1(wx.rain24hMm ?? wx.rainCurrentMm)
          : round1(wx.pastPeriodRainMm ?? wx.rain24hMm)
      forecastRain24hMm = round1(wx.rain24hMm)
      windSpeedKmh = round1(wx.windSpeedKmh)
      cloudCoverPct = round1(wx.cloudCoverPct)
      usAqi = aq?.usAqi !== null && aq?.usAqi !== undefined ? Math.round(aq.usAqi) : null
      pm25 = round1(aq?.pm25 ?? null)
      pm10 = round1(aq?.pm10 ?? null)
    }

    // Scientific heat stress calculation (Phase 3/5)
    const heatStress = buildHeatStressAssessment({
      temperature2m: airTempC,
      relativeHumidity2m: humidityPct,
      apparentTemperature: apparentTempC,
    })
    const heatIndexC = heatStress.heatIndexC.value
    const wetBulbC = heatStress.wetBulbTemperatureC.value

    // Satellite or explicitly-enabled Synthetic Demo surface proxies
    let lstDayC: number | null = null
    let lstNightC: number | null = null
    let ndvi: number | null = null
    let ndbi: number | null = null
    let ndwi: number | null = null
    let satelliteClassification: DataClassification = "UNAVAILABLE"
    let satelliteAcquisitionPeriod: string | null = null

    if (authSat && authSat.status === "AVAILABLE") {
      lstDayC = round1(authSat.lstDayC)
      lstNightC = round1(authSat.lstNightC)
      ndvi = round3(authSat.ndvi)
      ndbi = round3(authSat.ndbi)
      ndwi = round3(authSat.ndwi)
      satelliteClassification = "SATELLITE_DERIVED"
      satelliteAcquisitionPeriod = authSat.acquisitionDate
    } else if (syntheticDemoMode && synthPeriod) {
      lstDayC = round1(synthPeriod.lst_day_mean_c)
      lstNightC = round1(synthPeriod.lst_night_mean_c)
      ndvi = round3(synthPeriod.ndvi)
      ndbi = round3(synthPeriod.ndbi)
      ndwi = round3(synthPeriod.ndwi)
      satelliteClassification = "SYNTHETIC"
      satelliteAcquisitionPeriod =
        historicalMonth > 0
          ? `${MONTH_NAMES[historicalMonth]} ${historicalYear} (Synthetic Demo)`
          : `${historicalYear} Annual Avg (Synthetic Demo)`
    }

    // Resolve active layer display value & compatible 2021–2025 baseline
    let activeValue: number | null = null
    let activeUnit = "°C"
    let activeClassification: DataClassification = "UNAVAILABLE"
    let baseVal: number | null = null
    let y2025Val: number | null = null
    let baseClass: DataClassification = "UNAVAILABLE"

    if (activeLayer === "heat") {
      if (heatSubVariable === "lst") {
        activeValue = lstDayC
        activeUnit = "°C"
        activeClassification = satelliteClassification
        if (synthBase5Yr && satelliteClassification === "SYNTHETIC") {
          baseVal = round1(synthBase5Yr.lst_day_mean_c)
          y2025Val = round1(synth2025?.lst_day_mean_c ?? null)
          baseClass = "SYNTHETIC"
        }
      } else {
        activeValue = airTempC
        activeUnit = "°C"
        activeClassification =
          timeMode === "historical"
            ? synthPeriod
              ? "SYNTHETIC"
              : airTempC !== null
              ? "REANALYSIS"
              : "UNAVAILABLE"
            : airTempC !== null
            ? "MODEL_ESTIMATED"
            : "UNAVAILABLE"

        if (synthBase5Yr) {
          baseVal = round1(synthBase5Yr.air_temp_mean_c)
          y2025Val = round1(synth2025?.air_temp_mean_c ?? null)
          baseClass = "SYNTHETIC"
        } else if (loc.locationId === effectiveSelectedLoc.locationId) {
          const era5Mo = fiveYearPattern.monthBaselineAirTempC.get(currentCalendarMonth || 5)
          if (era5Mo) {
            baseVal = round1(era5Mo.avg5Yr)
            y2025Val = round1(era5Mo.y2025)
            baseClass = "REANALYSIS"
          }
        }
      }
    } else if (activeLayer === "vegetation") {
      activeValue = ndvi
      activeUnit = "NDVI"
      activeClassification = satelliteClassification
      if (synthBase5Yr && satelliteClassification === "SYNTHETIC") {
        baseVal = round3(synthBase5Yr.ndvi)
        y2025Val = round3(synth2025?.ndvi ?? null)
        baseClass = "SYNTHETIC"
      }
    } else if (activeLayer === "built_up") {
      activeValue = ndbi
      activeUnit = "NDBI"
      activeClassification = satelliteClassification
      if (synthBase5Yr && satelliteClassification === "SYNTHETIC") {
        baseVal = round3(synthBase5Yr.ndbi)
        y2025Val = round3(synth2025?.ndbi ?? null)
        baseClass = "SYNTHETIC"
      }
    } else if (activeLayer === "rainfall") {
      activeValue = rainfallMm
      activeUnit = "mm"
      activeClassification =
        timeMode === "historical"
          ? synthPeriod
            ? "SYNTHETIC"
            : rainfallMm !== null
            ? "REANALYSIS"
            : "UNAVAILABLE"
          : rainfallMm !== null
          ? "FORECAST"
          : "UNAVAILABLE"
      if (synthBase5Yr && timeMode === "historical") {
        baseVal = round1(synthBase5Yr.rainfall_total_mm)
        y2025Val = round1(synth2025?.rainfall_total_mm ?? null)
        baseClass = "SYNTHETIC"
      }
    } else if (activeLayer === "aqi") {
      if (timeMode === "historical") {
        activeValue = pm25
        activeUnit = "μg/m³ PM2.5"
        activeClassification = pm25 !== null ? "SYNTHETIC" : "UNAVAILABLE"
        if (synthBase5Yr) {
          baseVal = round1(synthBase5Yr.pm25_mean_ug_m3)
          y2025Val = round1(synth2025?.pm25_mean_ug_m3 ?? null)
          baseClass = "SYNTHETIC"
        }
      } else {
        activeValue = usAqi
        activeUnit = "US AQI"
        activeClassification = usAqi !== null ? "MODEL_ESTIMATED" : "UNAVAILABLE"
      }
    } else {
      // Waterlogging
      activeValue = forecastRain24hMm ?? rainfallMm
      activeUnit = "mm/24h"
      activeClassification = activeValue !== null ? "FORECAST" : "UNAVAILABLE"
    }

    const sev = classifyLayerSeverity({
      layer: activeLayer,
      heatSubVariable,
      value: activeValue,
      heatStressRefTempC: heatIndexC ?? apparentTempC ?? airTempC,
      isMonthlyRainfall: timeMode === "historical",
    })

    const formatVal = (v: number | null): string => {
      if (v === null) return "N/A"
      if (activeLayer === "vegetation" || activeLayer === "built_up") return v.toFixed(2)
      if (activeLayer === "aqi" && timeMode !== "historical") return `${Math.round(v)}`
      return `${v.toFixed(1)}${activeUnit === "°C" ? "°C" : ` ${activeUnit}`}`
    }

    // Equivalent-period comparison check:
    // In live mode, comparing current air temp against synthetic monthly baseline is flagged explicitly as a demonstration comparison!
    const delta =
      activeValue !== null && baseVal !== null
        ? round2(activeValue - baseVal)
        : null
    const formattedDelta =
      delta !== null
        ? `${delta >= 0 ? "+" : ""}${
            activeLayer === "vegetation" || activeLayer === "built_up"
              ? delta.toFixed(2)
              : delta.toFixed(1)
          }${activeUnit === "°C" ? "°C" : ""}`
        : null

    const isDemoComparison = timeMode !== "historical" && baseClass === "SYNTHETIC"

    return {
      locationId: loc.locationId,
      city: loc.localityName ? `${loc.localityName} (${loc.cityName})` : loc.cityName,
      district: loc.districtName ?? null,
      state: loc.stateName ?? "India",
      locality: loc.localityName ?? null,
      latitude: loc.latitude,
      longitude: loc.longitude,
      elevationMeters: loc.elevationMeters ?? wx?.elevationMeters ?? null,
      population: loc.population ?? null,
      isCapital: Boolean(loc.isCapital),
      isPriorityLabel:
        PRIORITY_NATIONAL_LABEL_IDS.has(loc.locationId.toLowerCase()) ||
        loc.locationId === effectiveSelectedLoc.locationId,
      hasSyntheticHistory: Boolean(loc.historicalCityId),

      airTempC,
      apparentTempC,
      heatIndexC,
      wetBulbC,
      humidityPct,
      rainfallMm,
      forecastRain24hMm,
      windSpeedKmh,
      cloudCoverPct,
      usAqi,
      usAqiCategory: usAqi !== null ? describeUsAqiCategory(usAqi) : null,
      pm25,
      pm10,

      lstDayC,
      lstNightC,
      ndvi,
      ndbi,
      ndwi,
      satelliteClassification,
      satelliteAcquisitionPeriod,

      activeValue,
      activeFormattedValue: formatVal(activeValue),
      activeUnit,
      activeClassification,
      severity: sev.tier,
      severityLabel: sev.label,
      glowWeight: sev.glowWeight,

      baseline: {
        available: baseVal !== null,
        value: baseVal,
        lastYear2025Value: y2025Val,
        delta,
        formattedDelta,
        periodLabel:
          currentCalendarMonth > 0
            ? `${MONTH_NAMES[currentCalendarMonth]} 2021–2025`
            : "2021–2025",
        classification: baseClass,
        isDemonstrationComparison: isDemoComparison,
        note:
          baseVal === null
            ? "No compatible 2021–2025 baseline available for this metric/location."
            : isDemoComparison
            ? `Demonstration comparison vs synthetic ${MONTH_NAMES[currentCalendarMonth]} 2021–2025 archive mean (not a measured climate anomaly).`
            : baseClass === "REANALYSIS"
            ? `Comparable ${MONTH_NAMES[currentCalendarMonth]} 2021–2025 ECMWF ERA5 reanalysis baseline.`
            : `Synthetic ${MONTH_NAMES[currentCalendarMonth]} 2021–2025 archive baseline (Demo Mode).`,
      },
    }
  })

  // 5. Identify Selected Location Point
  const selectedPoint =
    points.find((p) => p.locationId === effectiveSelectedLoc.locationId) ?? points[0]

  // 6. Compute Four Top Summary Cards (strictly honest, zero fabrication!)
  const successfulWeatherPoints = points.filter((p) => p.airTempC !== null)
  const scopeMeanTemp = round1(meanOf(points.map((p) => p.airTempC)))
  const scopeMeanBaselineTemp = round1(
    meanOf(
      points
        .filter((p) => p.baseline.available && activeLayer === "heat" && heatSubVariable === "air_temp")
        .map((p) => p.baseline.value)
    )
  )
  const representedStates = new Set(points.map((p) => p.state))

  // Card 1: Current Temperature
  const scopeTitle =
    scope === "national"
      ? `India (${timeMode === "live" ? "Live" : timeMode === "historical" ? `${historicalYear}` : timeMode})`
      : scope === "state" && canonicalState
      ? `${canonicalState} (${timeMode === "live" ? "Live" : historicalYear})`
      : `${effectiveSelectedLoc.cityName} (${timeMode === "live" ? "Live" : historicalYear})`

  const card1Temp =
    scope === "city" || scope === "locality" ? selectedPoint.airTempC : scopeMeanTemp

  const card1Delta =
    scope === "city" || scope === "locality"
      ? selectedPoint.baseline.available &&
        selectedPoint.airTempC !== null &&
        selectedPoint.baseline.value !== null &&
        activeLayer === "heat" &&
        heatSubVariable === "air_temp"
        ? round1(selectedPoint.airTempC - selectedPoint.baseline.value)
        : null
      : scopeMeanTemp !== null && scopeMeanBaselineTemp !== null
      ? round1(scopeMeanTemp - scopeMeanBaselineTemp)
      : null

  // Card 2: Active Hotspots / High-Heat Monitoring Locations (documented threshold!)
  const highHeatThreshold = 35.0
  const elevatedHeatPoints = points.filter(
    (p) => (p.heatIndexC ?? p.apparentTempC ?? p.airTempC ?? -999) >= highHeatThreshold
  )
  const severePoints = points.filter((p) => p.severity === "severe" || p.severity === "extreme")
  const hotspotCount = satelliteConfigured ? severePoints.length : elevatedHeatPoints.length

  // Card 4: Mean Vegetation (NDVI)
  const validNdviPoints = points.filter((p) => p.ndvi !== null)
  const meanNdvi = round2(meanOf(validNdviPoints.map((p) => p.ndvi)))

  const summaryCards: HeatMapPayload["summaryCards"] = {
    currentTemperature: {
      title: scopeTitle,
      valueFormatted: card1Temp !== null ? `${card1Temp.toFixed(1)}°C` : "Unavailable",
      valueC: card1Temp,
      sublabel:
        card1Delta !== null
          ? `${card1Delta >= 0 ? "+" : ""}${card1Delta.toFixed(1)}°C vs 21–25 ${
              selectedPoint.baseline.classification === "SYNTHETIC" ? "demo avg" : "ERA5 avg"
            }`
          : scope === "national"
          ? `Mean of ${successfulWeatherPoints.length} sampled cities (${representedStates.size} states/UTs)`
          : `${successfulWeatherPoints.length} monitored coordinate${successfulWeatherPoints.length === 1 ? "" : "s"}`,
      deltaFormatted: card1Delta !== null ? `${card1Delta >= 0 ? "+" : ""}${card1Delta.toFixed(1)}°C` : null,
      deltaPositiveIsWarm: (card1Delta ?? 0) >= 0,
      samplingMethod:
        scope === "national"
          ? `Sampled mean across ${successfulWeatherPoints.length} representative Indian cities (not a continuous spatial grid)`
          : `Open-Meteo NWP (~9–25 km) for selected scope`,
      source: timeMode === "historical" ? "Weather Data 2021–2025 / ERA5" : "Open-Meteo NWP",
      classification:
        timeMode === "historical"
          ? syntheticDemoMode
            ? "SYNTHETIC"
            : "REANALYSIS"
          : card1Temp !== null
          ? "MODEL_ESTIMATED"
          : "UNAVAILABLE",
    },
    activeHotspots: {
      title: satelliteConfigured ? "Active Hotspots" : "High-Heat Locations",
      count: successfulWeatherPoints.length > 0 ? hotspotCount : null,
      countFormatted:
        successfulWeatherPoints.length > 0 ? String(hotspotCount) : "N/A",
      sublabel: satelliteConfigured
        ? `Satellite LST ≥ 42°C across ${points.length} sites`
        : `Feels-like ≥ ${highHeatThreshold}°C (${successfulWeatherPoints.length} monitored)`,
      thresholdDescription: satelliteConfigured
        ? "Verified satellite daytime LST ≥ 42°C."
        : `Monitored coordinates with NOAA Heat Index / Apparent Temp ≥ ${highHeatThreshold}°C (point monitoring — not verified urban heat island clusters).`,
      isSpatialClusterVerified: satelliteConfigured,
      classification: satelliteConfigured
        ? "SATELLITE_DERIVED"
        : timeMode === "historical"
        ? "SYNTHETIC"
        : "MODEL_ESTIMATED",
    },
    populationAtRisk: {
      title: "Population at High Risk",
      valueFormatted: "Not Assessed",
      sublabel: "Requires demographic exposure layer",
      methodologyNote:
        "Accurate high-risk population counts require Census/WorldPop gridded demographics intersected with verified hazard rasters and vulnerability indices. Population numbers are never fabricated.",
      classification: "UNAVAILABLE",
    },
    meanVegetationNdvi: {
      title: "Mean Vegetation (NDVI)",
      valueFormatted: meanNdvi !== null ? meanNdvi.toFixed(2) : "Not Assessed",
      value: meanNdvi,
      sublabel: satelliteConfigured
        ? `Satellite NDVI · ${validNdviPoints.length} sites`
        : meanNdvi !== null
        ? `Synthetic 2021–2025 Demo (${validNdviPoints.length} cities)`
        : "GEE satellite not configured",
      acquisitionPeriod:
        validNdviPoints[0]?.satelliteAcquisitionPeriod ?? null,
      source: satelliteConfigured
        ? "Google Earth Engine (Sentinel-2 / MODIS)"
        : meanNdvi !== null
        ? "Weather Data 2021–2025 Synthetic Proxy"
        : "Google Earth Engine (Not Configured)",
      classification: satelliteConfigured
        ? "SATELLITE_DERIVED"
        : meanNdvi !== null
        ? "SYNTHETIC"
        : "UNAVAILABLE",
    },
  }

  // 7. Build Selected Location Right-Side Panels
  const primaryHeatMetric =
    selectedPoint.heatIndexC !== null
      ? { title: "NOAA Heat Index", val: `${selectedPoint.heatIndexC.toFixed(1)}°C` }
      : selectedPoint.apparentTempC !== null
      ? { title: "Apparent Temp (Feels like)", val: `${selectedPoint.apparentTempC.toFixed(1)}°C` }
      : selectedPoint.airTempC !== null
      ? { title: "2m Air Temperature", val: `${selectedPoint.airTempC.toFixed(1)}°C` }
      : { title: "Thermal Stress", val: "Unavailable" }

  const severityCardMetric =
    activeLayer === "heat" && heatSubVariable === "air_temp"
      ? primaryHeatMetric
      : activeLayer === "heat" && heatSubVariable === "lst"
      ? {
          title: "Daytime Surface LST",
          val: selectedPoint.lstDayC !== null ? `${selectedPoint.lstDayC.toFixed(1)}°C` : "Unavailable",
        }
      : activeLayer === "aqi"
      ? {
          title: timeMode === "historical" ? "Synthetic PM2.5" : "US EPA AQI (CAMS)",
          val: selectedPoint.activeFormattedValue,
        }
      : activeLayer === "rainfall"
      ? { title: "Rainfall Accumulation", val: selectedPoint.activeFormattedValue }
      : activeLayer === "vegetation"
      ? { title: "Vegetation Index (NDVI)", val: selectedPoint.activeFormattedValue }
      : activeLayer === "built_up"
      ? { title: "Built-up Index (NDBI)", val: selectedPoint.activeFormattedValue }
      : { title: "24h Rain Trigger", val: selectedPoint.activeFormattedValue }

  const deltaStripParts: string[] = []
  if (selectedPoint.baseline.available && selectedPoint.baseline.formattedDelta) {
    deltaStripParts.push(
      `${selectedPoint.baseline.formattedDelta} vs ${selectedPoint.baseline.periodLabel} ${
        selectedPoint.baseline.classification === "SYNTHETIC" ? "demo avg" : "ERA5 avg"
      }`
    )
  }
  if (
    selectedPoint.baseline.lastYear2025Value !== null &&
    selectedPoint.activeValue !== null
  ) {
    const d25 = round1(selectedPoint.activeValue - selectedPoint.baseline.lastYear2025Value)
    if (d25 !== null) {
      deltaStripParts.push(`${d25 >= 0 ? "+" : ""}${d25.toFixed(1)}${selectedPoint.activeUnit === "°C" ? "°C" : ""} vs 2025`)
    }
  }
  if (deltaStripParts.length === 0) {
    deltaStripParts.push(
      selectedPoint.wetBulbC !== null
        ? `Stull Wet-Bulb: ${selectedPoint.wetBulbC.toFixed(1)}°C · UTCI: Unavailable`
        : selectedPoint.baseline.note
    )
  }

  // Waterlogging Readiness (Phase 5)
  const floodReadiness = evaluateFloodAndWaterloggingReadiness({
    cityId: effectiveSelectedLoc.historicalCityId,
    displayName: effectiveSelectedLoc.displayName,
    state: effectiveSelectedLoc.stateName,
    latitude: effectiveSelectedLoc.latitude,
    longitude: effectiveSelectedLoc.longitude,
    currentRainMmH: selectedPoint.rainfallMm,
    forecastRain24hMm: selectedPoint.forecastRain24hMm,
  })
  const frResults = floodReadiness.results as Record<string, any>

  // Comparison Floating Panel (4 slots)
  const currentPeriodLabel =
    timeMode === "live"
      ? "Live (Now)"
      : timeMode === "yesterday"
      ? "Yesterday"
      : timeMode === "last7d"
      ? "Last 7 Days"
      : timeMode === "last30d"
      ? "Last 30 Days"
      : historicalMonth > 0
      ? `${MONTH_NAMES[historicalMonth].slice(0, 3)} ${historicalYear}`
      : `Year ${historicalYear}`

  const fmtComp = (v: number | null): string => {
    if (v === null) return "N/A"
    if (activeLayer === "vegetation" || activeLayer === "built_up") return v.toFixed(2)
    if (activeLayer === "aqi" && timeMode !== "historical") return String(Math.round(v))
    return `${v.toFixed(1)}${selectedPoint.activeUnit === "°C" ? "°C" : ` ${selectedPoint.activeUnit}`}`
  }

  const comparisonPanel: HeatMapPayload["selectedLocation"]["comparisonPanel"] = {
    locationLabel: effectiveSelectedLoc.localityName
      ? `${effectiveSelectedLoc.localityName}, ${effectiveSelectedLoc.cityName}`
      : effectiveSelectedLoc.cityName,
    variableLabel:
      activeLayer === "heat"
        ? heatSubVariable === "lst"
          ? "Daytime LST"
          : "Air Temp"
        : activeLayer === "vegetation"
        ? "NDVI"
        : activeLayer === "built_up"
        ? "NDBI"
        : activeLayer === "rainfall"
        ? "Rainfall"
        : activeLayer === "aqi"
        ? timeMode === "historical"
          ? "PM2.5"
          : "US AQI"
        : "24h Rain Trigger",
    unit: selectedPoint.activeUnit,
    currentLabel: currentPeriodLabel,
    currentValueFormatted: selectedPoint.activeFormattedValue,
    fiveYearAvgLabel: `5-Yr Avg (2021–2025${currentCalendarMonth > 0 ? ` · ${MONTH_NAMES[currentCalendarMonth].slice(0, 3)}` : ""})`,
    fiveYearAvgFormatted: fmtComp(selectedPoint.baseline.value),
    lastYearLabel: `Last Year (2025${currentCalendarMonth > 0 ? ` · ${MONTH_NAMES[currentCalendarMonth].slice(0, 3)}` : ""})`,
    lastYearFormatted: fmtComp(selectedPoint.baseline.lastYear2025Value),
    deltaFormatted: selectedPoint.baseline.formattedDelta ?? "N/A",
    deltaSublabel: selectedPoint.baseline.available
      ? selectedPoint.baseline.isDemonstrationComparison
        ? "vs 5-Yr Demo Avg"
        : "vs 5-Yr Avg"
      : "No baseline",
    deltaIsPositiveBad: activeLayer !== "vegetation",
    isEquivalentPeriod: currentCalendarMonth > 0,
    isSyntheticBaseline: selectedPoint.baseline.classification === "SYNTHETIC",
    explanationNote: selectedPoint.baseline.note,
  }

  // Service status & header sync
  const weatherOk = timeMode === "historical" || successfulWeatherPoints.length > 0
  const airQualityOk = timeMode === "historical" || points.some((p) => p.usAqi !== null)
  const serviceState: HeatPulseServiceState =
    timeMode === "historical"
      ? "CACHED"
      : weatherOk && airQualityOk
      ? "LIVE"
      : weatherOk
      ? "PARTIAL"
      : "UNAVAILABLE"

  const bannerKind: "application_advisory" | "neutral_status" | "unavailable_status" =
    serviceState === "UNAVAILABLE"
      ? "unavailable_status"
      : selectedPoint.severity === "extreme" ||
        selectedPoint.severity === "severe" ||
        selectedPoint.severity === "high"
      ? "application_advisory"
      : "neutral_status"

  const bannerMessage =
    timeMode === "historical"
      ? `Historical Archive Mode (${MONTH_NAMES[historicalMonth]} ${historicalYear}) — 20 cities display SYNTHETIC 2021–2025 data; other Indian locations use ECMWF ERA5 Reanalysis.`
      : selectedPoint.airTempC !== null
      ? `${effectiveSelectedLoc.displayName} live 2m air temp ${selectedPoint.airTempC.toFixed(1)}°C (${severityCardMetric.title}: ${severityCardMetric.val}) · ${successfulWeatherPoints.length} monitored coordinates across ${representedStates.size} states/UTs. Official IMD/CPCB advisories always take priority.`
      : "Live environmental telemetry temporarily degraded. Verify with official IMD/CPCB bulletins."

  // Available cities for the City filter dropdown
  const availableCitiesInScope = (canonicalState ? getLocationsForState(canonicalState) : getAllIndiaLocations()).map(
    (l) => ({
      locationId: l.locationId,
      city: l.cityName,
      state: l.stateName ?? "India",
      latitude: l.latitude,
      longitude: l.longitude,
      hasSyntheticHistory: Boolean(l.historicalCityId),
    })
  )

  return {
    ok: true,
    scope,
    selectedState: canonicalState,
    selectedCityId: effectiveSelectedLoc.locationId,
    selectedLocality: params.locality ?? null,
    activeLayer,
    heatSubVariable,
    timeMode,
    historicalYear,
    historicalMonth,
    syntheticDemoMode,
    fiveYearTrendEnabled,

    serviceStatus: {
      state: serviceState,
      label:
        timeMode === "historical"
          ? "Historical Archive Mode"
          : serviceState === "LIVE"
          ? "Live Earth Pulse"
          : serviceState === "PARTIAL"
          ? "Partial Telemetry"
          : "Feed Unavailable",
      lastUpdatedAt,
      weatherOk,
      airQualityOk,
      satelliteConfigured,
      satelliteSetupNote: satelliteConfigured
        ? "Authentic Google Earth Engine satellite observations loaded."
        : "Google Earth Engine is not configured (GEE_PROJECT_ID / GEE_SERVICE_ACCOUNT_KEY_PATH). Authentic LST, NDVI, and NDBI rasters are unavailable in Live mode; enable Synthetic Demo Mode or switch to Historical (2021–2025) to inspect simulated 20-city satellite proxies.",
      monitoredCount: points.length,
      successfulCount: successfulWeatherPoints.length,
      representedStatesCount: representedStates.size,
    },

    summaryCards,
    legend: buildLegendSpec({
      layer: activeLayer,
      heatSubVariable,
      timeMode,
      syntheticDemoMode,
      satelliteConfigured,
    }),
    points,

    selectedLocation: {
      location: effectiveSelectedLoc,
      point: selectedPoint,
      elevationMeters: selectedPoint.elevationMeters,
      regionArtworkKey: resolveRegionArtworkKey(effectiveSelectedLoc),
      severityCard: {
        tier: selectedPoint.severity,
        badgeLabel: selectedPoint.severityLabel,
        metricTitle: severityCardMetric.title,
        metricValueFormatted: severityCardMetric.val,
        secondaryMetricNote:
          selectedPoint.wetBulbC !== null
            ? `Wet-Bulb: ${selectedPoint.wetBulbC.toFixed(1)}°C`
            : "UTCI unavailable (no Tmrt)",
        populationRiskLabel: "Not Assessed",
        populationRiskNote:
          "Individual & demographic population risk requires gridded Census/WorldPop exposure & vulnerability layers.",
        comparisonStripText: deltaStripParts.join("  |  "),
        classification: selectedPoint.activeClassification,
        disclaimer:
          "Environmental severity reflects model-estimated NWP/CAMS or archive data; NOT an official IMD heatwave warning.",
      },
      comparisonPanel,
      fiveYearPattern: {
        available: fiveYearPattern.available,
        periodLabel: "2021–2025",
        classification: fiveYearPattern.classification,
        sourceLabel: fiveYearPattern.sourceLabel,
        highHeatThresholdC: HIGH_HEAT_DAY_THRESHOLD_C,
        thresholdDisclaimer:
          "High-heat day counts represent days with daily maximum air temperature ≥ 40°C (documented threshold — NOT official IMD heatwave days, which require station-specific departure criteria).",
        records: fiveYearPattern.records,
        unavailableReason: fiveYearPattern.unavailableReason,
      },
      coolingPotential: buildCoolingPotentialCards({
        selectedLoc: effectiveSelectedLoc,
        point: selectedPoint,
        syntheticDemoMode,
      }),
      recommendedInterventions: buildRecommendedInterventions({
        point: selectedPoint,
      }),
      waterloggingReadiness: {
        rainfallIndicatorCategory:
          frResults.heavyRainfallIndicator?.category ?? "Unavailable",
        rainfallIndicatorBasis:
          frResults.heavyRainfallIndicator?.basis ?? "Rainfall forecast unavailable.",
        observedIncidentsStatus:
          frResults.observedWaterlogging?.reason ??
          "No verified live municipal waterlogging incident feed connected.",
        susceptibilityModelStatus:
          frResults.floodSusceptibilityModel?.reason ??
          "DEM, slope, soil moisture, and drainage networks are not integrated.",
        limitations: floodReadiness.knownLimitations,
      },
    },

    availableStates: [...ALL_36_INDIA_REGIONS],
    availableCitiesInScope,
    availableLocalities,

    headerSync: {
      ecoShieldLabel: `${effectiveSelectedLoc.cityName} Eco-Shield`,
      serviceState,
      serviceLabel:
        timeMode === "historical"
          ? "Historical Archive"
          : serviceState === "LIVE"
          ? "Live Earth Pulse"
          : "Partial Telemetry",
      lastUpdatedAt,
      banner: {
        kind: bannerKind,
        heading: timeMode === "historical" ? "ARCHIVE DEMO:" : "APP ADVISORY:",
        message: bannerMessage,
        sourceNote:
          timeMode === "historical"
            ? "Weather Data 2021–2025 Archive (SYNTHETIC) / ECMWF ERA5 Reanalysis"
            : "Open-Meteo NWP & Copernicus CAMS (MODEL_ESTIMATED)",
      },
    },

    provenanceNotes: [
      `Live weather: Open-Meteo NWP (~9–25 km grid, MODEL_ESTIMATED / FORECAST); Air Quality: Copernicus CAMS (~40 km, US EPA AQI — never CPCB NAQI).`,
      `5-Year Local Archive (2021–2025): Weather Data/Weather Data.csv (1,200 monthly rows) & weather_daily.csv (36,520 daily rows) across ${indiaCityRegistry.listCities().length} cities — explicitly SYNTHETIC.`,
      `Non-archive Indian cities use ECMWF ERA5 Reanalysis via Open-Meteo Historical API (REANALYSIS) for 2021–2025 temperature and rainfall trends.`,
      `Authentic Satellite (Landsat 8/9, Sentinel-2, MODIS via GEE): ${satelliteConfigured ? "CONFIGURED" : "NOT CONFIGURED — never faked from weather APIs"}.`,
    ],
  }
}
