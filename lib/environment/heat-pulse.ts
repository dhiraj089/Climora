/**
 * Heat Shield India — Phase 6.1.1 India-Wide Heat Pulse Aggregator Service.
 *
 * Orchestrates authentic live environmental services (Open-Meteo Weather &
 * Copernicus CAMS Air Quality) across ALL 28 Indian States and 8 Union
 * Territories using the centralized 36-region India location registry
 * (`lib/environment/india-registry.ts`), completely independent of the
 * 20-city 2021–2025 synthetic historical dataset.
 *
 * STRICT DATA INTEGRITY RULES:
 *   - Never limits National, State, or City live monitoring to the 20-city
 *     synthetic historical registry.
 *   - Never presents sampled representative cities as a continuous nationwide
 *     or state-wide spatial grid average without explicit sampling labels.
 *   - Never labels Open-Meteo 2m air temperature as Land Surface Temperature (LST).
 *   - Never substitutes synthetic 2021–2025 monthly LST/NDVI for live satellite data.
 *   - Never applies Indian CPCB categories to Open-Meteo US AQI values.
 *   - Never uses simple arithmetic averaging of wind direction degrees (uses vector mean).
 *   - Never leaks unrelated national cities into a selected state's hotspots or banner.
 *   - Never fabricates critical zone counts, official IMD alerts, or timestamps.
 */
import { getSatelliteAvailability, readAuthenticCityObservations } from "@/lib/geospatial"
import { CACHE_TTL_SECONDS, envCache } from "./cache"
import { buildHeatStressAssessment } from "./heat-stress"
import { fetchOfficialProviderJson } from "./http"
import {
  ALL_36_INDIA_REGIONS,
  getAllIndiaLocations,
  getLocationsForState,
  getNationalRepresentativeLocations,
  normalizeIndianRegionName,
} from "./india-registry"
import {
  DEFAULT_THANE_LOCATION,
  resolveLocationFromParams,
} from "./locations"
import { describeUsAqiCategory } from "./provenance"
import type {
  DataClassification,
  EnvironmentalLocation,
  GeographicalScope,
  SharedLocationSelection,
} from "./types"
import { finiteNumberOrNull } from "./validation"

const WEATHER_ENDPOINT = "https://api.open-meteo.com/v1/forecast"
const AIR_QUALITY_ENDPOINT = "https://air-quality-api.open-meteo.com/v1/air-quality"
const INDIA_TIMEZONE = "Asia/Kolkata"
const BATCH_CHUNK_SIZE = 25

export type HeatPulseScope = "national" | "state" | "city" | "coordinates"

export type HeatPulseServiceState =
  | "LIVE"
  | "CACHED"
  | "PARTIAL"
  | "STALE"
  | "UNAVAILABLE"

export interface HeatPulseCityReading {
  cityId: string
  city: string
  district: string | null
  state: string
  latitude: number
  longitude: number
  temperatureC: number | null
  deltaVsYesterdayC: number | null
  humidityPct: number | null
  apparentTempC: number | null
  dewPointC: number | null
  heatIndexC: number | null
  heatStressLevel: "Low" | "Moderate" | "High" | "Very High" | "Extreme" | "Unavailable"
  usAqi: number | null
  usAqiCategory: string | null
  pm25: number | null
  pm10: number | null
  rain24hMm: number | null
  windSpeedKmh: number | null
  windDirectionDeg: number | null
  windCompass: string | null
  cloudCoverPct: number | null
  pressureMslHpa: number | null
  weatherCode: number | null
  currentTime: string | null
  hasSyntheticHistory: boolean
}

export interface HeatPulseChartPoint {
  hourLabel: string
  hour24: number
  todayC: number | null
  yesterdayC: number | null
  sevenDayAvgC: number | null
}

export interface HeatPulseAdvisory {
  id: string
  kind: "application_advisory" | "neutral_status" | "unavailable_status"
  severity: "critical" | "high" | "moderate" | "info"
  title: string
  message: string
  locationLabel: string
  metricLabel: string | null
  source: string
  timestamp: string
}

export interface HeatPulsePayload {
  scope: HeatPulseScope
  selection: SharedLocationSelection
  selectedLocationLabel: string
  ecoShieldBadgeLabel: string
  selectedState: string | null
  selectedCity: EnvironmentalLocation | null
  serviceStatus: {
    state: HeatPulseServiceState
    label: string
    lastUpdatedAt: string | null
    weatherOk: boolean
    airQualityOk: boolean
    satelliteConfigured: boolean
    successfulWeatherCount: number
    successfulAirQualityCount: number
    requestedLocationCount: number
    notes: string[]
  }
  coverage: {
    monitoredCityCount: number
    successfulLocationCount: number
    totalRegistryCities: number
    statesCovered: string[]
    representedStatesCount: number
    totalIndianStatesAndUts: number
    isFullNationwideCoverage: false
    samplingMethod: string
    aggregationMethod: string
    coverageNote: string
  }
  kpis: {
    currentTemperature: {
      valueC: number | null
      deltaVsYesterdayC: number | null
      sublabel: string
      source: string
      classification: DataClassification
      timestamp: string | null
    }
    peakLst: {
      valueC: number | null
      deltaC: number | null
      sublabel: string
      acquisitionDate: string | null
      source: string
      classification: DataClassification
      tooltip: string
    }
    humanHeatStress: {
      level: "Low" | "Moderate" | "High" | "Very High" | "Extreme" | "Unavailable"
      metricLabel: string
      metricValueC: number | null
      heatIndexC: number | null
      apparentTempC: number | null
      wetBulbC: number | null
      basis: string
      classification: DataClassification
    }
    aqi: {
      usAqi: number | null
      maxUsAqi: number | null
      category: string | null
      pm25: number | null
      standard: "US_EPA_AQI"
      aggregationMethod: string
      source: string
      classification: DataClassification
    }
    rainfall24h: {
      valueMm: number | null
      maxMm: number | null
      statusText: string
      aggregationMethod: string
      source: string
      classification: DataClassification
    }
    wind: {
      speedKmh: number | null
      directionDeg: number | null
      compass: string | null
      aggregationMethod: string
      source: string
      classification: DataClassification
    }
    ndvi: {
      value: number | null
      sublabel: string
      acquisitionDate: string | null
      source: string
      classification: DataClassification
      tooltip: string
    }
    criticalZones: {
      count: number | null
      monitoredHighStressCities: number
      displayValue: number | null
      isAlternativeMetric: boolean
      sublabel: string
      source: string
      classification: DataClassification
      tooltip: string
    }
  }
  temperatureComparison: {
    heading: string
    metricType: "AIR_TEMPERATURE_2M" | "SATELLITE_LST" | "UNAVAILABLE"
    yAxisLabel: string
    subtitle: string
    satelliteNote: string
    points: HeatPulseChartPoint[]
    todayAvgC: number | null
    yesterdayAvgC: number | null
    sevenDayAvgC: number | null
    peakToday: { hourLabel: string; valueC: number } | null
    peakWindowLabel: string | null
  }
  mapMeta: {
    heading: string
    legendLabel: string
    metricType: "AIR_TEMPERATURE_2M" | "SATELLITE_LST"
    coverageCaption: string
  }
  cityReadings: HeatPulseCityReading[]
  trendingHotspots: {
    heading: string
    metricType: "LIVE_AIR_TEMP_MONITORED_LOCATIONS" | "SATELLITE_LST_HOTSPOTS" | "UNAVAILABLE"
    note: string
    items: Array<{
      rank: number
      cityId: string
      city: string
      district: string | null
      state: string
      latitude: number
      longitude: number
      temperatureC: number
      deltaVsYesterdayC: number | null
      heatStressLevel: string
      timestamp: string | null
    }>
  }
  banner: {
    kind: "application_advisory" | "neutral_status" | "unavailable_status"
    heading: string
    message: string
    sourceNote: string
  }
  advisories: HeatPulseAdvisory[]
  recommendations: {
    heatRiskBadge: {
      visible: boolean
      label: string
      tone: "high" | "moderate" | "low" | "unavailable"
    }
    plannerPriorityBadge: {
      visible: boolean
      label: string
      tone: "immediate" | "elevated" | "routine" | "unavailable"
    }
    peakWindowGuidance: string
    userActions: {
      stayHydrated: string
      limitOutdoor: string
      sunProtection: string
      checkAlerts: string
    }
    plannerActions: {
      activatePlans: string
      deployCooling: string
      protectVulnerable: string
      monitorRespond: string
    }
  }
  availableStates: string[]
  registryCities: Array<{
    cityId: string
    city: string
    state: string
    latitude: number
    longitude: number
    hasSyntheticHistory: boolean
  }>
}

interface RawWeatherLocation {
  current?: {
    time?: string
    temperature_2m?: number
    relative_humidity_2m?: number
    apparent_temperature?: number
    dew_point_2m?: number
    rain?: number
    precipitation?: number
    wind_speed_10m?: number
    wind_direction_10m?: number
    cloud_cover?: number
    pressure_msl?: number
    weather_code?: number
  }
  hourly?: {
    time?: string[]
    temperature_2m?: Array<number | null>
    precipitation?: Array<number | null>
    rain?: Array<number | null>
  }
}

interface RawAirQualityLocation {
  current?: {
    time?: string
    us_aqi?: number
    pm2_5?: number
    pm10?: number
    carbon_monoxide?: number
    nitrogen_dioxide?: number
    sulphur_dioxide?: number
    ozone?: number
  }
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function meanOrNull(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v))
  if (valid.length === 0) return null
  return valid.reduce((a, b) => a + b, 0) / valid.length
}

function medianOrNull(values: Array<number | null | undefined>): number | null {
  const valid = values
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
    .sort((a, b) => a - b)
  if (valid.length === 0) return null
  const mid = Math.floor(valid.length / 2)
  return valid.length % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2
}

function maxOrNull(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v))
  if (valid.length === 0) return null
  return Math.max(...valid)
}

/**
 * Computes vector-mean circular wind direction in degrees [0, 360).
 * Avoids invalid arithmetic averaging of directional degrees (e.g., 350° & 10° -> 0°, not 180°).
 */
export function vectorMeanWindDirectionDeg(
  samples: Array<{ speedKmh: number | null; directionDeg: number | null }>
): number | null {
  let sumSin = 0
  let sumCos = 0
  let count = 0
  for (const s of samples) {
    if (s.directionDeg === null || !Number.isFinite(s.directionDeg)) continue
    const weight = s.speedKmh !== null && Number.isFinite(s.speedKmh) && s.speedKmh > 0 ? s.speedKmh : 1
    const rad = (s.directionDeg * Math.PI) / 180
    sumSin += Math.sin(rad) * weight
    sumCos += Math.cos(rad) * weight
    count++
  }
  if (count === 0) return null
  if (Math.abs(sumSin) < 1e-6 && Math.abs(sumCos) < 1e-6) return null
  const deg = (Math.atan2(sumSin, sumCos) * 180) / Math.PI
  return Math.round(((deg % 360) + 360) % 360)
}

export function degToCompass(deg: number | null): string | null {
  if (deg === null || !Number.isFinite(deg)) return null
  const dirs = [
    "N",
    "NNE",
    "NE",
    "ENE",
    "E",
    "ESE",
    "SE",
    "SSE",
    "S",
    "SSW",
    "SW",
    "WSW",
    "W",
    "WNW",
    "NW",
    "NNW",
  ]
  const idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16
  return dirs[idx] ?? null
}

function formatHour12(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24
  const suffix = h >= 12 ? "pm" : "am"
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${String(h12).padStart(2, "0")}:00 ${suffix}`
}

function formatShortHour(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24
  const suffix = h >= 12 ? "PM" : "AM"
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12} ${suffix}`
}

function getIstDateStrings(): {
  todayDate: string
  yesterdayDate: string
  currentHourStr: string
} {
  const now = new Date()
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  })
  const parts = fmt.formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00"
  const todayDate = `${get("year")}-${get("month")}-${get("day")}`
  const hourNum = Number(get("hour")) % 24
  const currentHourStr = `${todayDate}T${String(hourNum).padStart(2, "0")}:00`

  const yest = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const yParts = fmt.formatToParts(yest)
  const yGet = (t: string) => yParts.find((p) => p.type === t)?.value ?? "00"
  const yesterdayDate = `${yGet("year")}-${yGet("month")}-${yGet("day")}`

  return { todayDate, yesterdayDate, currentHourStr }
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }
  return chunks
}

async function fetchWeatherChunk(
  locations: EnvironmentalLocation[],
  bypassCache: boolean
): Promise<{
  ok: boolean
  fromCache: boolean
  stale: boolean
  items: Array<RawWeatherLocation | null>
  fetchedAt: string | null
}> {
  const keyCoords = locations
    .map((l) => `${l.latitude.toFixed(3)},${l.longitude.toFixed(3)}`)
    .join("|")
  const cacheKey = `heat-pulse:v2:weather:${keyCoords}`

  if (!bypassCache) {
    const fresh = envCache.getFresh<{ items: Array<RawWeatherLocation | null>; fetchedAt: string }>(
      cacheKey
    )
    if (fresh) {
      return {
        ok: true,
        fromCache: true,
        stale: false,
        items: fresh.value.items,
        fetchedAt: fresh.value.fetchedAt,
      }
    }
  }

  try {
    const url = new URL(WEATHER_ENDPOINT)
    url.searchParams.set("latitude", locations.map((l) => l.latitude.toFixed(4)).join(","))
    url.searchParams.set("longitude", locations.map((l) => l.longitude.toFixed(4)).join(","))
    url.searchParams.set(
      "current",
      "temperature_2m,relative_humidity_2m,apparent_temperature,dew_point_2m,rain,precipitation,wind_speed_10m,wind_direction_10m,cloud_cover,pressure_msl,weather_code"
    )
    url.searchParams.set("hourly", "temperature_2m,precipitation,rain")
    url.searchParams.set("past_days", "7")
    url.searchParams.set("forecast_days", "2")
    url.searchParams.set("timezone", INDIA_TIMEZONE)
    url.searchParams.set("temperature_unit", "celsius")
    url.searchParams.set("wind_speed_unit", "kmh")
    url.searchParams.set("precipitation_unit", "mm")

    const bundle = await envCache.dedupe(cacheKey, async () => {
      const { data } = await fetchOfficialProviderJson<RawWeatherLocation | RawWeatherLocation[]>(
        url.toString(),
        { providerKey: "open_meteo_weather", timeoutMs: 12000, maxRetries: 2 }
      )
      const items = Array.isArray(data) ? data : [data]
      return { items, fetchedAt: new Date().toISOString() }
    })

    envCache.set(cacheKey, bundle, CACHE_TTL_SECONDS.currentWeather)
    return {
      ok: true,
      fromCache: false,
      stale: false,
      items: bundle.items,
      fetchedAt: bundle.fetchedAt,
    }
  } catch {
    const stale = envCache.getStale<{ items: Array<RawWeatherLocation | null>; fetchedAt: string }>(
      cacheKey
    )
    if (stale) {
      return {
        ok: true,
        fromCache: true,
        stale: true,
        items: stale.value.items,
        fetchedAt: stale.value.fetchedAt,
      }
    }
    return {
      ok: false,
      fromCache: false,
      stale: false,
      items: locations.map(() => null),
      fetchedAt: null,
    }
  }
}

/**
 * Fetches batched live weather + 7-day past hourly temperatures & preceding 24h rain
 * using chunked coordinate batching with controlled concurrency and partial-failure resilience.
 */
async function fetchBatchedWeather(
  locations: EnvironmentalLocation[],
  bypassCache: boolean
): Promise<{
  ok: boolean
  partial: boolean
  fromCache: boolean
  stale: boolean
  items: Array<RawWeatherLocation | null>
  fetchedAt: string | null
}> {
  if (locations.length === 0) {
    return { ok: false, partial: false, fromCache: false, stale: false, items: [], fetchedAt: null }
  }

  const chunks = chunkArray(locations, BATCH_CHUNK_SIZE)
  const results = await Promise.all(chunks.map((c) => fetchWeatherChunk(c, bypassCache)))

  const items = results.flatMap((r) => r.items)
  const okCount = results.filter((r) => r.ok).length
  const fetchedAt = results.find((r) => r.fetchedAt)?.fetchedAt ?? null

  return {
    ok: okCount > 0,
    partial: okCount > 0 && okCount < results.length,
    fromCache: results.every((r) => r.fromCache),
    stale: results.some((r) => r.stale),
    items,
    fetchedAt,
  }
}

async function fetchAirQualityChunk(
  locations: EnvironmentalLocation[],
  bypassCache: boolean
): Promise<{
  ok: boolean
  fromCache: boolean
  stale: boolean
  items: Array<RawAirQualityLocation | null>
  fetchedAt: string | null
}> {
  const keyCoords = locations
    .map((l) => `${l.latitude.toFixed(3)},${l.longitude.toFixed(3)}`)
    .join("|")
  const cacheKey = `heat-pulse:v2:aqi:${keyCoords}`

  if (!bypassCache) {
    const fresh = envCache.getFresh<{
      items: Array<RawAirQualityLocation | null>
      fetchedAt: string
    }>(cacheKey)
    if (fresh) {
      return {
        ok: true,
        fromCache: true,
        stale: false,
        items: fresh.value.items,
        fetchedAt: fresh.value.fetchedAt,
      }
    }
  }

  try {
    const url = new URL(AIR_QUALITY_ENDPOINT)
    url.searchParams.set("latitude", locations.map((l) => l.latitude.toFixed(4)).join(","))
    url.searchParams.set("longitude", locations.map((l) => l.longitude.toFixed(4)).join(","))
    url.searchParams.set(
      "current",
      "us_aqi,pm2_5,pm10,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone"
    )
    url.searchParams.set("timezone", INDIA_TIMEZONE)

    const bundle = await envCache.dedupe(cacheKey, async () => {
      const { data } = await fetchOfficialProviderJson<
        RawAirQualityLocation | RawAirQualityLocation[]
      >(url.toString(), { providerKey: "open_meteo_air_quality", timeoutMs: 12000, maxRetries: 2 })
      const items = Array.isArray(data) ? data : [data]
      return { items, fetchedAt: new Date().toISOString() }
    })

    envCache.set(cacheKey, bundle, CACHE_TTL_SECONDS.airQuality)
    return {
      ok: true,
      fromCache: false,
      stale: false,
      items: bundle.items,
      fetchedAt: bundle.fetchedAt,
    }
  } catch {
    const stale = envCache.getStale<{
      items: Array<RawAirQualityLocation | null>
      fetchedAt: string
    }>(cacheKey)
    if (stale) {
      return {
        ok: true,
        fromCache: true,
        stale: true,
        items: stale.value.items,
        fetchedAt: stale.value.fetchedAt,
      }
    }
    return {
      ok: false,
      fromCache: false,
      stale: false,
      items: locations.map(() => null),
      fetchedAt: null,
    }
  }
}

/**
 * Fetches batched live CAMS Air Quality (US AQI + PM2.5 + PM10 + gases) in chunks.
 */
async function fetchBatchedAirQuality(
  locations: EnvironmentalLocation[],
  bypassCache: boolean
): Promise<{
  ok: boolean
  partial: boolean
  fromCache: boolean
  stale: boolean
  items: Array<RawAirQualityLocation | null>
  fetchedAt: string | null
}> {
  if (locations.length === 0) {
    return { ok: false, partial: false, fromCache: false, stale: false, items: [], fetchedAt: null }
  }

  const chunks = chunkArray(locations, BATCH_CHUNK_SIZE)
  const results = await Promise.all(chunks.map((c) => fetchAirQualityChunk(c, bypassCache)))

  const items = results.flatMap((r) => r.items)
  const okCount = results.filter((r) => r.ok).length
  const fetchedAt = results.find((r) => r.fetchedAt)?.fetchedAt ?? null

  return {
    ok: okCount > 0,
    partial: okCount > 0 && okCount < results.length,
    fromCache: results.every((r) => r.fromCache),
    stale: results.some((r) => r.stale),
    items,
    fetchedAt,
  }
}

function extractCityMetrics(
  loc: EnvironmentalLocation,
  weather: RawWeatherLocation | null,
  aq: RawAirQualityLocation | null,
  ist: { todayDate: string; yesterdayDate: string; currentHourStr: string }
): {
  reading: HeatPulseCityReading
  hourlyByHour: Map<number, { today: number | null; yesterday: number | null; sevenDayVals: number[] }>
} {
  const curr = weather?.current
  const tempC = finiteNumberOrNull(curr?.temperature_2m, 1)
  const humidityPct = finiteNumberOrNull(curr?.relative_humidity_2m, 0)
  const apparentTempC = finiteNumberOrNull(curr?.apparent_temperature, 1)
  const dewPointC = finiteNumberOrNull(curr?.dew_point_2m, 1)
  const windSpeedKmh = finiteNumberOrNull(curr?.wind_speed_10m, 1)
  const windDirectionDeg = finiteNumberOrNull(curr?.wind_direction_10m, 0)
  const cloudCoverPct = finiteNumberOrNull(curr?.cloud_cover, 0)
  const pressureMslHpa = finiteNumberOrNull(curr?.pressure_msl, 1)
  const weatherCode = finiteNumberOrNull(curr?.weather_code, 0)

  const hourlyTimes = weather?.hourly?.time ?? []
  const hourlyTemps = weather?.hourly?.temperature_2m ?? []
  const hourlyPrecip = weather?.hourly?.precipitation ?? weather?.hourly?.rain ?? []

  // Preceding 24-hour accumulated rainfall strictly up to current IST hour (never future forecast)
  let rain24hMm: number | null = null
  const currentIdx = hourlyTimes.findIndex((t) => t === ist.currentHourStr)
  const anchorIdx =
    currentIdx !== -1
      ? currentIdx
      : hourlyTimes.findLastIndex((t) => t <= ist.currentHourStr)

  if (anchorIdx >= 0) {
    const startIdx = Math.max(0, anchorIdx - 23)
    let sum = 0
    let validCount = 0
    for (let i = startIdx; i <= anchorIdx; i++) {
      const p = finiteNumberOrNull(hourlyPrecip[i], 2)
      if (p !== null) {
        sum += Math.max(0, p)
        validCount++
      }
    }
    if (validCount > 0) {
      rain24hMm = round1(sum)
    }
  }

  // Yesterday temperature at the equivalent IST hour
  let deltaVsYesterdayC: number | null = null
  if (tempC !== null && hourlyTimes.length > 0) {
    const curHourSuffix = (curr?.time ?? ist.currentHourStr).slice(11, 13)
    const yestKey = `${ist.yesterdayDate}T${curHourSuffix}:00`
    const yIdx = hourlyTimes.indexOf(yestKey)
    if (yIdx !== -1) {
      const yTemp = finiteNumberOrNull(hourlyTemps[yIdx], 1)
      if (yTemp !== null) {
        deltaVsYesterdayC = round1(tempC - yTemp)
      }
    }
  }

  // Group hourly temperatures for 06:00 -> 22:00 IST (deduplicated per date+hour, no future leakage into 7-day past)
  const hourlyByHour = new Map<
    number,
    { today: number | null; yesterday: number | null; sevenDayVals: number[] }
  >()
  for (let h = 6; h <= 22; h++) {
    hourlyByHour.set(h, { today: null, yesterday: null, sevenDayVals: [] })
  }

  const seenTimestamps = new Set<string>()
  for (let i = 0; i < hourlyTimes.length; i++) {
    const tStr = hourlyTimes[i]
    if (!tStr || seenTimestamps.has(tStr)) continue
    seenTimestamps.add(tStr)

    const val = finiteNumberOrNull(hourlyTemps[i], 1)
    if (val === null) continue
    const datePart = tStr.slice(0, 10)
    const hourNum = Number(tStr.slice(11, 13))
    const bucket = hourlyByHour.get(hourNum)
    if (!bucket) continue

    if (datePart === ist.todayDate) {
      bucket.today = val
    } else if (datePart === ist.yesterdayDate) {
      bucket.yesterday = val
      bucket.sevenDayVals.push(val)
    } else if (datePart < ist.todayDate) {
      bucket.sevenDayVals.push(val)
    }
  }

  const heatStress = buildHeatStressAssessment({
    temperature2m: tempC,
    relativeHumidity2m: humidityPct,
    apparentTemperature: apparentTempC,
  })

  const usAqi = finiteNumberOrNull(aq?.current?.us_aqi, 0)
  const pm25 = finiteNumberOrNull(aq?.current?.pm2_5, 1)
  const pm10 = finiteNumberOrNull(aq?.current?.pm10, 1)

  return {
    reading: {
      cityId: loc.locationId,
      city: loc.cityName,
      district: loc.districtName ?? null,
      state: loc.stateName ?? "India",
      latitude: loc.latitude,
      longitude: loc.longitude,
      temperatureC: tempC,
      deltaVsYesterdayC,
      humidityPct,
      apparentTempC,
      dewPointC,
      heatIndexC: heatStress.heatIndexC.value,
      heatStressLevel: heatStress.environmentalHeatRisk.level,
      usAqi,
      usAqiCategory: usAqi !== null ? describeUsAqiCategory(usAqi) : null,
      pm25,
      pm10,
      rain24hMm,
      windSpeedKmh,
      windDirectionDeg,
      windCompass: degToCompass(windDirectionDeg),
      cloudCoverPct,
      pressureMslHpa,
      weatherCode,
      currentTime: curr?.time ?? null,
      hasSyntheticHistory: Boolean(loc.historicalCityId),
    },
    hourlyByHour,
  }
}

/**
 * Checks whether any authentic GEE satellite observation files exist for the target locations.
 * Never falls back to synthetic historical data.
 */
function aggregateAuthenticSatellite(targetLocations: EnvironmentalLocation[]): {
  peakLstC: number | null
  meanNdvi: number | null
  acquisitionDate: string | null
  source: string | null
  coveredCount: number
} {
  const lstVals: number[] = []
  const ndviVals: number[] = []
  let latestDate: string | null = null
  let coveredCount = 0

  for (const loc of targetLocations) {
    const id = loc.historicalCityId ?? loc.locationId
    const obs = readAuthenticCityObservations(id)
    if (!obs || !Array.isArray(obs.records) || obs.records.length === 0) continue
    const latest = obs.records[obs.records.length - 1]
    const lst = finiteNumberOrNull(latest?.lst_day_mean_c as number, 1)
    const ndvi = finiteNumberOrNull(latest?.ndvi as number, 2)
    if (lst !== null) lstVals.push(lst)
    if (ndvi !== null) ndviVals.push(ndvi)
    if (lst !== null || ndvi !== null) {
      coveredCount++
      const dt = typeof latest?.month === "string" ? latest.month : obs.processed_at
      if (dt && (!latestDate || dt > latestDate)) {
        latestDate = dt
      }
    }
  }

  return {
    peakLstC: maxOrNull(lstVals),
    meanNdvi: meanOrNull(ndviVals) !== null ? Math.round(meanOrNull(ndviVals)! * 100) / 100 : null,
    acquisitionDate: latestDate,
    source: coveredCount > 0 ? "Google Earth Engine (MODIS / Landsat)" : null,
    coveredCount,
  }
}

function buildDynamicRecommendations(params: {
  locationLabel: string
  tempC: number | null
  riskLevel: "Low" | "Moderate" | "High" | "Very High" | "Extreme" | "Unavailable"
  usAqi: number | null
  rain24hMm: number | null
  peakWindowLabel: string | null
}): HeatPulsePayload["recommendations"] {
  const { locationLabel, tempC, riskLevel, usAqi, rain24hMm, peakWindowLabel } = params

  const heatRiskTone: "high" | "moderate" | "low" | "unavailable" =
    riskLevel === "Extreme" || riskLevel === "Very High" || riskLevel === "High"
      ? "high"
      : riskLevel === "Moderate"
      ? "moderate"
      : riskLevel === "Low"
      ? "low"
      : "unavailable"

  const plannerPriorityTone: "immediate" | "elevated" | "routine" | "unavailable" =
    riskLevel === "Extreme" ||
    riskLevel === "Very High" ||
    (usAqi !== null && usAqi > 200) ||
    (rain24hMm !== null && rain24hMm >= 64.5)
      ? "immediate"
      : riskLevel === "High" ||
        (usAqi !== null && usAqi > 150) ||
        (rain24hMm !== null && rain24hMm >= 15.6)
      ? "elevated"
      : riskLevel === "Moderate" || riskLevel === "Low"
      ? "routine"
      : "unavailable"

  const plannerPriorityLabel =
    plannerPriorityTone === "immediate"
      ? "Priority: Immediate"
      : plannerPriorityTone === "elevated"
      ? "Priority: Elevated"
      : plannerPriorityTone === "routine"
      ? "Priority: Routine"
      : "Status: Unavailable"

  const isCold = tempC !== null && tempC < 15
  const isHot = riskLevel === "High" || riskLevel === "Very High" || riskLevel === "Extreme"
  const isPoorAqi = usAqi !== null && usAqi > 150
  const isModerateAqi = usAqi !== null && usAqi > 100 && usAqi <= 150
  const isRainy = rain24hMm !== null && rain24hMm >= 15.6

  const peakWindowGuidance = peakWindowLabel
    ? `Warmest model hours in ${locationLabel}: ${peakWindowLabel} (not a safety guarantee).`
    : `Monitor local weather updates for ${locationLabel}.`

  // Context-aware User Actions (4 items, preserving exact UI slots)
  const stayHydrated = isHot
    ? `Hydrate frequently in ${locationLabel}; use oral rehydration if outdoors`
    : isCold
    ? `Stay hydrated and wear warm layers (${tempC}°C in ${locationLabel})`
    : `Drink water regularly across ${locationLabel}`

  const limitOutdoor = isPoorAqi
    ? `Limit heavy outdoor exertion (US AQI ${usAqi} in ${locationLabel})`
    : isRainy
    ? `Use caution outdoors (${rain24hMm} mm/24h rain in ${locationLabel})`
    : isHot && peakWindowLabel
    ? `Reduce outdoor exertion around ${peakWindowLabel}`
    : isCold
    ? `Standard outdoor precautions; dress for cool air`
    : peakWindowLabel
    ? `Warmest window ${peakWindowLabel}; pace midday activity`
    : "Follow general weather precautions outdoors"

  const sunProtection = isRainy
    ? "Carry rain gear; watch for slippery or waterlogged paths"
    : isPoorAqi || isModerateAqi
    ? `Consider N95 mask outdoors (US AQI ${usAqi}); light sun gear`
    : isCold
    ? "Layered warm clothing and UV protection at altitude"
    : isHot
    ? "Hat, sunscreen, breathable light clothing & shade"
    : "Light clothing, sun protection during midday hours"

  const checkAlerts = `Verify official IMD & CPCB bulletins for ${locationLabel}`

  // Context-aware Planner Actions (4 items, preserving exact UI slots)
  const activatePlans = isHot
    ? `Review heat action readiness across ${locationLabel}`
    : isRainy
    ? `Check stormwater drainage & flood readiness in ${locationLabel}`
    : isPoorAqi
    ? `Review air-quality mitigation & GRAP advisories`
    : `Maintain routine seasonal readiness for ${locationLabel}`

  const deployCooling = isHot
    ? "Prioritize shaded corridors, drinking water & cooling centers"
    : isRainy
    ? "Inspect low-lying road drainage & commuter shelters"
    : "Plan urban shade, green cover & reflective surfaces"

  const protectVulnerable = isHot
    ? "Check elderly, outdoor workers & high-exposure wards"
    : isPoorAqi
    ? "Issue respiratory precautions for schools & elderly care"
    : isCold
    ? "Support night shelters & cold-exposure precautions"
    : "Maintain outreach channels for vulnerable residents"

  const monitorRespond =
    usAqi !== null
      ? `Track live NWP temp & CAMS US AQI (${usAqi}) signals`
      : `Track live Open-Meteo NWP & official IMD updates`

  return {
    heatRiskBadge: {
      visible: riskLevel !== "Unavailable",
      label: `Heat Risk: ${riskLevel}`,
      tone: heatRiskTone,
    },
    plannerPriorityBadge: {
      visible: plannerPriorityTone !== "unavailable",
      label: plannerPriorityLabel,
      tone: plannerPriorityTone,
    },
    peakWindowGuidance,
    userActions: {
      stayHydrated,
      limitOutdoor,
      sunProtection,
      checkAlerts,
    },
    plannerActions: {
      activatePlans,
      deployCooling,
      protectVulnerable,
      monitorRespond,
    },
  }
}

export async function getHeatPulseOverview(params: {
  scope?: HeatPulseScope
  state?: string | null
  cityId?: string | null
  lat?: string | number | null
  lon?: string | number | null
  name?: string | null
  bypassCache?: boolean
}): Promise<HeatPulsePayload> {
  const scope: HeatPulseScope = params.scope ?? "national"
  const bypassCache = Boolean(params.bypassCache)
  const allRegistryLocations = getAllIndiaLocations()
  const availableStates = [...ALL_36_INDIA_REGIONS]

  const registryCities = allRegistryLocations.map((l) => ({
    cityId: l.locationId,
    city: l.cityName,
    state: l.stateName ?? "India",
    latitude: l.latitude,
    longitude: l.longitude,
    hasSyntheticHistory: Boolean(l.historicalCityId),
  }))

  let targetLocations: EnvironmentalLocation[] = []
  let selectedState: string | null = null
  let selectedCity: EnvironmentalLocation | null = null
  let selectedLocationLabel = "India"
  let ecoShieldBadgeLabel = "India Eco-Shield"
  let geoScope: GeographicalScope = "NATIONAL"

  if (scope === "state") {
    geoScope = "STATE"
    const canonicalState =
      normalizeIndianRegionName(params.state) ?? (params.state?.trim() || "Maharashtra")
    selectedState = canonicalState
    targetLocations = getLocationsForState(canonicalState)
    selectedLocationLabel = canonicalState
    ecoShieldBadgeLabel = `${canonicalState} Eco-Shield`
  } else if (scope === "city" || scope === "coordinates") {
    const hasCoords =
      params.lat !== undefined &&
      params.lat !== null &&
      String(params.lat).trim() !== "" &&
      params.lon !== undefined &&
      params.lon !== null &&
      String(params.lon).trim() !== ""
    geoScope = scope === "coordinates" || (hasCoords && !params.cityId) ? "COORDINATES" : "CITY"
    const resolved = resolveLocationFromParams({
      cityId: params.cityId,
      lat: params.lat,
      lon: params.lon,
      name: params.name,
      state: params.state,
    })
    selectedCity = resolved.location ?? DEFAULT_THANE_LOCATION
    selectedState = selectedCity.stateName
    targetLocations = [selectedCity]
    selectedLocationLabel = selectedCity.displayName
    ecoShieldBadgeLabel = `${selectedCity.cityName} Eco-Shield`
  } else {
    geoScope = "NATIONAL"
    targetLocations = getNationalRepresentativeLocations()
    selectedLocationLabel = "India"
    ecoShieldBadgeLabel = "India Eco-Shield"
  }

  // Fetch ONLY the targetLocations required for the selected scope (never unrelated regions)
  const [weatherBatch, aqBatch] = await Promise.all([
    fetchBatchedWeather(targetLocations, bypassCache),
    fetchBatchedAirQuality(targetLocations, bypassCache),
  ])

  const ist = getIstDateStrings()
  const satelliteAvail = getSatelliteAvailability()
  const satelliteConfigured = Boolean(satelliteAvail.authenticSatelliteAvailable)
  const satAgg = satelliteConfigured
    ? aggregateAuthenticSatellite(targetLocations)
    : { peakLstC: null, meanNdvi: null, acquisitionDate: null, source: null, coveredCount: 0 }

  const targetExtracted = targetLocations.map((loc, idx) =>
    extractCityMetrics(loc, weatherBatch.items[idx] ?? null, aqBatch.items[idx] ?? null, ist)
  )
  const targetReadings = targetExtracted.map((e) => e.reading)

  const successfulWeatherCount = targetReadings.filter((r) => r.temperatureC !== null).length
  const successfulAirQualityCount = targetReadings.filter((r) => r.usAqi !== null).length

  // Mathematically appropriate aggregation across valid sampled readings
  const avgTemp = meanOrNull(targetReadings.map((r) => r.temperatureC))
  const avgDeltaYest = meanOrNull(targetReadings.map((r) => r.deltaVsYesterdayC))
  const avgHumidity = meanOrNull(targetReadings.map((r) => r.humidityPct))
  const avgApparent = meanOrNull(targetReadings.map((r) => r.apparentTempC))

  // AQI: exact value for single city; median across sampled locations for state/national (+ max tracked)
  const summaryAqi =
    targetReadings.length === 1
      ? targetReadings[0].usAqi
      : medianOrNull(targetReadings.map((r) => r.usAqi))
  const maxAqi = maxOrNull(targetReadings.map((r) => r.usAqi))
  const avgPm25 = meanOrNull(targetReadings.map((r) => r.pm25))

  // Rainfall (24h): mean of valid preceding-24h accumulations (never summed across unrelated cities)
  const avgRain24h = meanOrNull(targetReadings.map((r) => r.rain24hMm))
  const maxRain24h = maxOrNull(targetReadings.map((r) => r.rain24hMm))

  // Wind: mean speed + vector-mean circular direction
  const avgWindSpeed = meanOrNull(targetReadings.map((r) => r.windSpeedKmh))
  const vectorWindDeg = vectorMeanWindDirectionDeg(
    targetReadings.map((r) => ({
      speedKmh: r.windSpeedKmh,
      directionDeg: r.windDirectionDeg,
    }))
  )
  const primaryWindCompass = degToCompass(vectorWindDeg)

  const aggHeatStress = buildHeatStressAssessment({
    temperature2m: avgTemp !== null ? round1(avgTemp) : null,
    relativeHumidity2m: avgHumidity !== null ? Math.round(avgHumidity) : null,
    apparentTemperature: avgApparent !== null ? round1(avgApparent) : null,
  })

  const roundedTemp = avgTemp !== null ? round1(avgTemp) : null
  const roundedDelta = avgDeltaYest !== null ? round1(avgDeltaYest) : null
  const roundedAqi = summaryAqi !== null ? Math.round(summaryAqi) : null
  const roundedMaxAqi = maxAqi !== null ? Math.round(maxAqi) : null
  const roundedRain = avgRain24h !== null ? round1(avgRain24h) : null
  const roundedMaxRain = maxRain24h !== null ? round1(maxRain24h) : null
  const roundedWind = avgWindSpeed !== null ? round1(avgWindSpeed) : null

  const monitoredHighStressCities = targetReadings.filter(
    (r) =>
      r.heatStressLevel === "High" ||
      r.heatStressLevel === "Very High" ||
      r.heatStressLevel === "Extreme" ||
      (r.temperatureC !== null && r.temperatureC >= 40)
  ).length

  // Build hourly comparison chart points (06:00 am -> 10:00 pm IST) strictly for targetExtracted
  const chartPoints: HeatPulseChartPoint[] = []
  for (let h = 6; h <= 22; h++) {
    const todayVals = targetExtracted.map((e) => e.hourlyByHour.get(h)?.today ?? null)
    const yestVals = targetExtracted.map((e) => e.hourlyByHour.get(h)?.yesterday ?? null)
    const sevenVals = targetExtracted.flatMap((e) => e.hourlyByHour.get(h)?.sevenDayVals ?? [])

    const tMean = meanOrNull(todayVals)
    const yMean = meanOrNull(yestVals)
    const sMean = meanOrNull(sevenVals)

    chartPoints.push({
      hourLabel: formatHour12(h),
      hour24: h,
      todayC: tMean !== null ? round1(tMean) : null,
      yesterdayC: yMean !== null ? round1(yMean) : null,
      sevenDayAvgC: sMean !== null ? round1(sMean) : null,
    })
  }

  const todayAvg = meanOrNull(chartPoints.map((p) => p.todayC))
  const yesterdayAvg = meanOrNull(chartPoints.map((p) => p.yesterdayC))
  const sevenDayAvg = meanOrNull(chartPoints.map((p) => p.sevenDayAvgC))

  let peakToday: { hourLabel: string; valueC: number } | null = null
  for (const pt of chartPoints) {
    if (pt.todayC !== null && (peakToday === null || pt.todayC > peakToday.valueC)) {
      peakToday = { hourLabel: pt.hourLabel, valueC: pt.todayC }
    }
  }

  let peakWindowLabel: string | null = null
  if (peakToday !== null) {
    const threshold = Math.max(peakToday.valueC - 1.5, 28)
    const warmHours = chartPoints.filter((p) => p.todayC !== null && p.todayC >= threshold)
    if (warmHours.length >= 2) {
      peakWindowLabel = `${formatShortHour(warmHours[0].hour24)} – ${formatShortHour(
        warmHours[warmHours.length - 1].hour24
      )}`
    } else if (warmHours.length === 1) {
      peakWindowLabel = `around ${formatShortHour(warmHours[0].hour24)}`
    }
  }

  // Regional ranking: STRICTLY within targetReadings (never leaks unrelated national cities!)
  const sortedWarmest = [...targetReadings]
    .filter((r) => r.temperatureC !== null)
    .sort((a, b) => (b.temperatureC ?? -999) - (a.temperatureC ?? -999))
    .slice(0, 5)

  // Determine service health status
  let serviceState: HeatPulseServiceState = "LIVE"
  let serviceLabel = "Live Earth Pulse"
  const serviceNotes: string[] = []

  if (successfulWeatherCount === 0 && successfulAirQualityCount === 0) {
    serviceState = "UNAVAILABLE"
    serviceLabel = "Data Unavailable"
    serviceNotes.push("Open-Meteo Weather and CAMS Air Quality services are currently unreachable.")
  } else if (
    !weatherBatch.ok ||
    !aqBatch.ok ||
    weatherBatch.partial ||
    aqBatch.partial ||
    successfulWeatherCount < targetLocations.length
  ) {
    serviceState = "PARTIAL"
    serviceLabel = "Partial Coverage"
    if (successfulWeatherCount < targetLocations.length) {
      serviceNotes.push(
        `Weather retrieved for ${successfulWeatherCount}/${targetLocations.length} locations.`
      )
    }
    if (successfulAirQualityCount < targetLocations.length) {
      serviceNotes.push(
        `Air quality retrieved for ${successfulAirQualityCount}/${targetLocations.length} locations.`
      )
    }
  } else if (weatherBatch.stale || aqBatch.stale) {
    serviceState = "STALE"
    serviceLabel = "Stale Data"
    serviceNotes.push("Serving stale cached environmental data because live refresh failed.")
  } else if (weatherBatch.fromCache && aqBatch.fromCache) {
    serviceState = "CACHED"
    serviceLabel = "Live Earth Pulse"
    serviceNotes.push("Serving recent cached Open-Meteo NWP (15m TTL) & CAMS AQI (30m TTL) data.")
  } else {
    serviceState = "LIVE"
    serviceLabel = "Live Earth Pulse"
    serviceNotes.push("Connected to Open-Meteo NWP Weather & Copernicus CAMS Air Quality.")
  }

  if (!satelliteConfigured) {
    serviceNotes.push("Satellite LST & NDVI unavailable (Google Earth Engine not configured).")
  }

  const lastUpdatedAt = weatherBatch.fetchedAt ?? aqBatch.fetchedAt ?? null
  const nowIso = new Date().toISOString()

  // Build honest advisories & top alert banner strictly for the selected scope
  const advisories: HeatPulseAdvisory[] = []
  const hottestLoc = sortedWarmest[0] ?? null

  if (
    aggHeatStress.environmentalHeatRisk.level === "Extreme" ||
    aggHeatStress.environmentalHeatRisk.level === "Very High" ||
    aggHeatStress.environmentalHeatRisk.level === "High"
  ) {
    const hiVal = aggHeatStress.heatIndexC.value ?? aggHeatStress.apparentTemperatureC.value
    advisories.push({
      id: `adv-heat-stress-${scope}-${selectedLocationLabel}`,
      kind: "application_advisory",
      severity:
        aggHeatStress.environmentalHeatRisk.level === "Extreme"
          ? "critical"
          : aggHeatStress.environmentalHeatRisk.level === "Very High"
          ? "high"
          : "moderate",
      title: `Elevated Heat Stress (${aggHeatStress.environmentalHeatRisk.level})`,
      message: `${selectedLocationLabel}: ${
        aggHeatStress.heatIndexC.value !== null ? `NOAA Heat Index ${hiVal}°C` : `Feels Like ${hiVal}°C`
      } based on Open-Meteo NWP. Follow official IMD advisories.`,
      locationLabel: selectedLocationLabel,
      metricLabel: hiVal !== null ? `${hiVal}°C` : null,
      source: "Application Advisory · Open-Meteo NWP",
      timestamp: lastUpdatedAt ?? nowIso,
    })
  }

  if (roundedAqi !== null && roundedAqi > 100) {
    advisories.push({
      id: `adv-aqi-${scope}-${selectedLocationLabel}`,
      kind: "application_advisory",
      severity: roundedAqi > 150 ? "high" : "moderate",
      title: `Elevated Air Pollution (US AQI ${roundedAqi})`,
      message: `${selectedLocationLabel}: Open-Meteo CAMS estimates US AQI ${roundedAqi} (${describeUsAqiCategory(
        roundedAqi
      )}). Consult official CPCB / SAFAR station bulletins.`,
      locationLabel: selectedLocationLabel,
      metricLabel: `US AQI ${roundedAqi}`,
      source: "Application Advisory · Copernicus CAMS",
      timestamp: lastUpdatedAt ?? nowIso,
    })
  }

  if (roundedRain !== null && roundedRain >= 15.6) {
    advisories.push({
      id: `adv-rain-${scope}-${selectedLocationLabel}`,
      kind: "application_advisory",
      severity: roundedRain >= 64.5 ? "critical" : "moderate",
      title: `Notable Rainfall Accumulation (${roundedRain} mm / 24h)`,
      message: `${selectedLocationLabel}: Preceding 24h rainfall estimate is ${roundedRain} mm (Open-Meteo NWP). Monitor official IMD & municipal advisories.`,
      locationLabel: selectedLocationLabel,
      metricLabel: `${roundedRain} mm`,
      source: "Application Advisory · Open-Meteo NWP",
      timestamp: lastUpdatedAt ?? nowIso,
    })
  }

  if (serviceState === "UNAVAILABLE") {
    advisories.push({
      id: "adv-unavailable",
      kind: "unavailable_status",
      severity: "info",
      title: "Live Environmental Services Unavailable",
      message:
        "Unable to reach Open-Meteo weather/air quality feeds. Unavailable data does not imply absence of environmental risk.",
      locationLabel: selectedLocationLabel,
      metricLabel: null,
      source: "Heat Shield System Status",
      timestamp: nowIso,
    })
  }

  let banner: HeatPulsePayload["banner"]
  if (serviceState === "UNAVAILABLE") {
    banner = {
      kind: "unavailable_status",
      heading: "ENVIRONMENTAL STATUS:",
      message:
        "Live weather & air quality feeds are currently unavailable — missing data does not imply absence of environmental risk. Check official IMD/CPCB bulletins.",
      sourceNote: "System status · No official alert feed connected",
    }
  } else if (advisories.length > 0) {
    const top = advisories[0]
    banner = {
      kind: "application_advisory",
      heading: "APP ADVISORY:",
      message: `${top.title} — ${top.message}`,
      sourceNote: `${top.source} · No official IMD/NDMA feed connected`,
    }
  } else {
    const warmestSummary =
      scope === "city" || scope === "coordinates"
        ? `${selectedLocationLabel}: ${roundedTemp !== null ? `${roundedTemp}°C air temp` : "N/A"} (Open-Meteo NWP)`
        : hottestLoc
        ? `Warmest sampled location in ${selectedLocationLabel}: ${hottestLoc.city} (${hottestLoc.temperatureC}°C air temp, Open-Meteo NWP)`
        : `Monitoring ${targetLocations.length} locations in ${selectedLocationLabel} via Open-Meteo NWP & CAMS`
    banner = {
      kind: "neutral_status",
      heading: "MONITORING STATUS:",
      message: `${warmestSummary} · No official IMD/NDMA warning feed connected — verify local official advisories.`,
      sourceNote: "Application status · Open-Meteo NWP & CAMS",
    }
  }

  const recommendations = buildDynamicRecommendations({
    locationLabel: selectedLocationLabel,
    tempC: roundedTemp,
    riskLevel: aggHeatStress.environmentalHeatRisk.level,
    usAqi: roundedAqi,
    rain24hMm: roundedRain,
    peakWindowLabel,
  })

  const scopeCount = targetLocations.length
  const coverageStates = Array.from(new Set(targetLocations.map((l) => l.stateName).filter((s): s is string => Boolean(s))))

  const samplingMethod =
    scope === "city" || scope === "coordinates"
      ? "Single point coordinate (Open-Meteo NWP + CAMS)"
      : scope === "state"
      ? `Sampled representative locations (${successfulWeatherCount}/${scopeCount} active in ${selectedLocationLabel})`
      : `Representative national sample (${successfulWeatherCount}/${scopeCount} locations across ${coverageStates.length}/36 states & UTs)`

  const aggregationMethod =
    scope === "city" || scope === "coordinates"
      ? `Single location (${selectedLocationLabel})`
      : scope === "state"
      ? `Mean across ${successfulWeatherCount} sampled ${successfulWeatherCount === 1 ? "location" : "locations"} in ${selectedLocationLabel} (not a full spatial grid)`
      : `Mean across ${successfulWeatherCount} sampled Indian locations covering ${coverageStates.length}/36 states & UTs (not a continuous spatial grid)`

  const tempSublabel =
    roundedDelta !== null
      ? `${roundedDelta > 0 ? "+" : ""}${roundedDelta}°C vs yesterday`
      : scope === "city" || scope === "coordinates"
      ? "Open-Meteo NWP"
      : `Mean · ${successfulWeatherCount} locs`

  const rainStatusText =
    roundedRain === null
      ? "Unavailable"
      : roundedRain === 0
      ? "No rainfall (24h)"
      : roundedRain >= 64.5
      ? "Heavy (24h NWP)"
      : roundedRain >= 15.6
      ? "Moderate (24h NWP)"
      : "Light (24h NWP)"

  const hasHeatIndex = aggHeatStress.heatIndexC.value !== null
  const stressMetricLabel = hasHeatIndex
    ? `HI ${aggHeatStress.heatIndexC.value}°C`
    : aggHeatStress.apparentTemperatureC.value !== null
    ? `Feels Like ${aggHeatStress.apparentTemperatureC.value}°C`
    : "Data unavailable"

  const stressMetricValueC = hasHeatIndex
    ? aggHeatStress.heatIndexC.value
    : aggHeatStress.apparentTemperatureC.value

  const selection: SharedLocationSelection = {
    scope: geoScope,
    selectedState,
    selectedCity,
    coordinates: selectedCity
      ? { latitude: selectedCity.latitude, longitude: selectedCity.longitude }
      : targetLocations[0]
      ? { latitude: targetLocations[0].latitude, longitude: targetLocations[0].longitude }
      : null,
    monitoringLocationIds: targetLocations.map((l) => l.locationId),
    dataCoverageSummary: samplingMethod,
    timezone: INDIA_TIMEZONE,
    selectedAt: nowIso,
  }

  return {
    scope,
    selection,
    selectedLocationLabel,
    ecoShieldBadgeLabel,
    selectedState,
    selectedCity,
    serviceStatus: {
      state: serviceState,
      label: serviceLabel,
      lastUpdatedAt,
      weatherOk: weatherBatch.ok,
      airQualityOk: aqBatch.ok,
      satelliteConfigured,
      successfulWeatherCount,
      successfulAirQualityCount,
      requestedLocationCount: targetLocations.length,
      notes: serviceNotes,
    },
    coverage: {
      monitoredCityCount: scopeCount,
      successfulLocationCount: successfulWeatherCount,
      totalRegistryCities: allRegistryLocations.length,
      statesCovered: coverageStates,
      representedStatesCount: coverageStates.length,
      totalIndianStatesAndUts: ALL_36_INDIA_REGIONS.length,
      isFullNationwideCoverage: false,
      samplingMethod,
      aggregationMethod,
      coverageNote:
        scope === "city" || scope === "coordinates"
          ? `Live NWP weather & CAMS air quality for ${selectedLocationLabel}.`
          : `Sampled representative monitoring across ${successfulWeatherCount}/${scopeCount} locations (${coverageStates.length}/36 states & UTs); does not represent a continuous spatial grid.`,
    },
    kpis: {
      currentTemperature: {
        valueC: roundedTemp,
        deltaVsYesterdayC: roundedDelta,
        sublabel: tempSublabel,
        source: "Open-Meteo NWP (2m Air Temp)",
        classification: roundedTemp !== null ? "MODEL_ESTIMATED" : "UNAVAILABLE",
        timestamp: lastUpdatedAt,
      },
      peakLst: {
        valueC: satAgg.peakLstC,
        deltaC: null,
        sublabel: satAgg.peakLstC !== null ? `GEE · ${satAgg.acquisitionDate ?? "Recent"}` : "Satellite not configured",
        acquisitionDate: satAgg.acquisitionDate,
        source: satAgg.source ?? "Google Earth Engine (Not configured)",
        classification: satAgg.peakLstC !== null ? "SATELLITE_DERIVED" : "UNAVAILABLE",
        tooltip:
          satAgg.peakLstC !== null
            ? `Maximum valid satellite LST (${satAgg.source}, ${satAgg.acquisitionDate}).`
            : "Satellite access not configured (Google Earth Engine credentials missing). Air temperature and synthetic 2021–2025 monthly data are never substituted for satellite LST.",
      },
      humanHeatStress: {
        level: aggHeatStress.environmentalHeatRisk.level,
        metricLabel: stressMetricLabel,
        metricValueC: stressMetricValueC,
        heatIndexC: aggHeatStress.heatIndexC.value,
        apparentTempC: aggHeatStress.apparentTemperatureC.value,
        wetBulbC: aggHeatStress.wetBulbTemperatureC.value,
        basis: aggHeatStress.environmentalHeatRisk.basis,
        classification:
          aggHeatStress.environmentalHeatRisk.level !== "Unavailable"
            ? "MODEL_ESTIMATED"
            : "UNAVAILABLE",
      },
      aqi: {
        usAqi: roundedAqi,
        maxUsAqi: roundedMaxAqi,
        category: roundedAqi !== null ? describeUsAqiCategory(roundedAqi) : null,
        pm25: avgPm25 !== null ? round1(avgPm25) : null,
        standard: "US_EPA_AQI",
        aggregationMethod:
          targetReadings.length === 1
            ? "Single-location Open-Meteo CAMS US AQI"
            : `Median US AQI across ${successfulAirQualityCount} sampled locations${
                roundedMaxAqi !== null ? ` (Max: ${roundedMaxAqi})` : ""
              }`,
        source: "Open-Meteo CAMS (~40 km model · US AQI)",
        classification: roundedAqi !== null ? "MODEL_ESTIMATED" : "UNAVAILABLE",
      },
      rainfall24h: {
        valueMm: roundedRain,
        maxMm: roundedMaxRain,
        statusText: rainStatusText,
        aggregationMethod:
          targetReadings.length === 1
            ? "Preceding 24h accumulated rainfall"
            : `Mean preceding 24h rainfall across ${successfulWeatherCount} sampled locations${
                roundedMaxRain !== null ? ` (Max: ${roundedMaxRain} mm)` : ""
              }`,
        source: "Open-Meteo NWP (Preceding 24h)",
        classification: roundedRain !== null ? "MODEL_ESTIMATED" : "UNAVAILABLE",
      },
      wind: {
        speedKmh: roundedWind,
        directionDeg: vectorWindDeg,
        compass: primaryWindCompass,
        aggregationMethod:
          targetReadings.length === 1
            ? "10m wind speed & direction"
            : `Mean speed & vector-mean direction across ${successfulWeatherCount} sampled locations`,
        source: "Open-Meteo NWP (10m Wind)",
        classification: roundedWind !== null ? "MODEL_ESTIMATED" : "UNAVAILABLE",
      },
      ndvi: {
        value: satAgg.meanNdvi,
        sublabel: satAgg.meanNdvi !== null ? `GEE · ${satAgg.acquisitionDate ?? "Recent"}` : "Satellite not configured",
        acquisitionDate: satAgg.acquisitionDate,
        source: satAgg.source ?? "Google Earth Engine (Not configured)",
        classification: satAgg.meanNdvi !== null ? "SATELLITE_DERIVED" : "UNAVAILABLE",
        tooltip:
          satAgg.meanNdvi !== null
            ? `Quality-filtered satellite NDVI (${satAgg.source}, ${satAgg.acquisitionDate}).`
            : "Satellite access not configured (Google Earth Engine credentials missing). Synthetic 2021–2025 monthly NDVI is never mixed with live readings.",
      },
      criticalZones: {
        count: null,
        monitoredHighStressCities,
        displayValue: successfulWeatherCount > 0 ? monitoredHighStressCities : null,
        isAlternativeMetric: true,
        sublabel:
          successfulWeatherCount > 0
            ? "High-heat locs (NWP)"
            : "Spatial data unavailable",
        source:
          successfulWeatherCount > 0
            ? "Open-Meteo NWP Alternative (Satellite LST N/A)"
            : "Phase 4 Spatial Grid (Awaiting GEE)",
        classification: successfulWeatherCount > 0 ? "MODEL_ESTIMATED" : "UNAVAILABLE",
        tooltip:
          "Verified satellite critical zones require configured Google Earth Engine LST rasters. Showing alternative NWP count of monitored locations at High/Very High/Extreme heat stress or ≥40°C air temp (not verified satellite critical zones).",
      },
    },
    temperatureComparison: {
      heading: "Air Temperature Comparison",
      metricType: chartPoints.some((p) => p.todayC !== null) ? "AIR_TEMPERATURE_2M" : "UNAVAILABLE",
      yAxisLabel: "Air Temp (°C)",
      subtitle:
        scope === "city" || scope === "coordinates"
          ? `Hourly 2m Air Temperature for ${selectedLocationLabel} (Open-Meteo NWP · Hourly satellite LST unavailable)`
          : `Hourly 2m Air Temperature across ${successfulWeatherCount} sampled ${
              successfulWeatherCount === 1 ? "location" : "locations"
            } in ${selectedLocationLabel} (Open-Meteo NWP · Satellite LST unavailable)`,
      satelliteNote:
        "Satellite LST is not configured and is periodic rather than hourly; displaying authentic Open-Meteo 2m Air Temperature comparison.",
      points: chartPoints,
      todayAvgC: todayAvg !== null ? round1(todayAvg) : null,
      yesterdayAvgC: yesterdayAvg !== null ? round1(yesterdayAvg) : null,
      sevenDayAvgC: sevenDayAvg !== null ? round1(sevenDayAvg) : null,
      peakToday,
      peakWindowLabel,
    },
    mapMeta: {
      heading: "India Air Temperature Map",
      legendLabel: "Air Temp (°C)",
      metricType: "AIR_TEMPERATURE_2M",
      coverageCaption:
        scope === "city" || scope === "coordinates"
          ? `Focused on ${selectedLocationLabel} · Spatial LST N/A`
          : scope === "state"
          ? `${successfulWeatherCount} sampled locs in ${selectedLocationLabel} · Spatial LST N/A`
          : `${successfulWeatherCount} locs (${coverageStates.length}/36 states & UTs) · Spatial LST N/A`,
    },
    cityReadings: targetReadings,
    trendingHotspots: {
      heading: "Warmest Monitored Locations",
      metricType:
        sortedWarmest.length > 0 ? "LIVE_AIR_TEMP_MONITORED_LOCATIONS" : "UNAVAILABLE",
      note:
        scope === "city" || scope === "coordinates"
          ? `Selected location air temperature (Open-Meteo NWP). Sub-city thermal hotspots require satellite LST.`
          : `Warmest sampled locations in ${selectedLocationLabel} by live 2m air temp (Open-Meteo NWP · Satellite LST N/A).`,
      items: sortedWarmest.map((r, idx) => ({
        rank: idx + 1,
        cityId: r.cityId,
        city: r.city,
        district: r.district,
        state: r.state,
        latitude: r.latitude,
        longitude: r.longitude,
        temperatureC: r.temperatureC!,
        deltaVsYesterdayC: r.deltaVsYesterdayC,
        heatStressLevel: r.heatStressLevel,
        timestamp: r.currentTime ?? lastUpdatedAt,
      })),
    },
    banner,
    advisories,
    recommendations,
    availableStates,
    registryCities,
  }
}
