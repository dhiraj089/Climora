import { NextRequest, NextResponse } from "next/server"
import { compareCities } from "@/lib/weather/services"
import { parseWeatherSearchParams } from "@/lib/weather/query-parser"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    const parsed = parseWeatherSearchParams(request.nextUrl.searchParams)
    if (parsed.error) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }
    const data = compareCities(parsed.filter)
    return NextResponse.json(data, { status: 200 })
  } catch (error) {
    console.error("API /api/weather/compare error:", error)
    return NextResponse.json(
      { error: "Failed to compare cities." },
      { status: 500 }
    )
  }
}
