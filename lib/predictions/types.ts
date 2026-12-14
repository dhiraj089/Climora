/**
 * Heat Shield India — Phase 5 Standardized Prediction & Environmental Intelligence Types.
 *
 * Every prediction or analysis response carries explicit location, timestamp,
 * data classification, model version, units, uncertainty (where applicable),
 * validation status, and known limitations.
 */

export type ModelRegistryStatus =
  | "NOT_TRAINED"
  | "EXPERIMENTAL_SYNTHETIC"
  | "AWAITING_REAL_DATA_VALIDATION"
  | "VALIDATED"
  | "DISABLED"
  | "UNAVAILABLE"

export type PredictionDataClassification =
  | "OBSERVED"
  | "REANALYSIS"
  | "SATELLITE_DERIVED"
  | "MODEL_ESTIMATED"
  | "FORECAST"
  | "EXPERIMENTAL_SYNTHETIC"
  | "SCIENTIFIC_FORMULA"
  | "QUALITATIVE_GUIDANCE"
  | "UNAVAILABLE"

export interface PredictionLocationMeta {
  cityId: string | null
  displayName: string
  state?: string | null
  latitude: number | null
  longitude: number | null
}

export interface PredictionUncertainty {
  available: boolean
  method: string
  interval90Lower?: number | null
  interval90Upper?: number | null
  halfwidth?: number | null
  isRealWorldCalibrated: boolean
  note?: string
}

export interface StandardPredictionResponse<T = unknown> {
  location: PredictionLocationMeta
  predictionTimestamp: string
  targetPeriod: string
  inputDataSources: string[]
  dataClassification: PredictionDataClassification
  modelName: string
  modelVersion: string
  results: T
  units: string | Record<string, string>
  uncertainty: PredictionUncertainty
  validationStatus: ModelRegistryStatus
  knownLimitations: string[]
}

export interface ModelRegistryEntry {
  model_id: string
  model_name: string
  domain: string
  algorithm: string
  model_version: string
  training_timestamp: string | null
  training_data_source: string
  training_period: string
  validation_period?: string
  test_period?: string
  target_variable: string
  input_features: string[]
  supported_locations: string[]
  validation_results: Record<string, unknown> | null
  test_results: Record<string, unknown> | null
  model_artifact_path: string | null
  shap_explanation_path?: string | null
  intended_usage: string
  known_limitations: string[]
  status: ModelRegistryStatus
  deployment_eligibility: string
}

export interface ModelRegistryDocument {
  schema_version: string
  generated_at: string
  project: string
  supported_statuses: ModelRegistryStatus[]
  governance_policy: {
    validated_status_requires_authentic_independent_data: boolean
    experimental_endpoints_disabled_in_production_by_default: boolean
    synthetic_models_blocked_from_public_safety_recommendations: boolean
  }
  models: ModelRegistryEntry[]
}
