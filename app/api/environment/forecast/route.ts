import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/environment/cache"
import { getWeatherForecast48h } from "@/lib/environment/forecast"
import { resolveLocationFromParams } from "@/lib/environment/locations"
import { PROVIDERS } from "@/lib/environment/provenance"
import { validateForecastHours } from "@/lib/environment/validation"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const fwd = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  const rl = checkRateLimit(`forecast:${fwd || "local"}`, 60, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Rate limit exceeded for forecast endpoint.",
          httpStatus: 429,
          retryable: true,
        },
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds), "Cache-Control": "no-store" } }
    )
  }

  const sp = request.nextUrl.searchParams
  const hoursCheck = validateForecastHours(sp.get("hours"), 48)
  if (!hoursCheck.valid || hoursCheck.value === undefined) {
    return NextResponse.json(
      {
        ok: false,
        location: null,
        coordinates: null,
        provider: PROVIDERS.OPEN_METEO_FORECAST,
        dataClassification: "UNAVAILABLE",
        modelTimestamp: null,
        timezone: "Asia/Kolkata",
        fetchTimestamp: new Date().toISOString(),
        units: {},
        data: null,
        freshness: "UNAVAILABLE",
        spatialResolution: "N/A",
        limitations: [],
        error: {
          code: "INVALID_HOURS",
          message: hoursCheck.error ?? "Invalid hours parameter.",
          httpStatus: 400,
          retryable: false,
        },
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    )
  }

  const resolved = resolveLocationFromParams({
    cityId: sp.get("cityId"),
    lat: sp.get("lat"),
    lon: sp.get("lon"),
    name: sp.get("name"),
    state: sp.get("state"),
    elevation: sp.get("elevation"),
    locationId: sp.get("locationId"),
  })

  if (!resolved.location) {
    return NextResponse.json(
      {
        ok: false,
        location: null,
        coordinates: null,
        provider: PROVIDERS.OPEN_METEO_FORECAST,
        dataClassification: "UNAVAILABLE",
        modelTimestamp: null,
        timezone: "Asia/Kolkata",
        fetchTimestamp: new Date().toISOString(),
        units: {},
        data: null,
        freshness: "UNAVAILABLE",
        spatialResolution: "N/A",
        limitations: [],
        error: {
          code: "INVALID_LOCATION",
          message: resolved.error ?? "Invalid location parameters.",
          httpStatus: 400,
          retryable: false,
        },
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    )
  }

  const bypassCache = sp.get("refresh") === "true"
  const result = await getWeatherForecast48h(resolved.location, hoursCheck.value, { bypassCache })
  if (resolved.warning) {
    result.limitations = [resolved.warning, ...result.limitations]
  }

  const status = result.ok ? 200 : (result.error?.httpStatus ?? 503)
  return NextResponse.json(result, {
    status,
    headers: { "Cache-Control": result.cache.cacheControlHeader },
  })
}
