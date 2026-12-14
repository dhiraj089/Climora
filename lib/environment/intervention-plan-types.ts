/**
 * Climora — Phase 7.0 Intervention Plan Shared Types.
 *
 * Pure TypeScript types shared between the server API route,
 * the deterministic multi-factor recommendation engine, and
 * both Desktop and Mobile Intervention Plan UIs.
 */

export type InterventionSeason = "summer" | "monsoon" | "post_monsoon" | "winter"

export type UserProfileId = "individuals" | "commuters" | "families" | "seniors"

export type TemperatureRangeId = "below_20" | "20_to_30" | "above_30"

export type DetailedTempBand =
  | "freezing"
  | "cold"
  | "cool"
  | "moderate"
  | "warm"
  | "elevated_heat"
  | "extreme_heat"

export type WeatherMood = "hot" | "moderate" | "rainy" | "cold" | "polluted"

export type RiskSeverity = "low" | "moderate" | "high" | "severe" | "unavailable"

export type DataSourceStatus =
  | "Current Model Estimate"
  | "Forecast"
  | "Historical Reanalysis"
  | "Synthetic Archive"
  | "Cached"
  | "Stale"
  | "Unavailable"
  | "Not Assessed"

export type PrepCategoryId =
  | "wear"
  | "carry"
  | "eat_drink"
  | "outdoor_safety"
  | "home_care"
  | "commute_travel"

export type ReminderTypeId = "hydration" | "heat_exposure" | "rain_readiness" | "cold_advice"

export interface TemperatureBandClassification {
  rangeId: TemperatureRangeId
  rangeLabel: string
  detailedBand: DetailedTempBand
  shortBadge: string
  subLabel: string
  guidanceTitle: string
  explanation: string
}

export interface ActionNowCard {
  id: string
  title: string
  shortLabel: string
  subtitle?: string
  iconKey:
    | "water_bottle"
    | "sun_hat"
    | "shirt"
    | "home_cool"
    | "avoid_activity"
    | "umbrella"
    | "raincoat"
    | "electronics"
    | "flood_avoid"
    | "alerts"
    | "layers"
    | "keep_dry"
    | "thermometer_cold"
    | "wind_shield"
    | "fog_eye"
    | "mask"
    | "aqi_check"
  tone: "blue" | "amber" | "green" | "teal" | "coral" | "indigo"
  priority: number
  reason: string
  details: string[]
  sourceNote: string
}

export interface PrepCategoryRecommendation {
  id: PrepCategoryId
  title: string
  desktopTitle: string
  shortSummary: string
  reason: string
  bullets: string[]
  checklistItems: Array<{ id: string; label: string; category: PrepCategoryId }>
  supportingFactors: string[]
  relatedTab?: "analytics" | "forecast" | "historical" | "map" | "air_quality" | "rainfall" | "waterlogging" | "hotspots"
  relatedTabLabel?: string
  cautionNote?: string
}

export interface TemperatureRangeCard {
  id: TemperatureRangeId
  heading: string
  subheading: string
  isActive: boolean
  bullets: string[]
  detailedGuidance: string
  note: string
}

export interface SeasonalPlanCard {
  id: InterventionSeason
  name: string
  period: string
  shortDescription: string
  imagePath: string
  isCurrentSeason: boolean
  overview: string
  regionalContext: string
  historicalNote: string
  historicalStats: {
    avgTempC: number | null
    maxTempC: number | null
    minTempC: number | null
    avgRainfallMm: number | null
    sourceLabel: DataSourceStatus
  }
  whatToWear: string[]
  whatToEatDrink: string[]
  whatToCarry: string[]
  outdoorPrep: string[]
  homePrep: string[]
  commutePrep: string[]
  emergencyPrecautions: string[]
}

export interface MonthlyPlanDetail {
  month: number
  name: string
  shortName: string
  season: InterventionSeason
  typicalConditions: string
  regionalNote: string
  hazards: string[]
  historicalStats: {
    meanTempC: number | null
    maxTempC: number | null
    minTempC: number | null
    rainfallMm: number | null
    humidityPct: number | null
    pm25: number | null
    sourceLabel: DataSourceStatus
  }
  whatToWear: string[]
  whatToCarry: string[]
  eatDrink: string[]
  outdoorPrecautions: string[]
  homePrep: string[]
  travelPrep: string[]
}

export interface RiskGuidanceRow {
  id: string
  label: string
  level: RiskSeverity
  levelLabel: string
  summary: string
  actionNote: string
  sourceStatus: DataSourceStatus
}

export interface EmergencyChecklistItem {
  id: string
  title: string
  subtitle?: string
  iconKey: "first_aid" | "hydrate" | "sun_limit" | "mask" | "alerts" | "emergency_call" | "umbrella" | "warmth"
  relevant: boolean
  reason: string
  steps: string[]
}

export interface EmergencyScenarioGuide {
  id: string
  title: string
  severityHint: "heat" | "cold" | "rain" | "storm" | "flood" | "visibility" | "air"
  whenToAct: string
  immediateSteps: string[]
  avoidActions: string[]
  whenToSeekHelp: string
}

export interface EmergencyContactItem {
  number: string
  label: string
  description: string
  source: string
}

export interface ReminderRecommendation {
  id: ReminderTypeId
  title: string
  shortTitle: string
  recommendedEnabled: boolean
  defaultTime: string
  reason: string
  triggerSummary: string
}

export interface AdvisoryBannerData {
  severity: "normal" | "moderate" | "elevated" | "high"
  heading: string
  message: string
  isOfficialWarning: false
  sourceNote: string
}

export interface EnvironmentalSnapshotInput {
  locationName: string
  city: string
  state: string
  latitude: number
  longitude: number
  locationMode: "device_gps" | "selected_location"
  fetchedAtIso: string
  weatherStatus: DataSourceStatus
  aqiStatus: DataSourceStatus
  safeHoursStatus: DataSourceStatus
  waterloggingStatus: DataSourceStatus

  temperatureC: number | null
  apparentTemperatureC: number | null
  relativeHumidityPct: number | null
  precipitationMm: number | null
  rainMm: number | null
  snowfallCm: number | null
  weatherCode: number | null
  weatherLabel: string
  cloudCoverPct: number | null
  windSpeedKmh: number | null
  windGustsKmh: number | null
  uvIndex: number | null
  visibilityMeters: number | null
  isDay: boolean | null

  // Forecast summaries (next 24-48h)
  forecastMaxTempC: number | null
  forecastMinTempC: number | null
  forecastRainProbMaxPct: number | null
  forecastRainSum24hMm: number | null
  forecastRainSum48hMm: number | null
  forecastEveningTempC: number | null
  forecastThunderstormRisk: boolean
  forecastPeakHeatWindow: string | null
  safeOutdoorWindowLabel: string | null
  safeOutdoorWindowNote: string | null

  // Air quality
  usAqi: number | null
  aqiCategory: string | null
  pm25: number | null
  pm10: number | null
  forecastMaxUsAqi: number | null

  // Waterlogging / DrainSafe
  waterloggingRiskLevel: RiskSeverity
  waterloggingSummary: string | null

  // Calendar context
  currentMonth: number
}

export interface HistoricalMonthlyClimateInput {
  month: number
  meanTempC: number | null
  maxTempC: number | null
  minTempC: number | null
  rainfallMm: number | null
  humidityPct: number | null
  pm25: number | null
  sourceLabel: DataSourceStatus
}

export interface InterventionPlanPayload {
  generatedAtIso: string
  location: {
    displayName: string
    city: string
    state: string
    latitude: number
    longitude: number
    mode: "device_gps" | "selected_location"
  }
  serviceState: "LIVE" | "PARTIAL" | "CACHED" | "UNAVAILABLE"
  serviceLabel: string
  weatherStatus: DataSourceStatus
  aqiStatus: DataSourceStatus
  historicalSourceLabel: DataSourceStatus
  historicalNotice: string

  snapshot: EnvironmentalSnapshotInput
  mood: WeatherMood
  tempClassification: TemperatureBandClassification
  advisoryBanner: AdvisoryBannerData
  whatToDoNow: ActionNowCard[]
  temperatureCards: TemperatureRangeCard[]
  prepCategories: PrepCategoryRecommendation[]
  seasonalPlans: SeasonalPlanCard[]
  monthlyPlans: MonthlyPlanDetail[]
  riskGuidance: RiskGuidanceRow[]
  emergencyChecklist: EmergencyChecklistItem[]
  emergencyScenarios: EmergencyScenarioGuide[]
  emergencyContacts: EmergencyContactItem[]
  reminderRecommendations: ReminderRecommendation[]
  profileNotes: Record<UserProfileId, { title: string; subtitle: string; focusPoints: string[] }>
  limitations: string[]
}
