/**
 * Heat Shield — Page-Wise Reusable Data Connection Contracts.
 *
 * Prepares clean, typed data connectors for all 14 future dashboard pages
 * WITHOUT modifying any existing UI page, layout, color, typography, or feature.
 *
 * Pages that require authentic live weather, 48h forecasts, or measured ward-level
 * flood/exposure data explicitly expose `ProviderUnavailableResponse` alongside
 * any relevant synthetic historical context — NEVER silently substituting
 * synthetic fixtures for live conditions.
 */
import type { WeatherQueryFilter } from "./types"
import {
  compareCities,
  getAirPollutionTrends,
  getAnnualEnvironmentalSummaries,
  getAvailableCities,
  getDailyWeatherHistory,
  getDatasetOverview,
  getLstTrends,
  getMonthlyWeatherHistory,
  getNdbiTrends,
  getNdviTrends,
  getNdwiTrends,
  getRainfallTrends,
  getTemperatureTrends,
} from "./services"
import {
  unconfiguredForecastProvider,
  unconfiguredLiveProvider,
  unconfiguredSatelliteProvider,
} from "./providers"
import { getMlFoundationManifest } from "./ml"

export type HeatShieldPageKey =
  | "analytics"
  | "historical"
  | "forecast_48h"
  | "heat_map"
  | "india_live"
  | "air_quality"
  | "rainfall"
  | "waterlogging"
  | "hotspots"
  | "zone_analysis"
  | "intervention_plan"
  | "model"
  | "architecture"
  | "gemini_ai_assistant"

export interface PageConnectorDescriptor {
  page: HeatShieldPageKey
  label: string
  usesCentralizedSyntheticStore: boolean
  requiresFutureLiveProvider: boolean
  recommendedApiEndpoints: string[]
  notes: string
}

export const PAGE_DATA_CONNECTOR_REGISTRY: readonly PageConnectorDescriptor[] = [
  {
    page: "analytics",
    label: "Analytics",
    usesCentralizedSyntheticStore: true,
    requiresFutureLiveProvider: false,
    recommendedApiEndpoints: ["/api/weather/annual", "/api/weather/trends?metric=temperature", "/api/weather/compare"],
    notes: "Multi-year synthetic environmental summaries, seasonal trends, and city comparison.",
  },
  {
    page: "historical",
    label: "Historical",
    usesCentralizedSyntheticStore: true,
    requiresFutureLiveProvider: false,
    recommendedApiEndpoints: ["/api/weather/monthly", "/api/weather/daily", "/api/weather/annual"],
    notes: "5-year (2021-2025) daily & monthly synthetic history across 20 Indian cities.",
  },
  {
    page: "forecast_48h",
    label: "48h Forecast",
    usesCentralizedSyntheticStore: false,
    requiresFutureLiveProvider: true,
    recommendedApiEndpoints: ["/api/weather/overview"],
    notes: "Requires authentic NWP forecast provider. Never substitutes synthetic historical data.",
  },
  {
    page: "heat_map",
    label: "Heat Map",
    usesCentralizedSyntheticStore: true,
    requiresFutureLiveProvider: true,
    recommendedApiEndpoints: ["/api/weather/cities", "/api/weather/trends?metric=lst", "/api/weather/compare"],
    notes: "City-center monthly synthetic LST proxies available; ward-level spatial grids require authentic satellite retrievals.",
  },
  {
    page: "india_live",
    label: "India Live",
    usesCentralizedSyntheticStore: false,
    requiresFutureLiveProvider: true,
    recommendedApiEndpoints: ["/api/weather/cities", "/api/weather/overview"],
    notes: "Uses India 20-city registry; live readings require authentic live provider (no silent synthetic fallback).",
  },
  {
    page: "air_quality",
    label: "Air Quality",
    usesCentralizedSyntheticStore: true,
    requiresFutureLiveProvider: true,
    recommendedApiEndpoints: ["/api/weather/trends?metric=air_pollution", "/api/weather/daily"],
    notes: "Provides synthetic PM2.5 & PM10 history; official CPCB/US AQI requires authentic live/regulatory feeds.",
  },
  {
    page: "rainfall",
    label: "Rainfall",
    usesCentralizedSyntheticStore: true,
    requiresFutureLiveProvider: false,
    recommendedApiEndpoints: ["/api/weather/trends?metric=rainfall", "/api/weather/daily", "/api/weather/monthly"],
    notes: "Daily and monthly synthetic rainfall totals, humidity, and cloud cover.",
  },
  {
    page: "waterlogging",
    label: "Waterlogging",
    usesCentralizedSyntheticStore: true,
    requiresFutureLiveProvider: true,
    recommendedApiEndpoints: ["/api/weather/trends?metric=rainfall", "/api/weather/trends?metric=ndwi"],
    notes: "Provides synthetic rainfall & monthly NDWI proxy context; measured flood depth/drainage requires authentic GIS/DEM data.",
  },
  {
    page: "hotspots",
    label: "Hotspots",
    usesCentralizedSyntheticStore: true,
    requiresFutureLiveProvider: true,
    recommendedApiEndpoints: ["/api/weather/compare", "/api/weather/trends?metric=lst", "/api/weather/trends?metric=ndbi"],
    notes: "City-level synthetic thermal & built-up ranking; sub-city hotspot polygons require authentic high-res satellite LST.",
  },
  {
    page: "zone_analysis",
    label: "Zone Analysis",
    usesCentralizedSyntheticStore: true,
    requiresFutureLiveProvider: true,
    recommendedApiEndpoints: ["/api/weather/monthly", "/api/weather/trends?metric=ndvi", "/api/weather/trends?metric=ndbi"],
    notes: "City-level synthetic baseline context; ward/zone polygons require authentic local geospatial datasets.",
  },
  {
    page: "intervention_plan",
    label: "Intervention Plan",
    usesCentralizedSyntheticStore: true,
    requiresFutureLiveProvider: true,
    recommendedApiEndpoints: ["/api/weather/trends?metric=ndvi", "/api/weather/trends?metric=ndbi", "/api/weather/trends?metric=lst"],
    notes: "Provides synthetic vegetation/built-up/LST baseline; real policy/budget planning requires validated authentic data.",
  },
  {
    page: "model",
    label: "Model",
    usesCentralizedSyntheticStore: true,
    requiresFutureLiveProvider: true,
    recommendedApiEndpoints: ["/api/weather/overview"],
    notes: "Exposes chronological ML splits (2021-2023 train, 2024 val, 2025 test) strictly in EXPERIMENTAL_SYNTHETIC_DEMO mode.",
  },
  {
    page: "architecture",
    label: "Architecture",
    usesCentralizedSyntheticStore: true,
    requiresFutureLiveProvider: false,
    recommendedApiEndpoints: ["/api/weather/overview", "/api/weather/cities"],
    notes: "Exposes data provenance, validation status, provider separation, and storage metadata.",
  },
  {
    page: "gemini_ai_assistant",
    label: "Gemini AI Assistant",
    usesCentralizedSyntheticStore: true,
    requiresFutureLiveProvider: true,
    recommendedApiEndpoints: ["/api/weather/cities", "/api/weather/annual", "/api/weather/compare"],
    notes: "Supplies grounded synthetic historical summaries with explicit SYNTHETIC provenance tags; live answers require live providers.",
  },
] as const

/** Server-side connector helpers ready for future page integration phases. */
export const pageDataConnectors = {
  analytics: (filter: WeatherQueryFilter = {}) => ({
    annual: getAnnualEnvironmentalSummaries(filter),
    temperatureTrends: getTemperatureTrends(filter),
    cityComparison: compareCities(filter),
  }),
  historical: (filter: WeatherQueryFilter = {}) => ({
    monthly: getMonthlyWeatherHistory(filter),
    daily: getDailyWeatherHistory(filter),
    annual: getAnnualEnvironmentalSummaries(filter),
  }),
  forecast_48h: async (cityId: string) => ({
    forecast: await unconfiguredForecastProvider.fetchForecast(cityId, 48),
  }),
  heat_map: (filter: WeatherQueryFilter = {}) => ({
    cities: getAvailableCities(filter),
    lstTrends: getLstTrends(filter),
    cityComparison: compareCities(filter),
  }),
  india_live: async (cityId: string) => ({
    cities: getAvailableCities(),
    liveObservation: await unconfiguredLiveProvider.fetchCurrent(cityId),
  }),
  air_quality: (filter: WeatherQueryFilter = {}) => ({
    airPollutionTrends: getAirPollutionTrends(filter),
    dailyParticulates: getDailyWeatherHistory({
      ...filter,
      variables: ["pm25_ug_m3", "pm10_ug_m3"],
    }),
  }),
  rainfall: (filter: WeatherQueryFilter = {}) => ({
    rainfallTrends: getRainfallTrends(filter),
    dailyRainfall: getDailyWeatherHistory({
      ...filter,
      variables: ["rainfall_mm", "humidity_pct", "cloud_cover_pct"],
    }),
  }),
  waterlogging: (filter: WeatherQueryFilter = {}) => ({
    rainfallTrends: getRainfallTrends(filter),
    ndwiTrends: getNdwiTrends(filter),
  }),
  hotspots: async (cityId: string, startDate = "2021-01-01", endDate = "2025-12-31") => ({
    cityComparison: compareCities({ startDate, endDate }),
    lstTrends: getLstTrends({ cityId, startDate, endDate }),
    ndbiTrends: getNdbiTrends({ cityId, startDate, endDate }),
    authenticSatellite: await unconfiguredSatelliteProvider.fetchObservations(
      cityId,
      startDate,
      endDate
    ),
  }),
  zone_analysis: (filter: WeatherQueryFilter = {}) => ({
    monthly: getMonthlyWeatherHistory(filter),
    ndviTrends: getNdviTrends(filter),
    ndbiTrends: getNdbiTrends(filter),
  }),
  intervention_plan: (filter: WeatherQueryFilter = {}) => ({
    ndviTrends: getNdviTrends(filter),
    ndbiTrends: getNdbiTrends(filter),
    lstTrends: getLstTrends(filter),
  }),
  model: () => ({
    mlFoundation: getMlFoundationManifest(),
    overview: getDatasetOverview(),
  }),
  architecture: () => ({
    overview: getDatasetOverview(),
    connectors: PAGE_DATA_CONNECTOR_REGISTRY,
  }),
  gemini_ai_assistant: (filter: WeatherQueryFilter = {}) => ({
    cities: getAvailableCities(filter),
    annual: getAnnualEnvironmentalSummaries(filter),
    comparison: compareCities(filter),
  }),
}
