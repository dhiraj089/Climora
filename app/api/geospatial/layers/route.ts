import { NextRequest, NextResponse } from "next/server"
import { getGeospatialLayers, getInterventionPlanningInputs } from "@/lib/geospatial"
import { resolveLocationFromParams } from "@/lib/environment/locations"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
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
        error: {
          code: "INVALID_LOCATION",
          message: resolved.error ?? "Invalid location parameters.",
        },
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    )
  }

  const layers = getGeospatialLayers(resolved.location)
  const interventionInputs = getInterventionPlanningInputs(resolved.location)

  return NextResponse.json(
    {
      ok: true,
      timestamp: new Date().toISOString(),
      data: layers,
      interventionPlanning: interventionInputs,
    },
    {
      status: 200,
      headers: { "Cache-Control": "public, max-age=300" },
    }
  )
}
