import { NextRequest, NextResponse } from "next/server"
import {
  compareSatelliteIndices,
  getLatestValidSatelliteObservation,
  getMonthlySatelliteHistory,
  type SatelliteIndexVariable,
} from "@/lib/geospatial"
import { resolveLocationFromParams } from "@/lib/environment/locations"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const VARIABLE_ALIASES: Record<string, SatelliteIndexVariable[]> = {
  lst: ["lst_day_mean_c", "lst_night_mean_c"],
  lst_day: ["lst_day_mean_c"],
  lst_day_mean_c: ["lst_day_mean_c"],
  lst_night: ["lst_night_mean_c"],
  lst_night_mean_c: ["lst_night_mean_c"],
  ndvi: ["ndvi"],
  ndbi: ["ndbi"],
  ndwi: ["ndwi"],
  all: ["lst_day_mean_c", "lst_night_mean_c", "ndvi", "ndbi", "ndwi"],
}

function parseIntOrUndef(raw: string | null): number | undefined {
  if (!raw) return undefined
  const n = Number(raw)
  return Number.isInteger(n) ? n : undefined
}

function parseFloatOrUndef(raw: string | null): number | undefined {
  if (!raw) return undefined
  const n = Number(raw)
  return Number.isFinite(n) ? n : undefined
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const mode = (sp.get("mode") ?? "history").toLowerCase()

  if (!["latest", "history", "compare"].includes(mode)) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_MODE",
          message: "mode must be one of: latest, history, compare.",
        },
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    )
  }

  const cityId = sp.get("cityId") ?? undefined
  const cityIdsParam = sp.get("cityIds")
  const cityIds = cityIdsParam
    ? cityIdsParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined
  const state = sp.get("state") ?? undefined
  const lat = parseFloatOrUndef(sp.get("lat"))
  const lon = parseFloatOrUndef(sp.get("lon"))
  const startDate = sp.get("startDate") ?? undefined
  const endDate = sp.get("endDate") ?? undefined
  const year = parseIntOrUndef(sp.get("year"))
  const month = parseIntOrUndef(sp.get("month"))
  const limit = parseIntOrUndef(sp.get("limit"))
  const offset = parseIntOrUndef(sp.get("offset"))

  if (mode === "latest") {
    const resolved = resolveLocationFromParams({ cityId, lat, lon })
    if (!resolved.location) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "INVALID_LOCATION",
            message: resolved.error ?? "Invalid location parameters.",
          },
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      )
    }
    const latest = getLatestValidSatelliteObservation(resolved.location)
    return NextResponse.json(
      {
        ok: true,
        timestamp: new Date().toISOString(),
        location: resolved.location,
        data: latest,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    )
  }

  if (mode === "compare") {
    const comparison = compareSatelliteIndices({
      cityIds,
      startDate,
      endDate,
      year,
      month,
    })
    return NextResponse.json(
      {
        ok: true,
        timestamp: new Date().toISOString(),
        data: comparison,
      },
      { status: 200, headers: { "Cache-Control": "public, max-age=300" } }
    )
  }

  // mode === "history"
  const classificationRaw = (sp.get("classification") ?? "SYNTHETIC").toUpperCase()
  if (classificationRaw !== "SYNTHETIC" && classificationRaw !== "SATELLITE_DERIVED") {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_CLASSIFICATION",
          message: "classification must be SYNTHETIC or SATELLITE_DERIVED.",
        },
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    )
  }

  const varParam = (sp.get("variable") ?? sp.get("variables") ?? "all").toLowerCase()
  const variables: SatelliteIndexVariable[] = []
  for (const token of varParam.split(",").map((s) => s.trim()).filter(Boolean)) {
    const mapped = VARIABLE_ALIASES[token]
    if (mapped) {
      for (const v of mapped) {
        if (!variables.includes(v)) variables.push(v)
      }
    }
  }

  const history = getMonthlySatelliteHistory({
    cityId,
    cityIds,
    state,
    lat,
    lon,
    startDate,
    endDate,
    year,
    month,
    variables: variables.length > 0 ? variables : undefined,
    classification: classificationRaw,
    limit,
    offset,
  })

  return NextResponse.json(
    {
      ok: true,
      timestamp: new Date().toISOString(),
      data: history,
    },
    { status: 200, headers: { "Cache-Control": "public, max-age=300" } }
  )
}
