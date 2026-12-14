/**
 * Heat Shield — Future Live Data & Multi-Provider Architecture.
 *
 * Strictly separates:
 *   1. Historical authentic observations / reanalysis
 *   2. Live observations
 *   3. Weather forecasts
 *   4. Satellite observations
 *   5. Model estimates
 *   6. Synthetic demonstration data
 *
 * CRITICAL SAFETY INVARIANTS:
 *   - NEVER silently substitute synthetic data when a live/forecast/satellite
 *     provider is unavailable or unconfigured.
 *   - NEVER trigger real public alerts, safety advisories, or production
 *     database writes from SYNTHETIC data.
 */
import type {
  DataStatus,
  StandardWeatherResponse,
  WeatherDailyRecord,
  WeatherMonthlyRecord,
  WeatherQueryFilter,
} from "./types"

export type ProviderDomain =
  | "historical_observation"
  | "live_observation"
  | "weather_forecast"
  | "satellite_observation"
  | "model_estimate"
  | "synthetic_demo"

export interface ProviderDescriptor {
  id: string
  name: string
  domain: ProviderDomain
  dataStatus: DataStatus
  configured: boolean
  notes: string
}

export interface ProviderUnavailableResponse {
  available: false
  providerId: string
  domain: ProviderDomain
  dataStatus: "UNAVAILABLE"
  isSynthetic: false
  reason: string
  silentFallbackBlocked: true
  limitations: string[]
}

export interface HistoricalDataProvider {
  readonly descriptor: ProviderDescriptor
  fetchDaily(filter: WeatherQueryFilter): Promise<StandardWeatherResponse<WeatherDailyRecord> | ProviderUnavailableResponse>
  fetchMonthly(filter: WeatherQueryFilter): Promise<StandardWeatherResponse<WeatherMonthlyRecord> | ProviderUnavailableResponse>
}

export interface LiveObservationRecord {
  city_id: string
  observed_at: string
  air_temp_c: number
  humidity_pct: number
  rainfall_mm: number
  wind_speed_kmh: number
  pm25_ug_m3?: number
  pm10_ug_m3?: number
  data_status: "LIVE_OBSERVATION"
  source: string
}

export interface LiveObservationProvider {
  readonly descriptor: ProviderDescriptor
  fetchCurrent(cityId: string): Promise<StandardWeatherResponse<LiveObservationRecord> | ProviderUnavailableResponse>
}

export interface WeatherForecastPoint {
  city_id: string
  forecast_for: string
  issued_at: string
  air_temp_c: number
  humidity_pct: number
  rainfall_mm: number
  wind_speed_kmh: number
  data_status: "FORECAST"
  source: string
}

export interface WeatherForecastProvider {
  readonly descriptor: ProviderDescriptor
  fetchForecast(cityId: string, hours?: number): Promise<StandardWeatherResponse<WeatherForecastPoint> | ProviderUnavailableResponse>
}

export interface SatelliteObservationRecord {
  city_id: string
  acquisition_date: string
  sensor: string
  lst_day_c?: number
  lst_night_c?: number
  ndvi?: number
  ndbi?: number
  ndwi?: number
  cloud_fraction_pct?: number
  data_status: "SATELLITE_OBSERVATION"
  source: string
}

export interface SatelliteObservationProvider {
  readonly descriptor: ProviderDescriptor
  fetchObservations(
    cityId: string,
    startDate: string,
    endDate: string
  ): Promise<StandardWeatherResponse<SatelliteObservationRecord> | ProviderUnavailableResponse>
}

export interface ModelEstimateRecord {
  city_id: string
  target_period: string
  model_name: string
  model_mode: "EXPERIMENTAL_SYNTHETIC_DEMO" | "VALIDATED_PRODUCTION"
  predictions: Record<string, number>
  uncertainty?: Record<string, number>
  data_status: "MODEL_ESTIMATE" | "SYNTHETIC"
  source: string
}

export interface ModelEstimateProvider {
  readonly descriptor: ProviderDescriptor
  fetchEstimates(
    cityId: string,
    startDate: string,
    endDate: string
  ): Promise<StandardWeatherResponse<ModelEstimateRecord> | ProviderUnavailableResponse>
}

export interface SyntheticDemoDataProvider {
  readonly descriptor: ProviderDescriptor
  fetchDaily(filter: WeatherQueryFilter): StandardWeatherResponse<WeatherDailyRecord>
  fetchMonthly(filter: WeatherQueryFilter): StandardWeatherResponse<WeatherMonthlyRecord>
}

/**
 * Helper to create a standardized, explicit unavailability response.
 * Guarantees we never silently fall back to synthetic fixtures.
 */
export function buildProviderUnavailable(
  providerId: string,
  domain: ProviderDomain,
  reason: string
): ProviderUnavailableResponse {
  return {
    available: false,
    providerId,
    domain,
    dataStatus: "UNAVAILABLE",
    isSynthetic: false,
    reason,
    silentFallbackBlocked: true,
    limitations: [
      `Authentic ${domain} provider ('${providerId}') is not yet connected in Phase 2.`,
      "Silent fallback to SYNTHETIC data is strictly disabled to preserve data integrity.",
    ],
  }
}

/**
 * Unconfigured placeholder adapters for future phases (IMD / ERA5 / Open-Meteo /
 * Landsat-Sentinel-MODIS / CPCB). They explicitly return UNAVAILABLE rather than
 * fabricating current weather, forecasts, or satellite retrievals.
 */
export const unconfiguredLiveProvider: LiveObservationProvider = {
  descriptor: {
    id: "live-observations-placeholder",
    name: "Authentic Live Weather & AQ Provider (Pending Integration)",
    domain: "live_observation",
    dataStatus: "UNAVAILABLE",
    configured: false,
    notes: "To be connected to authentic live IMD / CPCB / Open-Meteo feeds in a future phase.",
  },
  async fetchCurrent(cityId: string) {
    return buildProviderUnavailable(
      this.descriptor.id,
      "live_observation",
      `No authentic live observation provider is configured for '${cityId}' in Phase 2.`
    )
  },
}

export const unconfiguredForecastProvider: WeatherForecastProvider = {
  descriptor: {
    id: "weather-forecast-placeholder",
    name: "Authentic 48h/7d Weather Forecast Provider (Pending Integration)",
    domain: "weather_forecast",
    dataStatus: "UNAVAILABLE",
    configured: false,
    notes: "To be connected to an authentic NWP forecast API in a future phase.",
  },
  async fetchForecast(cityId: string, hours = 48) {
    return buildProviderUnavailable(
      this.descriptor.id,
      "weather_forecast",
      `No authentic ${hours}h forecast provider is configured for '${cityId}' in Phase 2.`
    )
  },
}

export const unconfiguredSatelliteProvider: SatelliteObservationProvider = {
  descriptor: {
    id: "satellite-observations-placeholder",
    name: "Authentic Satellite LST/NDVI/NDBI/NDWI Provider (Pending Integration)",
    domain: "satellite_observation",
    dataStatus: "UNAVAILABLE",
    configured: false,
    notes: "To be connected to Landsat 8/9, Sentinel-2, MODIS/ECOSTRESS pipelines in a future phase.",
  },
  async fetchObservations(cityId: string, startDate: string, endDate: string) {
    return buildProviderUnavailable(
      this.descriptor.id,
      "satellite_observation",
      `No authentic satellite observation provider is configured for '${cityId}' (${startDate} to ${endDate}) in Phase 2.`
    )
  },
}

/**
 * Safety guard: blocks public alerts, safety advisories, or production DB writes
 * whenever the input data is SYNTHETIC or UNAVAILABLE.
 */
export function assertAuthenticDataForPublicSafety(dataStatus: DataStatus, actionName: string): void {
  if (dataStatus === "SYNTHETIC" || dataStatus === "UNAVAILABLE") {
    throw new Error(
      `BLOCKED: Cannot execute public-safety or production action '${actionName}' using '${dataStatus}' data. ` +
        `Authentic verified observational data is required.`
    )
  }
}

export function isSyntheticDataStatus(dataStatus: DataStatus): boolean {
  return dataStatus === "SYNTHETIC"
}

export function listRegisteredProviderDescriptors(): ProviderDescriptor[] {
  return [
    {
      id: "heatshield-synthetic-sqlite-v1",
      name: "Heat Shield 5-Year Synthetic Weather Store (2021-2025)",
      domain: "synthetic_demo",
      dataStatus: "SYNTHETIC",
      configured: true,
      notes: "Centralized read-only SQLite store backed by Weather Data CSVs (seed 20261208). Development & demo only.",
    },
    unconfiguredLiveProvider.descriptor,
    unconfiguredForecastProvider.descriptor,
    unconfiguredSatelliteProvider.descriptor,
  ]
}
