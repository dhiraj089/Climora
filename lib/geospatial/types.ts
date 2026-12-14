/**
 * Heat Shield India — Phase 4 Satellite & Geospatial Data Foundation Types.
 *
 * Strictly preserves provenance separation across:
 *   SYNTHETIC | SATELLITE_DERIVED | OBSERVED | REANALYSIS |
 *   MODEL_ESTIMATED | FORECAST | UNAVAILABLE
 *
 * Never substitutes SYNTHETIC data for authentic SATELLITE_DERIVED observations,
 * never labels latest satellite imagery as "live" or "real-time", and never
 * disaggregates city-level synthetic values into locality/grid measurements.
 */
import type { DataClassification, EnvironmentalLocation } from "@/lib/environment/types"

export type CoverageLevel = "NATIONAL" | "STATE" | "CITY" | "LOCALITY" | "SPATIAL_GRID"

export type BoundaryType =
  | "STUDY_AREA_BUFFER"
  | "STUDY_AREA_GRID_1KM"
  | "OFFICIAL_ADMINISTRATIVE_BOUNDARY"
  | "POINT_COORDINATE"

export type SatelliteIndexVariable =
  | "lst_day_mean_c"
  | "lst_night_mean_c"
  | "ndvi"
  | "ndbi"
  | "ndwi"

export type GeospatialLayerVariable =
  | "elevation"
  | "slope"
  | "land_cover"
  | "built_up_surface"
  | "population_density"
  | "surface_water"
  | "urban_vegetation"

export interface SatelliteProvenanceMetadata {
  classification: DataClassification
  sourceName: string
  datasetId: string
  acquisitionDate: string | null
  processingDate: string | null
  referencePeriod: string
  spatialResolution: string
  qualityStatus: "VALIDATED_SYNTHETIC" | "GOOD" | "MARGINAL" | "UNAVAILABLE"
  validObservationCount: number | null
  isRealTime: false
  knownLimitations: string[]
}

export interface OfficialDatasetDescriptor {
  datasetKey: string
  earthEngineId: string
  name: string
  provider: string
  category:
    | "thermal_lst"
    | "optical_surface_reflectance"
    | "vegetation"
    | "terrain"
    | "land_cover"
    | "population"
    | "built_up"
  nativeResolutionMeters: number
  temporalCadence: string
  referencePeriod: string
  isStaticOrReferenceYear: boolean
  supportedBands: string[]
  officialDocsUrl: string
  license: string
  scalingFormula: string
  qualityMaskSummary: string
  knownLimitations: string[]
}

export interface MonthlySatelliteIndexRecord {
  city_id: string
  city: string
  state: string
  country: string
  latitude: number
  longitude: number
  year: number
  month: number
  month_start: string
  days_in_month: number
  lst_day_mean_c: number | null
  lst_night_mean_c: number | null
  ndvi: number | null
  ndbi: number | null
  ndwi: number | null
  data_status: DataClassification
  source: string
}

export interface SatelliteAvailabilityPayload {
  providerStatus: "CONFIGURED" | "SATELLITE_PROVIDER_NOT_CONFIGURED"
  authenticSatelliteAvailable: boolean
  syntheticHistoricalProxiesAvailable: boolean
  supportedHistoricalCitiesCount: number
  historicalPeriod: {
    startDate: string
    endDate: string
    monthsPerCity: number
    totalMonthlyRecords: number
  }
  validationSummary: {
    status: string
    validatedAt: string | null
    anomalyCount: number | null
  }
  officialDatasets: OfficialDatasetDescriptor[]
  storageSeparation: {
    syntheticDir: string
    authenticDir: string
    processedDir: string
    modelsDir: string
    metadataDir: string
  }
  provenance: SatelliteProvenanceMetadata
}

export interface SatelliteHistoryQuery {
  cityId?: string
  cityIds?: string[]
  state?: string
  lat?: number
  lon?: number
  startDate?: string
  endDate?: string
  year?: number
  month?: number
  variables?: SatelliteIndexVariable[]
  /** Defaults to SYNTHETIC for 2021-2025 historical proxies; SATELLITE_DERIVED returns authentic only */
  classification?: "SYNTHETIC" | "SATELLITE_DERIVED"
  limit?: number
  offset?: number
}

export interface SatelliteHistoryPayload {
  requestedClassification: "SYNTHETIC" | "SATELLITE_DERIVED"
  coverageLevel: CoverageLevel
  boundaryType: BoundaryType
  location: EnvironmentalLocation | null
  recordCount: number
  units: Record<string, string>
  records: Partial<MonthlySatelliteIndexRecord>[]
  provenance: SatelliteProvenanceMetadata
}

export interface SatelliteIndexComparisonEntry {
  city_id: string
  city: string
  state: string
  latitude: number
  longitude: number
  monthsIncluded: number
  lstDayMeanC: number | null
  lstDayMaxC: number | null
  lstNightMeanC: number | null
  ndviMean: number | null
  ndbiMean: number | null
  ndwiMean: number | null
}

export interface SatelliteComparisonPayload {
  requestedClassification: "SYNTHETIC" | "SATELLITE_DERIVED"
  period: { startDate?: string; endDate?: string; year?: number; month?: number }
  cityCount: number
  entries: SatelliteIndexComparisonEntry[]
  provenance: SatelliteProvenanceMetadata
}

export interface SpatialGridCell {
  gridId: string
  geometry: {
    type: "Polygon"
    coordinates: number[][][]
  }
  latitude: number
  longitude: number
  cityId: string
  state: string
  coverageLevel: CoverageLevel
  boundaryType: BoundaryType
  resolutionMeters: number
  observationPeriod: string | null
  lstDayC: number | null
  lstNightC: number | null
  ndvi: number | null
  ndbi: number | null
  ndwi: number | null
  elevationMeters: number | null
  slopeDegrees: number | null
  landCoverClass: string | null
  populationEstimate: number | null
  dataClassification: DataClassification
  qualityFlags: string[]
  sourceMetadata: Record<string, unknown>
}

export interface SpatialGridPayload {
  gridName: string
  cityId: string
  state: string
  coverageLevel: CoverageLevel
  boundaryType: BoundaryType
  isOfficialMunicipalBoundary: false
  resolutionMeters: number
  cellCount: number
  hasAuthenticObservations: boolean
  suggestedHierarchy: {
    national: string
    city: string
    locality: string
  }
  cells: SpatialGridCell[]
  provenance: SatelliteProvenanceMetadata
}

export interface GeospatialLayerDescriptor {
  variable: GeospatialLayerVariable
  label: string
  classification: DataClassification
  value: number | string | null
  unit: string
  source: string
  datasetId: string
  datasetVersion: string
  referenceYear: number | string
  isStaticOrReferenceYear: true
  spatialResolution: string
  processingMethodology: string
  knownLimitations: string[]
}

export interface GeospatialLayersPayload {
  location: EnvironmentalLocation
  coverageLevel: CoverageLevel
  boundaryType: BoundaryType
  layers: GeospatialLayerDescriptor[]
  provenance: SatelliteProvenanceMetadata
}

/** Phase 5 ML Feature Join Contract (preparation only — no models trained in Phase 4). */
export interface MlFeatureJoinContract {
  schemaVersion: string
  trainingStatus: "PREPARATION_ONLY_NO_MODELS_TRAINED_IN_PHASE_4"
  targetPhase: string
  leakagePreventionRules: string[]
  featureGroups: Record<string, Array<{ name: string; unit: string; current_source?: string; formula?: string }>>
}

/** Future analytical intervention planning data interfaces (Phase 6+ — no fabricated benefits or costs). */
export interface InterventionPlanningInputs {
  location: EnvironmentalLocation
  status: "DATA_FOUNDATION_INTERFACE_ONLY"
  supportedDomains: Array<
    | "urban_heat_hotspot_identification"
    | "green_infrastructure_planning"
    | "vegetation_analysis"
    | "potential_tree_planting_locations"
    | "cool_roof_assessment"
    | "water_sensitive_urban_planning"
    | "urban_cooling_scenarios"
    | "flood_susceptibility_assessment"
    | "population_exposure_analysis"
  >
  availableInputs: {
    syntheticMonthlyIndices: boolean
    authenticSatelliteRasters: boolean
    terrainAndSlope: boolean
    landCover: boolean
    populationExposure: boolean
  }
  guardrails: string[]
}
