/**
 * Climora — Phase 6.9: Risk Horizon (Seasonal Environmental Risk Intelligence)
 * Shared normalized types for Desktop, Tablet, Mobile, Map, and API.
 */

export type RiskHorizonScope = "india" | "live"

export type RiskSeason = "winter" | "summer" | "monsoon" | "post_monsoon"

export type RiskHazardFilter =
  | "all"
  | "combined"
  | "heat"
  | "cold"
  | "rain"
  | "flood"
  | "air_quality"

export type RiskSingleHazard = "heat" | "cold" | "rain" | "flood" | "air_quality"

export type RiskSeverity = "critical" | "high" | "moderate" | "low" | "not_assessed"

export type HistoricalSourceMode = "synthetic_archive" | "era5_reanalysis"

export type ProvenanceLabel =
  | "Current Model Estimate"
  | "Weather Forecast"
  | "Official Warning"
  | "Historical Reanalysis"
  | "Observed Historical Record"
  | "Satellite Observation"
  | "Modeled Susceptibility"
  | "Synthetic Development Archive"
  | "Cached Data"
  | "Stale Data"
  | "Not Assessed"
  | "Unavailable"

export interface HazardAssessmentDetail {
  type: RiskSingleHazard
  severity: RiskSeverity
  label: string
  metricLabel: string
  value: number | null
  unit: string
  displayValue: string
  thresholdNote: string
  provenance: ProvenanceLabel
}

export interface RiskHotspotPoint {
  locationId: string
  cityName: string
  stateName: string
  districtName: string | null
  regionType: "state" | "union_territory" | "custom"
  latitude: number
  longitude: number
  elevationMeters: number | null
  isLiveUserLocation?: boolean
  isHistoricalPattern?: boolean

  /** Active elevated hazards (moderate, high, or critical) */
  activeHazards: RiskSingleHazard[]
  isCombined: boolean
  /** Dominant hazard for icon & primary display */
  dominantHazard: RiskSingleHazard | "combined"
  severity: RiskSeverity

  /** Primary metric shown on cards & markers */
  hazardTitle: string
  primaryMetricLabel: string
  primaryMetricValue: number | null
  primaryMetricUnit: string
  primaryDisplayValue: string

  /** Full environmental readings (null when unavailable, never fabricated) */
  airTempC: number | null
  apparentTempC: number | null
  minTempC: number | null
  maxTempC: number | null
  humidityPct: number | null
  rainfall24hMm: number | null
  rainfall3DayMm: number | null
  snowfallCm: number | null
  windSpeedKmh: number | null
  windGustKmh: number | null
  usAqi: number | null
  usAqiCategory: string | null
  pm25: number | null
  pm10: number | null
  lstDayC: number | null
  lstStatus: "authentic_satellite" | "unavailable"
  floodSusceptibility: RiskSeverity

  assessments: Record<RiskSingleHazard, HazardAssessmentDetail>

  expectedPeriod: string
  precaution: string
  dataSource: string
  provenance: ProvenanceLabel
  updatedAtIso: string | null
}

export interface RiskAlertEvent {
  id: string
  title: string
  locationName: string
  stateName: string
  hazardType: RiskSingleHazard | "combined"
  severity: RiskSeverity
  windowLabel: string
  startIso: string
  endIso: string
  peakValueDisplay: string
  isOfficialWarning: boolean
  provenance: ProvenanceLabel
  source: string
  precaution: string
}

export interface SevenDayOutlookItem {
  dateIso: string
  dayShort: string
  dateLabel: string
  dominantHazard: RiskSingleHazard | "combined" | "none"
  severity: RiskSeverity
  maxTempC: number | null
  minTempC: number | null
  rainfallMm: number | null
  rainProbabilityPct: number | null
  snowfallCm: number | null
  maxWindGustKmh: number | null
  usAqiMax: number | null
  summary: string
  uncertaintyNote: string
}

export interface FiveYearTrendRow {
  year: 2021 | 2022 | 2023 | 2024 | 2025
  heatDays: number | null
  coldDays: number | null
  rainFloodDays: number | null
  airQualityDays: number | null
  totalHazardDays: number | null
  /** Indexed relative to 2021 = 100 when baseline > 0, else null */
  heatIndex: number | null
  coldIndex: number | null
  rainFloodIndex: number | null
  airQualityIndex: number | null
  coveredLocations: number
}

export interface MostAffectedPeriodRow {
  id: string
  label: string
  hazardSummary: string
  months: number[]
  dominantHazard: RiskSingleHazard | "combined"
  hazardEvents: number
  sharePct: number
  colorHex: string
}

export interface MergedRecurrenceItem {
  hazard: RiskSingleHazard
  label: string
  yearsAffected: number
  yearsCovered: number
  avgQualifyingDaysPerYear: number | null
  peakMonths: string[]
  thresholdUsed: string
}

export interface RiskDistributionSlice {
  category: RiskSingleHazard | "combined"
  label: string
  count: number
  pct: number
  colorHex: string
}

export interface RecommendedActionGroup {
  id: "individuals" | "travelers" | "planners"
  desktopTitle: string
  mobileTitle: string
  shortSummary: string
  bulletPoints: string[]
  basedOnHazards: string[]
}

export interface MyLocationSnapshot {
  isDeviceLocation: boolean
  displayName: string
  cityName: string
  stateName: string
  latitude: number
  longitude: number
  accuracyMeters: number | null
  currentRisk: RiskSeverity
  dominantHazard: RiskSingleHazard | "combined" | "none"
  tempLabel: string
  tempValueC: number | null
  isAuthenticLst: boolean
  usAqi: number | null
  usAqiCategory: string | null
  rain24hMm: number | null
  coldRisk: RiskSeverity
  coldDetail: string
  precaution: string
  dataSource: string
  provenance: ProvenanceLabel
  updatedAtIso: string | null
  sevenDayOutlook: SevenDayOutlookItem[]
  next48hAlerts: RiskAlertEvent[]
}

export interface RiskHorizonPayload {
  serviceState: "LIVE" | "PARTIAL" | "CACHED" | "UNAVAILABLE"
  serviceLabel: string
  lastUpdatedIso: string
  timezone: "Asia/Kolkata"
  currentIstMonth: number
  selectedMonth: number
  selectedSeason: RiskSeason
  isHistoricalMonthView: boolean
  scope: RiskHorizonScope
  exploredLocationLabel: string | null
  exploredCoordinates: { latitude: number; longitude: number } | null

  advisoryBanner: {
    heading: string
    message: string
    severity: RiskSeverity
    isOfficialWarning: boolean
    provenance: ProvenanceLabel
    source: string
  }

  coverage: {
    statesAndUtsCount: number
    monitoredLocationsCount: number
    successfullyAssessedCount: number
    coverageLabel: string
    coverageSubtext: string
    note: string
  }

  kpis: {
    activeRiskZones: {
      count: number
      totalAssessed: number
      comparisonText: string
      comparisonDeltaPct: number | null
    }
    dominantSeasonalRisk: {
      title: string
      periodLabel: string
      hazard: RiskSingleHazard | "combined"
      affectedCount: number
    }
    liveLocationRisk: {
      severity: RiskSeverity
      locationLabel: string
      isDeviceLocation: boolean
    }
    alertsNext7Days: {
      count: number
      officialCount: number
      advisoryCount: number
      comparisonText: string
    }
    next48hAlerts: {
      count: number
      officialCount: number
      advisoryCount: number
      comparisonText: string
    }
    fiveYearTrend: {
      displayValue: string
      pctChange: number | null
      absoluteDiff: number | null
      metricLabel: string
      sourceLabel: string
      provenance: ProvenanceLabel
    }
    mobileCategoryRisks: {
      heat: { severity: RiskSeverity; topCities: string[] }
      airQuality: { severity: RiskSeverity; topCities: string[] }
      rainFlood: { severity: RiskSeverity; topCities: string[] }
    }
  }

  hotspots: RiskHotspotPoint[]
  detectedRisks: RiskHotspotPoint[]
  myLocation: MyLocationSnapshot
  distribution: {
    totalUniqueZones: number
    slices: RiskDistributionSlice[]
  }
  sevenDayOutlook: SevenDayOutlookItem[]
  next48hAlerts: RiskAlertEvent[]
  next7DaysAlerts: RiskAlertEvent[]

  historical: {
    sourceMode: HistoricalSourceMode
    sourceLabel: string
    provenance: ProvenanceLabel
    scopeLabel: string
    yearsCovered: number[]
    methodologyNote: string
    fiveYearPattern: FiveYearTrendRow[]
    mostAffectedMonths: MostAffectedPeriodRow[]
    mergedRecurrence: MergedRecurrenceItem[]
  }

  recommendations: RecommendedActionGroup[]
  limitations: string[]
}
