/**
 * Heat Shield India — Phase 6.2 Safe Hours Server Service.
 *
 * Combines authentic Open-Meteo 48-hour NWP weather forecasts with Open-Meteo
 * Copernicus CAMS 48-hour air quality forecasts.
 *
 * Pure shared types and suitability/window evaluation live in `./safe-hours-core`
 * so client components never pull in server-only modules.
 */
import { getAirQuality } from "./air-quality"
import { getWeatherForecast48h } from "./forecast"
import { computeNoaaHeatIndexC, computeStullWetBulbC } from "./heat-stress"
import { describeUsAqiCategory } from "./provenance"
import {
  evaluateHourSuitability,
  findBestActivityWindows,
  formatHour12,
  formatHourRange,
  getActivityProfile,
  parseDateKey,
  round1,
  suitabilityBadgeLabel,
  suitabilityRank,
  type ActivityWindowResult,
  type DayPeriodKey,
  type SafeHoursAdvisory,
  type SafeHoursColumn,
  type SafeHoursHourlyRecord,
  type SafeHoursPayload,
  type SafeHoursPeriodRow,
  type SafeHoursSummaryStats,
  type SuitabilityLevel,
} from "./safe-hours-core"
import type {
  AirQualityMetrics,
  EnvironmentalLocation,
  HourlyForecastPoint,
} from "./types"

export * from "./safe-hours-core"

function buildPeriodSummary(
  periodKey: DayPeriodKey,
  hours: SafeHoursHourlyRecord[],
  suitability: SuitabilityLevel,
  stats: {
    minTempC: number | null
    maxTempC: number | null
    peakApparentTempC: number | null
    maxUsAqi: number | null
    totalRainMm: number | null
    maxRainProbPct: number | null
    maxWindKmh: number | null
    maxUvIndex: number | null
  }
): string {
  if (suitability === "unavailable" || hours.length === 0) {
    return "Forecast data is unavailable for this period."
  }

  const hasThunder = hours.some((h) => h.weatherCode !== null && h.weatherCode >= 95)
  const highHeat = stats.peakApparentTempC !== null && stats.peakApparentTempC >= 37
  const warmHeat = stats.peakApparentTempC !== null && stats.peakApparentTempC >= 33
  const cold = stats.minTempC !== null && stats.minTempC <= 6
  const poorAqi = stats.maxUsAqi !== null && stats.maxUsAqi >= 151
  const elevatedAqi = stats.maxUsAqi !== null && stats.maxUsAqi >= 101
  const missingAqi = hours.every((h) => h.usAqi === null)
  const heavyRain = stats.totalRainMm !== null && stats.totalRainMm >= 10
  const rainLikely =
    (stats.totalRainMm !== null && stats.totalRainMm >= 1.5) ||
    (stats.maxRainProbPct !== null && stats.maxRainProbPct >= 55)
  const windy = stats.maxWindKmh !== null && stats.maxWindKmh >= 30

  if (hasThunder) {
    return "Thunderstorm conditions forecast. Postpone outdoor activities and seek shelter."
  }
  if (heavyRain) {
    return `Heavy rain forecast (${stats.totalRainMm} mm). Avoid unnecessary outdoor travel.`
  }
  if (highHeat && poorAqi) {
    return `High heat (feels like ${Math.round(stats.peakApparentTempC!)}°) and poor air quality (US AQI ${stats.maxUsAqi}). Limit outdoor exposure.`
  }
  if (highHeat) {
    return `Hottest part of the day. Feels like ${Math.round(stats.peakApparentTempC!)}°; limit strenuous activity.`
  }
  if (poorAqi) {
    return `Air quality is elevated (US AQI ${stats.maxUsAqi}). Limit prolonged or strenuous outdoor activity.`
  }
  if (elevatedAqi) {
    if (periodKey === "morning" && (stats.minTempC ?? 30) <= 26) {
      return `Cooler conditions, but elevated air pollution (US AQI ${stats.maxUsAqi}) may affect sensitive groups.`
    }
    if (warmHeat) {
      return `Warm and hazy (US AQI ${stats.maxUsAqi}). Pace activity and take breaks in the shade.`
    }
    return `Haze and elevated air pollution (US AQI ${stats.maxUsAqi}). Check local air quality advisories.`
  }
  if (rainLikely) {
    return stats.maxRainProbPct !== null
      ? `Rain likely (${stats.maxRainProbPct}% chance). Plan covered routes or flexible timing.`
      : `Rain forecast (${stats.totalRainMm ?? 0} mm). Plan covered routes or flexible timing.`
  }
  if (windy) {
    return `Gusty winds up to ${Math.round(stats.maxWindKmh!)} km/h. Use care for cycling or open-area activities.`
  }
  if (cold) {
    return `Chilly conditions down to ${Math.round(stats.minTempC!)}°. Dress in warm layers outdoors.`
  }
  if (warmHeat) {
    return `Warm conditions (feels like ${Math.round(stats.peakApparentTempC!)}°). Stay hydrated and seek shade.`
  }
  if (missingAqi) {
    return "Weather looks mild, but CAMS air quality forecast is unavailable for this window."
  }

  if (periodKey === "morning") {
    return suitability === "best_time"
      ? "Cooler and drier start. Favorable window for outdoor plans before midday heat."
      : "Mild morning conditions with manageable heat and air quality."
  }
  if (periodKey === "afternoon") {
    return "Mild afternoon with dry conditions and manageable thermal comfort."
  }
  if (periodKey === "evening") {
    return "Comfortable evening conditions as temperatures ease."
  }
  return "Cooler overnight conditions with dry air."
}

function getPeriodMeta(key: DayPeriodKey): { label: string; defaultRange: string } {
  switch (key) {
    case "morning":
      return { label: "Morning", defaultRange: "6 AM – 12 PM" }
    case "afternoon":
      return { label: "Afternoon", defaultRange: "12 – 5 PM" }
    case "evening":
      return { label: "Evening", defaultRange: "5 – 10 PM" }
    case "night":
      return { label: "Night", defaultRange: "10 PM – 6 AM" }
  }
}

function classifyHourToPeriod(hour: number): DayPeriodKey {
  if (hour >= 6 && hour < 12) return "morning"
  if (hour >= 12 && hour < 17) return "afternoon"
  if (hour >= 17 && hour < 22) return "evening"
  return "night"
}

function buildPeriodRow(
  id: string,
  periodKey: DayPeriodKey,
  hours: SafeHoursHourlyRecord[],
  expectedHours: number,
  columnPrimaryDateKey: string
): SafeHoursPeriodRow {
  const meta = getPeriodMeta(periodKey)
  if (hours.length === 0) {
    return {
      id,
      periodKey,
      label: meta.label,
      timeRangeLabel: meta.defaultRange,
      dateNote: null,
      isPartial: true,
      hourCount: 0,
      startTempC: null,
      endTempC: null,
      minTempC: null,
      maxTempC: null,
      peakApparentTempC: null,
      maxUsAqi: null,
      totalRainMm: null,
      maxRainProbPct: null,
      maxWindKmh: null,
      maxUvIndex: null,
      suitability: "unavailable",
      badgeLabel: "Unavailable",
      summary: "Outside the current 48-hour forecast window.",
      hours: [],
    }
  }

  const first = hours[0]
  const last = hours[hours.length - 1]
  const isPartial = hours.length < expectedHours
  const timeRangeLabel = isPartial
    ? formatHourRange(first.hour, (last.hour + 1) % 24)
    : meta.defaultRange

  let dateNote: string | null = null
  if (first.dateKey !== last.dateKey) {
    const f = parseDateKey(first.dateKey)
    const l = parseDateKey(last.dateKey)
    dateNote = `${f.short} – ${l.short}`
  } else if (first.dateKey !== columnPrimaryDateKey) {
    dateNote = parseDateKey(first.dateKey).short
  }

  const temps = hours.map((h) => h.temperature2m).filter((v): v is number => v !== null)
  const appTemps = hours.map((h) => h.apparentTemperature).filter((v): v is number => v !== null)
  const aqis = hours.map((h) => h.usAqi).filter((v): v is number => v !== null)
  const rainAmts = hours.map((h) => h.rain ?? h.precipitation).filter((v): v is number => v !== null)
  const rainProbs = hours
    .map((h) => h.precipitationProbability)
    .filter((v): v is number => v !== null)
  const winds = hours.map((h) => h.windSpeed10m).filter((v): v is number => v !== null)
  const uvs = hours.map((h) => h.uvIndex).filter((v): v is number => v !== null)

  let suitability: SuitabilityLevel = "best_time"
  for (const h of hours) {
    if (suitabilityRank(h.suitability) > suitabilityRank(suitability)) {
      suitability = h.suitability
    }
  }
  if (periodKey === "night" && suitability === "best_time") {
    suitability = "fine"
  }

  const stats = {
    minTempC: temps.length ? round1(Math.min(...temps)) : null,
    maxTempC: temps.length ? round1(Math.max(...temps)) : null,
    peakApparentTempC: appTemps.length ? round1(Math.max(...appTemps)) : null,
    maxUsAqi: aqis.length ? Math.round(Math.max(...aqis)) : null,
    totalRainMm: rainAmts.length ? round1(rainAmts.reduce((a, b) => a + b, 0)) : null,
    maxRainProbPct: rainProbs.length ? Math.round(Math.max(...rainProbs)) : null,
    maxWindKmh: winds.length ? round1(Math.max(...winds)) : null,
    maxUvIndex: uvs.length ? round1(Math.max(...uvs)) : null,
  }

  const summary = buildPeriodSummary(periodKey, hours, suitability, stats)

  return {
    id,
    periodKey,
    label: meta.label,
    timeRangeLabel,
    dateNote,
    isPartial,
    hourCount: hours.length,
    startTempC: first.temperature2m,
    endTempC: last.temperature2m,
    ...stats,
    suitability,
    badgeLabel: suitabilityBadgeLabel(suitability),
    summary,
    hours,
  }
}

function buildTwoColumnForecast(hourly: SafeHoursHourlyRecord[]): SafeHoursColumn[] {
  if (hourly.length === 0) return []

  const first24 = hourly.slice(0, 24)
  const second24 = hourly.slice(24, 48)

  const buildColumn = (slice: SafeHoursHourlyRecord[], colIdx: number): SafeHoursColumn => {
    if (slice.length === 0) {
      return {
        id: `col-${colIdx}`,
        dayName: colIdx === 0 ? "Next 24 Hours" : "Hours 25 – 48",
        dateShort: "",
        spanNote: null,
        rows: [],
      }
    }

    const daytimeSample = slice.find((h) => h.hour >= 6 && h.hour < 18) ?? slice[0]
    const primaryDateKey = daytimeSample.dateKey
    const parsedPrimary = parseDateKey(primaryDateKey)

    const uniqueDates = Array.from(new Set(slice.map((h) => h.dateKey)))
    const spanNote =
      uniqueDates.length > 1
        ? `${parseDateKey(uniqueDates[0]).short} – ${parseDateKey(uniqueDates[uniqueDates.length - 1]).short}`
        : null

    const periodOrder: DayPeriodKey[] = ["morning", "afternoon", "evening", "night"]
    const expectedLen: Record<DayPeriodKey, number> = {
      morning: 6,
      afternoon: 5,
      evening: 5,
      night: 8,
    }

    const buckets = new Map<DayPeriodKey, SafeHoursHourlyRecord[]>()
    const overflowRows: SafeHoursPeriodRow[] = []

    for (const h of slice) {
      const pk = classifyHourToPeriod(h.hour)
      const existing = buckets.get(pk)
      if (!existing) {
        buckets.set(pk, [h])
      } else {
        const prev = existing[existing.length - 1]
        if (h.hourOffset - prev.hourOffset === 1) {
          existing.push(h)
        } else {
          const extraKey = `${pk}-next-${h.dateKey}`
          const existingOverflow = overflowRows.find((r) => r.id === extraKey)
          if (existingOverflow) {
            existingOverflow.hours.push(h)
          } else {
            overflowRows.push(
              buildPeriodRow(extraKey, pk, [h], expectedLen[pk], primaryDateKey)
            )
          }
        }
      }
    }

    const finalizedOverflows = overflowRows.map((o) =>
      buildPeriodRow(o.id, o.periodKey, o.hours, expectedLen[o.periodKey], primaryDateKey)
    )

    const rows: SafeHoursPeriodRow[] = periodOrder
      .filter((pk) => (buckets.get(pk)?.length ?? 0) > 0)
      .map((pk) =>
        buildPeriodRow(
          `col-${colIdx}-${pk}`,
          pk,
          buckets.get(pk) ?? [],
          expectedLen[pk],
          primaryDateKey
        )
      )

    for (const ov of finalizedOverflows) {
      rows.push(ov)
    }

    return {
      id: `col-${colIdx}`,
      dayName: parsedPrimary.weekday,
      dateShort: parsedPrimary.short,
      spanNote,
      rows,
    }
  }

  return [buildColumn(first24, 0), buildColumn(second24, 1)]
}

function buildAdvisoryBanner(
  location: EnvironmentalLocation,
  summary: SafeHoursSummaryStats,
  hourly: SafeHoursHourlyRecord[]
): SafeHoursAdvisory {
  const locLabel = location.cityName
  const hasThunder = hourly.some((h) => h.weatherCode !== null && h.weatherCode >= 95)
  const maxWind = Math.max(0, ...hourly.map((h) => h.windSpeed10m ?? 0))

  if (summary.worstUsAqi !== null && summary.worstUsAqi >= 151) {
    return {
      heading: "APP ADVISORY:",
      message: `Elevated Air Pollution (US AQI ${summary.worstUsAqi}) — ${locLabel}: Open-Meteo CAMS forecasts US AQI up to ${summary.worstUsAqi} (${describeUsAqiCategory(summary.worstUsAqi) ?? "Elevated"}). Consult official CPCB / SAFAR station bulletins.`,
      severity: "elevated",
      isOfficialWarning: false,
    }
  }
  if (summary.peakTempC !== null && summary.peakTempC >= 38) {
    return {
      heading: "APP ADVISORY:",
      message: `Elevated Heat Forecast (Peak ${summary.peakTempC}°C) — ${locLabel}: Open-Meteo NWP forecasts high daytime heat over the next 48 hours. Official IMD heatwave bulletins take priority.`,
      severity: "elevated",
      isOfficialWarning: false,
    }
  }
  if (hasThunder || (summary.totalRain48hMm !== null && summary.totalRain48hMm >= 25)) {
    return {
      heading: "APP ADVISORY:",
      message: `Significant Rainfall Forecast (${summary.totalRain48hMm ?? 0} mm / 48h) — ${locLabel}: Open-Meteo NWP indicates wet or stormy periods. Official IMD weather warnings always take priority.`,
      severity: "elevated",
      isOfficialWarning: false,
    }
  }
  if (summary.worstUsAqi !== null && summary.worstUsAqi >= 101) {
    return {
      heading: "APP ADVISORY:",
      message: `Elevated Air Pollution (US AQI ${summary.worstUsAqi}) — ${locLabel}: Open-Meteo CAMS estimates US AQI up to ${summary.worstUsAqi} (Unhealthy for Sensitive Groups). Consult official CPCB / SAFAR station bulletins.`,
      severity: "caution",
      isOfficialWarning: false,
    }
  }
  if (maxWind >= 35) {
    return {
      heading: "APP ADVISORY:",
      message: `Strong Wind Forecast (up to ${Math.round(maxWind)} km/h) — ${locLabel}: Open-Meteo NWP indicates breezy conditions over the next 48 hours. Official IMD advisories are not connected.`,
      severity: "caution",
      isOfficialWarning: false,
    }
  }
  if (hourly.length === 0) {
    return {
      heading: "MONITORING STATUS:",
      message: `Forecast feed temporarily unavailable for ${locLabel}. Official IMD and CPCB warnings are not integrated; please verify locally.`,
      severity: "caution",
      isOfficialWarning: false,
    }
  }
  return {
    heading: "FORECAST STATUS:",
    message: `Open-Meteo NWP & CAMS 48-hour outlook active for ${location.displayName}. Application-generated guidance only — official IMD / CPCB alerts are not directly integrated.`,
    severity: "info",
    isOfficialWarning: false,
  }
}

function buildHeroOutlookSentence(
  summary: SafeHoursSummaryStats,
  recommended: ActivityWindowResult | null,
  reasonIfNone: string | null
): string {
  if (!recommended && reasonIfNone) {
    return reasonIfNone
  }
  const parts: string[] = []
  if (summary.totalRain48hMm !== null) {
    if (summary.totalRain48hMm === 0 && (summary.maxRainProbPct ?? 0) < 25) {
      parts.push("Rain is unlikely over the next 48 hours")
    } else if (summary.totalRain48hMm < 5) {
      parts.push(`Light rain possible (${summary.totalRain48hMm} mm total)`)
    } else {
      parts.push(`Rain is forecast (${summary.totalRain48hMm} mm total)`)
    }
  } else {
    parts.push("Rainfall forecast is partially unavailable")
  }

  if (summary.worstUsAqi !== null && summary.worstUsAqi >= 101) {
    parts.push(`air quality may remain elevated (US AQI up to ${summary.worstUsAqi})`)
  } else if (summary.peakTempC !== null && summary.peakTempC >= 36) {
    parts.push(`afternoon heat peaks near ${summary.peakTempC}°C`)
  } else {
    parts.push("overall thermal and air quality conditions stay relatively manageable")
  }

  const joined = `${parts[0]}, and ${parts[1]}.`
  return joined.charAt(0).toUpperCase() + joined.slice(1)
}

export async function getSafeHoursForecast(
  location: EnvironmentalLocation,
  options?: { bypassCache?: boolean }
): Promise<{ ok: boolean; payload: SafeHoursPayload; error?: string | null }> {
  const [weatherRes, aqRes] = await Promise.all([
    getWeatherForecast48h(location, 48, { bypassCache: options?.bypassCache }),
    getAirQuality(location, 48, { bypassCache: options?.bypassCache }),
  ])

  const weatherPoints: HourlyForecastPoint[] =
    weatherRes.ok && weatherRes.data?.hourly ? weatherRes.data.hourly : []
  const aqPoints: AirQualityMetrics[] =
    aqRes.ok && aqRes.data?.hourlyForecast ? aqRes.data.hourlyForecast : []

  const aqByTime = new Map<string, AirQualityMetrics>()
  for (const pt of aqPoints) {
    if (pt.time) aqByTime.set(pt.time.slice(0, 16), pt)
  }

  const defaultProfile = getActivityProfile("general_outdoor")

  const hourly: SafeHoursHourlyRecord[] = weatherPoints.slice(0, 48).map((w, idx) => {
    const timeKey = w.time.slice(0, 16)
    const aq = aqByTime.get(timeKey) ?? null
    const dateKey = w.time.slice(0, 10)
    const hour = Number(w.time.slice(11, 13)) || 0
    const noaaHeatIndexC = computeNoaaHeatIndexC(w.temperature2m, w.relativeHumidity2m)
    const wetBulbC = computeStullWetBulbC(w.temperature2m, w.relativeHumidity2m)

    const base: Omit<SafeHoursHourlyRecord, "suitability" | "hazards"> = {
      time: w.time,
      dateKey,
      hour,
      hourLabel: formatHour12(hour),
      hourOffset: idx,
      temperature2m: w.temperature2m,
      apparentTemperature: w.apparentTemperature,
      relativeHumidity2m: w.relativeHumidity2m,
      noaaHeatIndexC,
      wetBulbC,
      precipitation: w.precipitation,
      rain: w.rain,
      precipitationProbability: w.precipitationProbability,
      windSpeed10m: w.windSpeed10m,
      windGusts10m: w.windGusts10m,
      windDirection10m: w.windDirection10m,
      cloudCover: w.cloudCover,
      uvIndex: w.uvIndex,
      weatherCode: w.weatherCode,
      weatherCondition: w.weatherCondition,
      isDay: w.isDay,
      usAqi: aq?.usAqi ?? null,
      usAqiCategory: aq?.usAqiCategory ?? null,
      pm25: aq?.pm25 ?? null,
      pm10: aq?.pm10 ?? null,
    }

    const evalRes = evaluateHourSuitability(base, defaultProfile)
    return { ...base, ...evalRes }
  })

  let peakTempC: number | null = null
  let peakTempTime: string | null = null
  let worstUsAqi: number | null = null
  let rainSum = 0
  let rainValidCount = 0
  let maxRainProbPct: number | null = null

  for (const h of hourly) {
    if (h.temperature2m !== null && (peakTempC === null || h.temperature2m > peakTempC)) {
      peakTempC = h.temperature2m
      peakTempTime = h.time
    }
    if (h.usAqi !== null && (worstUsAqi === null || h.usAqi > worstUsAqi)) {
      worstUsAqi = h.usAqi
    }
    const r = h.rain ?? h.precipitation
    if (r !== null) {
      rainSum += r
      rainValidCount++
    }
    if (
      h.precipitationProbability !== null &&
      (maxRainProbPct === null || h.precipitationProbability > maxRainProbPct)
    ) {
      maxRainProbPct = h.precipitationProbability
    }
  }

  const summary: SafeHoursSummaryStats = {
    peakTempC: peakTempC !== null ? round1(peakTempC) : null,
    peakTempTime,
    worstUsAqi: worstUsAqi !== null ? Math.round(worstUsAqi) : null,
    worstUsAqiCategory: describeUsAqiCategory(worstUsAqi),
    aqiStandard: "US EPA AQI",
    totalRain48hMm: rainValidCount > 0 ? round1(rainSum) : null,
    maxRainProbPct,
    floodRiskStatus: "Not assessed",
    floodRiskNote:
      "Validated terrain (DEM), drainage, and municipal flood models are not connected. Zero rainfall does not constitute a validated flood-risk assessment.",
  }

  const columns = buildTwoColumnForecast(hourly)

  const windowEval = findBestActivityWindows(hourly, {
    activityId: "general_outdoor",
    durationHours: 3,
    flexibleTiming: true,
  })

  const headlineStatus: SafeHoursPayload["hero"]["headlineStatus"] =
    hourly.length === 0
      ? "UNAVAILABLE"
      : windowEval.recommended
      ? "RECOMMENDED"
      : "NO_CLEAR_WINDOW"

  const nowIso = new Date().toISOString()
  const updatedTimeLabel = new Date(nowIso).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })

  const advisory = buildAdvisoryBanner(location, summary, hourly)
  const outlookSentence = buildHeroOutlookSentence(
    summary,
    windowEval.recommended,
    windowEval.reasonIfNone
  )

  const resolvedLocation = weatherRes.location ?? aqRes.location ?? location

  const payload: SafeHoursPayload = {
    location: resolvedLocation,
    generatedAt: nowIso,
    updatedTimeLabel,
    timezone: "Asia/Kolkata",
    horizon: {
      requestedHours: 48,
      returnedHours: hourly.length,
      startTime: hourly[0]?.time ?? null,
      endTime: hourly[hourly.length - 1]?.time ?? null,
      weatherCoverageCount: hourly.filter((h) => h.temperature2m !== null).length,
      airQualityCoverageCount: hourly.filter((h) => h.usAqi !== null).length,
    },
    advisory,
    hero: {
      headlineStatus,
      recommendedWindow: windowEval.recommended,
      outlookSentence,
    },
    columns,
    summary,
    hourly,
    provenance: {
      weatherProvider: weatherRes.provider.name,
      weatherFreshness: weatherRes.freshness,
      weatherClassification: weatherRes.dataClassification,
      weatherModelTimestamp: weatherRes.modelTimestamp,
      airQualityProvider: aqRes.provider.name,
      airQualityFreshness: aqRes.freshness,
      airQualityClassification: aqRes.dataClassification,
      airQualityModelTimestamp: aqRes.modelTimestamp,
      aqiStandardNote:
        "Air quality values are Copernicus CAMS model estimates reported on the US EPA AQI scale (not local CPCB station measurements).",
      limitations: [
        "Safe Hours is a planning guide showing relative environmental suitability, not a guarantee of personal safety.",
        "Weather data is Open-Meteo NWP forecast output; air quality is Copernicus CAMS model-estimated (~40 km grid).",
        "Official IMD, NDMA, and CPCB/SAFAR advisories always take priority.",
      ],
    },
  }

  return {
    ok: weatherRes.ok,
    payload,
    error: weatherRes.ok ? null : weatherRes.error?.message ?? "Weather forecast temporarily unavailable.",
  }
}
