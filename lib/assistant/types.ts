/**
 * Climora Assistant — Shared Types (Server & Client).
 * Strictly typed contracts for grounded environmental intelligence responses.
 */

export type AssistantLanguage = "en" | "hi" | "mr"

export type AssistantStatusMode =
  | "ai_available"
  | "data_available"
  | "temporarily_unavailable"
  | "offline"

export type AssistantSectionTab =
  | "analytics"
  | "forecast"
  | "historical"
  | "map"
  | "air_quality"
  | "rainfall"
  | "waterlogging"
  | "hotspots"
  | "plan"

export interface AssistantLocationInput {
  mode: "gps" | "selected" | "national"
  locationId?: string | null
  cityName?: string | null
  stateName?: string | null
  displayName?: string | null
  latitude?: number | null
  longitude?: number | null
}

export interface ResolvedAssistantLocation {
  locationId: string
  displayName: string
  cityName: string
  stateName: string | null
  latitude: number
  longitude: number
  mode: "gps" | "selected" | "query_override" | "national"
  hasHistoricalArchive: boolean
}

export interface AssistantHistoryItem {
  role: "user" | "assistant"
  content: string
}

export interface AssistantRequestBody {
  message: string
  history?: AssistantHistoryItem[]
  location?: AssistantLocationInput | null
  conversationLocation?: ResolvedAssistantLocation | null
  language?: AssistantLanguage | "auto"
}

export interface AssistantSectionLink {
  tab: AssistantSectionTab
  label: string
  description: string
}

export interface AssistantSourceAttribution {
  name: string
  url?: string
  dataType:
    | "MODEL_ESTIMATED"
    | "FORECAST"
    | "HISTORICAL_REANALYSIS"
    | "SYNTHETIC_DEVELOPMENT"
    | "TERRAIN_ESTIMATE"
  updatedAt: string
  locationLabel: string
  limitations?: string[]
}

export interface WeatherAnswerCard {
  type: "weather"
  location: string
  temperatureC: number | null
  feelsLikeC: number | null
  humidityPct: number | null
  windKmh: number | null
  condition: string | null
  rainMm: number | null
  uvIndex: number | null
}

export interface AqiAnswerCard {
  type: "aqi"
  location: string
  usAqi: number | null
  category: string
  dominantPollutant: string | null
  pm25: number | null
  pm10: number | null
}

export interface RainfallAnswerCard {
  type: "rainfall"
  location: string
  currentMmHr: number | null
  todayTotalMm: number | null
  next24hMm: number | null
  rainProbabilityPct: number | null
  outlookSummary: string
}

export interface SafeHoursAnswerCard {
  type: "safe_hours"
  location: string
  bestWindows: Array<{
    label: string
    suitability: string
    reason: string
  }>
  cautions: string[]
}

export interface InterventionAnswerCard {
  type: "intervention"
  location: string
  wear: string[]
  carry: string[]
  eatDrink: string[]
  outdoorSafety: string
}

export interface HistoricalAnswerCard {
  type: "historical"
  location: string
  periodLabel: string
  dataTypeLabel: string
  highlights: Array<{
    label: string
    value: string
  }>
}

export interface WaterloggingAnswerCard {
  type: "waterlogging"
  location: string
  riskLevel: string
  elevationM: number | null
  rain24hMm: number | null
  summary: string
}

export interface RiskHorizonAnswerCard {
  type: "risk_horizon"
  location: string
  season: string
  topRisks: Array<{
    name: string
    level: string
  }>
}

export type AssistantCard =
  | WeatherAnswerCard
  | AqiAnswerCard
  | RainfallAnswerCard
  | SafeHoursAnswerCard
  | InterventionAnswerCard
  | HistoricalAnswerCard
  | WaterloggingAnswerCard
  | RiskHorizonAnswerCard

export interface AssistantApiResponse {
  ok: boolean
  mode: "gemini_grounded" | "data_summary_fallback" | "error"
  reply: string
  language: AssistantLanguage
  resolvedLocation: ResolvedAssistantLocation
  cards: AssistantCard[]
  sources: AssistantSourceAttribution[]
  sectionLinks: AssistantSectionLink[]
  modelUsed: string | null
  generatedAt: string
  notice?: string | null
  errorCode?: string | null
}

export interface AssistantHealthStatus {
  ok: boolean
  aiConfigured: boolean
  statusMode: AssistantStatusMode
  dataServicesReady: boolean
  checkedAt: string
}
