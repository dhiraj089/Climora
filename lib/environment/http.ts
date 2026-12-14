/**
 * Heat Shield India — Resilient Server-Side HTTP Client for Official APIs.
 *
 * Features:
 * - Strict hostname allowlist enforcement (prevents SSRF)
 * - Request timeout via AbortController
 * - Controlled retries with exponential backoff for transient 5xx/network errors
 * - Explicit HTTP 429 rate-limit handling (respects Retry-After up to cap)
 * - Tracks last provider connectivity outcome for transparent health reporting
 */
import { assertAllowedProviderUrl } from "./validation"

export interface ProviderFetchOptions {
  timeoutMs?: number
  maxRetries?: number
  providerKey:
    | "open_meteo_weather"
    | "open_meteo_forecast"
    | "open_meteo_air_quality"
    | "open_meteo_geocoding"
    | "open_meteo_archive"
}

export interface ProviderHealthRecord {
  lastCheckedAt: string | null
  lastSuccessAt: string | null
  lastError: string | null
  lastLatencyMs: number | null
  lastHttpStatus: number | null
}

export class ProviderHttpError extends Error {
  readonly code: string
  readonly httpStatus?: number
  readonly retryable: boolean
  readonly providerMessage?: string

  constructor(params: {
    code: string
    message: string
    httpStatus?: number
    retryable: boolean
    providerMessage?: string
  }) {
    super(params.message)
    this.name = "ProviderHttpError"
    this.code = params.code
    this.httpStatus = params.httpStatus
    this.retryable = params.retryable
    this.providerMessage = params.providerMessage
  }
}

const globalForProviderHealth = globalThis as unknown as {
  __heatShieldProviderHealth?: Record<string, ProviderHealthRecord>
}

const healthStore: Record<string, ProviderHealthRecord> =
  globalForProviderHealth.__heatShieldProviderHealth ??
  (globalForProviderHealth.__heatShieldProviderHealth = {})

export function getProviderHealthRecord(providerKey: string): ProviderHealthRecord {
  return (
    healthStore[providerKey] ?? {
      lastCheckedAt: null,
      lastSuccessAt: null,
      lastError: null,
      lastLatencyMs: null,
      lastHttpStatus: null,
    }
  )
}

function recordProviderOutcome(
  providerKey: string,
  outcome: { ok: boolean; latencyMs: number; httpStatus?: number; error?: string }
): void {
  const nowIso = new Date().toISOString()
  const prev = getProviderHealthRecord(providerKey)
  healthStore[providerKey] = {
    lastCheckedAt: nowIso,
    lastSuccessAt: outcome.ok ? nowIso : prev.lastSuccessAt,
    lastError: outcome.ok ? null : (outcome.error ?? "Unknown provider error"),
    lastLatencyMs: outcome.latencyMs,
    lastHttpStatus: outcome.httpStatus ?? null,
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function fetchOfficialProviderJson<T>(
  rawUrl: string,
  options: ProviderFetchOptions
): Promise<{ data: T; latencyMs: number; httpStatus: number }> {
  const url = assertAllowedProviderUrl(rawUrl)
  const timeoutMs = options.timeoutMs ?? 8000
  const maxRetries = options.maxRetries ?? 2

  let lastError: ProviderHttpError | null = null
  const overallStart = Date.now()

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const response = await fetch(url.toString(), {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": "HeatShield-India/3.0 (Non-commercial environmental research)",
        },
        signal: controller.signal,
        cache: "no-store",
      })
      clearTimeout(timer)

      const latencyMs = Date.now() - overallStart

      if (response.status === 429) {
        const retryAfterHeader = response.headers.get("retry-after")
        const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN
        const waitMs = Number.isFinite(retryAfterSec)
          ? Math.min(Math.max(retryAfterSec * 1000, 500), 3000)
          : 1000 * (attempt + 1)

        lastError = new ProviderHttpError({
          code: "RATE_LIMITED",
          message: "Upstream environmental data provider rate limit exceeded (HTTP 429).",
          httpStatus: 429,
          retryable: true,
        })

        if (attempt < maxRetries) {
          await sleep(waitMs)
          continue
        }
        recordProviderOutcome(options.providerKey, {
          ok: false,
          latencyMs,
          httpStatus: 429,
          error: lastError.message,
        })
        throw lastError
      }

      if (!response.ok) {
        let providerMessage: string | undefined
        try {
          const errJson = (await response.json()) as { reason?: string; message?: string }
          providerMessage = errJson.reason ?? errJson.message
        } catch {
          // ignore JSON parse errors on error body
        }

        const retryable = response.status >= 500 && response.status < 600
        lastError = new ProviderHttpError({
          code: retryable ? "PROVIDER_UNAVAILABLE" : "PROVIDER_BAD_REQUEST",
          message: `Upstream provider returned HTTP ${response.status}.`,
          httpStatus: response.status,
          retryable,
          providerMessage,
        })

        if (retryable && attempt < maxRetries) {
          await sleep(500 * Math.pow(2, attempt))
          continue
        }

        recordProviderOutcome(options.providerKey, {
          ok: false,
          latencyMs,
          httpStatus: response.status,
          error: providerMessage ?? lastError.message,
        })
        throw lastError
      }

      const json = (await response.json()) as T & { error?: boolean; reason?: string }
      if (json && typeof json === "object" && (json as { error?: boolean }).error === true) {
        const reason = (json as { reason?: string }).reason ?? "Provider returned error payload."
        lastError = new ProviderHttpError({
          code: "PROVIDER_ERROR_PAYLOAD",
          message: reason,
          httpStatus: response.status,
          retryable: false,
          providerMessage: reason,
        })
        recordProviderOutcome(options.providerKey, {
          ok: false,
          latencyMs,
          httpStatus: response.status,
          error: reason,
        })
        throw lastError
      }

      recordProviderOutcome(options.providerKey, {
        ok: true,
        latencyMs,
        httpStatus: response.status,
      })
      return { data: json, latencyMs, httpStatus: response.status }
    } catch (err) {
      clearTimeout(timer)

      if (err instanceof ProviderHttpError) {
        throw err
      }

      const isAbort = err instanceof Error && err.name === "AbortError"
      const message = isAbort
        ? `Upstream provider request timed out after ${timeoutMs}ms.`
        : `Network error contacting upstream provider: ${err instanceof Error ? err.message : String(err)}`

      lastError = new ProviderHttpError({
        code: isAbort ? "TIMEOUT" : "NETWORK_ERROR",
        message,
        retryable: true,
      })

      if (attempt < maxRetries) {
        await sleep(500 * Math.pow(2, attempt))
        continue
      }

      const latencyMs = Date.now() - overallStart
      recordProviderOutcome(options.providerKey, {
        ok: false,
        latencyMs,
        error: message,
      })
      throw lastError
    }
  }

  throw (
    lastError ??
    new ProviderHttpError({
      code: "UNKNOWN_ERROR",
      message: "Failed to contact upstream provider.",
      retryable: false,
    })
  )
}
