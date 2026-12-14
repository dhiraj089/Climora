/**
 * Heat Shield India — Phase 5 Environmental Recommendation Engine Types.
 */

export type RecommendationPersona =
  | "general_citizen"
  | "student"
  | "commuter"
  | "outdoor_worker"
  | "athlete"
  | "urban_planner"
  | "environmental_researcher"

export interface LowerRiskTimeWindow {
  startTime: string
  endTime: string
  minTempC: number
  maxTempC: number
  maxPrecipMm: number
  note: string
}

export interface EnvironmentalRecommendationPayload {
  persona: RecommendationPersona
  dataFreshnessWarnings: string[]
  officialWarningPriorityNotice: string
  safetyGuaranteeDisclaimer: string
  outdoorActivityGuidance: {
    status: "AVAILABLE" | "LIMITED_DATA" | "UNAVAILABLE"
    heatRiskLevel: string
    summary: string
    precautions: string[]
  }
  lowerRiskTimeWindows48h: {
    status: "AVAILABLE" | "UNAVAILABLE"
    windows: LowerRiskTimeWindow[]
    note: string
  }
  airQualityAwareness: {
    status: "AVAILABLE" | "UNAVAILABLE"
    usAqi: number | null
    pm25UgM3: number | null
    guidance: string
  }
  rainfallPreparedness: {
    status: "AVAILABLE" | "UNAVAILABLE"
    forecast24hMm: number | null
    forecast48hMm: number | null
    guidance: string
  }
  environmentalAlertExplanations: string[]
  greenInfrastructurePlanning?: string[]
  syntheticModelOutputsUsed: false
}
