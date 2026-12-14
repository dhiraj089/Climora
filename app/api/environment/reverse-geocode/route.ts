import { NextRequest, NextResponse } from "next/server"
import { CACHE_TTL_SECONDS, checkRateLimit, coordinateCacheKey, envCache } from "@/lib/environment/cache"
import { findNearestIndiaRegistryLocation } from "@/lib/environment/india-registry"
import { validateCoordinates } from "@/lib/environment/validation"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

interface ReverseGeocodeResult {
  locality: string | null
  suburb: string | null
  city: string | null
  district: string | null
  state: string | null
  country: string | null
  displayName: string
  source: "nominatim" | "india_registry_nearest" | "coordinates_fallback"
}

export async function GET(request: NextRequest) {
  const fwd = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  const rl = checkRateLimit(`revgeo:${fwd || "local"}`, 60, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "RATE_LIMITED", message: "Rate limit exceeded." } },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    )
  }

  const sp = request.nextUrl.searchParams
  const check = validateCoordinates(sp.get("lat"), sp.get("lon"))
  if (!check.valid || !check.value) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_COORDINATES", message: check.error ?? "Invalid coordinates." } },
      { status: 400 }
    )
  }

  const { latitude, longitude } = check.value
  const cacheKey = coordinateCacheKey("reverse-geocode", latitude, longitude, "v1")
  const cached = envCache.getFresh<ReverseGeocodeResult>(cacheKey)
  if (cached) {
    return NextResponse.json({ ok: true, data: cached.value, cached: true })
  }

  const result = await envCache.dedupe<ReverseGeocodeResult>(cacheKey, async () => {
    try {
      const url = new URL("https://nominatim.openstreetmap.org/reverse")
      url.searchParams.set("format", "jsonv2")
      url.searchParams.set("lat", String(latitude))
      url.searchParams.set("lon", String(longitude))
      url.searchParams.set("zoom", "14")
      url.searchParams.set("addressdetails", "1")

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 5000)
      const res = await fetch(url.toString(), {
        headers: {
          Accept: "application/json",
          "User-Agent": "Climora-Environmental-Intelligence/1.0 (non-commercial research)",
        },
        signal: controller.signal,
        cache: "no-store",
      })
      clearTimeout(timer)

      if (res.ok) {
        const json = (await res.json()) as {
          address?: Record<string, string | undefined>
        }
        const addr = json?.address ?? {}
        const locality = addr.neighbourhood ?? addr.quarter ?? addr.hamlet ?? null
        const suburb = addr.suburb ?? addr.city_district ?? null
        const city =
          addr.city ?? addr.town ?? addr.village ?? addr.municipality ?? addr.county ?? null
        const district = addr.state_district ?? addr.county ?? null
        const state = addr.state ?? null
        const country = addr.country ?? null

        const localPart = suburb ?? locality ?? null
        const parts: string[] = []
        for (const candidate of [localPart, city ?? district, state]) {
          if (
            candidate &&
            !parts.some((p) => p.toLowerCase() === candidate.toLowerCase())
          ) {
            parts.push(candidate)
          }
        }
        const primaryName = localPart ?? city ?? district
        const displayName =
          parts.length > 0 ? parts.join(", ") : "Current Location"

        const resolved: ReverseGeocodeResult = {
          locality,
          suburb,
          city: city ?? primaryName ?? null,
          district,
          state,
          country,
          displayName,
          source: "nominatim",
        }
        envCache.set(cacheKey, resolved, CACHE_TTL_SECONDS.locationSearch)
        return resolved
      }
    } catch {
      // Fall back to nearest known India registry location if Nominatim is unreachable
    }

    const nearest = findNearestIndiaRegistryLocation(latitude, longitude, 40)
    if (nearest) {
      const resolved: ReverseGeocodeResult = {
        locality: null,
        suburb: null,
        city: nearest.cityName,
        district: nearest.districtName ?? null,
        state: nearest.stateName ?? null,
        country: "India",
        displayName: `Near ${nearest.cityName}${nearest.stateName ? `, ${nearest.stateName}` : ""}`,
        source: "india_registry_nearest",
      }
      envCache.set(cacheKey, resolved, 60 * 60)
      return resolved
    }

    return {
      locality: null,
      suburb: null,
      city: null,
      district: null,
      state: null,
      country: null,
      displayName: "Current Location",
      source: "coordinates_fallback",
    }
  })

  return NextResponse.json({ ok: true, data: result, cached: false })
}
