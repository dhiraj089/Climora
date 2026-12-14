import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/environment/cache"
import { getEnvironmentalIntelligenceMapData } from "@/lib/environment/heat-map-service"
import type {
  EnvironmentalMapLayer,
  HeatMapTimeMode,
  HeatSubVariable,
} from "@/lib/environment/heat-map-types"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const VALID_LAYERS = new Set<EnvironmentalMapLayer>([
  "heat",
  "vegetation",
  "built_up",
  "rainfall",
  "aqi",
  "waterlogging",
])

const VALID_TIME_MODES = new Set<HeatMapTimeMode>([
  "live",
  "yesterday",
  "last7d",
  "last30d",
  "historical",
])

function getClientKey(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  return `heat-map:${fwd || "local"}`
}

export async function GET(request: NextRequest) {
  const rl = checkRateLimit(getClientKey(request), 90, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many Environmental Intelligence Map requests. Please retry shortly.",
          retryAfterSeconds: rl.retryAfterSeconds,
        },
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds), "Cache-Control": "no-store" },
      }
    )
  }

  try {
    const sp = request.nextUrl.searchParams
    const rawLayer = sp.get("layer") as EnvironmentalMapLayer | null
    const layer: EnvironmentalMapLayer =
      rawLayer && VALID_LAYERS.has(rawLayer) ? rawLayer : "heat"

    const rawHeatSub = sp.get("heatSub") as HeatSubVariable | null
    const heatSubVariable: HeatSubVariable =
      rawHeatSub === "lst" ? "lst" : "air_temp"

    const rawTime = sp.get("timeMode") as HeatMapTimeMode | null
    const timeMode: HeatMapTimeMode =
      rawTime && VALID_TIME_MODES.has(rawTime) ? rawTime : "live"

    const state = sp.get("state") || null
    const cityId = sp.get("cityId") || null
    const locality = sp.get("locality") || null
    const customName = sp.get("name") || null

    const latRaw = sp.get("lat")
    const lonRaw = sp.get("lon")
    const lat = latRaw !== null && latRaw !== "" ? Number(latRaw) : null
    const lon = lonRaw !== null && lonRaw !== "" ? Number(lonRaw) : null

    const yearRaw = sp.get("year")
    const year = yearRaw ? Number(yearRaw) : 2025

    const monthRaw = sp.get("month")
    const month = monthRaw !== null && monthRaw !== "" ? Number(monthRaw) : undefined

    const syntheticDemoMode = sp.get("demo") === "true"
    const fiveYearTrend = sp.get("trend") !== "false"

    const payload = await getEnvironmentalIntelligenceMapData({
      state,
      cityId,
      locality,
      lat: lat !== null && Number.isFinite(lat) ? lat : null,
      lon: lon !== null && Number.isFinite(lon) ? lon : null,
      customName,
      layer,
      heatSubVariable,
      timeMode,
      year: Number.isFinite(year) ? year : 2025,
      month: month !== undefined && Number.isFinite(month) ? month : undefined,
      syntheticDemoMode,
      fiveYearTrend,
    })

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control":
          timeMode === "historical"
            ? "public, s-maxage=3600, stale-while-revalidate=600"
            : "public, s-maxage=180, stale-while-revalidate=120",
      },
    })
  } catch (err) {
    console.error("[/api/environment/heat-map] error:", err)
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "HEAT_MAP_SERVICE_ERROR",
          message: err instanceof Error ? err.message : "Failed to load Environmental Intelligence Map data.",
        },
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    )
  }
}
