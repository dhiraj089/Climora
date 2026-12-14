/**
 * Shared query-parameter parser and validator for `/api/weather/*` routes.
 */
import type { DataGranularity, TrendMetricGroup, WeatherQueryFilter } from "./types"

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export const VALID_TREND_METRICS: readonly TrendMetricGroup[] = [
  "temperature",
  "rainfall",
  "lst",
  "ndvi",
  "ndbi",
  "ndwi",
  "air_pollution",
]

export interface ParsedWeatherQuery {
  filter: WeatherQueryFilter
  granularity?: DataGranularity
  metric?: TrendMetricGroup
  error?: string
}

export function parseWeatherSearchParams(searchParams: URLSearchParams): ParsedWeatherQuery {
  const filter: WeatherQueryFilter = {}

  const city = searchParams.get("city")?.trim()
  if (city) filter.cityId = city

  const citiesParam = searchParams.get("cities")?.trim()
  if (citiesParam) {
    filter.cityIds = citiesParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  }

  const state = searchParams.get("state")?.trim()
  if (state) filter.state = state

  const yearRaw = searchParams.get("year")?.trim()
  if (yearRaw) {
    const year = Number(yearRaw)
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      return { filter, error: `Invalid 'year' parameter: '${yearRaw}'. Expected integer year (2021-2025).` }
    }
    filter.year = year
  }

  const monthRaw = searchParams.get("month")?.trim()
  if (monthRaw) {
    const month = Number(monthRaw)
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      return { filter, error: `Invalid 'month' parameter: '${monthRaw}'. Expected integer 1-12.` }
    }
    filter.month = month
  }

  const startDate = searchParams.get("startDate")?.trim()
  if (startDate) {
    if (!ISO_DATE_RE.test(startDate)) {
      return { filter, error: `Invalid 'startDate': '${startDate}'. Expected YYYY-MM-DD.` }
    }
    filter.startDate = startDate
  }

  const endDate = searchParams.get("endDate")?.trim()
  if (endDate) {
    if (!ISO_DATE_RE.test(endDate)) {
      return { filter, error: `Invalid 'endDate': '${endDate}'. Expected YYYY-MM-DD.` }
    }
    filter.endDate = endDate
  }

  if (filter.startDate && filter.endDate && filter.startDate > filter.endDate) {
    return { filter, error: `'startDate' (${filter.startDate}) must be <= 'endDate' (${filter.endDate}).` }
  }

  const varsRaw = searchParams.get("variables")?.trim()
  if (varsRaw) {
    filter.variables = varsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  }

  const limitRaw = searchParams.get("limit")?.trim()
  if (limitRaw) {
    const limit = Number(limitRaw)
    if (!Number.isInteger(limit) || limit < 1) {
      return { filter, error: `Invalid 'limit': '${limitRaw}'. Expected positive integer.` }
    }
    filter.limit = limit
  }

  const offsetRaw = searchParams.get("offset")?.trim()
  if (offsetRaw) {
    const offset = Number(offsetRaw)
    if (!Number.isInteger(offset) || offset < 0) {
      return { filter, error: `Invalid 'offset': '${offsetRaw}'. Expected non-negative integer.` }
    }
    filter.offset = offset
  }

  let granularity: DataGranularity | undefined
  const granRaw = searchParams.get("granularity")?.trim().toLowerCase()
  if (granRaw) {
    if (granRaw !== "daily" && granRaw !== "monthly" && granRaw !== "annual") {
      return { filter, error: `Invalid 'granularity': '${granRaw}'. Expected daily, monthly, or annual.` }
    }
    granularity = granRaw
  }

  let metric: TrendMetricGroup | undefined
  const metricRaw = searchParams.get("metric")?.trim().toLowerCase()
  if (metricRaw) {
    if (!VALID_TREND_METRICS.includes(metricRaw as TrendMetricGroup)) {
      return {
        filter,
        error: `Invalid 'metric': '${metricRaw}'. Expected one of: ${VALID_TREND_METRICS.join(", ")}.`,
      }
    }
    metric = metricRaw as TrendMetricGroup
  }

  return { filter, granularity, metric }
}
