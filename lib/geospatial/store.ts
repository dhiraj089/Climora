/**
 * Heat Shield India — Phase 4 Read-Only Geospatial & Satellite File Store.
 *
 * Reads validated artifacts from `data/satellite/` (outside `public/`) and
 * reuses the existing Phase 2 read-only SQLite store (`lib/weather/store.ts`)
 * for indexed monthly satellite-index queries without duplicating data.
 */
import fs from "node:fs"
import path from "node:path"

export const SATELLITE_DATA_ROOT = path.join(process.cwd(), "data", "satellite")
export const SATELLITE_SYNTHETIC_DIR = path.join(SATELLITE_DATA_ROOT, "synthetic")
export const SATELLITE_AUTHENTIC_DIR = path.join(SATELLITE_DATA_ROOT, "authentic")
export const SATELLITE_PROCESSED_DIR = path.join(SATELLITE_DATA_ROOT, "processed")
export const SATELLITE_MODELS_DIR = path.join(SATELLITE_DATA_ROOT, "models")
export const SATELLITE_METADATA_DIR = path.join(SATELLITE_DATA_ROOT, "metadata")

export const SATELLITE_VALIDATION_REPORT_PATH = path.join(
  SATELLITE_METADATA_DIR,
  "validation_report.json"
)
export const SATELLITE_AUTHENTIC_STATUS_PATH = path.join(
  SATELLITE_AUTHENTIC_DIR,
  "authentic_status.json"
)
export const SATELLITE_THANE_PILOT_GRID_PATH = path.join(
  SATELLITE_PROCESSED_DIR,
  "thane_pilot_grid_1km.geojson"
)
export const SATELLITE_STUDY_BUFFERS_PATH = path.join(
  SATELLITE_PROCESSED_DIR,
  "city_study_area_buffers.geojson"
)
export const SATELLITE_ML_SCHEMA_PATH = path.join(
  SATELLITE_MODELS_DIR,
  "ml_feature_schema.json"
)

export function readJsonSafe<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null
    return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T
  } catch {
    return null
  }
}

export interface AuthenticCityIngestionFile {
  status: string
  classification: "SATELLITE_DERIVED"
  city: {
    city_id: string
    city: string
    state: string
    latitude: number
    longitude: number
  }
  boundary_type: string
  buffer_radius_km: number
  processed_at: string
  terrain_reference_2000?: {
    dataset_id: string
    reference_year: number
    mean_elevation_m: number | null
    mean_slope_deg: number | null
  }
  record_count: number
  records: Array<Record<string, unknown>>
}

/**
 * Checks whether an authentic GEE ingestion file exists for a given city.
 * Returns null if no authentic observations have been ingested.
 */
export function readAuthenticCityObservations(cityId: string): AuthenticCityIngestionFile | null {
  const safeId = cityId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "")
  if (!safeId) return null
  const filePath = path.join(SATELLITE_AUTHENTIC_DIR, `${safeId}_authentic_monthly.json`)
  return readJsonSafe<AuthenticCityIngestionFile>(filePath)
}

/**
 * Checks if any authentic satellite observation files exist in `data/satellite/authentic/`.
 */
export function listAuthenticIngestedCityIds(): string[] {
  try {
    if (!fs.existsSync(SATELLITE_AUTHENTIC_DIR)) return []
    return fs
      .readdirSync(SATELLITE_AUTHENTIC_DIR)
      .filter((name) => name.endsWith("_authentic_monthly.json"))
      .map((name) => name.replace("_authentic_monthly.json", ""))
  } catch {
    return []
  }
}

/**
 * Checks whether Google Earth Engine environment configuration is present
 * (never claims configured without credentials/project).
 */
export function isGeeEnvConfigured(): boolean {
  const hasProject = Boolean(
    process.env.GEE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || process.env.EE_PROJECT_ID
  )
  const keyPath = process.env.GEE_SERVICE_ACCOUNT_KEY_PATH
  const hasKeyFile = Boolean(keyPath && fs.existsSync(keyPath))
  const home = process.env.USERPROFILE || process.env.HOME || ""
  const hasDefaultCreds = Boolean(
    home && fs.existsSync(path.join(home, ".config", "earthengine", "credentials"))
  )
  return hasProject && (hasKeyFile || hasDefaultCreds)
}
