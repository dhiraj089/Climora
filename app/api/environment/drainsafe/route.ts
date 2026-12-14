import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/environment/cache"
import { getDrainSafePayload } from "@/lib/environment/drainsafe"
import { validateCoordinates } from "@/lib/environment/validation"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const fwd = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  const rl = checkRateLimit(`drainsafe:${fwd || "local"}`, 90, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Rate limit exceeded for DrainSafe endpoint.",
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
  const check = validateCoordinates(sp.get("lat"), sp.get("lon"))
  if (!check.valid || !check.value) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_COORDINATES",
          message: check.error ?? "Valid latitude and longitude are required.",
          httpStatus: 400,
          retryable: false,
        },
      },
      { status: 400 }
    )
  }

  try {
    const displayName = sp.get("name")?.trim() || "Selected Location"
    const city = sp.get("city")?.trim() || null
    const state = sp.get("state")?.trim() || null

    const data = await getDrainSafePayload({
      latitude: check.value.latitude,
      longitude: check.value.longitude,
      displayName,
      city,
      state,
    })

    return NextResponse.json(
      { ok: true, data },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    )
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "DRAINSAFE_FETCH_ERROR",
          message: err instanceof Error ? err.message : "Failed to load DrainSafe intelligence.",
          httpStatus: 500,
          retryable: true,
        },
      },
      { status: 500 }
    )
  }
}
