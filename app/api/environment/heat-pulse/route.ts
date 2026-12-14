import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/environment/cache"
import { getHeatPulseOverview, type HeatPulseScope } from "@/lib/environment/heat-pulse"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const fwd = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  const rl = checkRateLimit(`heat-pulse:${fwd || "local"}`, 120, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Rate limit exceeded for Heat Pulse overview endpoint.",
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

  const sp = request.nextUrl.searchParams
  const rawScope = (sp.get("scope") ?? "national").toLowerCase()
  const scope: HeatPulseScope =
    rawScope === "state" || rawScope === "city" || rawScope === "coordinates"
      ? rawScope
      : "national"

  const payload = await getHeatPulseOverview({
    scope,
    state: sp.get("state"),
    cityId: sp.get("cityId"),
    lat: sp.get("lat"),
    lon: sp.get("lon"),
    name: sp.get("name"),
    bypassCache: sp.get("refresh") === "true",
  })

  return NextResponse.json(
    {
      ok: payload.serviceStatus.state !== "UNAVAILABLE",
      data: payload,
    },
    {
      status: 200,
      headers: {
        "Cache-Control":
          sp.get("refresh") === "true"
            ? "no-store"
            : "public, s-maxage=300, stale-while-revalidate=600",
      },
    }
  )
}
