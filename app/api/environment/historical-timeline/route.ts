import { NextRequest, NextResponse } from "next/server"
import { resolveLocationFromParams } from "@/lib/environment/locations"
import {
  buildHistoricalCsvExport,
  getHistoricalClimateTimeline,
  getHistoricalDailyMonthSlice,
} from "@/lib/environment/historical-timeline"
import {
  HISTORICAL_ARCHIVE_YEARS,
  type HistoricalArchiveYear,
} from "@/lib/environment/historical-timeline-types"
import { ProviderHttpError } from "@/lib/environment/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function parseArchiveYear(raw: string | null): HistoricalArchiveYear {
  const n = Number(raw)
  if (HISTORICAL_ARCHIVE_YEARS.includes(n as HistoricalArchiveYear)) {
    return n as HistoricalArchiveYear
  }
  return 2025
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const mode = (sp.get("mode") ?? "timeline").toLowerCase()
  const year = parseArchiveYear(sp.get("year"))

  const resolved = resolveLocationFromParams({
    cityId: sp.get("cityId"),
    lat: sp.get("lat"),
    lon: sp.get("lon"),
    name: sp.get("name"),
    state: sp.get("state"),
  })

  if (!resolved.location) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_LOCATION",
          message: resolved.error ?? "Invalid location parameters.",
        },
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    )
  }

  try {
    if (mode === "daily") {
      const monthRaw = Number(sp.get("month"))
      if (!Number.isInteger(monthRaw) || monthRaw < 1 || monthRaw > 12) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: "INVALID_MONTH",
              message: "month must be an integer between 1 and 12.",
            },
          },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        )
      }

      const slice = await getHistoricalDailyMonthSlice({
        location: resolved.location,
        year,
        month: monthRaw,
      })

      return NextResponse.json(slice, {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      })
    }

    if (mode === "export") {
      const scopeRaw = (sp.get("scope") ?? "year_monthly").toLowerCase()
      const validScopes = new Set([
        "year_monthly",
        "five_year_monthly",
        "month_daily",
        "year_daily",
      ])
      if (!validScopes.has(scopeRaw)) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: "INVALID_EXPORT_SCOPE",
              message: "Invalid export scope.",
            },
          },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        )
      }

      const monthParam = sp.get("month") ? Number(sp.get("month")) : undefined
      const { filename, csv } = await buildHistoricalCsvExport({
        location: resolved.location,
        scope: scopeRaw as "year_monthly" | "five_year_monthly" | "month_daily" | "year_daily",
        year,
        month:
          monthParam && Number.isInteger(monthParam) && monthParam >= 1 && monthParam <= 12
            ? monthParam
            : undefined,
      })

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      })
    }

    const payload = await getHistoricalClimateTimeline({
      location: resolved.location,
      year,
    })

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    })
  } catch (err) {
    const isProviderErr = err instanceof ProviderHttpError
    const status = isProviderErr && err.httpStatus ? err.httpStatus : 503
    return NextResponse.json(
      {
        ok: false,
        location: resolved.location,
        error: {
          code: isProviderErr ? err.code : "HISTORICAL_DATA_UNAVAILABLE",
          message:
            err instanceof Error
              ? err.message
              : "Historical climate data could not be retrieved for this location.",
          retryable: isProviderErr ? err.retryable : true,
        },
      },
      { status, headers: { "Cache-Control": "no-store" } }
    )
  }
}
