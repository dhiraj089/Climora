/**
 * Climora Assistant — Secure Server-Side API Route (`/api/chat`).
 *
 * GET  /api/chat -> Non-sensitive health & AI configuration status (never exposes secrets)
 * POST /api/chat -> Grounded environmental intelligence via Gemini + verified fallback
 */

import { NextRequest, NextResponse } from "next/server"
import { gatherEnvironmentalGrounding } from "@/lib/assistant/data-grounding"
import { buildVerifiedDataSummaryFallback } from "@/lib/assistant/fallback-responder"
import {
  generateGroundedGeminiReply,
  isGeminiConfigured,
} from "@/lib/assistant/gemini-service"
import {
  parseAssistantIntent,
  resolveAssistantLocation,
} from "@/lib/assistant/intent-and-location"
import type {
  AssistantApiResponse,
  AssistantHealthStatus,
  AssistantHistoryItem,
  AssistantRequestBody,
} from "@/lib/assistant/types"
import { checkRateLimit } from "@/lib/environment/cache"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MAX_BODY_BYTES = 32_768
const MAX_MESSAGE_LENGTH = 1000
const MAX_HISTORY_ITEMS = 8
const RATE_LIMIT_PER_MINUTE = 18
const RATE_LIMIT_DAILY_PER_IP = 150
const MAX_CONCURRENT_REQUESTS = 20

let activeRequests = 0

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) {
    return forwarded.split(",")[0].trim()
  }
  const realIp = request.headers.get("x-real-ip")
  if (realIp) return realIp.trim()
  return "anonymous-client"
}

export async function GET(): Promise<NextResponse<AssistantHealthStatus>> {
  const aiConfigured = isGeminiConfigured()
  return NextResponse.json(
    {
      ok: true,
      aiConfigured,
      statusMode: aiConfigured ? "ai_available" : "data_available",
      dataServicesReady: true,
      checkedAt: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  )
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)

  // 1. Rate limiting (per-minute + daily per-IP guard)
  const minuteLimit = checkRateLimit(`assistant:min:${ip}`, RATE_LIMIT_PER_MINUTE, 60_000)
  if (!minuteLimit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        mode: "error",
        reply:
          "You are sending requests too quickly. Please wait a moment and try again.",
        errorCode: "RATE_LIMITED",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(minuteLimit.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    )
  }

  const dailyLimit = checkRateLimit(
    `assistant:day:${ip}`,
    RATE_LIMIT_DAILY_PER_IP,
    24 * 60 * 60 * 1000
  )
  if (!dailyLimit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        mode: "error",
        reply:
          "Daily assistant request limit reached. You can still view live weather and environmental data across all Climora sections.",
        errorCode: "DAILY_LIMIT_EXCEEDED",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(dailyLimit.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    )
  }

  // 2. Concurrent request protection
  if (activeRequests >= MAX_CONCURRENT_REQUESTS) {
    return NextResponse.json(
      {
        ok: false,
        mode: "error",
        reply:
          "The assistant is handling high traffic right now. Please try again in a few seconds.",
        errorCode: "SERVER_BUSY",
      },
      { status: 503 }
    )
  }

  activeRequests += 1
  try {
    // 3. Request size & JSON validation
    const contentLengthHeader = request.headers.get("content-length")
    if (contentLengthHeader && Number(contentLengthHeader) > MAX_BODY_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          mode: "error",
          reply: "Your request is too large. Please keep your question concise.",
          errorCode: "PAYLOAD_TOO_LARGE",
        },
        { status: 413 }
      )
    }

    let body: AssistantRequestBody
    try {
      const rawText = await request.text()
      if (rawText.length > MAX_BODY_BYTES) {
        return NextResponse.json(
          {
            ok: false,
            mode: "error",
            reply: "Your request is too large. Please keep your question concise.",
            errorCode: "PAYLOAD_TOO_LARGE",
          },
          { status: 413 }
        )
      }
      body = JSON.parse(rawText) as AssistantRequestBody
    } catch {
      return NextResponse.json(
        {
          ok: false,
          mode: "error",
          reply: "Invalid request format. Please try sending your message again.",
          errorCode: "INVALID_JSON",
        },
        { status: 400 }
      )
    }

    const rawMessage = typeof body?.message === "string" ? body.message.trim() : ""
    if (!rawMessage) {
      return NextResponse.json(
        {
          ok: false,
          mode: "error",
          reply: "Please enter a weather or environmental question.",
          errorCode: "EMPTY_MESSAGE",
        },
        { status: 400 }
      )
    }
    if (rawMessage.length > MAX_MESSAGE_LENGTH) {
      return NextResponse.json(
        {
          ok: false,
          mode: "error",
          reply: `Please keep your message under ${MAX_MESSAGE_LENGTH} characters.`,
          errorCode: "MESSAGE_TOO_LONG",
        },
        { status: 400 }
      )
    }

    const sanitizedHistory: AssistantHistoryItem[] = Array.isArray(body.history)
      ? body.history
          .filter(
            (m): m is AssistantHistoryItem =>
              Boolean(m) &&
              (m.role === "user" || m.role === "assistant") &&
              typeof m.content === "string" &&
              m.content.trim().length > 0
          )
          .slice(-MAX_HISTORY_ITEMS)
          .map((m) => ({
            role: m.role,
            content: m.content.trim().slice(0, 800),
          }))
      : []

    // 4. Intent detection & language resolution
    const intent = parseAssistantIntent(rawMessage, body.language)

    // 5. Resolve authoritative location
    const { envLocation, resolved } = await resolveAssistantLocation({
      message: rawMessage,
      intent,
      userLocation: body.location ?? null,
      conversationLocation: body.conversationLocation ?? null,
    })

    // 6. Short-circuit prompt injection safely without calling external APIs unnecessarily
    if (intent.isSuspiciousPromptInjection) {
      const safeGrounding = {
        location: resolved,
        fetchedAtIst: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        fetchedAtIso: new Date().toISOString(),
        context: {},
        cards: [],
        sources: [],
        sectionLinks: [],
        warnings: [],
      }
      const reply = buildVerifiedDataSummaryFallback({
        grounding: safeGrounding,
        language: intent.language,
        isPromptInjection: true,
      })
      const payload: AssistantApiResponse = {
        ok: true,
        mode: "data_summary_fallback",
        reply,
        language: intent.language,
        resolvedLocation: resolved,
        cards: [],
        sources: [],
        sectionLinks: [],
        modelUsed: null,
        generatedAt: new Date().toISOString(),
        notice: null,
      }
      return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } })
    }

    // 7. Selective server-side environmental data retrieval
    const grounding = await gatherEnvironmentalGrounding({
      envLocation,
      resolvedLocation: resolved,
      intent,
    })

    // 8. Attempt Gemini response generation grounded in retrieved data
    const geminiResult = await generateGroundedGeminiReply({
      message: rawMessage,
      history: sanitizedHistory,
      grounding,
      language: intent.language,
      abortSignal: request.signal,
    })

    if (geminiResult.ok && geminiResult.text) {
      const payload: AssistantApiResponse = {
        ok: true,
        mode: "gemini_grounded",
        reply: geminiResult.text,
        language: intent.language,
        resolvedLocation: resolved,
        cards: grounding.cards,
        sources: grounding.sources,
        sectionLinks: grounding.sectionLinks,
        modelUsed: geminiResult.modelUsed,
        generatedAt: new Date().toISOString(),
        notice: null,
      }
      return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } })
    }

    // 9. Graceful verified Climora Data Summary fallback (never exposes API keys or dev setup errors!)
    const fallbackText = buildVerifiedDataSummaryFallback({
      grounding,
      language: intent.language,
    })

    const userFriendlyNotice =
      geminiResult.errorCode === "QUOTA_EXCEEDED" || geminiResult.errorCode === "RATE_LIMITED"
        ? "AI capacity is temporarily busy. Showing verified Climora Data Summary."
        : "The AI assistant is temporarily unavailable. Showing verified Climora Data Summary."

    const fallbackPayload: AssistantApiResponse = {
      ok: true,
      mode: "data_summary_fallback",
      reply: fallbackText,
      language: intent.language,
      resolvedLocation: resolved,
      cards: grounding.cards,
      sources: grounding.sources,
      sectionLinks: grounding.sectionLinks,
      modelUsed: null,
      generatedAt: new Date().toISOString(),
      notice: userFriendlyNotice,
      errorCode: geminiResult.errorCode,
    }

    return NextResponse.json(fallbackPayload, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (err) {
    console.error(
      "[Climora Assistant] Unhandled error:",
      err instanceof Error ? err.message : "unknown"
    )
    return NextResponse.json(
      {
        ok: false,
        mode: "error",
        reply:
          "The AI assistant is temporarily unavailable. You can still view your local weather and environmental information across Climora.",
        errorCode: "INTERNAL_ERROR",
      },
      { status: 500 }
    )
  } finally {
    activeRequests = Math.max(0, activeRequests - 1)
  }
}
