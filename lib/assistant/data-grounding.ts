/**
 * Climora Assistant — Read-Only Environmental Data Grounding Engine.
 *
 * Connects all nine Climora sections through existing shared services:
 *   1. Heat Pulse (Open-Meteo current weather + thermal indices)
 *   2. Safe Hours (48h activity suitability windows)
 *   3. Climate Echo (2021–2025 SQLite synthetic archive + Open-Meteo ERA5 reanalysis)
 *   4. Heat Map (spatial indicators & map layers)
 *   5. PureAir (Open-Meteo CAMS AQI + PM2.5, PM10, NO2, O3, CO, SO2)
 *   6. RainFlow (current rainfall, hourly/daily accumulation, monsoon outlook)
 *   7. DrainSafe (waterlogging susceptibility & terrain slope/elevation)
 *   8. Risk Horizon (seasonal heat, winter/cold, rainfall, flood & AQI risks)
 *   9. Intervention Plan (wear, eat/drink, carry, outdoor safety, home care, commute)
 *
 * Performance: Fetches ONLY the domains relevant to the user's question.
 * Grounding: Never fabricates values; cards & attributions come strictly from verified API outputs.
 */

import { getAirQuality } from "@/lib/environment/air-quality"
import { CACHE_TTL_SECONDS, coordinateCacheKey, envCache } from "@/lib/environment/cache"
import { getDrainSafePayload } from "@/lib/environment/drainsafe"
import { getWeatherForecast48h } from "@/lib/environment/forecast"
import { getEnvironmentalIntelligenceMapData } from "@/lib/environment/heat-map-service"
import { getHistoricalClimateTimeline } from "@/lib/environment/historical-timeline"
import type { HistoricalArchiveYear } from "@/lib/environment/historical-timeline-types"
import { fetchOfficialProviderJson } from "@/lib/environment/http"
import { buildInterventionPlanResponse } from "@/lib/environment/intervention-plan"
import { describeUsAqiCategory, describeWmoWeatherCode } from "@/lib/environment/provenance"
import { getRainfallOverview } from "@/lib/environment/rainfall"
import { getRiskHorizonPayload } from "@/lib/environment/risk-horizon"
import { getSafeHoursForecast } from "@/lib/environment/safe-hours"
import type { EnvironmentalLocation } from "@/lib/environment/types"
import { getCurrentWeather } from "@/lib/environment/weather"
import type { ParsedAssistantIntent } from "./intent-and-location"
import type {
  AssistantCard,
  AssistantSectionLink,
  AssistantSourceAttribution,
  ResolvedAssistantLocation,
} from "./types"

export interface GroundingBundle {
  location: ResolvedAssistantLocation
  fetchedAtIst: string
  fetchedAtIso: string
  context: Record<string, unknown>
  cards: AssistantCard[]
  sources: AssistantSourceAttribution[]
  sectionLinks: AssistantSectionLink[]
  warnings: string[]
}

interface DailyForecast7DayItem {
  date: string
  tempMaxC: number | null
  tempMinC: number | null
  precipitationSumMm: number | null
  precipitationProbabilityMaxPct: number | null
  weatherDescription: string | null
  uvIndexMax: number | null
  windSpeedMaxKmh: number | null
}

async function fetch7DayDailyForecast(
  location: EnvironmentalLocation
): Promise<{
  ok: boolean
  days: DailyForecast7DayItem[]
  fetchedAt: string
}> {
  const fetchedAt = new Date().toISOString()
  const cacheKey = coordinateCacheKey("assistant:forecast7d", location.latitude, location.longitude)
  const cached = envCache.getFresh<DailyForecast7DayItem[]>(cacheKey)
  if (cached) {
    return { ok: true, days: cached.value, fetchedAt }
  }

  try {
    const url = new URL("https://api.open-meteo.com/v1/forecast")
    url.searchParams.set("latitude", String(location.latitude))
    url.searchParams.set("longitude", String(location.longitude))
    url.searchParams.set(
      "daily",
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,uv_index_max,wind_speed_10m_max"
    )
    url.searchParams.set("timezone", "Asia/Kolkata")
    url.searchParams.set("forecast_days", "7")

    const days = await envCache.dedupe(cacheKey, async () => {
      const { data } = await fetchOfficialProviderJson<{
        daily?: {
          time?: string[]
          weather_code?: Array<number | null>
          temperature_2m_max?: Array<number | null>
          temperature_2m_min?: Array<number | null>
          precipitation_sum?: Array<number | null>
          precipitation_probability_max?: Array<number | null>
          uv_index_max?: Array<number | null>
          wind_speed_10m_max?: Array<number | null>
        }
      }>(url.toString(), {
        providerKey: "open_meteo_forecast",
        timeoutMs: 8000,
        maxRetries: 1,
      })

      const times = Array.isArray(data.daily?.time) ? data.daily!.time! : []
      const parsed: DailyForecast7DayItem[] = times.map((date, idx) => {
        const code = data.daily?.weather_code?.[idx] ?? null
        return {
          date,
          tempMaxC:
            typeof data.daily?.temperature_2m_max?.[idx] === "number"
              ? Math.round(data.daily.temperature_2m_max[idx]! * 10) / 10
              : null,
          tempMinC:
            typeof data.daily?.temperature_2m_min?.[idx] === "number"
              ? Math.round(data.daily.temperature_2m_min[idx]! * 10) / 10
              : null,
          precipitationSumMm:
            typeof data.daily?.precipitation_sum?.[idx] === "number"
              ? Math.round(data.daily.precipitation_sum[idx]! * 10) / 10
              : null,
          precipitationProbabilityMaxPct:
            typeof data.daily?.precipitation_probability_max?.[idx] === "number"
              ? Math.round(data.daily.precipitation_probability_max[idx]!)
              : null,
          weatherDescription: describeWmoWeatherCode(code),
          uvIndexMax:
            typeof data.daily?.uv_index_max?.[idx] === "number"
              ? Math.round(data.daily.uv_index_max[idx]! * 10) / 10
              : null,
          windSpeedMaxKmh:
            typeof data.daily?.wind_speed_10m_max?.[idx] === "number"
              ? Math.round(data.daily.wind_speed_10m_max[idx]! * 10) / 10
              : null,
        }
      })

      envCache.set(cacheKey, parsed, CACHE_TTL_SECONDS.forecast48h)
      return parsed
    })

    return { ok: true, days, fetchedAt }
  } catch {
    return { ok: false, days: [], fetchedAt }
  }
}

const MONTH_NAMES = [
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
]

function addSectionLink(
  links: AssistantSectionLink[],
  tab: AssistantSectionLink["tab"],
  label: string,
  description: string
) {
  if (!links.some((l) => l.tab === tab)) {
    links.push({ tab, label, description })
  }
}

export async function gatherEnvironmentalGrounding(params: {
  envLocation: EnvironmentalLocation
  resolvedLocation: ResolvedAssistantLocation
  intent: ParsedAssistantIntent
}): Promise<GroundingBundle> {
  const { envLocation, resolvedLocation, intent } = params
  const fetchedAtIso = new Date().toISOString()
  const fetchedAtIst = new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  })

  const context: Record<string, unknown> = {
    location: {
      displayName: resolvedLocation.displayName,
      city: resolvedLocation.cityName,
      state: resolvedLocation.stateName,
      latitude: resolvedLocation.latitude,
      longitude: resolvedLocation.longitude,
      timezone: "Asia/Kolkata",
    },
    currentTimeIst: fetchedAtIst,
  }

  const cards: AssistantCard[] = []
  const sources: AssistantSourceAttribution[] = []
  const sectionLinks: AssistantSectionLink[] = []
  const warnings: string[] = []

  const domains = new Set(intent.domains)

  // Execute only relevant service calls in parallel
  const tasks: Array<Promise<void>> = []

  // 1. CURRENT WEATHER (Heat Pulse)
  if (domains.has("current_weather") || domains.has("rainfall")) {
    tasks.push(
      getCurrentWeather(envLocation)
        .then((res) => {
          if (!res.ok || !res.data) {
            warnings.push("Current weather data is temporarily unavailable.")
            return
          }
          const c = res.data.current
          const today = res.data.today
          context.currentWeather = {
            dataType: "MODEL_ESTIMATED (Open-Meteo weather model, not a direct physical station sensor)",
            temperatureC: c.temperature2m,
            feelsLikeC: c.apparentTemperature,
            humidityPct: c.relativeHumidity2m,
            condition: c.weatherCondition,
            rainMm: c.rain,
            precipitationMm: c.precipitation,
            windSpeedKmh: c.windSpeed10m,
            windDirectionDeg: c.windDirection10m,
            cloudCoverPct: c.cloudCover,
            uvIndex: c.uvIndex,
            todayMaxTempC: today?.temperature2mMax ?? null,
            todayMinTempC: today?.temperature2mMin ?? null,
            todayPrecipitationSumMm: today?.precipitationSum ?? null,
            todayRainProbMaxPct: today?.precipitationProbabilityMax ?? null,
            modelTimestamp: res.modelTimestamp,
          }

          if (domains.has("current_weather")) {
            cards.push({
              type: "weather",
              location: resolvedLocation.displayName,
              temperatureC: c.temperature2m,
              feelsLikeC: c.apparentTemperature,
              humidityPct: c.relativeHumidity2m,
              windKmh: c.windSpeed10m,
              condition: c.weatherCondition,
              rainMm: c.rain ?? c.precipitation,
              uvIndex: c.uvIndex,
            })
            addSectionLink(sectionLinks, "analytics", "Heat Pulse", "Detailed live weather & thermal indices")
          }

          sources.push({
            name: "Open-Meteo Weather API",
            url: "https://open-meteo.com/en/docs",
            dataType: "MODEL_ESTIMATED",
            updatedAt: res.modelTimestamp ?? res.fetchTimestamp,
            locationLabel: resolvedLocation.displayName,
            limitations: ["Gridded model estimates (~10–25 km), not direct physical station sensors."],
          })
        })
        .catch(() => {
          warnings.push("Failed to fetch live weather from Open-Meteo.")
        })
    )
  }

  // 2. FORECAST (48h + 7-day daily)
  if (domains.has("forecast")) {
    tasks.push(
      Promise.all([
        getWeatherForecast48h(envLocation, 48),
        fetch7DayDailyForecast(envLocation),
      ])
        .then(([f48, f7]) => {
          const daily = f7.ok ? f7.days : []
          const next24h =
            f48.ok && f48.data?.hourly
              ? f48.data.hourly.slice(0, 24).map((h) => ({
                  time: h.time,
                  tempC: h.temperature2m,
                  rainMm: h.rain ?? h.precipitation,
                  rainProbPct: h.precipitationProbability,
                }))
              : []

          context.forecast = {
            dataType: "FORECAST (Open-Meteo numerical weather model)",
            tomorrowSummary: daily[1] ?? null,
            next7Days: daily,
            next24hSample: next24h.filter((_, idx) => idx % 3 === 0),
          }

          if (domains.has("rainfall") && daily.length > 1) {
            const tomorrow = daily[1]
            if (!cards.some((c) => c.type === "rainfall")) {
              cards.push({
                type: "rainfall",
                location: resolvedLocation.displayName,
                currentMmHr: null,
                todayTotalMm: daily[0]?.precipitationSumMm ?? null,
                next24hMm: tomorrow?.precipitationSumMm ?? null,
                rainProbabilityPct: tomorrow?.precipitationProbabilityMaxPct ?? null,
                outlookSummary: tomorrow
                  ? `Tomorrow (${tomorrow.date}): ${tomorrow.weatherDescription ?? "Forecast"}, ${tomorrow.precipitationProbabilityMaxPct ?? 0}% rain chance, ${tomorrow.precipitationSumMm ?? 0} mm expected.`
                  : "Forecast retrieved.",
              })
            }
          }

          addSectionLink(sectionLinks, "forecast", "Safe Hours", "48-hour forecast & outdoor planning")
          sources.push({
            name: "Open-Meteo Forecast API",
            url: "https://open-meteo.com/en/docs",
            dataType: "FORECAST",
            updatedAt: f7.fetchedAt,
            locationLabel: resolvedLocation.displayName,
            limitations: ["Numerical weather forecasts carry increasing uncertainty beyond 48 hours."],
          })
        })
        .catch(() => {
          warnings.push("Failed to fetch weather forecast.")
        })
    )
  }

  // 3. AIR QUALITY (PureAir)
  if (domains.has("air_quality")) {
    tasks.push(
      getAirQuality(envLocation, 24)
        .then((res) => {
          if (!res.ok || !res.data) {
            warnings.push("Air quality data is temporarily unavailable.")
            return
          }
          const aq = res.data.current
          const category = describeUsAqiCategory(aq.usAqi) ?? "Unavailable"
          const pollutants = [
            { key: "PM2.5", val: aq.pm25 },
            { key: "PM10", val: aq.pm10 },
            { key: "NO₂", val: aq.nitrogenDioxide },
            { key: "O₃", val: aq.ozone },
            { key: "SO₂", val: aq.sulphurDioxide },
          ].filter((p) => typeof p.val === "number" && p.val > 0)
          const dominant =
            pollutants.length > 0
              ? pollutants.sort((a, b) => (b.val ?? 0) - (a.val ?? 0))[0].key
              : null

          context.airQuality = {
            dataType: "MODEL_ESTIMATED (Open-Meteo CAMS atmospheric model, US AQI scale matching PureAir)",
            usAqi: aq.usAqi,
            category,
            dominantPollutant: dominant,
            pm25UgM3: aq.pm25,
            pm10UgM3: aq.pm10,
            no2UgM3: aq.nitrogenDioxide,
            o3UgM3: aq.ozone,
            coUgM3: aq.carbonMonoxide,
            so2UgM3: aq.sulphurDioxide,
            modelTimestamp: res.modelTimestamp,
          }

          cards.push({
            type: "aqi",
            location: resolvedLocation.displayName,
            usAqi: aq.usAqi,
            category,
            dominantPollutant: dominant,
            pm25: aq.pm25,
            pm10: aq.pm10,
          })

          addSectionLink(sectionLinks, "air_quality", "PureAir", "Live AQI, pollutants & 48h AQ outlook")
          sources.push({
            name: "Open-Meteo Air Quality (CAMS)",
            url: "https://open-meteo.com/en/docs/air-quality-api",
            dataType: "MODEL_ESTIMATED",
            updatedAt: res.modelTimestamp ?? res.fetchTimestamp,
            locationLabel: resolvedLocation.displayName,
            limitations: ["Uses US AQI standard (matching PureAir); modeled CAMS reanalysis, not CPCB station telemetry."],
          })
        })
        .catch(() => {
          warnings.push("Failed to retrieve air quality data.")
        })
    )
  }

  // 4. SAFE HOURS
  if (domains.has("safe_hours")) {
    tasks.push(
      getSafeHoursForecast(envLocation)
        .then((res) => {
          if (!res.ok || !res.payload) {
            warnings.push("Safe Hours forecast is temporarily unavailable.")
            return
          }
          const payload = res.payload
          const recWin = payload.hero?.recommendedWindow
          const windows = recWin
            ? [
                {
                  label: recWin.headlineLabel,
                  suitability: recWin.suitability,
                  reason: payload.hero.outlookSentence,
                },
              ]
            : []
          const cautions: string[] = []
          if (payload.summary?.peakTempC !== null && (payload.summary?.peakTempC ?? 0) >= 35) {
            cautions.push(`Peak heat up to ${payload.summary.peakTempC}°C expected.`)
          }
          if (payload.summary?.worstUsAqi !== null && (payload.summary?.worstUsAqi ?? 0) >= 101) {
            cautions.push(`Elevated AQI up to ${payload.summary.worstUsAqi} in upcoming hours.`)
          }
          if (payload.summary?.maxRainProbPct !== null && (payload.summary?.maxRainProbPct ?? 0) >= 50) {
            cautions.push(`Rain probability reaches ${payload.summary.maxRainProbPct}%.`)
          }
          if (cautions.length === 0) {
            cautions.push("Conditions vary by hour; always check local surroundings before outdoor activity.")
          }

          context.safeHours = {
            dataType: "FORECAST (48-hour combined weather & CAMS AQ suitability)",
            advisoryNote: "Lower-risk windows are guidance only and never guarantee complete outdoor safety.",
            bestWindows: windows,
            summary: payload.summary,
            cautions,
          }

          cards.push({
            type: "safe_hours",
            location: resolvedLocation.displayName,
            bestWindows: windows,
            cautions,
          })

          addSectionLink(sectionLinks, "forecast", "Safe Hours", "Explore 48-hour outdoor suitability windows")
        })
        .catch(() => {
          warnings.push("Failed to compute Safe Hours windows.")
        })
    )
  }

  // 5. RAINFALL (RainFlow)
  if (domains.has("rainfall")) {
    tasks.push(
      getRainfallOverview({
        scope: "city",
        cityId: envLocation.locationId,
        lat: String(envLocation.latitude),
        lon: String(envLocation.longitude),
        name: envLocation.cityName,
        state: envLocation.stateName,
        includeArchive: false,
      })
        .then((res) => {
          const kpis = res.kpis
          const daily = res.forecast7d ?? res.forecast5d ?? []
          const tomorrow = daily[1]
          context.rainfall = {
            dataType: "MODEL_ESTIMATED & FORECAST (Open-Meteo RainFlow)",
            currentRainMmHr: kpis.currentRainMmH,
            todayAccumulationMm: kpis.todayAccumMm,
            rainProbabilityPct: kpis.rainProbabilityPct,
            weeklyAvgMm: kpis.weeklyAvgMm,
            floodWatchLevel: kpis.floodWatch?.level ?? null,
            advisoryHeading: res.advisory?.heading ?? null,
            tomorrowForecast: tomorrow ?? null,
            next5Days: daily.slice(0, 5),
          }

          if (!cards.some((c) => c.type === "rainfall")) {
            cards.push({
              type: "rainfall",
              location: resolvedLocation.displayName,
              currentMmHr: kpis.currentRainMmH,
              todayTotalMm: kpis.todayAccumMm,
              next24hMm: tomorrow?.totalMm ?? kpis.todayAccumMm,
              rainProbabilityPct: kpis.rainProbabilityPct ?? tomorrow?.maxProbPct ?? null,
              outlookSummary:
                res.advisory?.message ||
                `Current rain: ${kpis.currentRainMmH ?? 0} mm/h · Today total: ${kpis.todayAccumMm ?? 0} mm · Rain probability: ${kpis.rainProbabilityPct ?? 0}%.`,
            })
          }

          addSectionLink(sectionLinks, "rainfall", "RainFlow", "Hourly rainfall, accumulation & monsoon tracker")
        })
        .catch(() => {
          warnings.push("RainFlow rainfall outlook temporarily unavailable.")
        })
    )
  }

  // 6. WATERLOGGING (DrainSafe)
  if (domains.has("waterlogging")) {
    tasks.push(
      getDrainSafePayload({
        latitude: envLocation.latitude,
        longitude: envLocation.longitude,
        displayName: resolvedLocation.displayName,
        city: resolvedLocation.cityName,
        state: resolvedLocation.stateName,
      })
        .then((res) => {
          const live = res.live
          context.waterlogging = {
            dataType: "TERRAIN_ESTIMATE & MODEL_ESTIMATED (DrainSafe susceptibility estimate — not live street floodwater depth)",
            riskLevel: live.susceptibility?.level ?? "Unknown",
            riskScore: live.susceptibility?.score ?? null,
            summary: live.susceptibility?.basis ?? null,
            elevationMeters: live.terrain?.elevationM ?? null,
            slopePct: live.terrain?.slopePct ?? null,
            isLocalDepression: live.terrain?.isLocalDepression ?? null,
            rainLast24hMm: live.rainfall?.prev24hMm ?? null,
            rainNext24hMm: live.rainfall?.next24hMm ?? null,
            limitations: res.limitations,
          }

          cards.push({
            type: "waterlogging",
            location: resolvedLocation.displayName,
            riskLevel: live.susceptibility?.level ?? "Assessed",
            elevationM: live.terrain?.elevationM ?? null,
            rain24hMm: live.rainfall?.next24hMm ?? live.rainfall?.prev24hMm ?? null,
            summary:
              live.susceptibility?.basis ??
              "Waterlogging susceptibility estimated from elevation, slope, and rainfall.",
          })

          addSectionLink(sectionLinks, "waterlogging", "DrainSafe", "Waterlogging risk & terrain susceptibility")
          sources.push({
            name: "Climora DrainSafe (Open-Meteo Elevation + Flood + Forecast)",
            url: "https://open-meteo.com/en/docs/flood-api",
            dataType: "TERRAIN_ESTIMATE",
            updatedAt: res.lastUpdatedIso,
            locationLabel: resolvedLocation.displayName,
            limitations: [
              "Estimates susceptibility from terrain and rainfall; does not measure live street floodwater depth or road closures.",
            ],
          })
        })
        .catch(() => {
          warnings.push("DrainSafe waterlogging assessment temporarily unavailable.")
        })
    )
  }

  // 7. HISTORICAL CLIMATE (Climate Echo 2021–2025)
  if (domains.has("historical")) {
    const targetYear: HistoricalArchiveYear =
      intent.historicalYears.length > 0
        ? (Math.min(2025, Math.max(2021, intent.historicalYears[intent.historicalYears.length - 1])) as HistoricalArchiveYear)
        : 2025

    tasks.push(
      getHistoricalClimateTimeline({
        location: envLocation,
        year: targetYear,
      })
        .then((res) => {
          // Aggregate 5-year matrix by year and by month efficiently (never send raw CSV!)
          const byYear = new Map<
            number,
            {
              year: number
              totalRainfallMm: number
              avgMaxTempC: number
              avgMinTempC: number
              summerAvgMaxC: number
              monsoonRainfallMm: number
              winterAvgMinC: number
              count: number
              summerCount: number
              winterCount: number
            }
          >()
          const byMonth = new Map<number, { rainSum: number; maxTempSum: number; count: number }>()

          for (const row of res.fiveYearMatrix) {
            const y = byYear.get(row.year) ?? {
              year: row.year,
              totalRainfallMm: 0,
              avgMaxTempC: 0,
              avgMinTempC: 0,
              summerAvgMaxC: 0,
              monsoonRainfallMm: 0,
              winterAvgMinC: 0,
              count: 0,
              summerCount: 0,
              winterCount: 0,
            }
            y.totalRainfallMm += row.rainfallTotalMm ?? 0
            y.avgMaxTempC += row.airTempMaxMeanC ?? 0
            y.avgMinTempC += row.airTempMinMeanC ?? 0
            y.count += 1
            if (row.month >= 3 && row.month <= 5) {
              y.summerAvgMaxC += row.airTempMaxMeanC ?? 0
              y.summerCount += 1
            }
            if (row.month >= 6 && row.month <= 9) {
              y.monsoonRainfallMm += row.rainfallTotalMm ?? 0
            }
            if (row.month === 12 || row.month <= 2) {
              y.winterAvgMinC += row.airTempMinMeanC ?? 0
              y.winterCount += 1
            }
            byYear.set(row.year, y)

            const m = byMonth.get(row.month) ?? { rainSum: 0, maxTempSum: 0, count: 0 }
            m.rainSum += row.rainfallTotalMm ?? 0
            m.maxTempSum += row.airTempMaxMeanC ?? 0
            m.count += 1
            byMonth.set(row.month, m)
          }

          const yearlySummaries = Array.from(byYear.values())
            .sort((a, b) => a.year - b.year)
            .map((y) => ({
              year: y.year,
              totalRainfallMm: Math.round(y.totalRainfallMm * 10) / 10,
              monsoonRainfallMm: Math.round(y.monsoonRainfallMm * 10) / 10,
              avgMaxTempC: y.count > 0 ? Math.round((y.avgMaxTempC / y.count) * 10) / 10 : null,
              summerAvgMaxTempC:
                y.summerCount > 0 ? Math.round((y.summerAvgMaxC / y.summerCount) * 10) / 10 : null,
              winterAvgMinTempC:
                y.winterCount > 0 ? Math.round((y.winterAvgMinC / y.winterCount) * 10) / 10 : null,
            }))

          const monthlyAverages = Array.from(byMonth.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([month, m]) => ({
              month: MONTH_NAMES[month - 1],
              avgRainfallMm: m.count > 0 ? Math.round((m.rainSum / m.count) * 10) / 10 : 0,
              avgMaxTempC: m.count > 0 ? Math.round((m.maxTempSum / m.count) * 10) / 10 : null,
            }))

          const wettestYear = [...yearlySummaries].sort(
            (a, b) => b.totalRainfallMm - a.totalRainfallMm
          )[0]
          const wettestMonth = [...monthlyAverages].sort(
            (a, b) => b.avgRainfallMm - a.avgRainfallMm
          )[0]

          const isSynthetic = res.provenance.isSynthetic
          const dataTypeLabel = isSynthetic
            ? "Synthetic Development Dataset (2021–2025 SQLite)"
            : "Open-Meteo ERA5 Historical Reanalysis (2021–2025)"
          const provNotice =
            res.provenance.limitations[0] ??
            (isSynthetic
              ? "Synthetic development dataset (2021–2025), not authentic weather station observations."
              : "ERA5 historical reanalysis (2021–2025).")

          context.historicalClimate = {
            dataType: isSynthetic ? "SYNTHETIC_DEVELOPMENT" : "HISTORICAL_REANALYSIS",
            sourceName: res.provenance.provider.name,
            honestDisclosure: provNotice,
            yearlySummaries2021to2025: yearlySummaries,
            monthlyAverages2021to2025: monthlyAverages,
            wettestYear,
            wettestMonth,
            selectedYearSummary: res.annualSummary,
          }

          const highlights: Array<{ label: string; value: string }> = []
          if (wettestYear) {
            highlights.push({
              label: "Wettest Year (2021–2025)",
              value: `${wettestYear.year} (${wettestYear.totalRainfallMm} mm)`,
            })
          }
          if (wettestMonth) {
            highlights.push({
              label: "Wettest Month (5-yr avg)",
              value: `${wettestMonth.month} (${wettestMonth.avgRainfallMm} mm)`,
            })
          }
          const y2021 = yearlySummaries.find((y) => y.year === 2021)
          const y2025 = yearlySummaries.find((y) => y.year === 2025)
          if (y2021 && y2025) {
            highlights.push({
              label: "2021 vs 2025 Rain",
              value: `${y2021.totalRainfallMm} mm → ${y2025.totalRainfallMm} mm`,
            })
            if (y2021.summerAvgMaxTempC !== null && y2025.summerAvgMaxTempC !== null) {
              highlights.push({
                label: "Summer Avg Max (2021 vs 2025)",
                value: `${y2021.summerAvgMaxTempC}°C → ${y2025.summerAvgMaxTempC}°C`,
              })
            }
          }

          cards.push({
            type: "historical",
            location: resolvedLocation.displayName,
            periodLabel: "2021–2025 Archive",
            dataTypeLabel,
            highlights: highlights.slice(0, 4),
          })

          addSectionLink(sectionLinks, "historical", "Climate Echo", "Explore 2021–2025 climate archive & trends")
          sources.push({
            name: res.provenance.provider.name,
            url: isSynthetic ? undefined : "https://open-meteo.com/en/docs/historical-weather-api",
            dataType: isSynthetic ? "SYNTHETIC_DEVELOPMENT" : "HISTORICAL_REANALYSIS",
            updatedAt: fetchedAtIso,
            locationLabel: resolvedLocation.displayName,
            limitations: [provNotice],
          })
        })
        .catch(() => {
          warnings.push("Historical climate archive temporarily unavailable for this location.")
        })
    )
  }

  // 8. RISK HORIZON
  if (domains.has("risk_horizon")) {
    tasks.push(
      getRiskHorizonPayload({
        scope: "live",
        userLat: envLocation.latitude,
        userLon: envLocation.longitude,
        userName: resolvedLocation.displayName,
        userCity: resolvedLocation.cityName,
        userState: resolvedLocation.stateName,
        season:
          intent.historicalSeason === "winter"
            ? "winter"
            : intent.historicalSeason === "summer"
            ? "summer"
            : intent.historicalSeason === "monsoon"
            ? "monsoon"
            : intent.historicalSeason === "post_monsoon"
            ? "post_monsoon"
            : undefined,
      })
        .then((res) => {
          const mob = res.kpis?.mobileCategoryRisks
          const topRisks = [
            { name: "Heat", level: mob?.heat?.severity ?? "low" },
            { name: "Air Quality", level: mob?.airQuality?.severity ?? "low" },
            { name: "Rain & Flood", level: mob?.rainFlood?.severity ?? "low" },
            ...(res.myLocation?.coldRisk
              ? [{ name: "Winter / Cold", level: res.myLocation.coldRisk }]
              : []),
          ]

          context.riskHorizon = {
            dataType: "MODEL_ESTIMATED (Climora Risk Horizon seasonal assessment)",
            selectedSeason: res.selectedSeason,
            advisoryBanner: res.advisoryBanner,
            localSnapshot: {
              currentRisk: res.myLocation?.currentRisk,
              dominantHazard: res.myLocation?.dominantHazard,
              coldRisk: res.myLocation?.coldRisk,
              coldDetail: res.myLocation?.coldDetail,
              precaution: res.myLocation?.precaution,
            },
            topRisks,
          }

          cards.push({
            type: "risk_horizon",
            location: resolvedLocation.displayName,
            season: res.selectedSeason.replace("_", " "),
            topRisks: topRisks.slice(0, 4),
          })

          addSectionLink(sectionLinks, "hotspots", "Risk Horizon", "Seasonal heat, cold, flood & AQI risks")
        })
        .catch(() => {
          warnings.push("Seasonal Risk Horizon assessment temporarily unavailable.")
        })
    )
  }

  // 9. INTERVENTION PLAN
  if (domains.has("intervention")) {
    tasks.push(
      buildInterventionPlanResponse({
        location: envLocation,
        locationMode: resolvedLocation.mode === "gps" ? "device_gps" : "selected_location",
        includeHistorical: false,
      })
        .then((res) => {
          const findCat = (id: string) =>
            res.prepCategories.find((c) => c.id === id)?.bullets?.slice(0, 3) ?? []

          const wear = findCat("wear")
          const carry = findCat("carry")
          const eatDrink = findCat("eat_drink")
          const outdoor = findCat("outdoor_safety")
          const homeCare = findCat("home_care")
          const commute = findCat("commute")

          context.interventionPlan = {
            dataType: "RECOMMENDATION_ENGINE (Climora Intervention Plan grounded in live weather & AQI)",
            mood: res.mood,
            tempBand: res.tempClassification.rangeLabel,
            advisoryHeadline: res.advisoryBanner.heading,
            wear,
            carry,
            eatDrink,
            outdoorSafety: outdoor,
            homeCare,
            commute,
          }

          cards.push({
            type: "intervention",
            location: resolvedLocation.displayName,
            wear,
            carry,
            eatDrink,
            outdoorSafety: outdoor[0] ?? res.advisoryBanner.message,
          })

          addSectionLink(sectionLinks, "plan", "Intervention Plan", "Full clothing, hydration & safety checklist")
        })
        .catch(() => {
          warnings.push("Intervention Plan recommendations temporarily unavailable.")
        })
    )
  }

  // 10. HEAT MAP
  if (domains.has("heat_map")) {
    tasks.push(
      getEnvironmentalIntelligenceMapData({
        layer: "heat",
        cityId: envLocation.locationId,
        lat: envLocation.latitude,
        lon: envLocation.longitude,
        customName: envLocation.cityName,
      })
        .then((res) => {
          context.heatMap = {
            dataType: "SPATIAL_ESTIMATE (Climora Heat Map)",
            activeLayer: res.activeLayer,
            scope: res.scope,
            monitoredCount: res.serviceStatus?.monitoredCount ?? null,
            selectedMetric: res.selectedLocation?.severityCard?.metricValueFormatted ?? null,
            note: "Satellite LST/NDVI layers require authenticated Earth Engine credentials when not present; Climora never fabricates satellite measurements.",
          }
          addSectionLink(sectionLinks, "map", "Heat Map", "Interactive spatial heat & environmental layers")
        })
        .catch(() => {
          warnings.push("Heat Map spatial indicators temporarily unavailable.")
        })
    )
  }

  await Promise.allSettled(tasks)

  // Ensure at least one source attribution exists
  if (sources.length === 0) {
    sources.push({
      name: "Climora Environmental Services (Open-Meteo)",
      url: "https://open-meteo.com/en/docs",
      dataType: "MODEL_ESTIMATED",
      updatedAt: fetchedAtIso,
      locationLabel: resolvedLocation.displayName,
    })
  }

  return {
    location: resolvedLocation,
    fetchedAtIst,
    fetchedAtIso,
    context,
    cards,
    sources,
    sectionLinks,
    warnings,
  }
}
