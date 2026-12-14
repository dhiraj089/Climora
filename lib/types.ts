// Core domain types for HeatShield.
// These mirror the columns that the real Python pipeline (see /python) produces,
// so the synthetic generator can be swapped for real satellite-derived data
// without changing the dashboard.

export type RiskClass = "high" | "medium" | "low"

export type LulcClass =
  | "dense-urban"
  | "residential"
  | "commercial"
  | "industrial"
  | "informal-settlement"
  | "vegetation"
  | "water"
  | "barren"

/** A single grid cell / analysis zone over the study city. */
export interface Zone {
  id: string
  name: string
  /** grid position for the schematic SVG map */
  row: number
  col: number
  lat: number
  lon: number
  lulc: LulcClass
  population: number

  // --- Satellite / reanalysis derived features (pipeline outputs) ---
  /** Land Surface Temperature in degrees C (Landsat 8 split-window / ECOSTRESS). */
  lst: number
  /** 2m air temperature in degrees C (ERA5). */
  airTemp: number
  /** Relative humidity % (ERA5). */
  humidity: number
  /** Normalized Difference Vegetation Index, -1..1 (Sentinel-2). */
  ndvi: number
  /** Normalized Difference Built-up Index, -1..1 (Sentinel-2). */
  ndbi: number
  /** Surface albedo 0..1 (Sentinel-2 broadband). */
  albedo: number
  /** Built-up fraction 0..1 (GHSL / OSM morphology). */
  buildingDensity: number

  // --- Derived thermal-comfort outputs ---
  /** Universal Thermal Climate Index in degrees C. */
  utci: number
  /** Categorical heat stress risk classification. */
  riskClass: RiskClass
  // --- Air Quality metrics (Real-Time Open-Meteo Air Quality API) ---
  aqi?: number
  pm2_5?: number
  pm10?: number
  co?: number
  no2?: number
  o3?: number
}

/** One SHAP-style driver contribution for a zone. */
export interface DriverContribution {
  key: string
  label: string
  /** percentage share of the zone's excess heat, 0..100 */
  percent: number
  /** raw signed SHAP value in degrees C contributed to LST */
  shapValue: number
}

export type InterventionType = "greening" | "cool-roofs" | "permeable" | "water-bodies"

export interface InterventionResult {
  type: InterventionType
  label: string
  /** estimated LST reduction in degrees C for this zone */
  deltaT: number
  /** implementation cost for this zone in INR lakh (1 lakh = 100,000) */
  costLakh: number
  /** physical feasibility score 0..1 */
  feasibility: number
  /** impact per cost: deltaT per INR lakh */
  efficiency: number
  /** short rationale shown in the UI */
  note: string
}

export interface PlanItem {
  zoneId: string
  zoneName: string
  lat: number
  lon: number
  intervention: InterventionResult
  rank: number
  cumulativeCostLakh: number
  peopleCooled: number
}

export interface ModelMetrics {
  name: string
  rmse: number
  mae: number
  r2: number
  /** mean absolute energy-balance residual in W/m^2 (physics consistency) */
  physicsResidual: number
}

export interface AnnualSummary {
  year: number
  avg_max_temp: number
  summer_avg_max_temp: number
  peak_max_temp: number
  avg_lst: number
  summer_peak_lst: number
  avg_utci: number
  summer_avg_utci: number
  heatwave_days: number
  total_rainfall_mm: number
  avg_aqi: number
  avg_ndvi: number
  avg_ndbi: number
  avg_building_density: number
  records_count: number
}

export interface HistoricalDailyRecord {
  date: string
  year: number
  month: number
  day: number
  city: string
  cityName: string
  lat: number
  lon: number
  t_max: number
  t_min: number
  t_mean: number
  air_temp: number
  humidity: number
  precipitation: number
  radiation: number
  wind_speed: number
  ndvi: number
  ndbi: number
  albedo: number
  building_density: number
  lst: number
  utci: number
  aqi: number
  is_heatwave: boolean
}

export interface CityHistoricalData {
  city: string
  cityName: string
  lat: number
  lon: number
  period: string
  total_days: number
  annual_summaries: AnnualSummary[]
  recent_series: HistoricalDailyRecord[]
  all_daily_sample: HistoricalDailyRecord[]
}

