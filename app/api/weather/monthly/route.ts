import { NextRequest, NextResponse } from "next/server"
import { getMonthlyWeatherHistory } from "@/lib/weather/services"
import { parseWeatherSearchParams } from "@/lib/weather/query-parser"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    const parsed = parseWeatherSearchParams(request.nextUrl.searchParams)
    if (parsed.error) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }
    const data = getMonthlyWeatherHistory(parsed.filter)
    return NextResponse.json(data, { status: 200 })
  } catch (error) {
    console.error("API /api/weather/monthly error:", error)
    return NextResponse.json(
      { error: "Failed to query monthly weather history." },
      { status: 500 }
    )
  }
}
