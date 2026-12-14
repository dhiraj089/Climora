import { NextResponse } from "next/server"
import { getSatelliteAvailability, getMlFeatureJoinContract } from "@/lib/geospatial"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  const availability = getSatelliteAvailability()
  const mlContract = getMlFeatureJoinContract()

  return NextResponse.json(
    {
      ok: true,
      timestamp: new Date().toISOString(),
      data: availability,
      mlReadiness: mlContract
        ? {
            schemaVersion: mlContract.schemaVersion,
            trainingStatus: mlContract.trainingStatus,
            targetPhase: mlContract.targetPhase,
          }
        : null,
    },
    {
      status: 200,
      headers: { "Cache-Control": "public, max-age=300" },
    }
  )
}
