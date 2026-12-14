/**
 * GET /api/recommendations?city=thane&persona=outdoor_worker
 * Environmental Recommendation Engine grounded strictly in authentic Phase 3
 * live weather, 48-hour forecast, air quality, and scientific heat stress.
 * Zero synthetic ML outputs are used for public safety guidance.
 */
import { NextResponse } from "next/server"
import {
  getAirQuality,
  getCurrentWeather,
  getWeatherForecast48h,
  resolveLocationFromParams,
} from "@/lib/environment"
import { buildEnvironmentalRecommendations } from "@/lib/recommendations"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const city = (searchParams.get("city") || "thane").trim()
  const persona = searchParams.get("persona")

  const resolved = resolveLocationFromParams({ cityId: city })
  const location = resolved.location
  if (!location) {
    return NextResponse.json(
      { status: "UNAVAILABLE", error: resolved.error || `Unable to resolve Indian location for '${city}'.` },
      { status: 404 }
    )
  }

  const [currentWeather, forecast48h, airQuality] = await Promise.all([
    getCurrentWeather(location).catch(() => null),
    getWeatherForecast48h(location).catch(() => null),
    getAirQuality(location).catch(() => null),
  ])

  const response = buildEnvironmentalRecommendations({
    location,
    persona,
    currentWeather,
    forecast48h,
    airQuality,
  })

  return NextResponse.json(response)
}
