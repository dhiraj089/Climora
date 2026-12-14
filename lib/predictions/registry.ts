/**
 * Heat Shield India — Phase 5 Model Registry, Metrics & Precomputed Artifact Accessor.
 *
 * Next.js / Vercel-compatible read-only access layer:
 *   - Reads offline Python training artifacts (`output/model_registry.json`,
 *     `output/model_metrics/*.json`, `output/explanations/*.json`,
 *     `output/predictions/precomputed_experimental_predictions.json`).
 *   - Never trains models or executes arbitrary Python commands inside HTTP requests.
 *   - Enforces production gating: experimental synthetic endpoints are disabled in
 *     production by default unless `ENABLE_EXPERIMENTAL_ML === "true"`.
 */
import fs from "node:fs"
import path from "node:path"
import type { ModelRegistryDocument } from "./types"

const OUTPUT_ROOT = path.join(process.cwd(), "output")

export const MODEL_REGISTRY_PATH = path.join(OUTPUT_ROOT, "model_registry.json")
export const LST_EVAL_PATH = path.join(OUTPUT_ROOT, "model_metrics", "lst_evaluation_report.json")
export const TEMP_EVAL_PATH = path.join(
  OUTPUT_ROOT,
  "model_metrics",
  "temperature_forecast_evaluation_report.json"
)
export const DATA_VALIDATION_PATH = path.join(
  OUTPUT_ROOT,
  "model_metrics",
  "data_validation_report.json"
)
export const PRECOMPUTED_PREDICTIONS_PATH = path.join(
  OUTPUT_ROOT,
  "predictions",
  "precomputed_experimental_predictions.json"
)

const EXPLANATION_PATHS: Record<string, string> = {
  lst_day: path.join(OUTPUT_ROOT, "explanations", "lst_day_shap.json"),
  lst_day_experimental_v1: path.join(OUTPUT_ROOT, "explanations", "lst_day_shap.json"),
  lst_night: path.join(OUTPUT_ROOT, "explanations", "lst_night_shap.json"),
  lst_night_experimental_v1: path.join(OUTPUT_ROOT, "explanations", "lst_night_shap.json"),
  temp_forecast_1d: path.join(OUTPUT_ROOT, "explanations", "temp_forecast_1d_shap.json"),
  temp_forecast_1d_experimental_v1: path.join(
    OUTPUT_ROOT,
    "explanations",
    "temp_forecast_1d_shap.json"
  ),
}

function readJsonSafe<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null
    const raw = fs.readFileSync(filePath, "utf-8")
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

/**
 * Experimental synthetic ML endpoints are disabled in production by default.
 * They are enabled in local development or when `ENABLE_EXPERIMENTAL_ML=true`.
 */
export function isExperimentalMlEnabled(): boolean {
  if (process.env.ENABLE_EXPERIMENTAL_ML === "false") return false
  if (process.env.ENABLE_EXPERIMENTAL_ML === "true") return true
  return process.env.NODE_ENV !== "production"
}

export function getModelRegistry(): ModelRegistryDocument | null {
  return readJsonSafe<ModelRegistryDocument>(MODEL_REGISTRY_PATH)
}

export function getLstEvaluationReport(): Record<string, unknown> | null {
  return readJsonSafe<Record<string, unknown>>(LST_EVAL_PATH)
}

export function getTemperatureEvaluationReport(): Record<string, unknown> | null {
  return readJsonSafe<Record<string, unknown>>(TEMP_EVAL_PATH)
}

export function getDataValidationReport(): Record<string, unknown> | null {
  return readJsonSafe<Record<string, unknown>>(DATA_VALIDATION_PATH)
}

export function getPrecomputedExperimentalPredictions(): Record<string, any> | null {
  return readJsonSafe<Record<string, any>>(PRECOMPUTED_PREDICTIONS_PATH)
}

export function getShapExplanation(modelId: string): Record<string, unknown> | null {
  const target = EXPLANATION_PATHS[modelId]
  if (!target) return null
  return readJsonSafe<Record<string, unknown>>(target)
}

export function listAvailableShapModelIds(): string[] {
  return ["lst_day_experimental_v1", "lst_night_experimental_v1", "temp_forecast_1d_experimental_v1"]
}
