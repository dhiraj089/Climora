import { NextResponse } from "next/server"
import { getDatasetOverview } from "@/lib/weather/services"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const data = getDatasetOverview()
    return NextResponse.json(data, { status: 200 })
  } catch (error) {
    console.error("API /api/weather/overview error:", error)
    return NextResponse.json(
      { error: "Failed to load centralized weather dataset overview." },
      { status: 500 }
    )
  }
}
