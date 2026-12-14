/**
 * GET /api/predictions/flood?city=thane
 * Flood & Waterlogging Readiness endpoint.
 * Differentiates Heavy Rainfall Indicator (from authentic Phase 3 NWP forecast)
 * from Flood Susceptibility / Observed Waterlogging / Predicted Flood Probability
 * (all honestly reported as NOT_TRAINED / UNAVAILABLE until verified flood labels
 * and DEM/drainage/soil-moisture inputs are integrated).
 */
import { NextResponse } from "next/server"
import {
  getCurrentWeather,
  getWeatherForecast48h,
  resolveLocationFromParams,
} from "@/lib/environment"
import { evaluateFloodAndWaterloggingReadiness } from "@/lib/predictions"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const city = (searchParams.get("city") || "thane").trim()

  const resolved = resolveLocationFromParams({ cityId: city })
  const location = resolved.location
  if (!location) {
    return NextResponse.json(
      { status: "UNAVAILABLE", error: resolved.error || `Unable to resolve Indian location for '${city}'.` },
      { status: 404 }
    )
  }

  const [live, forecast] = await Promise.all([
    getCurrentWeather(location).catch(() => null),
    getWeatherForecast48h(location).catch(() => null),
  ])

  const curr = live?.ok ? live.data?.current ?? null : null
  const hourly = forecast?.ok ? forecast.data?.hourly ?? [] : []
  const rain24h =
    hourly.length > 0
      ? Math.round(hourly.slice(0, 24).reduce((acc, h) => acc + (h.precipitation ?? 0), 0) * 100) / 100
      : null
  const rain48h =
    hourly.length > 0
      ? Math.round(hourly.slice(0, 48).reduce((acc, h) => acc + (h.precipitation ?? 0), 0) * 100) / 100
      : null

  const response = evaluateFloodAndWaterloggingReadiness({
    cityId: location.historicalCityId,
    displayName: location.displayName,
    state: location.stateName,
    latitude: location.latitude,
    longitude: location.longitude,
    currentRainMmH: curr?.rain ?? curr?.precipitation ?? null,
    forecastRain24hMm: rain24h,
    forecastRain48hMm: rain48h,
    inputDataSources: [
      ...(curr ? ["Open-Meteo NWP current rainfall (MODEL_ESTIMATED)"] : []),
      ...(hourly.length > 0 ? ["Open-Meteo NWP 48-hour precipitation forecast (FORECAST)"] : []),
    ],
  })

  return NextResponse.json(response)
}
