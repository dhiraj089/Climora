/**
 * GET /api/predictions/heat-stress?city=thane
 *   or /api/predictions/heat-stress?airTempC=36&rhPct=62&windKmh=10
 * Computes scientific human heat stress (NOAA Heat Index, Stull Wet-Bulb,
 * Steadman Apparent Temp; UTCI strictly UNAVAILABLE without genuine Tmrt).
 */
import { NextResponse } from "next/server"
import { getCurrentWeather, resolveLocationFromParams } from "@/lib/environment"
import { evaluateScientificHeatStress } from "@/lib/predictions"

function parseOptionalNumber(raw: string | null): number | null {
  if (raw === null || raw.trim() === "") return null
  const num = Number(raw)
  return Number.isFinite(num) ? num : null
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const manualTemp = parseOptionalNumber(searchParams.get("airTempC"))
  const manualRh = parseOptionalNumber(searchParams.get("rhPct"))
  const manualWindKmh = parseOptionalNumber(searchParams.get("windKmh"))
  const manualTmrt = parseOptionalNumber(searchParams.get("tmrtC"))

  if (manualTemp !== null || manualRh !== null) {
    const assessment = evaluateScientificHeatStress({
      displayName: searchParams.get("city") || "Manual Meteorological Input",
      airTempC: manualTemp,
      relativeHumidityPct: manualRh,
      windSpeed10mKmh: manualWindKmh,
      meanRadiantTempC: manualTmrt,
      inputDataSources: ["Direct query meteorological inputs"],
    })
    return NextResponse.json(assessment)
  }

  const city = searchParams.get("city") || "thane"
  const lat = parseOptionalNumber(searchParams.get("lat"))
  const lon = parseOptionalNumber(searchParams.get("lon"))

  const resolved = resolveLocationFromParams({
    cityId: lat !== null && lon !== null ? undefined : city,
    lat: lat ?? undefined,
    lon: lon ?? undefined,
  })
  const location = resolved.location

  if (!location) {
    return NextResponse.json(
      { status: "UNAVAILABLE", error: resolved.error || `Unable to resolve Indian location for '${city}'.` },
      { status: 404 }
    )
  }

  const live = await getCurrentWeather(location).catch(() => null)
  const curr = live?.ok ? live.data?.current ?? null : null
  const assessment = evaluateScientificHeatStress({
    cityId: location.historicalCityId,
    displayName: location.displayName,
    state: location.stateName,
    latitude: location.latitude,
    longitude: location.longitude,
    airTempC: curr?.temperature2m ?? null,
    relativeHumidityPct: curr?.relativeHumidity2m ?? null,
    windSpeed10mKmh: curr?.windSpeed10m ?? null,
    nwpApparentTempC: curr?.apparentTemperature ?? null,
    inputDataSources: curr
      ? ["Open-Meteo NWP current weather (MODEL_ESTIMATED)"]
      : ["Open-Meteo NWP current weather (UNAVAILABLE)"],
    targetPeriod: curr?.time ?? "current",
  })

  return NextResponse.json(assessment)
}
