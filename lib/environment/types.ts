/**
 * Heat Shield India — Phase 3 Centralized Environmental Data Types.
 *
 * Strictly separates authentic live NWP/CAMS model data, forecasts,
 * satellite-derived observations (future), and synthetic historical data.
 */

export type DataClassification =
  | "OBSERVED"
  | "REANALYSIS"
  | "SATELLITE_DERIVED"
  | "MODEL_ESTIMATED"
  | "FORECAST"
  | "SYNTHETIC"
  | "UNAVAILABLE"

export type CacheStatus = "LIVE" | "CACHED" | "STALE" | "BYPASS" | "UNAVAILABLE"

export type DataFreshness = "FRESH" | "CACHED" | "STALE" | "HISTORICAL_STATIC" | "UNAVAILABLE"

export type SourceHealthStatus =
  | "Available"
  | "Cached"
  | "Stale"
  | "Unavailable"
  | "Not configured"
  | "Synthetic development data"

export interface Coordinates {
  latitude: number
  longitude: number
}

export type GeographicalScope = "NATIONAL" | "STATE" | "CITY" | "COORDINATES"

export interface LocationCapabilityFlags {
  HAS_SYNTHETIC_HISTORY: boolean
  HAS_LIVE_WEATHER: boolean
  HAS_AIR_QUALITY: boolean
  HAS_SATELLITE_DATA: boolean
  HAS_VALIDATED_MODEL: boolean
}

export interface EnvironmentalLocation {
  /** Stable unique identifier (e.g., "thane", "itanagar", or "in-om-1254661") */
  locationId: string
  /** Optional Open-Meteo / GeoNames numeric ID */
  providerLocationId?: number
  cityName: string
  stateName: string | null
  regionType?: "state" | "union_territory"
  districtName?: string | null
  localityName?: string | null
  /** Disambiguated display label, e.g. "Thane, Maharashtra" */
  displayName: string
  country: string
  countryCode: string
  latitude: number
  longitude: number
  timezone: string
  elevationMeters: number | null
  population?: number | null
  postcodes?: string[]
  featureCode?: string | null
  isCapital?: boolean
  isNationalRepresentative?: boolean
  /** Matching city_id in the 20-city Phase 2 synthetic historical registry, if any */
  historicalCityId: string | null
  availability: {
    historicalData: boolean
    liveWeather: boolean
    airQuality: boolean
    satelliteData: boolean
    validatedModel?: boolean
  }
  /** Explicit Phase 6.1.1 independent data-availability flags */
  capabilities?: LocationCapabilityFlags
  geographicalSource?: string
  source:
    | "india_registry"
    | "historical_registry"
    | "open_meteo_geocoding"
    | "coordinates_lookup"
    | "browser_geolocation"
}

/** Centralized shared geographical selection state (NATIONAL | STATE | CITY | COORDINATES). */
export interface SharedLocationSelection {
  scope: GeographicalScope
  selectedState: string | null
  selectedCity: EnvironmentalLocation | null
  coordinates: Coordinates | null
  monitoringLocationIds: string[]
  dataCoverageSummary: string
  timezone: string
  selectedAt: string
}

/** Shared selected-location state interface for future dashboard pages. */
export interface SelectedLocationState {
  selected: EnvironmentalLocation
  selectionMode: "default" | "search" | "historical_registry" | "india_registry" | "browser_geolocation"
  selectedAt: string
  geolocationConsentGranted: boolean
}

/** Explicit opt-in browser geolocation contract (never auto-collected or persisted). */
export interface BrowserGeolocationRequest {
  explicitUserPermission: boolean
  persistLocation: false
  timeoutMs?: number
  maximumAgeMs?: number
}

export interface ProviderAttribution {
  name: string
  endpoint: string
  documentationUrl: string
  attribution: string
  license: string
  commercialUseNote: string
}

export interface VariableProvenance {
  classification: DataClassification
  provider: string
  unit: string
  spatialResolution?: string
  note?: string
}

export interface CacheMetadata {
  status: CacheStatus
  ttlSeconds: number
  cachedAt: string | null
  expiresAt: string | null
  ageSeconds: number | null
  staleFallbackUsed: boolean
  cacheControlHeader: string
}

export interface EnvironmentalErrorInfo {
  code: string
  message: string
  httpStatus?: number
  retryable: boolean
  providerMessage?: string
}

/**
 * Standardized Phase 3 response envelope for all environmental data APIs.
 */
export interface EnvironmentalApiResponse<T> {
  ok: boolean
  location: EnvironmentalLocation | null
  coordinates: Coordinates | null
  provider: ProviderAttribution
  dataClassification: DataClassification
  variableProvenance?: Record<string, VariableProvenance>
  /** Timestamp of the measurement, model run, or reference period */
  modelTimestamp: string | null
  /** Provider timezone identifier (e.g., "Asia/Kolkata") */
  timezone: string
  timezoneAbbreviation?: string
  /** UTC ISO timestamp when Heat Shield fetched or served this payload */
  fetchTimestamp: string
  units: Record<string, string>
  data: T | null
  cache: CacheMetadata
  freshness: DataFreshness
  spatialResolution: string
  limitations: string[]
  error: EnvironmentalErrorInfo | null
}

/** Live current weather + daily summary from Open-Meteo Weather Forecast API */
export interface CurrentWeatherValues {
  time: string
  intervalSeconds: number | null
  temperature2m: number | null
  relativeHumidity2m: number | null
  apparentTemperature: number | null
  dewPoint2m: number | null
  precipitation: number | null
  rain: number | null
  weatherCode: number | null
  weatherCondition: string | null
  cloudCover: number | null
  pressureMsl: number | null
  surfacePressure: number | null
  windSpeed10m: number | null
  windDirection10m: number | null
  windGusts10m: number | null
  isDay: boolean | null
  /** Supplemental current-hour variables matched from hourly NWP output */
  precipitationProbability: number | null
  shortwaveRadiation: number | null
  uvIndex: number | null
  soilTemperature0cm: number | null
  soilMoisture0To1cm: number | null
  visibilityMeters: number | null
}

export interface DailyWeatherSummary {
  date: string
  temperature2mMax: number | null
  temperature2mMin: number | null
  apparentTemperatureMax: number | null
  apparentTemperatureMin: number | null
  precipitationSum: number | null
  precipitationProbabilityMax: number | null
  windSpeed10mMax: number | null
  sunrise: string | null
  sunset: string | null
  uvIndexMax: number | null
}

export interface HeatStressAssessment {
  apparentTemperatureC: {
    value: number | null
    classification: DataClassification
    formula: string
  }
  heatIndexC: {
    value: number | null
    classification: DataClassification
    formula: string
    note: string
  }
  wetBulbTemperatureC: {
    value: number | null
    classification: DataClassification
    formula: string
    note: string
  }
  utciC: {
    value: null
    classification: "UNAVAILABLE"
    reason: string
  }
  environmentalHeatRisk: {
    level: "Low" | "Moderate" | "High" | "Very High" | "Extreme" | "Unavailable"
    basis: string
    disclaimer: string
  }
  potentialOutdoorExposureRisk: {
    level: "Low" | "Moderate" | "High" | "Very High" | "Extreme" | "Unavailable"
    guidance: string
    disclaimer: string
  }
}

export interface CurrentWeatherPayload {
  current: CurrentWeatherValues
  today: DailyWeatherSummary | null
  daily: DailyWeatherSummary[]
  heatStress: HeatStressAssessment
  satelliteStatus: SatelliteObservationPayload
}

/** 48-hour forecast point */
export interface HourlyForecastPoint {
  time: string
  hourOffset: number
  temperature2m: number | null
  apparentTemperature: number | null
  relativeHumidity2m: number | null
  dewPoint2m: number | null
  precipitation: number | null
  rain: number | null
  precipitationProbability: number | null
  windSpeed10m: number | null
  windDirection10m: number | null
  windGusts10m: number | null
  cloudCover: number | null
  pressureMsl: number | null
  surfacePressure: number | null
  shortwaveRadiation: number | null
  uvIndex: number | null
  soilTemperature0cm: number | null
  soilMoisture0To1cm: number | null
  visibilityMeters: number | null
  weatherCode: number | null
  weatherCondition: string | null
  isDay: boolean | null
}

export interface Forecast48hPayload {
  forecastType: "NUMERICAL_WEATHER_MODEL_OUTPUT"
  requestedHours: number
  returnedHours: number
  startTime: string | null
  endTime: string | null
  hourly: HourlyForecastPoint[]
  daily: DailyWeatherSummary[]
}

/** Live air quality from Open-Meteo Air Quality API (CAMS) */
export interface AirQualityMetrics {
  time: string
  pm25: number | null
  pm10: number | null
  carbonMonoxide: number | null
  nitrogenDioxide: number | null
  sulphurDioxide: number | null
  ozone: number | null
  ammonia?: number | null
  dust?: number | null
  aerosolOpticalDepth?: number | null
  europeanAqi?: number | null
  usAqi: number | null
  usAqiCategory: string | null
  subIndices?: {
    pm25: number | null
    pm10: number | null
    nitrogenDioxide: number | null
    ozone: number | null
    sulphurDioxide: number | null
    carbonMonoxide: number | null
  }
}

export interface AirQualityPayload {
  current: AirQualityMetrics
  hourlyHistory?: AirQualityMetrics[]
  hourlyForecast: AirQualityMetrics[]
  aqiStandard: {
    activeStandard: "US_EPA_AQI"
    isIndianCpcbAqi: false
    indianCpcbAqiStatus: "UNAVAILABLE"
    note: string
  }
  modelResolutionNote: string
}

/** Future authentic satellite data interface (LST, NDVI, NDBI, NDWI) */
export interface SatelliteObservationPayload {
  status: "UNAVAILABLE" | "AVAILABLE"
  classification: "SATELLITE_DERIVED" | "UNAVAILABLE"
  lstDayC: number | null
  lstNightC: number | null
  ndvi: number | null
  ndbi: number | null
  ndwi: number | null
  modelEstimatedLstC: number | null
  acquisitionDate: string | null
  spatialResolutionMeters: number | null
  cloudCoveragePct: number | null
  qualityFlags: string[]
  dataSource: string | null
  reasonUnavailable: string | null
  note: string
}

/** Live data-source status report */
export interface DataSourceStatusEntry {
  id: string
  name: string
  category:
    | "historical"
    | "live_weather"
    | "forecast"
    | "air_quality"
    | "location_search"
    | "satellite"
    | "models"
  status: SourceHealthStatus
  classification: DataClassification
  provider: string
  endpoint: string | null
  lastCheckedAt: string | null
  lastSuccessAt: string | null
  latencyMs: number | null
  details: string
  limitations: string[]
}

export interface LiveDataStatusPayload {
  checkedAt: string
  probedLive: boolean
  sources: DataSourceStatusEntry[]
}
