import { NextRequest, NextResponse } from "next/server"
import { getHistoricalEnvironmentData } from "@/lib/environment/historical"
import { resolveLocationFromParams } from "@/lib/environment/locations"
import { PROVIDERS } from "@/lib/environment/provenance"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const granularityRaw = (sp.get("granularity") ?? "monthly").toLowerCase()
  if (!["monthly", "daily", "annual"].includes(granularityRaw)) {
    return NextResponse.json(
      {
        ok: false,
        location: null,
        coordinates: null,
        provider: PROVIDERS.HISTORICAL_SYNTHETIC,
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
          code: "INVALID_GRANULARITY",
          message: "granularity must be one of: monthly, daily, annual.",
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
  })

  if (!resolved.location) {
    return NextResponse.json(
      {
        ok: false,
        location: null,
        coordinates: null,
        provider: PROVIDERS.HISTORICAL_SYNTHETIC,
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

  const parseIntParam = (key: string): number | undefined => {
    const val = sp.get(key)
    if (!val) return undefined
    const n = Number(val)
    return Number.isInteger(n) ? n : undefined
  }

  const result = getHistoricalEnvironmentData({
    location: resolved.location,
    granularity: granularityRaw as "monthly" | "daily" | "annual",
    year: parseIntParam("year"),
    month: parseIntParam("month"),
    startDate: sp.get("startDate") ?? undefined,
    endDate: sp.get("endDate") ?? undefined,
    limit: parseIntParam("limit"),
    offset: parseIntParam("offset"),
  })

  const status = result.ok ? 200 : (result.error?.httpStatus ?? 404)
  return NextResponse.json(result, {
    status,
    headers: { "Cache-Control": result.cache.cacheControlHeader },
  })
}
