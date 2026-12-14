/**
 * Heat Shield — Reusable Centralized Weather Data Services.
 *
 * Provides indexed, parameterized queries over `data/weather/heatshield_weather.sqlite`
 * with consistent `StandardWeatherResponse<T>` envelopes.
 *
 * Every response carries:
 *   - location
 *   - requestedPeriod
 *   - units
 *   - dataSource
 *   - dataStatus ("SYNTHETIC")
 *   - isSynthetic (true)
 *   - recordCount
 *   - records
 *   - limitations
 */
import type {
  AnnualEnvironmentalSummary,
  CityComparisonRecord,
  CityRegistryEntry,
  DataGranularity,
  LocationScope,
  RequestedTimePeriod,
  StandardWeatherResponse,
  TrendDataPoint,
  TrendMetricGroup,
  WeatherDailyRecord,
  WeatherMonthlyRecord,
  WeatherQueryFilter,
} from "./types"
import {
  DAILY_UNITS,
  MONTHLY_UNITS,
  STANDARD_SYNTHETIC_LIMITATIONS,
  UNSUPPORTED_VARIABLES,
  WEATHER_VARIABLE_CATALOG,
} from "./variables"
import { INDIA_COVERAGE_NOTE, indiaCityRegistry, normalizeCityId } from "./cities"
import {
  WEATHER_VALIDATION_PATH,
  getDatasetMetadataMap,
  getWeatherDb,
  readWeatherJsonArtifact,
  toPlainRows,
} from "./store"
import { getMlFoundationManifest } from "./ml"
import { listRegisteredProviderDescriptors } from "./providers"

const DATASET_START_DATE = "2021-01-01"
const DATASET_END_DATE = "2025-12-31"
const DEFAULT_DATA_SOURCE = "HeatShield synthetic generator v1"
const MAX_DAILY_PAGE_LIMIT = 2000

const ALLOWED_DAILY_VALUE_COLS = new Set([
  "air_temp_mean_c",
  "air_temp_min_c",
  "air_temp_max_c",
  "humidity_pct",
  "rainfall_mm",
  "wind_speed_kmh",
  "cloud_cover_pct",
  "solar_radiation_mj_m2_day",
  "pm25_ug_m3",
  "pm10_ug_m3",
])

const ALLOWED_MONTHLY_VALUE_COLS = new Set([
  "air_temp_mean_c",
  "air_temp_min_mean_c",
  "air_temp_max_mean_c",
  "air_temp_peak_c",
  "humidity_mean_pct",
  "rainfall_total_mm",
  "wind_speed_mean_kmh",
  "cloud_cover_mean_pct",
  "solar_radiation_mean_mj_m2_day",
  "lst_day_mean_c",
  "lst_night_mean_c",
  "ndvi",
  "ndbi",
  "ndwi",
  "pm25_mean_ug_m3",
  "pm10_mean_ug_m3",
])

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}

function resolveCityIds(filter: WeatherQueryFilter): string[] | undefined {
  const ids: string[] = []
  if (filter.cityId) ids.push(normalizeCityId(filter.cityId))
  if (filter.cityIds) {
    for (const id of filter.cityIds) {
      const norm = normalizeCityId(id)
      if (norm && !ids.includes(norm)) ids.push(norm)
    }
  }
  return ids.length > 0 ? ids : undefined
}

function buildLocationScope(
  matchedCities: CityRegistryEntry[],
  filter: WeatherQueryFilter
): LocationScope {
  const cityIds = resolveCityIds(filter)
  let scope: LocationScope["scope"] = "all_supported_cities"
  if (cityIds && cityIds.length === 1) scope = "single_city"
  else if (cityIds && cityIds.length > 1) scope = "multi_city"
  else if (filter.state) scope = "state"

  const uniqueStates = Array.from(new Set(matchedCities.map((c) => c.state)))
  return {
    scope,
    city_ids: matchedCities.map((c) => c.city_id),
    cities: matchedCities.map((c) => c.city),
    states: uniqueStates,
    country: "India",
    coordinates: matchedCities.map((c) => ({
      city_id: c.city_id,
      city: c.city,
      latitude: c.latitude,
      longitude: c.longitude,
    })),
    coverageNote: INDIA_COVERAGE_NOTE,
  }
}

function buildRequestedPeriod(
  granularity: RequestedTimePeriod["granularity"],
  filter: WeatherQueryFilter
): RequestedTimePeriod {
  return {
    granularity,
    startDate: filter.startDate,
    endDate: filter.endDate,
    year: filter.year,
    month: filter.month,
    availableStartDate: DATASET_START_DATE,
    availableEndDate: DATASET_END_DATE,
  }
}

function buildWhereClause(
  filter: WeatherQueryFilter,
  dateColumn: "date" | "month_start"
): { where: string; params: Array<string | number> } {
  const clauses: string[] = []
  const params: Array<string | number> = []

  const cityIds = resolveCityIds(filter)
  if (cityIds && cityIds.length > 0) {
    clauses.push(`city_id IN (${cityIds.map(() => "?").join(", ")})`)
    params.push(...cityIds)
  }
  if (filter.state) {
    clauses.push("LOWER(state) = LOWER(?)")
    params.push(filter.state.trim())
  }
  if (filter.year !== undefined) {
    clauses.push("year = ?")
    params.push(filter.year)
  }
  if (filter.month !== undefined) {
    clauses.push("month = ?")
    params.push(filter.month)
  }
  if (filter.startDate) {
    clauses.push(`${dateColumn} >= ?`)
    params.push(filter.startDate)
  }
  if (filter.endDate) {
    clauses.push(`${dateColumn} <= ?`)
    params.push(filter.endDate)
  }

  return {
    where: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  }
}

function pickUnits(sourceUnits: Record<string, string>, variables?: string[]): Record<string, string> {
  if (!variables || variables.length === 0) return { ...sourceUnits }
  const picked: Record<string, string> = {}
  for (const v of variables) {
    if (sourceUnits[v]) picked[v] = sourceUnits[v]
  }
  return picked
}

/**
 * 1. Available cities from the centralized India city registry.
 */
export function getAvailableCities(
  filter: Pick<WeatherQueryFilter, "cityId" | "cityIds" | "state"> = {}
): StandardWeatherResponse<CityRegistryEntry> {
  const cityIds = resolveCityIds(filter)
  const cities = indiaCityRegistry.listCities({ state: filter.state, cityIds })

  return {
    location: buildLocationScope(cities, filter),
    requestedPeriod: buildRequestedPeriod("registry", filter),
    units: {
      latitude: "degrees_north",
      longitude: "degrees_east",
      monthly_record_count: "months",
      daily_record_count: "days",
    },
    dataSource: DEFAULT_DATA_SOURCE,
    dataStatus: "SYNTHETIC",
    isSynthetic: true,
    recordCount: cities.length,
    records: cities,
    limitations: [...STANDARD_SYNTHETIC_LIMITATIONS],
  }
}

/**
 * 2. Daily weather history (bounded pagination to avoid sending 36,520 rows at once).
 */
export function getDailyWeatherHistory(
  filter: WeatherQueryFilter = {}
): StandardWeatherResponse<Partial<WeatherDailyRecord>> {
  const db = getWeatherDb()
  const { where, params } = buildWhereClause(filter, "date")
  const limit = Math.min(Math.max(filter.limit ?? 366, 1), MAX_DAILY_PAGE_LIMIT)
  const offset = Math.max(filter.offset ?? 0, 0)

  const selectedVars = (filter.variables ?? []).filter((v) => ALLOWED_DAILY_VALUE_COLS.has(v))
  const baseCols = ["city_id", "city", "state", "country", "latitude", "longitude", "date", "year", "month"]
  const valueCols =
    selectedVars.length > 0 ? selectedVars : Array.from(ALLOWED_DAILY_VALUE_COLS)
  const selectCols = [...baseCols, ...valueCols, "data_status", "source"]

  const sql = `
    SELECT ${selectCols.join(", ")}
    FROM weather_daily
    ${where}
    ORDER BY city_id ASC, date ASC
    LIMIT ? OFFSET ?
  `
  const rows = toPlainRows<Partial<WeatherDailyRecord>>(
    db.prepare(sql).all(...params, limit, offset)
  )

  const matchedCityIds = Array.from(new Set(rows.map((r) => r.city_id!).filter(Boolean)))
  const matchedCities =
    matchedCityIds.length > 0
      ? indiaCityRegistry.listCities({ cityIds: matchedCityIds })
      : indiaCityRegistry.listCities({ state: filter.state, cityIds: resolveCityIds(filter) })

  const limitations = [...STANDARD_SYNTHETIC_LIMITATIONS]
  if (rows.length === limit) {
    limitations.push(
      `Result capped at limit=${limit} (offset=${offset}) to prevent sending the full 36,520-row historical table to the browser. Pass cityId, date range, or pagination parameters to narrow results.`
    )
  }

  return {
    location: buildLocationScope(matchedCities, filter),
    requestedPeriod: buildRequestedPeriod("daily", filter),
    units: pickUnits(DAILY_UNITS, selectedVars.length > 0 ? selectedVars : undefined),
    dataSource: DEFAULT_DATA_SOURCE,
    dataStatus: "SYNTHETIC",
    isSynthetic: true,
    recordCount: rows.length,
    records: rows,
    limitations,
  }
}

/**
 * 3. Monthly weather & satellite-proxy history.
 */
export function getMonthlyWeatherHistory(
  filter: WeatherQueryFilter = {}
): StandardWeatherResponse<Partial<WeatherMonthlyRecord>> {
  const db = getWeatherDb()
  const { where, params } = buildWhereClause(filter, "month_start")
  const limit = Math.min(Math.max(filter.limit ?? 1200, 1), 1200)
  const offset = Math.max(filter.offset ?? 0, 0)

  const selectedVars = (filter.variables ?? []).filter((v) => ALLOWED_MONTHLY_VALUE_COLS.has(v))
  const baseCols = [
    "city_id",
    "city",
    "state",
    "country",
    "latitude",
    "longitude",
    "year",
    "month",
    "month_start",
    "days_in_month",
  ]
  const valueCols =
    selectedVars.length > 0 ? selectedVars : Array.from(ALLOWED_MONTHLY_VALUE_COLS)
  const selectCols = [...baseCols, ...valueCols, "data_status", "source"]

  const sql = `
    SELECT ${selectCols.join(", ")}
    FROM weather_monthly
    ${where}
    ORDER BY city_id ASC, year ASC, month ASC
    LIMIT ? OFFSET ?
  `
  const rows = toPlainRows<Partial<WeatherMonthlyRecord>>(
    db.prepare(sql).all(...params, limit, offset)
  )

  const matchedCityIds = Array.from(new Set(rows.map((r) => r.city_id!).filter(Boolean)))
  const matchedCities =
    matchedCityIds.length > 0
      ? indiaCityRegistry.listCities({ cityIds: matchedCityIds })
      : indiaCityRegistry.listCities({ state: filter.state, cityIds: resolveCityIds(filter) })

  return {
    location: buildLocationScope(matchedCities, filter),
    requestedPeriod: buildRequestedPeriod("monthly", filter),
    units: pickUnits(MONTHLY_UNITS, selectedVars.length > 0 ? selectedVars : undefined),
    dataSource: DEFAULT_DATA_SOURCE,
    dataStatus: "SYNTHETIC",
    isSynthetic: true,
    recordCount: rows.length,
    records: rows,
    limitations: [...STANDARD_SYNTHETIC_LIMITATIONS],
  }
}

/**
 * 4. Annual environmental summaries aggregated from monthly records.
 */
export function getAnnualEnvironmentalSummaries(
  filter: WeatherQueryFilter = {}
): StandardWeatherResponse<AnnualEnvironmentalSummary> {
  const db = getWeatherDb()
  const { where, params } = buildWhereClause(filter, "month_start")

  const sql = `
    SELECT
      city_id,
      city,
      state,
      country,
      latitude,
      longitude,
      year,
      COUNT(*) AS months_covered,
      ROUND(AVG(air_temp_mean_c), 2) AS air_temp_mean_c,
      ROUND(AVG(air_temp_min_mean_c), 2) AS air_temp_min_mean_c,
      ROUND(AVG(air_temp_max_mean_c), 2) AS air_temp_max_mean_c,
      ROUND(MAX(air_temp_peak_c), 2) AS air_temp_peak_c,
      ROUND(AVG(humidity_mean_pct), 2) AS humidity_mean_pct,
      ROUND(SUM(rainfall_total_mm), 2) AS rainfall_total_mm,
      ROUND(AVG(wind_speed_mean_kmh), 2) AS wind_speed_mean_kmh,
      ROUND(AVG(cloud_cover_mean_pct), 2) AS cloud_cover_mean_pct,
      ROUND(AVG(solar_radiation_mean_mj_m2_day), 2) AS solar_radiation_mean_mj_m2_day,
      ROUND(AVG(lst_day_mean_c), 2) AS lst_day_mean_c,
      ROUND(AVG(lst_night_mean_c), 2) AS lst_night_mean_c,
      ROUND(AVG(ndvi), 3) AS ndvi_mean,
      ROUND(AVG(ndbi), 3) AS ndbi_mean,
      ROUND(AVG(ndwi), 3) AS ndwi_mean,
      ROUND(AVG(pm25_mean_ug_m3), 2) AS pm25_mean_ug_m3,
      ROUND(AVG(pm10_mean_ug_m3), 2) AS pm10_mean_ug_m3,
      MAX(data_status) AS data_status,
      MAX(source) AS source
    FROM weather_monthly
    ${where}
    GROUP BY city_id, city, state, country, latitude, longitude, year
    ORDER BY city_id ASC, year ASC
  `
  const rows = toPlainRows<AnnualEnvironmentalSummary>(db.prepare(sql).all(...params))

  const matchedCityIds = Array.from(new Set(rows.map((r) => r.city_id)))
  const matchedCities =
    matchedCityIds.length > 0
      ? indiaCityRegistry.listCities({ cityIds: matchedCityIds })
      : indiaCityRegistry.listCities({ state: filter.state, cityIds: resolveCityIds(filter) })

  return {
    location: buildLocationScope(matchedCities, filter),
    requestedPeriod: buildRequestedPeriod("annual", filter),
    units: {
      air_temp_mean_c: "°C",
      air_temp_min_mean_c: "°C",
      air_temp_max_mean_c: "°C",
      air_temp_peak_c: "°C",
      humidity_mean_pct: "%",
      rainfall_total_mm: "mm/year",
      wind_speed_mean_kmh: "km/h",
      cloud_cover_mean_pct: "%",
      solar_radiation_mean_mj_m2_day: "MJ/m²/day",
      lst_day_mean_c: "°C",
      lst_night_mean_c: "°C",
      ndvi_mean: "dimensionless (-1 to 1)",
      ndbi_mean: "dimensionless (-1 to 1)",
      ndwi_mean: "dimensionless (-1 to 1)",
      pm25_mean_ug_m3: "µg/m³",
      pm10_mean_ug_m3: "µg/m³",
    },
    dataSource: DEFAULT_DATA_SOURCE,
    dataStatus: "SYNTHETIC",
    isSynthetic: true,
    recordCount: rows.length,
    records: rows,
    limitations: [...STANDARD_SYNTHETIC_LIMITATIONS],
  }
}

const TREND_GROUP_CONFIG: Record<
  TrendMetricGroup,
  {
    monthlyColumns: string[]
    units: Record<string, string>
    note?: string
  }
> = {
  temperature: {
    monthlyColumns: [
      "air_temp_mean_c",
      "air_temp_min_mean_c",
      "air_temp_max_mean_c",
      "air_temp_peak_c",
    ],
    units: {
      air_temp_mean_c: "°C",
      air_temp_min_mean_c: "°C",
      air_temp_max_mean_c: "°C",
      air_temp_peak_c: "°C",
    },
  },
  rainfall: {
    monthlyColumns: ["rainfall_total_mm", "humidity_mean_pct", "cloud_cover_mean_pct"],
    units: {
      rainfall_total_mm: "mm",
      humidity_mean_pct: "%",
      cloud_cover_mean_pct: "%",
    },
  },
  lst: {
    monthlyColumns: ["lst_day_mean_c", "lst_night_mean_c"],
    units: { lst_day_mean_c: "°C", lst_night_mean_c: "°C" },
    note: "Monthly synthetic LST proxies only; never interpolated to daily resolution.",
  },
  ndvi: {
    monthlyColumns: ["ndvi"],
    units: { ndvi: "dimensionless (-1 to 1)" },
    note: "Monthly synthetic NDVI proxy only; never interpolated to daily resolution.",
  },
  ndbi: {
    monthlyColumns: ["ndbi"],
    units: { ndbi: "dimensionless (-1 to 1)" },
    note: "Monthly synthetic NDBI proxy only; never interpolated to daily resolution.",
  },
  ndwi: {
    monthlyColumns: ["ndwi"],
    units: { ndwi: "dimensionless (-1 to 1)" },
    note: "Monthly synthetic NDWI proxy only; never interpolated to daily resolution.",
  },
  air_pollution: {
    monthlyColumns: ["pm25_mean_ug_m3", "pm10_mean_ug_m3"],
    units: { pm25_mean_ug_m3: "µg/m³", pm10_mean_ug_m3: "µg/m³" },
    note: "Synthetic PM2.5 and PM10 concentrations; official CPCB/US AQI is not included.",
  },
}

/**
 * 5. Generalized environmental trend query (monthly or annual).
 */
export function getTrendByGroup(
  group: TrendMetricGroup,
  filter: WeatherQueryFilter & { granularity?: "monthly" | "annual" } = {}
): StandardWeatherResponse<TrendDataPoint> {
  const cfg = TREND_GROUP_CONFIG[group]
  const granularity = filter.granularity === "annual" ? "annual" : "monthly"

  const limitations = [...STANDARD_SYNTHETIC_LIMITATIONS]
  if (cfg.note) limitations.push(cfg.note)

  if (granularity === "annual") {
    const annual = getAnnualEnvironmentalSummaries(filter)
    const points: TrendDataPoint[] = annual.records.map((r) => {
      const values: Record<string, number> = {}
      if (group === "temperature") {
        values.air_temp_mean_c = r.air_temp_mean_c
        values.air_temp_min_mean_c = r.air_temp_min_mean_c
        values.air_temp_max_mean_c = r.air_temp_max_mean_c
        values.air_temp_peak_c = r.air_temp_peak_c
      } else if (group === "rainfall") {
        values.rainfall_total_mm = r.rainfall_total_mm
        values.humidity_mean_pct = r.humidity_mean_pct
        values.cloud_cover_mean_pct = r.cloud_cover_mean_pct
      } else if (group === "lst") {
        values.lst_day_mean_c = r.lst_day_mean_c
        values.lst_night_mean_c = r.lst_night_mean_c
      } else if (group === "ndvi") {
        values.ndvi = r.ndvi_mean
      } else if (group === "ndbi") {
        values.ndbi = r.ndbi_mean
      } else if (group === "ndwi") {
        values.ndwi = r.ndwi_mean
      } else if (group === "air_pollution") {
        values.pm25_mean_ug_m3 = r.pm25_mean_ug_m3
        values.pm10_mean_ug_m3 = r.pm10_mean_ug_m3
      }
      return {
        city_id: r.city_id,
        city: r.city,
        state: r.state,
        period: String(r.year),
        year: r.year,
        values,
      }
    })
    return {
      location: annual.location,
      requestedPeriod: buildRequestedPeriod("annual", filter),
      units: { ...cfg.units },
      dataSource: DEFAULT_DATA_SOURCE,
      dataStatus: "SYNTHETIC",
      isSynthetic: true,
      recordCount: points.length,
      records: points,
      limitations,
    }
  }

  const monthly = getMonthlyWeatherHistory({
    ...filter,
    variables: cfg.monthlyColumns,
  })

  const points: TrendDataPoint[] = monthly.records.map((r) => {
    const values: Record<string, number> = {}
    for (const col of cfg.monthlyColumns) {
      const val = (r as Record<string, unknown>)[col]
      if (typeof val === "number") values[col] = val
    }
    const mm = String(r.month ?? 1).padStart(2, "0")
    return {
      city_id: r.city_id!,
      city: r.city!,
      state: r.state!,
      period: `${r.year}-${mm}`,
      year: r.year!,
      month: r.month!,
      values,
    }
  })

  return {
    location: monthly.location,
    requestedPeriod: buildRequestedPeriod("monthly", filter),
    units: { ...cfg.units },
    dataSource: DEFAULT_DATA_SOURCE,
    dataStatus: "SYNTHETIC",
    isSynthetic: true,
    recordCount: points.length,
    records: points,
    limitations,
  }
}

export const getTemperatureTrends = (
  filter: WeatherQueryFilter & { granularity?: "monthly" | "annual" } = {}
) => getTrendByGroup("temperature", filter)

export const getRainfallTrends = (
  filter: WeatherQueryFilter & { granularity?: "monthly" | "annual" } = {}
) => getTrendByGroup("rainfall", filter)

export const getLstTrends = (
  filter: WeatherQueryFilter & { granularity?: "monthly" | "annual" } = {}
) => getTrendByGroup("lst", filter)

export const getNdviTrends = (
  filter: WeatherQueryFilter & { granularity?: "monthly" | "annual" } = {}
) => getTrendByGroup("ndvi", filter)

export const getNdbiTrends = (
  filter: WeatherQueryFilter & { granularity?: "monthly" | "annual" } = {}
) => getTrendByGroup("ndbi", filter)

export const getNdwiTrends = (
  filter: WeatherQueryFilter & { granularity?: "monthly" | "annual" } = {}
) => getTrendByGroup("ndwi", filter)

export const getAirPollutionTrends = (
  filter: WeatherQueryFilter & { granularity?: "monthly" | "annual" } = {}
) => getTrendByGroup("air_pollution", filter)

/**
 * 6. Multi-city comparison aggregated over the requested time window.
 */
export function compareCities(
  filter: WeatherQueryFilter = {}
): StandardWeatherResponse<CityComparisonRecord> {
  const db = getWeatherDb()
  const { where, params } = buildWhereClause(filter, "month_start")

  const sql = `
    SELECT
      city_id,
      city,
      state,
      country,
      latitude,
      longitude,
      COUNT(*) AS months_covered,
      ROUND(AVG(air_temp_mean_c), 2) AS air_temp_mean_c,
      ROUND(AVG(air_temp_max_mean_c), 2) AS air_temp_max_mean_c,
      ROUND(MAX(air_temp_peak_c), 2) AS air_temp_peak_c,
      ROUND(AVG(humidity_mean_pct), 2) AS humidity_mean_pct,
      ROUND(SUM(rainfall_total_mm), 2) AS rainfall_total_mm,
      ROUND(AVG(wind_speed_mean_kmh), 2) AS wind_speed_mean_kmh,
      ROUND(AVG(cloud_cover_mean_pct), 2) AS cloud_cover_mean_pct,
      ROUND(AVG(solar_radiation_mean_mj_m2_day), 2) AS solar_radiation_mean_mj_m2_day,
      ROUND(AVG(lst_day_mean_c), 2) AS lst_day_mean_c,
      ROUND(AVG(lst_night_mean_c), 2) AS lst_night_mean_c,
      ROUND(AVG(ndvi), 3) AS ndvi_mean,
      ROUND(AVG(ndbi), 3) AS ndbi_mean,
      ROUND(AVG(ndwi), 3) AS ndwi_mean,
      ROUND(AVG(pm25_mean_ug_m3), 2) AS pm25_mean_ug_m3,
      ROUND(AVG(pm10_mean_ug_m3), 2) AS pm10_mean_ug_m3
    FROM weather_monthly
    ${where}
    GROUP BY city_id, city, state, country, latitude, longitude
    ORDER BY air_temp_mean_c DESC
  `
  const rows = toPlainRows<CityComparisonRecord>(db.prepare(sql).all(...params)).map((r) => ({
    ...r,
    air_temp_mean_c: round2(r.air_temp_mean_c),
    air_temp_max_mean_c: round2(r.air_temp_max_mean_c),
    air_temp_peak_c: round2(r.air_temp_peak_c),
    humidity_mean_pct: round2(r.humidity_mean_pct),
    rainfall_total_mm: round2(r.rainfall_total_mm),
    wind_speed_mean_kmh: round2(r.wind_speed_mean_kmh),
    cloud_cover_mean_pct: round2(r.cloud_cover_mean_pct),
    solar_radiation_mean_mj_m2_day: round2(r.solar_radiation_mean_mj_m2_day),
    lst_day_mean_c: round2(r.lst_day_mean_c),
    lst_night_mean_c: round2(r.lst_night_mean_c),
    ndvi_mean: round3(r.ndvi_mean),
    ndbi_mean: round3(r.ndbi_mean),
    ndwi_mean: round3(r.ndwi_mean),
    pm25_mean_ug_m3: round2(r.pm25_mean_ug_m3),
    pm10_mean_ug_m3: round2(r.pm10_mean_ug_m3),
  }))

  const matchedCityIds = rows.map((r) => r.city_id)
  const matchedCities =
    matchedCityIds.length > 0
      ? indiaCityRegistry.listCities({ cityIds: matchedCityIds })
      : indiaCityRegistry.listCities({ state: filter.state, cityIds: resolveCityIds(filter) })

  return {
    location: buildLocationScope(matchedCities, filter),
    requestedPeriod: buildRequestedPeriod("monthly", filter),
    units: {
      air_temp_mean_c: "°C",
      air_temp_max_mean_c: "°C",
      air_temp_peak_c: "°C",
      humidity_mean_pct: "%",
      rainfall_total_mm: "mm (period total)",
      wind_speed_mean_kmh: "km/h",
      cloud_cover_mean_pct: "%",
      solar_radiation_mean_mj_m2_day: "MJ/m²/day",
      lst_day_mean_c: "°C",
      lst_night_mean_c: "°C",
      ndvi_mean: "dimensionless (-1 to 1)",
      ndbi_mean: "dimensionless (-1 to 1)",
      ndwi_mean: "dimensionless (-1 to 1)",
      pm25_mean_ug_m3: "µg/m³",
      pm10_mean_ug_m3: "µg/m³",
    },
    dataSource: DEFAULT_DATA_SOURCE,
    dataStatus: "SYNTHETIC",
    isSynthetic: true,
    recordCount: rows.length,
    records: rows,
    limitations: [...STANDARD_SYNTHETIC_LIMITATIONS],
  }
}

/**
 * 7. Unified historical date-range filter supporting daily, monthly, or annual granularity.
 */
export function filterHistoricalDateRange(
  filter: WeatherQueryFilter & { granularity?: DataGranularity }
) {
  const granularity = filter.granularity ?? "monthly"
  if (granularity === "daily") return getDailyWeatherHistory(filter)
  if (granularity === "annual") return getAnnualEnvironmentalSummaries(filter)
  return getMonthlyWeatherHistory(filter)
}

/**
 * 8. Centralized dataset overview, provenance, validation, and ML foundation status.
 */
export function getDatasetOverview() {
  const metadata = getDatasetMetadataMap()
  const validation = readWeatherJsonArtifact<Record<string, unknown>>(WEATHER_VALIDATION_PATH)
  const mlManifest = getMlFoundationManifest()
  const cities = indiaCityRegistry.listCities()

  return {
    location: buildLocationScope(cities, {}),
    requestedPeriod: buildRequestedPeriod("registry", {}),
    units: { ...MONTHLY_UNITS },
    dataSource: metadata.source ?? DEFAULT_DATA_SOURCE,
    dataStatus: "SYNTHETIC" as const,
    isSynthetic: true,
    recordCount: 1,
    records: [
      {
        datasetName: metadata.dataset_name,
        generatorSeed: Number(metadata.generator_seed ?? 20261208),
        dateRange: {
          startDate: metadata.start_date ?? DATASET_START_DATE,
          endDate: metadata.end_date ?? DATASET_END_DATE,
        },
        counts: {
          cities: Number(metadata.city_count ?? cities.length),
          monthlyRecords: Number(metadata.monthly_records ?? 1200),
          dailyRecords: Number(metadata.daily_records ?? 36520),
          monthsPerCity: 60,
        },
        validationStatus: metadata.validation_status ?? "PASSED",
        validatedAt: metadata.validated_at ?? null,
        availableVariables: WEATHER_VARIABLE_CATALOG,
        unsupportedVariables: UNSUPPORTED_VARIABLES,
        providers: listRegisteredProviderDescriptors(),
        mlFoundation: mlManifest
          ? {
              mlMode: mlManifest.ml_mode,
              splitPolicy: mlManifest.split_policy,
              dailySplits: mlManifest.daily_features.splits,
              monthlySplits: mlManifest.monthly_features.splits,
            }
          : null,
        validationChecksSummary: validation
          ? {
              overallStatus: validation.overall_status,
              totalChecks: Array.isArray(validation.checks) ? validation.checks.length : 0,
            }
          : null,
      },
    ],
    limitations: [...STANDARD_SYNTHETIC_LIMITATIONS],
  }
}
