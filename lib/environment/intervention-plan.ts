/**
 * Climora — Phase 7.0 Intervention Plan Server Orchestrator.
 *
 * Reuses all existing Climora environmental engines without duplication:
 * - Current Weather (`getCurrentWeather` -> Open-Meteo NWP)
 * - 48h Forecast & Safe Hours (`getSafeHoursForecast` -> Open-Meteo NWP + CAMS)
 * - Air Quality (`getAirQuality` -> Open-Meteo CAMS)
 * - Historical 2021–2025 Climate (`getHistoricalClimateTimeline` -> Synthetic Archive or ERA5 Reanalysis)
 *
 * Isolates every provider independently so a failure in AQI or historical
 * never breaks live weather preparation.
 */

import { getAirQuality } from "./air-quality"
import { envCache } from "./cache"
import { getWeatherForecast48h } from "./forecast"
import { getHistoricalClimateTimeline } from "./historical-timeline"
import { generateInterventionPlan, isThunderstormCode } from "./intervention-plan-engine"
import type {
  DataSourceStatus,
  EnvironmentalSnapshotInput,
  HistoricalMonthlyClimateInput,
  InterventionPlanPayload,
  RiskSeverity,
  UserProfileId,
} from "./intervention-plan-types"
import { describeUsAqiCategory, describeWmoWeatherCode } from "./provenance"
import { getSafeHoursForecast } from "./safe-hours"
import type { EnvironmentalLocation } from "./types"
import { getCurrentWeather } from "./weather"

const VALID_PROFILES: UserProfileId[] = ["individuals", "commuters", "families", "seniors"]

export function normalizeUserProfile(raw?: string | null): UserProfileId {
  const key = (raw ?? "individuals").trim().toLowerCase() as UserProfileId
  return VALID_PROFILES.includes(key) ? key : "individuals"
}

function getCurrentIstMonth(): number {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      month: "numeric",
    }).formatToParts(new Date())
    const m = Number(parts.find((p) => p.type === "month")?.value)
    if (Number.isInteger(m) && m >= 1 && m <= 12) return m
  } catch {
    // fallback
  }
  return new Date().getMonth() + 1
}

function formatHourShort(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24
  const suffix = h >= 12 ? "PM" : "AM"
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12} ${suffix}`
}

function derivePeakHeatWindow(
  hourly: Array<{ time: string; temperature2m: number | null; apparentTemperature: number | null }>
): string | null {
  if (!hourly || hourly.length === 0) return null
  const next24 = hourly.slice(0, 24)
  let peakVal = -Infinity
  let peakHours: number[] = []

  for (const pt of next24) {
    const eff = pt.apparentTemperature ?? pt.temperature2m
    if (eff === null || !Number.isFinite(eff)) continue
    if (eff > peakVal) peakVal = eff
  }
  if (!Number.isFinite(peakVal) || peakVal < 30) return null

  for (const pt of next24) {
    const eff = pt.apparentTemperature ?? pt.temperature2m
    if (eff === null || !Number.isFinite(eff)) continue
    if (eff >= peakVal - 1.5) {
      const hr = Number(pt.time.slice(11, 13))
      if (Number.isInteger(hr) && !peakHours.includes(hr)) {
        peakHours.push(hr)
      }
    }
  }
  if (peakHours.length === 0) return null
  peakHours.sort((a, b) => a - b)
  const start = peakHours[0]
  const end = Math.min(23, peakHours[peakHours.length - 1] + 1)
  return `${formatHourShort(start)} – ${formatHourShort(end)}`
}

function estimateWaterloggingSusceptibility(
  rainNowMm: number | null,
  rain24hMm: number | null,
  rain48hMm: number | null
): { level: RiskSeverity; summary: string; status: DataSourceStatus } {
  if (rainNowMm === null && rain24hMm === null && rain48hMm === null) {
    return {
      level: "unavailable",
      summary: "Rainfall data unavailable for drainage susceptibility estimate.",
      status: "Unavailable",
    }
  }
  const now = rainNowMm ?? 0
  const r24 = rain24hMm ?? 0
  const r48 = rain48hMm ?? 0

  if (now >= 15 || r24 >= 65 || r48 >= 100) {
    return {
      level: "severe",
      summary: `Heavy cumulative rain signal (${r24.toFixed(1)} mm / 24h) — high urban waterlogging susceptibility.`,
      status: "Forecast",
    }
  }
  if (now >= 7 || r24 >= 30 || r48 >= 55) {
    return {
      level: "high",
      summary: `Elevated rainfall accumulation (${r24.toFixed(1)} mm / 24h) — localized waterlogging possible in low-lying stretches.`,
      status: "Forecast",
    }
  }
  if (now >= 2 || r24 >= 10) {
    return {
      level: "moderate",
      summary: `Moderate rain accumulation (${r24.toFixed(1)} mm / 24h) — minor street pooling possible.`,
      status: "Forecast",
    }
  }
  return {
    level: "low",
    summary: "Low rainfall accumulation — minimal rain-driven waterlogging signal.",
    status: "Forecast",
  }
}

async function fetchHistoricalMonthlySummarySafe(
  location: EnvironmentalLocation
): Promise<{
  monthly: HistoricalMonthlyClimateInput[]
  sourceLabel: DataSourceStatus
  notice: string
}> {
  const histCacheKey = `intervention:hist:${location.historicalCityId ?? `${location.latitude.toFixed(2)},${location.longitude.toFixed(2)}`}`
  const cached = envCache.getFresh<{
    monthly: HistoricalMonthlyClimateInput[]
    sourceLabel: DataSourceStatus
    notice: string
  }>(histCacheKey)
  if (cached) return cached.value

  try {
    // Race with a 4.5s timeout so slow ERA5 calls never freeze the live Intervention Plan
    const timeline = await Promise.race([
      getHistoricalClimateTimeline({ location, year: 2025 }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4500)),
    ])

    if (!timeline) {
      return {
        monthly: [],
        sourceLabel: "Unavailable",
        notice:
          "Historical 2021–2025 climate archive is still loading or temporarily unavailable. General regional seasonal guidance is shown.",
      }
    }

    const isSynthetic = timeline.provenance.isSynthetic
    const sourceLabel: DataSourceStatus = isSynthetic
      ? "Synthetic Archive"
      : "Historical Reanalysis"

    // Aggregate across available 2021–2025 monthly rows in timeline
    const byMonth = new Map<
      number,
      {
        means: number[]
        maxes: number[]
        mins: number[]
        rains: number[]
        hums: number[]
        pm25s: number[]
      }
    >()

    const allRows = timeline.fiveYearMatrix ?? []
    for (const row of allRows) {
      const m = row.month
      if (!byMonth.has(m)) {
        byMonth.set(m, { means: [], maxes: [], mins: [], rains: [], hums: [], pm25s: [] })
      }
      const bucket = byMonth.get(m)!
      if (typeof row.airTempMeanC === "number") bucket.means.push(row.airTempMeanC)
      if (typeof row.airTempMaxMeanC === "number") bucket.maxes.push(row.airTempMaxMeanC)
      if (typeof row.airTempMinMeanC === "number") bucket.mins.push(row.airTempMinMeanC)
      if (typeof row.rainfallTotalMm === "number") bucket.rains.push(row.rainfallTotalMm)
      if (typeof row.humidityMeanPct === "number") bucket.hums.push(row.humidityMeanPct)
      if (typeof row.pm25MeanUgM3 === "number") bucket.pm25s.push(row.pm25MeanUgM3)
    }

    const avg = (arr: number[]) =>
      arr.length > 0 ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null

    const monthly: HistoricalMonthlyClimateInput[] = []
    for (let m = 1; m <= 12; m++) {
      const b = byMonth.get(m)
      if (!b) continue
      monthly.push({
        month: m,
        meanTempC: avg(b.means),
        maxTempC: avg(b.maxes),
        minTempC: avg(b.mins),
        rainfallMm: avg(b.rains),
        humidityPct: avg(b.hums),
        pm25: avg(b.pm25s),
        sourceLabel,
      })
    }

    const result = {
      monthly,
      sourceLabel,
      notice: isSynthetic
        ? `Historical seasonal/monthly climate reference uses the 2021–2025 Synthetic Development Archive for ${location.cityName} (illustrative only; never used for live weather).`
        : `Historical seasonal/monthly climate reference uses 2021–2025 Open-Meteo ECMWF ERA5 Reanalysis for ${location.displayName} (reanalysis, not direct station readings).`,
    }

    envCache.set(histCacheKey, result, 3600)
    return result
  } catch {
    return {
      monthly: [],
      sourceLabel: "Unavailable",
      notice:
        "Historical 2021–2025 climate reference is currently unavailable. General regional seasonal guidance is shown.",
    }
  }
}

export async function buildInterventionPlanResponse(params: {
  location: EnvironmentalLocation
  locationMode: "device_gps" | "selected_location"
  profile?: UserProfileId
  bypassCache?: boolean
  includeHistorical?: boolean
}): Promise<InterventionPlanPayload> {
  const { location, locationMode, bypassCache = false, includeHistorical = true } = params
  const profile = params.profile ?? "individuals"

  const [weatherRes, forecastRes, aqRes, safeHoursRes, histRes] = await Promise.allSettled([
    getCurrentWeather(location, { bypassCache }),
    getWeatherForecast48h(location, 48, { bypassCache }),
    getAirQuality(location, 48, { bypassCache }),
    getSafeHoursForecast(location, { bypassCache }),
    includeHistorical
      ? fetchHistoricalMonthlySummarySafe(location)
      : Promise.resolve({
          monthly: [] as HistoricalMonthlyClimateInput[],
          sourceLabel: "Not Assessed" as DataSourceStatus,
          notice: "Historical context not requested.",
        }),
  ])

  const weatherOk = weatherRes.status === "fulfilled" && weatherRes.value.ok && weatherRes.value.data
  const current = weatherOk ? weatherRes.value.data!.current : null
  const todayDaily = weatherOk ? weatherRes.value.data!.today : null

  const forecastOk = forecastRes.status === "fulfilled" && forecastRes.value.ok && forecastRes.value.data
  const hourly = forecastOk ? forecastRes.value.data!.hourly : []

  const aqOk = aqRes.status === "fulfilled" && aqRes.value.ok && aqRes.value.data
  const aqCurrent = aqOk ? aqRes.value.data!.current : null
  const aqHourly = aqOk ? aqRes.value.data!.hourlyForecast : []

  const safeOk = safeHoursRes.status === "fulfilled" && safeHoursRes.value.ok
  const safePayload = safeOk ? safeHoursRes.value.payload : null

  const histData =
    histRes.status === "fulfilled"
      ? histRes.value
      : {
          monthly: [] as HistoricalMonthlyClimateInput[],
          sourceLabel: "Unavailable" as DataSourceStatus,
          notice: "Historical context unavailable.",
        }

  const next24 = hourly.slice(0, 24)
  const next48 = hourly.slice(0, 48)

  const rainSum24 =
    next24.length > 0
      ? Math.round(next24.reduce((sum, h) => sum + (h.precipitation ?? h.rain ?? 0), 0) * 10) / 10
      : null
  const rainSum48 =
    next48.length > 0
      ? Math.round(next48.reduce((sum, h) => sum + (h.precipitation ?? h.rain ?? 0), 0) * 10) / 10
      : null
  const rainProbMax =
    next24.length > 0
      ? Math.max(
          ...next24
            .map((h) => h.precipitationProbability)
            .filter((v): v is number => v !== null && Number.isFinite(v)),
          0
        )
      : todayDaily?.precipitationProbabilityMax ?? null

  const thunderInForecast = next24.some((h) => isThunderstormCode(h.weatherCode))

  // Evening temp (around 19:00–22:00 in next 24h)
  const eveningPt = next24.find((h) => {
    const hr = Number(h.time.slice(11, 13))
    return hr >= 19 && hr <= 22 && h.temperature2m !== null
  })

  const forecastMaxUsAqi =
    aqHourly.length > 0
      ? Math.max(
          ...aqHourly
            .slice(0, 24)
            .map((a) => a.usAqi)
            .filter((v): v is number => v !== null && Number.isFinite(v)),
          -1
        )
      : -1

  const waterlogging = estimateWaterloggingSusceptibility(
    current?.rain ?? current?.precipitation ?? null,
    rainSum24,
    rainSum48
  )

  const bestWindow = safePayload?.hero?.recommendedWindow ?? null
  const safeWindowLabel = bestWindow?.timeRangeLabel ?? null
  const safeWindowNote = safePayload?.hero?.outlookSentence ?? null

  const weatherStatus: DataSourceStatus = !weatherOk
    ? "Unavailable"
    : weatherRes.value.cache.status === "STALE"
    ? "Stale"
    : weatherRes.value.cache.status === "CACHED"
    ? "Cached"
    : "Current Model Estimate"

  const aqiStatus: DataSourceStatus = !aqOk
    ? "Unavailable"
    : aqRes.value.cache.status === "STALE"
    ? "Stale"
    : aqRes.value.cache.status === "CACHED"
    ? "Cached"
    : "Current Model Estimate"

  const snapshot: EnvironmentalSnapshotInput = {
    locationName: location.displayName,
    city: location.cityName,
    state: location.stateName ?? "India",
    latitude: location.latitude,
    longitude: location.longitude,
    locationMode,
    fetchedAtIso: new Date().toISOString(),
    weatherStatus,
    aqiStatus,
    safeHoursStatus: safeOk ? "Forecast" : "Unavailable",
    waterloggingStatus: waterlogging.status,

    temperatureC: current?.temperature2m ?? null,
    apparentTemperatureC: current?.apparentTemperature ?? null,
    relativeHumidityPct: current?.relativeHumidity2m ?? null,
    precipitationMm: current?.precipitation ?? null,
    rainMm: current?.rain ?? null,
    snowfallCm: null,
    weatherCode: current?.weatherCode ?? null,
    weatherLabel: describeWmoWeatherCode(current?.weatherCode ?? null) ?? "Variable conditions",
    cloudCoverPct: current?.cloudCover ?? null,
    windSpeedKmh: current?.windSpeed10m ?? null,
    windGustsKmh: current?.windGusts10m ?? null,
    uvIndex: current?.uvIndex ?? null,
    visibilityMeters: current?.visibilityMeters ?? null,
    isDay: current?.isDay ?? null,

    forecastMaxTempC: todayDaily?.temperature2mMax ?? null,
    forecastMinTempC: todayDaily?.temperature2mMin ?? null,
    forecastRainProbMaxPct: rainProbMax,
    forecastRainSum24hMm: rainSum24,
    forecastRainSum48hMm: rainSum48,
    forecastEveningTempC: eveningPt?.temperature2m ?? null,
    forecastThunderstormRisk: thunderInForecast,
    forecastPeakHeatWindow: derivePeakHeatWindow(hourly),
    safeOutdoorWindowLabel: safeWindowLabel,
    safeOutdoorWindowNote: safeWindowNote,

    usAqi: aqCurrent?.usAqi ?? null,
    aqiCategory: aqCurrent?.usAqi !== null && aqCurrent?.usAqi !== undefined
      ? describeUsAqiCategory(aqCurrent.usAqi)
      : null,
    pm25: aqCurrent?.pm25 ?? null,
    pm10: aqCurrent?.pm10 ?? null,
    forecastMaxUsAqi: forecastMaxUsAqi >= 0 ? forecastMaxUsAqi : null,

    waterloggingRiskLevel: waterlogging.level,
    waterloggingSummary: waterlogging.summary,
    currentMonth: getCurrentIstMonth(),
  }

  let serviceState: "LIVE" | "PARTIAL" | "CACHED" | "UNAVAILABLE" = "LIVE"
  let serviceLabel = "Live Earth Pulse"
  if (!weatherOk && !aqOk) {
    serviceState = "UNAVAILABLE"
    serviceLabel = "Service Unavailable"
  } else if (!weatherOk || !aqOk) {
    serviceState = "PARTIAL"
    serviceLabel = !aqOk ? "Live Weather (AQI Unavailable)" : "Partial Feed"
  } else if (weatherStatus === "Cached" || weatherStatus === "Stale") {
    serviceState = "CACHED"
    serviceLabel = "Live Earth Pulse"
  }

  const limitations: string[] = [
    "Live weather uses Open-Meteo NWP (~9–25 km grid) and air quality uses Copernicus CAMS (~40 km grid), not direct street-level sensors.",
  ]
  if (!aqOk) {
    limitations.push("Air quality data is currently unavailable; AQI is not assumed to be clean.")
  }

  return generateInterventionPlan({
    snapshot,
    profile,
    monthlyHistory: histData.monthly,
    historicalSourceLabel: histData.sourceLabel,
    historicalNotice: histData.notice,
    serviceState,
    serviceLabel,
    limitations,
  })
}
