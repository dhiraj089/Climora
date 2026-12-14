/**
 * Heat Shield India — Input Validation & Security Guardrails.
 *
 * Prevents SSRF via strict official hostname allowlisting, validates
 * geographic coordinates and search queries, and sanitizes numeric values.
 */

export const ALLOWED_PROVIDER_HOSTS = new Set([
  "geocoding-api.open-meteo.com",
  "api.open-meteo.com",
  "air-quality-api.open-meteo.com",
  "archive-api.open-meteo.com",
  "nominatim.openstreetmap.org",
])

/** Broad India geographic bounding box (including Andaman/Nicobar & Lakshadweep). */
export const INDIA_BOUNDS = {
  minLat: 6.0,
  maxLat: 37.5,
  minLon: 68.0,
  maxLon: 97.5,
} as const

export interface ValidationResult<T> {
  valid: boolean
  value?: T
  error?: string
  warning?: string
}

/**
 * Ensures outbound HTTP requests ONLY target official, allowlisted API hosts over HTTPS.
 */
export function assertAllowedProviderUrl(rawUrl: string): URL {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new Error("Invalid provider URL format.")
  }

  if (parsed.protocol !== "https:") {
    throw new Error(`Blocked non-HTTPS outbound request protocol: ${parsed.protocol}`)
  }

  if (!ALLOWED_PROVIDER_HOSTS.has(parsed.hostname)) {
    throw new Error(`Blocked request to non-allowlisted host: ${parsed.hostname}`)
  }

  return parsed
}

export function validateCoordinates(
  latInput: unknown,
  lonInput: unknown
): ValidationResult<{ latitude: number; longitude: number }> {
  const latitude = typeof latInput === "number" ? latInput : Number(latInput)
  const longitude = typeof lonInput === "number" ? lonInput : Number(lonInput)

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return { valid: false, error: "Latitude and longitude must be finite numbers." }
  }

  if (latitude < -90 || latitude > 90) {
    return { valid: false, error: "Latitude must be between -90 and 90 degrees." }
  }

  if (longitude < -180 || longitude > 180) {
    return { valid: false, error: "Longitude must be between -180 and 180 degrees." }
  }

  const outsideIndia =
    latitude < INDIA_BOUNDS.minLat ||
    latitude > INDIA_BOUNDS.maxLat ||
    longitude < INDIA_BOUNDS.minLon ||
    longitude > INDIA_BOUNDS.maxLon

  return {
    valid: true,
    value: {
      latitude: Math.round(latitude * 10000) / 10000,
      longitude: Math.round(longitude * 10000) / 10000,
    },
    warning: outsideIndia
      ? "Coordinates fall outside India's geographic bounding box; Climora is designed for Indian locations."
      : undefined,
  }
}

export function validateSearchQuery(rawQuery: unknown): ValidationResult<string> {
  if (typeof rawQuery !== "string") {
    return { valid: false, error: "Search query 'q' must be a string." }
  }

  // Strip control characters and collapse whitespace
  const cleaned = rawQuery.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim()

  if (cleaned.length < 2) {
    return { valid: false, error: "Search query must be at least 2 characters long." }
  }

  if (cleaned.length > 100) {
    return { valid: false, error: "Search query must not exceed 100 characters." }
  }

  // Allow letters, digits, spaces, hyphens, apostrophes, periods, commas
  if (!/^[\p{L}\p{N}\s\-',.]+$/u.test(cleaned)) {
    return { valid: false, error: "Search query contains unsupported characters." }
  }

  return { valid: true, value: cleaned }
}

export function validateForecastHours(rawHours: unknown, defaultHours = 48): ValidationResult<number> {
  if (rawHours === undefined || rawHours === null || rawHours === "") {
    return { valid: true, value: defaultHours }
  }
  const parsed = Number(rawHours)
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 96) {
    return { valid: false, error: "Forecast hours must be an integer between 1 and 96." }
  }
  return { valid: true, value: parsed }
}

export function finiteNumberOrNull(value: unknown, decimals?: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null
  }
  if (decimals === undefined) return value
  const factor = Math.pow(10, decimals)
  return Math.round(value * factor) / factor
}

export function stringOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}
