/**
 * GET /api/predictions/cooling?city=thane&intervention=tree_planting
 * Urban Cooling Intervention Scenario Analysis endpoint.
 * Provides qualitative planning guidance and experimental model sensitivity,
 * clearly distinguishing statistical sensitivity from physical causation.
 */
import { NextResponse } from "next/server"
import { analyzeCoolingInterventionScenario } from "@/lib/predictions"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const city = (searchParams.get("city") || "thane").trim()
  const intervention = searchParams.get("intervention")

  const response = analyzeCoolingInterventionScenario({
    cityId: city,
    intervention,
  })

  return NextResponse.json(response)
}
