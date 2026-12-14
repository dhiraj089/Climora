/**
 * Heat Shield India — Centralized India-Wide Location Management Service.
 *
 * Combines:
 *   1. Open-Meteo Geocoding API (https://geocoding-api.open-meteo.com/v1/search)
 *      restricted to India (`countryCode=IN`) for searching ANY Indian city,
 *      town, district, or available locality/postal code.
 *   2. Phase 2 20-city historical registry (`lib/weather/cities.ts`) so
 *      locations accurately declare whether 2021-2025 synthetic historical
 *      data is available alongside live weather and air quality.
 *
 * Preserves Thane (Maharashtra) as the default location until the dashboard
 * location selector is wired up in a later phase.
 */
import { indiaCityRegistry, normalizeCityId } from "@/lib/weather/cities"
import type { CityRegistryEntry } from "@/lib/weather/types"
import {
  CACHE_TTL_SECONDS,
  buildCacheMetadata,
  envCache,
} from "./cache"
import { fetchOfficialProviderJson, ProviderHttpError } from "./http"
import {
  ALL_36_INDIA_REGIONS,
  INDIA_GEOGRAPHICAL_SOURCE,
  findNearestIndiaRegistryLocation,
  getAllIndiaLocations,
  getAllIndiaRegions,
  getIndiaLocationById,
  getLocationsForState,
  normalizeIndianRegionName,
} from "./india-registry"
import { PROVIDERS } from "./provenance"
import type {
  BrowserGeolocationRequest,
  EnvironmentalApiResponse,
  EnvironmentalLocation,
  SelectedLocationState,
} from "./types"
import {
  finiteNumberOrNull,
  stringOrNull,
  validateCoordinates,
  validateSearchQuery,
} from "./validation"

const GEOCODING_ENDPOINT = "https://geocoding-api.open-meteo.com/v1/search"
const INDIA_TIMEZONE = "Asia/Kolkata"

export const LOCALITY_COVERAGE_NOTE =
  "Open-Meteo Geocoding (GeoNames) covers Indian cities, towns, districts, and selected sub-city localities/postcodes. " +
  "Comprehensive street-level addresses and municipal ward boundaries are not universally indexed."

/** Default location preserved as Thane, Maharashtra. */
export const DEFAULT_THANE_LOCATION: EnvironmentalLocation = {
  locationId: "thane",
  providerLocationId: 1254661,
  cityName: "Thane",
  stateName: "Maharashtra",
  districtName: "Thane District",
  localityName: null,
  displayName: "Thane, Maharashtra",
  country: "India",
  countryCode: "IN",
  latitude: 19.2183,
  longitude: 72.9781,
  timezone: INDIA_TIMEZONE,
  elevationMeters: 11,
  population: 1841488,
  historicalCityId: "thane",
  availability: {
    historicalData: true,
    liveWeather: true,
    airQuality: true,
    satelliteData: false,
  },
  source: "historical_registry",
}

export function createDefaultSelectedLocationState(): SelectedLocationState {
  return {
    selected: DEFAULT_THANE_LOCATION,
    selectionMode: "default",
    selectedAt: new Date().toISOString(),
    geolocationConsentGranted: false,
  }
}

/**
 * Prepares a browser geolocation location object ONLY after explicit user consent.
 * Never automatically collects or permanently stores user coordinates.
 */
export function buildBrowserGeolocationLocation(
  latitude: number,
  longitude: number,
  request: BrowserGeolocationRequest
): EnvironmentalLocation {
  if (!request.explicitUserPermission) {
    throw new Error("Explicit user permission is required before using browser geolocation.")
  }
  const check = validateCoordinates(latitude, longitude)
  if (!check.valid || !check.value) {
    throw new Error(check.error ?? "Invalid browser geolocation coordinates.")
  }

  const matchedHist = findNearestHistoricalCity(check.value.latitude, check.value.longitude, 25)
  const matchedIndia = findNearestIndiaRegistryLocation(check.value.latitude, check.value.longitude, 40)

  const nearestName = matchedHist?.city ?? matchedIndia?.cityName ?? null
  const nearestState = matchedHist?.state ?? matchedIndia?.stateName ?? null

  return {
    locationId: `in-geo-${check.value.latitude.toFixed(4)}-${check.value.longitude.toFixed(4)}`,
    cityName: nearestName ? `${nearestName} (Current Position)` : "Current Device Location",
    stateName: nearestState,
    displayName: nearestName && nearestState
      ? `Near ${nearestName}, ${nearestState}`
      : `${check.value.latitude.toFixed(4)}°N, ${check.value.longitude.toFixed(4)}°E`,
    country: "India",
    countryCode: "IN",
    latitude: check.value.latitude,
    longitude: check.value.longitude,
    timezone: INDIA_TIMEZONE,
    elevationMeters: null,
    historicalCityId: matchedHist ? matchedHist.city_id : null,
    availability: {
      historicalData: Boolean(matchedHist),
      liveWeather: true,
      airQuality: true,
      satelliteData: false,
      validatedModel: false,
    },
    capabilities: {
      HAS_SYNTHETIC_HISTORY: Boolean(matchedHist),
      HAS_LIVE_WEATHER: true,
      HAS_AIR_QUALITY: true,
      HAS_SATELLITE_DATA: false,
      HAS_VALIDATED_MODEL: false,
    },
    geographicalSource: "Browser Geolocation API (explicit user consent)",
    source: "browser_geolocation",
  }
}

function registryEntryToLocation(entry: CityRegistryEntry): EnvironmentalLocation {
  return {
    locationId: entry.city_id,
    cityName: entry.city,
    stateName: entry.state,
    displayName: `${entry.city}, ${entry.state}`,
    country: entry.country || "India",
    countryCode: "IN",
    latitude: entry.latitude,
    longitude: entry.longitude,
    timezone: INDIA_TIMEZONE,
    elevationMeters: null,
    historicalCityId: entry.city_id,
    availability: {
      historicalData: true,
      liveWeather: true,
      airQuality: true,
      satelliteData: false,
    },
    source: "historical_registry",
  }
}

/** Haversine distance in kilometers. */
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function listHistoricalRegistrySafe(): CityRegistryEntry[] {
  try {
    return indiaCityRegistry.listCities()
  } catch {
    return []
  }
}

function findHistoricalCityMatch(
  name: string,
  state: string | null,
  lat: number,
  lon: number
): CityRegistryEntry | null {
  const entries = listHistoricalRegistrySafe()
  const normName = normalizeCityId(name)
  const normState = state ? state.trim().toLowerCase() : null

  for (const entry of entries) {
    const cityMatches =
      entry.city_id === normName ||
      entry.city.toLowerCase() === name.trim().toLowerCase()
    const stateMatches = !normState || entry.state.toLowerCase() === normState
    if (cityMatches && stateMatches) {
      return entry
    }
  }

  // Fallback: coordinate proximity within 15 km
  return findNearestHistoricalCity(lat, lon, 15)
}

function findNearestHistoricalCity(
  lat: number,
  lon: number,
  maxDistanceKm: number
): CityRegistryEntry | null {
  const entries = listHistoricalRegistrySafe()
  let best: CityRegistryEntry | null = null
  let bestDist = Infinity
  for (const entry of entries) {
    const dist = haversineKm(lat, lon, entry.latitude, entry.longitude)
    if (dist <= maxDistanceKm && dist < bestDist) {
      bestDist = dist
      best = entry
    }
  }
  return best
}

/** Returns all 20 initial historical dataset cities as EnvironmentalLocation objects. */
export function listHistoricalRegistryLocations(): EnvironmentalLocation[] {
  const entries = listHistoricalRegistrySafe()
  if (entries.length === 0) {
    return [DEFAULT_THANE_LOCATION]
  }
  return entries.map(registryEntryToLocation)
}

/** Looks up a location by historical city ID (e.g., "thane", "mumbai", "delhi"). */
export function getHistoricalLocationById(cityId: string): EnvironmentalLocation | null {
  try {
    const entry = indiaCityRegistry.getCityById(cityId)
    return entry ? registryEntryToLocation(entry) : null
  } catch {
    return cityId.toLowerCase() === "thane" ? DEFAULT_THANE_LOCATION : null
  }
}

/**
 * Resolves a location from query parameters:
 *   - Explicit lat/lon (supports ANY Indian location)
 *   - Historical cityId (20 initial registry cities)
 *   - Or default Thane if neither is provided
 */
export function resolveLocationFromParams(params: {
  cityId?: string | null
  lat?: string | number | null
  lon?: string | number | null
  name?: string | null
  state?: string | null
  elevation?: string | number | null
  locationId?: string | null
}): { location: EnvironmentalLocation | null; error?: string; warning?: string } {
  const hasLat = params.lat !== undefined && params.lat !== null && String(params.lat).trim() !== ""
  const hasLon = params.lon !== undefined && params.lon !== null && String(params.lon).trim() !== ""

  if (hasLat || hasLon) {
    if (!hasLat || !hasLon) {
      return { location: null, error: "Both 'lat' and 'lon' must be provided together." }
    }
    const coordCheck = validateCoordinates(params.lat, params.lon)
    if (!coordCheck.valid || !coordCheck.value) {
      return { location: null, error: coordCheck.error }
    }

    const { latitude, longitude } = coordCheck.value
    const name = stringOrNull(params.name)
    const state = stringOrNull(params.state)
    const matched = name
      ? findHistoricalCityMatch(name, state, latitude, longitude)
      : findNearestHistoricalCity(latitude, longitude, 15)

    const cityName = name ?? matched?.city ?? `Location (${latitude.toFixed(3)}°N, ${longitude.toFixed(3)}°E)`
    const stateName = state ?? matched?.state ?? null
    const displayName = stateName ? `${cityName}, ${stateName}` : cityName

    return {
      location: {
        locationId:
          stringOrNull(params.locationId) ??
          matched?.city_id ??
          `in-coord-${latitude.toFixed(4)}-${longitude.toFixed(4)}`,
        cityName,
        stateName,
        displayName,
        country: "India",
        countryCode: "IN",
        latitude,
        longitude,
        timezone: INDIA_TIMEZONE,
        elevationMeters: finiteNumberOrNull(
          params.elevation !== undefined && params.elevation !== null ? Number(params.elevation) : null
        ),
        historicalCityId: matched?.city_id ?? null,
        availability: {
          historicalData: Boolean(matched),
          liveWeather: true,
          airQuality: true,
          satelliteData: false,
        },
        source: "coordinates_lookup",
      },
      warning: coordCheck.warning,
    }
  }

  if (params.cityId && params.cityId.trim().length > 0) {
    const fromIndiaRegistry = getIndiaLocationById(params.cityId)
    if (fromIndiaRegistry) {
      return { location: fromIndiaRegistry }
    }
    const fromHistoricalRegistry = getHistoricalLocationById(params.cityId)
    if (fromHistoricalRegistry) {
      return { location: fromHistoricalRegistry }
    }
    return {
      location: null,
      error: `Unknown locationId '${params.cityId}'. Search India-wide via /api/environment/locations?q=... or pass valid 'lat' and 'lon' coordinates.`,
    }
  }

  return { location: DEFAULT_THANE_LOCATION }
}

interface OpenMeteoGeocodingResult {
  id: number
  name: string
  latitude: number
  longitude: number
  elevation?: number
  feature_code?: string
  country_code?: string
  timezone?: string
  population?: number
  postcodes?: string[]
  country?: string
  admin1?: string
  admin2?: string
  admin3?: string
}

interface OpenMeteoGeocodingResponse {
  results?: OpenMeteoGeocodingResult[]
  generationtime_ms?: number
}

export interface LocationSearchPayload {
  query: string
  countryFilter: "IN"
  resultCount: number
  results: EnvironmentalLocation[]
  localityCoverageNote: string
}

/**
 * Searches Indian locations via Open-Meteo Geocoding API (`countryCode=IN`).
 * Disambiguates duplicate city names with state (`admin1`) and district (`admin2`).
 */
export async function searchIndianLocations(
  rawQuery: string,
  count = 10
): Promise<EnvironmentalApiResponse<LocationSearchPayload>> {
  const fetchTimestamp = new Date().toISOString()
  const validation = validateSearchQuery(rawQuery)

  if (!validation.valid || !validation.value) {
    return {
      ok: false,
      location: null,
      coordinates: null,
      provider: PROVIDERS.OPEN_METEO_GEOCODING,
      dataClassification: "UNAVAILABLE",
      modelTimestamp: null,
      timezone: INDIA_TIMEZONE,
      fetchTimestamp,
      units: { latitude: "degrees", longitude: "degrees", elevationMeters: "m" },
      data: null,
      cache: buildCacheMetadata({
        status: "UNAVAILABLE",
        ttlSeconds: CACHE_TTL_SECONDS.locationSearch,
        cachedAtMs: null,
        expiresAtMs: null,
      }),
      freshness: "UNAVAILABLE",
      spatialResolution: "Point coordinates (GeoNames gazetteer)",
      limitations: [LOCALITY_COVERAGE_NOTE],
      error: {
        code: "INVALID_QUERY",
        message: validation.error ?? "Invalid search query.",
        httpStatus: 400,
        retryable: false,
      },
    }
  }

  const query = validation.value
  const safeCount = Math.min(Math.max(Math.trunc(count) || 10, 1), 25)
  const cacheKey = `geo:IN:${query.toLowerCase()}:${safeCount}`

  // 1. Fresh cache check
  const fresh = envCache.getFresh<LocationSearchPayload>(cacheKey)
  if (fresh) {
    return {
      ok: true,
      location: fresh.value.results[0] ?? null,
      coordinates: fresh.value.results[0]
        ? {
            latitude: fresh.value.results[0].latitude,
            longitude: fresh.value.results[0].longitude,
          }
        : null,
      provider: PROVIDERS.OPEN_METEO_GEOCODING,
      dataClassification: "OBSERVED",
      modelTimestamp: new Date(fresh.entry.cachedAtMs).toISOString(),
      timezone: INDIA_TIMEZONE,
      fetchTimestamp,
      units: { latitude: "degrees", longitude: "degrees", elevationMeters: "m" },
      data: fresh.value,
      cache: buildCacheMetadata({
        status: "CACHED",
        ttlSeconds: CACHE_TTL_SECONDS.locationSearch,
        cachedAtMs: fresh.entry.cachedAtMs,
        expiresAtMs: fresh.entry.expiresAtMs,
      }),
      freshness: "CACHED",
      spatialResolution: "Point coordinates (GeoNames gazetteer)",
      limitations: [LOCALITY_COVERAGE_NOTE],
      error: null,
    }
  }

  // 2. Live fetch with deduplication
  try {
    const url = new URL(GEOCODING_ENDPOINT)
    url.searchParams.set("name", query)
    url.searchParams.set("count", String(safeCount))
    url.searchParams.set("language", "en")
    url.searchParams.set("format", "json")
    url.searchParams.set("countryCode", "IN")

    const payload = await envCache.dedupe(cacheKey, async () => {
      const { data } = await fetchOfficialProviderJson<OpenMeteoGeocodingResponse>(url.toString(), {
        providerKey: "open_meteo_geocoding",
        timeoutMs: 8000,
        maxRetries: 2,
      })

      const rawResults = (data.results ?? []).filter(
        (r) => (r.country_code ?? "").toUpperCase() === "IN"
      )

      // Detect duplicate city names within results to include district when helpful
      const nameCounts = new Map<string, number>()
      for (const r of rawResults) {
        const key = r.name.toLowerCase()
        nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1)
      }

      const locations: EnvironmentalLocation[] = rawResults.map((r) => {
        const rawStateName = stringOrNull(r.admin1)
        const stateName = normalizeIndianRegionName(rawStateName) ?? rawStateName
        const districtName = stringOrNull(r.admin2)
        const localityName = stringOrNull(r.admin3)
        const matchedHist = findHistoricalCityMatch(r.name, stateName, r.latitude, r.longitude)
        const matchedIndia = findNearestIndiaRegistryLocation(r.latitude, r.longitude, 12)

        const hasDuplicateName = (nameCounts.get(r.name.toLowerCase()) ?? 0) > 1
        let displayName = stateName ? `${r.name}, ${stateName}` : `${r.name}, India`
        if (hasDuplicateName && districtName && districtName.toLowerCase() !== r.name.toLowerCase()) {
          displayName = stateName
            ? `${r.name} (${districtName}), ${stateName}`
            : `${r.name} (${districtName}), India`
        }

        const hasHistory = Boolean(matchedHist)

        return {
          locationId: matchedHist
            ? matchedHist.city_id
            : matchedIndia && matchedIndia.cityName.toLowerCase() === r.name.toLowerCase()
            ? matchedIndia.locationId
            : `in-om-${r.id}`,
          providerLocationId: r.id,
          cityName: r.name,
          stateName,
          districtName,
          localityName,
          displayName,
          country: r.country ?? "India",
          countryCode: "IN",
          latitude: r.latitude,
          longitude: r.longitude,
          timezone: r.timezone ?? INDIA_TIMEZONE,
          elevationMeters: finiteNumberOrNull(r.elevation, 1),
          population: finiteNumberOrNull(r.population),
          postcodes: Array.isArray(r.postcodes) ? r.postcodes : undefined,
          featureCode: stringOrNull(r.feature_code),
          historicalCityId: matchedHist ? matchedHist.city_id : null,
          availability: {
            historicalData: hasHistory,
            liveWeather: true,
            airQuality: true,
            satelliteData: false,
            validatedModel: false,
          },
          capabilities: {
            HAS_SYNTHETIC_HISTORY: hasHistory,
            HAS_LIVE_WEATHER: true,
            HAS_AIR_QUALITY: true,
            HAS_SATELLITE_DATA: false,
            HAS_VALIDATED_MODEL: false,
          },
          geographicalSource: INDIA_GEOGRAPHICAL_SOURCE,
          source: "open_meteo_geocoding",
        }
      })

      return {
        query,
        countryFilter: "IN" as const,
        resultCount: locations.length,
        results: locations,
        localityCoverageNote: LOCALITY_COVERAGE_NOTE,
      }
    })

    const entry = envCache.set(cacheKey, payload, CACHE_TTL_SECONDS.locationSearch)
    return {
      ok: true,
      location: payload.results[0] ?? null,
      coordinates: payload.results[0]
        ? {
            latitude: payload.results[0].latitude,
            longitude: payload.results[0].longitude,
          }
        : null,
      provider: PROVIDERS.OPEN_METEO_GEOCODING,
      dataClassification: "OBSERVED",
      modelTimestamp: fetchTimestamp,
      timezone: INDIA_TIMEZONE,
      fetchTimestamp,
      units: { latitude: "degrees", longitude: "degrees", elevationMeters: "m" },
      data: payload,
      cache: buildCacheMetadata({
        status: "LIVE",
        ttlSeconds: CACHE_TTL_SECONDS.locationSearch,
        cachedAtMs: entry.cachedAtMs,
        expiresAtMs: entry.expiresAtMs,
      }),
      freshness: "FRESH",
      spatialResolution: "Point coordinates (GeoNames gazetteer)",
      limitations: [LOCALITY_COVERAGE_NOTE],
      error: null,
    }
  } catch (err) {
    const httpErr = err instanceof ProviderHttpError ? err : null

    // Stale fallback if available
    const stale = envCache.getStale<LocationSearchPayload>(cacheKey)
    if (stale) {
      return {
        ok: true,
        location: stale.value.results[0] ?? null,
        coordinates: stale.value.results[0]
          ? {
              latitude: stale.value.results[0].latitude,
              longitude: stale.value.results[0].longitude,
            }
          : null,
        provider: PROVIDERS.OPEN_METEO_GEOCODING,
        dataClassification: "OBSERVED",
        modelTimestamp: new Date(stale.entry.cachedAtMs).toISOString(),
        timezone: INDIA_TIMEZONE,
        fetchTimestamp,
        units: { latitude: "degrees", longitude: "degrees", elevationMeters: "m" },
        data: stale.value,
        cache: buildCacheMetadata({
          status: "STALE",
          ttlSeconds: CACHE_TTL_SECONDS.locationSearch,
          cachedAtMs: stale.entry.cachedAtMs,
          expiresAtMs: stale.entry.expiresAtMs,
          staleFallbackUsed: true,
        }),
        freshness: "STALE",
        spatialResolution: "Point coordinates (GeoNames gazetteer)",
        limitations: [
          LOCALITY_COVERAGE_NOTE,
          "Returned stale cached geocoding results because live provider request failed.",
        ],
        error: {
          code: httpErr?.code ?? "PROVIDER_ERROR",
          message: httpErr?.message ?? "Live geocoding search failed; serving stale cached result.",
          httpStatus: httpErr?.httpStatus,
          retryable: httpErr?.retryable ?? true,
          providerMessage: httpErr?.providerMessage,
        },
      }
    }

    return {
      ok: false,
      location: null,
      coordinates: null,
      provider: PROVIDERS.OPEN_METEO_GEOCODING,
      dataClassification: "UNAVAILABLE",
      modelTimestamp: null,
      timezone: INDIA_TIMEZONE,
      fetchTimestamp,
      units: { latitude: "degrees", longitude: "degrees", elevationMeters: "m" },
      data: null,
      cache: buildCacheMetadata({
        status: "UNAVAILABLE",
        ttlSeconds: CACHE_TTL_SECONDS.locationSearch,
        cachedAtMs: null,
        expiresAtMs: null,
      }),
      freshness: "UNAVAILABLE",
      spatialResolution: "Point coordinates (GeoNames gazetteer)",
      limitations: [LOCALITY_COVERAGE_NOTE],
      error: {
        code: httpErr?.code ?? "PROVIDER_UNAVAILABLE",
        message: httpErr?.message ?? "Location search provider is currently unavailable.",
        httpStatus: httpErr?.httpStatus ?? 503,
        retryable: httpErr?.retryable ?? true,
        providerMessage: httpErr?.providerMessage,
      },
    }
  }
}
