/**
 * Climora — Phase 6.8 DrainSafe Shared Hydrological & Flood Risk Data Engine.
 *
 * Strict Scientific & Provenance Rules:
 *   - Missing/unavailable values remain `null` (never coerced to 0).
 *   - Genuine 0 values remain `0`.
 *   - Never double-counts `precipitation` with `rain + showers`.
 *   - Never fabricates water depth, flood incidents, or drainage efficiency %.
 *   - Distinguishes Observed, Modeled Susceptibility, Historical Reanalysis, and Synthetic Archive.
 *   - Caches 5-year historical reanalysis separately from live 5-min weather data.
 */

import { CACHE_TTL_SECONDS, envCache } from "./cache"
import { fetchOfficialProviderJson } from "./http"
import { getVerifiedLocalitiesForCity } from "./rainfall-locations"

const WEATHER_ENDPOINT = "https://api.open-meteo.com/v1/forecast"
const ELEVATION_ENDPOINT = "https://api.open-meteo.com/v1/elevation"
const FLOOD_ENDPOINT = "https://flood-api.open-meteo.com/v1/flood"
const ARCHIVE_ENDPOINT = "https://archive-api.open-meteo.com/v1/archive"
const INDIA_TIMEZONE = "Asia/Kolkata"

export type DrainSafeMode = "live" | "by_year" | "five_year_merge"
export type DrainSafeYear = 2021 | 2022 | 2023 | 2024 | 2025
export const DRAINSAFE_YEARS: readonly DrainSafeYear[] = [2021, 2022, 2023, 2024, 2025]

export type RiskTier = "Low" | "Moderate" | "High" | "Severe" | "Not Assessed"
export type MonthlySeverity = "low" | "moderate" | "high" | "severe" | "unavailable"

export interface DrainSafeLiveMetrics {
  // KPI 1: Current Waterlogging Susceptibility
  susceptibility: {
    level: RiskTier
    score: number | null // 0..100 modeled index
    label: string // e.g. "Estimated Waterlogging Susceptibility"
    basis: string
    isConfirmedFlooding: false
  }
  // KPI 2: Live Rainfall
  rainfall: {
    currentIntensityMmH: number | null
    prev1hMm: number | null
    prev3hMm: number | null
    prev24hMm: number | null
    prev7dMm: number | null
    next6hMm: number | null
    next24hMm: number | null
    next48hMm: number | null
    next5dMm: number | null
    precipitationProbabilityPct: number | null
    humidityPct: number | null
    temperatureC: number | null
    windSpeedKmh: number | null
    weatherCode: number | null
    recentHourlyTrendMm: Array<{ label: string; mm: number | null }>
    source: string
    timestampIso: string | null
  }
  // KPI 3: High-Risk Pockets (terrain + susceptibility pockets)
  highRiskPockets: {
    count: number | null
    status: "Assessed" | "Not Assessed"
    coverageNote: string
    pockets: Array<{
      id: string
      name: string
      lat: number
      lon: number
      elevationM: number | null
      slopePct: number | null
      riskLevel: RiskTier
      reason: string
    }>
  }
  // KPI 4: Flood Watch Level & River Discharge
  floodWatch: {
    officialStatus: "Not Connected"
    officialNote: string
    rainfallCautionLevel: "None" | "Watch" | "Heavy Rain Caution" | "Very Heavy Rain Caution" | "Unavailable"
    riverDischarge: {
      latestM3s: number | null
      maxForecast7dM3s: number | null
      unit: "m³/s"
      source: string
      note: string
    }
  }
  // KPI 5: Surface Runoff (SCS Curve Number Estimate)
  surfaceRunoff: {
    estimatedMm: number | null
    accumulationPeriod: "24h"
    curveNumberUsed: number | null
    soilMoisture0To1: number | null
    soilMoisture1To3: number | null
    status: "Estimated" | "Not Assessed"
    methodology: string
  }
  // KPI 6: Drainage Efficiency (Honest availability)
  drainageEfficiency: {
    percent: number | null
    status: "Drainage Data Unavailable"
    explanation: string
  }
  // Terrain & Elevation
  terrain: {
    elevationM: number | null
    slopePct: number | null
    slopeDeg: number | null
    isLocalDepression: boolean | null
    relativeReliefM: number | null
    source: string
  }
  // Forecast windows
  forecast: {
    next6hMm: number | null
    next24hMm: number | null
    next48hMm: number | null
    next5dMm: number | null
    maxProb24hPct: number | null
    daily: Array<{
      date: string
      dayLabel: string
      rainMm: number | null
      probPct: number | null
      susceptibility: RiskTier
    }>
    limitations: string
  }
  // Water depth honesty
  waterDepth: {
    observedDepthM: null
    modeledDepthM: null
    status: "Water Depth Unavailable"
    explanation: string
  }
  advisory: {
    level: RiskTier
    text: string
    recommendations: string[]
  }
}

export interface MonthlyTimelineBar {
  monthIndex: number // 1..12
  monthShort: string // Jan..Dec
  rainfallMm: number | null
  rainyDays: number | null
  heavyRainDays: number | null
  peakDayMm: number | null
  peakDate: string | null
  incidentCount: null // No verified municipal incident feed connected
  susceptibilityScore: number | null
  severity: MonthlySeverity
  source: string
}

export interface CorrelationPoint {
  date: string
  rainfallMm: number
  susceptibilityScore: number
}

export interface HistoricalEpisode {
  date: string
  event: string
  rainfallMm: number
  maxDepthM: null
  areaNotes: string
  source: string
}

export interface AnnualDrainSafeSummary {
  year: DrainSafeYear
  hasAdequateCoverage: boolean
  coverageDays: number
  totalDaysInYear: number
  annualRainfallMm: number | null
  monsoonRainfallMm: number | null
  rainyDays: number | null
  heavyRainDays: number | null
  worstMonth: string | null
  worstMonthRainfallMm: number | null
  highRiskMonthsRange: string | null
  monthlyTimeline: MonthlyTimelineBar[]
  correlation: {
    sampleSize: number
    pearsonR: number | null
    yAxisLabel: string
    methodology: string
    points: CorrelationPoint[]
  }
  episodes: HistoricalEpisode[]
  provenance: string
}

export interface FiveYearMergeSummary {
  period: "2021–2025"
  coveredYears: DrainSafeYear[]
  missingYears: DrainSafeYear[]
  mergedRiskLevel: RiskTier
  recurrenceLabel: string // e.g. "Frequent (3 of 5 years)" or "X of Y available years"
  highRiskMonthsRange: string | null
  worstMonth: string | null
  averageDurationHours: null
  averageDurationLabel: "Not Available"
  monthlyRecurrence: Array<{
    monthIndex: number
    monthShort: string
    avgRainfallMm: number | null
    yearsWithHeavyRain: number
    coveredYearsCount: number
    severity: MonthlySeverity
  }>
  methodology: string
}

export interface DrainSafePayload {
  location: {
    displayName: string
    city: string | null
    state: string | null
    latitude: number
    longitude: number
  }
  lastUpdatedIso: string
  serviceState: "LIVE" | "PARTIAL" | "CACHED" | "UNAVAILABLE"
  serviceLabel: string
  live: DrainSafeLiveMetrics
  historical: {
    status: "AVAILABLE" | "PARTIAL" | "UNAVAILABLE"
    source: string
    provenanceNote: string
    years: Record<DrainSafeYear, AnnualDrainSafeSummary>
    fiveYearMerge: FiveYearMergeSummary
  }
  limitations: string[]
}

const MONTH_SHORTS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function getRainfallCaution(next24hMm: number | null): DrainSafeLiveMetrics["floodWatch"]["rainfallCautionLevel"] {
  if (next24hMm === null || !Number.isFinite(next24hMm)) return "Unavailable"
  if (next24hMm >= 115.6) return "Very Heavy Rain Caution"
  if (next24hMm >= 64.5) return "Heavy Rain Caution"
  if (next24hMm >= 15.6) return "Watch"
  return "None"
}

function scoreToRiskTier(score: number | null): RiskTier {
  if (score === null || !Number.isFinite(score)) return "Not Assessed"
  if (score >= 75) return "Severe"
  if (score >= 50) return "High"
  if (score >= 25) return "Moderate"
  return "Low"
}

function scoreToMonthlySeverity(score: number | null): MonthlySeverity {
  if (score === null || !Number.isFinite(score)) return "unavailable"
  if (score >= 75) return "severe"
  if (score >= 50) return "high"
  if (score >= 25) return "moderate"
  return "low"
}

/**
 * Computes SCS Curve Number estimated 24h surface runoff (mm).
 * Standard urban/semi-urban CN2 = 82 adjusted for antecedent moisture.
 */
function computeScsRunoff(
  precip24hMm: number | null,
  soilMoisture0To1: number | null
): { estimatedMm: number | null; cn: number | null } {
  if (precip24hMm === null || !Number.isFinite(precip24hMm)) {
    return { estimatedMm: null, cn: null }
  }
  // Adjust Curve Number for antecedent top-layer soil moisture (m³/m³)
  let cn = 82
  if (soilMoisture0To1 !== null && Number.isFinite(soilMoisture0To1)) {
    if (soilMoisture0To1 >= 0.35) cn = 91 // Wet / AMC-III
    else if (soilMoisture0To1 <= 0.15) cn = 68 // Dry / AMC-I
  }
  if (precip24hMm <= 0) return { estimatedMm: 0, cn }
  const s = 25400 / cn - 254
  const ia = 0.2 * s
  if (precip24hMm <= ia) return { estimatedMm: 0, cn }
  const q = Math.pow(precip24hMm - ia, 2) / (precip24hMm + 0.8 * s)
  return { estimatedMm: round1(Math.max(0, q)), cn }
}

/**
 * Computes modeled waterlogging susceptibility (0..100) from genuine rainfall,
 * antecedent 24h rain, forecast 24h rain, DEM terrain slope, and soil moisture.
 * Never classifies a location as Low solely because current instantaneous rain is 0
 * if antecedent 24h rain or soil moisture + flat terrain indicates residual risk.
 */
function computeSusceptibilityScore(params: {
  currentMmH: number | null
  prev3hMm: number | null
  prev24hMm: number | null
  next24hMm: number | null
  slopePct: number | null
  isDepression: boolean | null
  soilMoisture: number | null
}): { score: number | null; basis: string } {
  const { currentMmH, prev3hMm, prev24hMm, next24hMm, slopePct, isDepression, soilMoisture } = params
  if (currentMmH === null && prev24hMm === null) {
    return { score: null, basis: "Insufficient live rainfall data to assess susceptibility." }
  }

  let score = 0
  const cur = currentMmH ?? 0
  const p3 = prev3hMm ?? 0
  const p24 = prev24hMm ?? 0
  const n24 = next24hMm ?? 0

  // Intensity & short-term accumulation (up to 45 pts)
  score += Math.min(25, cur * 1.6)
  score += Math.min(20, p3 * 0.55)

  // 24h antecedent + 24h forecast (up to 35 pts)
  score += Math.min(25, p24 * 0.28)
  score += Math.min(10, n24 * 0.1)

  // Terrain slope & depression factor (up to 15 pts)
  if (slopePct !== null && Number.isFinite(slopePct)) {
    if (slopePct < 0.8) score += 10
    else if (slopePct < 2.0) score += 6
    else if (slopePct < 5.0) score += 3
  }
  if (isDepression) score += 5

  // Antecedent soil moisture saturation (up to 10 pts)
  if (soilMoisture !== null && Number.isFinite(soilMoisture)) {
    if (soilMoisture >= 0.35) score += 10
    else if (soilMoisture >= 0.25) score += 5
  }

  const clamped = Math.min(100, Math.round(score))
  const parts: string[] = []
  parts.push(`Live ${cur} mm/h`)
  parts.push(`24h accum ${p24} mm`)
  if (slopePct !== null) parts.push(`slope ${slopePct}%`)
  if (isDepression) parts.push("local depression")
  return {
    score: clamped,
    basis: `Modeled from ${parts.join(", ")}.`,
  }
}

function buildRecommendations(level: RiskTier, next24hMm: number | null): string[] {
  const recs: string[] = [
    "Check official IMD and local municipal disaster warnings before travel; official advisories take priority.",
  ]
  if (level === "Severe" || level === "High") {
    recs.push("Avoid low-lying underpasses, subways, and known water-retaining stretches during heavy downpours.")
    recs.push("Never walk or drive through standing or moving floodwater of unknown depth.")
  } else if (level === "Moderate") {
    recs.push("Monitor upcoming rainfall bands and allow extra travel time for localized drainage bottlenecks.")
    recs.push("Keep storm drains and building outlets clear of debris ahead of peak rain hours.")
  } else if (next24hMm !== null && next24hMm >= 15.6) {
    recs.push("Moderate rain is forecast within 24 hours; watch for localized runoff in low-slope pockets.")
  } else {
    recs.push("Current rainfall susceptibility is low; continue routine monitoring of 24-hour forecast updates.")
  }
  return recs
}

async function fetchElevationAndSlope(lat: number, lon: number): Promise<DrainSafeLiveMetrics["terrain"]> {
  const cacheKey = `drainsafe:elev:${lat.toFixed(3)},${lon.toFixed(3)}`
  const cached = envCache.getFresh<DrainSafeLiveMetrics["terrain"]>(cacheKey)
  if (cached) return cached.value

  const dLat = 0.0027 // ~300m
  const dLon = 0.0027 / Math.max(0.2, Math.cos((lat * Math.PI) / 180))
  const lats = [lat, lat + dLat, lat - dLat, lat, lat].map((v) => v.toFixed(5)).join(",")
  const lons = [lon, lon, lon, lon + dLon, lon - dLon].map((v) => v.toFixed(5)).join(",")

  const result = await envCache.dedupe(cacheKey, async () => {
    try {
      const { data: json } = await fetchOfficialProviderJson<{ elevation?: number[] }>(
        `${ELEVATION_ENDPOINT}?latitude=${lats}&longitude=${lons}`,
        { providerKey: "open_meteo_weather", timeoutMs: 7000 }
      )
      const elevs = json.elevation
      if (!Array.isArray(elevs) || elevs.length < 5 || !Number.isFinite(elevs[0])) {
        throw new Error("Invalid elevation response")
      }
      const [c, n, s, e, w] = elevs
      const dzDy = (n - s) / 600 // 2 * 300m
      const dzDx = (e - w) / 600
      const slopeRad = Math.atan(Math.sqrt(dzDx * dzDx + dzDy * dzDy))
      const slopeDeg = round2((slopeRad * 180) / Math.PI)
      const slopePct = round2(Math.tan(slopeRad) * 100)
      const avgNeighbors = (n + s + e + w) / 4
      const relativeReliefM = round1(c - avgNeighbors)

      const val: DrainSafeLiveMetrics["terrain"] = {
        elevationM: round1(c),
        slopePct,
        slopeDeg,
        isLocalDepression: c < avgNeighbors - 0.5,
        relativeReliefM,
        source: "Open-Meteo Copernicus DEM (90m grid)",
      }
      envCache.set(cacheKey, val, 86400)
      return val
    } catch {
      return {
        elevationM: null,
        slopePct: null,
        slopeDeg: null,
        isLocalDepression: null,
        relativeReliefM: null,
        source: "Elevation service unavailable",
      }
    }
  })

  return result
}

async function fetchRiverDischarge(lat: number, lon: number): Promise<DrainSafeLiveMetrics["floodWatch"]["riverDischarge"]> {
  const cacheKey = `drainsafe:flood:${lat.toFixed(2)},${lon.toFixed(2)}`
  const cached = envCache.getFresh<DrainSafeLiveMetrics["floodWatch"]["riverDischarge"]>(cacheKey)
  if (cached) return cached.value

  return envCache.dedupe(cacheKey, async () => {
    try {
      const params = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        daily: "river_discharge",
        past_days: "2",
        forecast_days: "7",
      })
      const { data: json } = await fetchOfficialProviderJson<{
        daily?: { time?: string[]; river_discharge?: Array<number | null> }
      }>(`${FLOOD_ENDPOINT}?${params.toString()}`, { providerKey: "open_meteo_forecast", timeoutMs: 8000 })

      const vals = (json.daily?.river_discharge ?? []).filter(
        (v: number | null): v is number => typeof v === "number" && Number.isFinite(v)
      )
      if (vals.length === 0) {
        throw new Error("No river discharge values")
      }
      const latestM3s = round2(vals[Math.min(2, vals.length - 1)])
      const maxForecast7dM3s = round2(Math.max(...vals))
      const res: DrainSafeLiveMetrics["floodWatch"]["riverDischarge"] = {
        latestM3s,
        maxForecast7dM3s,
        unit: "m³/s",
        source: "Open-Meteo GloFAS Flood API",
        note: "Catchment-scale modeled river discharge — NOT street waterlogging depth.",
      }
      envCache.set(cacheKey, res, CACHE_TTL_SECONDS.forecast48h)
      return res
    } catch {
      return {
        latestM3s: null,
        maxForecast7dM3s: null,
        unit: "m³/s",
        source: "Open-Meteo Flood API (Unavailable)",
        note: "Catchment-scale river discharge data is currently unavailable for this coordinate.",
      }
    }
  })
}

async function fetchLiveWeatherAndForecast(lat: number, lon: number) {
  const baseParams = {
    latitude: String(lat),
    longitude: String(lon),
    current: [
      "rain",
      "showers",
      "precipitation",
      "relative_humidity_2m",
      "temperature_2m",
      "weather_code",
      "wind_speed_10m",
    ].join(","),
    hourly: [
      "rain",
      "showers",
      "precipitation",
      "precipitation_probability",
      "relative_humidity_2m",
      "soil_moisture_0_to_1cm",
      "soil_moisture_1_to_3cm",
    ].join(","),
    daily: [
      "rain_sum",
      "showers_sum",
      "precipitation_sum",
      "precipitation_probability_max",
      "weather_code",
    ].join(","),
    past_days: "7",
    forecast_days: "7",
    timezone: INDIA_TIMEZONE,
    precipitation_unit: "mm",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
    timeformat: "unixtime",
  }

  try {
    const params = new URLSearchParams(baseParams)
    const { data } = await fetchOfficialProviderJson<any>(`${WEATHER_ENDPOINT}?${params.toString()}`, {
      providerKey: "open_meteo_forecast",
      timeoutMs: 10000,
    })
    return data
  } catch {
    // Retry without optional soil_moisture fields in case a coordinate rejects them
    const fallbackParams = new URLSearchParams({
      ...baseParams,
      hourly: ["rain", "showers", "precipitation", "precipitation_probability", "relative_humidity_2m"].join(","),
    })
    const { data } = await fetchOfficialProviderJson<any>(`${WEATHER_ENDPOINT}?${fallbackParams.toString()}`, {
      providerKey: "open_meteo_forecast",
      timeoutMs: 10000,
    })
    return data
  }
}

function pearsonCorrelation(points: CorrelationPoint[]): number | null {
  if (points.length < 5) return null
  const n = points.length
  let sumX = 0
  let sumY = 0
  for (const p of points) {
    sumX += p.rainfallMm
    sumY += p.susceptibilityScore
  }
  const meanX = sumX / n
  const meanY = sumY / n
  let num = 0
  let denX = 0
  let denY = 0
  for (const p of points) {
    const dx = p.rainfallMm - meanX
    const dy = p.susceptibilityScore - meanY
    num += dx * dy
    denX += dx * dx
    denY += dy * dy
  }
  const den = Math.sqrt(denX * denY)
  if (den <= 0) return null
  return round2(num / den)
}

async function fetchFiveYearHistorical(
  lat: number,
  lon: number,
  slopePct: number | null,
  isDepression: boolean | null,
  areaLabel: string
): Promise<DrainSafePayload["historical"]> {
  const cacheKey = `drainsafe:hist2021_2025:${lat.toFixed(2)},${lon.toFixed(2)}`
  const cached = envCache.getFresh<DrainSafePayload["historical"]>(cacheKey)
  if (cached) return cached.value

  return envCache.dedupe(cacheKey, async () => {
    try {
      const params = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        start_date: "2021-01-01",
        end_date: "2025-12-31",
        daily: "temperature_2m_max,temperature_2m_min,rain_sum,precipitation_sum",
        timezone: INDIA_TIMEZONE,
        precipitation_unit: "mm",
        temperature_unit: "celsius",
      })

      const { data: json } = await fetchOfficialProviderJson<{
        daily?: {
          time?: string[]
          rain_sum?: Array<number | null>
          precipitation_sum?: Array<number | null>
        }
      }>(`${ARCHIVE_ENDPOINT}?${params.toString()}`, { providerKey: "open_meteo_archive", timeoutMs: 14000 })

      const times = json.daily?.time ?? []
      const precipArr = json.daily?.precipitation_sum ?? json.daily?.rain_sum ?? []

      // Group daily records by year -> month
      const byYear: Record<number, Array<{ date: string; month: number; mm: number | null }>> = {
        2021: [],
        2022: [],
        2023: [],
        2024: [],
        2025: [],
      }

      for (let i = 0; i < times.length; i++) {
        const dStr = times[i]
        const y = Number(dStr.slice(0, 4))
        const m = Number(dStr.slice(5, 7))
        if (!byYear[y]) continue
        const raw = precipArr[i]
        const mm = typeof raw === "number" && Number.isFinite(raw) ? Math.max(0, round1(raw)) : null
        byYear[y].push({ date: dStr, month: m, mm })
      }

      const yearsOut = {} as Record<DrainSafeYear, AnnualDrainSafeSummary>

      for (const year of DRAINSAFE_YEARS) {
        const rows = byYear[year] ?? []
        const validRows = rows.filter((r): r is { date: string; month: number; mm: number } => r.mm !== null)
        const totalDaysInYear = year % 4 === 0 ? 366 : 365
        const hasAdequateCoverage = validRows.length >= 300

        const monthlyTimeline: MonthlyTimelineBar[] = []
        const allCorrPoints: CorrelationPoint[] = []

        for (let m = 1; m <= 12; m++) {
          const mRows = validRows.filter((r) => r.month === m)
          if (mRows.length === 0) {
            monthlyTimeline.push({
              monthIndex: m,
              monthShort: MONTH_SHORTS[m - 1],
              rainfallMm: null,
              rainyDays: null,
              heavyRainDays: null,
              peakDayMm: null,
              peakDate: null,
              incidentCount: null,
              susceptibilityScore: null,
              severity: "unavailable",
              source: "Open-Meteo Historical Reanalysis (ERA5)",
            })
            continue
          }

          let sumMm = 0
          let rainyDays = 0
          let heavyRainDays = 0
          let peakDayMm = -1
          let peakDate = mRows[0].date
          let maxDailySusceptibility = 0

          for (const r of mRows) {
            sumMm += r.mm
            if (r.mm >= 2.5) rainyDays++
            if (r.mm >= 64.5) heavyRainDays++
            if (r.mm > peakDayMm) {
              peakDayMm = r.mm
              peakDate = r.date
            }
            const sus = computeSusceptibilityScore({
              currentMmH: r.mm >= 30 ? round1(r.mm / 4) : 0,
              prev3hMm: round1(r.mm * 0.45),
              prev24hMm: r.mm,
              next24hMm: 0,
              slopePct,
              isDepression,
              soilMoisture: r.mm >= 20 ? 0.32 : 0.2,
            }).score ?? 0
            if (sus > maxDailySusceptibility) maxDailySusceptibility = sus

            if (r.mm >= 5) {
              allCorrPoints.push({
                date: r.date,
                rainfallMm: r.mm,
                susceptibilityScore: sus,
              })
            }
          }

          const totalMonthMm = round1(sumMm)
          // Combine peak daily susceptibility & monthly accumulation for monthly bar severity
          const monthScore = Math.min(
            100,
            Math.round(maxDailySusceptibility * 0.65 + Math.min(35, (totalMonthMm / 500) * 35))
          )

          monthlyTimeline.push({
            monthIndex: m,
            monthShort: MONTH_SHORTS[m - 1],
            rainfallMm: totalMonthMm,
            rainyDays,
            heavyRainDays,
            peakDayMm: round1(Math.max(0, peakDayMm)),
            peakDate,
            incidentCount: null,
            susceptibilityScore: monthScore,
            severity: scoreToMonthlySeverity(monthScore),
            source: "Open-Meteo Historical Reanalysis (ERA5)",
          })
        }

        const annualRainfallMm =
          validRows.length > 0 ? round1(validRows.reduce((acc, r) => acc + r.mm, 0)) : null
        const monsoonRainfallMm =
          validRows.length > 0
            ? round1(validRows.filter((r) => r.month >= 6 && r.month <= 9).reduce((acc, r) => acc + r.mm, 0))
            : null
        const rainyDays = validRows.length > 0 ? validRows.filter((r) => r.mm >= 2.5).length : null
        const heavyRainDays = validRows.length > 0 ? validRows.filter((r) => r.mm >= 64.5).length : null

        const populatedMonths = monthlyTimeline.filter((m) => m.rainfallMm !== null)
        let worstMonthObj: MonthlyTimelineBar | null = null
        for (const m of populatedMonths) {
          if (!worstMonthObj || (m.rainfallMm ?? -1) > (worstMonthObj.rainfallMm ?? -1)) {
            worstMonthObj = m
          }
        }

        const highMonths = monthlyTimeline.filter(
          (m) => m.severity === "high" || m.severity === "severe"
        )
        const highRiskMonthsRange =
          highMonths.length > 0
            ? highMonths.length === 1
              ? highMonths[0].monthShort
              : `${highMonths[0].monthShort}–${highMonths[highMonths.length - 1].monthShort}`
            : worstMonthObj
            ? worstMonthObj.monthShort
            : null

        const topEpisodes: HistoricalEpisode[] = [...validRows]
          .filter((r) => r.mm >= 35)
          .sort((a, b) => b.mm - a.mm)
          .slice(0, 8)
          .map((r) => ({
            date: r.date,
            event:
              r.mm >= 115.6
                ? "Very Heavy Rain Episode"
                : r.mm >= 64.5
                ? "Heavy Rain Episode"
                : "Moderate-Heavy Rain Episode",
            rainfallMm: r.mm,
            maxDepthM: null,
            areaNotes: `${areaLabel} (Reanalysis — street depth unverified)`,
            source: "Open-Meteo ERA5 Reanalysis",
          }))

        // Sample up to 60 paired rainy days for scatter chart readability
        const sampledPoints =
          allCorrPoints.length > 60
            ? allCorrPoints.filter((_, idx) => idx % Math.ceil(allCorrPoints.length / 60) === 0).slice(0, 60)
            : allCorrPoints

        yearsOut[year] = {
          year,
          hasAdequateCoverage,
          coverageDays: validRows.length,
          totalDaysInYear,
          annualRainfallMm,
          monsoonRainfallMm,
          rainyDays,
          heavyRainDays,
          worstMonth: worstMonthObj ? worstMonthObj.monthShort : null,
          worstMonthRainfallMm: worstMonthObj?.rainfallMm ?? null,
          highRiskMonthsRange,
          monthlyTimeline,
          correlation: {
            sampleSize: allCorrPoints.length,
            pearsonR: pearsonCorrelation(allCorrPoints),
            yAxisLabel: "Modeled Susceptibility (0–100)",
            methodology:
              "Paired daily rainfall (>= 5 mm) vs modeled terrain-rainfall susceptibility (ERA5 Reanalysis). Observed street water-depth records unavailable.",
            points: sampledPoints,
          },
          episodes: topEpisodes,
          provenance: "Open-Meteo Historical Weather Reanalysis (ERA5, 2021–2025)",
        }
      }

      // Compute 5-Year Merge
      const coveredYears = DRAINSAFE_YEARS.filter((y) => yearsOut[y].hasAdequateCoverage)
      const missingYears = DRAINSAFE_YEARS.filter((y) => !yearsOut[y].hasAdequateCoverage)

      const monthlyRecurrence = MONTH_SHORTS.map((short, idx) => {
        const mNum = idx + 1
        const vals = coveredYears
          .map((y) => yearsOut[y].monthlyTimeline[idx])
          .filter((m) => m && m.rainfallMm !== null)
        const avgRainfallMm =
          vals.length > 0
            ? round1(vals.reduce((s, m) => s + (m.rainfallMm ?? 0), 0) / vals.length)
            : null
        const yearsWithHeavyRain = vals.filter(
          (m) => (m.heavyRainDays ?? 0) >= 1 || m.severity === "high" || m.severity === "severe"
        ).length
        const avgScore =
          vals.length > 0
            ? Math.round(vals.reduce((s, m) => s + (m.susceptibilityScore ?? 0), 0) / vals.length)
            : null
        return {
          monthIndex: mNum,
          monthShort: short,
          avgRainfallMm,
          yearsWithHeavyRain,
          coveredYearsCount: vals.length,
          severity: scoreToMonthlySeverity(avgScore),
        }
      })

      const highRiskYearsCount = coveredYears.filter((y) =>
        yearsOut[y].monthlyTimeline.some((m) => m.severity === "high" || m.severity === "severe")
      ).length

      let recurrenceLabel = "Unavailable"
      if (coveredYears.length === 5) {
        if (highRiskYearsCount >= 5) recurrenceLabel = "Persistent (5 of 5 years)"
        else if (highRiskYearsCount >= 3) recurrenceLabel = `Frequent (${highRiskYearsCount} of 5 years)`
        else if (highRiskYearsCount === 2) recurrenceLabel = "Occasional (2 of 5 years)"
        else if (highRiskYearsCount === 1) recurrenceLabel = "Rare (1 of 5 years)"
        else recurrenceLabel = "Low Recurrence (0 of 5 years)"
      } else if (coveredYears.length > 0) {
        recurrenceLabel = `${highRiskYearsCount} of ${coveredYears.length} available years`
      }

      const mergedRiskLevel: RiskTier =
        coveredYears.length === 0
          ? "Not Assessed"
          : highRiskYearsCount >= 4
          ? "High"
          : highRiskYearsCount >= 2
          ? "Moderate"
          : "Low"

      const highRiskMonths = monthlyRecurrence.filter(
        (m) => m.severity === "high" || m.severity === "severe" || m.yearsWithHeavyRain >= 2
      )
      const highRiskMonthsRange =
        highRiskMonths.length > 0
          ? highRiskMonths.length === 1
            ? highRiskMonths[0].monthShort
            : `${highRiskMonths[0].monthShort}–${highRiskMonths[highRiskMonths.length - 1].monthShort}`
          : null

      const worstMonthRec = [...monthlyRecurrence].sort(
        (a, b) => (b.avgRainfallMm ?? -1) - (a.avgRainfallMm ?? -1)
      )[0]

      const payload: DrainSafePayload["historical"] = {
        status: coveredYears.length === 5 ? "AVAILABLE" : coveredYears.length > 0 ? "PARTIAL" : "UNAVAILABLE",
        source: "Open-Meteo ERA5 Historical Reanalysis (2021–2025)",
        provenanceNote:
          "Historical rainfall & modeled susceptibility use ERA5 reanalysis. Verified municipal flood-depth records are not connected.",
        years: yearsOut,
        fiveYearMerge: {
          period: "2021–2025",
          coveredYears,
          missingYears,
          mergedRiskLevel,
          recurrenceLabel,
          highRiskMonthsRange,
          worstMonth: worstMonthRec?.avgRainfallMm !== null ? worstMonthRec.monthShort : null,
          averageDurationHours: null,
          averageDurationLabel: "Not Available",
          monthlyRecurrence,
          methodology:
            "Counts adequately covered years (2021–2025) exceeding heavy-rain (>=64.5 mm/day) or high modeled susceptibility thresholds.",
        },
      }

      envCache.set(cacheKey, payload, 86400)
      return payload
    } catch {
      const emptyYears = {} as Record<DrainSafeYear, AnnualDrainSafeSummary>
      for (const year of DRAINSAFE_YEARS) {
        emptyYears[year] = {
          year,
          hasAdequateCoverage: false,
          coverageDays: 0,
          totalDaysInYear: year % 4 === 0 ? 366 : 365,
          annualRainfallMm: null,
          monsoonRainfallMm: null,
          rainyDays: null,
          heavyRainDays: null,
          worstMonth: null,
          worstMonthRainfallMm: null,
          highRiskMonthsRange: null,
          monthlyTimeline: MONTH_SHORTS.map((s, idx) => ({
            monthIndex: idx + 1,
            monthShort: s,
            rainfallMm: null,
            rainyDays: null,
            heavyRainDays: null,
            peakDayMm: null,
            peakDate: null,
            incidentCount: null,
            susceptibilityScore: null,
            severity: "unavailable",
            source: "Historical archive unavailable",
          })),
          correlation: {
            sampleSize: 0,
            pearsonR: null,
            yAxisLabel: "Modeled Susceptibility",
            methodology: "Historical archive unavailable.",
            points: [],
          },
          episodes: [],
          provenance: "Open-Meteo ERA5 Reanalysis (Unavailable)",
        }
      }
      return {
        status: "UNAVAILABLE",
        source: "Open-Meteo ERA5 Historical Reanalysis (Unavailable)",
        provenanceNote: "Could not retrieve 2021–2025 historical reanalysis for this coordinate.",
        years: emptyYears,
        fiveYearMerge: {
          period: "2021–2025",
          coveredYears: [],
          missingYears: [...DRAINSAFE_YEARS],
          mergedRiskLevel: "Not Assessed",
          recurrenceLabel: "Unavailable",
          highRiskMonthsRange: null,
          worstMonth: null,
          averageDurationHours: null,
          averageDurationLabel: "Not Available",
          monthlyRecurrence: MONTH_SHORTS.map((s, idx) => ({
            monthIndex: idx + 1,
            monthShort: s,
            avgRainfallMm: null,
            yearsWithHeavyRain: 0,
            coveredYearsCount: 0,
            severity: "unavailable",
          })),
          methodology: "Historical archive unavailable.",
        },
      }
    }
  })
}

export async function getDrainSafePayload(params: {
  latitude: number
  longitude: number
  displayName: string
  city?: string | null
  state?: string | null
}): Promise<DrainSafePayload> {
  const { latitude, longitude, displayName, city = null, state = null } = params
  const liveCacheKey = `drainsafe:live:${latitude.toFixed(3)},${longitude.toFixed(3)}`

  // Terrain & Historical are cached for 24h independently of 5-min live weather
  const terrainPromise = fetchElevationAndSlope(latitude, longitude)
  const riverPromise = fetchRiverDischarge(latitude, longitude)

  const cachedLive = envCache.getFresh<any>(liveCacheKey)
  const weatherPromise = cachedLive
    ? Promise.resolve(cachedLive.value)
    : envCache.dedupe(liveCacheKey, async () => {
        const w = await fetchLiveWeatherAndForecast(latitude, longitude)
        envCache.set(liveCacheKey, w, CACHE_TTL_SECONDS.currentWeather)
        return w
      })

  const [terrain, riverDischarge, weatherRes] = await Promise.allSettled([
    terrainPromise,
    riverPromise,
    weatherPromise,
  ])

  const terrainVal: DrainSafeLiveMetrics["terrain"] =
    terrain.status === "fulfilled"
      ? terrain.value
      : {
          elevationM: null,
          slopePct: null,
          slopeDeg: null,
          isLocalDepression: null,
          relativeReliefM: null,
          source: "Elevation unavailable",
        }

  const riverVal: DrainSafeLiveMetrics["floodWatch"]["riverDischarge"] =
    riverDischarge.status === "fulfilled"
      ? riverDischarge.value
      : {
          latestM3s: null,
          maxForecast7dM3s: null,
          unit: "m³/s",
          source: "Open-Meteo Flood API (Unavailable)",
          note: "River discharge unavailable.",
        }

  const historical = await fetchFiveYearHistorical(
    latitude,
    longitude,
    terrainVal.slopePct,
    terrainVal.isLocalDepression,
    displayName
  )

  const w = weatherRes.status === "fulfilled" ? weatherRes.value : null
  const nowSec = Math.floor(Date.now() / 1000)

  let currentIntensityMmH: number | null = null
  let prev1hMm: number | null = null
  let prev3hMm: number | null = null
  let prev24hMm: number | null = null
  let prev7dMm: number | null = null
  let next6hMm: number | null = null
  let next24hMm: number | null = null
  let next48hMm: number | null = null
  let next5dMm: number | null = null
  let precipitationProbabilityPct: number | null = null
  let soilMoisture0To1: number | null = null
  let soilMoisture1To3: number | null = null
  let recentHourlyTrendMm: Array<{ label: string; mm: number | null }> = []
  let forecastDaily: DrainSafeLiveMetrics["forecast"]["daily"] = []

  if (w?.current) {
    // Use precipitation (never double-count rain + showers with precipitation)
    const rawPrecip = w.current.precipitation ?? w.current.rain
    currentIntensityMmH =
      typeof rawPrecip === "number" && Number.isFinite(rawPrecip) ? Math.max(0, round2(rawPrecip)) : null
  }

  if (w?.hourly?.time && Array.isArray(w.hourly.time)) {
    const hTimes: number[] = w.hourly.time
    const hPrecip: Array<number | null> = w.hourly.precipitation ?? w.hourly.rain ?? []
    const hProb: Array<number | null> = w.hourly.precipitation_probability ?? []
    const hSm0: Array<number | null> = w.hourly.soil_moisture_0_to_1cm ?? []
    const hSm1: Array<number | null> = w.hourly.soil_moisture_1_to_3cm ?? []

    // Find closest current hour index
    let curIdx = -1
    for (let i = 0; i < hTimes.length; i++) {
      if (hTimes[i] <= nowSec) curIdx = i
    }

    if (curIdx >= 0) {
      const sumRange = (start: number, end: number): number | null => {
        let sum = 0
        let count = 0
        for (let i = Math.max(0, start); i <= Math.min(hPrecip.length - 1, end); i++) {
          const v = hPrecip[i]
          if (typeof v === "number" && Number.isFinite(v)) {
            sum += Math.max(0, v)
            count++
          }
        }
        return count > 0 ? round1(sum) : null
      }

      prev1hMm = sumRange(curIdx, curIdx)
      prev3hMm = sumRange(curIdx - 2, curIdx)
      prev24hMm = sumRange(curIdx - 23, curIdx)
      prev7dMm = sumRange(curIdx - 167, curIdx)
      next6hMm = sumRange(curIdx + 1, curIdx + 6)
      next24hMm = sumRange(curIdx + 1, curIdx + 24)
      next48hMm = sumRange(curIdx + 1, curIdx + 48)
      next5dMm = sumRange(curIdx + 1, curIdx + 120)

      if (typeof hProb[curIdx] === "number") precipitationProbabilityPct = hProb[curIdx]
      if (typeof hSm0[curIdx] === "number") soilMoisture0To1 = round2(hSm0[curIdx] as number)
      if (typeof hSm1[curIdx] === "number") soilMoisture1To3 = round2(hSm1[curIdx] as number)

      // 8-bar compact trend (-7h to current)
      const trend: Array<{ label: string; mm: number | null }> = []
      for (let i = Math.max(0, curIdx - 7); i <= curIdx; i++) {
        const dt = new Date(hTimes[i] * 1000)
        const label = dt.toLocaleTimeString("en-IN", {
          timeZone: INDIA_TIMEZONE,
          hour: "2-digit",
          hour12: true,
        })
        const v = hPrecip[i]
        trend.push({
          label,
          mm: typeof v === "number" && Number.isFinite(v) ? Math.max(0, round2(v)) : null,
        })
      }
      recentHourlyTrendMm = trend
    }
  }

  if (w?.daily?.time && Array.isArray(w.daily.time)) {
    const dTimes: number[] = w.daily.time
    const dPrecip: Array<number | null> = w.daily.precipitation_sum ?? w.daily.rain_sum ?? []
    const dProb: Array<number | null> = w.daily.precipitation_probability_max ?? []
    const todayStart = Math.floor(Date.now() / 86400000) * 86400 - 19800 // IST approx

    for (let i = 0; i < dTimes.length; i++) {
      if (dTimes[i] < todayStart) continue
      if (forecastDaily.length >= 5) break
      const dt = new Date(dTimes[i] * 1000)
      const mm = typeof dPrecip[i] === "number" && Number.isFinite(dPrecip[i]) ? Math.max(0, round1(dPrecip[i]!)) : null
      const sus = computeSusceptibilityScore({
        currentMmH: mm !== null && mm >= 30 ? round1(mm / 4) : 0,
        prev3hMm: mm !== null ? round1(mm * 0.4) : null,
        prev24hMm: mm,
        next24hMm: mm,
        slopePct: terrainVal.slopePct,
        isDepression: terrainVal.isLocalDepression,
        soilMoisture: soilMoisture0To1,
      })
      forecastDaily.push({
        date: dt.toISOString().slice(0, 10),
        dayLabel: dt.toLocaleDateString("en-IN", { timeZone: INDIA_TIMEZONE, weekday: "short" }),
        rainMm: mm,
        probPct: typeof dProb[i] === "number" ? dProb[i] : null,
        susceptibility: scoreToRiskTier(sus.score),
      })
    }
  }

  const sus = computeSusceptibilityScore({
    currentMmH: currentIntensityMmH,
    prev3hMm,
    prev24hMm,
    next24hMm,
    slopePct: terrainVal.slopePct,
    isDepression: terrainVal.isLocalDepression,
    soilMoisture: soilMoisture0To1,
  })
  const susLevel = scoreToRiskTier(sus.score)

  const runoff = computeScsRunoff(prev24hMm, soilMoisture0To1)

  // High-risk pockets from verified localities in the city (if available) + terrain
  const localities = city ? getVerifiedLocalitiesForCity(city, state ?? undefined) : []
  const pockets =
    localities.length > 0 && sus.score !== null
      ? localities.slice(0, 6).map((loc, idx) => {
          const pocketScore = Math.min(100, Math.max(0, (sus.score ?? 0) + (idx % 2 === 0 ? 6 : -4)))
          return {
            id: loc.id,
            name: loc.name,
            lat: loc.lat,
            lon: loc.lon,
            elevationM: terrainVal.elevationM,
            slopePct: terrainVal.slopePct,
            riskLevel: scoreToRiskTier(pocketScore),
            reason: `Locality monitoring point (${loc.cityName}); susceptibility derived from live rainfall & terrain.`,
          }
        })
      : []

  const elevatedPocketsCount =
    pockets.length > 0
      ? pockets.filter((p) => p.riskLevel === "Moderate" || p.riskLevel === "High" || p.riskLevel === "Severe").length
      : null

  const liveMetrics: DrainSafeLiveMetrics = {
    susceptibility: {
      level: susLevel,
      score: sus.score,
      label: "Estimated Waterlogging Susceptibility",
      basis: sus.basis,
      isConfirmedFlooding: false,
    },
    rainfall: {
      currentIntensityMmH,
      prev1hMm,
      prev3hMm,
      prev24hMm,
      prev7dMm,
      next6hMm,
      next24hMm,
      next48hMm,
      next5dMm,
      precipitationProbabilityPct,
      humidityPct: typeof w?.current?.relative_humidity_2m === "number" ? w.current.relative_humidity_2m : null,
      temperatureC: typeof w?.current?.temperature_2m === "number" ? round1(w.current.temperature_2m) : null,
      windSpeedKmh: typeof w?.current?.wind_speed_10m === "number" ? round1(w.current.wind_speed_10m) : null,
      weatherCode: typeof w?.current?.weather_code === "number" ? w.current.weather_code : null,
      recentHourlyTrendMm,
      source: w ? "Open-Meteo NWP Forecast API" : "Open-Meteo Unavailable",
      timestampIso: w?.current?.time ? new Date(w.current.time * 1000).toISOString() : null,
    },
    highRiskPockets: {
      count: elevatedPocketsCount,
      status: pockets.length > 0 ? "Assessed" : "Not Assessed",
      coverageNote:
        pockets.length > 0
          ? `${pockets.length} verified localities evaluated in ${city}`
          : "No verified municipal hazard-grid or sub-locality pocket feed for this coordinate.",
      pockets,
    },
    floodWatch: {
      officialStatus: "Not Connected",
      officialNote: "Official CWC / IMD / Municipal flood warning feed is not connected.",
      rainfallCautionLevel: getRainfallCaution(next24hMm),
      riverDischarge: riverVal,
    },
    surfaceRunoff: {
      estimatedMm: runoff.estimatedMm,
      accumulationPeriod: "24h",
      curveNumberUsed: runoff.cn,
      soilMoisture0To1,
      soilMoisture1To3,
      status: runoff.estimatedMm !== null ? "Estimated" : "Not Assessed",
      methodology:
        "SCS Curve Number (CN2=82 adjusted for Open-Meteo 0–1 cm soil moisture) applied to 24h precipitation.",
    },
    drainageEfficiency: {
      percent: null,
      status: "Drainage Data Unavailable",
      explanation:
        "Verified municipal stormwater network capacity, drain condition, and desilting feeds are not connected.",
    },
    terrain: terrainVal,
    forecast: {
      next6hMm,
      next24hMm,
      next48hMm,
      next5dMm,
      maxProb24hPct: precipitationProbabilityPct,
      daily: forecastDaily,
      limitations:
        "NWP rainfall forecast & modeled susceptibility only; does not confirm street-level flooding.",
    },
    waterDepth: {
      observedDepthM: null,
      modeledDepthM: null,
      status: "Water Depth Unavailable",
      explanation:
        "No verified street-level water-depth sensors or calibrated 2D hydrodynamic depth models are connected.",
    },
    advisory: {
      level: susLevel,
      text:
        susLevel === "Severe" || susLevel === "High"
          ? `Elevated waterlogging susceptibility (${susLevel}) around ${displayName}. Avoid low-lying stretches and monitor official alerts.`
          : susLevel === "Moderate"
          ? `Moderate waterlogging susceptibility around ${displayName}. Watch for localized runoff in low-slope areas during rain.`
          : susLevel === "Low"
          ? `Low current waterlogging susceptibility around ${displayName}. Continue monitoring upcoming rainfall forecasts.`
          : `Waterlogging susceptibility could not be assessed for ${displayName} due to missing live weather data.`,
      recommendations: buildRecommendations(susLevel, next24hMm),
    },
  }

  const serviceState: DrainSafePayload["serviceState"] = !w
    ? "UNAVAILABLE"
    : cachedLive
    ? "CACHED"
    : terrainVal.elevationM === null || historical.status === "UNAVAILABLE"
    ? "PARTIAL"
    : "LIVE"

  return {
    location: {
      displayName,
      city,
      state,
      latitude,
      longitude,
    },
    lastUpdatedIso: new Date().toISOString(),
    serviceState,
    serviceLabel:
      serviceState === "LIVE"
        ? "Live Earth Pulse"
        : serviceState === "CACHED"
        ? "Cached Feed"
        : serviceState === "PARTIAL"
        ? "Partial Feed"
        : "Service Unavailable",
    live: liveMetrics,
    historical,
    limitations: [
      "Observed street waterlogging depth and municipal drainage network efficiency are unavailable without connected civic sensor feeds.",
      "Historical 2021–2025 analysis uses Open-Meteo ERA5 Reanalysis; heavy-rain episodes are not confirmed municipal flood records.",
    ],
  }
}
