/**
 * Heat Shield — Phase 2 Centralized Weather Data Types.
 *
 * Preserves all original CSV column names verbatim from:
 *   - Weather Data/Weather Data.csv (monthly)
 *   - Weather Data/weather_daily.csv (daily)
 *
 * Every response envelope explicitly carries `dataStatus`, `isSynthetic`,
 * `dataSource`, `units`, `location`, `requestedPeriod`, and `limitations`
 * so consumers can never confuse synthetic development fixtures with
 * authentic live observations or forecasts.
 */

export type DataStatus =
  | "SYNTHETIC"
  | "HISTORICAL_OBSERVATION"
  | "LIVE_OBSERVATION"
  | "FORECAST"
  | "SATELLITE_OBSERVATION"
  | "MODEL_ESTIMATE"
  | "UNAVAILABLE"

export type DataGranularity = "daily" | "monthly" | "annual"

export type IndianSeason = "winter" | "pre_monsoon" | "monsoon" | "post_monsoon"

export interface CityRegistryEntry {
  city_id: string
  city: string
  state: string
  country: string
  latitude: number
  longitude: number
  start_date: string
  end_date: string
  monthly_record_count: number
  daily_record_count: number
  data_status: DataStatus
  source: string
}

/** Exact schema of Weather Data/weather_daily.csv (21 columns). */
export interface WeatherDailyRecord {
  city_id: string
  city: string
  state: string
  country: string
  latitude: number
  longitude: number
  date: string
  year: number
  month: number
  air_temp_mean_c: number
  air_temp_min_c: number
  air_temp_max_c: number
  humidity_pct: number
  rainfall_mm: number
  wind_speed_kmh: number
  cloud_cover_pct: number
  solar_radiation_mj_m2_day: number
  pm25_ug_m3: number
  pm10_ug_m3: number
  data_status: DataStatus
  source: string
}

/** Exact schema of Weather Data/Weather Data.csv (28 columns). */
export interface WeatherMonthlyRecord {
  city_id: string
  city: string
  state: string
  country: string
  latitude: number
  longitude: number
  year: number
  month: number
  month_start: string
  days_in_month: number
  air_temp_mean_c: number
  air_temp_min_mean_c: number
  air_temp_max_mean_c: number
  air_temp_peak_c: number
  humidity_mean_pct: number
  rainfall_total_mm: number
  wind_speed_mean_kmh: number
  cloud_cover_mean_pct: number
  solar_radiation_mean_mj_m2_day: number
  lst_day_mean_c: number
  lst_night_mean_c: number
  ndvi: number
  ndbi: number
  ndwi: number
  pm25_mean_ug_m3: number
  pm10_mean_ug_m3: number
  data_status: DataStatus
  source: string
}

/** Aggregated annual environmental summary computed from monthly records. */
export interface AnnualEnvironmentalSummary {
  city_id: string
  city: string
  state: string
  country: string
  latitude: number
  longitude: number
  year: number
  months_covered: number
  air_temp_mean_c: number
  air_temp_min_mean_c: number
  air_temp_max_mean_c: number
  air_temp_peak_c: number
  humidity_mean_pct: number
  rainfall_total_mm: number
  wind_speed_mean_kmh: number
  cloud_cover_mean_pct: number
  solar_radiation_mean_mj_m2_day: number
  lst_day_mean_c: number
  lst_night_mean_c: number
  ndvi_mean: number
  ndbi_mean: number
  ndwi_mean: number
  pm25_mean_ug_m3: number
  pm10_mean_ug_m3: number
  data_status: DataStatus
  source: string
}

export type TrendMetricGroup =
  | "temperature"
  | "rainfall"
  | "lst"
  | "ndvi"
  | "ndbi"
  | "ndwi"
  | "air_pollution"

export interface TrendDataPoint {
  city_id: string
  city: string
  state: string
  period: string // YYYY-MM or YYYY-MM-DD or YYYY
  year: number
  month?: number
  values: Record<string, number>
}

export interface CityComparisonRecord {
  city_id: string
  city: string
  state: string
  country: string
  latitude: number
  longitude: number
  months_covered: number
  air_temp_mean_c: number
  air_temp_max_mean_c: number
  air_temp_peak_c: number
  humidity_mean_pct: number
  rainfall_total_mm: number
  wind_speed_mean_kmh: number
  cloud_cover_mean_pct: number
  solar_radiation_mean_mj_m2_day: number
  lst_day_mean_c: number
  lst_night_mean_c: number
  ndvi_mean: number
  ndbi_mean: number
  ndwi_mean: number
  pm25_mean_ug_m3: number
  pm10_mean_ug_m3: number
}

export interface LocationScope {
  scope: "single_city" | "multi_city" | "state" | "all_supported_cities"
  city_ids: string[]
  cities: string[]
  states: string[]
  country: string
  coordinates?: Array<{ city_id: string; city: string; latitude: number; longitude: number }>
  coverageNote: string
}

export interface RequestedTimePeriod {
  granularity: DataGranularity | "registry"
  startDate?: string
  endDate?: string
  year?: number
  month?: number
  years?: number[]
  availableStartDate: string
  availableEndDate: string
}

/**
 * Standard JSON response envelope required for all Heat Shield weather APIs
 * and reusable backend data services.
 */
export interface StandardWeatherResponse<T> {
  location: LocationScope
  requestedPeriod: RequestedTimePeriod
  units: Record<string, string>
  dataSource: string
  dataStatus: DataStatus
  isSynthetic: boolean
  recordCount: number
  records: T[]
  limitations: string[]
}

export interface WeatherQueryFilter {
  cityId?: string
  cityIds?: string[]
  state?: string
  year?: number
  month?: number
  startDate?: string
  endDate?: string
  variables?: string[]
  limit?: number
  offset?: number
}
