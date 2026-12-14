import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/environment/cache"
import {
  buildInterventionPlanResponse,
  normalizeUserProfile,
} from "@/lib/environment/intervention-plan"
import { resolveLocationFromParams } from "@/lib/environment/locations"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function getClientKey(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  return `intervention-plan:${fwd || "local"}`
}

export async function GET(request: NextRequest) {
  const rl = checkRateLimit(getClientKey(request), 60, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many Intervention Plan requests. Please retry shortly.",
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
  const lat = sp.get("lat")
  const lon = sp.get("lon")
  const cityId = sp.get("cityId")
  const name = sp.get("name")
  const state = sp.get("state")
  const modeParam = sp.get("mode")
  const profile = normalizeUserProfile(sp.get("profile"))
  const refresh = sp.get("refresh") === "1" || sp.get("refresh") === "true"
  const includeHistorical = sp.get("historical") !== "0"

  const resolved = resolveLocationFromParams({
    cityId,
    lat,
    lon,
    name,
    state,
  })

  if (!resolved.location) {
    return NextResponse.json(
      {
        ok: false,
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

  const locationMode =
    modeParam === "device_gps" ? "device_gps" : "selected_location"

  try {
    const payload = await buildInterventionPlanResponse({
      location: resolved.location,
      locationMode,
      profile,
      bypassCache: refresh,
      includeHistorical,
    })

    return NextResponse.json(
      { ok: true, data: payload },
      {
        status: 200,
        headers: {
          "Cache-Control": refresh ? "no-store" : "private, max-age=120",
        },
      }
    )
  } catch (err) {
    console.error("[intervention-plan] error:", err)
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INTERVENTION_PLAN_ERROR",
          message:
            err instanceof Error
              ? err.message
              : "Unable to generate intervention plan right now.",
          httpStatus: 503,
          retryable: true,
        },
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    )
  }
}
