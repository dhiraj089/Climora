/**
 * Heat Shield — India Location Foundation & Extensible City Registry.
 *
 * Supports the 20 selected Indian cities from the centralized 5-year weather
 * dataset, while keeping the registry extensible for future cities and
 * authentic regional/ward-level datasets.
 *
 * IMPORTANT: Does NOT claim coverage of all Indian cities or sub-city wards.
 */
import type { CityRegistryEntry } from "./types"
import { getWeatherDb, toPlainRows } from "./store"

export const INDIA_COVERAGE_NOTE =
  "Covers 20 selected Indian cities at approximate city-center coordinates (2021-01-01 to 2025-12-31, SYNTHETIC). " +
  "Does not cover all Indian cities or sub-city ward boundaries."

export const SUPPORTED_CITY_IDS = [
  "thane",
  "mumbai",
  "delhi",
  "pune",
  "ahmedabad",
  "surat",
  "nagpur",
  "bengaluru",
  "chennai",
  "hyderabad",
  "kolkata",
  "jaipur",
  "lucknow",
  "patna",
  "bhopal",
  "indore",
  "bhubaneswar",
  "guwahati",
  "kochi",
  "chandigarh",
] as const

export type SupportedCityId = (typeof SUPPORTED_CITY_IDS)[number]

/** Extensible city registry interface so future phases can register additional Indian cities or authentic providers. */
export interface CityRegistryProvider {
  listCities(filter?: { state?: string; cityIds?: string[] }): CityRegistryEntry[]
  getCityById(cityId: string): CityRegistryEntry | null
  listStates(): string[]
  isSupportedCity(cityId: string): boolean
}

export function normalizeCityId(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, "-")
}

export class SqliteCityRegistry implements CityRegistryProvider {
  listCities(filter?: { state?: string; cityIds?: string[] }): CityRegistryEntry[] {
    const db = getWeatherDb()
    const clauses: string[] = []
    const params: Array<string> = []

    if (filter?.state) {
      clauses.push("LOWER(state) = LOWER(?)")
      params.push(filter.state.trim())
    }
    if (filter?.cityIds && filter.cityIds.length > 0) {
      const normalized = filter.cityIds.map(normalizeCityId)
      const placeholders = normalized.map(() => "?").join(", ")
      clauses.push(`city_id IN (${placeholders})`)
      params.push(...normalized)
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : ""
    const rows = db
      .prepare(
        `SELECT city_id, city, state, country, latitude, longitude,
                start_date, end_date, monthly_record_count, daily_record_count,
                data_status, source
         FROM cities
         ${where}
         ORDER BY rowid ASC`
      )
      .all(...params)

    return toPlainRows<CityRegistryEntry>(rows)
  }

  getCityById(cityId: string): CityRegistryEntry | null {
    const db = getWeatherDb()
    const normalized = normalizeCityId(cityId)
    const row = db
      .prepare(
        `SELECT city_id, city, state, country, latitude, longitude,
                start_date, end_date, monthly_record_count, daily_record_count,
                data_status, source
         FROM cities
         WHERE city_id = ? OR LOWER(city) = LOWER(?)
         LIMIT 1`
      )
      .get(normalized, cityId.trim())
    return row ? (Object.assign({}, row) as unknown as CityRegistryEntry) : null
  }

  listStates(): string[] {
    const db = getWeatherDb()
    const rows = db
      .prepare("SELECT DISTINCT state FROM cities ORDER BY state ASC")
      .all() as Array<{ state: string }>
    return rows.map((r) => r.state)
  }

  isSupportedCity(cityId: string): boolean {
    return this.getCityById(cityId) !== null
  }
}

export const indiaCityRegistry = new SqliteCityRegistry()
