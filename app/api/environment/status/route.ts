import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/environment/cache"
import { getLiveDataStatus } from "@/lib/environment/status"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const fwd = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  const rl = checkRateLimit(`status:${fwd || "local"}`, 30, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Rate limit exceeded for data-source status endpoint.",
          httpStatus: 429,
          retryable: true,
        },
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds), "Cache-Control": "no-store" } }
    )
  }

  const probeLive = request.nextUrl.searchParams.get("probe") === "true"
  const payload = await getLiveDataStatus({ probeLive })

  return NextResponse.json(
    {
      ok: true,
      ...payload,
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  )
}
