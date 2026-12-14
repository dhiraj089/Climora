import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/environment/cache"
import { resolveLocationFromParams } from "@/lib/environment/locations"
import { getSafeHoursForecast } from "@/lib/environment/safe-hours"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const fwd = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  const rl = checkRateLimit(`safe-hours:${fwd || "local"}`, 60, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Rate limit exceeded for Safe Hours forecast endpoint.",
          httpStatus: 429,
          retryable: true,
        },
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    )
  }

  const sp = request.nextUrl.searchParams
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
        data: null,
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
  const result = await getSafeHoursForecast(resolved.location, { bypassCache })

  if (resolved.warning) {
    result.payload.provenance.limitations = [
      resolved.warning,
      ...result.payload.provenance.limitations,
    ]
  }

  return NextResponse.json(
    {
      ok: result.ok,
      data: result.payload,
      error: result.error
        ? {
            code: "FORECAST_UNAVAILABLE",
            message: result.error,
            retryable: true,
          }
        : null,
    },
    {
      status: result.ok ? 200 : 503,
      headers: {
        "Cache-Control": bypassCache ? "no-store" : "public, max-age=180, stale-while-revalidate=300",
      },
    }
  )
}
