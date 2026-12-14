import { NextRequest, NextResponse } from "next/server"
import { getAnnualEnvironmentalSummaries } from "@/lib/weather/services"
import { parseWeatherSearchParams } from "@/lib/weather/query-parser"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    const parsed = parseWeatherSearchParams(request.nextUrl.searchParams)
    if (parsed.error) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }
    const data = getAnnualEnvironmentalSummaries(parsed.filter)
    return NextResponse.json(data, { status: 200 })
  } catch (error) {
    console.error("API /api/weather/annual error:", error)
    return NextResponse.json(
      { error: "Failed to query annual environmental summaries." },
      { status: 500 }
    )
  }
}
