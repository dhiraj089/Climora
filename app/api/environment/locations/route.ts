import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/environment/cache"
import {
  ALL_36_INDIA_REGIONS,
  getAllIndiaLocations,
  getAllIndiaRegions,
  getIndiaLocationById,
  getLocationsForState,
  normalizeIndianRegionName,
} from "@/lib/environment/india-registry"
import {
  DEFAULT_THANE_LOCATION,
  LOCALITY_COVERAGE_NOTE,
  getHistoricalLocationById,
  listHistoricalRegistryLocations,
  searchIndianLocations,
} from "@/lib/environment/locations"
import { PROVIDERS } from "@/lib/environment/provenance"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function getClientKey(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  return `locations:${fwd || "local"}`
}

export async function GET(request: NextRequest) {
  const rl = checkRateLimit(getClientKey(request), 60, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many location requests. Please retry shortly.",
          httpStatus: 429,
          retryable: true,
        },
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds), "Cache-Control": "no-store" },
      }
    )
  }

  const sp = request.nextUrl.searchParams
  const q = sp.get("q")
  const stateParam = sp.get("state")
  const cityId = sp.get("cityId")
  const includeDefault = sp.get("default") === "true"
  const countParam = sp.get("count")
  const count = countParam ? Number(countParam) : 10

  // 1. Live India-wide search via Open-Meteo Geocoding API
  if (q !== null) {
    const result = await searchIndianLocations(q, count)
    const status = result.ok ? 200 : (result.error?.httpStatus ?? 503)
    return NextResponse.json(result, {
      status,
      headers: { "Cache-Control": result.cache.cacheControlHeader },
    })
  }

  // 1b. State / Union Territory monitoring locations lookup (all 36 states & UTs)
  if (stateParam !== null && stateParam.trim().length > 0) {
    const canonical = normalizeIndianRegionName(stateParam)
    if (!canonical) {
      return NextResponse.json(
        {
          ok: false,
          location: null,
          coordinates: null,
          provider: PROVIDERS.OPEN_METEO_GEOCODING,
          dataClassification: "UNAVAILABLE",
          modelTimestamp: null,
          timezone: "Asia/Kolkata",
          fetchTimestamp: new Date().toISOString(),
          units: { latitude: "degrees", longitude: "degrees" },
          data: null,
          freshness: "UNAVAILABLE",
          spatialResolution: "Representative monitoring coordinates",
          limitations: [LOCALITY_COVERAGE_NOTE],
          error: {
            code: "REGION_NOT_FOUND",
            message: `Unknown Indian state or union territory '${stateParam}'.`,
            httpStatus: 404,
            retryable: false,
          },
        },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      )
    }
    const stateLocs = getLocationsForState(canonical)
    return NextResponse.json(
      {
        ok: true,
        location: stateLocs[0] ?? null,
        coordinates: stateLocs[0]
          ? { latitude: stateLocs[0].latitude, longitude: stateLocs[0].longitude }
          : null,
        provider: PROVIDERS.OPEN_METEO_GEOCODING,
        dataClassification: "OBSERVED",
        modelTimestamp: new Date().toISOString(),
        timezone: "Asia/Kolkata",
        fetchTimestamp: new Date().toISOString(),
        units: { latitude: "degrees", longitude: "degrees", elevationMeters: "m" },
        data: {
          state: canonical,
          locationCount: stateLocs.length,
          locations: stateLocs,
          localityCoverageNote: LOCALITY_COVERAGE_NOTE,
        },
        freshness: "FRESH",
        spatialResolution: "Representative monitoring coordinates (GeoNames)",
        limitations: [LOCALITY_COVERAGE_NOTE],
        error: null,
      },
      { status: 200, headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=3600" } }
    )
  }

  // 2. Single India registry or historical registry city lookup
  if (cityId) {
    const loc = getIndiaLocationById(cityId) ?? getHistoricalLocationById(cityId)
    if (!loc) {
      return NextResponse.json(
        {
          ok: false,
          location: null,
          coordinates: null,
          provider: PROVIDERS.OPEN_METEO_GEOCODING,
          dataClassification: "UNAVAILABLE",
          modelTimestamp: null,
          timezone: "Asia/Kolkata",
          fetchTimestamp: new Date().toISOString(),
          units: { latitude: "degrees", longitude: "degrees" },
          data: null,
          freshness: "UNAVAILABLE",
          spatialResolution: "Point coordinates",
          limitations: [LOCALITY_COVERAGE_NOTE],
          error: {
            code: "LOCATION_NOT_FOUND",
            message: `Location '${cityId}' is not in the India monitoring registry. Use ?q=${encodeURIComponent(cityId)} to search India-wide.`,
            httpStatus: 404,
            retryable: false,
          },
        },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      )
    }
    return NextResponse.json(
      {
        ok: true,
        location: loc,
        coordinates: { latitude: loc.latitude, longitude: loc.longitude },
        provider: loc.historicalCityId ? PROVIDERS.HISTORICAL_SYNTHETIC : PROVIDERS.OPEN_METEO_GEOCODING,
        dataClassification: loc.historicalCityId ? "SYNTHETIC" : "OBSERVED",
        modelTimestamp: loc.historicalCityId ? "2021-01-01 to 2025-12-31" : new Date().toISOString(),
        timezone: loc.timezone,
        fetchTimestamp: new Date().toISOString(),
        units: { latitude: "degrees", longitude: "degrees", elevationMeters: "m" },
        data: { location: loc },
        freshness: "HISTORICAL_STATIC",
        spatialResolution: "Representative city-center coordinates (GeoNames)",
        limitations: [LOCALITY_COVERAGE_NOTE],
        error: null,
      },
      { status: 200, headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=3600" } }
    )
  }

  // 3. Default location or full 36-region India monitoring registry listing
  const registry = listHistoricalRegistryLocations()
  const indiaRegistry = getAllIndiaLocations()
  const indiaRegions = getAllIndiaRegions()
  return NextResponse.json(
    {
      ok: true,
      location: DEFAULT_THANE_LOCATION,
      coordinates: {
        latitude: DEFAULT_THANE_LOCATION.latitude,
        longitude: DEFAULT_THANE_LOCATION.longitude,
      },
      provider: PROVIDERS.OPEN_METEO_GEOCODING,
      dataClassification: "OBSERVED",
      modelTimestamp: new Date().toISOString(),
      timezone: "Asia/Kolkata",
      fetchTimestamp: new Date().toISOString(),
      units: { latitude: "degrees", longitude: "degrees", elevationMeters: "m" },
      data: includeDefault
        ? { defaultLocation: DEFAULT_THANE_LOCATION }
        : {
            defaultLocation: DEFAULT_THANE_LOCATION,
            indiaRegionCount: ALL_36_INDIA_REGIONS.length,
            indiaRegions,
            indiaRegistryCount: indiaRegistry.length,
            indiaRegistry,
            historicalRegistryCount: registry.length,
            historicalRegistry: registry,
            localityCoverageNote: LOCALITY_COVERAGE_NOTE,
          },
      freshness: "FRESH",
      spatialResolution: "Representative city-center point coordinates (GeoNames)",
      limitations: [
        LOCALITY_COVERAGE_NOTE,
        "Pass ?q=<query> to search any Indian city, town, district, or supported locality/postcode via Open-Meteo Geocoding.",
        "Pass ?state=<state> to retrieve representative monitoring locations for any of the 28 states or 8 union territories.",
      ],
      error: null,
    },
    { status: 200, headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=3600" } }
  )
}
