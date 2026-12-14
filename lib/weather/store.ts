/**
 * Heat Shield — Centralized Server-Side Weather SQLite Store.
 *
 * Opens `data/weather/heatshield_weather.sqlite` in strictly READ-ONLY mode
 * using Node.js built-in `node:sqlite` (`DatabaseSync`).
 *
 * No production database writes ever occur here. All queries are parameterized
 * and indexed so the browser never receives the full 36,520-row dataset unless
 * explicitly bounded/paginated.
 */
import path from "node:path"
import fs from "node:fs"
import { pathToFileURL } from "node:url"
import { DatabaseSync } from "node:sqlite"

export const WEATHER_DATA_DIR = path.join(process.cwd(), "data", "weather")
export const WEATHER_SQLITE_PATH = path.join(WEATHER_DATA_DIR, "heatshield_weather.sqlite")
export const WEATHER_VALIDATION_PATH = path.join(WEATHER_DATA_DIR, "validation_report.json")
export const WEATHER_CITY_REGISTRY_PATH = path.join(WEATHER_DATA_DIR, "city_registry.json")
export const WEATHER_ML_MANIFEST_PATH = path.join(WEATHER_DATA_DIR, "ml", "ml_manifest.json")

let cachedDb: DatabaseSync | null = null

/**
 * Returns a singleton read-only SQLite connection to the centralized
 * weather database.
 */
export function getWeatherDb(): DatabaseSync {
  if (cachedDb) {
    return cachedDb
  }
  if (!fs.existsSync(WEATHER_SQLITE_PATH)) {
    throw new Error(
      `Centralized weather database not found at ${WEATHER_SQLITE_PATH}. ` +
        `Run 'python pipeline/weather_data_pipeline.py' to build it.`
    )
  }
  const immutableUri = `${pathToFileURL(WEATHER_SQLITE_PATH).href}?immutable=1`
  cachedDb = new DatabaseSync(immutableUri, { readOnly: true })
  return cachedDb
}

/**
 * Reads a key-value metadata map from the `dataset_metadata` table.
 */
export function getDatasetMetadataMap(): Record<string, string> {
  const db = getWeatherDb()
  const rows = db.prepare("SELECT key, value FROM dataset_metadata").all() as Array<{
    key: string
    value: string
  }>
  const out: Record<string, string> = {}
  for (const r of rows) {
    out[r.key] = r.value
  }
  return out
}

/**
 * Helper to convert `node:sqlite` null-prototype row objects into plain JSON-safe objects.
 */
export function toPlainRows<T>(rows: unknown[]): T[] {
  return rows.map((r) => Object.assign({}, r)) as T[]
}

/**
 * Reads a JSON artifact from `data/weather/` safely.
 */
export function readWeatherJsonArtifact<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null
  const raw = fs.readFileSync(filePath, "utf-8")
  return JSON.parse(raw) as T
}
