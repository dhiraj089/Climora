import { NextRequest, NextResponse } from "next/server"
import { getSpatialGrid } from "@/lib/geospatial"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const cityId = sp.get("cityId") ?? "thane"
  const limitRaw = sp.get("limit")
  const limit = limitRaw && Number.isInteger(Number(limitRaw)) ? Number(limitRaw) : 100

  const grid = getSpatialGrid(cityId, limit)

  return NextResponse.json(
    {
      ok: true,
      timestamp: new Date().toISOString(),
      data: grid,
    },
    {
      status: 200,
      headers: { "Cache-Control": "public, max-age=300" },
    }
  )
}
