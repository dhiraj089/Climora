/**
 * Heat Shield India — Phase 6.3 Centralized Historical Climate Timeline Service.
 *
 * Single source of truth for the Historical Climate Timeline page:
 *  - Serves the 20-city 2021–2025 synthetic archive directly from the read-only
 *    SQLite store (`data/weather/heatshield_weather.sqlite`, 1,200 monthly rows
 *    and 36,520 daily rows) with strict `SYNTHETIC` provenance labeling.
 *  - Serves optional authentic 2021–2025 historical weather reanalysis via the
 *    Open-Meteo Historical Weather API (ECMWF ERA5 / ERA5-Land) for Indian
 *    locations outside the 20-city archive, cached per-coordinate with request
 *    deduplication and strictly labeled `REANALYSIS`.
 *  - Never silently mixes synthetic and reanalysis datasets.
 *  - Never fabricates missing years (e.g., 2020 or 2026) or unavailable fields
 *    (e.g., satellite proxies or particulate matter for ERA5 reanalysis).
 */
import { indiaCityRegistry } from "@/lib/weather/cities"
import { getWeatherDb, toPlainRows } from "@/lib/weather/store"
import type { WeatherDailyRecord, WeatherMonthlyRecord } from "@/lib/weather/types"
import { CACHE_TTL_SECONDS, envCache } from "./cache"
import { fetchOfficialProviderJson } from "./http"
import { PROVIDERS } from "./provenance"
import type { EnvironmentalLocation } from "./types"
import {
  HIGH_HEAT_THRESHOLD_C,
  HISTORICAL_ARCHIVE_YEARS,
  type AnnualMetricDelta,
  type AnnualSummaryCardValues,
  type ComparisonTableRow,
  type HistoricalArchiveYear,
  type HistoricalDailySlicePayload,
  type HistoricalInsightItem,
  type HistoricalMonthlyRow,
  type HistoricalProvenance,
  type HistoricalTimelinePayload,
  type NotableHistoricalEvent,
  type SeasonChartPoint,
  type SeasonalTimelineSection,
  type SupportedArchiveCity,
  type SupportingDayRecord,
} from "./historical-timeline-types"

const ARCHIVE_START_DATE = "2021-01-01"
const ARCHIVE_END_DATE = "2025-12-31"
const OPEN_METEO_ARCHIVE_ENDPOINT = "https://archive-api.open-meteo.com/v1/archive"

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
] as const

const MONTH_SHORTS = [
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
] as const

/**
 * Documented Indian NAQI 24-hour particulate sub-index breakpoints (CPCB).
 * Applied strictly to 24-hour daily PM2.5 and PM10 values as a PARTIAL
 * particulate-only estimate (excludes NO2, SO2, CO, O3).
 */
const NAQI_PM25_BREAKPOINTS: ReadonlyArray<[number, number, number, number]> = [
  [0, 30, 0, 50],
  [30, 60, 51, 100],
  [60, 90, 101, 200],
  [90, 120, 201, 300],
  [120, 250, 301, 400],
  [250, 380, 401, 500],
]

const NAQI_PM10_BREAKPOINTS: ReadonlyArray<[number, number, number, number]> = [
  [0, 50, 0, 50],
  [50, 100, 51, 100],
  [100, 250, 101, 200],
  [250, 350, 201, 300],
  [350, 430, 301, 400],
  [430, 510, 401, 500],
]

function linearSubIndex(
  conc: number,
  table: ReadonlyArray<[number, number, number, number]>
): number | null {
  if (!Number.isFinite(conc) || conc < 0) return null
  for (const [cLow, cHigh, iLow, iHigh] of table) {
    if (conc <= cHigh) {
      const span = cHigh - cLow
      if (span <= 0) return iLow
      return iLow + ((iHigh - iLow) / span) * (conc - cLow)
    }
  }
  return 500
}

export function computeDailyParticulateAqiEstimate(
  pm25: number | null,
  pm10: number | null
): number | null {
  const s25 = pm25 !== null ? linearSubIndex(pm25, NAQI_PM25_BREAKPOINTS) : null
  const s10 = pm10 !== null ? linearSubIndex(pm10, NAQI_PM10_BREAKPOINTS) : null
  if (s25 === null && s10 === null) return null
  if (s25 === null) return Math.round(s10!)
  if (s10 === null) return Math.round(s25)
  return Math.round(Math.max(s25, s10))
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}

function validNum(v: unknown, min = -Infinity, max = Infinity): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null
  if (v < min || v > max) return null
  return v
}

function meanOf(nums: Array<number | null | undefined>): number | null {
  let sum = 0
  let count = 0
  for (const n of nums) {
    if (typeof n === "number" && Number.isFinite(n)) {
      sum += n
      count += 1
    }
  }
  return count > 0 ? sum / count : null
}

function sumOf(nums: Array<number | null | undefined>): number | null {
  let sum = 0
  let count = 0
  for (const n of nums) {
    if (typeof n === "number" && Number.isFinite(n)) {
      sum += n
      count += 1
    }
  }
  return count > 0 ? sum : null
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split("-")
  if (parts.length !== 3) return isoDate
  const m = Number(parts[1])
  const d = Number(parts[2])
  const mShort = MONTH_SHORTS[m - 1] ?? parts[1]
  return `${mShort} ${String(d).padStart(2, "0")}`
}

function formatDateRangeBadge(startIso: string, endIso: string): string {
  if (startIso === endIso) return formatShortDate(startIso)
  const s = startIso.split("-")
  const e = endIso.split("-")
  if (s.length === 3 && e.length === 3 && s[1] === e[1]) {
    const mShort = MONTH_SHORTS[Number(s[1]) - 1] ?? s[1]
    return `${mShort} ${Number(s[2])} – ${mShort} ${Number(e[2])}`
  }
  return `${formatShortDate(startIso)} – ${formatShortDate(endIso)}`
}

interface NormalizedCityArchive {
  provenance: HistoricalProvenance
  dailyByYear: Map<number, SupportingDayRecord[]>
  monthlyAll: HistoricalMonthlyRow[]
  totalArchiveMonthlyRecords: number
  totalArchiveDailyRecords: number
}

function getSupportedArchiveCities(): SupportedArchiveCity[] {
  return indiaCityRegistry.listCities().map((c) => ({
    cityId: c.city_id,
    city: c.city,
    state: c.state,
    latitude: c.latitude,
    longitude: c.longitude,
    monthlyRecordCount: c.monthly_record_count,
    dailyRecordCount: c.daily_record_count,
  }))
}

/**
 * Loads validated synthetic 5-year archive records for one of the 20 original cities
 * from the read-only SQLite store, cached in memory per city.
 */
function loadSyntheticCityArchive(cityId: string): NormalizedCityArchive {
  const cacheKey = `hist_timeline:synthetic:v1:${cityId}`
  const hit = envCache.getFresh<NormalizedCityArchive>(cacheKey)
  if (hit) return hit.value

  const db = getWeatherDb()
  const countsRow = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM weather_monthly) AS monthly_total,
        (SELECT COUNT(*) FROM weather_daily) AS daily_total`
    )
    .get() as { monthly_total: number; daily_total: number }

  const rawDaily = toPlainRows<WeatherDailyRecord>(
    db
      .prepare(
        `SELECT city_id, city, state, country, latitude, longitude, date, year, month,
                air_temp_mean_c, air_temp_min_c, air_temp_max_c, humidity_pct, rainfall_mm,
                wind_speed_kmh, cloud_cover_pct, solar_radiation_mj_m2_day,
                pm25_ug_m3, pm10_ug_m3, data_status, source
         FROM weather_daily
         WHERE city_id = ? AND year BETWEEN 2021 AND 2025
         ORDER BY date ASC`
      )
      .all(cityId)
  )

  const rawMonthly = toPlainRows<WeatherMonthlyRecord>(
    db
      .prepare(
        `SELECT city_id, city, state, country, latitude, longitude, year, month, month_start, days_in_month,
                air_temp_mean_c, air_temp_min_mean_c, air_temp_max_mean_c, air_temp_peak_c,
                humidity_mean_pct, rainfall_total_mm, wind_speed_mean_kmh, cloud_cover_mean_pct,
                solar_radiation_mean_mj_m2_day, lst_day_mean_c, lst_night_mean_c,
                ndvi, ndbi, ndwi, pm25_mean_ug_m3, pm10_mean_ug_m3, data_status, source
         FROM weather_monthly
         WHERE city_id = ? AND year BETWEEN 2021 AND 2025
         ORDER BY year ASC, month ASC`
      )
      .all(cityId)
  )

  // Deduplicate & validate daily rows
  const seenDates = new Set<string>()
  const dailyByYear = new Map<number, SupportingDayRecord[]>()
  const dailyByYearMonth = new Map<string, SupportingDayRecord[]>()

  for (const r of rawDaily) {
    if (!r.date || seenDates.has(r.date)) continue
    seenDates.add(r.date)

    const tMin = validNum(r.air_temp_min_c, -40, 60)
    const tMean = validNum(r.air_temp_mean_c, -40, 60)
    const tMax = validNum(r.air_temp_max_c, -40, 60)
    if (tMin !== null && tMax !== null && tMin > tMax) continue

    const pm25 = validNum(r.pm25_ug_m3, 0, 1500)
    const pm10 = validNum(r.pm10_ug_m3, 0, 2500)

    const day: SupportingDayRecord = {
      date: r.date,
      airTempMeanC: tMean !== null ? round2(tMean) : null,
      airTempMinC: tMin !== null ? round2(tMin) : null,
      airTempMaxC: tMax !== null ? round2(tMax) : null,
      rainfallMm: validNum(r.rainfall_mm, 0, 1500),
      humidityPct: validNum(r.humidity_pct, 0, 100),
      windSpeedKmh: validNum(r.wind_speed_kmh, 0, 250),
      cloudCoverPct: validNum(r.cloud_cover_pct, 0, 100),
      solarRadiationMj: validNum(r.solar_radiation_mj_m2_day, 0, 45),
      pm25UgM3: pm25 !== null ? round2(pm25) : null,
      pm10UgM3: pm10 !== null ? round2(pm10) : null,
      particulateAqiEst: computeDailyParticulateAqiEstimate(pm25, pm10),
    }

    const yList = dailyByYear.get(r.year) ?? []
    yList.push(day)
    dailyByYear.set(r.year, yList)

    const ymKey = `${r.year}-${r.month}`
    const ymList = dailyByYearMonth.get(ymKey) ?? []
    ymList.push(day)
    dailyByYearMonth.set(ymKey, ymList)
  }

  // Deduplicate & validate monthly rows
  const seenMonths = new Set<string>()
  const monthlyAll: HistoricalMonthlyRow[] = []

  for (const m of rawMonthly) {
    const ymKey = `${m.year}-${m.month}`
    if (seenMonths.has(ymKey) || m.month < 1 || m.month > 12) continue
    seenMonths.add(ymKey)

    const days = dailyByYearMonth.get(ymKey) ?? []
    const monthlyPartAqi = meanOf(days.map((d) => d.particulateAqiEst))
    const highHeatCount = days.filter(
      (d) => d.airTempMaxC !== null && d.airTempMaxC >= HIGH_HEAT_THRESHOLD_C
    ).length

    monthlyAll.push({
      year: m.year,
      month: m.month,
      monthName: MONTH_NAMES[m.month - 1],
      monthShort: MONTH_SHORTS[m.month - 1],
      monthStart: m.month_start,
      daysInMonth: m.days_in_month,
      airTempMeanC: validNum(m.air_temp_mean_c, -40, 60),
      airTempMinMeanC: validNum(m.air_temp_min_mean_c, -40, 60),
      airTempMaxMeanC: validNum(m.air_temp_max_mean_c, -40, 60),
      airTempPeakC: validNum(m.air_temp_peak_c, -40, 60),
      rainfallTotalMm: validNum(m.rainfall_total_mm, 0, 10000),
      humidityMeanPct: validNum(m.humidity_mean_pct, 0, 100),
      windSpeedMeanKmh: validNum(m.wind_speed_mean_kmh, 0, 250),
      cloudCoverMeanPct: validNum(m.cloud_cover_mean_pct, 0, 100),
      solarRadiationMeanMj: validNum(m.solar_radiation_mean_mj_m2_day, 0, 45),
      lstDayMeanC: validNum(m.lst_day_mean_c, -40, 85),
      lstNightMeanC: validNum(m.lst_night_mean_c, -40, 70),
      ndvi: validNum(m.ndvi, -1, 1),
      ndbi: validNum(m.ndbi, -1, 1),
      ndwi: validNum(m.ndwi, -1, 1),
      pm25MeanUgM3: validNum(m.pm25_mean_ug_m3, 0, 1500),
      pm10MeanUgM3: validNum(m.pm10_mean_ug_m3, 0, 2500),
      particulateAqiEst: monthlyPartAqi !== null ? Math.round(monthlyPartAqi) : null,
      highHeatDays: days.length > 0 ? highHeatCount : null,
      dataStatus: "SYNTHETIC",
      source: m.source || "HeatShield synthetic generator v1",
    })
  }

  const provenance: HistoricalProvenance = {
    sourceMode: "synthetic_archive",
    dataClassification: "SYNTHETIC",
    isSynthetic: true,
    badgeLabel: "Synthetic Weather Archive · 2021–2025",
    shortLabel: "Simulated Dataset",
    provider: PROVIDERS.HISTORICAL_SYNTHETIC,
    coveragePeriod: "2021-01-01 to 2025-12-31",
    spatialResolution: "Approximate city-center coordinates (20-city development archive)",
    aqiMethodologyNote:
      "Particulate AQI (Est.) is derived strictly from daily synthetic PM2.5 and PM10 using 24-hour Indian NAQI particulate sub-index breakpoints (excludes NO₂, SO₂, CO, O₃). Not official CPCB AQI.",
    highHeatThresholdNote: `High-Heat Days count days with daily max air temperature ≥ ${HIGH_HEAT_THRESHOLD_C}°C (experimental threshold; not an official IMD heatwave classification).`,
    limitations: [
      "SYNTHETIC development data generated with seeded seasonal patterns (seed 20261208) — not verified historical observations or satellite retrievals.",
      "Monthly LST, NDVI, NDBI and NDWI are heuristic synthetic proxies and are not interpolated into daily satellite values.",
      "Do not treat 5-year synthetic patterns as evidence of real-world climate change or verified flood/heatwave incidents.",
    ],
  }

  const normalized: NormalizedCityArchive = {
    provenance,
    dailyByYear,
    monthlyAll,
    totalArchiveMonthlyRecords: countsRow?.monthly_total ?? 1200,
    totalArchiveDailyRecords: countsRow?.daily_total ?? 36520,
  }

  envCache.set(cacheKey, normalized, CACHE_TTL_SECONDS.historicalLocal)
  return normalized
}

interface OpenMeteoArchiveRaw {
  daily?: {
    time?: string[]
    temperature_2m_max?: Array<number | null>
    temperature_2m_min?: Array<number | null>
    temperature_2m_mean?: Array<number | null>
    precipitation_sum?: Array<number | null>
    wind_speed_10m_max?: Array<number | null>
    relative_humidity_2m_mean?: Array<number | null>
    cloud_cover_mean?: Array<number | null>
    shortwave_radiation_sum?: Array<number | null>
  }
}

/**
 * Fetches and caches authentic 2021–2025 historical weather reanalysis from
 * Open-Meteo Historical Weather API (ECMWF ERA5 / ERA5-Land) for Indian cities
 * outside the 20-city synthetic archive.
 */
async function loadOpenMeteoReanalysisArchive(
  location: EnvironmentalLocation
): Promise<NormalizedCityArchive> {
  const latKey = location.latitude.toFixed(3)
  const lonKey = location.longitude.toFixed(3)
  const cacheKey = `hist_timeline:era5:v1:${latKey}:${lonKey}`

  const fresh = envCache.getFresh<NormalizedCityArchive>(cacheKey)
  if (fresh) return fresh.value

  return envCache.dedupe(cacheKey, async () => {
    const params = new URLSearchParams({
      latitude: String(location.latitude),
      longitude: String(location.longitude),
      start_date: ARCHIVE_START_DATE,
      end_date: ARCHIVE_END_DATE,
      daily: [
        "temperature_2m_max",
        "temperature_2m_min",
        "temperature_2m_mean",
        "precipitation_sum",
        "wind_speed_10m_max",
        "relative_humidity_2m_mean",
        "cloud_cover_mean",
        "shortwave_radiation_sum",
      ].join(","),
      timezone: "Asia/Kolkata",
    })

    const url = `${OPEN_METEO_ARCHIVE_ENDPOINT}?${params.toString()}`
    let payload: OpenMeteoArchiveRaw

    try {
      const res = await fetchOfficialProviderJson<OpenMeteoArchiveRaw>(url, {
        providerKey: "open_meteo_archive",
        timeoutMs: 14000,
        maxRetries: 2,
      })
      payload = res.data
    } catch (err) {
      const stale = envCache.getStale<NormalizedCityArchive>(cacheKey)
      if (stale) return stale.value
      throw err
    }

    const times = payload.daily?.time ?? []
    const tMaxArr = payload.daily?.temperature_2m_max ?? []
    const tMinArr = payload.daily?.temperature_2m_min ?? []
    const tMeanArr = payload.daily?.temperature_2m_mean ?? []
    const rainArr = payload.daily?.precipitation_sum ?? []
    const windArr = payload.daily?.wind_speed_10m_max ?? []
    const rhArr = payload.daily?.relative_humidity_2m_mean ?? []
    const cloudArr = payload.daily?.cloud_cover_mean ?? []
    const solarArr = payload.daily?.shortwave_radiation_sum ?? []

    if (times.length === 0) {
      throw new Error("Open-Meteo Historical Weather API returned no daily records for this location.")
    }

    const dailyByYear = new Map<number, SupportingDayRecord[]>()
    const dailyByYearMonth = new Map<string, SupportingDayRecord[]>()

    for (let i = 0; i < times.length; i++) {
      const iso = times[i]
      if (!iso) continue
      const parts = iso.split("-")
      const year = Number(parts[0])
      const month = Number(parts[1])
      if (year < 2021 || year > 2025 || month < 1 || month > 12) continue

      const tMin = validNum(tMinArr[i], -50, 60)
      const tMean = validNum(tMeanArr[i], -50, 60)
      const tMax = validNum(tMaxArr[i], -50, 60)

      const day: SupportingDayRecord = {
        date: iso,
        airTempMeanC: tMean !== null ? round2(tMean) : null,
        airTempMinC: tMin !== null ? round2(tMin) : null,
        airTempMaxC: tMax !== null ? round2(tMax) : null,
        rainfallMm: validNum(rainArr[i], 0, 1500),
        humidityPct: validNum(rhArr[i], 0, 100),
        windSpeedKmh: validNum(windArr[i], 0, 250),
        cloudCoverPct: validNum(cloudArr[i], 0, 100),
        solarRadiationMj: validNum(solarArr[i], 0, 45),
        pm25UgM3: null,
        pm10UgM3: null,
        particulateAqiEst: null,
      }

      const yList = dailyByYear.get(year) ?? []
      yList.push(day)
      dailyByYear.set(year, yList)

      const ymKey = `${year}-${month}`
      const ymList = dailyByYearMonth.get(ymKey) ?? []
      ymList.push(day)
      dailyByYearMonth.set(ymKey, ymList)
    }

    const monthlyAll: HistoricalMonthlyRow[] = []
    for (const y of HISTORICAL_ARCHIVE_YEARS) {
      for (let m = 1; m <= 12; m++) {
        const days = dailyByYearMonth.get(`${y}-${m}`) ?? []
        if (days.length === 0) continue

        const tMean = meanOf(days.map((d) => d.airTempMeanC))
        const tMin = meanOf(days.map((d) => d.airTempMinC))
        const tMax = meanOf(days.map((d) => d.airTempMaxC))
        const maxVals = days
          .map((d) => d.airTempMaxC)
          .filter((v): v is number => v !== null)
        const peak = maxVals.length > 0 ? Math.max(...maxVals) : null
        const rainTotal = sumOf(days.map((d) => d.rainfallMm))
        const rh = meanOf(days.map((d) => d.humidityPct))
        const wind = meanOf(days.map((d) => d.windSpeedKmh))
        const cloud = meanOf(days.map((d) => d.cloudCoverPct))
        const solar = meanOf(days.map((d) => d.solarRadiationMj))
        const highHeat = days.filter(
          (d) => d.airTempMaxC !== null && d.airTempMaxC >= HIGH_HEAT_THRESHOLD_C
        ).length

        monthlyAll.push({
          year: y,
          month: m,
          monthName: MONTH_NAMES[m - 1],
          monthShort: MONTH_SHORTS[m - 1],
          monthStart: `${y}-${String(m).padStart(2, "0")}-01`,
          daysInMonth: days.length,
          airTempMeanC: tMean !== null ? round2(tMean) : null,
          airTempMinMeanC: tMin !== null ? round2(tMin) : null,
          airTempMaxMeanC: tMax !== null ? round2(tMax) : null,
          airTempPeakC: peak !== null ? round2(peak) : null,
          rainfallTotalMm: rainTotal !== null ? round2(rainTotal) : null,
          humidityMeanPct: rh !== null ? round2(rh) : null,
          windSpeedMeanKmh: wind !== null ? round2(wind) : null,
          cloudCoverMeanPct: cloud !== null ? round2(cloud) : null,
          solarRadiationMeanMj: solar !== null ? round2(solar) : null,
          // Satellite indices & air quality are NOT available in ERA5 weather reanalysis
          lstDayMeanC: null,
          lstNightMeanC: null,
          ndvi: null,
          ndbi: null,
          ndwi: null,
          pm25MeanUgM3: null,
          pm10MeanUgM3: null,
          particulateAqiEst: null,
          highHeatDays: highHeat,
          dataStatus: "REANALYSIS",
          source: "Open-Meteo Historical Weather API (ERA5 Reanalysis)",
        })
      }
    }

    const provenance: HistoricalProvenance = {
      sourceMode: "reanalysis_open_meteo",
      dataClassification: "REANALYSIS",
      isSynthetic: false,
      badgeLabel: "Historical Reanalysis · Open-Meteo ERA5",
      shortLabel: "ERA5 Reanalysis",
      provider: PROVIDERS.OPEN_METEO_ARCHIVE,
      coveragePeriod: "2021-01-01 to 2025-12-31",
      spatialResolution: "ERA5 / ERA5-Land gridded reanalysis (~9–25 km, not station point)",
      aqiMethodologyNote:
        "Historical PM2.5, PM10, and AQI are unavailable in Open-Meteo ERA5 weather reanalysis and are not fabricated.",
      highHeatThresholdNote: `High-Heat Days count days with ERA5 daily max air temperature ≥ ${HIGH_HEAT_THRESHOLD_C}°C (experimental threshold; not an official IMD heatwave classification).`,
      limitations: [
        "ERA5 / ERA5-Land is gridded atmospheric reanalysis output, not direct ground weather-station measurements.",
        "Satellite indices (LST, NDVI, NDBI, NDWI) and historical PM2.5/PM10 air pollution are not provided by Open-Meteo ERA5 and remain honestly marked unavailable.",
        "Free Open-Meteo API tier is CC BY 4.0 non-commercial; cached locally for 24 hours to respect provider quotas.",
      ],
    }

    const normalized: NormalizedCityArchive = {
      provenance,
      dailyByYear,
      monthlyAll,
      totalArchiveMonthlyRecords: monthlyAll.length,
      totalArchiveDailyRecords: times.length,
    }

    envCache.set(cacheKey, normalized, CACHE_TTL_SECONDS.historicalLocal)
    return normalized
  })
}

function buildAnnualSummary(
  year: HistoricalArchiveYear,
  daily: SupportingDayRecord[],
  monthly: HistoricalMonthlyRow[]
): AnnualSummaryCardValues {
  let maxTempC: number | null = null
  let maxTempDate: string | null = null
  for (const d of daily) {
    if (d.airTempMaxC !== null && (maxTempC === null || d.airTempMaxC > maxTempC)) {
      maxTempC = d.airTempMaxC
      maxTempDate = d.date
    }
  }

  // Exact sum of daily rainfall (fallback to monthly sum only if daily missing)
  const dailyRain = sumOf(daily.map((d) => d.rainfallMm))
  const totalRainfallMm =
    dailyRain !== null
      ? round1(dailyRain)
      : (() => {
          const mRain = sumOf(monthly.map((m) => m.rainfallTotalMm))
          return mRain !== null ? round1(mRain) : null
        })()

  // Weighted daily means for air temperature, humidity, wind, clouds, solar, PM2.5, PM10, particulate AQI
  const partAqi = meanOf(daily.map((d) => d.particulateAqiEst))
  const avgPm25 = meanOf(daily.map((d) => d.pm25UgM3))
  const avgPm10 = meanOf(daily.map((d) => d.pm10UgM3))
  const ndviProxy = meanOf(monthly.map((m) => m.ndvi))
  const ndbiProxy = meanOf(monthly.map((m) => m.ndbi))
  const ndwiProxy = meanOf(monthly.map((m) => m.ndwi))
  const lstDayMeanC = meanOf(monthly.map((m) => m.lstDayMeanC))
  const lstNightMeanC = meanOf(monthly.map((m) => m.lstNightMeanC))

  const highHeatDays =
    daily.length > 0
      ? daily.filter(
          (d) => d.airTempMaxC !== null && d.airTempMaxC >= HIGH_HEAT_THRESHOLD_C
        ).length
      : null

  const tMean = meanOf(daily.map((d) => d.airTempMeanC))
  const tMin = meanOf(daily.map((d) => d.airTempMinC))
  const tMax = meanOf(daily.map((d) => d.airTempMaxC))
  const rh = meanOf(daily.map((d) => d.humidityPct))
  const wind = meanOf(daily.map((d) => d.windSpeedKmh))
  const clouds = meanOf(daily.map((d) => d.cloudCoverPct))
  const solar = meanOf(daily.map((d) => d.solarRadiationMj))

  return {
    year,
    monthsCovered: monthly.length,
    daysCovered: daily.length,
    maxTempC: maxTempC !== null ? round1(maxTempC) : null,
    maxTempDate,
    totalRainfallMm,
    particulateAqiEst: partAqi !== null ? Math.round(partAqi) : null,
    avgPm25UgM3: avgPm25 !== null ? round1(avgPm25) : null,
    avgPm10UgM3: avgPm10 !== null ? round1(avgPm10) : null,
    ndviProxy: ndviProxy !== null ? round2(ndviProxy) : null,
    highHeatDays,
    airTempMeanC: tMean !== null ? round1(tMean) : null,
    airTempMinMeanC: tMin !== null ? round1(tMin) : null,
    airTempMaxMeanC: tMax !== null ? round1(tMax) : null,
    humidityMeanPct: rh !== null ? round1(rh) : null,
    windSpeedMeanKmh: wind !== null ? round1(wind) : null,
    cloudCoverMeanPct: clouds !== null ? round1(clouds) : null,
    solarRadiationMeanMj: solar !== null ? round1(solar) : null,
    lstDayMeanC: lstDayMeanC !== null ? round1(lstDayMeanC) : null,
    lstNightMeanC: lstNightMeanC !== null ? round1(lstNightMeanC) : null,
    ndbiProxy: ndbiProxy !== null ? round3(ndbiProxy) : null,
    ndwiProxy: ndwiProxy !== null ? round3(ndwiProxy) : null,
  }
}

function buildDelta(params: {
  current: number | null
  previous: number | null
  previousYear: HistoricalArchiveYear | null
  mode: "absolute" | "percent"
  unit?: string
  decimals?: number
}): AnnualMetricDelta {
  if (params.previousYear === null) {
    return {
      delta: null,
      pctDelta: null,
      formatted: "Baseline",
      direction: "baseline",
      comparisonLabel: "Baseline Year",
    }
  }
  const compLabel = `vs ${params.previousYear}`
  if (params.current === null || params.previous === null) {
    return {
      delta: null,
      pctDelta: null,
      formatted: "N/A",
      direction: "unavailable",
      comparisonLabel: compLabel,
    }
  }

  const diff = params.current - params.previous
  const decimals = params.decimals ?? 1

  if (params.mode === "percent") {
    if (params.previous === 0) {
      return {
        delta: round1(diff),
        pctDelta: null,
        formatted: "N/A",
        direction: "unavailable",
        comparisonLabel: compLabel,
      }
    }
    const pct = Math.round((diff / params.previous) * 100)
    const sign = pct > 0 ? "+" : ""
    return {
      delta: round1(diff),
      pctDelta: pct,
      formatted: `${sign}${pct}%`,
      direction: pct > 0 ? "up" : pct < 0 ? "down" : "flat",
      comparisonLabel: compLabel,
    }
  }

  const rounded = Number(diff.toFixed(decimals))
  const sign = rounded > 0 ? "+" : ""
  const unitSuffix = params.unit ? ` ${params.unit}` : ""
  return {
    delta: rounded,
    pctDelta:
      params.previous !== 0 ? Math.round((diff / Math.abs(params.previous)) * 100) : null,
    formatted: `${sign}${rounded.toFixed(decimals)}${unitSuffix}`,
    direction: rounded > 0 ? "up" : rounded < 0 ? "down" : "flat",
    comparisonLabel: compLabel,
  }
}

function buildSeasons(params: {
  selectedYear: HistoricalArchiveYear
  dailyByYear: Map<number, SupportingDayRecord[]>
  monthlyAll: HistoricalMonthlyRow[]
  provenance: HistoricalProvenance
}): HistoricalTimelinePayload["seasons"] {
  const { selectedYear, dailyByYear, monthlyAll, provenance } = params
  const monthLookup = new Map<string, HistoricalMonthlyRow>()
  for (const row of monthlyAll) {
    monthLookup.set(`${row.year}-${row.month}`, row)
  }

  const yearDays = dailyByYear.get(selectedYear) ?? []
  const getMonth = (y: number, m: number) => monthLookup.get(`${y}-${m}`) ?? null
  const getDaysForMonth = (y: number, m: number) =>
    (dailyByYear.get(y) ?? []).filter((d) => Number(d.date.split("-")[1]) === m)

  // 1. SUMMER (March – May)
  const summerMonths = [3, 4, 5].map((m) => getMonth(selectedYear, m))
  const summerDays = yearDays.filter((d) => {
    const m = Number(d.date.split("-")[1])
    return m >= 3 && m <= 5
  })
  const summerPeaks = summerMonths
    .map((m) => m?.airTempPeakC ?? null)
    .filter((v): v is number => v !== null)
  const summerPeak = summerPeaks.length > 0 ? round1(Math.max(...summerPeaks)) : null
  const summerMean = meanOf(summerDays.map((d) => d.airTempMeanC))
  const summerHighHeat = summerDays.filter(
    (d) => d.airTempMaxC !== null && d.airTempMaxC >= HIGH_HEAT_THRESHOLD_C
  ).length
  const summerLst = meanOf(summerMonths.map((m) => m?.lstDayMeanC ?? null))
  const summerNdvi = meanOf(summerMonths.map((m) => m?.ndvi ?? null))

  const summerPoints: SeasonChartPoint[] = [3, 4, 5].map((m) => {
    const row = getMonth(selectedYear, m)
    return {
      label: MONTH_SHORTS[m - 1],
      monthKey: `${selectedYear}-${String(m).padStart(2, "0")}`,
      value: row?.airTempPeakC !== null && row?.airTempPeakC !== undefined ? round1(row.airTempPeakC) : null,
      secondaryValue: row?.airTempMeanC !== null && row?.airTempMeanC !== undefined ? round1(row.airTempMeanC) : null,
      secondaryLabel: "Monthly mean",
      year: selectedYear,
      month: m,
    }
  })

  const summerSummaryParts: string[] = []
  if (summerPeak !== null && summerMean !== null) {
    summerSummaryParts.push(
      `Temperatures peaked at ${summerPeak.toFixed(1)}°C (mean ${summerMean.toFixed(1)}°C) with ${summerHighHeat} high-heat days (≥${HIGH_HEAT_THRESHOLD_C}°C).`
    )
  } else {
    summerSummaryParts.push("Pre-monsoon thermal records for March–May.")
  }
  if (summerLst !== null && summerNdvi !== null) {
    summerSummaryParts.push(
      `Daytime LST proxy averaged ${summerLst.toFixed(1)}°C alongside ${summerNdvi.toFixed(2)} NDVI.`
    )
  } else if (summerDays.length > 0) {
    const rh = meanOf(summerDays.map((d) => d.humidityPct))
    if (rh !== null) {
      summerSummaryParts.push(`Mean relative humidity averaged ${rh.toFixed(0)}% across the season.`)
    }
  }

  const summer: SeasonalTimelineSection = {
    id: "summer",
    title: "Summer",
    periodLabel: `Mar – May ${selectedYear}`,
    imageSrc: "/assets/historical/seasons/summer.webp",
    imageAlt: "Decorative Indian urban skyline under warm summer sunlight",
    summary: summerSummaryParts.join(" "),
    chartTitle: "Max Temperature (°C)",
    chartUnit: "°C",
    chartType: "area_orange",
    highlightLabel: "Peak",
    highlightValue: summerPeak !== null ? `${summerPeak.toFixed(1)} °C` : "N/A",
    points: summerPoints,
    details: [
      { label: "Seasonal Peak", value: summerPeak !== null ? `${summerPeak.toFixed(1)} °C` : "N/A" },
      { label: "Seasonal Mean", value: summerMean !== null ? `${summerMean.toFixed(1)} °C` : "N/A" },
      { label: `Days ≥ ${HIGH_HEAT_THRESHOLD_C}°C`, value: `${summerHighHeat} days` },
      { label: "Daytime LST Proxy", value: summerLst !== null ? `${summerLst.toFixed(1)} °C` : "Unavailable" },
      { label: "Mean NDVI Proxy", value: summerNdvi !== null ? summerNdvi.toFixed(3) : "Unavailable" },
    ],
  }

  // 2. MONSOON (June – September)
  const monsoonMonths = [6, 7, 8, 9].map((m) => getMonth(selectedYear, m))
  const monsoonDays = yearDays.filter((d) => {
    const m = Number(d.date.split("-")[1])
    return m >= 6 && m <= 9
  })
  const monsoonTotal = sumOf(monsoonMonths.map((m) => m?.rainfallTotalMm ?? null))
  const monsoonRh = meanOf(monsoonDays.map((d) => d.humidityPct))
  const heavyRainDays = monsoonDays.filter((d) => d.rainfallMm !== null && d.rainfallMm >= 35).length
  let wettestMonth: HistoricalMonthlyRow | null = null
  for (const m of monsoonMonths) {
    if (
      m &&
      m.rainfallTotalMm !== null &&
      (wettestMonth === null || (wettestMonth.rainfallTotalMm ?? -1) < m.rainfallTotalMm)
    ) {
      wettestMonth = m
    }
  }

  const monsoonPoints: SeasonChartPoint[] = [6, 7, 8, 9].map((m) => {
    const row = getMonth(selectedYear, m)
    return {
      label: MONTH_SHORTS[m - 1],
      monthKey: `${selectedYear}-${String(m).padStart(2, "0")}`,
      value:
        row?.rainfallTotalMm !== null && row?.rainfallTotalMm !== undefined
          ? Math.round(row.rainfallTotalMm)
          : null,
      secondaryValue:
        row?.humidityMeanPct !== null && row?.humidityMeanPct !== undefined
          ? Math.round(row.humidityMeanPct)
          : null,
      secondaryLabel: "Mean humidity (%)",
      year: selectedYear,
      month: m,
    }
  })

  const monsoonSummary =
    monsoonTotal !== null && wettestMonth
      ? `Accumulated ${Math.round(monsoonTotal).toLocaleString("en-IN")} mm across June–September, peaking in ${wettestMonth.monthName} (${Math.round(wettestMonth.rainfallTotalMm ?? 0).toLocaleString("en-IN")} mm) with ${heavyRainDays} heavy-rain days (≥35 mm)${monsoonRh !== null ? ` and ${Math.round(monsoonRh)}% mean humidity.` : "."}`
      : "Monsoon precipitation summary for June–September."

  const monsoon: SeasonalTimelineSection = {
    id: "monsoon",
    title: "Monsoon",
    periodLabel: `Jun – Sep ${selectedYear}`,
    imageSrc: "/assets/historical/seasons/monsoon.webp",
    imageAlt: "Decorative Indian cityscape beneath dark monsoon clouds and rain",
    summary: monsoonSummary,
    chartTitle: "Rainfall (mm)",
    chartUnit: "mm",
    chartType: "bar_blue",
    highlightLabel: "Total",
    highlightValue:
      monsoonTotal !== null ? `${Math.round(monsoonTotal).toLocaleString("en-IN")} mm` : "N/A",
    points: monsoonPoints,
    details: [
      {
        label: "Monsoon Total",
        value: monsoonTotal !== null ? `${Math.round(monsoonTotal).toLocaleString("en-IN")} mm` : "N/A",
      },
      {
        label: "Wettest Month",
        value: wettestMonth
          ? `${wettestMonth.monthName} (${Math.round(wettestMonth.rainfallTotalMm ?? 0)} mm)`
          : "N/A",
      },
      { label: "Heavy-Rain Days (≥35 mm)", value: `${heavyRainDays} days` },
      { label: "Mean Humidity", value: monsoonRh !== null ? `${monsoonRh.toFixed(1)}%` : "N/A" },
    ],
  }

  // 3. POST-MONSOON (October – November)
  const postMonths = [10, 11].map((m) => getMonth(selectedYear, m))
  const postDays = yearDays.filter((d) => {
    const m = Number(d.date.split("-")[1])
    return m >= 10 && m <= 11
  })
  const postAqi = meanOf(postDays.map((d) => d.particulateAqiEst))
  const postPm25 = meanOf(postDays.map((d) => d.pm25UgM3))
  const postTemp = meanOf(postDays.map((d) => d.airTempMeanC))
  const postRain = sumOf(postMonths.map((m) => m?.rainfallTotalMm ?? null))
  const postRh = meanOf(postDays.map((d) => d.humidityPct))
  const postNdvi = meanOf(postMonths.map((m) => m?.ndvi ?? null))

  const hasParticulate = postAqi !== null
  const postPoints: SeasonChartPoint[] = [10, 11].map((m) => {
    const row = getMonth(selectedYear, m)
    if (hasParticulate) {
      return {
        label: MONTH_SHORTS[m - 1],
        monthKey: `${selectedYear}-${String(m).padStart(2, "0")}`,
        value: row?.particulateAqiEst ?? null,
        secondaryValue: row?.pm25MeanUgM3 !== null && row?.pm25MeanUgM3 !== undefined ? round1(row.pm25MeanUgM3) : null,
        secondaryLabel: "PM2.5 (µg/m³)",
        year: selectedYear,
        month: m,
      }
    }
    return {
      label: MONTH_SHORTS[m - 1],
      monthKey: `${selectedYear}-${String(m).padStart(2, "0")}`,
      value: row?.airTempMeanC !== null && row?.airTempMeanC !== undefined ? round1(row.airTempMeanC) : null,
      secondaryValue: row?.humidityMeanPct !== null && row?.humidityMeanPct !== undefined ? Math.round(row.humidityMeanPct) : null,
      secondaryLabel: "Humidity (%)",
      year: selectedYear,
      month: m,
    }
  })

  const postSummary = hasParticulate
    ? `Transitional period averaging ${postTemp !== null ? `${postTemp.toFixed(1)}°C` : "moderate temperatures"}${postRain !== null ? ` and ${Math.round(postRain)} mm rainfall` : ""}, with particulate AQI estimate averaging ${Math.round(postAqi!)} (PM2.5 ${postPm25 !== null ? `${postPm25.toFixed(1)} µg/m³` : "N/A"})${postNdvi !== null ? ` and post-monsoon NDVI at ${postNdvi.toFixed(2)}.` : "."}`
    : `Transitional period averaging ${postTemp !== null ? `${postTemp.toFixed(1)}°C` : "N/A"}${postRain !== null ? `, ${Math.round(postRain)} mm rainfall` : ""}${postRh !== null ? `, and ${Math.round(postRh)}% humidity` : ""}. Historical particulate AQI is unavailable in ERA5 reanalysis.`

  const postMonsoon: SeasonalTimelineSection = {
    id: "post_monsoon",
    title: "Post-Monsoon",
    periodLabel: `Oct – Nov ${selectedYear}`,
    imageSrc: "/assets/historical/seasons/post-monsoon.webp",
    imageAlt: "Decorative Indian city skyline during calm post-monsoon sunset",
    summary: postSummary,
    chartTitle: hasParticulate ? "Particulate AQI (Est.)" : "Mean Temperature (°C)",
    chartUnit: hasParticulate ? "AQI*" : "°C",
    chartType: "area_green",
    highlightLabel: "Avg",
    highlightValue: hasParticulate
      ? `${Math.round(postAqi!)}`
      : postTemp !== null
      ? `${postTemp.toFixed(1)} °C`
      : "N/A",
    points: postPoints,
    details: [
      { label: "Particulate AQI (Est.)", value: postAqi !== null ? `${Math.round(postAqi)} (PM2.5/10)` : "Unavailable (ERA5)" },
      { label: "Mean PM2.5", value: postPm25 !== null ? `${postPm25.toFixed(1)} µg/m³` : "Unavailable" },
      { label: "Mean Air Temp", value: postTemp !== null ? `${postTemp.toFixed(1)} °C` : "N/A" },
      { label: "Rainfall Total", value: postRain !== null ? `${Math.round(postRain)} mm` : "N/A" },
      { label: "Mean NDVI Proxy", value: postNdvi !== null ? postNdvi.toFixed(3) : "Unavailable" },
    ],
  }

  // 4. WINTER — Strictly honest date handling!
  // For 2021–2024: Chronological Dec [Y] – Feb [Y+1] exists completely in 2021–2025.
  // For 2025: Jan/Feb 2026 do NOT exist — NEVER fabricate 2026! Show non-consecutive
  // calendar-year winter months (Jan, Feb [gap] Dec 2025) with explicit coverage label.
  const hasNextYearWinter =
    selectedYear < 2025 &&
    getMonth(selectedYear, 12) !== null &&
    getMonth(selectedYear + 1, 1) !== null &&
    getMonth(selectedYear + 1, 2) !== null

  let winterPoints: SeasonChartPoint[]
  let winterDays: SupportingDayRecord[]
  let winterPeriodLabel: string
  let winterCoverageNote: string | undefined
  let isPartialOrNonConsecutive = false

  if (hasNextYearWinter) {
    const decRow = getMonth(selectedYear, 12)
    const janRow = getMonth(selectedYear + 1, 1)
    const febRow = getMonth(selectedYear + 1, 2)
    winterPeriodLabel = `Dec ${selectedYear} – Feb ${selectedYear + 1}`
    winterDays = [
      ...getDaysForMonth(selectedYear, 12),
      ...getDaysForMonth(selectedYear + 1, 1),
      ...getDaysForMonth(selectedYear + 1, 2),
    ]
    winterPoints = [
      {
        label: `Dec '${String(selectedYear).slice(2)}`,
        monthKey: `${selectedYear}-12`,
        value: decRow?.airTempMeanC !== null && decRow?.airTempMeanC !== undefined ? round1(decRow.airTempMeanC) : null,
        secondaryValue: decRow?.airTempMinMeanC !== null && decRow?.airTempMinMeanC !== undefined ? round1(decRow.airTempMinMeanC) : null,
        secondaryLabel: "Mean daily min (°C)",
        year: selectedYear,
        month: 12,
      },
      {
        label: `Jan '${String(selectedYear + 1).slice(2)}`,
        monthKey: `${selectedYear + 1}-01`,
        value: janRow?.airTempMeanC !== null && janRow?.airTempMeanC !== undefined ? round1(janRow.airTempMeanC) : null,
        secondaryValue: janRow?.airTempMinMeanC !== null && janRow?.airTempMinMeanC !== undefined ? round1(janRow.airTempMinMeanC) : null,
        secondaryLabel: "Mean daily min (°C)",
        year: selectedYear + 1,
        month: 1,
      },
      {
        label: `Feb '${String(selectedYear + 1).slice(2)}`,
        monthKey: `${selectedYear + 1}-02`,
        value: febRow?.airTempMeanC !== null && febRow?.airTempMeanC !== undefined ? round1(febRow.airTempMeanC) : null,
        secondaryValue: febRow?.airTempMinMeanC !== null && febRow?.airTempMinMeanC !== undefined ? round1(febRow.airTempMinMeanC) : null,
        secondaryLabel: "Mean daily min (°C)",
        year: selectedYear + 1,
        month: 2,
      },
    ]
  } else {
    const janRow = getMonth(selectedYear, 1)
    const febRow = getMonth(selectedYear, 2)
    const decRow = getMonth(selectedYear, 12)
    winterPeriodLabel = `Jan–Feb & Dec ${selectedYear}`
    winterCoverageNote = "Non-consecutive 2025 winter months (Jan–Feb 2026 not in 2021–2025 archive)"
    isPartialOrNonConsecutive = true
    winterDays = [
      ...getDaysForMonth(selectedYear, 1),
      ...getDaysForMonth(selectedYear, 2),
      ...getDaysForMonth(selectedYear, 12),
    ]
    // Explicit null gap between Feb and Dec so the chart NEVER connects Feb -> Dec as consecutive!
    winterPoints = [
      {
        label: "Jan",
        monthKey: `${selectedYear}-01`,
        value: janRow?.airTempMeanC !== null && janRow?.airTempMeanC !== undefined ? round1(janRow.airTempMeanC) : null,
        secondaryValue: janRow?.airTempMinMeanC !== null && janRow?.airTempMinMeanC !== undefined ? round1(janRow.airTempMinMeanC) : null,
        secondaryLabel: "Mean daily min (°C)",
        year: selectedYear,
        month: 1,
      },
      {
        label: "Feb",
        monthKey: `${selectedYear}-02`,
        value: febRow?.airTempMeanC !== null && febRow?.airTempMeanC !== undefined ? round1(febRow.airTempMeanC) : null,
        secondaryValue: febRow?.airTempMinMeanC !== null && febRow?.airTempMinMeanC !== undefined ? round1(febRow.airTempMinMeanC) : null,
        secondaryLabel: "Mean daily min (°C)",
        year: selectedYear,
        month: 2,
      },
      {
        label: "·",
        monthKey: "__gap__",
        value: null,
        isGap: true,
      },
      {
        label: "Dec",
        monthKey: `${selectedYear}-12`,
        value: decRow?.airTempMeanC !== null && decRow?.airTempMeanC !== undefined ? round1(decRow.airTempMeanC) : null,
        secondaryValue: decRow?.airTempMinMeanC !== null && decRow?.airTempMinMeanC !== undefined ? round1(decRow.airTempMinMeanC) : null,
        secondaryLabel: "Mean daily min (°C)",
        year: selectedYear,
        month: 12,
      },
    ]
  }

  const winterMean = meanOf(winterDays.map((d) => d.airTempMeanC))
  const winterMins = winterDays
    .map((d) => d.airTempMinC)
    .filter((v): v is number => v !== null)
  const winterCoolest = winterMins.length > 0 ? round1(Math.min(...winterMins)) : null
  const winterPm25 = meanOf(winterDays.map((d) => d.pm25UgM3))

  const winterSummary =
    winterMean !== null
      ? `Cooler conditions averaging ${winterMean.toFixed(1)}°C${winterCoolest !== null ? ` with overnight lows reaching ${winterCoolest.toFixed(1)}°C` : ""}${winterPm25 !== null ? ` and winter PM2.5 averaging ${winterPm25.toFixed(1)} µg/m³.` : "."}${isPartialOrNonConsecutive ? " Shown across non-consecutive 2025 winter months." : ""}`
      : `Winter records (${provenance.shortLabel}).`

  const winter: SeasonalTimelineSection = {
    id: "winter",
    title: "Winter",
    periodLabel: winterPeriodLabel,
    coverageNote: winterCoverageNote,
    isPartialOrNonConsecutive,
    imageSrc: "/assets/historical/seasons/winter.webp",
    imageAlt: "Decorative Indian cityscape on a cool misty winter morning",
    summary: winterSummary,
    chartTitle: "Mean Temperature (°C)",
    chartUnit: "°C",
    chartType: "area_lavender",
    highlightLabel: "Avg",
    highlightValue: winterMean !== null ? `${winterMean.toFixed(1)} °C` : "N/A",
    points: winterPoints,
    details: [
      { label: "Coverage", value: winterPeriodLabel },
      { label: "Mean Temperature", value: winterMean !== null ? `${winterMean.toFixed(1)} °C` : "N/A" },
      { label: "Coolest Daily Min", value: winterCoolest !== null ? `${winterCoolest.toFixed(1)} °C` : "N/A" },
      { label: "Winter PM2.5", value: winterPm25 !== null ? `${winterPm25.toFixed(1)} µg/m³` : "Unavailable" },
    ],
  }

  return { summer, monsoon, postMonsoon, winter }
}

/**
 * Detects up to 4 data-supported extremes strictly from the selected year's rows.
 * Never claims unverified real-world floods, waterlogging, or IMD alerts.
 */
function detectNotableEvents(params: {
  selectedYear: HistoricalArchiveYear
  daily: SupportingDayRecord[]
  monthly: HistoricalMonthlyRow[]
  provenance: HistoricalProvenance
}): NotableHistoricalEvent[] {
  const { selectedYear, daily, monthly, provenance } = params
  const events: NotableHistoricalEvent[] = []
  const datasetTag = provenance.isSynthetic ? "simulated archive" : "ERA5 reanalysis"

  if (daily.length === 0) return events

  // Event 1: Longest consecutive high-heat episode (>= HIGH_HEAT_THRESHOLD_C), or hottest single day
  let bestStreak: SupportingDayRecord[] = []
  let currentStreak: SupportingDayRecord[] = []
  for (const d of daily) {
    if (d.airTempMaxC !== null && d.airTempMaxC >= HIGH_HEAT_THRESHOLD_C) {
      currentStreak.push(d)
      if (currentStreak.length > bestStreak.length) {
        bestStreak = [...currentStreak]
      }
    } else {
      currentStreak = []
    }
  }

  if (bestStreak.length >= 2) {
    const start = bestStreak[0].date
    const end = bestStreak[bestStreak.length - 1].date
    const peak = Math.max(
      ...bestStreak.map((d) => d.airTempMaxC ?? -99)
    )
    events.push({
      id: `heat-spell-${selectedYear}`,
      category: "heat",
      dateBadge: formatDateRangeBadge(start, end),
      title: "High-Heat Episode",
      description: `${bestStreak.length} consecutive days ≥ ${HIGH_HEAT_THRESHOLD_C}°C (peak ${peak.toFixed(1)}°C) in ${datasetTag}.`,
      metricHighlight: `${peak.toFixed(1)} °C`,
      startDate: start,
      endDate: end,
      supportingSummary: `${bestStreak.length}-day streak where daily maximum air temperature reached or exceeded the ${HIGH_HEAT_THRESHOLD_C}°C experimental threshold (not an official IMD heatwave declaration).`,
      supportingDays: bestStreak,
    })
  } else {
    let hottest: SupportingDayRecord | null = null
    for (const d of daily) {
      if (
        d.airTempMaxC !== null &&
        (hottest === null || d.airTempMaxC > (hottest.airTempMaxC ?? -99))
      ) {
        hottest = d
      }
    }
    if (hottest && hottest.airTempMaxC !== null) {
      const idx = daily.indexOf(hottest)
      const windowDays = daily.slice(Math.max(0, idx - 2), Math.min(daily.length, idx + 3))
      events.push({
        id: `hottest-day-${selectedYear}`,
        category: "heat",
        dateBadge: formatShortDate(hottest.date),
        title: "Peak Annual Temperature",
        description: `Highest daily max of ${hottest.airTempMaxC.toFixed(1)}°C recorded in ${datasetTag}.`,
        metricHighlight: `${hottest.airTempMaxC.toFixed(1)} °C`,
        startDate: hottest.date,
        endDate: hottest.date,
        supportingSummary: `Single warmest day in ${selectedYear} (${hottest.date}) along with surrounding 5-day context.`,
        supportingDays: windowDays,
      })
    }
  }

  // Event 2: Highest single-day rainfall (never claims actual waterlogging/flooding!)
  let rainiestDay: SupportingDayRecord | null = null
  for (const d of daily) {
    if (
      d.rainfallMm !== null &&
      (rainiestDay === null || d.rainfallMm > (rainiestDay.rainfallMm ?? -1))
    ) {
      rainiestDay = d
    }
  }
  if (rainiestDay && rainiestDay.rainfallMm !== null && rainiestDay.rainfallMm > 0) {
    const idx = daily.indexOf(rainiestDay)
    const windowDays = daily.slice(Math.max(0, idx - 2), Math.min(daily.length, idx + 3))
    events.push({
      id: `heavy-rain-${selectedYear}`,
      category: "rainfall",
      dateBadge: formatShortDate(rainiestDay.date),
      title: "Peak Daily Rainfall",
      description: `${rainiestDay.rainfallMm.toFixed(1)} mm in 24 hours (${rainiestDay.humidityPct !== null ? `${Math.round(rainiestDay.humidityPct)}% RH` : datasetTag}).`,
      metricHighlight: `${rainiestDay.rainfallMm.toFixed(1)} mm`,
      startDate: rainiestDay.date,
      endDate: rainiestDay.date,
      supportingSummary: `Highest 24-hour precipitation total in ${selectedYear} (${datasetTag}). Note: rainfall totals alone do not constitute a verified waterlogging or flood incident record.`,
      supportingDays: windowDays,
    })
  }

  // Event 3: Wettest Month / Monsoon Peak
  let wettestMonth: HistoricalMonthlyRow | null = null
  for (const m of monthly) {
    if (
      m.rainfallTotalMm !== null &&
      (wettestMonth === null || m.rainfallTotalMm > (wettestMonth.rainfallTotalMm ?? -1))
    ) {
      wettestMonth = m
    }
  }
  if (wettestMonth && wettestMonth.rainfallTotalMm !== null && wettestMonth.rainfallTotalMm > 0) {
    const monthDays = daily
      .filter((d) => Number(d.date.split("-")[1]) === wettestMonth!.month)
      .sort((a, b) => (b.rainfallMm ?? 0) - (a.rainfallMm ?? 0))
    const topRainDay = monthDays[0]
    events.push({
      id: `wettest-month-${selectedYear}`,
      category: "monsoon_peak",
      dateBadge: topRainDay ? formatShortDate(topRainDay.date) : `${wettestMonth.monthShort} ${selectedYear}`,
      title: "Wettest Month Peak",
      description: `Highest monthly rainfall in ${wettestMonth.monthName} (${Math.round(wettestMonth.rainfallTotalMm).toLocaleString("en-IN")} mm total).`,
      metricHighlight: `${Math.round(wettestMonth.rainfallTotalMm)} mm`,
      startDate: `${selectedYear}-${String(wettestMonth.month).padStart(2, "0")}-01`,
      endDate: `${selectedYear}-${String(wettestMonth.month).padStart(2, "0")}-${String(wettestMonth.daysInMonth).padStart(2, "0")}`,
      supportingSummary: `${wettestMonth.monthName} ${selectedYear} recorded the highest monthly rainfall total (${wettestMonth.rainfallTotalMm.toFixed(1)} mm). Showing top 7 wettest days of that month.`,
      supportingDays: monthDays.slice(0, 7).sort((a, b) => a.date.localeCompare(b.date)),
    })
  }

  // Event 4: Cleanest Air Day (lowest PM2.5 / particulate AQI) when PM2.5 exists; else coolest day
  const daysWithPm = daily.filter((d) => d.pm25UgM3 !== null)
  if (daysWithPm.length > 0) {
    let cleanest = daysWithPm[0]
    for (const d of daysWithPm) {
      if ((d.pm25UgM3 ?? Infinity) < (cleanest.pm25UgM3 ?? Infinity)) {
        cleanest = d
      }
    }
    const idx = daily.indexOf(cleanest)
    const windowDays = daily.slice(Math.max(0, idx - 2), Math.min(daily.length, idx + 3))
    events.push({
      id: `lowest-pm25-${selectedYear}`,
      category: "air_quality",
      dateBadge: formatShortDate(cleanest.date),
      title: "Lowest PM2.5 Day",
      description: `PM2.5 dipped to ${cleanest.pm25UgM3!.toFixed(1)} µg/m³${cleanest.particulateAqiEst !== null ? ` (Est. AQI ${cleanest.particulateAqiEst})` : ""} in ${datasetTag}.`,
      metricHighlight: `${cleanest.pm25UgM3!.toFixed(1)} µg/m³`,
      startDate: cleanest.date,
      endDate: cleanest.date,
      supportingSummary: `Lowest daily PM2.5 concentration recorded in ${selectedYear} (${datasetTag}), shown with 5-day context.`,
      supportingDays: windowDays,
    })
  } else {
    let coolest: SupportingDayRecord | null = null
    for (const d of daily) {
      if (
        d.airTempMinC !== null &&
        (coolest === null || d.airTempMinC < (coolest.airTempMinC ?? Infinity))
      ) {
        coolest = d
      }
    }
    if (coolest && coolest.airTempMinC !== null) {
      const idx = daily.indexOf(coolest)
      const windowDays = daily.slice(Math.max(0, idx - 2), Math.min(daily.length, idx + 3))
      events.push({
        id: `coolest-day-${selectedYear}`,
        category: "cool",
        dateBadge: formatShortDate(coolest.date),
        title: "Coolest Morning Low",
        description: `Minimum air temperature reached ${coolest.airTempMinC.toFixed(1)}°C in ${datasetTag}.`,
        metricHighlight: `${coolest.airTempMinC.toFixed(1)} °C`,
        startDate: coolest.date,
        endDate: coolest.date,
        supportingSummary: `Lowest daily minimum temperature recorded in ${selectedYear} (${datasetTag}), shown with 5-day context.`,
        supportingDays: windowDays,
      })
    }
  }

  return events.slice(0, 4)
}

function buildFiveYearInsights(params: {
  annualByYear: Map<HistoricalArchiveYear, AnnualSummaryCardValues>
  monthlyAll: HistoricalMonthlyRow[]
  provenance: HistoricalProvenance
}): HistoricalInsightItem[] {
  const { annualByYear, monthlyAll, provenance } = params
  const summaries = Array.from(annualByYear.values())
  const isSimulated = provenance.isSynthetic
  const scopeWord = isSimulated ? "simulated 5-year archive" : "2021–2025 ERA5 reanalysis"
  const insights: HistoricalInsightItem[] = []

  const withPeak = summaries.filter((s) => s.maxTempC !== null)
  if (withPeak.length > 0) {
    const hottest = withPeak.reduce((a, b) => ((b.maxTempC ?? -99) > (a.maxTempC ?? -99) ? b : a))
    const coolest = withPeak.reduce((a, b) =>
      (b.airTempMeanC ?? 99) < (a.airTempMeanC ?? 99) ? b : a
    )
    insights.push({
      id: "temp-extremes",
      category: "temperature",
      title: isSimulated ? "Warmest & Coolest Archive Years (Simulated)" : "Warmest & Coolest Years (ERA5)",
      value: `${hottest.year} peak ${hottest.maxTempC?.toFixed(1)}°C`,
      detail: `In the ${scopeWord}, ${hottest.year} recorded the highest daily peak (${hottest.maxTempC?.toFixed(1)}°C), while ${coolest.year} had the lowest annual mean (${coolest.airTempMeanC?.toFixed(1)}°C). Five-year patterns are descriptive only and do not establish long-term climate trends.`,
      isSimulated,
    })
  }

  const withRain = summaries.filter((s) => s.totalRainfallMm !== null)
  if (withRain.length > 0) {
    const wettest = withRain.reduce((a, b) =>
      (b.totalRainfallMm ?? -1) > (a.totalRainfallMm ?? -1) ? b : a
    )
    const driest = withRain.reduce((a, b) =>
      (b.totalRainfallMm ?? Infinity) < (a.totalRainfallMm ?? Infinity) ? b : a
    )
    insights.push({
      id: "rain-range",
      category: "rainfall",
      title: isSimulated ? "Wettest vs Driest Years (Simulated)" : "Wettest vs Driest Years (ERA5)",
      value: `${wettest.year}: ${Math.round(wettest.totalRainfallMm ?? 0).toLocaleString("en-IN")} mm`,
      detail: `Annual precipitation ranged from ${Math.round(driest.totalRainfallMm ?? 0).toLocaleString("en-IN")} mm (${driest.year}) to ${Math.round(wettest.totalRainfallMm ?? 0).toLocaleString("en-IN")} mm (${wettest.year}) across the ${scopeWord}.`,
      isSimulated,
    })
  }

  const withLst = monthlyAll.filter((m) => m.lstDayMeanC !== null)
  const withNdvi = monthlyAll.filter((m) => m.ndvi !== null)
  if (withLst.length > 0 && withNdvi.length > 0) {
    const peakLst = withLst.reduce((a, b) =>
      (b.lstDayMeanC ?? -99) > (a.lstDayMeanC ?? -99) ? b : a
    )
    const minNdvi = withNdvi.reduce((a, b) => ((b.ndvi ?? 9) < (a.ndvi ?? 9) ? b : a))
    const maxNdvi = withNdvi.reduce((a, b) => ((b.ndvi ?? -9) > (a.ndvi ?? -9) ? b : a))
    insights.push({
      id: "satellite-proxies",
      category: "satellite",
      title: "Surface Thermal & Vegetation Proxies (Simulated)",
      value: `LST ${peakLst.lstDayMeanC?.toFixed(1)}°C · NDVI ${minNdvi.ndvi?.toFixed(2)}–${maxNdvi.ndvi?.toFixed(2)}`,
      detail: `Daytime LST proxy peaked in ${peakLst.monthShort} ${peakLst.year} (${peakLst.lstDayMeanC?.toFixed(1)}°C); synthetic NDVI spanned ${minNdvi.ndvi?.toFixed(3)} (${minNdvi.monthShort} ${minNdvi.year}) to ${maxNdvi.ndvi?.toFixed(3)} (${maxNdvi.monthShort} ${maxNdvi.year}). Co-variation in synthetic proxies does not establish real-world causality.`,
      isSimulated: true,
    })
  }

  const withPm = summaries.filter((s) => s.avgPm25UgM3 !== null)
  if (withPm.length > 0) {
    const highestPm = withPm.reduce((a, b) =>
      (b.avgPm25UgM3 ?? -1) > (a.avgPm25UgM3 ?? -1) ? b : a
    )
    const lowestPm = withPm.reduce((a, b) =>
      (b.avgPm25UgM3 ?? Infinity) < (a.avgPm25UgM3 ?? Infinity) ? b : a
    )
    insights.push({
      id: "particulate-pattern",
      category: "air_quality",
      title: "Particulate Pollution Range (Simulated)",
      value: `${lowestPm.avgPm25UgM3?.toFixed(1)} – ${highestPm.avgPm25UgM3?.toFixed(1)} µg/m³`,
      detail: `Annual mean PM2.5 ranged from ${lowestPm.avgPm25UgM3?.toFixed(1)} µg/m³ (${lowestPm.year}) to ${highestPm.avgPm25UgM3?.toFixed(1)} µg/m³ (${highestPm.year}). Particulate AQI estimates use 24-hour PM2.5/PM10 sub-indices only.`,
      isSimulated: true,
    })
  }

  return insights
}

/**
 * Primary server-side entry point for the Historical Climate Timeline page.
 */
export async function getHistoricalClimateTimeline(params: {
  location: EnvironmentalLocation
  year: HistoricalArchiveYear
}): Promise<HistoricalTimelinePayload> {
  const { location, year } = params

  const archive: NormalizedCityArchive = location.historicalCityId
    ? loadSyntheticCityArchive(location.historicalCityId)
    : await loadOpenMeteoReanalysisArchive(location)

  const annualByYear = new Map<HistoricalArchiveYear, AnnualSummaryCardValues>()
  for (const y of HISTORICAL_ARCHIVE_YEARS) {
    const dRows = archive.dailyByYear.get(y) ?? []
    const mRows = archive.monthlyAll.filter((m) => m.year === y)
    annualByYear.set(y, buildAnnualSummary(y, dRows, mRows))
  }

  const annualSummary = annualByYear.get(year)!
  const previousYear: HistoricalArchiveYear | null =
    year > 2021 ? ((year - 1) as HistoricalArchiveYear) : null
  const previousYearSummary = previousYear ? annualByYear.get(previousYear) ?? null : null

  const cardDeltas = {
    maxTemp: buildDelta({
      current: annualSummary.maxTempC,
      previous: previousYearSummary?.maxTempC ?? null,
      previousYear,
      mode: "absolute",
      unit: "°C",
      decimals: 1,
    }),
    totalRainfall: buildDelta({
      current: annualSummary.totalRainfallMm,
      previous: previousYearSummary?.totalRainfallMm ?? null,
      previousYear,
      mode: "percent",
    }),
    aqi: buildDelta({
      current: annualSummary.particulateAqiEst,
      previous: previousYearSummary?.particulateAqiEst ?? null,
      previousYear,
      mode: "absolute",
      decimals: 0,
    }),
    ndvi: buildDelta({
      current: annualSummary.ndviProxy,
      previous: previousYearSummary?.ndviProxy ?? null,
      previousYear,
      mode: "absolute",
      decimals: 2,
    }),
    highHeatDays: buildDelta({
      current: annualSummary.highHeatDays,
      previous: previousYearSummary?.highHeatDays ?? null,
      previousYear,
      mode: "absolute",
      decimals: 0,
    }),
  }

  const comparisonRows: ComparisonTableRow[] = [
    {
      key: "maxTemp",
      label: "Max Temp (°C)",
      unit: "°C",
      previousValue: previousYearSummary?.maxTempC ?? null,
      previousFormatted:
        previousYearSummary?.maxTempC !== null && previousYearSummary?.maxTempC !== undefined
          ? previousYearSummary.maxTempC.toFixed(1)
          : "—",
      selectedValue: annualSummary.maxTempC,
      selectedFormatted:
        annualSummary.maxTempC !== null ? annualSummary.maxTempC.toFixed(1) : "—",
      change: cardDeltas.maxTemp,
    },
    {
      key: "totalRainfall",
      label: "Total Rainfall (mm)",
      unit: "mm",
      previousValue: previousYearSummary?.totalRainfallMm ?? null,
      previousFormatted:
        previousYearSummary?.totalRainfallMm !== null &&
        previousYearSummary?.totalRainfallMm !== undefined
          ? Math.round(previousYearSummary.totalRainfallMm).toLocaleString("en-IN")
          : "—",
      selectedValue: annualSummary.totalRainfallMm,
      selectedFormatted:
        annualSummary.totalRainfallMm !== null
          ? Math.round(annualSummary.totalRainfallMm).toLocaleString("en-IN")
          : "—",
      change: cardDeltas.totalRainfall,
    },
    {
      key: "aqi",
      label: "Particulate AQI*",
      unit: "est.",
      previousValue: previousYearSummary?.particulateAqiEst ?? null,
      previousFormatted:
        previousYearSummary?.particulateAqiEst !== null &&
        previousYearSummary?.particulateAqiEst !== undefined
          ? String(previousYearSummary.particulateAqiEst)
          : "—",
      selectedValue: annualSummary.particulateAqiEst,
      selectedFormatted:
        annualSummary.particulateAqiEst !== null ? String(annualSummary.particulateAqiEst) : "—",
      change: cardDeltas.aqi,
      note: "PM2.5/PM10 sub-index estimate (not official CPCB AQI)",
    },
    {
      key: "ndvi",
      label: "NDVI Proxy",
      unit: "index",
      previousValue: previousYearSummary?.ndviProxy ?? null,
      previousFormatted:
        previousYearSummary?.ndviProxy !== null && previousYearSummary?.ndviProxy !== undefined
          ? previousYearSummary.ndviProxy.toFixed(2)
          : "—",
      selectedValue: annualSummary.ndviProxy,
      selectedFormatted:
        annualSummary.ndviProxy !== null ? annualSummary.ndviProxy.toFixed(2) : "—",
      change: cardDeltas.ndvi,
    },
    {
      key: "highHeatDays",
      label: `High-Heat Days`,
      unit: "days",
      previousValue: previousYearSummary?.highHeatDays ?? null,
      previousFormatted:
        previousYearSummary?.highHeatDays !== null &&
        previousYearSummary?.highHeatDays !== undefined
          ? String(previousYearSummary.highHeatDays)
          : "—",
      selectedValue: annualSummary.highHeatDays,
      selectedFormatted:
        annualSummary.highHeatDays !== null ? String(annualSummary.highHeatDays) : "—",
      change: cardDeltas.highHeatDays,
      note: `Days with daily max ≥ ${HIGH_HEAT_THRESHOLD_C}°C (experimental threshold)`,
    },
  ]

  const monthlyRecordsForYear = archive.monthlyAll.filter((m) => m.year === year)
  const yearDaily = archive.dailyByYear.get(year) ?? []

  const seasons = buildSeasons({
    selectedYear: year,
    dailyByYear: archive.dailyByYear,
    monthlyAll: archive.monthlyAll,
    provenance: archive.provenance,
  })

  const notableEvents = detectNotableEvents({
    selectedYear: year,
    daily: yearDaily,
    monthly: monthlyRecordsForYear,
    provenance: archive.provenance,
  })

  const insights = buildFiveYearInsights({
    annualByYear,
    monthlyAll: archive.monthlyAll,
    provenance: archive.provenance,
  })

  let cityDailyRecords = 0
  for (const list of archive.dailyByYear.values()) {
    cityDailyRecords += list.length
  }

  return {
    ok: true,
    location,
    selectedYear: year,
    previousYear,
    isBaselineYear: previousYear === null,
    availableYears: [...HISTORICAL_ARCHIVE_YEARS],
    provenance: archive.provenance,
    archiveStats: {
      totalArchiveMonthlyRecords: archive.totalArchiveMonthlyRecords,
      totalArchiveDailyRecords: archive.totalArchiveDailyRecords,
      cityMonthlyRecords: archive.monthlyAll.length,
      cityDailyRecords,
    },
    annualSummary,
    previousYearSummary,
    cardDeltas,
    comparisonRows,
    seasons,
    notableEvents,
    monthlyRecordsForYear,
    fiveYearMatrix: archive.monthlyAll,
    insights,
    supportedArchiveCities: getSupportedArchiveCities(),
  }
}

/**
 * Retrieves bounded daily records for a single selected month (28–31 rows)
 * plus that month's satellite proxies at their genuine monthly temporal resolution.
 */
export async function getHistoricalDailyMonthSlice(params: {
  location: EnvironmentalLocation
  year: HistoricalArchiveYear
  month: number
}): Promise<HistoricalDailySlicePayload> {
  const { location, year, month } = params
  const archive: NormalizedCityArchive = location.historicalCityId
    ? loadSyntheticCityArchive(location.historicalCityId)
    : await loadOpenMeteoReanalysisArchive(location)

  const yearDays = archive.dailyByYear.get(year) ?? []
  const records = yearDays.filter((d) => Number(d.date.split("-")[1]) === month)
  const monthRow = archive.monthlyAll.find((m) => m.year === year && m.month === month) ?? null

  return {
    ok: true,
    location,
    year,
    month,
    monthName: MONTH_NAMES[month - 1] ?? `Month ${month}`,
    provenance: archive.provenance,
    recordCount: records.length,
    records,
    monthlySatelliteProxies: {
      lstDayMeanC: monthRow?.lstDayMeanC ?? null,
      lstNightMeanC: monthRow?.lstNightMeanC ?? null,
      ndvi: monthRow?.ndvi ?? null,
      ndbi: monthRow?.ndbi ?? null,
      ndwi: monthRow?.ndwi ?? null,
      note: archive.provenance.isSynthetic
        ? "Monthly synthetic satellite proxies only — daily satellite values are never fabricated."
        : "Satellite proxies (LST, NDVI, NDBI, NDWI) are unavailable in Open-Meteo ERA5 weather reanalysis.",
    },
  }
}

/**
 * Generates CSV text with explicit provenance metadata columns for download.
 */
export async function buildHistoricalCsvExport(params: {
  location: EnvironmentalLocation
  scope: "year_monthly" | "five_year_monthly" | "month_daily" | "year_daily"
  year: HistoricalArchiveYear
  month?: number
}): Promise<{ filename: string; csv: string }> {
  const { location, scope, year, month } = params
  const archive: NormalizedCityArchive = location.historicalCityId
    ? loadSyntheticCityArchive(location.historicalCityId)
    : await loadOpenMeteoReanalysisArchive(location)

  const safeCity = location.cityName.replace(/[^A-Za-z0-9]+/g, "_")
  const stateVal = location.stateName ?? "India"
  const src = archive.provenance.provider.name
  const cls = archive.provenance.dataClassification

  const esc = (v: unknown) => {
    if (v === null || v === undefined) return ""
    const s = String(v)
    return s.includes(",") || s.includes('"') || s.includes("\n")
      ? `"${s.replace(/"/g, '""')}"`
      : s
  }

  if (scope === "year_monthly" || scope === "five_year_monthly") {
    const rows =
      scope === "year_monthly"
        ? archive.monthlyAll.filter((m) => m.year === year)
        : archive.monthlyAll

    const headers = [
      "city",
      "state",
      "date_month_start",
      "year",
      "month",
      "air_temp_mean_c",
      "air_temp_min_mean_c",
      "air_temp_max_mean_c",
      "air_temp_peak_c",
      "rainfall_total_mm",
      "humidity_mean_pct",
      "wind_speed_mean_kmh",
      "cloud_cover_mean_pct",
      "solar_radiation_mean_mj_m2_day",
      "lst_day_mean_c",
      "lst_night_mean_c",
      "ndvi_proxy",
      "ndbi_proxy",
      "ndwi_proxy",
      "pm25_mean_ug_m3",
      "pm10_mean_ug_m3",
      "particulate_aqi_est",
      "high_heat_days_ge_36c",
      "data_classification",
      "data_source",
    ]
    const lines = [headers.join(",")]
    for (const r of rows) {
      lines.push(
        [
          location.cityName,
          stateVal,
          r.monthStart,
          r.year,
          r.month,
          r.airTempMeanC,
          r.airTempMinMeanC,
          r.airTempMaxMeanC,
          r.airTempPeakC,
          r.rainfallTotalMm,
          r.humidityMeanPct,
          r.windSpeedMeanKmh,
          r.cloudCoverMeanPct,
          r.solarRadiationMeanMj,
          r.lstDayMeanC,
          r.lstNightMeanC,
          r.ndvi,
          r.ndbi,
          r.ndwi,
          r.pm25MeanUgM3,
          r.pm10MeanUgM3,
          r.particulateAqiEst,
          r.highHeatDays,
          cls,
          src,
        ]
          .map(esc)
          .join(",")
      )
    }
    const suffix = scope === "year_monthly" ? `${year}_Monthly` : "2021_2025_Monthly"
    return {
      filename: `HeatShield_${safeCity}_${suffix}.csv`,
      csv: lines.join("\n"),
    }
  }

  // Daily scopes
  const yearDays = archive.dailyByYear.get(year) ?? []
  const dailyRows =
    scope === "month_daily" && month
      ? yearDays.filter((d) => Number(d.date.split("-")[1]) === month)
      : yearDays

  const headers = [
    "city",
    "state",
    "date",
    "air_temp_mean_c",
    "air_temp_min_c",
    "air_temp_max_c",
    "rainfall_mm",
    "humidity_pct",
    "wind_speed_kmh",
    "cloud_cover_pct",
    "solar_radiation_mj_m2_day",
    "pm25_ug_m3",
    "pm10_ug_m3",
    "particulate_aqi_est",
    "data_classification",
    "data_source",
  ]
  const lines = [headers.join(",")]
  for (const r of dailyRows) {
    lines.push(
      [
        location.cityName,
        stateVal,
        r.date,
        r.airTempMeanC,
        r.airTempMinC,
        r.airTempMaxC,
        r.rainfallMm,
        r.humidityPct,
        r.windSpeedKmh,
        r.cloudCoverPct,
        r.solarRadiationMj,
        r.pm25UgM3,
        r.pm10UgM3,
        r.particulateAqiEst,
        cls,
        src,
      ]
        .map(esc)
        .join(",")
    )
  }

  const suffix =
    scope === "month_daily" && month
      ? `${year}_${String(month).padStart(2, "0")}_Daily`
      : `${year}_Daily`
  return {
    filename: `HeatShield_${safeCity}_${suffix}.csv`,
    csv: lines.join("\n"),
  }
}
