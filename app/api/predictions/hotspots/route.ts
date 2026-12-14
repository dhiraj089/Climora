/**
 * GET /api/predictions/hotspots?city=thane
 * Urban Heat Hotspot Analysis endpoint with strict distinction between
 * absolute LST, SUHI anomaly, ambient 2m air temperature, and human heat stress.
 */
import { NextResponse } from "next/server"
import { getCurrentWeather, resolveLocationFromParams } from "@/lib/environment"
import { analyzeUrbanHeatHotspot } from "@/lib/predictions"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const city = (searchParams.get("city") || "thane").trim()

  const resolved = resolveLocationFromParams({ cityId: city })
  const location = resolved.location
  const live = location ? await getCurrentWeather(location).catch(() => null) : null
  const curr = live?.ok ? live.data?.current ?? null : null

  const result = analyzeUrbanHeatHotspot({
    cityId: location?.historicalCityId ?? city.toLowerCase(),
    liveAirTempC: curr?.temperature2m ?? null,
    liveHeatStressCategory: live?.data?.heatStress.environmentalHeatRisk.level ?? null,
  })

  return NextResponse.json(result)
}
