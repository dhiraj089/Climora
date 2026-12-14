import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/environment/cache"
import {
  getRainfallArchiveOnly,
  getRainfallOverview,
  type RainfallScope,
} from "@/lib/environment/rainfall"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const fwd = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  const rl = checkRateLimit(`rainfall:${fwd || "local"}`, 120, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Rate limit exceeded for RainFlow rainfall endpoint.",
          httpStatus: 429,
          retryable: true,
        },
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    )
  }

  try {
    const sp = request.nextUrl.searchParams
    const mode = (sp.get("mode") ?? "live").toLowerCase()

    if (mode === "archive") {
      const archiveData = await getRainfallArchiveOnly({
        state: sp.get("state"),
        cityId: sp.get("cityId"),
        name: sp.get("name"),
      })
      return NextResponse.json(
        { ok: true, data: archiveData },
        {
          status: 200,
          headers: {
            "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=7200",
          },
        }
      )
    }

    const rawScope = (sp.get("scope") ?? "locality").toLowerCase()
    const scope: RainfallScope =
      rawScope === "state" || rawScope === "city" || rawScope === "locality"
        ? rawScope
        : "national"

    const data = await getRainfallOverview({
      scope,
      state: sp.get("state"),
      cityId: sp.get("cityId"),
      localityId: sp.get("localityId"),
      locality: sp.get("locality"),
      lat: sp.get("lat"),
      lon: sp.get("lon"),
      name: sp.get("name"),
      bypassCache: sp.get("refresh") === "true",
      includeArchive: sp.get("includeArchive") !== "false",
    })

    return NextResponse.json(
      { ok: true, data },
      {
        status: 200,
        headers: {
          "Cache-Control":
            sp.get("refresh") === "true"
              ? "no-store"
              : "public, s-maxage=180, stale-while-revalidate=300",
        },
      }
    )
  } catch (error) {
    console.error("API /api/environment/rainfall error:", error)
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RAINFALL_SERVICE_ERROR",
          message: "Failed to load live rainfall intelligence.",
        },
      },
      { status: 500 }
    )
  }
}
