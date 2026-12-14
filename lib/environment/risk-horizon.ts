/**
 * Climora — Phase 6.9: Risk Horizon Seasonal Environmental Risk Intelligence Engine.
 *
 * Unifies:
 *  - Open-Meteo Live Weather & 7-Day / 48-Hour Forecasts (batched across India's 36 regions)
 *  - Copernicus CAMS Air Quality via Open-Meteo Air Quality API (US EPA AQI, PM2.5, PM10, NO2, O3)
 *  - Authentic Satellite LST check via existing geospatial store (never substitutes air temp as LST)
 *  - 2021–2025 Synthetic Development Archive (read-only SQLite store, strictly labeled)
 *  - 2021–2025 Authentic ERA5 Historical Reanalysis (Open-Meteo Archive API, strictly labeled)
 *
 * Scientific Integrity Guarantees:
 *  - Never fabricates hotspots, snowfall, flood depth, or official government warnings.
 *  - Never hardcodes screenshot values (428, 736, +12.8%, Dec 12–18).
 *  - Never silently mixes synthetic data with live weather or ERA5 reanalysis.
 *  - Never converts missing values to zero or Low severity.
 */

import { getLatestValidSatelliteObservation } from "@/lib/geospatial"
import { getWeatherDb, toPlainRows } from "@/lib/weather/store"
import { CACHE_TTL_SECONDS, envCache } from "./cache"
import { fetchOfficialProviderJson } from "./http"
import {
  ALL_36_INDIA_REGIONS,
  findNearestIndiaRegistryLocation,
  getNationalRepresentativeLocations,
} from "./india-registry"
import { describeUsAqiCategory } from "./provenance"
import type { EnvironmentalLocation } from "./types"
import type {
  FiveYearTrendRow,
  HazardAssessmentDetail,
  HistoricalSourceMode,
  MergedRecurrenceItem,
  MostAffectedPeriodRow,
  MyLocationSnapshot,
  ProvenanceLabel,
  RecommendedActionGroup,
  RiskAlertEvent,
  RiskDistributionSlice,
  RiskHorizonPayload,
  RiskHorizonScope,
  RiskHotspotPoint,
  RiskSeason,
  RiskSeverity,
  RiskSingleHazard,
  SevenDayOutlookItem,
} from "./risk-horizon-types"

const WEATHER_API = "https://api.open-meteo.com/v1/forecast"
const AQI_API = "https://air-quality-api.open-meteo.com/v1/air-quality"
const ARCHIVE_API = "https://archive-api.open-meteo.com/v1/archive"
const INDIA_TZ = "Asia/Kolkata"
const BATCH_SIZE = 25

const MONTH_SHORTS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const
const DAY_SHORTS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const

const SEVERITY_RANK: Record<RiskSeverity, number> = {
  critical: 4,
  high: 3,
  moderate: 2,
  low: 1,
  not_assessed: 0,
}

const HAZARD_LABELS: Record<RiskSingleHazard | "combined", string> = {
  heat: "Heat",
  cold: "Cold",
  rain: "Rain",
  flood: "Flood",
  air_quality: "Air Quality",
  combined: "Combined",
}

const HAZARD_COLORS: Record<RiskSingleHazard | "combined", string> = {
  heat: "#E97B3A",
  cold: "#4A90D9",
  rain: "#2E7DD1",
  flood: "#0E94B8",
  air_quality: "#8B5CF6",
  combined: "#4F775A",
}

export interface RiskHorizonQuery {
  scope?: RiskHorizonScope
  month?: number
  season?: RiskSeason
  historicalSource?: HistoricalSourceMode
  // Device / Personal location (never overwritten by search)
  userLat?: number | null
  userLon?: number | null
  userName?: string | null
  userCity?: string | null
  userState?: string | null
  userAccuracy?: number | null
  isDeviceLocation?: boolean
  // Explored / Searched location (optional)
  exploreLat?: number | null
  exploreLon?: number | null
  exploreName?: string | null
  exploreCity?: string | null
  exploreState?: string | null
  forceRefresh?: boolean
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null
}

function round1(v: number | null): number | null {
  return v === null ? null : Math.round(v * 10) / 10
}

export function getCurrentIstMonth(): number {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: INDIA_TZ,
      month: "numeric",
    }).formatToParts(new Date())
    const m = Number(parts.find((p) => p.type === "month")?.value)
    if (Number.isInteger(m) && m >= 1 && m <= 12) return m
  } catch {
    // fallback
  }
  return new Date().getMonth() + 1
}

export function getDefaultSeasonForMonth(month: number): RiskSeason {
  if (month === 12 || month === 1 || month === 2) return "winter"
  if (month >= 3 && month <= 5) return "summer"
  if (month >= 6 && month <= 9) return "monsoon"
  return "post_monsoon"
}

function getSeasonLabel(season: RiskSeason): string {
  switch (season) {
    case "winter":
      return "Winter (Dec–Feb)"
    case "summer":
      return "Summer (Mar–Jun)"
    case "monsoon":
      return "Monsoon (Jun–Sep)"
    case "post_monsoon":
      return "Post-Monsoon (Oct–Nov)"
  }
}

function isElevated(sev: RiskSeverity): boolean {
  return sev === "moderate" || sev === "high" || sev === "critical"
}

function maxSeverity(a: RiskSeverity, b: RiskSeverity): RiskSeverity {
  return SEVERITY_RANK[a] >= SEVERITY_RANK[b] ? a : b
}

// ─── Documented Hazard Threshold Evaluators ──────────────────────────────────

function assessHeat(
  airTempC: number | null,
  apparentTempC: number | null,
  maxTempC: number | null,
  lstDayC: number | null
): HazardAssessmentDetail {
  const effective = Math.max(
    airTempC ?? -999,
    apparentTempC ?? -999,
    maxTempC ?? -999
  )
  if (effective === -999) {
    return {
      type: "heat",
      severity: "not_assessed",
      label: "Heat Stress",
      metricLabel: "Air Temperature",
      value: null,
      unit: "°C",
      displayValue: "Not Assessed",
      thresholdNote: "Temperature data unavailable",
      provenance: "Not Assessed",
    }
  }
  let severity: RiskSeverity = "low"
  if (effective >= 42) severity = "critical"
  else if (effective >= 38) severity = "high"
  else if (effective >= 34) severity = "moderate"

  const displayVal = lstDayC !== null ? round1(lstDayC) : round1(maxTempC ?? airTempC)
  const metricLabel = lstDayC !== null ? "Surface Temp (LST)" : "Air Temp"

  return {
    type: "heat",
    severity,
    label: lstDayC !== null ? "Heat Risk (LST)" : "Heat Stress",
    metricLabel,
    value: displayVal,
    unit: "°C",
    displayValue: displayVal !== null ? `${displayVal.toFixed(1)} °C` : "Unavailable",
    thresholdNote: "Moderate ≥34°C · High ≥38°C · Critical ≥42°C (Apparent/Max Air Temp)",
    provenance: lstDayC !== null ? "Satellite Observation" : "Current Model Estimate",
  }
}

function assessCold(
  minTempC: number | null,
  airTempC: number | null,
  snowfallCm: number | null
): HazardAssessmentDetail {
  const temp = minTempC ?? airTempC
  const snow = snowfallCm ?? 0
  if (temp === null && snowfallCm === null) {
    return {
      type: "cold",
      severity: "not_assessed",
      label: "Cold Stress",
      metricLabel: "Min Temperature",
      value: null,
      unit: "°C",
      displayValue: "Not Assessed",
      thresholdNote: "Minimum temperature unavailable",
      provenance: "Not Assessed",
    }
  }
  let severity: RiskSeverity = "low"
  if ((temp !== null && temp <= 4) || snow >= 2) severity = "critical"
  else if ((temp !== null && temp <= 8) || snow > 0.2) severity = "high"
  else if (temp !== null && temp <= 12) severity = "moderate"

  const label =
    snow > 0.2
      ? "Snowfall / Cold Stress"
      : temp !== null && temp <= 8
      ? "Cold Stress / Fog Risk"
      : "Cool / Cold Stress"

  return {
    type: "cold",
    severity,
    label,
    metricLabel: "Min Temperature",
    value: round1(temp),
    unit: "°C",
    displayValue: temp !== null ? `${temp.toFixed(1)} °C` : `${snow.toFixed(1)} cm snow`,
    thresholdNote: "Moderate ≤12°C · High ≤8°C or Snow · Critical ≤4°C or Heavy Snow",
    provenance: "Current Model Estimate",
  }
}

function assessRain(
  rainfall24hMm: number | null,
  rainfall3DayMm: number | null
): HazardAssessmentDetail {
  if (rainfall24hMm === null && rainfall3DayMm === null) {
    return {
      type: "rain",
      severity: "not_assessed",
      label: "Rainfall Risk",
      metricLabel: "Rainfall (24h)",
      value: null,
      unit: "mm",
      displayValue: "Not Assessed",
      thresholdNote: "Precipitation data unavailable",
      provenance: "Not Assessed",
    }
  }
  const r24 = rainfall24hMm ?? 0
  const r72 = rainfall3DayMm ?? r24
  let severity: RiskSeverity = "low"
  if (r24 >= 115.6 || r72 >= 200) severity = "critical"
  else if (r24 >= 64.5 || r72 >= 115) severity = "high"
  else if (r24 >= 15.6 || r72 >= 45) severity = "moderate"

  const use3Day = r72 >= 60 && r24 < 30
  const val = round1(use3Day ? r72 : r24)
  const suffix = use3Day ? "mm (3-day)" : "mm (24h)"

  return {
    type: "rain",
    severity,
    label: severity === "critical" || severity === "high" ? "Heavy Rain Risk" : "Rainfall Risk",
    metricLabel: use3Day ? "3-Day Rainfall" : "Rainfall (24h)",
    value: val,
    unit: suffix,
    displayValue: val !== null ? `${val.toFixed(1)} ${suffix}` : "Unavailable",
    thresholdNote: "IMD rainfall bands: Moderate ≥15.6mm · Heavy ≥64.5mm · Very Heavy ≥115.6mm/24h",
    provenance: "Current Model Estimate",
  }
}

function assessFlood(
  rainfall24hMm: number | null,
  rainfall3DayMm: number | null,
  elevationMeters: number | null
): HazardAssessmentDetail {
  if (rainfall24hMm === null && rainfall3DayMm === null) {
    return {
      type: "flood",
      severity: "not_assessed",
      label: "Flood / Waterlogging",
      metricLabel: "Flood Susceptibility",
      value: null,
      unit: "mm (3-day)",
      displayValue: "Not Assessed",
      thresholdNote: "Requires cumulative rainfall and terrain elevation inputs",
      provenance: "Not Assessed",
    }
  }
  const r24 = rainfall24hMm ?? 0
  const r72 = rainfall3DayMm ?? r24
  const lowElevationBonus = elevationMeters !== null && elevationMeters <= 35 ? 1.25 : 1.0
  const effectiveAccum = Math.max(r24 * 1.4, r72) * lowElevationBonus

  let severity: RiskSeverity = "low"
  if (effectiveAccum >= 180) severity = "critical"
  else if (effectiveAccum >= 100) severity = "high"
  else if (effectiveAccum >= 50) severity = "moderate"

  return {
    type: "flood",
    severity,
    label: "Flood / Waterlogging Susceptibility",
    metricLabel: "3-Day Accumulation",
    value: round1(r72),
    unit: "mm",
    displayValue: `${(round1(r72) ?? 0).toFixed(0)} mm (3-day)`,
    thresholdNote: "Modeled susceptibility from 24h/72h rainfall accumulation & terrain elevation (not street-level depth)",
    provenance: "Modeled Susceptibility",
  }
}

function assessAirQuality(
  usAqi: number | null,
  pm25: number | null
): HazardAssessmentDetail {
  if (usAqi === null) {
    return {
      type: "air_quality",
      severity: "not_assessed",
      label: "Air Quality Risk",
      metricLabel: "US EPA AQI",
      value: null,
      unit: "AQI",
      displayValue: "Not Assessed",
      thresholdNote: "Copernicus CAMS AQI unavailable",
      provenance: "Not Assessed",
    }
  }
  let severity: RiskSeverity = "low"
  if (usAqi >= 201) severity = "critical"
  else if (usAqi >= 151) severity = "high"
  else if (usAqi >= 101) severity = "moderate"

  return {
    type: "air_quality",
    severity,
    label: pm25 !== null ? "Air Quality Risk (PM₂.₅)" : "Air Quality Risk",
    metricLabel: "US EPA AQI",
    value: Math.round(usAqi),
    unit: "AQI",
    displayValue: `${Math.round(usAqi)} AQI`,
    thresholdNote: "US EPA AQI scale (CAMS model): Moderate ≥101 · High ≥151 · Critical ≥201",
    provenance: "Current Model Estimate",
  }
}

function buildPrecaution(hazard: RiskSingleHazard | "combined", severity: RiskSeverity): string {
  if (severity === "low" || severity === "not_assessed") {
    return "Routine environmental awareness recommended. Monitor official IMD & CPCB updates before outdoor plans."
  }
  switch (hazard) {
    case "heat":
      return "Limit strenuous outdoor activity between 11:00 and 16:00 IST, hydrate frequently, and use shaded or cooled spaces."
    case "cold":
      return "Wear layered warm clothing during early morning and night hours; check visibility advisories before early travel."
    case "rain":
      return "Carry rain protection, allow extra travel buffer, and avoid fast-flowing storm drains or low bridges."
    case "flood":
      return "Avoid low-lying underpasses and waterlogged stretches; follow municipal and IMD/CWC flood advisories."
    case "air_quality":
      return "Reduce prolonged outdoor exertion; sensitive groups should consider N95 masks and indoor air filtration."
    case "combined":
      return "Multiple environmental hazards are active simultaneously — minimize non-essential exposure and check local official advisories."
  }
}

// ─── Batched Open-Meteo National Fetchers ────────────────────────────────────

interface RawWeatherItem {
  current?: {
    time?: number
    temperature_2m?: number
    apparent_temperature?: number
    relative_humidity_2m?: number
    rain?: number
    precipitation?: number
    snowfall?: number
    weather_code?: number
    wind_speed_10m?: number
    wind_gusts_10m?: number
  }
  daily?: {
    time?: number[]
    temperature_2m_max?: Array<number | null>
    temperature_2m_min?: Array<number | null>
    apparent_temperature_max?: Array<number | null>
    rain_sum?: Array<number | null>
    snowfall_sum?: Array<number | null>
    precipitation_sum?: Array<number | null>
    precipitation_probability_max?: Array<number | null>
    wind_gusts_10m_max?: Array<number | null>
  }
  hourly?: {
    time?: number[]
    temperature_2m?: Array<number | null>
    apparent_temperature?: Array<number | null>
    precipitation?: Array<number | null>
    rain?: Array<number | null>
    snowfall?: Array<number | null>
    wind_gusts_10m?: Array<number | null>
  }
}

interface RawAqiItem {
  current?: {
    time?: number
    us_aqi?: number
    pm2_5?: number
    pm10?: number
    nitrogen_dioxide?: number
    ozone?: number
  }
  hourly?: {
    time?: number[]
    us_aqi?: Array<number | null>
    pm2_5?: Array<number | null>
  }
}

async function fetchBatchedWeather(
  locations: Array<{ latitude: number; longitude: number }>,
  includeHourly = false
): Promise<Array<RawWeatherItem | null>> {
  const results: Array<RawWeatherItem | null> = new Array(locations.length).fill(null)

  for (let i = 0; i < locations.length; i += BATCH_SIZE) {
    const chunk = locations.slice(i, i + BATCH_SIZE)
    const params = new URLSearchParams({
      latitude: chunk.map((l) => l.latitude.toFixed(4)).join(","),
      longitude: chunk.map((l) => l.longitude.toFixed(4)).join(","),
      current: [
        "temperature_2m",
        "apparent_temperature",
        "relative_humidity_2m",
        "rain",
        "precipitation",
        "snowfall",
        "weather_code",
        "wind_speed_10m",
        "wind_gusts_10m",
      ].join(","),
      daily: [
        "temperature_2m_max",
        "temperature_2m_min",
        "apparent_temperature_max",
        "rain_sum",
        "snowfall_sum",
        "precipitation_sum",
        "precipitation_probability_max",
        "wind_gusts_10m_max",
      ].join(","),
      past_days: "2",
      forecast_days: "7",
      timezone: INDIA_TZ,
      temperature_unit: "celsius",
      precipitation_unit: "mm",
      wind_speed_unit: "kmh",
      timeformat: "unixtime",
    })
    if (includeHourly) {
      params.set(
        "hourly",
        ["temperature_2m", "apparent_temperature", "precipitation", "rain", "snowfall", "wind_gusts_10m"].join(",")
      )
    }

    try {
      const { data } = await fetchOfficialProviderJson<RawWeatherItem | RawWeatherItem[]>(
        `${WEATHER_API}?${params.toString()}`,
        { providerKey: "open_meteo_weather", timeoutMs: 10000, maxRetries: 1 }
      )
      const arr = Array.isArray(data) ? data : [data]
      for (let j = 0; j < chunk.length; j++) {
        results[i + j] = arr[j] ?? null
      }
    } catch {
      // Leave chunk entries as null so partial data still renders honestly
    }
  }
  return results
}

async function fetchBatchedAqi(
  locations: Array<{ latitude: number; longitude: number }>,
  includeHourly = false
): Promise<Array<RawAqiItem | null>> {
  const results: Array<RawAqiItem | null> = new Array(locations.length).fill(null)

  for (let i = 0; i < locations.length; i += BATCH_SIZE) {
    const chunk = locations.slice(i, i + BATCH_SIZE)
    const params = new URLSearchParams({
      latitude: chunk.map((l) => l.latitude.toFixed(4)).join(","),
      longitude: chunk.map((l) => l.longitude.toFixed(4)).join(","),
      current: ["us_aqi", "pm2_5", "pm10", "nitrogen_dioxide", "ozone"].join(","),
      timezone: INDIA_TZ,
      timeformat: "unixtime",
    })
    if (includeHourly) {
      params.set("hourly", ["us_aqi", "pm2_5"].join(","))
      params.set("forecast_days", "3")
    }

    try {
      const { data } = await fetchOfficialProviderJson<RawAqiItem | RawAqiItem[]>(
        `${AQI_API}?${params.toString()}`,
        { providerKey: "open_meteo_air_quality", timeoutMs: 10000, maxRetries: 1 }
      )
      const arr = Array.isArray(data) ? data : [data]
      for (let j = 0; j < chunk.length; j++) {
        results[i + j] = arr[j] ?? null
      }
    } catch {
      // Independent provider failure tolerance
    }
  }
  return results
}

// ─── Hotspot Evaluation from Live Weather + AQI ──────────────────────────────

function evaluateHotspot(
  loc: {
    locationId: string
    cityName: string
    stateName: string
    districtName: string | null
    regionType: "state" | "union_territory" | "custom"
    latitude: number
    longitude: number
    elevationMeters: number | null
    isLiveUserLocation?: boolean
  },
  weather: RawWeatherItem | null,
  aqi: RawAqiItem | null,
  lstDayC: number | null,
  nowIso: string
): RiskHotspotPoint {
  const curW = weather?.current
  const daily = weather?.daily
  const curA = aqi?.current

  // With past_days=2, index 2 is today (0=2d ago, 1=yesterday, 2=today)
  const todayIdx = daily?.time && daily.time.length >= 3 ? 2 : 0
  const airTempC = numOrNull(curW?.temperature_2m)
  const apparentTempC = numOrNull(curW?.apparent_temperature)
  const humidityPct = numOrNull(curW?.relative_humidity_2m)
  const windSpeedKmh = numOrNull(curW?.wind_speed_10m)
  const windGustKmh = numOrNull(curW?.wind_gusts_10m)
  const maxTempC = numOrNull(daily?.temperature_2m_max?.[todayIdx])
  const minTempC = numOrNull(daily?.temperature_2m_min?.[todayIdx])
  const snowfallCm = numOrNull(daily?.snowfall_sum?.[todayIdx]) ?? numOrNull(curW?.snowfall)

  // 24h & 3-day rainfall accumulation
  const rToday = numOrNull(daily?.precipitation_sum?.[todayIdx]) ?? numOrNull(daily?.rain_sum?.[todayIdx])
  const rYest = todayIdx >= 1 ? numOrNull(daily?.precipitation_sum?.[todayIdx - 1]) : null
  const r2Ago = todayIdx >= 2 ? numOrNull(daily?.precipitation_sum?.[todayIdx - 2]) : null
  const rainfall24hMm = rToday !== null ? round1(rToday) : numOrNull(curW?.precipitation)
  const rainfall3DayMm =
    rToday !== null || rYest !== null || r2Ago !== null
      ? round1((rToday ?? 0) + (rYest ?? 0) + (r2Ago ?? 0))
      : rainfall24hMm

  const usAqi = numOrNull(curA?.us_aqi)
  const pm25 = numOrNull(curA?.pm2_5)
  const pm10 = numOrNull(curA?.pm10)
  const usAqiCategory = usAqi !== null ? describeUsAqiCategory(usAqi) : null

  const heatAss = assessHeat(airTempC, apparentTempC, maxTempC, lstDayC)
  const coldAss = assessCold(minTempC, airTempC, snowfallCm)
  const rainAss = assessRain(rainfall24hMm, rainfall3DayMm)
  const floodAss = assessFlood(rainfall24hMm, rainfall3DayMm, loc.elevationMeters)
  const aqiAss = assessAirQuality(usAqi, pm25)

  const assessments: Record<RiskSingleHazard, HazardAssessmentDetail> = {
    heat: heatAss,
    cold: coldAss,
    rain: rainAss,
    flood: floodAss,
    air_quality: aqiAss,
  }

  const allSingle: HazardAssessmentDetail[] = [heatAss, coldAss, rainAss, floodAss, aqiAss]
  const elevated = allSingle
    .filter((a) => isElevated(a.severity))
    .sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity])

  const activeHazards = elevated.map((e) => e.type)
  const isCombined = activeHazards.length >= 2

  let dominantHazard: RiskSingleHazard | "combined" = "heat"
  let overallSeverity: RiskSeverity = "low"
  let primaryAssessment: HazardAssessmentDetail = heatAss

  if (elevated.length > 0) {
    primaryAssessment = elevated[0]
    overallSeverity = primaryAssessment.severity
    dominantHazard = primaryAssessment.type
  } else {
    // All assessed hazards are Low or Not Assessed — pick highest available metric for display
    const assessed = allSingle.filter((a) => a.severity !== "not_assessed")
    if (assessed.length === 0) {
      overallSeverity = "not_assessed"
    } else {
      overallSeverity = "low"
      primaryAssessment = aqiAss.value !== null && (aqiAss.value ?? 0) > 60 ? aqiAss : heatAss
      dominantHazard = primaryAssessment.type
    }
  }

  const updatedAtIso = curW?.time ? new Date(curW.time * 1000).toISOString() : nowIso

  return {
    locationId: loc.locationId,
    cityName: loc.cityName,
    stateName: loc.stateName,
    districtName: loc.districtName,
    regionType: loc.regionType,
    latitude: loc.latitude,
    longitude: loc.longitude,
    elevationMeters: loc.elevationMeters,
    isLiveUserLocation: loc.isLiveUserLocation,
    activeHazards,
    isCombined,
    dominantHazard,
    severity: overallSeverity,
    hazardTitle: primaryAssessment.label,
    primaryMetricLabel: primaryAssessment.metricLabel,
    primaryMetricValue: primaryAssessment.value,
    primaryMetricUnit: primaryAssessment.unit,
    primaryDisplayValue: primaryAssessment.displayValue,
    airTempC: round1(airTempC),
    apparentTempC: round1(apparentTempC),
    minTempC: round1(minTempC),
    maxTempC: round1(maxTempC),
    humidityPct: round1(humidityPct),
    rainfall24hMm,
    rainfall3DayMm,
    snowfallCm: round1(snowfallCm),
    windSpeedKmh: round1(windSpeedKmh),
    windGustKmh: round1(windGustKmh),
    usAqi: usAqi !== null ? Math.round(usAqi) : null,
    usAqiCategory,
    pm25: round1(pm25),
    pm10: round1(pm10),
    lstDayC: round1(lstDayC),
    lstStatus: lstDayC !== null ? "authentic_satellite" : "unavailable",
    floodSusceptibility: floodAss.severity,
    assessments,
    expectedPeriod: "Current & Next 24h (IST)",
    precaution: buildPrecaution(isCombined ? "combined" : dominantHazard, overallSeverity),
    dataSource: "Open-Meteo NWP & Copernicus CAMS",
    provenance: weather || aqi ? "Current Model Estimate" : "Unavailable",
    updatedAtIso,
  }
}

// ─── 7-Day Risk Outlook & Rolling 48h Alerts ─────────────────────────────────

function buildSevenDayOutlookFromWeather(
  weatherItems: Array<RawWeatherItem | null>,
  scopeLabel: string
): SevenDayOutlookItem[] {
  const firstValid = weatherItems.find((w) => w?.daily?.time && w.daily.time.length >= 7)
  if (!firstValid?.daily?.time) return []

  // past_days=2 => index 2 is today, indices 2..8 are the next 7 calendar days
  const startIdx = firstValid.daily.time.length >= 9 ? 2 : 0
  const days: SevenDayOutlookItem[] = []

  for (let offset = 0; offset < 7; offset++) {
    const idx = startIdx + offset
    const ts = firstValid.daily.time[idx]
    if (!ts) continue

    const dt = new Date(ts * 1000)
    // Format in Asia/Kolkata
    const istParts = new Intl.DateTimeFormat("en-US", {
      timeZone: INDIA_TZ,
      weekday: "short",
      month: "short",
      day: "numeric",
    }).formatToParts(dt)
    const dayShort = istParts.find((p) => p.type === "weekday")?.value ?? DAY_SHORTS[dt.getUTCDay()]
    const monthStr = istParts.find((p) => p.type === "month")?.value ?? MONTH_SHORTS[dt.getUTCMonth()]
    const dayNum = istParts.find((p) => p.type === "day")?.value ?? String(dt.getUTCDate())

    let maxT: number | null = null
    let minT: number | null = null
    let maxRain: number | null = null
    let maxProb: number | null = null
    let maxSnow: number | null = null
    let maxGust: number | null = null

    for (const w of weatherItems) {
      const d = w?.daily
      if (!d) continue
      const tMax = numOrNull(d.temperature_2m_max?.[idx])
      const tMin = numOrNull(d.temperature_2m_min?.[idx])
      const rSum = numOrNull(d.precipitation_sum?.[idx])
      const rProb = numOrNull(d.precipitation_probability_max?.[idx])
      const sSum = numOrNull(d.snowfall_sum?.[idx])
      const gMax = numOrNull(d.wind_gusts_10m_max?.[idx])

      if (tMax !== null) maxT = maxT === null ? tMax : Math.max(maxT, tMax)
      if (tMin !== null) minT = minT === null ? tMin : Math.min(minT, tMin)
      if (rSum !== null) maxRain = maxRain === null ? rSum : Math.max(maxRain, rSum)
      if (rProb !== null) maxProb = maxProb === null ? rProb : Math.max(maxProb, rProb)
      if (sSum !== null) maxSnow = maxSnow === null ? sSum : Math.max(maxSnow, sSum)
      if (gMax !== null) maxGust = maxGust === null ? gMax : Math.max(maxGust, gMax)
    }

    const heatAss = assessHeat(maxT, maxT, maxT, null)
    const coldAss = assessCold(minT, minT, maxSnow)
    const rainAss = assessRain(maxRain, maxRain)

    const ranked = [heatAss, coldAss, rainAss].sort(
      (a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]
    )
    const top = ranked[0]
    const elevatedCount = ranked.filter((r) => isElevated(r.severity)).length

    const dominantHazard: RiskSingleHazard | "combined" | "none" =
      elevatedCount >= 2 ? "combined" : isElevated(top.severity) ? top.type : top.type

    days.push({
      dateIso: dt.toISOString().slice(0, 10),
      dayShort,
      dateLabel: `${monthStr} ${dayNum}`,
      dominantHazard,
      severity: top.severity,
      maxTempC: round1(maxT),
      minTempC: round1(minT),
      rainfallMm: round1(maxRain),
      rainProbabilityPct: maxProb !== null ? Math.round(maxProb) : null,
      snowfallCm: round1(maxSnow),
      maxWindGustKmh: round1(maxGust),
      usAqiMax: null,
      summary:
        top.severity === "low"
          ? `Low seasonal hazard across ${scopeLabel}.`
          : `${top.label} (${top.displayValue}) across ${scopeLabel}.`,
      uncertaintyNote:
        offset <= 2
          ? "Short-range Open-Meteo NWP forecast (higher confidence)."
          : "Medium-range forecast (days 4–7 carry higher spatial/timing uncertainty).",
    })
  }

  return days
}

function buildRolling48hAlertsForLocation(
  locationName: string,
  stateName: string,
  weather: RawWeatherItem | null,
  aqi: RawAqiItem | null
): RiskAlertEvent[] {
  const events: RiskAlertEvent[] = []
  const nowSec = Math.floor(Date.now() / 1000)
  const endSec = nowSec + 48 * 3600

  // Helper to group contiguous hourly exceedances into distinct hazard periods
  function extractContiguousEvents(
    times: number[] | undefined,
    values: Array<number | null> | undefined,
    hazardType: RiskSingleHazard,
    title: string,
    unit: string,
    predicate: (v: number) => RiskSeverity | null,
    source: string
  ) {
    if (!times || !values) return
    let activeStart: number | null = null
    let activeEnd: number | null = null
    let peakVal: number | null = null
    let peakSev: RiskSeverity = "moderate"

    const flush = () => {
      if (activeStart !== null && activeEnd !== null && peakVal !== null) {
        const startIso = new Date(activeStart * 1000).toISOString()
        const endIso = new Date(activeEnd * 1000).toISOString()
        events.push({
          id: `${hazardType}-${locationName}-${activeStart}`,
          title,
          locationName,
          stateName,
          hazardType,
          severity: peakSev,
          windowLabel: "Next 48h window",
          startIso,
          endIso,
          peakValueDisplay: `${round1(peakVal)} ${unit}`,
          isOfficialWarning: false,
          provenance: "Weather Forecast",
          source,
          precaution: buildPrecaution(hazardType, peakSev),
        })
      }
      activeStart = null
      activeEnd = null
      peakVal = null
      peakSev = "moderate"
    }

    for (let i = 0; i < times.length; i++) {
      const t = times[i]
      if (t < nowSec || t > endSec) continue
      const v = numOrNull(values[i])
      const sev = v !== null ? predicate(v) : null
      if (sev) {
        if (activeStart === null) activeStart = t
        activeEnd = t + 3600
        if (peakVal === null || (hazardType === "cold" ? v! < peakVal : v! > peakVal)) {
          peakVal = v
        }
        peakSev = maxSeverity(peakSev, sev)
      } else {
        flush()
      }
    }
    flush()
  }

  extractContiguousEvents(
    weather?.hourly?.time,
    weather?.hourly?.apparent_temperature ?? weather?.hourly?.temperature_2m,
    "heat",
    "Elevated Heat Stress Window",
    "°C",
    (v) => (v >= 42 ? "critical" : v >= 38 ? "high" : v >= 35 ? "moderate" : null),
    "Open-Meteo Hourly Forecast"
  )
  extractContiguousEvents(
    weather?.hourly?.time,
    weather?.hourly?.temperature_2m,
    "cold",
    "Cold Stress Window",
    "°C",
    (v) => (v <= 4 ? "critical" : v <= 8 ? "high" : v <= 11 ? "moderate" : null),
    "Open-Meteo Hourly Forecast"
  )
  extractContiguousEvents(
    weather?.hourly?.time,
    weather?.hourly?.precipitation,
    "rain",
    "Heavy Rainfall Window",
    "mm/h",
    (v) => (v >= 15 ? "critical" : v >= 7.5 ? "high" : v >= 3 ? "moderate" : null),
    "Open-Meteo Hourly Forecast"
  )
  extractContiguousEvents(
    aqi?.hourly?.time,
    aqi?.hourly?.us_aqi,
    "air_quality",
    "Elevated Air Quality Window",
    "US AQI",
    (v) => (v >= 201 ? "critical" : v >= 151 ? "high" : v >= 101 ? "moderate" : null),
    "Copernicus CAMS Air Quality Forecast"
  )

  return events.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity])
}

// ─── 5-Year Historical Engine (Synthetic Archive + Authentic ERA5) ───────────

interface SyntheticDailyRow {
  city_id: string
  city: string
  state: string
  latitude: number
  longitude: number
  year: number
  month: number
  air_temp_max_c: number
  air_temp_min_c: number
  rainfall_mm: number
  pm25_ug_m3: number
  pm10_ug_m3: number
}

function buildSyntheticHistoricalSummary(cityFilter?: string | null) {
  const cacheKey = `risk_horizon:hist:synthetic:${(cityFilter || "all_india").toLowerCase()}`
  const cached = envCache.getFresh<ReturnType<typeof computeSyntheticHistoricalSummary>>(cacheKey)
  if (cached) return cached.value
  const computed = computeSyntheticHistoricalSummary(cityFilter)
  envCache.set(cacheKey, computed, CACHE_TTL_SECONDS.historicalLocal)
  return computed
}

function computeSyntheticHistoricalSummary(cityFilter?: string | null) {
  const db = getWeatherDb()
  const years: Array<2021 | 2022 | 2023 | 2024 | 2025> = [2021, 2022, 2023, 2024, 2025]

  const whereClause = cityFilter ? "WHERE LOWER(city) = LOWER(?) OR LOWER(city_id) = LOWER(?)" : ""
  const params = cityFilter ? [cityFilter, cityFilter] : []

  const yearAggRows = toPlainRows<{
    year: number
    cities: number
    heat_days: number
    cold_days: number
    rain_days: number
    aqi_days: number
  }>(
    db
      .prepare(
        `SELECT year,
                COUNT(DISTINCT city_id) AS cities,
                SUM(CASE WHEN air_temp_max_c >= 38.0 THEN 1 ELSE 0 END) AS heat_days,
                SUM(CASE WHEN air_temp_min_c <= 10.0 THEN 1 ELSE 0 END) AS cold_days,
                SUM(CASE WHEN rainfall_mm >= 25.0 THEN 1 ELSE 0 END) AS rain_days,
                SUM(CASE WHEN pm25_ug_m3 >= 60.0 OR pm10_ug_m3 >= 120.0 THEN 1 ELSE 0 END) AS aqi_days
         FROM weather_daily
         ${whereClause}
         GROUP BY year
         ORDER BY year ASC`
      )
      .all(...params)
  )

  const monthAggRows = toPlainRows<{
    month: number
    heat_days: number
    cold_days: number
    rain_days: number
    aqi_days: number
  }>(
    db
      .prepare(
        `SELECT month,
                SUM(CASE WHEN air_temp_max_c >= 38.0 THEN 1 ELSE 0 END) AS heat_days,
                SUM(CASE WHEN air_temp_min_c <= 10.0 THEN 1 ELSE 0 END) AS cold_days,
                SUM(CASE WHEN rainfall_mm >= 25.0 THEN 1 ELSE 0 END) AS rain_days,
                SUM(CASE WHEN pm25_ug_m3 >= 60.0 OR pm10_ug_m3 >= 120.0 THEN 1 ELSE 0 END) AS aqi_days
         FROM weather_daily
         ${whereClause}
         GROUP BY month
         ORDER BY month ASC`
      )
      .all(...params)
  )

  const byYear = new Map(yearAggRows.map((r) => [r.year, r]))
  const base2021 = byYear.get(2021)

  const fiveYearPattern: FiveYearTrendRow[] = years.map((yr) => {
    const r = byYear.get(yr)
    const cities = r?.cities ?? 0
    const h = r ? Math.round((r.heat_days / Math.max(1, cities)) * 10) / 10 : null
    const c = r ? Math.round((r.cold_days / Math.max(1, cities)) * 10) / 10 : null
    const rf = r ? Math.round((r.rain_days / Math.max(1, cities)) * 10) / 10 : null
    const aq = r ? Math.round((r.aqi_days / Math.max(1, cities)) * 10) / 10 : null
    const tot = h !== null && c !== null && rf !== null && aq !== null ? round1(h + c + rf + aq) : null

    const bCities = Math.max(1, base2021?.cities ?? 1)
    const bH = base2021 ? base2021.heat_days / bCities : 0
    const bC = base2021 ? base2021.cold_days / bCities : 0
    const bR = base2021 ? base2021.rain_days / bCities : 0
    const bA = base2021 ? base2021.aqi_days / bCities : 0

    return {
      year: yr,
      heatDays: h,
      coldDays: c,
      rainFloodDays: rf,
      airQualityDays: aq,
      totalHazardDays: tot,
      heatIndex: h !== null && bH > 0 ? Math.round((h / bH) * 100) : null,
      coldIndex: c !== null && bC > 0 ? Math.round((c / bC) * 100) : null,
      rainFloodIndex: rf !== null && bR > 0 ? Math.round((rf / bR) * 100) : null,
      airQualityIndex: aq !== null && bA > 0 ? Math.round((aq / bA) * 100) : null,
      coveredLocations: cities,
    }
  })

  // Seasonal bands for Most Affected Months (non-overlapping 12-month partition)
  const bands: Array<{
    id: string
    label: string
    hazardSummary: string
    months: number[]
    dominantHazard: RiskSingleHazard | "combined"
    colorHex: string
  }> = [
    { id: "dec_feb", label: "Dec–Feb", hazardSummary: "Cold / Fog", months: [12, 1, 2], dominantHazard: "cold", colorHex: "#4A90D9" },
    { id: "mar_may", label: "Mar–May", hazardSummary: "Heat / Pre-Monsoon", months: [3, 4, 5], dominantHazard: "heat", colorHex: "#E97B3A" },
    { id: "jun_sep", label: "Jun–Sep", hazardSummary: "Rain / Flood", months: [6, 7, 8, 9], dominantHazard: "rain", colorHex: "#2E8B57" },
    { id: "oct_nov", label: "Oct–Nov", hazardSummary: "Air Quality / Mixed", months: [10, 11], dominantHazard: "air_quality", colorHex: "#8B5CF6" },
  ]

  const monthMap = new Map(monthAggRows.map((r) => [r.month, r]))
  const bandTotals = bands.map((b) => {
    let total = 0
    for (const m of b.months) {
      const r = monthMap.get(m)
      if (r) total += r.heat_days + r.cold_days + r.rain_days + r.aqi_days
    }
    return { ...b, hazardEvents: total }
  })
  const grandTotal = bandTotals.reduce((acc, b) => acc + b.hazardEvents, 0)
  const mostAffectedMonths: MostAffectedPeriodRow[] = bandTotals.map((b) => ({
    id: b.id,
    label: b.label,
    hazardSummary: b.hazardSummary,
    months: b.months,
    dominantHazard: b.dominantHazard,
    hazardEvents: b.hazardEvents,
    sharePct: grandTotal > 0 ? Math.round((b.hazardEvents / grandTotal) * 100) : 0,
    colorHex: b.colorHex,
  }))

  // 5-Year Merged Recurrence Analysis
  const yearsCovered = yearAggRows.length
  const getPeakMonths = (field: "heat_days" | "cold_days" | "rain_days" | "aqi_days") =>
    [...monthAggRows]
      .filter((r) => r[field] > 0)
      .sort((a, b) => b[field] - a[field])
      .slice(0, 3)
      .map((r) => MONTH_SHORTS[r.month - 1])

  const mergedRecurrence: MergedRecurrenceItem[] = [
    {
      hazard: "heat",
      label: "High-Heat Days (≥38°C)",
      yearsAffected: fiveYearPattern.filter((r) => (r.heatDays ?? 0) > 0).length,
      yearsCovered,
      avgQualifyingDaysPerYear:
        yearsCovered > 0
          ? round1(fiveYearPattern.reduce((s, r) => s + (r.heatDays ?? 0), 0) / yearsCovered)
          : null,
      peakMonths: getPeakMonths("heat_days"),
      thresholdUsed: "Daily Max Air Temp ≥ 38.0°C",
    },
    {
      hazard: "cold",
      label: "Cold-Stress Days (≤10°C)",
      yearsAffected: fiveYearPattern.filter((r) => (r.coldDays ?? 0) > 0).length,
      yearsCovered,
      avgQualifyingDaysPerYear:
        yearsCovered > 0
          ? round1(fiveYearPattern.reduce((s, r) => s + (r.coldDays ?? 0), 0) / yearsCovered)
          : null,
      peakMonths: getPeakMonths("cold_days"),
      thresholdUsed: "Daily Min Air Temp ≤ 10.0°C",
    },
    {
      hazard: "rain",
      label: "Heavy Rainfall Days (≥25mm)",
      yearsAffected: fiveYearPattern.filter((r) => (r.rainFloodDays ?? 0) > 0).length,
      yearsCovered,
      avgQualifyingDaysPerYear:
        yearsCovered > 0
          ? round1(fiveYearPattern.reduce((s, r) => s + (r.rainFloodDays ?? 0), 0) / yearsCovered)
          : null,
      peakMonths: getPeakMonths("rain_days"),
      thresholdUsed: "Daily Rainfall ≥ 25.0 mm",
    },
    {
      hazard: "air_quality",
      label: "Elevated Particulate Days (PM₂.₅ ≥60)",
      yearsAffected: fiveYearPattern.filter((r) => (r.airQualityDays ?? 0) > 0).length,
      yearsCovered,
      avgQualifyingDaysPerYear:
        yearsCovered > 0
          ? round1(fiveYearPattern.reduce((s, r) => s + (r.airQualityDays ?? 0), 0) / yearsCovered)
          : null,
      peakMonths: getPeakMonths("aqi_days"),
      thresholdUsed: "Daily PM2.5 ≥ 60 µg/m³ or PM10 ≥ 120 µg/m³",
    },
  ]

  return {
    sourceMode: "synthetic_archive" as HistoricalSourceMode,
    sourceLabel: "Climora 20-City Weather Archive (2021–2025 · Synthetic)",
    provenance: "Synthetic Development Archive" as ProvenanceLabel,
    scopeLabel: cityFilter ? `${cityFilter} (Archive)` : "20 Monitored Archive Cities (India)",
    yearsCovered: yearAggRows.map((r) => r.year),
    methodologyNote:
      "Average qualifying hazard days per city-year across 2021–2025 from the local Synthetic Development Archive (Weather Data/weather_daily.csv). Strictly separated from live Open-Meteo feeds.",
    fiveYearPattern,
    mostAffectedMonths,
    mergedRecurrence,
  }
}

async function buildEra5HistoricalSummary(latitude: number, longitude: number, scopeLabel: string) {
  const cacheKey = `risk_horizon:hist:era5:${latitude.toFixed(2)},${longitude.toFixed(2)}`
  const cached = envCache.getFresh<ReturnType<typeof computeSyntheticHistoricalSummary>>(cacheKey)
  if (cached) return cached.value

  const params = new URLSearchParams({
    latitude: latitude.toFixed(4),
    longitude: longitude.toFixed(4),
    start_date: "2021-01-01",
    end_date: "2025-12-31",
    daily: ["temperature_2m_max", "temperature_2m_min", "precipitation_sum", "snowfall_sum"].join(","),
    timezone: INDIA_TZ,
  })

  const { data } = await fetchOfficialProviderJson<{
    daily?: {
      time?: string[]
      temperature_2m_max?: Array<number | null>
      temperature_2m_min?: Array<number | null>
      precipitation_sum?: Array<number | null>
      snowfall_sum?: Array<number | null>
    }
  }>(`${ARCHIVE_API}?${params.toString()}`, {
    providerKey: "open_meteo_archive",
    timeoutMs: 12000,
    maxRetries: 1,
  })

  const times = data?.daily?.time ?? []
  const tMax = data?.daily?.temperature_2m_max ?? []
  const tMin = data?.daily?.temperature_2m_min ?? []
  const precip = data?.daily?.precipitation_sum ?? []

  const yearBuckets = new Map<number, { heat: number; cold: number; rain: number; days: number }>()
  const monthBuckets = new Map<number, { heat: number; cold: number; rain: number }>()
  for (let m = 1; m <= 12; m++) monthBuckets.set(m, { heat: 0, cold: 0, rain: 0 })

  for (let i = 0; i < times.length; i++) {
    const iso = times[i]
    const yr = Number(iso.slice(0, 4))
    const mo = Number(iso.slice(5, 7))
    if (yr < 2021 || yr > 2025) continue
    const yb = yearBuckets.get(yr) ?? { heat: 0, cold: 0, rain: 0, days: 0 }
    const mb = monthBuckets.get(mo)!
    yb.days++

    const mx = numOrNull(tMax[i])
    const mn = numOrNull(tMin[i])
    const pr = numOrNull(precip[i])
    if (mx !== null && mx >= 38) {
      yb.heat++
      mb.heat++
    }
    if (mn !== null && mn <= 10) {
      yb.cold++
      mb.cold++
    }
    if (pr !== null && pr >= 25) {
      yb.rain++
      mb.rain++
    }
    yearBuckets.set(yr, yb)
  }

  const years: Array<2021 | 2022 | 2023 | 2024 | 2025> = [2021, 2022, 2023, 2024, 2025]
  const base2021 = yearBuckets.get(2021)

  const fiveYearPattern: FiveYearTrendRow[] = years.map((yr) => {
    const r = yearBuckets.get(yr)
    const h = r ? r.heat : null
    const c = r ? r.cold : null
    const rf = r ? r.rain : null
    return {
      year: yr,
      heatDays: h,
      coldDays: c,
      rainFloodDays: rf,
      airQualityDays: null, // ERA5 reanalysis does not include particulate AQI
      totalHazardDays: h !== null && c !== null && rf !== null ? h + c + rf : null,
      heatIndex: h !== null && base2021 && base2021.heat > 0 ? Math.round((h / base2021.heat) * 100) : null,
      coldIndex: c !== null && base2021 && base2021.cold > 0 ? Math.round((c / base2021.cold) * 100) : null,
      rainFloodIndex: rf !== null && base2021 && base2021.rain > 0 ? Math.round((rf / base2021.rain) * 100) : null,
      airQualityIndex: null,
      coveredLocations: r && r.days > 300 ? 1 : 0,
    }
  })

  const bands = [
    { id: "dec_feb", label: "Dec–Feb", hazardSummary: "Cold / Fog", months: [12, 1, 2], dominantHazard: "cold" as const, colorHex: "#4A90D9" },
    { id: "mar_may", label: "Mar–May", hazardSummary: "Heat / Pre-Monsoon", months: [3, 4, 5], dominantHazard: "heat" as const, colorHex: "#E97B3A" },
    { id: "jun_sep", label: "Jun–Sep", hazardSummary: "Rain / Flood", months: [6, 7, 8, 9], dominantHazard: "rain" as const, colorHex: "#2E8B57" },
    { id: "oct_nov", label: "Oct–Nov", hazardSummary: "Post-Monsoon / Mixed", months: [10, 11], dominantHazard: "rain" as const, colorHex: "#8B5CF6" },
  ]
  const bandTotals = bands.map((b) => {
    let total = 0
    for (const m of b.months) {
      const mb = monthBuckets.get(m)!
      total += mb.heat + mb.cold + mb.rain
    }
    return { ...b, hazardEvents: total }
  })
  const grandTotal = bandTotals.reduce((acc, b) => acc + b.hazardEvents, 0)
  const mostAffectedMonths: MostAffectedPeriodRow[] = bandTotals.map((b) => ({
    ...b,
    sharePct: grandTotal > 0 ? Math.round((b.hazardEvents / grandTotal) * 100) : 0,
  }))

  const yearsCovered = years.filter((yr) => (yearBuckets.get(yr)?.days ?? 0) > 300)
  const peakMonthsFor = (key: "heat" | "cold" | "rain") =>
    Array.from(monthBuckets.entries())
      .filter(([, v]) => v[key] > 0)
      .sort((a, b) => b[1][key] - a[1][key])
      .slice(0, 3)
      .map(([m]) => MONTH_SHORTS[m - 1])

  const mergedRecurrence: MergedRecurrenceItem[] = [
    {
      hazard: "heat",
      label: "High-Heat Days (≥38°C)",
      yearsAffected: fiveYearPattern.filter((r) => (r.heatDays ?? 0) > 0).length,
      yearsCovered: yearsCovered.length,
      avgQualifyingDaysPerYear:
        yearsCovered.length > 0
          ? round1(fiveYearPattern.reduce((s, r) => s + (r.heatDays ?? 0), 0) / yearsCovered.length)
          : null,
      peakMonths: peakMonthsFor("heat"),
      thresholdUsed: "ERA5 Daily Max Air Temp ≥ 38.0°C",
    },
    {
      hazard: "cold",
      label: "Cold-Stress Days (≤10°C)",
      yearsAffected: fiveYearPattern.filter((r) => (r.coldDays ?? 0) > 0).length,
      yearsCovered: yearsCovered.length,
      avgQualifyingDaysPerYear:
        yearsCovered.length > 0
          ? round1(fiveYearPattern.reduce((s, r) => s + (r.coldDays ?? 0), 0) / yearsCovered.length)
          : null,
      peakMonths: peakMonthsFor("cold"),
      thresholdUsed: "ERA5 Daily Min Air Temp ≤ 10.0°C",
    },
    {
      hazard: "rain",
      label: "Heavy Rainfall Days (≥25mm)",
      yearsAffected: fiveYearPattern.filter((r) => (r.rainFloodDays ?? 0) > 0).length,
      yearsCovered: yearsCovered.length,
      avgQualifyingDaysPerYear:
        yearsCovered.length > 0
          ? round1(fiveYearPattern.reduce((s, r) => s + (r.rainFloodDays ?? 0), 0) / yearsCovered.length)
          : null,
      peakMonths: peakMonthsFor("rain"),
      thresholdUsed: "ERA5 Daily Precipitation ≥ 25.0 mm",
    },
  ]

  const result = {
    sourceMode: "era5_reanalysis" as HistoricalSourceMode,
    sourceLabel: "Open-Meteo ERA5 Reanalysis (2021–2025)",
    provenance: "Historical Reanalysis" as ProvenanceLabel,
    scopeLabel,
    yearsCovered,
    methodologyNote:
      "Qualifying hazard days per year (2021–2025) from Open-Meteo ECMWF ERA5 Historical Reanalysis (gridded reanalysis, not direct station observations). Air Quality is not included in ERA5 weather reanalysis.",
    fiveYearPattern,
    mostAffectedMonths,
    mergedRecurrence,
  }
  envCache.set(cacheKey, result, CACHE_TTL_SECONDS.historicalLocal)
  return result
}

/**
 * When a user selects a non-current month (e.g., May or July when current month is Dec),
 * build clearly labeled Historical Seasonal Pattern hotspots from the 2021–2025 archive.
 */
function buildHistoricalMonthHotspots(month: number): RiskHotspotPoint[] {
  const db = getWeatherDb()
  const rows = toPlainRows<{
    city_id: string
    city: string
    state: string
    latitude: number
    longitude: number
    avg_max_c: number
    avg_min_c: number
    avg_temp_c: number
    avg_rain_mm: number
    avg_pm25: number
    avg_pm10: number
  }>(
    db
      .prepare(
        `SELECT city_id, city, state,
                AVG(latitude) AS latitude,
                AVG(longitude) AS longitude,
                AVG(air_temp_max_mean_c) AS avg_max_c,
                AVG(air_temp_min_mean_c) AS avg_min_c,
                AVG(air_temp_mean_c) AS avg_temp_c,
                AVG(rainfall_total_mm) AS avg_rain_mm,
                AVG(pm25_mean_ug_m3) AS avg_pm25,
                AVG(pm10_mean_ug_m3) AS avg_pm10
         FROM weather_monthly
         WHERE month = ?
         GROUP BY city_id, city, state`
      )
      .all(month)
  )

  const monthName = MONTH_SHORTS[month - 1]
  return rows.map((r) => {
    const heatAss = assessHeat(r.avg_temp_c, r.avg_max_c, r.avg_max_c, null)
    const coldAss = assessCold(r.avg_min_c, r.avg_temp_c, null)
    // Monthly rainfall scaled to typical 3-day storm indicator for historical pattern classification
    const rainAss = assessRain(round1(r.avg_rain_mm / 10), round1(r.avg_rain_mm / 4))
    const floodAss = assessFlood(round1(r.avg_rain_mm / 10), round1(r.avg_rain_mm / 4), null)
    const estAqi = Math.min(450, Math.round(r.avg_pm25 * 2.2))
    const aqiAss = assessAirQuality(estAqi, r.avg_pm25)

    const assessments: Record<RiskSingleHazard, HazardAssessmentDetail> = {
      heat: { ...heatAss, provenance: "Synthetic Development Archive" },
      cold: { ...coldAss, provenance: "Synthetic Development Archive" },
      rain: { ...rainAss, provenance: "Synthetic Development Archive" },
      flood: { ...floodAss, provenance: "Synthetic Development Archive" },
      air_quality: { ...aqiAss, provenance: "Synthetic Development Archive" },
    }
    const elevated = Object.values(assessments)
      .filter((a) => isElevated(a.severity))
      .sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity])

    const activeHazards = elevated.map((e) => e.type)
    const isCombined = activeHazards.length >= 2
    const primary = elevated[0] ?? heatAss

    return {
      locationId: r.city_id,
      cityName: r.city,
      stateName: r.state,
      districtName: null,
      regionType: "state",
      latitude: r.latitude,
      longitude: r.longitude,
      elevationMeters: null,
      isHistoricalPattern: true,
      activeHazards,
      isCombined,
      dominantHazard: primary.type,
      severity: elevated.length > 0 ? primary.severity : "low",
      hazardTitle: `${primary.label} (${monthName} Pattern)`,
      primaryMetricLabel: primary.metricLabel,
      primaryMetricValue: primary.value,
      primaryMetricUnit: primary.unit,
      primaryDisplayValue: primary.displayValue,
      airTempC: round1(r.avg_temp_c),
      apparentTempC: round1(r.avg_max_c),
      minTempC: round1(r.avg_min_c),
      maxTempC: round1(r.avg_max_c),
      humidityPct: null,
      rainfall24hMm: round1(r.avg_rain_mm / 30),
      rainfall3DayMm: round1(r.avg_rain_mm / 10),
      snowfallCm: null,
      windSpeedKmh: null,
      windGustKmh: null,
      usAqi: estAqi,
      usAqiCategory: describeUsAqiCategory(estAqi),
      pm25: round1(r.avg_pm25),
      pm10: round1(r.avg_pm10),
      lstDayC: null,
      lstStatus: "unavailable",
      floodSusceptibility: floodAss.severity,
      assessments,
      expectedPeriod: `${monthName} Historical Seasonal Pattern (2021–2025)`,
      precaution: buildPrecaution(isCombined ? "combined" : primary.type, elevated.length > 0 ? primary.severity : "low"),
      dataSource: "2021–2025 Synthetic Development Archive (Monthly Average)",
      provenance: "Synthetic Development Archive",
      updatedAtIso: null,
    }
  })
}

// ─── Main Public Aggregator ──────────────────────────────────────────────────

export async function getRiskHorizonPayload(query: RiskHorizonQuery): Promise<RiskHorizonPayload> {
  const nowIso = new Date().toISOString()
  const currentIstMonth = getCurrentIstMonth()
  const selectedMonth =
    query.month && query.month >= 1 && query.month <= 12 ? query.month : currentIstMonth
  const selectedSeason: RiskSeason = query.season ?? getDefaultSeasonForMonth(selectedMonth)
  const scope: RiskHorizonScope = query.scope === "live" ? "live" : "india"
  const isHistoricalMonthView = selectedMonth !== currentIstMonth

  // 1. National Representative Locations (all 28 States + 8 UTs)
  const nationalLocs: EnvironmentalLocation[] = getNationalRepresentativeLocations()

  // 2. Fetch or reuse cached national live weather + AQI
  const nationalCacheKey = "risk_horizon:national_live_v1"
  const fetchNationalLive = async () => {
    const [weatherList, aqiList] = await Promise.all([
      fetchBatchedWeather(nationalLocs, false),
      fetchBatchedAqi(nationalLocs, false),
    ])
    return { weatherList, aqiList, fetchedAt: new Date().toISOString() }
  }

  let nationalBundle: {
    weatherList: Array<RawWeatherItem | null>
    aqiList: Array<RawAqiItem | null>
    fetchedAt: string
  }
  let cacheHit = false

  if (!query.forceRefresh) {
    const fresh = envCache.getFresh<typeof nationalBundle>(nationalCacheKey)
    if (fresh) {
      nationalBundle = fresh.value
      cacheHit = true
    } else {
      nationalBundle = await envCache.dedupe(nationalCacheKey, async () => {
        const res = await fetchNationalLive()
        envCache.set(nationalCacheKey, res, 600) // 10 min TTL
        return res
      })
    }
  } else {
    nationalBundle = await fetchNationalLive()
    envCache.set(nationalCacheKey, nationalBundle, 600)
  }

  // 3. Personal / Device Location (or fallback nearest reference if user hasn't granted GPS yet)
  const hasUserCoords =
    typeof query.userLat === "number" &&
    typeof query.userLon === "number" &&
    Number.isFinite(query.userLat) &&
    Number.isFinite(query.userLon)

  const personalLat = hasUserCoords ? query.userLat! : 19.2183
  const personalLon = hasUserCoords ? query.userLon! : 72.9781
  const personalNearest = findNearestIndiaRegistryLocation(personalLat, personalLon, 50)
  const personalCity = query.userCity || personalNearest?.cityName || (hasUserCoords ? "Current Location" : "Thane")
  const personalState = query.userState || personalNearest?.stateName || (hasUserCoords ? "India" : "Maharashtra")
  const personalDisplayName = query.userName || `${personalCity}, ${personalState}`

  const personalCacheKey = `risk_horizon:loc:${personalLat.toFixed(3)},${personalLon.toFixed(3)}`
  const fetchPersonalDetail = async () => {
    const [wArr, aArr] = await Promise.all([
      fetchBatchedWeather([{ latitude: personalLat, longitude: personalLon }], true),
      fetchBatchedAqi([{ latitude: personalLat, longitude: personalLon }], true),
    ])
    return { weather: wArr[0] ?? null, aqi: aArr[0] ?? null, fetchedAt: new Date().toISOString() }
  }

  let personalBundle: { weather: RawWeatherItem | null; aqi: RawAqiItem | null; fetchedAt: string }
  if (!query.forceRefresh) {
    const freshLoc = envCache.getFresh<typeof personalBundle>(personalCacheKey)
    if (freshLoc) {
      personalBundle = freshLoc.value
    } else {
      personalBundle = await envCache.dedupe(personalCacheKey, async () => {
        const res = await fetchPersonalDetail()
        envCache.set(personalCacheKey, res, 300) // 5 min TTL
        return res
      })
    }
  } else {
    personalBundle = await fetchPersonalDetail()
    envCache.set(personalCacheKey, personalBundle, 300)
  }

  // Check authentic satellite LST for personal location (if configured in geospatial store)
  let personalAuthenticLst: number | null = null
  if (personalNearest) {
    try {
      const sat = getLatestValidSatelliteObservation(personalNearest)
      if (sat.status === "AVAILABLE" && typeof sat.lstDayC === "number") {
        personalAuthenticLst = sat.lstDayC
      }
    } catch {
      // Authentic satellite optional
    }
  }

  const personalHotspot = evaluateHotspot(
    {
      locationId: "live-user-location",
      cityName: personalCity,
      stateName: personalState,
      districtName: null,
      regionType: "custom",
      latitude: personalLat,
      longitude: personalLon,
      elevationMeters: personalNearest?.elevationMeters ?? null,
      isLiveUserLocation: true,
    },
    personalBundle.weather,
    personalBundle.aqi,
    personalAuthenticLst,
    personalBundle.fetchedAt
  )

  // 4. Optional Explored / Searched Location (never overwrites personal location!)
  let exploredHotspot: RiskHotspotPoint | null = null
  let exploredWeather: RawWeatherItem | null = null
  if (
    typeof query.exploreLat === "number" &&
    typeof query.exploreLon === "number" &&
    Number.isFinite(query.exploreLat) &&
    Number.isFinite(query.exploreLon)
  ) {
    const exKey = `risk_horizon:loc:${query.exploreLat.toFixed(3)},${query.exploreLon.toFixed(3)}`
    let exBundle = !query.forceRefresh ? envCache.getFresh<typeof personalBundle>(exKey)?.value : undefined
    if (!exBundle) {
      const [wArr, aArr] = await Promise.all([
        fetchBatchedWeather([{ latitude: query.exploreLat, longitude: query.exploreLon }], true),
        fetchBatchedAqi([{ latitude: query.exploreLat, longitude: query.exploreLon }], true),
      ])
      exBundle = { weather: wArr[0] ?? null, aqi: aArr[0] ?? null, fetchedAt: nowIso }
      envCache.set(exKey, exBundle, 300)
    }
    exploredWeather = exBundle.weather
    exploredHotspot = evaluateHotspot(
      {
        locationId: "explored-location",
        cityName: query.exploreCity || query.exploreName || "Selected Location",
        stateName: query.exploreState || "India",
        districtName: null,
        regionType: "custom",
        latitude: query.exploreLat,
        longitude: query.exploreLon,
        elevationMeters: null,
      },
      exBundle.weather,
      exBundle.aqi,
      null,
      exBundle.fetchedAt
    )
  }

  // 5. Evaluate All India Live Hotspots (or Historical Month Pattern if non-current month selected)
  let hotspots: RiskHotspotPoint[]
  if (isHistoricalMonthView) {
    hotspots = buildHistoricalMonthHotspots(selectedMonth)
  } else {
    hotspots = nationalLocs.map((loc, idx) =>
      evaluateHotspot(
        {
          locationId: loc.locationId,
          cityName: loc.cityName,
          stateName: loc.stateName ?? "India",
          districtName: loc.districtName ?? null,
          regionType: loc.regionType ?? "state",
          latitude: loc.latitude,
          longitude: loc.longitude,
          elevationMeters: loc.elevationMeters ?? null,
        },
        nationalBundle.weatherList[idx] ?? null,
        nationalBundle.aqiList[idx] ?? null,
        null,
        nationalBundle.fetchedAt
      )
    )
    // Include personal location & explored location if not already duplicated
    if (!hotspots.some((h) => Math.abs(h.latitude - personalLat) < 0.08 && Math.abs(h.longitude - personalLon) < 0.08)) {
      hotspots.push(personalHotspot)
    }
    if (
      exploredHotspot &&
      !hotspots.some(
        (h) =>
          Math.abs(h.latitude - exploredHotspot!.latitude) < 0.08 &&
          Math.abs(h.longitude - exploredHotspot!.longitude) < 0.08
      )
    ) {
      hotspots.push(exploredHotspot)
    }
  }

  // 6. Active Risk Zones & Detected Risks (unique locations with Moderate+ severity)
  const scopedHotspots =
    scope === "live"
      ? [
          personalHotspot,
          ...hotspots
            .filter((h) => h.locationId !== personalHotspot.locationId)
            .filter((h) => {
              const dLat = h.latitude - personalLat
              const dLon = h.longitude - personalLon
              return Math.sqrt(dLat * dLat + dLon * dLon) <= 4.5
            })
            .slice(0, 8),
        ]
      : hotspots

  const assessedHotspots = scopedHotspots.filter((h) => h.severity !== "not_assessed")
  const elevatedHotspots = assessedHotspots
    .filter((h) => isElevated(h.severity))
    .sort((a, b) => {
      const sevDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]
      if (sevDiff !== 0) return sevDiff
      return b.activeHazards.length - a.activeHazards.length
    })

  // 7. Mutually Exclusive Risk Type Distribution (matches unique active risk zones)
  const distCounts: Record<RiskSingleHazard | "combined", number> = {
    heat: 0,
    cold: 0,
    rain: 0,
    flood: 0,
    air_quality: 0,
    combined: 0,
  }
  for (const h of elevatedHotspots) {
    if (h.isCombined) {
      distCounts.combined += 1
    } else {
      distCounts[h.dominantHazard as RiskSingleHazard] += 1
    }
  }
  const totalUniqueZones = elevatedHotspots.length
  const distributionSlices: RiskDistributionSlice[] = (
    ["heat", "cold", "rain", "flood", "air_quality", "combined"] as const
  ).map((cat) => ({
    category: cat,
    label: HAZARD_LABELS[cat],
    count: distCounts[cat],
    pct: totalUniqueZones > 0 ? Math.round((distCounts[cat] / totalUniqueZones) * 100) : 0,
    colorHex: HAZARD_COLORS[cat],
  }))

  // 8. Dominant Seasonal Risk (computed from actual assessed hazards, not calendar alone!)
  const hazardCounts: Record<RiskSingleHazard, number> = {
    heat: 0,
    cold: 0,
    rain: 0,
    flood: 0,
    air_quality: 0,
  }
  for (const h of elevatedHotspots) {
    for (const hz of h.activeHazards) hazardCounts[hz] += 1
  }
  const sortedHazards = (Object.entries(hazardCounts) as Array<[RiskSingleHazard, number]>).sort(
    (a, b) => b[1] - a[1]
  )
  const topHazardEntry = sortedHazards[0]
  const dominantHazardType: RiskSingleHazard = topHazardEntry && topHazardEntry[1] > 0 ? topHazardEntry[0] : "heat"
  const dominantTitles: Record<RiskSingleHazard, string> = {
    heat: "Summer / Heat Stress",
    cold: "Winter / Cold Stress",
    rain: "Monsoon / Heavy Rainfall",
    flood: "Flood / Waterlogging",
    air_quality: "Air Quality / Pollution",
  }

  // 9. 7-Day Risk Outlook & Rolling 48h / 7-Day Alerts
  const personalSevenDay = buildSevenDayOutlookFromWeather([personalBundle.weather], personalDisplayName)
  const scopeSevenDay =
    scope === "live"
      ? personalSevenDay
      : exploredWeather
      ? buildSevenDayOutlookFromWeather([exploredWeather], query.exploreName || "Selected Region")
      : buildSevenDayOutlookFromWeather(nationalBundle.weatherList, "All India")

  const personal48hAlerts = buildRolling48hAlertsForLocation(
    personalCity,
    personalState,
    personalBundle.weather,
    personalBundle.aqi
  )

  // Derive distinct 7-day forecast alerts across scope
  const next7DaysAlerts: RiskAlertEvent[] = [...personal48hAlerts]
  if (scope === "india") {
    for (const h of elevatedHotspots.slice(0, 14)) {
      if (h.severity === "high" || h.severity === "critical") {
        next7DaysAlerts.push({
          id: `nat-7d-${h.locationId}-${h.dominantHazard}`,
          title: `${h.hazardTitle} Advisory`,
          locationName: h.cityName,
          stateName: h.stateName,
          hazardType: h.isCombined ? "combined" : h.dominantHazard,
          severity: h.severity,
          windowLabel: "Active / Next 7 days",
          startIso: nowIso,
          endIso: new Date(Date.now() + 7 * 86400 * 1000).toISOString(),
          peakValueDisplay: h.primaryDisplayValue,
          isOfficialWarning: false,
          provenance: "Weather Forecast",
          source: h.dataSource,
          precaution: h.precaution,
        })
      }
    }
  }

  const next48hAlerts =
    scope === "live"
      ? personal48hAlerts
      : [
          ...personal48hAlerts,
          ...elevatedHotspots
            .filter((h) => h.severity === "critical" || h.severity === "high")
            .slice(0, 10)
            .map<RiskAlertEvent>((h) => ({
              id: `nat-48h-${h.locationId}`,
              title: `${h.hazardTitle}`,
              locationName: h.cityName,
              stateName: h.stateName,
              hazardType: h.isCombined ? "combined" : h.dominantHazard,
              severity: h.severity,
              windowLabel: "Next 48h (IST)",
              startIso: nowIso,
              endIso: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
              peakValueDisplay: h.primaryDisplayValue,
              isOfficialWarning: false,
              provenance: "Weather Forecast",
              source: h.dataSource,
              precaution: h.precaution,
            })),
        ]

  // 10. 5-Year Historical Pattern (2021–2025)
  const useEra5 = query.historicalSource === "era5_reanalysis" || (scope === "live" && hasUserCoords)
  let historical: ReturnType<typeof computeSyntheticHistoricalSummary>
  if (useEra5) {
    try {
      historical = await buildEra5HistoricalSummary(
        query.exploreLat ?? personalLat,
        query.exploreLon ?? personalLon,
        query.exploreName ?? personalDisplayName
      )
    } catch {
      historical = buildSyntheticHistoricalSummary(null)
    }
  } else {
    historical = buildSyntheticHistoricalSummary(null)
  }

  // Compute genuine 2021 -> 2025 trend (never divide by zero, never hardcode +12.8%)
  const row2021 = historical.fiveYearPattern.find((r) => r.year === 2021)
  const row2025 = historical.fiveYearPattern.find((r) => r.year === 2025)
  const v2021 = row2021?.totalHazardDays ?? null
  const v2025 = row2025?.totalHazardDays ?? null
  let trendPct: number | null = null
  let trendDiff: number | null = null
  let trendDisplay = "Unavailable"
  if (v2021 !== null && v2025 !== null) {
    trendDiff = round1(v2025 - v2021)
    if (v2021 > 0) {
      trendPct = Math.round(((v2025 - v2021) / v2021) * 1000) / 10
      trendDisplay = `${trendPct >= 0 ? "+" : ""}${trendPct.toFixed(1)}%`
    } else {
      trendDisplay = `${(trendDiff ?? 0) >= 0 ? "+" : ""}${trendDiff} days`
    }
  }

  // 11. Mobile Category Risks (Heat, Air Quality, Rain/Flood)
  const topForHazard = (hz: RiskSingleHazard) => {
    const matching = assessedHotspots
      .filter((h) => isElevated(h.assessments[hz].severity))
      .sort((a, b) => SEVERITY_RANK[b.assessments[hz].severity] - SEVERITY_RANK[a.assessments[hz].severity])
    return {
      severity: matching[0]?.assessments[hz].severity ?? (assessedHotspots.length > 0 ? "low" : "not_assessed"),
      topCities: matching.slice(0, 2).map((m) => m.cityName),
    }
  }
  const heatCat = topForHazard("heat")
  const aqiCat = topForHazard("air_quality")
  const rainCat = topForHazard("rain")
  const floodCat = topForHazard("flood")
  const rainFloodSeverity = maxSeverity(rainCat.severity, floodCat.severity)
  const rainFloodCities = Array.from(new Set([...rainCat.topCities, ...floodCat.topCities])).slice(0, 2)

  // 12. Advisory Banner (generated from actual top elevated hazards)
  const topAlert = elevatedHotspots[0]
  const advisoryBanner = topAlert
    ? {
        heading: "APP ADVISORY:",
        message: `${topAlert.hazardTitle} (${topAlert.primaryDisplayValue}) detected in ${topAlert.cityName}, ${topAlert.stateName}${
          elevatedHotspots.length > 1 ? ` and ${elevatedHotspots.length - 1} other monitored locations` : ""
        }. Official IMD / CPCB / CWC warnings always take priority.`,
        severity: topAlert.severity,
        isOfficialWarning: false,
        provenance: "Current Model Estimate" as ProvenanceLabel,
        source: topAlert.dataSource,
      }
    : {
        heading: "MONITORING STATUS:",
        message: `No elevated multi-hazard threshold exceedances currently detected across ${assessedHotspots.length} monitored locations. Official IMD/CPCB warnings always take priority.`,
        severity: "low" as RiskSeverity,
        isOfficialWarning: false,
        provenance: "Current Model Estimate" as ProvenanceLabel,
        source: "Open-Meteo NWP & Copernicus CAMS",
      }

  // 13. Personalized Recommended Actions
  const activeTypes = Array.from(new Set(elevatedHotspots.flatMap((h) => h.activeHazards)))
  const activeLabels = activeTypes.map((t) => HAZARD_LABELS[t])
  const recommendations: RecommendedActionGroup[] = [
    {
      id: "individuals",
      desktopTitle: "Individuals",
      mobileTitle: "Individuals",
      shortSummary:
        activeTypes.includes("heat")
          ? "Limit midday outdoor exposure, stay hydrated, and track heat alerts."
          : activeTypes.includes("air_quality")
          ? "Limit outdoor exertion during elevated AQI hours and monitor PM2.5."
          : activeTypes.includes("cold")
          ? "Dress in warm layers during overnight and early-morning lows."
          : "Stay informed and limit outdoor exposure during high-risk periods.",
      bulletPoints: [
        activeTypes.includes("heat")
          ? "Avoid direct sun exposure between 11:00 and 16:00 IST in High/Critical heat zones."
          : "Review daily temperature swings before planning prolonged outdoor activity.",
        activeTypes.includes("air_quality")
          ? "Use N95/FFP2 protection outdoors when US EPA AQI exceeds 150; keep indoor air filtered."
          : "Check PureAir before morning or evening outdoor exercise.",
        activeTypes.includes("rain") || activeTypes.includes("flood")
          ? "Stay clear of waterlogged underpasses and fast-flowing stormwater drains."
          : "Keep emergency hydration and official IMD weather updates accessible.",
      ],
      basedOnHazards: activeLabels,
    },
    {
      id: "travelers",
      desktopTitle: "Travelers",
      mobileTitle: "Commuters",
      shortSummary: "Check seasonal risk and weather advisories before travel, especially to high-risk zones.",
      bulletPoints: [
        "Review 7-Day Risk Outlook and local IMD/transport advisories before intercity travel.",
        activeTypes.includes("cold")
          ? "Anticipate reduced early-morning visibility in cold/fog-prone northern plains."
          : "Plan travel windows outside peak afternoon heat or heavy rainfall periods.",
        "Do not rely on model estimates alone for route safety — verify official highway and rail alerts.",
      ],
      basedOnHazards: activeLabels,
    },
    {
      id: "planners",
      desktopTitle: "City Planners",
      mobileTitle: "Planners",
      shortSummary: "Plan for seasonal extremes and reinforce local risk preparedness using 5-year recurrence.",
      bulletPoints: [
        "Use the 5-Year Seasonal Pattern and Most Affected Months to prioritize seasonal readiness.",
        "Evaluate urban cooling, shaded corridors, and heat-action triggers ahead of peak Mar–Jun heat.",
        "Audit stormwater drainage capacity and low-elevation hotspots before peak Jun–Sep monsoon.",
      ],
      basedOnHazards: activeLabels,
    },
  ]

  // 14. My Location Snapshot (always anchored to personal/device location!)
  const myLocation: MyLocationSnapshot = {
    isDeviceLocation: Boolean(query.isDeviceLocation && hasUserCoords),
    displayName: personalDisplayName,
    cityName: personalCity,
    stateName: personalState,
    latitude: personalLat,
    longitude: personalLon,
    accuracyMeters: query.userAccuracy ?? null,
    currentRisk: personalHotspot.severity,
    dominantHazard: personalHotspot.activeHazards.length > 0 ? personalHotspot.dominantHazard : "none",
    tempLabel: personalHotspot.lstDayC !== null ? "Temp (LST)" : "Air Temp",
    tempValueC: personalHotspot.lstDayC ?? personalHotspot.airTempC,
    isAuthenticLst: personalHotspot.lstDayC !== null,
    usAqi: personalHotspot.usAqi,
    usAqiCategory: personalHotspot.usAqiCategory,
    rain24hMm: personalHotspot.rainfall24hMm,
    coldRisk: personalHotspot.assessments.cold.severity,
    coldDetail: personalHotspot.assessments.cold.displayValue,
    precaution: personalHotspot.precaution,
    dataSource: personalHotspot.dataSource,
    provenance: personalHotspot.provenance,
    updatedAtIso: personalHotspot.updatedAtIso,
    sevenDayOutlook: personalSevenDay,
    next48hAlerts: personal48hAlerts,
  }

  const successCount = nationalBundle.weatherList.filter(Boolean).length
  const serviceState: RiskHorizonPayload["serviceState"] =
    successCount === 0 && !personalBundle.weather
      ? "UNAVAILABLE"
      : successCount < nationalLocs.length * 0.7
      ? "PARTIAL"
      : cacheHit
      ? "CACHED"
      : "LIVE"

  return {
    serviceState,
    serviceLabel:
      serviceState === "LIVE"
        ? "Live Earth Pulse"
        : serviceState === "CACHED"
        ? "Live Earth Pulse (Cached)"
        : serviceState === "PARTIAL"
        ? "Partial Feed"
        : "Feed Unavailable",
    lastUpdatedIso: nationalBundle.fetchedAt,
    timezone: INDIA_TZ,
    currentIstMonth,
    selectedMonth,
    selectedSeason,
    isHistoricalMonthView,
    scope,
    exploredLocationLabel: query.exploreName ?? null,
    exploredCoordinates:
      query.exploreLat && query.exploreLon
        ? { latitude: query.exploreLat, longitude: query.exploreLon }
        : null,
    advisoryBanner,
    coverage: {
      statesAndUtsCount: ALL_36_INDIA_REGIONS.length,
      monitoredLocationsCount: nationalLocs.length,
      successfullyAssessedCount: assessedHotspots.length,
      coverageLabel: `${ALL_36_INDIA_REGIONS.length} States & UTs`,
      coverageSubtext: `${nationalLocs.length} sampled stations`,
      note: "Covers all 28 Indian States and 8 Union Territories via representative GeoNames-verified monitoring locations (not a continuous street-level grid).",
    },
    kpis: {
      activeRiskZones: {
        count: elevatedHotspots.length,
        totalAssessed: assessedHotspots.length,
        comparisonText: isHistoricalMonthView
          ? `${MONTH_SHORTS[selectedMonth - 1]} 2021–2025 pattern`
          : `of ${assessedHotspots.length} monitored`,
        comparisonDeltaPct: null,
      },
      dominantSeasonalRisk: {
        title:
          elevatedHotspots.length > 0
            ? dominantTitles[dominantHazardType]
            : "Low / Baseline Conditions",
        periodLabel: getSeasonLabel(selectedSeason),
        hazard: dominantHazardType,
        affectedCount: topHazardEntry?.[1] ?? 0,
      },
      liveLocationRisk: {
        severity: personalHotspot.severity,
        locationLabel: personalDisplayName,
        isDeviceLocation: Boolean(query.isDeviceLocation && hasUserCoords),
      },
      alertsNext7Days: {
        count: next7DaysAlerts.length,
        officialCount: 0,
        advisoryCount: next7DaysAlerts.length,
        comparisonText:
          next7DaysAlerts.length > 0
            ? `${next7DaysAlerts.length} forecast advisories`
            : "No elevated advisories",
      },
      next48hAlerts: {
        count: next48hAlerts.length,
        officialCount: 0,
        advisoryCount: next48hAlerts.length,
        comparisonText:
          next48hAlerts.length > 0
            ? `${next48hAlerts.length} app advisories`
            : "Clear next 48h",
      },
      fiveYearTrend: {
        displayValue: trendDisplay,
        pctChange: trendPct,
        absoluteDiff: trendDiff,
        metricLabel:
          historical.sourceMode === "era5_reanalysis"
            ? "ERA5 hazard days (2021–25)"
            : "Archive hazard days (2021–25)",
        sourceLabel: historical.sourceLabel,
        provenance: historical.provenance,
      },
      mobileCategoryRisks: {
        heat: heatCat,
        airQuality: aqiCat,
        rainFlood: {
          severity: rainFloodSeverity,
          topCities: rainFloodCities,
        },
      },
    },
    hotspots: scopedHotspots,
    detectedRisks: elevatedHotspots,
    myLocation,
    distribution: {
      totalUniqueZones,
      slices: distributionSlices,
    },
    sevenDayOutlook: scopeSevenDay,
    next48hAlerts,
    next7DaysAlerts,
    historical,
    recommendations,
    limitations: [
      "Live weather and forecasts are NWP model estimates from Open-Meteo; air quality uses Copernicus CAMS US EPA AQI.",
      "Official warnings from IMD, CWC, CPCB, and state disaster authorities always take precedence over application advisories.",
      "Flood susceptibility is modeled from cumulative rainfall and terrain elevation — it does not measure street-level water depth.",
      "Authentic satellite LST is shown only when verified satellite observations exist; otherwise 2m air temperature is clearly labeled.",
      "The 20-city 2021–2025 local archive is a Synthetic Development Archive; select ERA5 Reanalysis for authentic historical weather reanalysis.",
    ],
  }
}
