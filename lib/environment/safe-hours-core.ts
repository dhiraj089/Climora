/**
 * Heat Shield India — Safe Hours Pure Client/Server Shared Engine.
 *
 * Zero Node.js or server-only imports so both client components (Planner mode)
 * and server API routes can share the exact same documented suitability rules
 * and activity window evaluation logic.
 */
import type { DataFreshness, EnvironmentalLocation } from "./types"

export type SuitabilityLevel = "best_time" | "fine" | "caution" | "avoid" | "unavailable"

export type DayPeriodKey = "morning" | "afternoon" | "evening" | "night"

export type SafeHoursActivityId =
  | "general_outdoor"
  | "walking"
  | "running"
  | "cycling"
  | "outdoor_workout"
  | "college_commute"
  | "office_commute"
  | "outdoor_work"
  | "travel"
  | "sports"

export interface SafeHoursActivityProfile {
  id: SafeHoursActivityId
  label: string
  exertion: "low" | "moderate" | "high"
  maxPreferredHeatC: number
  cautionHeatC: number
  avoidHeatC: number
  cautionWetBulbC: number
  avoidWetBulbC: number
  cautionUsAqi: number
  avoidUsAqi: number
  cautionRainMmH: number
  avoidRainMmH: number
  cautionRainProbPct: number
  cautionWindKmh: number
  avoidWindKmh: number
  cautionUv: number
  preferredHours: [number, number]
}

export const SAFE_HOURS_ACTIVITIES: SafeHoursActivityProfile[] = [
  {
    id: "general_outdoor",
    label: "General outdoor activity",
    exertion: "low",
    maxPreferredHeatC: 32,
    cautionHeatC: 34,
    avoidHeatC: 40,
    cautionWetBulbC: 27.5,
    avoidWetBulbC: 30,
    cautionUsAqi: 101,
    avoidUsAqi: 201,
    cautionRainMmH: 1.5,
    avoidRainMmH: 7.5,
    cautionRainProbPct: 60,
    cautionWindKmh: 30,
    avoidWindKmh: 45,
    cautionUv: 8,
    preferredHours: [6, 20],
  },
  {
    id: "walking",
    label: "Walking",
    exertion: "low",
    maxPreferredHeatC: 31,
    cautionHeatC: 34,
    avoidHeatC: 39,
    cautionWetBulbC: 27.5,
    avoidWetBulbC: 30,
    cautionUsAqi: 101,
    avoidUsAqi: 181,
    cautionRainMmH: 1.5,
    avoidRainMmH: 6,
    cautionRainProbPct: 55,
    cautionWindKmh: 30,
    avoidWindKmh: 45,
    cautionUv: 8,
    preferredHours: [5, 21],
  },
  {
    id: "running",
    label: "Running",
    exertion: "high",
    maxPreferredHeatC: 28,
    cautionHeatC: 31,
    avoidHeatC: 35,
    cautionWetBulbC: 25.5,
    avoidWetBulbC: 28,
    cautionUsAqi: 101,
    avoidUsAqi: 151,
    cautionRainMmH: 1,
    avoidRainMmH: 5,
    cautionRainProbPct: 50,
    cautionWindKmh: 28,
    avoidWindKmh: 40,
    cautionUv: 7,
    preferredHours: [5, 19],
  },
  {
    id: "cycling",
    label: "Cycling",
    exertion: "high",
    maxPreferredHeatC: 29,
    cautionHeatC: 32,
    avoidHeatC: 36,
    cautionWetBulbC: 26,
    avoidWetBulbC: 28.5,
    cautionUsAqi: 101,
    avoidUsAqi: 151,
    cautionRainMmH: 1,
    avoidRainMmH: 4,
    cautionRainProbPct: 45,
    cautionWindKmh: 24,
    avoidWindKmh: 36,
    cautionUv: 7,
    preferredHours: [5, 19],
  },
  {
    id: "outdoor_workout",
    label: "Outdoor workout",
    exertion: "high",
    maxPreferredHeatC: 29,
    cautionHeatC: 32,
    avoidHeatC: 36,
    cautionWetBulbC: 26,
    avoidWetBulbC: 28.5,
    cautionUsAqi: 101,
    avoidUsAqi: 151,
    cautionRainMmH: 1,
    avoidRainMmH: 5,
    cautionRainProbPct: 50,
    cautionWindKmh: 28,
    avoidWindKmh: 42,
    cautionUv: 7,
    preferredHours: [5, 20],
  },
  {
    id: "college_commute",
    label: "College commute",
    exertion: "low",
    maxPreferredHeatC: 33,
    cautionHeatC: 35,
    avoidHeatC: 40,
    cautionWetBulbC: 28,
    avoidWetBulbC: 30.5,
    cautionUsAqi: 101,
    avoidUsAqi: 201,
    cautionRainMmH: 2,
    avoidRainMmH: 8,
    cautionRainProbPct: 60,
    cautionWindKmh: 32,
    avoidWindKmh: 48,
    cautionUv: 8,
    preferredHours: [6, 20],
  },
  {
    id: "office_commute",
    label: "Office commute",
    exertion: "low",
    maxPreferredHeatC: 33,
    cautionHeatC: 35,
    avoidHeatC: 40,
    cautionWetBulbC: 28,
    avoidWetBulbC: 30.5,
    cautionUsAqi: 101,
    avoidUsAqi: 201,
    cautionRainMmH: 2,
    avoidRainMmH: 8,
    cautionRainProbPct: 60,
    cautionWindKmh: 32,
    avoidWindKmh: 48,
    cautionUv: 8,
    preferredHours: [7, 21],
  },
  {
    id: "outdoor_work",
    label: "Outdoor work",
    exertion: "high",
    maxPreferredHeatC: 30,
    cautionHeatC: 33,
    avoidHeatC: 37,
    cautionWetBulbC: 26.5,
    avoidWetBulbC: 29,
    cautionUsAqi: 101,
    avoidUsAqi: 151,
    cautionRainMmH: 1.5,
    avoidRainMmH: 6,
    cautionRainProbPct: 55,
    cautionWindKmh: 28,
    avoidWindKmh: 42,
    cautionUv: 7,
    preferredHours: [6, 18],
  },
  {
    id: "travel",
    label: "Travel",
    exertion: "low",
    maxPreferredHeatC: 33,
    cautionHeatC: 36,
    avoidHeatC: 41,
    cautionWetBulbC: 28,
    avoidWetBulbC: 31,
    cautionUsAqi: 101,
    avoidUsAqi: 201,
    cautionRainMmH: 2.5,
    avoidRainMmH: 10,
    cautionRainProbPct: 65,
    cautionWindKmh: 35,
    avoidWindKmh: 50,
    cautionUv: 9,
    preferredHours: [5, 22],
  },
  {
    id: "sports",
    label: "Sports",
    exertion: "high",
    maxPreferredHeatC: 29,
    cautionHeatC: 32,
    avoidHeatC: 36,
    cautionWetBulbC: 26,
    avoidWetBulbC: 28.5,
    cautionUsAqi: 101,
    avoidUsAqi: 151,
    cautionRainMmH: 1,
    avoidRainMmH: 4.5,
    cautionRainProbPct: 45,
    cautionWindKmh: 26,
    avoidWindKmh: 40,
    cautionUv: 7,
    preferredHours: [6, 19],
  },
]

export function getActivityProfile(id?: string | null): SafeHoursActivityProfile {
  return SAFE_HOURS_ACTIVITIES.find((a) => a.id === id) ?? SAFE_HOURS_ACTIVITIES[0]
}

export interface SafeHoursHourlyRecord {
  time: string
  dateKey: string
  hour: number
  hourLabel: string
  hourOffset: number
  temperature2m: number | null
  apparentTemperature: number | null
  relativeHumidity2m: number | null
  noaaHeatIndexC: number | null
  wetBulbC: number | null
  precipitation: number | null
  rain: number | null
  precipitationProbability: number | null
  windSpeed10m: number | null
  windGusts10m: number | null
  windDirection10m: number | null
  cloudCover: number | null
  uvIndex: number | null
  weatherCode: number | null
  weatherCondition: string | null
  isDay: boolean | null
  usAqi: number | null
  usAqiCategory: string | null
  pm25: number | null
  pm10: number | null
  suitability: SuitabilityLevel
  hazards: string[]
}

export interface SafeHoursPeriodRow {
  id: string
  periodKey: DayPeriodKey
  label: string
  timeRangeLabel: string
  dateNote: string | null
  isPartial: boolean
  hourCount: number
  startTempC: number | null
  endTempC: number | null
  minTempC: number | null
  maxTempC: number | null
  peakApparentTempC: number | null
  maxUsAqi: number | null
  totalRainMm: number | null
  maxRainProbPct: number | null
  maxWindKmh: number | null
  maxUvIndex: number | null
  suitability: SuitabilityLevel
  badgeLabel: string
  summary: string
  hours: SafeHoursHourlyRecord[]
}

export interface SafeHoursColumn {
  id: string
  dayName: string
  dateShort: string
  spanNote: string | null
  rows: SafeHoursPeriodRow[]
}

export interface ActivityWindowResult {
  activityId: SafeHoursActivityId
  activityLabel: string
  dateKey: string
  dayName: string
  dateShort: string
  startTime: string
  endTime: string
  timeRangeLabel: string
  headlineLabel: string
  durationHours: number
  minTempC: number | null
  maxTempC: number | null
  peakApparentTempC: number | null
  maxUsAqi: number | null
  aqiStandard: "US EPA AQI"
  maxRainProbabilityPct: number | null
  totalRainMm: number | null
  suitability: SuitabilityLevel
  precautions: string[]
  dataAvailability: "COMPLETE" | "PARTIAL"
  explanation: string
}

export interface SafeHoursSummaryStats {
  peakTempC: number | null
  peakTempTime: string | null
  worstUsAqi: number | null
  worstUsAqiCategory: string | null
  aqiStandard: "US EPA AQI"
  totalRain48hMm: number | null
  maxRainProbPct: number | null
  floodRiskStatus: "Not assessed"
  floodRiskNote: string
}

export interface SafeHoursAdvisory {
  heading: string
  message: string
  severity: "info" | "caution" | "elevated"
  isOfficialWarning: false
}

export interface SafeHoursPayload {
  location: EnvironmentalLocation
  generatedAt: string
  updatedTimeLabel: string
  timezone: string
  horizon: {
    requestedHours: number
    returnedHours: number
    startTime: string | null
    endTime: string | null
    weatherCoverageCount: number
    airQualityCoverageCount: number
  }
  advisory: SafeHoursAdvisory
  hero: {
    headlineStatus: "RECOMMENDED" | "NO_CLEAR_WINDOW" | "UNAVAILABLE"
    recommendedWindow: ActivityWindowResult | null
    outlookSentence: string
  }
  columns: SafeHoursColumn[]
  summary: SafeHoursSummaryStats
  hourly: SafeHoursHourlyRecord[]
  provenance: {
    weatherProvider: string
    weatherFreshness: DataFreshness
    weatherClassification: string
    weatherModelTimestamp: string | null
    airQualityProvider: string
    airQualityFreshness: DataFreshness
    airQualityClassification: string
    airQualityModelTimestamp: string | null
    aqiStandardNote: string
    limitations: string[]
  }
}

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
]

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

export function parseDateKey(dateKey: string): {
  year: number
  month: number
  day: number
  weekday: string
  short: string
} {
  const [y, m, d] = dateKey.split("-").map(Number)
  const utc = new Date(Date.UTC(y, (m || 1) - 1, d || 1))
  return {
    year: y,
    month: m,
    day: d,
    weekday: WEEKDAY_NAMES[utc.getUTCDay()] ?? "",
    short: `${d} ${MONTH_SHORT[(m || 1) - 1] ?? ""}`,
  }
}

export function formatHour12(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24
  const suffix = h >= 12 ? "PM" : "AM"
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12} ${suffix}`
}

export function formatHourRange(startHour24: number, endHour24Exclusive: number): string {
  const s = ((startHour24 % 24) + 24) % 24
  const e = ((endHour24Exclusive % 24) + 24) % 24
  const sSuffix = s >= 12 ? "PM" : "AM"
  const eSuffix = e >= 12 ? "PM" : "AM"
  const s12 = s % 12 === 0 ? 12 : s % 12
  const e12 = e % 12 === 0 ? 12 : e % 12
  if (sSuffix === eSuffix) {
    return `${s12} – ${e12} ${eSuffix}`
  }
  return `${s12} ${sSuffix} – ${e12} ${eSuffix}`
}

export function round1(val: number): number {
  return Math.round(val * 10) / 10
}

export function suitabilityRank(level: SuitabilityLevel): number {
  switch (level) {
    case "best_time":
      return 0
    case "fine":
      return 1
    case "caution":
      return 2
    case "avoid":
      return 3
    case "unavailable":
      return 4
  }
}

export function suitabilityBadgeLabel(level: SuitabilityLevel): string {
  switch (level) {
    case "best_time":
      return "Best time"
    case "fine":
      return "Fine"
    case "caution":
      return "Caution"
    case "avoid":
      return "Avoid"
    case "unavailable":
      return "Unavailable"
  }
}

export function evaluateHourSuitability(
  record: Omit<SafeHoursHourlyRecord, "suitability" | "hazards">,
  profile: SafeHoursActivityProfile
): { suitability: SuitabilityLevel; hazards: string[] } {
  const hazards: string[] = []

  if (record.temperature2m === null && record.apparentTemperature === null) {
    return { suitability: "unavailable", hazards: ["Weather forecast unavailable"] }
  }

  let worst: SuitabilityLevel = "fine"
  const elevate = (next: SuitabilityLevel) => {
    if (suitabilityRank(next) > suitabilityRank(worst)) {
      worst = next
    }
  }

  const heatMetric =
    record.noaaHeatIndexC ?? record.apparentTemperature ?? record.temperature2m ?? 0
  const airTemp = record.temperature2m ?? heatMetric

  if (
    heatMetric >= profile.avoidHeatC ||
    airTemp >= profile.avoidHeatC ||
    (record.wetBulbC !== null && record.wetBulbC >= profile.avoidWetBulbC)
  ) {
    elevate("avoid")
    hazards.push("high_heat")
  } else if (
    heatMetric >= profile.cautionHeatC ||
    airTemp >= profile.cautionHeatC ||
    (record.wetBulbC !== null && record.wetBulbC >= profile.cautionWetBulbC)
  ) {
    elevate("caution")
    hazards.push("warm_heat")
  } else if (airTemp <= -2) {
    elevate("avoid")
    hazards.push("extreme_cold")
  } else if (airTemp <= 5) {
    elevate("caution")
    hazards.push("cold_conditions")
  }

  if (record.usAqi === null) {
    hazards.push("missing_aqi")
    elevate("caution")
  } else if (record.usAqi >= profile.avoidUsAqi) {
    elevate("avoid")
    hazards.push("poor_aqi_high")
  } else if (record.usAqi >= profile.cautionUsAqi) {
    elevate("caution")
    hazards.push("elevated_aqi")
  }

  const rainAmt = record.rain ?? record.precipitation
  const isThunderstorm = record.weatherCode !== null && record.weatherCode >= 95
  if (isThunderstorm || (rainAmt !== null && rainAmt >= profile.avoidRainMmH)) {
    elevate("avoid")
    hazards.push(isThunderstorm ? "thunderstorm" : "heavy_rain")
  } else if (
    (rainAmt !== null && rainAmt >= profile.cautionRainMmH) ||
    (record.precipitationProbability !== null &&
      record.precipitationProbability >= profile.cautionRainProbPct)
  ) {
    elevate("caution")
    hazards.push("rain_likely")
  }

  if (
    (record.windSpeed10m !== null && record.windSpeed10m >= profile.avoidWindKmh) ||
    (record.windGusts10m !== null && record.windGusts10m >= profile.avoidWindKmh + 18)
  ) {
    elevate("avoid")
    hazards.push("strong_wind")
  } else if (
    (record.windSpeed10m !== null && record.windSpeed10m >= profile.cautionWindKmh) ||
    (record.windGusts10m !== null && record.windGusts10m >= profile.cautionWindKmh + 15)
  ) {
    elevate("caution")
    hazards.push("breezy")
  }

  if (record.isDay !== false && record.uvIndex !== null && record.uvIndex >= profile.cautionUv) {
    elevate("caution")
    hazards.push("high_uv")
  }

  const [prefStart, prefEnd] = profile.preferredHours
  const inPreferredHours = record.hour >= prefStart && record.hour <= prefEnd
  if (
    worst === "fine" &&
    hazards.length === 0 &&
    inPreferredHours &&
    heatMetric <= profile.maxPreferredHeatC &&
    airTemp >= 10 &&
    record.usAqi !== null &&
    record.usAqi <= 100
  ) {
    worst = "best_time"
  }

  return { suitability: worst, hazards }
}

export function findBestActivityWindows(
  hourly: SafeHoursHourlyRecord[],
  options?: {
    activityId?: SafeHoursActivityId
    durationHours?: number
    preferredDate?: string | null
    preferredPeriod?: DayPeriodKey | "any"
    flexibleTiming?: boolean
  }
): {
  recommended: ActivityWindowResult | null
  alternative: ActivityWindowResult | null
  reasonIfNone: string | null
} {
  const profile = getActivityProfile(options?.activityId)
  const duration = Math.min(Math.max(Math.trunc(options?.durationHours ?? 3), 1), 6)
  const preferredDate = options?.preferredDate || null
  const preferredPeriod = options?.preferredPeriod ?? "any"
  const flexibleTiming = options?.flexibleTiming ?? true

  if (!hourly || hourly.length === 0) {
    return {
      recommended: null,
      alternative: null,
      reasonIfNone: "Forecast hourly records are currently unavailable.",
    }
  }

  const reevaluated = hourly.map((h) => {
    const res = evaluateHourSuitability(h, profile)
    return { ...h, suitability: res.suitability, hazards: res.hazards }
  })

  const matchesPeriod = (hour: number, period: DayPeriodKey | "any"): boolean => {
    if (period === "any") return true
    if (period === "morning") return hour >= 6 && hour < 12
    if (period === "afternoon") return hour >= 12 && hour < 17
    if (period === "evening") return hour >= 17 && hour < 22
    return hour >= 22 || hour < 6
  }

  interface Candidate {
    startIdx: number
    endIdx: number
    slice: SafeHoursHourlyRecord[]
    worstSuitability: SuitabilityLevel
    matchesPrefs: boolean
    rankPenalty: number
  }

  const candidates: Candidate[] = []

  for (let i = 0; i <= reevaluated.length - duration; i++) {
    const slice = reevaluated.slice(i, i + duration)

    const tempValid = slice.filter((h) => h.temperature2m !== null).length
    const aqiValid = slice.filter((h) => h.usAqi !== null).length
    if (tempValid < duration || aqiValid < Math.ceil(duration * 0.8)) {
      continue
    }

    let worst: SuitabilityLevel = "best_time"
    for (const h of slice) {
      if (suitabilityRank(h.suitability) > suitabilityRank(worst)) {
        worst = h.suitability
      }
    }

    if (worst === "avoid" || worst === "unavailable") {
      continue
    }

    const startsInSleepHours =
      preferredPeriod === "any" && slice.some((h) => h.hour >= 0 && h.hour <= 4)
    if (startsInSleepHours) {
      continue
    }

    const first = slice[0]
    const dateMatch = !preferredDate || first.dateKey === preferredDate
    const periodMatch = slice.every((h) => matchesPeriod(h.hour, preferredPeriod))
    const matchesPrefs = dateMatch && periodMatch

    if (!matchesPrefs && !flexibleTiming) {
      continue
    }

    const avgHeat =
      slice.reduce((acc, h) => acc + (h.apparentTemperature ?? h.temperature2m ?? 30), 0) /
      slice.length
    const maxAqi = Math.max(...slice.map((h) => h.usAqi ?? 100))
    const maxRainProb = Math.max(...slice.map((h) => h.precipitationProbability ?? 0))
    const totalRain = slice.reduce((acc, h) => acc + (h.rain ?? h.precipitation ?? 0), 0)

    const [prefStart, prefEnd] = profile.preferredHours
    const outOfActivityHours = slice.some((h) => h.hour < prefStart || h.hour > prefEnd)

    let penalty = 0
    if (worst === "caution") penalty += 200
    else if (worst === "fine") penalty += 40
    if (!matchesPrefs) penalty += 120
    if (outOfActivityHours) penalty += 60
    penalty += Math.abs(avgHeat - 22) * 1.4
    penalty += (maxAqi / 100) * 18
    penalty += (maxRainProb / 100) * 15
    penalty += totalRain * 10
    penalty += i * 0.15

    candidates.push({
      startIdx: i,
      endIdx: i + duration - 1,
      slice,
      worstSuitability: worst,
      matchesPrefs,
      rankPenalty: penalty,
    })
  }

  const lowerRiskCandidates = candidates.filter(
    (c) => c.worstSuitability === "best_time" || c.worstSuitability === "fine"
  )

  if (lowerRiskCandidates.length === 0) {
    const anyWeather = reevaluated.some((h) => h.temperature2m !== null)
    const anyAqi = reevaluated.some((h) => h.usAqi !== null)
    if (!anyWeather || !anyAqi) {
      return {
        recommended: null,
        alternative: null,
        reasonIfNone:
          "Key weather or air quality forecast data is missing, so a lower-risk window cannot be verified.",
      }
    }
    const maxAqi48 = Math.max(...reevaluated.map((h) => h.usAqi ?? 0))
    const maxHeat48 = Math.max(
      ...reevaluated.map((h) => h.apparentTemperature ?? h.temperature2m ?? 0)
    )
    const reasons: string[] = []
    if (maxAqi48 >= profile.cautionUsAqi) {
      reasons.push(`elevated model-estimated air pollution (US AQI up to ${Math.round(maxAqi48)})`)
    }
    if (maxHeat48 >= profile.cautionHeatC) {
      reasons.push(`persistent heat (feels like up to ${round1(maxHeat48)}°C)`)
    }
    const reasonText =
      reasons.length > 0
        ? `No clearly lower-risk window identified across the next 48 hours due to ${reasons.join(" and ")}.`
        : "No clearly lower-risk window matched your selected timing and activity criteria."
    return {
      recommended: null,
      alternative: null,
      reasonIfNone: reasonText,
    }
  }

  lowerRiskCandidates.sort((a, b) => a.rankPenalty - b.rankPenalty)
  const best = lowerRiskCandidates[0]
  const alt =
    lowerRiskCandidates.find((c) => Math.abs(c.startIdx - best.startIdx) >= duration + 2) ?? null

  const toResult = (cand: Candidate): ActivityWindowResult => {
    const first = cand.slice[0]
    const last = cand.slice[cand.slice.length - 1]
    const parsed = parseDateKey(first.dateKey)
    const endHourExclusive = (last.hour + 1) % 24
    const timeRangeLabel = formatHourRange(first.hour, endHourExclusive)
    const temps = cand.slice.map((h) => h.temperature2m).filter((v): v is number => v !== null)
    const appTemps = cand.slice
      .map((h) => h.apparentTemperature)
      .filter((v): v is number => v !== null)
    const aqis = cand.slice.map((h) => h.usAqi).filter((v): v is number => v !== null)
    const rainProbs = cand.slice
      .map((h) => h.precipitationProbability)
      .filter((v): v is number => v !== null)
    const rainAmts = cand.slice
      .map((h) => h.rain ?? h.precipitation)
      .filter((v): v is number => v !== null)

    const minTempC = temps.length ? round1(Math.min(...temps)) : null
    const maxTempC = temps.length ? round1(Math.max(...temps)) : null
    const peakApparentTempC = appTemps.length ? round1(Math.max(...appTemps)) : null
    const maxUsAqi = aqis.length ? Math.round(Math.max(...aqis)) : null
    const maxRainProbabilityPct = rainProbs.length ? Math.round(Math.max(...rainProbs)) : null
    const totalRainMm = rainAmts.length ? round1(rainAmts.reduce((a, b) => a + b, 0)) : null

    const precautions: string[] = [
      "Relative environmental suitability based on Open-Meteo NWP and CAMS forecasts — not a guarantee of personal safety.",
    ]
    if (peakApparentTempC !== null && peakApparentTempC >= 30) {
      precautions.push("Carry drinking water and take shaded breaks during exertion.")
    }
    if (maxUsAqi !== null && maxUsAqi > 50) {
      precautions.push(
        `Model-estimated US AQI up to ${maxUsAqi} (Moderate); sensitive individuals should pace strenuous activity.`
      )
    }
    if (maxRainProbabilityPct !== null && maxRainProbabilityPct >= 30) {
      precautions.push(`Light rain possible (${maxRainProbabilityPct}% chance); carry rain protection.`)
    }

    const parts: string[] = []
    if (minTempC !== null && maxTempC !== null) {
      parts.push(
        minTempC === maxTempC
          ? `temperatures around ${Math.round(minTempC)}°C`
          : `temperatures between ${Math.round(minTempC)}°C and ${Math.round(maxTempC)}°C`
      )
    }
    if (maxUsAqi !== null) {
      parts.push(`model-estimated US AQI ≤ ${maxUsAqi}`)
    }
    if (totalRainMm !== null && totalRainMm < 0.5) {
      parts.push("dry conditions")
    }

    return {
      activityId: profile.id,
      activityLabel: profile.label,
      dateKey: first.dateKey,
      dayName: parsed.weekday,
      dateShort: parsed.short,
      startTime: first.time,
      endTime: last.time,
      timeRangeLabel,
      headlineLabel: `${parsed.weekday}, ${timeRangeLabel}`,
      durationHours: cand.slice.length,
      minTempC,
      maxTempC,
      peakApparentTempC,
      maxUsAqi,
      aqiStandard: "US EPA AQI",
      maxRainProbabilityPct,
      totalRainMm,
      suitability: cand.worstSuitability,
      precautions,
      dataAvailability: aqis.length === cand.slice.length ? "COMPLETE" : "PARTIAL",
      explanation: `Selected for ${profile.label.toLowerCase()} with ${parts.join(", ")}.`,
    }
  }

  return {
    recommended: toResult(best),
    alternative: alt ? toResult(alt) : null,
    reasonIfNone: null,
  }
}
