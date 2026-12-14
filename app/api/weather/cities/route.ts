import { NextRequest, NextResponse } from "next/server"
import { getAvailableCities } from "@/lib/weather/services"
import { parseWeatherSearchParams } from "@/lib/weather/query-parser"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    const parsed = parseWeatherSearchParams(request.nextUrl.searchParams)
    if (parsed.error) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }
    const data = getAvailableCities({
      cityId: parsed.filter.cityId,
      cityIds: parsed.filter.cityIds,
      state: parsed.filter.state,
    })
    return NextResponse.json(data, { status: 200 })
  } catch (error) {
    console.error("API /api/weather/cities error:", error)
    return NextResponse.json(
      { error: "Failed to query available cities." },
      { status: 500 }
    )
  }
}
