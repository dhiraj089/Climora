import { NextRequest, NextResponse } from "next/server"
import { buildCacheControlHeader } from "@/lib/environment/cache"
import { getRiskHorizonPayload } from "@/lib/environment/risk-horizon"
import type { HistoricalSourceMode, RiskHorizonScope, RiskSeason } from "@/lib/environment/risk-horizon-types"

export const dynamic = "force-dynamic"

function parseNum(val: string | null, min: number, max: number): number | null {
  if (!val) return null
  const n = Number(val)
  if (!Number.isFinite(n) || n < min || n > max) return null
  return n
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams

    const scopeRaw = sp.get("scope")
    const scope: RiskHorizonScope = scopeRaw === "live" ? "live" : "india"

    const monthRaw = parseNum(sp.get("month"), 1, 12)
    const month = monthRaw !== null ? Math.round(monthRaw) : undefined

    const seasonRaw = sp.get("season")
    const validSeasons: RiskSeason[] = ["winter", "summer", "monsoon", "post_monsoon"]
    const season = validSeasons.includes(seasonRaw as RiskSeason)
      ? (seasonRaw as RiskSeason)
      : undefined

    const histRaw = sp.get("historicalSource")
    const historicalSource: HistoricalSourceMode | undefined =
      histRaw === "era5_reanalysis"
        ? "era5_reanalysis"
        : histRaw === "synthetic_archive"
        ? "synthetic_archive"
        : undefined

    const userLat = parseNum(sp.get("userLat"), -90, 90)
    const userLon = parseNum(sp.get("userLon"), -180, 180)
    const userAccuracy = parseNum(sp.get("userAccuracy"), 0, 1000000)
    const isDeviceLocation = sp.get("isDeviceLocation") === "1"

    const exploreLat = parseNum(sp.get("exploreLat"), -90, 90)
    const exploreLon = parseNum(sp.get("exploreLon"), -180, 180)
    const forceRefresh = sp.get("refresh") === "1"

    const payload = await getRiskHorizonPayload({
      scope,
      month,
      season,
      historicalSource,
      userLat,
      userLon,
      userName: sp.get("userName"),
      userCity: sp.get("userCity"),
      userState: sp.get("userState"),
      userAccuracy,
      isDeviceLocation,
      exploreLat,
      exploreLon,
      exploreName: sp.get("exploreName"),
      exploreCity: sp.get("exploreCity"),
      exploreState: sp.get("exploreState"),
      forceRefresh,
    })

    return NextResponse.json(
      { ok: true, data: payload },
      {
        status: 200,
        headers: {
          "Cache-Control": forceRefresh
            ? "no-store"
            : buildCacheControlHeader(300, 900),
        },
      }
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to compute Risk Horizon intelligence."
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RISK_HORIZON_ENGINE_ERROR",
          message,
        },
      },
      { status: 500 }
    )
  }
}
