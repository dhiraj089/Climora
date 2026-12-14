/**
 * Heat Shield — Machine Learning Foundation Accessor.
 *
 * Exposes the chronological ML dataset manifest (Train: 2021-2023,
 * Validation: 2024, Test: 2025) prepared by `pipeline/weather_data_pipeline.py`.
 *
 * STRICT GOVERNANCE:
 *   - All splits are derived from SYNTHETIC fixtures (`data_status = 'SYNTHETIC'`).
 *   - `ml_mode` is locked to `'EXPERIMENTAL_SYNTHETIC_DEMO'`.
 *   - Monthly satellite proxies are NEVER interpolated into daily tables.
 *   - No real-world predictive accuracy may be claimed until retrained and
 *     validated on authentic independent observational data.
 */
import { WEATHER_ML_MANIFEST_PATH, readWeatherJsonArtifact } from "./store"

export interface MlSplitFileSummary {
  path: string
  rows: number
  years: number[]
}

export interface MlManifest {
  generated_at: string
  data_status: "SYNTHETIC"
  ml_mode: "EXPERIMENTAL_SYNTHETIC_DEMO"
  warning: string
  split_policy: {
    strategy: "strict_chronological"
    train_years: number[]
    validation_years: number[]
    test_years: number[]
    leakage_prevention: string[]
  }
  daily_features: {
    granularity: "daily"
    satellite_indices_included: false
    feature_columns: string[]
    splits: {
      train: MlSplitFileSummary
      val: MlSplitFileSummary
      test: MlSplitFileSummary
    }
  }
  monthly_features: {
    granularity: "monthly"
    satellite_indices_included: true
    feature_columns: string[]
    splits: {
      train: MlSplitFileSummary
      val: MlSplitFileSummary
      test: MlSplitFileSummary
    }
  }
}

export function getMlFoundationManifest(): MlManifest | null {
  return readWeatherJsonArtifact<MlManifest>(WEATHER_ML_MANIFEST_PATH)
}
