import { NextRequest, NextResponse } from "next/server"
import { getTrendByGroup } from "@/lib/weather/services"
import { parseWeatherSearchParams } from "@/lib/weather/query-parser"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    const parsed = parseWeatherSearchParams(request.nextUrl.searchParams)
    if (parsed.error) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }
    const metric = parsed.metric ?? "temperature"
    const granularity = parsed.granularity === "annual" ? "annual" : "monthly"
    const data = getTrendByGroup(metric, { ...parsed.filter, granularity })
    return NextResponse.json(data, { status: 200 })
  } catch (error) {
    console.error("API /api/weather/trends error:", error)
    return NextResponse.json(
      { error: "Failed to query environmental trends." },
      { status: 500 }
    )
  }
}
