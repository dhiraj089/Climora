/**
 * Heat Shield — Variable Catalog, Units & Documented Schema Mapping.
 *
 * Preserves exact CSV column names and documents units, granularity,
 * physical bounds, and explicitly unsupported variables.
 */

export type VariableCategory =
  | "location"
  | "time"
  | "weather"
  | "satellite_proxy"
  | "air_pollution"
  | "metadata"

export interface VariableDefinition {
  key: string
  label: string
  category: VariableCategory
  unit: string
  granularity: "daily" | "monthly" | "both"
  dailyColumn: string | null
  monthlyColumn: string | null
  minBound?: number
  maxBound?: number
  notes: string
}

export const WEATHER_VARIABLE_CATALOG: readonly VariableDefinition[] = [
  // LOCATION
  { key: "city_id", label: "City ID", category: "location", unit: "identifier", granularity: "both", dailyColumn: "city_id", monthlyColumn: "city_id", notes: "Lowercase slug identifier for the city." },
  { key: "city", label: "City", category: "location", unit: "text", granularity: "both", dailyColumn: "city", monthlyColumn: "city", notes: "City display name." },
  { key: "state", label: "State / UT", category: "location", unit: "text", granularity: "both", dailyColumn: "state", monthlyColumn: "state", notes: "Indian state or union territory." },
  { key: "country", label: "Country", category: "location", unit: "text", granularity: "both", dailyColumn: "country", monthlyColumn: "country", notes: "Always 'India'." },
  { key: "latitude", label: "Latitude", category: "location", unit: "degrees_north", granularity: "both", dailyColumn: "latitude", monthlyColumn: "latitude", minBound: 6, maxBound: 38, notes: "Approximate city-center latitude (WGS84 decimal degrees)." },
  { key: "longitude", label: "Longitude", category: "location", unit: "degrees_east", granularity: "both", dailyColumn: "longitude", monthlyColumn: "longitude", minBound: 68, maxBound: 98, notes: "Approximate city-center longitude (WGS84 decimal degrees)." },

  // TIME
  { key: "date", label: "Date", category: "time", unit: "ISO-8601 (YYYY-MM-DD)", granularity: "daily", dailyColumn: "date", monthlyColumn: null, notes: "Calendar date (2021-01-01 to 2025-12-31)." },
  { key: "month_start", label: "Month Start Date", category: "time", unit: "ISO-8601 (YYYY-MM-01)", granularity: "monthly", dailyColumn: null, monthlyColumn: "month_start", notes: "First day of the calendar month." },
  { key: "days_in_month", label: "Days in Month", category: "time", unit: "days", granularity: "monthly", dailyColumn: null, monthlyColumn: "days_in_month", minBound: 28, maxBound: 31, notes: "Calendar day count including leap-year February 2024 (29 days)." },
  { key: "year", label: "Year", category: "time", unit: "calendar_year", granularity: "both", dailyColumn: "year", monthlyColumn: "year", minBound: 2021, maxBound: 2025, notes: "Calendar year (2021-2025)." },
  { key: "month", label: "Month", category: "time", unit: "calendar_month (1-12)", granularity: "both", dailyColumn: "month", monthlyColumn: "month", minBound: 1, maxBound: 12, notes: "Calendar month number." },

  // WEATHER
  { key: "air_temp_mean_c", label: "Mean Air Temperature", category: "weather", unit: "°C", granularity: "both", dailyColumn: "air_temp_mean_c", monthlyColumn: "air_temp_mean_c", minBound: -15, maxBound: 60, notes: "Daily mean air temperature or monthly mean of daily means." },
  { key: "air_temp_min_c", label: "Minimum Air Temperature", category: "weather", unit: "°C", granularity: "both", dailyColumn: "air_temp_min_c", monthlyColumn: "air_temp_min_mean_c", minBound: -15, maxBound: 60, notes: "Daily minimum or monthly mean of daily minima (`air_temp_min_mean_c`)." },
  { key: "air_temp_max_c", label: "Maximum Air Temperature", category: "weather", unit: "°C", granularity: "both", dailyColumn: "air_temp_max_c", monthlyColumn: "air_temp_max_mean_c", minBound: -15, maxBound: 60, notes: "Daily maximum or monthly mean of daily maxima (`air_temp_max_mean_c`)." },
  { key: "air_temp_peak_c", label: "Peak Air Temperature", category: "weather", unit: "°C", granularity: "monthly", dailyColumn: null, monthlyColumn: "air_temp_peak_c", minBound: -15, maxBound: 60, notes: "Maximum of daily air_temp_max_c within the month." },
  { key: "humidity_pct", label: "Relative Humidity", category: "weather", unit: "%", granularity: "both", dailyColumn: "humidity_pct", monthlyColumn: "humidity_mean_pct", minBound: 0, maxBound: 100, notes: "Daily relative humidity or monthly mean (`humidity_mean_pct`)." },
  { key: "rainfall_mm", label: "Rainfall", category: "weather", unit: "mm", granularity: "both", dailyColumn: "rainfall_mm", monthlyColumn: "rainfall_total_mm", minBound: 0, notes: "Daily total rainfall or monthly sum (`rainfall_total_mm`)." },
  { key: "wind_speed_kmh", label: "Wind Speed", category: "weather", unit: "km/h", granularity: "both", dailyColumn: "wind_speed_kmh", monthlyColumn: "wind_speed_mean_kmh", minBound: 0, notes: "Daily wind speed or monthly mean (`wind_speed_mean_kmh`)." },
  { key: "cloud_cover_pct", label: "Cloud Cover", category: "weather", unit: "%", granularity: "both", dailyColumn: "cloud_cover_pct", monthlyColumn: "cloud_cover_mean_pct", minBound: 0, maxBound: 100, notes: "Daily cloud cover or monthly mean (`cloud_cover_mean_pct`)." },
  { key: "solar_radiation_mj_m2_day", label: "Solar Radiation", category: "weather", unit: "MJ/m²/day", granularity: "both", dailyColumn: "solar_radiation_mj_m2_day", monthlyColumn: "solar_radiation_mean_mj_m2_day", minBound: 0, notes: "Daily solar energy or monthly mean (`solar_radiation_mean_mj_m2_day`)." },

  // SATELLITE INDEX PROXIES (MONTHLY ONLY — NEVER INTERPOLATED TO DAILY)
  { key: "lst_day_mean_c", label: "Daytime Land Surface Temperature (Proxy)", category: "satellite_proxy", unit: "°C", granularity: "monthly", dailyColumn: null, monthlyColumn: "lst_day_mean_c", notes: "Synthetic monthly daytime LST proxy; not a satellite retrieval." },
  { key: "lst_night_mean_c", label: "Nighttime Land Surface Temperature (Proxy)", category: "satellite_proxy", unit: "°C", granularity: "monthly", dailyColumn: null, monthlyColumn: "lst_night_mean_c", notes: "Synthetic monthly nighttime LST proxy; not a satellite retrieval." },
  { key: "ndvi", label: "NDVI (Synthetic Vegetation Proxy)", category: "satellite_proxy", unit: "dimensionless (-1 to 1)", granularity: "monthly", dailyColumn: null, monthlyColumn: "ndvi", minBound: -1, maxBound: 1, notes: "Synthetic monthly vegetation index proxy; never interpolated to daily." },
  { key: "ndbi", label: "NDBI (Synthetic Built-up Proxy)", category: "satellite_proxy", unit: "dimensionless (-1 to 1)", granularity: "monthly", dailyColumn: null, monthlyColumn: "ndbi", minBound: -1, maxBound: 1, notes: "Synthetic monthly built-up index proxy; never interpolated to daily." },
  { key: "ndwi", label: "NDWI (Synthetic Water Proxy)", category: "satellite_proxy", unit: "dimensionless (-1 to 1)", granularity: "monthly", dailyColumn: null, monthlyColumn: "ndwi", minBound: -1, maxBound: 1, notes: "Synthetic monthly water index proxy; never interpolated to daily." },

  // AIR POLLUTION
  { key: "pm25_ug_m3", label: "PM2.5 Concentration", category: "air_pollution", unit: "µg/m³", granularity: "both", dailyColumn: "pm25_ug_m3", monthlyColumn: "pm25_mean_ug_m3", minBound: 0, notes: "Daily synthetic PM2.5 or monthly mean (`pm25_mean_ug_m3`)." },
  { key: "pm10_ug_m3", label: "PM10 Concentration", category: "air_pollution", unit: "µg/m³", granularity: "both", dailyColumn: "pm10_ug_m3", monthlyColumn: "pm10_mean_ug_m3", minBound: 0, notes: "Daily synthetic PM10 or monthly mean (`pm10_mean_ug_m3`)." },

  // METADATA
  { key: "data_status", label: "Data Status", category: "metadata", unit: "enum", granularity: "both", dailyColumn: "data_status", monthlyColumn: "data_status", notes: "Always 'SYNTHETIC' for this dataset." },
  { key: "source", label: "Data Source", category: "metadata", unit: "text", granularity: "both", dailyColumn: "source", monthlyColumn: "source", notes: "Always 'HeatShield synthetic generator v1'." },
] as const

export const DAILY_UNITS: Record<string, string> = {
  latitude: "degrees_north",
  longitude: "degrees_east",
  air_temp_mean_c: "°C",
  air_temp_min_c: "°C",
  air_temp_max_c: "°C",
  humidity_pct: "%",
  rainfall_mm: "mm",
  wind_speed_kmh: "km/h",
  cloud_cover_pct: "%",
  solar_radiation_mj_m2_day: "MJ/m²/day",
  pm25_ug_m3: "µg/m³",
  pm10_ug_m3: "µg/m³",
}

export const MONTHLY_UNITS: Record<string, string> = {
  latitude: "degrees_north",
  longitude: "degrees_east",
  days_in_month: "days",
  air_temp_mean_c: "°C",
  air_temp_min_mean_c: "°C",
  air_temp_max_mean_c: "°C",
  air_temp_peak_c: "°C",
  humidity_mean_pct: "%",
  rainfall_total_mm: "mm",
  wind_speed_mean_kmh: "km/h",
  cloud_cover_mean_pct: "%",
  solar_radiation_mean_mj_m2_day: "MJ/m²/day",
  lst_day_mean_c: "°C",
  lst_night_mean_c: "°C",
  ndvi: "dimensionless (-1 to 1)",
  ndbi: "dimensionless (-1 to 1)",
  ndwi: "dimensionless (-1 to 1)",
  pm25_mean_ug_m3: "µg/m³",
  pm10_mean_ug_m3: "µg/m³",
}

export const STANDARD_SYNTHETIC_LIMITATIONS: readonly string[] = [
  "SYNTHETIC development dataset only (seed 20261208); not authentic historical weather or satellite observations.",
  "Covers 20 selected Indian cities at approximate city-center coordinates; does not cover all Indian cities or ward-level polygons.",
  "Satellite index proxies (LST, NDVI, NDBI, NDWI) are monthly heuristic proxies and are not interpolated into daily observations.",
  "Does not include validated UTCI, official CPCB/US AQI, measured flood/waterlogging depth, population exposure, hourly observations, live conditions, or forecasts.",
  "Must not be used for real-world public alerts, safety advisories, or production database writes.",
]

export const UNSUPPORTED_VARIABLES: readonly { variable: string; reason: string }[] = [
  { variable: "utci", reason: "No validated UTCI calculation or radiant temperature observations are included in the 5-year weather CSVs." },
  { variable: "official_aqi", reason: "Only synthetic PM2.5 and PM10 are provided; official CPCB/US AQI requires additional pollutants (NO2, O3, SO2, CO) and authentic monitors." },
  { variable: "waterlogging_depth_cm", reason: "No measured flood depth, drainage capacity, or DEM elevation grid is included." },
  { variable: "daily_satellite_indices", reason: "LST, NDVI, NDBI, and NDWI exist only at monthly granularity and must not be fabricated at daily resolution." },
  { variable: "hourly_observations", reason: "Finest temporal resolution in the dataset is daily (2021-01-01 to 2025-12-31)." },
  { variable: "live_weather_and_48h_forecast", reason: "Historical synthetic fixture ends 2025-12-31; live and forecast feeds require separate authentic providers." },
  { variable: "population_exposure_and_ward_boundaries", reason: "Coordinates are approximate city centers only, not ward polygons or census grids." },
]
