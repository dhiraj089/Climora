"use client"

/**
 * Climora — Centralized Client Geolocation & Reverse-Geocoding Helper.
 *
 * Enforces:
 * - Single authoritative geolocation request pattern across all sections
 * - Strict coordinate range validation (never fabricates coordinates)
 * - In-flight request deduplication so multiple components don't spam prompts
 * - Movement threshold for watchPosition to avoid redundant API refreshes
 * - Cached reverse geocoding via /api/environment/reverse-geocode
 */

export interface DeviceLocationFix {
  latitude: number
  longitude: number
  accuracyMeters: number | null
  timestamp: number
  locality: string | null
  suburb: string | null
  city: string | null
  district: string | null
  state: string | null
  country: string | null
  displayName: string
  nameSource: "nominatim" | "india_registry_nearest" | "coordinates_fallback"
}

export type GeolocationErrorCode =
  | "UNSUPPORTED"
  | "INSECURE_CONTEXT"
  | "PERMISSION_DENIED"
  | "POSITION_UNAVAILABLE"
  | "TIMEOUT"
  | "INVALID_COORDINATES"

export type LiveLocationStatus =
  | "idle"
  | "locating"
  | "active"
  | "approximate"
  | "unavailable"
  | "permission_denied"
  | "refresh_required"

export interface GeolocationFailure {
  code: GeolocationErrorCode
  message: string
}

export function classifyLocationAccuracy(
  accuracyMeters: number | null
): "active" | "approximate" {
  if (accuracyMeters === null || !Number.isFinite(accuracyMeters)) {
    return "approximate"
  }
  return accuracyMeters <= 1000 ? "active" : "approximate"
}

export function formatLocationAccuracy(accuracyMeters: number | null): string {
  if (accuracyMeters === null || !Number.isFinite(accuracyMeters)) {
    return "Accuracy not reported"
  }
  if (accuracyMeters < 1000) {
    return `±${Math.round(accuracyMeters)} m`
  }
  return `±${(accuracyMeters / 1000).toFixed(1)} km`
}

const GEOLOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 20000,
  maximumAge: 30000,
}

const revGeoMemoryCache = new Map<string, Omit<DeviceLocationFix, "latitude" | "longitude" | "accuracyMeters" | "timestamp">>()
let inflightFixPromise: Promise<DeviceLocationFix> | null = null

export function isValidCoordinatePair(lat: unknown, lon: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  )
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))
}

async function resolveReverseGeocode(
  latitude: number,
  longitude: number
): Promise<Omit<DeviceLocationFix, "latitude" | "longitude" | "accuracyMeters" | "timestamp">> {
  const key = `${latitude.toFixed(3)},${longitude.toFixed(3)}`
  const cached = revGeoMemoryCache.get(key)
  if (cached) return cached

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)
    const res = await fetch(
      `/api/environment/reverse-geocode?lat=${encodeURIComponent(
        latitude.toFixed(4)
      )}&lon=${encodeURIComponent(longitude.toFixed(4))}`,
      { signal: controller.signal }
    )
    clearTimeout(timer)
    if (res.ok) {
      const json = await res.json()
      if (json?.ok && json?.data) {
        const resolved = {
          locality: json.data.locality ?? null,
          suburb: json.data.suburb ?? null,
          city: json.data.city ?? null,
          district: json.data.district ?? null,
          state: json.data.state ?? null,
          country: json.data.country ?? null,
          displayName: json.data.displayName || "Current Location",
          nameSource: json.data.source ?? "coordinates_fallback",
        } as const
        revGeoMemoryCache.set(key, resolved)
        return resolved
      }
    }
  } catch {
    // Graceful fallback to coordinates-only Current Location
  }

  return {
    locality: null,
    suburb: null,
    city: null,
    district: null,
    state: null,
    country: null,
    displayName: "Current Location",
    nameSource: "coordinates_fallback",
  }
}

export async function requestCurrentDeviceLocation(): Promise<DeviceLocationFix> {
  if (inflightFixPromise) return inflightFixPromise

  inflightFixPromise = new Promise<DeviceLocationFix>((resolve, reject) => {
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      reject({
        code: "INSECURE_CONTEXT",
        message: "Location access requires a secure HTTPS connection (or localhost).",
      } satisfies GeolocationFailure)
      return
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject({
        code: "UNSUPPORTED",
        message: "Browser geolocation is not supported on this device.",
      } satisfies GeolocationFailure)
      return
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude = position.coords.latitude
        const longitude = position.coords.longitude
        const accuracyMeters = Number.isFinite(position.coords.accuracy)
          ? Math.round(position.coords.accuracy)
          : null
        const timestamp = position.timestamp || Date.now()

        if (!isValidCoordinatePair(latitude, longitude)) {
          reject({
            code: "INVALID_COORDINATES",
            message: "Device returned invalid geographical coordinates.",
          } satisfies GeolocationFailure)
          return
        }

        const geoInfo = await resolveReverseGeocode(latitude, longitude)
        resolve({
          latitude: Number(latitude.toFixed(5)),
          longitude: Number(longitude.toFixed(5)),
          accuracyMeters,
          timestamp,
          ...geoInfo,
        })
      },
      (err) => {
        const code: GeolocationErrorCode =
          err.code === 1
            ? "PERMISSION_DENIED"
            : err.code === 3
            ? "TIMEOUT"
            : "POSITION_UNAVAILABLE"
        const message =
          err.code === 1
            ? "Enable location access to view your local rainfall forecast."
            : err.code === 3
            ? "Location request timed out. Please retry location."
            : "Current location is unavailable right now."
        reject({ code, message } satisfies GeolocationFailure)
      },
      GEOLOCATION_OPTIONS
    )
  }).finally(() => {
    inflightFixPromise = null
  })

  return inflightFixPromise
}

/**
 * Starts an authorized location watcher with a spatial movement threshold (default 2 km)
 * so tiny GPS jitter never triggers redundant weather API fetches.
 * Returns a cleanup function that calls navigator.geolocation.clearWatch.
 */
export function startAuthorizedLocationWatcher(
  onSignificantMove: (fix: DeviceLocationFix) => void,
  onError?: (err: GeolocationFailure) => void,
  minDistanceKm = 2.0
): () => void {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return () => {}
  }

  let lastFix: { lat: number; lon: number } | null = null
  let active = true

  const watchId = navigator.geolocation.watchPosition(
    async (position) => {
      if (!active) return
      const lat = position.coords.latitude
      const lon = position.coords.longitude
      if (!isValidCoordinatePair(lat, lon)) return

      if (lastFix && haversineDistanceKm(lastFix.lat, lastFix.lon, lat, lon) < minDistanceKm) {
        return
      }
      lastFix = { lat, lon }
      const geoInfo = await resolveReverseGeocode(lat, lon)
      if (!active) return
      onSignificantMove({
        latitude: Number(lat.toFixed(5)),
        longitude: Number(lon.toFixed(5)),
        accuracyMeters: Number.isFinite(position.coords.accuracy)
          ? Math.round(position.coords.accuracy)
          : null,
        timestamp: position.timestamp || Date.now(),
        ...geoInfo,
      })
    },
    (err) => {
      if (!active || !onError) return
      onError({
        code: err.code === 1 ? "PERMISSION_DENIED" : err.code === 3 ? "TIMEOUT" : "POSITION_UNAVAILABLE",
        message: err.message || "Location tracking interrupted.",
      })
    },
    GEOLOCATION_OPTIONS
  )

  return () => {
    active = false
    navigator.geolocation.clearWatch(watchId)
  }
}
