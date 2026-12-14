/**
 * Heat Shield India — Phase 6.4 Environmental Intelligence Map Types.
 *
 * Strictly enforces data provenance classifications, layer-specific severity
 * criteria, and honest separation between live NWP estimates, authentic
 * satellite observations, ERA5 reanalysis, and 2021–2025 synthetic demo data.
 */
import type { DataClassification, EnvironmentalLocation } from "./types"
import type { HeatPulseServiceState } from "./heat-pulse"

export type EnvironmentalMapLayer =
  | "heat"
  | "vegetation"
  | "built_up"
  | "rainfall"
  | "aqi"
  | "waterlogging"

export type HeatSubVariable = "air_temp" | "lst"

export type HeatMapTimeMode =
  | "live"
  | "yesterday"
  | "last7d"
  | "last30d"
  | "historical"

export type MapSeverityTier =
  | "low"
  | "moderate"
  | "high"
  | "severe"
  | "extreme"
  | "unavailable"

export type MapScope = "national" | "state" | "city" | "locality"

export interface SeverityThresholdRule {
  tier: Exclude<MapSeverityTier, "unavailable">
  label: string
  color: string
  criteria: string
}

export interface LayerLegendSpec {
  layer: EnvironmentalMapLayer
  title: string
  variableName: string
  unit: string
  classification: DataClassification
  source: string
  methodologyNote: string
  isInterpolatedVisualization: boolean
  thresholds: SeverityThresholdRule[]
}

export interface HeatMapPoint {
  locationId: string
  city: string
  district: string | null
  state: string
  locality: string | null
  latitude: number
  longitude: number
  elevationMeters: number | null
  population: number | null
  isCapital: boolean
  isPriorityLabel: boolean
  hasSyntheticHistory: boolean

  // Core meteorological & environmental readings
  airTempC: number | null
  apparentTempC: number | null
  heatIndexC: number | null
  wetBulbC: number | null
  humidityPct: number | null
  rainfallMm: number | null
  forecastRain24hMm: number | null
  windSpeedKmh: number | null
  cloudCoverPct: number | null
  usAqi: number | null
  usAqiCategory: string | null
  pm25: number | null
  pm10: number | null

  // Satellite or synthetic surface proxies (strictly classified)
  lstDayC: number | null
  lstNightC: number | null
  ndvi: number | null
  ndbi: number | null
  ndwi: number | null
  satelliteClassification: DataClassification
  satelliteAcquisitionPeriod: string | null

  // Active layer resolved display values
  activeValue: number | null
  activeFormattedValue: string
  activeUnit: string
  activeClassification: DataClassification
  severity: MapSeverityTier
  severityLabel: string
  glowWeight: number // 0 when missing/cool, 0..1 when valid

  // Compatible historical baseline comparison (same month, 2021-2025)
  baseline: {
    available: boolean
    value: number | null
    lastYear2025Value: number | null
    delta: number | null
    formattedDelta: string | null
    periodLabel: string
    classification: DataClassification
    isDemonstrationComparison: boolean
    note: string
  }
}

export interface FiveYearPatternPoint {
  year: 2021 | 2022 | 2023 | 2024 | 2025
  peakAirTempC: number | null
  meanAirTempC: number | null
  highHeatDays: number | null // Days with daily max >= 40°C (documented threshold, NOT official IMD heatwave)
  lstDayMeanC: number | null
  lstNightMeanC: number | null
  ndvi: number | null
  ndbi: number | null
  ndwi: number | null
  rainfallTotalMm: number | null
  pm25Mean: number | null
  pm10Mean: number | null
}

export interface CoolingPotentialSubcard {
  id: "tree_canopy" | "cool_roof" | "blue_green" | "total_potential"
  title: string
  statusLabel: string // e.g., "High Suitability", "Moderate", "Not Assessed"
  subtitle: string
  experimentalSensitivityNote: string | null
  classification: "QUALITATIVE_GUIDANCE" | "EXPERIMENTAL_SCENARIO" | "UNAVAILABLE"
}

export interface MapInterventionRow {
  id: "urban_greening" | "cool_roofs" | "water_mist"
  title: string
  description: string
  priority: "High Priority" | "Medium Priority" | "Low Priority" | "Not Assessed"
  basis: string
  isLocationSpecific: boolean
}

export interface HeatMapSummaryCards {
  currentTemperature: {
    title: string
    valueFormatted: string
    valueC: number | null
    sublabel: string
    deltaFormatted: string | null
    deltaPositiveIsWarm: boolean
    samplingMethod: string
    source: string
    classification: DataClassification
  }
  activeHotspots: {
    title: string // "Active Hotspots" if spatial LST available, else "High-Heat Locations"
    count: number | null
    countFormatted: string
    sublabel: string
    thresholdDescription: string
    isSpatialClusterVerified: boolean
    classification: DataClassification
  }
  populationAtRisk: {
    title: string
    valueFormatted: string // "Not Assessed" when demographic exposure layer unavailable
    sublabel: string
    methodologyNote: string
    classification: DataClassification
  }
  meanVegetationNdvi: {
    title: string
    valueFormatted: string
    value: number | null
    sublabel: string
    acquisitionPeriod: string | null
    source: string
    classification: DataClassification
  }
}

export interface HeatMapPayload {
  ok: true
  scope: MapScope
  selectedState: string | null
  selectedCityId: string | null
  selectedLocality: string | null
  activeLayer: EnvironmentalMapLayer
  heatSubVariable: HeatSubVariable
  timeMode: HeatMapTimeMode
  historicalYear: number
  historicalMonth: number // 0 = full year, 1..12 = month
  syntheticDemoMode: boolean
  fiveYearTrendEnabled: boolean

  serviceStatus: {
    state: HeatPulseServiceState
    label: string
    lastUpdatedAt: string
    weatherOk: boolean
    airQualityOk: boolean
    satelliteConfigured: boolean
    satelliteSetupNote: string
    monitoredCount: number
    successfulCount: number
    representedStatesCount: number
  }

  summaryCards: HeatMapSummaryCards
  legend: LayerLegendSpec
  points: HeatMapPoint[]

  selectedLocation: {
    location: EnvironmentalLocation
    point: HeatMapPoint
    elevationMeters: number | null
    regionArtworkKey: string
    severityCard: {
      tier: MapSeverityTier
      badgeLabel: string
      metricTitle: string
      metricValueFormatted: string
      secondaryMetricNote: string
      populationRiskLabel: string // "Not Assessed"
      populationRiskNote: string
      comparisonStripText: string
      classification: DataClassification
      disclaimer: string
    }
    comparisonPanel: {
      locationLabel: string
      variableLabel: string
      unit: string
      currentLabel: string
      currentValueFormatted: string
      fiveYearAvgLabel: string
      fiveYearAvgFormatted: string
      lastYearLabel: string
      lastYearFormatted: string
      deltaFormatted: string
      deltaSublabel: string
      deltaIsPositiveBad: boolean
      isEquivalentPeriod: boolean
      isSyntheticBaseline: boolean
      explanationNote: string
    }
    fiveYearPattern: {
      available: boolean
      periodLabel: "2021–2025"
      classification: DataClassification
      sourceLabel: string
      highHeatThresholdC: number
      thresholdDisclaimer: string
      records: FiveYearPatternPoint[]
      unavailableReason: string | null
    }
    coolingPotential: {
      classification: "QUALITATIVE_GUIDANCE" | "EXPERIMENTAL_SCENARIO" | "UNAVAILABLE"
      methodologyNote: string
      nonAdditiveDisclaimer: string
      cards: CoolingPotentialSubcard[]
    }
    recommendedInterventions: {
      subtitle: string
      disclaimer: string
      rows: MapInterventionRow[]
    }
    waterloggingReadiness: {
      rainfallIndicatorCategory: string
      rainfallIndicatorBasis: string
      observedIncidentsStatus: string
      susceptibilityModelStatus: string
      limitations: string[]
    }
  }

  availableStates: string[]
  availableCitiesInScope: Array<{
    locationId: string
    city: string
    state: string
    latitude: number
    longitude: number
    hasSyntheticHistory: boolean
  }>
  availableLocalities: Array<{
    id: string
    name: string
    latitude: number
    longitude: number
  }>

  headerSync: {
    ecoShieldLabel: string
    serviceState: HeatPulseServiceState
    serviceLabel: string
    lastUpdatedAt: string
    banner: {
      kind: "application_advisory" | "neutral_status" | "unavailable_status"
      heading: string
      message: string
      sourceNote: string
    }
  }

  provenanceNotes: string[]
}
