/**
 * Climora — Phase 6.7.1 RainFlow & MonsoonWatch Rainfall Intelligence Service.
 *
 * Strict Data Integrity Rules:
 *   - Missing/unavailable values remain `null` (never coerced to 0).
 *   - Genuine 0 values remain `0`.
 *   - Never double-counts `precipitation` with `rain + showers`.
 *   - Never falls back to Thane when another state/city is selected.
 *   - Uses Open-Meteo `past_days=15&forecast_days=7&timeformat=unixtime`.
 *   - Separates Synthetic 2021–2025 Archive from Open-Meteo Reanalysis.
 */
import { CACHE_TTL_SECONDS, envCache } from "./cache"
import { fetchOfficialProviderJson } from "./http"
import {
  getAllIndiaLocations,
  getIndiaLocationById,
  getLocationsForState,
  getNationalRepresentativeLocations,
  normalizeIndianRegionName,
} from "./india-registry"
import {
  getAllStatesAndUTs,
  getCitiesForScope,
  getVerifiedLocalitiesForCity,
  type RainfallScope,
} from "./rainfall-locations"
import type { EnvironmentalLocation } from "./types"
import {
  getDailyWeatherHistory,
  getMonthlyWeatherHistory,
} from "@/lib/weather/services"

export type { RainfallScope }

const WEATHER_ENDPOINT = "https://api.open-meteo.com/v1/forecast"
const ARCHIVE_ENDPOINT = "https://archive-api.open-meteo.com/v1/archive"
const INDIA_TIMEZONE = "Asia/Kolkata"
const BATCH_CHUNK_SIZE = 20

export type RainfallIntensity =
  | "No Rain"
  | "Light"
  | "Moderate"
  | "Heavy"
  | "Very Heavy"
  | "Extreme"
  | "Unavailable"

export type FloodWatchLevel =
  | "Not Assessed"
  | "Low"
  | "Moderate"
  | "High"
  | "Severe"

export interface RainfallMapPoint {
  id: string
  name: string
  state: string
  district: string | null
  lat: number
  lon: number
  currentMmH: number | null
  prevHourMmH: number | null
  todayAccumMm: number | null
  dailyForecastMm: number | null
  weeklyMm: number | null
  prevWeeklyMm: number | null
  weeklyCoveragePct: number
  humidityPct: number | null
  prevDayHumidityPct: number | null
  cloudCoverPct: number | null
  windSpeedKmh: number | null
  temperatureC: number | null
  weatherCode: number | null
  rainProbabilityPct: number | null
  intensity: RainfallIntensity
  validTimestampIso: string | null
  isMajorCity?: boolean
}

export interface RainfallHourlyPoint {
  unixTime: number
  hourLabel: string
  hour24: number
  mm: number | null
  mmPerHour: number | null
  probabilityPct: number | null
  temperatureC: number | null
  humidityPct: number | null
  windSpeedKmh: number | null
}

export interface RainfallForecastDay {
  date: string
  dayLabel: string
  dateLabel: string
  totalMm: number | null
  maxProbPct: number | null
  tempMaxC: number | null
  tempMinC: number | null
  weatherCode: number | null
  intensity: RainfallIntensity
}

export interface RainfallArchiveYear {
  year: number
  monsoonMm: number | null
  annualMm: number | null
  junMm: number | null
  julMm: number | null
  augMm: number | null
  sepMm: number | null
  peakMonth: string
  peakMonthMm: number | null
  rainyDaysCount: number | null
  heavyRainDaysCount: number | null
  heaviestDayDate: string | null
  heaviestDayMm: number | null
  anomalyVsPrevPct: number | null
}

export interface RainfallRecommendation {
  id: string
  category: "commute" | "flood" | "umbrella" | "drainage"
  title: string
  shortMobileTitle: string
  summary: string
  shortMobileSummary: string
  severity: "low" | "moderate" | "high" | "critical"
  actionSteps: string[]
}

export interface RainfallOverviewPayload {
  scope: RainfallScope
  scopeLabel: string
  selectedState: string | null
  selectedCityId: string | null
  selectedCityName: string | null
  selectedLocalityId: string | null
  selectedLocalityName: string | null
  coordinates: { lat: number; lon: number } | null
  lastUpdatedIso: string
  lastUpdatedIst: string
  providerValidTimeIso: string | null
  serviceState: "LIVE ESTIMATE" | "CACHED" | "PARTIAL" | "UNAVAILABLE"
  serviceLabel: string
  kpis: {
    currentRainMmH: number | null
    deltaVsLastHourMmH: number | null
    todayAccumMm: number | null
    rainProbabilityPct: number | null
    rainProbabilityPeriod: string
    heaviestLocation: {
      name: string | null
      state: string | null
      todayAccumMm: number | null
      currentMmH: number | null
      allDry: boolean
    }
    weeklyAvgMm: number | null
    prevWeeklyAvgMm: number | null
    weeklyDeltaPct: number | null
    weeklyDeltaMm: number | null
    weeklyPartialCoverage: boolean
    rainingCount: number
    totalMonitoredCount: number
    rainingPct: number | null
    floodWatch: {
      level: FloodWatchLevel
      isOfficialWarning: false
      label: string
      districtsUnderWatch: number
      affectedRegions: Array<{
        name: string
        state: string
        todayAccumMm: number
        currentMmH: number
      }>
    }
    humidityAvgPct: number | null
    humidityDeltaPct: number | null
  }
  advisory: {
    active: boolean
    severity: "info" | "moderate" | "high" | "critical"
    heading: string
    message: string
  }
  mapPoints: RainfallMapPoint[]
  hourly24h: RainfallHourlyPoint[]
  forecast5d: RainfallForecastDay[]
  forecast7d: RainfallForecastDay[]
  archive5Year: {
    years: RainfallArchiveYear[]
    fiveYearAvgMonsoonMm: number | null
    fiveYearAvgAnnualMm: number | null
    matchedScopeLabel: string
    sourceType: "SYNTHETIC_ARCHIVE" | "OPEN_METEO_REANALYSIS" | "UNAVAILABLE"
    isSynthetic: boolean
    note: string
  }
  recommendations: RainfallRecommendation[]
  filters: {
    states: string[]
    cities: Array<{ id: string; name: string; state: string; lat: number; lon: number }>
    localities: Array<{ id: string; name: string; cityName: string; stateName: string; lat: number; lon: number }>
  }
}

export function validNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

export function classifyRainfallIntensity(mmPerHour: number | null): RainfallIntensity {
  if (mmPerHour === null) return "Unavailable"
  if (mmPerHour === 0) return "No Rain"
  if (mmPerHour <= 2.5) return "Light"
  if (mmPerHour <= 7.5) return "Moderate"
  if (mmPerHour <= 25) return "Heavy"
  if (mmPerHour <= 50) return "Very Heavy"
  return "Extreme"
}

export function classifyDailyIntensity(dailyMm: number | null): RainfallIntensity {
  if (dailyMm === null) return "Unavailable"
  if (dailyMm === 0) return "No Rain"
  if (dailyMm < 7.5) return "Light"
  if (dailyMm < 20) return "Moderate"
  if (dailyMm < 50) return "Heavy"
  if (dailyMm < 100) return "Very Heavy"
  return "Extreme"
}

function formatIstTime(date: Date): string {
  return date.toLocaleTimeString("en-IN", {
    timeZone: INDIA_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
}

function formatHourLabelIst(unixSec: number): { label: string; hour24: number; dateKey: string } {
  const d = new Date(unixSec * 1000)
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: INDIA_TIMEZONE,
    hour: "numeric",
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0"
  const hour24 = Number(get("hour")) % 24
  const dateKey = `${get("year")}-${get("month")}-${get("day")}`
  const label =
    hour24 === 0 ? "12 AM" : hour24 < 12 ? `${hour24} AM` : hour24 === 12 ? "12 PM" : `${hour24 - 12} PM`
  return { label, hour24, dateKey }
}

function getTodayDateKeyIst(nowMs = Date.now()): string {
  return new Date(nowMs).toLocaleDateString("en-CA", { timeZone: INDIA_TIMEZONE })
}

const MAJOR_CITY_NAMES = new Set([
  "Delhi",
  "New Delhi",
  "Mumbai",
  "Bengaluru",
  "Kolkata",
  "Chennai",
  "Hyderabad",
  "Ahmedabad",
  "Pune",
  "Jaipur",
  "Lucknow",
  "Guwahati",
  "Bhopal",
  "Srinagar",
  "Kochi",
  "Patna",
  "Bhubaneswar",
  "Chandigarh",
  "Thane",
  "Dibrugarh",
])

interface OpenMeteoBatchItem {
  latitude?: number
  longitude?: number
  current?: {
    time?: number
    interval?: number
    rain?: number | null
    showers?: number | null
    precipitation?: number | null
    relative_humidity_2m?: number | null
    temperature_2m?: number | null
    weather_code?: number | null
    cloud_cover?: number | null
    wind_speed_10m?: number | null
    wind_direction_10m?: number | null
    is_day?: number | null
  }
  hourly?: {
    time?: number[]
    rain?: Array<number | null>
    showers?: Array<number | null>
    precipitation?: Array<number | null>
    precipitation_probability?: Array<number | null>
    relative_humidity_2m?: Array<number | null>
    temperature_2m?: Array<number | null>
    weather_code?: Array<number | null>
    cloud_cover?: Array<number | null>
    wind_speed_10m?: Array<number | null>
  }
  daily?: {
    time?: number[]
    rain_sum?: Array<number | null>
    showers_sum?: Array<number | null>
    precipitation_sum?: Array<number | null>
    precipitation_probability_max?: Array<number | null>
    weather_code?: Array<number | null>
    temperature_2m_max?: Array<number | null>
    temperature_2m_min?: Array<number | null>
  }
}

function computeLiquidRain(
  rain: number | null,
  showers: number | null,
  precipitation: number | null
): number | null {
  if (rain !== null && showers !== null) return round1(rain + showers)
  if (rain !== null) return round1(rain)
  if (showers !== null) return round1(showers)
  if (precipitation !== null) return round1(precipitation)
  return null
}

async function fetchOpenMeteoBatch(
  locations: Array<{ latitude: number; longitude: number }>,
  bypassCache: boolean
): Promise<{ items: Array<OpenMeteoBatchItem | null>; fromCache: boolean }> {
  if (locations.length === 0) return { items: [], fromCache: false }

  const results: Array<OpenMeteoBatchItem | null> = []
  let anyFromCache = false

  for (let i = 0; i < locations.length; i += BATCH_CHUNK_SIZE) {
    const chunk = locations.slice(i, i + BATCH_CHUNK_SIZE)
    const lats = chunk.map((l) => l.latitude.toFixed(4)).join(",")
    const lons = chunk.map((l) => l.longitude.toFixed(4)).join(",")

    const params = new URLSearchParams({
      latitude: lats,
      longitude: lons,
      current: [
        "rain",
        "showers",
        "precipitation",
        "relative_humidity_2m",
        "temperature_2m",
        "weather_code",
        "cloud_cover",
        "wind_speed_10m",
        "wind_direction_10m",
        "is_day",
      ].join(","),
      hourly: [
        "rain",
        "showers",
        "precipitation",
        "precipitation_probability",
        "relative_humidity_2m",
        "temperature_2m",
        "weather_code",
        "cloud_cover",
        "wind_speed_10m",
      ].join(","),
      daily: [
        "rain_sum",
        "showers_sum",
        "precipitation_sum",
        "precipitation_probability_max",
        "weather_code",
        "temperature_2m_max",
        "temperature_2m_min",
      ].join(","),
      past_days: "15",
      forecast_days: "7",
      timezone: INDIA_TIMEZONE,
      timeformat: "unixtime",
      precipitation_unit: "mm",
      temperature_unit: "celsius",
      wind_speed_unit: "kmh",
    })

    const url = `${WEATHER_ENDPOINT}?${params.toString()}`
    const cacheKey = `rainflow:v2:batch:${lats}:${lons}`

    if (!bypassCache) {
      const cached = envCache.getFresh<Array<OpenMeteoBatchItem | null>>(cacheKey)
      if (cached) {
        anyFromCache = true
        results.push(...cached.value)
        continue
      }
    }

    try {
      const res = await fetchOfficialProviderJson<OpenMeteoBatchItem | OpenMeteoBatchItem[]>(
        url,
        {
          providerKey: "open_meteo_weather",
          timeoutMs: 14_000,
        }
      )
      const arr = Array.isArray(res.data) ? res.data : [res.data]
      envCache.set(cacheKey, arr, CACHE_TTL_SECONDS.currentWeather)
      results.push(...arr)
    } catch {
      const stale = envCache.getStale<Array<OpenMeteoBatchItem | null>>(cacheKey)
      if (stale) {
        anyFromCache = true
        results.push(...stale.value)
      } else {
        for (let j = 0; j < chunk.length; j++) results.push(null)
      }
    }
  }

  return { items: results, fromCache: anyFromCache }
}

function parseLocationWeather(
  loc: {
    id: string
    name: string
    state: string
    district: string | null
    lat: number
    lon: number
    isMajorCity?: boolean
  },
  raw: OpenMeteoBatchItem | null | undefined
): RainfallMapPoint & {
  hourly24h: RainfallHourlyPoint[]
  forecast5d: RainfallForecastDay[]
  forecast7d: RainfallForecastDay[]
} {
  const nowSec = Math.floor(Date.now() / 1000)
  const todayKey = getTodayDateKeyIst()

  if (!raw || !raw.current || !raw.hourly || !raw.daily) {
    return {
      id: loc.id,
      name: loc.name,
      state: loc.state,
      district: loc.district,
      lat: loc.lat,
      lon: loc.lon,
      currentMmH: null,
      prevHourMmH: null,
      todayAccumMm: null,
      dailyForecastMm: null,
      weeklyMm: null,
      prevWeeklyMm: null,
      weeklyCoveragePct: 0,
      humidityPct: null,
      prevDayHumidityPct: null,
      cloudCoverPct: null,
      windSpeedKmh: null,
      temperatureC: null,
      weatherCode: null,
      rainProbabilityPct: null,
      intensity: "Unavailable",
      validTimestampIso: null,
      isMajorCity: loc.isMajorCity,
      hourly24h: [],
      forecast5d: [],
      forecast7d: [],
    }
  }

  const cur = raw.current
  const intervalSec = validNumber(cur.interval) ?? 900
  const curAccum = computeLiquidRain(
    validNumber(cur.rain),
    validNumber(cur.showers),
    validNumber(cur.precipitation)
  )
  const currentMmH =
    curAccum !== null ? round1((curAccum * 3600) / Math.max(60, intervalSec)) : null

  const humidityPct = validNumber(cur.relative_humidity_2m) !== null
    ? Math.round(validNumber(cur.relative_humidity_2m)!)
    : null
  const cloudCoverPct = validNumber(cur.cloud_cover) !== null
    ? Math.round(validNumber(cur.cloud_cover)!)
    : null
  const windSpeedKmh = validNumber(cur.wind_speed_10m) !== null
    ? round1(validNumber(cur.wind_speed_10m)!)
    : null
  const temperatureC = validNumber(cur.temperature_2m) !== null
    ? round1(validNumber(cur.temperature_2m)!)
    : null
  const weatherCode = validNumber(cur.weather_code) !== null
    ? Math.round(validNumber(cur.weather_code)!)
    : null
  const validTimestampIso =
    typeof cur.time === "number" ? new Date(cur.time * 1000).toISOString() : null

  // Hourly arrays (unix timestamps in seconds)
  const hTimes = raw.hourly.time ?? []
  const hRain = raw.hourly.rain ?? []
  const hShowers = raw.hourly.showers ?? []
  const hPrecip = raw.hourly.precipitation ?? []
  const hProb = raw.hourly.precipitation_probability ?? []
  const hHum = raw.hourly.relative_humidity_2m ?? []
  const hTemp = raw.hourly.temperature_2m ?? []
  const hWind = raw.hourly.wind_speed_10m ?? []

  // Completed hourly intervals: timestamp <= nowSec - 3600 (or <= nowSec)
  // Open-Meteo hourly timestamp is start of hour; an hour is completed when t + 3600 <= nowSec
  const completedHours: RainfallHourlyPoint[] = []
  let todayAccumSum = 0
  let todayHourCount = 0

  let weekSum = 0
  let weekValidCount = 0
  let prevWeekSum = 0
  let prevWeekValidCount = 0

  const weekStartSec = nowSec - 168 * 3600
  const prevWeekStartSec = nowSec - 336 * 3600

  let latestCompletedHourRain: number | null = null
  let prevCompletedHourRain: number | null = null
  let prevDayHumidityPct: number | null = null
  let currentRainProb: number | null = null

  for (let i = 0; i < hTimes.length; i++) {
    const t = hTimes[i]
    if (typeof t !== "number") continue

    const liq = computeLiquidRain(
      validNumber(hRain[i]),
      validNumber(hShowers[i]),
      validNumber(hPrecip[i])
    )
    const prob = validNumber(hProb[i])
    const hum = validNumber(hHum[i])
    const temp = validNumber(hTemp[i])
    const wind = validNumber(hWind[i])

    // Upcoming 3-hour max precipitation probability (or current hour)
    if (t >= nowSec - 1800 && t < nowSec + 3 * 3600 && prob !== null) {
      const roundedProb = Math.round(prob)
      if (currentRainProb === null || roundedProb > currentRainProb) {
        currentRainProb = roundedProb
      }
    }

    // Preceding ~24h humidity comparison
    if (t <= nowSec - 24 * 3600 && t + 3600 > nowSec - 24 * 3600 && hum !== null) {
      prevDayHumidityPct = Math.round(hum)
    }

    // Completed hourly intervals up to nowSec
    if (t + 3600 <= nowSec) {
      const { label, hour24, dateKey } = formatHourLabelIst(t)
      const pt: RainfallHourlyPoint = {
        unixTime: t,
        hourLabel: label,
        hour24,
        mm: liq,
        mmPerHour: liq,
        probabilityPct: prob !== null ? Math.round(prob) : null,
        temperatureC: temp !== null ? round1(temp) : null,
        humidityPct: hum !== null ? Math.round(hum) : null,
        windSpeedKmh: wind !== null ? round1(wind) : null,
      }
      completedHours.push(pt)

      if (liq !== null) {
        prevCompletedHourRain = latestCompletedHourRain
        latestCompletedHourRain = liq

        if (dateKey === todayKey) {
          todayAccumSum += liq
          todayHourCount++
        }
        if (t >= weekStartSec) {
          weekSum += liq
          weekValidCount++
        } else if (t >= prevWeekStartSec) {
          prevWeekSum += liq
          prevWeekValidCount++
        }
      }
    }
  }

  // Last 24 completed hours
  const hourly24h = completedHours.slice(-24)

  const todayAccumMm = todayHourCount > 0 ? round1(todayAccumSum) : currentMmH !== null ? 0 : null
  const weeklyCoveragePct = Math.round((weekValidCount / 168) * 100)
  const weeklyMm = weekValidCount > 0 ? round1(weekSum) : null
  const prevWeeklyMm = prevWeekValidCount > 0 ? round1(prevWeekSum) : null

  // Daily forecast starting from today IST
  const dTimes = raw.daily.time ?? []
  const dRain = raw.daily.rain_sum ?? []
  const dShowers = raw.daily.showers_sum ?? []
  const dPrecip = raw.daily.precipitation_sum ?? []
  const dProb = raw.daily.precipitation_probability_max ?? []
  const dCode = raw.daily.weather_code ?? []
  const dMaxT = raw.daily.temperature_2m_max ?? []
  const dMinT = raw.daily.temperature_2m_min ?? []

  const forecastAll: RainfallForecastDay[] = []
  for (let i = 0; i < dTimes.length; i++) {
    const t = dTimes[i]
    if (typeof t !== "number") continue
    const dateObj = new Date(t * 1000)
    const dateKey = dateObj.toLocaleDateString("en-CA", { timeZone: INDIA_TIMEZONE })
    if (dateKey < todayKey) continue

    const totalMm = computeLiquidRain(
      validNumber(dRain[i]),
      validNumber(dShowers[i]),
      validNumber(dPrecip[i])
    )
    const maxProbPct =
      validNumber(dProb[i]) !== null ? Math.round(validNumber(dProb[i])!) : null
    const wCode =
      validNumber(dCode[i]) !== null ? Math.round(validNumber(dCode[i])!) : null
    const tempMaxC =
      validNumber(dMaxT[i]) !== null ? round1(validNumber(dMaxT[i])!) : null
    const tempMinC =
      validNumber(dMinT[i]) !== null ? round1(validNumber(dMinT[i])!) : null

    const isToday = dateKey === todayKey
    const dayLabel = isToday
      ? "Today"
      : dateObj.toLocaleDateString("en-IN", { weekday: "short", timeZone: INDIA_TIMEZONE })
    const dateLabel = dateObj.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: INDIA_TIMEZONE,
    })

    forecastAll.push({
      date: dateKey,
      dayLabel,
      dateLabel,
      totalMm,
      maxProbPct,
      tempMaxC,
      tempMinC,
      weatherCode: wCode,
      intensity: classifyDailyIntensity(totalMm),
    })
  }

  const forecast7d = forecastAll.slice(0, 7)
  const forecast5d = forecastAll.slice(0, 5)

  return {
    id: loc.id,
    name: loc.name,
    state: loc.state,
    district: loc.district,
    lat: loc.lat,
    lon: loc.lon,
    currentMmH,
    prevHourMmH: prevCompletedHourRain,
    todayAccumMm,
    dailyForecastMm: forecast5d[0]?.totalMm ?? null,
    weeklyMm,
    prevWeeklyMm,
    weeklyCoveragePct,
    humidityPct,
    prevDayHumidityPct,
    cloudCoverPct,
    windSpeedKmh,
    temperatureC,
    weatherCode,
    rainProbabilityPct: currentRainProb ?? forecast5d[0]?.maxProbPct ?? null,
    intensity: classifyRainfallIntensity(currentMmH),
    validTimestampIso,
    isMajorCity: loc.isMajorCity,
    hourly24h,
    forecast5d,
    forecast7d,
  }
}

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]

async function fetchOpenMeteoReanalysis5Year(
  lat: number,
  lon: number,
  locationLabel: string
): Promise<RainfallOverviewPayload["archive5Year"] | null> {
  const cacheKey = `rainflow:reanalysis:2021-2025:${lat.toFixed(3)}:${lon.toFixed(3)}`
  const cached = envCache.getFresh<RainfallOverviewPayload["archive5Year"]>(cacheKey)
  if (cached) return cached.value

  try {
    const params = new URLSearchParams({
      latitude: lat.toFixed(4),
      longitude: lon.toFixed(4),
      start_date: "2021-01-01",
      end_date: "2025-12-31",
      daily: "rain_sum,precipitation_sum",
      timezone: INDIA_TIMEZONE,
      precipitation_unit: "mm",
    })
    const res = await fetchOfficialProviderJson<{
      daily?: {
        time?: string[]
        rain_sum?: Array<number | null>
        precipitation_sum?: Array<number | null>
      }
    }>(`${ARCHIVE_ENDPOINT}?${params.toString()}`, {
      providerKey: "open_meteo_archive",
      timeoutMs: 14_000,
    })

    const times = res.data?.daily?.time ?? []
    const rainSums = res.data?.daily?.rain_sum ?? []
    const precipSums = res.data?.daily?.precipitation_sum ?? []
    if (times.length === 0) return null

    const yearsList = [2021, 2022, 2023, 2024, 2025]
    const years: RainfallArchiveYear[] = []

    for (let idx = 0; idx < yearsList.length; idx++) {
      const yr = yearsList[idx]
      let annualSum = 0
      let monsoonSum = 0
      let jun = 0, jul = 0, aug = 0, sep = 0
      let rainyDays = 0
      let heavyDays = 0
      let heaviestDayDate: string | null = null
      let heaviestDayMm: number | null = null
      const byMonth = new Map<number, number>()
      let validDays = 0

      for (let i = 0; i < times.length; i++) {
        const dateStr = times[i]
        if (!dateStr.startsWith(`${yr}-`)) continue
        const m = Number(dateStr.slice(5, 7))
        const val = validNumber(rainSums[i]) ?? validNumber(precipSums[i])
        if (val === null) continue
        validDays++
        annualSum += val
        byMonth.set(m, (byMonth.get(m) ?? 0) + val)
        if (m >= 6 && m <= 9) monsoonSum += val
        if (m === 6) jun += val
        if (m === 7) jul += val
        if (m === 8) aug += val
        if (m === 9) sep += val
        if (val >= 2.5) rainyDays++
        if (val >= 64.5) heavyDays++
        if (heaviestDayMm === null || val > heaviestDayMm) {
          heaviestDayMm = round1(val)
          heaviestDayDate = dateStr
        }
      }

      let peakMonthIdx = 7
      let peakMonthVal = 0
      byMonth.forEach((v, m) => {
        if (v > peakMonthVal) {
          peakMonthVal = v
          peakMonthIdx = m
        }
      })

      const prevMonsoon = idx > 0 ? years[idx - 1].monsoonMm : null
      const anomalyVsPrevPct =
        validDays > 0 && prevMonsoon && prevMonsoon > 0
          ? round1(((monsoonSum - prevMonsoon) / prevMonsoon) * 100)
          : null

      years.push({
        year: yr,
        monsoonMm: validDays > 0 ? round1(monsoonSum) : null,
        annualMm: validDays > 0 ? round1(annualSum) : null,
        junMm: validDays > 0 ? round1(jun) : null,
        julMm: validDays > 0 ? round1(jul) : null,
        augMm: validDays > 0 ? round1(aug) : null,
        sepMm: validDays > 0 ? round1(sep) : null,
        peakMonth: MONTH_NAMES[peakMonthIdx - 1] ?? "Jul",
        peakMonthMm: validDays > 0 ? round1(peakMonthVal) : null,
        rainyDaysCount: validDays > 0 ? rainyDays : null,
        heavyRainDaysCount: validDays > 0 ? heavyDays : null,
        heaviestDayDate,
        heaviestDayMm,
        anomalyVsPrevPct,
      })
    }

    const validMonsoons = years.map((y) => y.monsoonMm).filter((v): v is number => v !== null)
    const validAnnuals = years.map((y) => y.annualMm).filter((v): v is number => v !== null)

    const payload: RainfallOverviewPayload["archive5Year"] = {
      years,
      fiveYearAvgMonsoonMm:
        validMonsoons.length > 0
          ? round1(validMonsoons.reduce((a, b) => a + b, 0) / validMonsoons.length)
          : null,
      fiveYearAvgAnnualMm:
        validAnnuals.length > 0
          ? round1(validAnnuals.reduce((a, b) => a + b, 0) / validAnnuals.length)
          : null,
      matchedScopeLabel: `${locationLabel} · Open-Meteo ERA5 Reanalysis (2021–2025)`,
      sourceType: "OPEN_METEO_REANALYSIS",
      isSynthetic: false,
      note: "Authentic 2021–2025 daily rainfall reanalysis from Open-Meteo Archive API (ERA5).",
    }

    envCache.set(cacheKey, payload, CACHE_TTL_SECONDS.historicalLocal)
    return payload
  } catch {
    return null
  }
}

async function buildArchive5Year(
  scope: RainfallScope,
  selectedState: string | null,
  selectedCityName: string | null,
  focusCoords: { lat: number; lon: number } | null
): Promise<RainfallOverviewPayload["archive5Year"]> {
  // 1. Check if the 20-city synthetic archive has a direct match for the selected scope
  let cityFilter: string | undefined
  let stateFilter: string | undefined
  let matchedScopeLabel = "India (20-City Synthetic Archive)"

  if (scope === "city" || scope === "locality") {
    if (selectedCityName) {
      cityFilter = selectedCityName.toLowerCase().replace(/\s+/g, "-")
    }
  } else if (scope === "state" && selectedState) {
    stateFilter = selectedState
  }

  let monthlyRes =
    scope === "national"
      ? getMonthlyWeatherHistory({ limit: 1200 })
      : getMonthlyWeatherHistory({
          cityId: cityFilter,
          state: stateFilter,
          limit: 1200,
        })

  // If city/state is NOT in the 20-city synthetic archive, fetch authentic Open-Meteo Reanalysis!
  if (monthlyRes.records.length === 0 && focusCoords) {
    const reanalysis = await fetchOpenMeteoReanalysis5Year(
      focusCoords.lat,
      focusCoords.lon,
      selectedCityName ?? selectedState ?? "Selected Location"
    )
    if (reanalysis) return reanalysis
  }

  if (monthlyRes.records.length === 0) {
    return {
      years: [2021, 2022, 2023, 2024, 2025].map((year) => ({
        year,
        monsoonMm: null,
        annualMm: null,
        junMm: null,
        julMm: null,
        augMm: null,
        sepMm: null,
        peakMonth: "—",
        peakMonthMm: null,
        rainyDaysCount: null,
        heavyRainDaysCount: null,
        heaviestDayDate: null,
        heaviestDayMm: null,
        anomalyVsPrevPct: null,
      })),
      fiveYearAvgMonsoonMm: null,
      fiveYearAvgAnnualMm: null,
      matchedScopeLabel: `${selectedCityName ?? selectedState ?? "Location"} · Archive unavailable`,
      sourceType: "UNAVAILABLE",
      isSynthetic: false,
      note: "No historical archive records available for this location.",
    }
  }

  if (cityFilter && monthlyRes.records[0]?.city) {
    matchedScopeLabel =
      scope === "locality"
        ? `Historical reference: ${monthlyRes.records[0].city} (City-level synthetic archive)`
        : `${monthlyRes.records[0].city} (Synthetic Monsoon Archive 2021–2025)`
  } else if (stateFilter && monthlyRes.records[0]?.state) {
    matchedScopeLabel = `${monthlyRes.records[0].state} (Synthetic Monsoon Archive 2021–2025)`
  }

  const dailyRes = getDailyWeatherHistory({
    cityId: cityFilter ? monthlyRes.records[0]?.city_id : undefined,
    state: !cityFilter && stateFilter ? monthlyRes.records[0]?.state : undefined,
    limit: 5000,
  })

  const yearsList = [2021, 2022, 2023, 2024, 2025]
  const years: RainfallArchiveYear[] = []

  for (let i = 0; i < yearsList.length; i++) {
    const yr = yearsList[i]
    const recs = monthlyRes.records.filter((r) => r.year === yr)
    const citiesInYear = new Set(recs.map((r) => r.city_id).filter(Boolean))
    const divisor = Math.max(1, citiesInYear.size)

    const annualSum = recs.reduce((acc, r) => acc + (r.rainfall_total_mm ?? 0), 0) / divisor
    const sumMonth = (m: number) =>
      round1(
        recs
          .filter((r) => r.month === m)
          .reduce((acc, r) => acc + (r.rainfall_total_mm ?? 0), 0) / divisor
      )

    const junMm = sumMonth(6)
    const julMm = sumMonth(7)
    const augMm = sumMonth(8)
    const sepMm = sumMonth(9)
    const monsoonSum = round1(junMm + julMm + augMm + sepMm)

    const byMonth = new Map<number, number>()
    for (const r of recs) {
      if (r.month) {
        byMonth.set(r.month, (byMonth.get(r.month) ?? 0) + (r.rainfall_total_mm ?? 0) / divisor)
      }
    }
    let peakMonthIdx = 7
    let peakMonthVal = 0
    byMonth.forEach((val, m) => {
      if (val > peakMonthVal) {
        peakMonthVal = val
        peakMonthIdx = m
      }
    })

    const dayRecs = dailyRes.records.filter((d) => d.year === yr)
    let heaviestDayDate: string | null = null
    let heaviestDayMm: number | null = null
    let rainyDays = 0
    let heavyDays = 0
    for (const d of dayRecs) {
      const val = d.rainfall_mm ?? 0
      if (val >= 2.5) rainyDays++
      if (val >= 64.5) heavyDays++
      if (heaviestDayMm === null || val > heaviestDayMm) {
        heaviestDayMm = round1(val)
        heaviestDayDate = d.date ?? null
      }
    }

    const prevMonsoon = i > 0 ? years[i - 1].monsoonMm : null
    const anomalyVsPrevPct =
      prevMonsoon && prevMonsoon > 0
        ? round1(((monsoonSum - prevMonsoon) / prevMonsoon) * 100)
        : null

    years.push({
      year: yr,
      monsoonMm: monsoonSum,
      annualMm: round1(annualSum),
      junMm,
      julMm,
      augMm,
      sepMm,
      peakMonth: MONTH_NAMES[peakMonthIdx - 1] ?? "Jul",
      peakMonthMm: round1(peakMonthVal),
      rainyDaysCount: dayRecs.length > 0 ? Math.round(rainyDays / divisor) : null,
      heavyRainDaysCount: dayRecs.length > 0 ? Math.round(heavyDays / divisor) : null,
      heaviestDayDate,
      heaviestDayMm,
      anomalyVsPrevPct,
    })
  }

  return {
    years,
    fiveYearAvgMonsoonMm: round1(
      years.reduce((s, y) => s + (y.monsoonMm ?? 0), 0) / years.length
    ),
    fiveYearAvgAnnualMm: round1(
      years.reduce((s, y) => s + (y.annualMm ?? 0), 0) / years.length
    ),
    matchedScopeLabel,
    sourceType: "SYNTHETIC_ARCHIVE",
    isSynthetic: true,
    note: "Synthetic Monsoon Archive (2021–2025) from Climora's 20-city development dataset (Weather Data.csv). Not historical observations.",
  }
}

function buildRecommendations(
  currentMmH: number | null,
  todayAccumMm: number | null,
  nextDayForecastMm: number | null,
  floodLevel: FloodWatchLevel,
  humidityPct: number | null,
  scopeLabel: string,
  affectedRegions: Array<{ name: string; state: string; todayAccumMm: number; currentMmH: number }>
): RainfallRecommendation[] {
  const cur = currentMmH ?? 0
  const today = todayAccumMm ?? 0
  const nextDay = nextDayForecastMm ?? 0
  const topCities = affectedRegions.slice(0, 3).map((r) => r.name).join(", ") || scopeLabel
  const rainExpected = cur > 0.1 || today >= 1 || nextDay >= 2
  const heavyActive = cur >= 7.5 || today >= 20 || nextDay >= 20

  return [
    {
      id: "commute",
      category: "commute",
      title: "Commuting Advice",
      shortMobileTitle: "Check commute alerts",
      summary: heavyActive
        ? `Heavy rain in ${topCities}. Allow extra travel time and check local traffic advisories.`
        : rainExpected
        ? `Light to moderate showers in ${scopeLabel}. Watch for wet road surfaces.`
        : `Dry conditions in ${scopeLabel}. Standard travel precautions apply; live road status requires local traffic feeds.`,
      shortMobileSummary: heavyActive
        ? "Possible delays due to rain."
        : rainExpected
        ? "Wet roads possible."
        : "Dry conditions reported.",
      severity: cur >= 15 || today >= 35 ? "high" : rainExpected ? "moderate" : "low",
      actionSteps: [
        "Monitor local traffic before departing during active showers.",
        "Avoid low-lying underpasses when hourly rainfall exceeds 15 mm/h.",
      ],
    },
    {
      id: "flood",
      category: "flood",
      title: "Flood Caution",
      shortMobileTitle: "Monitor heavy-rain risk",
      summary:
        affectedRegions.length > 0
          ? `Rainfall caution (${floodLevel}) in ${affectedRegions.length} monitored locations (${topCities}). Consult official IMD/CWC bulletins.`
          : `No heavy-rain thresholds breached in ${scopeLabel}. Official river-gauge flood data is not connected.`,
      shortMobileSummary:
        affectedRegions.length > 0
          ? "Elevated rainfall nearby."
          : "No rainfall caution active.",
      severity:
        floodLevel === "Severe"
          ? "critical"
          : floodLevel === "High"
          ? "high"
          : floodLevel === "Moderate"
          ? "moderate"
          : "low",
      actionSteps: [
        "Official IMD and Central Water Commission (CWC) warnings always take priority.",
        "Avoid riverbanks or low-lying zones if 24h rainfall exceeds 50 mm.",
      ],
    },
    {
      id: "umbrella",
      category: "umbrella",
      title: "Umbrella Advice",
      shortMobileTitle: "Carry an umbrella",
      summary: rainExpected
        ? `Rain expected or active in ${scopeLabel}${humidityPct !== null ? ` (Humidity ${humidityPct}%)` : ""}. Carry an umbrella or rain jacket.`
        : `No rain currently forecast for ${scopeLabel} today. Umbrella not required right now.`,
      shortMobileSummary: rainExpected
        ? "Rain likely in your area."
        : "No rain expected today.",
      severity: rainExpected ? "moderate" : "low",
      actionSteps: [
        rainExpected
          ? "Pack a compact umbrella or waterproof shell."
          : "Clear/dry skies forecast; recheck before evening travel.",
      ],
    },
    {
      id: "drainage",
      category: "drainage",
      title: "Drainage Alerts",
      shortMobileTitle: "Drainage status",
      summary:
        today >= 15 || nextDay >= 15
          ? `Significant surface runoff possible in ${scopeLabel}. Keep storm grates clear and check municipal advisories.`
          : `Low surface runoff expected in ${scopeLabel}. Local street-level drainage sensors are not connected.`,
      shortMobileSummary:
        today >= 15 || nextDay >= 15
          ? "Elevated runoff possible."
          : "Low runoff expected.",
      severity: today >= 25 || nextDay >= 25 ? "high" : today >= 10 ? "moderate" : "low",
      actionSteps: [
        "Keep residential stormwater drains free of debris.",
        "Check municipal alerts before parking in basement or low-lying zones.",
      ],
    },
  ]
}

export async function getRainfallArchiveOnly(params: {
  state?: string | null
  cityId?: string | null
  name?: string | null
}): Promise<{
  archive5Year: RainfallOverviewPayload["archive5Year"]
  selectedState: string | null
  selectedCityId: string | null
  selectedCityName: string | null
  cities: Array<{ id: string; name: string; state: string; lat: number; lon: number }>
}> {
  const allLocations = getAllIndiaLocations()
  const canonicalState = params.state ? normalizeIndianRegionName(params.state) : null

  let cityLoc: EnvironmentalLocation | null = params.cityId
    ? getIndiaLocationById(params.cityId)
    : null

  if (!cityLoc && params.cityId) {
    cityLoc =
      allLocations.find(
        (l) =>
          l.cityName.toLowerCase() === params.cityId!.toLowerCase() ||
          l.locationId.toLowerCase() === params.cityId!.toLowerCase()
      ) ?? null
  }

  if (!cityLoc && params.name) {
    const cleanName = params.name.trim().toLowerCase()
    cityLoc =
      allLocations.find((l) => l.cityName.toLowerCase() === cleanName) ?? null
  }

  // If state is selected and cityLoc belongs to a different state, reset cityLoc
  if (canonicalState && cityLoc && cityLoc.stateName && normalizeIndianRegionName(cityLoc.stateName) !== canonicalState) {
    cityLoc = null
  }

  const effectiveState = canonicalState ?? cityLoc?.stateName ?? null
  const cities = getCitiesForScope(effectiveState)

  if (!cityLoc && effectiveState) {
    const stateLocs = getLocationsForState(effectiveState)
    cityLoc = stateLocs[0] ?? null
  }

  const selectedCityId = cityLoc?.locationId ?? null
  const selectedCityName = cityLoc?.cityName ?? null
  const focusCoords = cityLoc
    ? { lat: cityLoc.latitude, lon: cityLoc.longitude }
    : null

  const scopeForArchive: RainfallScope = cityLoc
    ? "city"
    : effectiveState
    ? "state"
    : "national"

  const archive5Year = await buildArchive5Year(
    scopeForArchive,
    effectiveState,
    selectedCityName,
    focusCoords
  )

  return {
    archive5Year,
    selectedState: effectiveState,
    selectedCityId,
    selectedCityName,
    cities,
  }
}

export async function getRainfallOverview(params: {
  scope?: RainfallScope
  state?: string | null
  cityId?: string | null
  localityId?: string | null
  locality?: string | null
  lat?: string | null
  lon?: string | null
  name?: string | null
  bypassCache?: boolean
  includeArchive?: boolean
}): Promise<RainfallOverviewPayload> {
  const scope: RainfallScope = params.scope ?? "national"
  const bypassCache = Boolean(params.bypassCache)

  const allLocations = getAllIndiaLocations()
  const nationalReps = getNationalRepresentativeLocations()
  const canonicalState = params.state ? normalizeIndianRegionName(params.state) : null

  const parsedLat = params.lat !== null && params.lat !== undefined ? Number(params.lat) : NaN
  const parsedLon = params.lon !== null && params.lon !== undefined ? Number(params.lon) : NaN
  const hasExplicitCoords =
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLon) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLon >= -180 &&
    parsedLon <= 180

  type TargetNode = {
    id: string
    name: string
    state: string
    district: string | null
    lat: number
    lon: number
    isMajorCity?: boolean
  }

  let targetNodes: TargetNode[] = nationalReps.map((l) => ({
    id: l.locationId,
    name: l.cityName,
    state: l.stateName ?? "India",
    district: l.districtName ?? null,
    lat: l.latitude,
    lon: l.longitude,
    isMajorCity: MAJOR_CITY_NAMES.has(l.cityName) || l.isCapital,
  }))

  let scopeLabel = "India (National Overview)"
  let selectedState: string | null = canonicalState
  let selectedCityId: string | null = params.cityId ?? null
  let selectedCityName: string | null = params.name ?? null
  let selectedLocalityId: string | null = params.localityId ?? null
  let selectedLocalityName: string | null = params.locality ?? null
  let focusCoords: { lat: number; lon: number } | null = null

  if (scope === "state") {
    const stateToUse = canonicalState ?? "Assam"
    selectedState = stateToUse
    selectedCityId = null
    selectedCityName = null
    selectedLocalityId = null
    selectedLocalityName = null
    const stateLocs = getLocationsForState(stateToUse)
    targetNodes = stateLocs.map((l) => ({
      id: l.locationId,
      name: l.cityName,
      state: l.stateName ?? stateToUse,
      district: l.districtName ?? null,
      lat: l.latitude,
      lon: l.longitude,
      isMajorCity: true,
    }))
    if (targetNodes.length > 0) {
      focusCoords = { lat: targetNodes[0].lat, lon: targetNodes[0].lon }
    }
    scopeLabel = `${stateToUse} (State Overview)`
  } else if (scope === "city") {
    let cityLoc: EnvironmentalLocation | null = params.cityId
      ? getIndiaLocationById(params.cityId)
      : null

    if (!cityLoc && params.cityId) {
      cityLoc =
        allLocations.find(
          (l) =>
            l.cityName.toLowerCase() === params.cityId!.toLowerCase() ||
            l.locationId.toLowerCase() === params.cityId!.toLowerCase()
        ) ?? null
    }

    if (!cityLoc && hasExplicitCoords) {
      const stateName = canonicalState ?? "India"
      const cityName = params.name?.trim() || "Selected City"
      selectedState = stateName
      selectedCityId = params.cityId || `coord-${parsedLat.toFixed(3)}-${parsedLon.toFixed(3)}`
      selectedCityName = cityName
      focusCoords = { lat: parsedLat, lon: parsedLon }

      const verifiedLocs = getVerifiedLocalitiesForCity(cityName, stateName)
      targetNodes = [
        {
          id: selectedCityId,
          name: cityName,
          state: stateName,
          district: null,
          lat: parsedLat,
          lon: parsedLon,
          isMajorCity: true,
        },
        ...verifiedLocs.map((v) => ({
          id: v.id,
          name: v.name,
          state: v.stateName,
          district: cityName,
          lat: v.lat,
          lon: v.lon,
          isMajorCity: false,
        })),
      ]
      scopeLabel = `${cityName}, ${stateName}`
    } else {
      if (!cityLoc && canonicalState) {
        cityLoc = getLocationsForState(canonicalState)[0] ?? null
      }
      if (!cityLoc) {
        cityLoc = nationalReps[0] ?? allLocations[0]
      }
      selectedState = cityLoc.stateName ?? canonicalState ?? "India"
      selectedCityId = cityLoc.locationId
      selectedCityName = cityLoc.cityName
      selectedLocalityId = null
      selectedLocalityName = null
      focusCoords = { lat: cityLoc.latitude, lon: cityLoc.longitude }

      const verifiedLocs = getVerifiedLocalitiesForCity(cityLoc.cityName, selectedState)
      targetNodes = [
        {
          id: cityLoc.locationId,
          name: cityLoc.cityName,
          state: selectedState,
          district: cityLoc.districtName ?? null,
          lat: cityLoc.latitude,
          lon: cityLoc.longitude,
          isMajorCity: true,
        },
        ...verifiedLocs.map((v) => ({
          id: v.id,
          name: v.name,
          state: v.stateName,
          district: cityLoc!.cityName,
          lat: v.lat,
          lon: v.lon,
          isMajorCity: false,
        })),
      ]
      scopeLabel = `${cityLoc.cityName}, ${selectedState}`
    }
  } else if (scope === "locality") {
    let cityLoc: EnvironmentalLocation | null = params.cityId
      ? getIndiaLocationById(params.cityId)
      : null
    if (!cityLoc && canonicalState) {
      cityLoc = getLocationsForState(canonicalState)[0] ?? null
    }
    const parentCityName = params.name?.trim() || cityLoc?.cityName || "Selected City"
    const parentStateName = cityLoc?.stateName ?? canonicalState ?? "India"
    const verifiedLocs = getVerifiedLocalitiesForCity(parentCityName, parentStateName)

    const matchedLoc =
      verifiedLocs.find(
        (v) =>
          (params.localityId && v.id === params.localityId) ||
          (params.locality && v.name.toLowerCase() === params.locality.toLowerCase())
      ) ?? null

    if (hasExplicitCoords && !matchedLoc) {
      const locName = params.locality?.trim() || params.name?.trim() || "Current Location"
      selectedState = params.state?.trim() ? parentStateName : null
      selectedCityId = cityLoc?.locationId ?? params.cityId ?? null
      selectedCityName = params.name?.trim() || cityLoc?.cityName || locName
      selectedLocalityId = params.localityId ?? `loc-${parsedLat.toFixed(3)}-${parsedLon.toFixed(3)}`
      selectedLocalityName = locName
      focusCoords = { lat: parsedLat, lon: parsedLon }
      targetNodes = [
        {
          id: selectedLocalityId,
          name: locName,
          state: selectedState ?? "Current Location",
          district: selectedCityName,
          lat: parsedLat,
          lon: parsedLon,
          isMajorCity: true,
        },
      ]
      scopeLabel = selectedState && !locName.toLowerCase().includes(selectedState.toLowerCase())
        ? `${locName}, ${selectedState}`
        : locName
    } else if (matchedLoc) {
      selectedState = matchedLoc.stateName
      selectedCityId = cityLoc?.locationId ?? params.cityId ?? null
      selectedCityName = matchedLoc.cityName
      selectedLocalityId = matchedLoc.id
      selectedLocalityName = matchedLoc.name
      focusCoords = { lat: matchedLoc.lat, lon: matchedLoc.lon }
      targetNodes = [
        {
          id: matchedLoc.id,
          name: matchedLoc.name,
          state: matchedLoc.stateName,
          district: matchedLoc.cityName,
          lat: matchedLoc.lat,
          lon: matchedLoc.lon,
          isMajorCity: true,
        },
      ]
      scopeLabel = `${matchedLoc.name}, ${matchedLoc.cityName}`
    } else if (cityLoc) {
      selectedState = parentStateName
      selectedCityId = cityLoc.locationId
      selectedCityName = cityLoc.cityName
      selectedLocalityId = null
      selectedLocalityName = null
      focusCoords = { lat: cityLoc.latitude, lon: cityLoc.longitude }
      targetNodes = [
        {
          id: cityLoc.locationId,
          name: cityLoc.cityName,
          state: parentStateName,
          district: cityLoc.districtName ?? null,
          lat: cityLoc.latitude,
          lon: cityLoc.longitude,
          isMajorCity: true,
        },
      ]
      scopeLabel = `${cityLoc.cityName}, ${parentStateName}`
    }
  }

  const { items: rawItems, fromCache } = await fetchOpenMeteoBatch(
    targetNodes.map((n) => ({ latitude: n.lat, longitude: n.lon })),
    bypassCache
  )

  const parsedPoints = targetNodes.map((node, idx) =>
    parseLocationWeather(node, rawItems[idx])
  )

  const validPoints = parsedPoints.filter((p) => p.currentMmH !== null)
  const focusPoint = parsedPoints[0]

  // Aggregate KPIs using strict valid numbers (no silent zero fallbacks)
  const meanNullable = (vals: Array<number | null>, decimals = 1): number | null => {
    const valid = vals.filter((v): v is number => v !== null)
    if (valid.length === 0) return null
    const avg = valid.reduce((a, b) => a + b, 0) / valid.length
    return decimals === 0 ? Math.round(avg) : round1(avg)
  }

  const isSingleFocus = scope === "city" || scope === "locality"
  const currentRainMmH = isSingleFocus
    ? focusPoint?.currentMmH ?? null
    : meanNullable(parsedPoints.map((p) => p.currentMmH))
  const prevHourMmH = isSingleFocus
    ? focusPoint?.prevHourMmH ?? null
    : meanNullable(parsedPoints.map((p) => p.prevHourMmH))
  const deltaVsLastHourMmH =
    currentRainMmH !== null && prevHourMmH !== null
      ? round1(currentRainMmH - prevHourMmH)
      : null

  const weeklyAvgMm = isSingleFocus
    ? focusPoint?.weeklyMm ?? null
    : meanNullable(parsedPoints.map((p) => p.weeklyMm))
  const prevWeeklyAvgMm = isSingleFocus
    ? focusPoint?.prevWeeklyMm ?? null
    : meanNullable(parsedPoints.map((p) => p.prevWeeklyMm))
  const weeklyDeltaMm =
    weeklyAvgMm !== null && prevWeeklyAvgMm !== null
      ? round1(weeklyAvgMm - prevWeeklyAvgMm)
      : null
  const weeklyDeltaPct =
    weeklyAvgMm !== null && prevWeeklyAvgMm !== null && prevWeeklyAvgMm > 0
      ? Math.round(((weeklyAvgMm - prevWeeklyAvgMm) / prevWeeklyAvgMm) * 100)
      : null
  const weeklyPartialCoverage = isSingleFocus
    ? (focusPoint?.weeklyCoveragePct ?? 0) < 90
    : parsedPoints.some((p) => p.weeklyCoveragePct > 0 && p.weeklyCoveragePct < 90)

  const humidityAvgPct = isSingleFocus
    ? focusPoint?.humidityPct ?? null
    : meanNullable(parsedPoints.map((p) => p.humidityPct), 0)
  const prevHumidityAvgPct = isSingleFocus
    ? focusPoint?.prevDayHumidityPct ?? null
    : meanNullable(parsedPoints.map((p) => p.prevDayHumidityPct), 0)
  const humidityDeltaPct =
    humidityAvgPct !== null && prevHumidityAvgPct !== null
      ? humidityAvgPct - prevHumidityAvgPct
      : null

  // Heaviest Location Today
  const pointsWithToday = parsedPoints.filter((p) => p.todayAccumMm !== null)
  const sortedByToday = [...pointsWithToday].sort(
    (a, b) =>
      (b.todayAccumMm ?? 0) - (a.todayAccumMm ?? 0) ||
      (b.currentMmH ?? 0) - (a.currentMmH ?? 0)
  )
  const topRainPoint = sortedByToday[0] ?? null
  const allDry =
    pointsWithToday.length > 0 &&
    pointsWithToday.every((p) => (p.todayAccumMm ?? 0) === 0 && (p.currentMmH ?? 0) === 0)

  const rainingPoints = validPoints.filter(
    (p) => (p.currentMmH ?? 0) > 0 || (p.todayAccumMm ?? 0) > 0
  )
  const rainingPct =
    validPoints.length > 0
      ? round1((rainingPoints.length / validPoints.length) * 100)
      : null

  const affectedRegions = parsedPoints
    .filter((p) => (p.todayAccumMm ?? 0) >= 15 || (p.currentMmH ?? 0) >= 5)
    .sort((a, b) => (b.todayAccumMm ?? 0) - (a.todayAccumMm ?? 0))
    .map((p) => ({
      name: p.name,
      state: p.state,
      todayAccumMm: p.todayAccumMm ?? 0,
      currentMmH: p.currentMmH ?? 0,
    }))

  const maxToday = topRainPoint?.todayAccumMm ?? 0
  const maxCur = topRainPoint?.currentMmH ?? 0
  let floodLevel: FloodWatchLevel = "Not Assessed"
  if (validPoints.length > 0) {
    if (maxToday >= 80 || maxCur >= 35 || affectedRegions.length >= 10) floodLevel = "Severe"
    else if (maxToday >= 45 || maxCur >= 18 || affectedRegions.length >= 5) floodLevel = "High"
    else if (maxToday >= 15 || maxCur >= 5 || affectedRegions.length >= 1) floodLevel = "Moderate"
    else floodLevel = "Not Assessed"
  }

  // Aggregate 24h hourly (preceding 24 completed hours)
  const refHours = focusPoint?.hourly24h ?? []
  const hourly24h: RainfallHourlyPoint[] = refHours.map((refPt, idx) => {
    if (isSingleFocus) return refPt
    const mm = meanNullable(parsedPoints.map((p) => p.hourly24h[idx]?.mm ?? null))
    const prob = meanNullable(parsedPoints.map((p) => p.hourly24h[idx]?.probabilityPct ?? null), 0)
    const temp = meanNullable(parsedPoints.map((p) => p.hourly24h[idx]?.temperatureC ?? null))
    const hum = meanNullable(parsedPoints.map((p) => p.hourly24h[idx]?.humidityPct ?? null), 0)
    const wind = meanNullable(parsedPoints.map((p) => p.hourly24h[idx]?.windSpeedKmh ?? null))
    return {
      unixTime: refPt.unixTime,
      hourLabel: refPt.hourLabel,
      hour24: refPt.hour24,
      mm,
      mmPerHour: mm,
      probabilityPct: prob,
      temperatureC: temp,
      humidityPct: hum,
      windSpeedKmh: wind,
    }
  })

  // Aggregate 7d & 5d forecast
  const refForecast = focusPoint?.forecast7d ?? []
  const forecast7d: RainfallForecastDay[] = refForecast.map((refDay, idx) => {
    if (isSingleFocus) return refDay
    const totalMm = meanNullable(parsedPoints.map((p) => p.forecast7d[idx]?.totalMm ?? null))
    const maxProbPct = meanNullable(
      parsedPoints.map((p) => p.forecast7d[idx]?.maxProbPct ?? null),
      0
    )
    const tempMaxC = meanNullable(parsedPoints.map((p) => p.forecast7d[idx]?.tempMaxC ?? null))
    const tempMinC = meanNullable(parsedPoints.map((p) => p.forecast7d[idx]?.tempMinC ?? null))
    return {
      date: refDay.date,
      dayLabel: refDay.dayLabel,
      dateLabel: refDay.dateLabel,
      totalMm,
      maxProbPct,
      tempMaxC,
      tempMinC,
      weatherCode: refDay.weatherCode,
      intensity: classifyDailyIntensity(totalMm),
    }
  })
  const forecast5d = forecast7d.slice(0, 5)

  const now = new Date()
  const providerValidTimeIso = focusPoint?.validTimestampIso ?? null
  const todayForecastMm = forecast5d[0]?.totalMm ?? null
  const nextDayForecastMm = forecast5d[1]?.totalMm ?? todayForecastMm

  const advisoryRegion = affectedRegions[0]?.state ?? selectedState ?? "parts of India"
  const advisoryActive = affectedRegions.length > 0 || (currentRainMmH ?? 0) >= 2.5
  const advisory = {
    active: advisoryActive,
    severity:
      floodLevel === "Severe"
        ? ("critical" as const)
        : floodLevel === "High"
        ? ("high" as const)
        : advisoryActive
        ? ("moderate" as const)
        : ("info" as const),
    heading: advisoryActive ? "APP ADVISORY:" : "LIVE STATUS:",
    message:
      validPoints.length === 0
        ? `Unable to reach Open-Meteo weather feed for ${scopeLabel}. Please retry.`
        : advisoryActive
        ? `Elevated rainfall in ${advisoryRegion} (${topRainPoint?.name}: ${topRainPoint?.todayAccumMm ?? 0} mm today). Monitor official IMD warnings.`
        : `Dry/calm rainfall conditions across ${scopeLabel}. Open-Meteo model estimates active — official IMD bulletins take priority.`,
  }

  const archive5Year =
    params.includeArchive === false
      ? {
          years: [],
          fiveYearAvgMonsoonMm: null,
          fiveYearAvgAnnualMm: null,
          matchedScopeLabel: "",
          sourceType: "UNAVAILABLE" as const,
          isSynthetic: false,
          note: "",
        }
      : await buildArchive5Year(
          scope,
          selectedState,
          selectedCityName,
          focusCoords
        )

  const recommendations = buildRecommendations(
    currentRainMmH,
    focusPoint?.todayAccumMm ?? null,
    nextDayForecastMm,
    floodLevel,
    humidityAvgPct,
    scopeLabel,
    affectedRegions
  )

  const citiesForFilter = getCitiesForScope(selectedState)
  const localitiesForFilter = getVerifiedLocalitiesForCity(
    selectedCityName,
    selectedState
  )

  const serviceState: RainfallOverviewPayload["serviceState"] =
    validPoints.length === 0
      ? "UNAVAILABLE"
      : fromCache
      ? "CACHED"
      : validPoints.length < parsedPoints.length
      ? "PARTIAL"
      : "LIVE ESTIMATE"

  const serviceLabel =
    serviceState === "UNAVAILABLE"
      ? "Feed Unavailable"
      : serviceState === "CACHED"
      ? "Cached Estimate"
      : serviceState === "PARTIAL"
      ? "Partial Feed"
      : "Live API"

  const todayAccumAvgMm = isSingleFocus
    ? focusPoint?.todayAccumMm ?? null
    : meanNullable(parsedPoints.map((p) => p.todayAccumMm))
  const rainProbabilityPct = isSingleFocus
    ? focusPoint?.rainProbabilityPct ?? null
    : meanNullable(parsedPoints.map((p) => p.rainProbabilityPct), 0)
  const rainProbabilityPeriod = "Next 3 hours"

  return {
    scope,
    scopeLabel,
    selectedState,
    selectedCityId,
    selectedCityName,
    selectedLocalityId,
    selectedLocalityName,
    coordinates: focusCoords,
    lastUpdatedIso: now.toISOString(),
    lastUpdatedIst: `${formatIstTime(now)} IST`,
    providerValidTimeIso,
    serviceState,
    serviceLabel,
    kpis: {
      currentRainMmH,
      deltaVsLastHourMmH,
      todayAccumMm: todayAccumAvgMm,
      rainProbabilityPct,
      rainProbabilityPeriod,
      heaviestLocation: {
        name: allDry ? null : topRainPoint?.name ?? null,
        state: allDry ? null : topRainPoint?.state ?? null,
        todayAccumMm: allDry ? 0 : topRainPoint?.todayAccumMm ?? null,
        currentMmH: allDry ? 0 : topRainPoint?.currentMmH ?? null,
        allDry,
      },
      weeklyAvgMm,
      prevWeeklyAvgMm,
      weeklyDeltaPct,
      weeklyDeltaMm,
      weeklyPartialCoverage,
      rainingCount: rainingPoints.length,
      totalMonitoredCount: validPoints.length,
      rainingPct,
      floodWatch: {
        level: floodLevel,
        isOfficialWarning: false,
        label:
          floodLevel === "Not Assessed"
            ? "Not assessed · No river-gauge feed"
            : `${affectedRegions.length} locations (Rainfall Caution)`,
        districtsUnderWatch: affectedRegions.length,
        affectedRegions,
      },
      humidityAvgPct,
      humidityDeltaPct,
    },
    advisory,
    mapPoints: parsedPoints.map(
      ({ hourly24h: _h, forecast5d: _f5, forecast7d: _f7, ...rest }) => rest
    ),
    hourly24h,
    forecast5d,
    forecast7d,
    archive5Year,
    recommendations,
    filters: {
      states: getAllStatesAndUTs(),
      cities: citiesForFilter,
      localities: localitiesForFilter,
    },
  }
}
