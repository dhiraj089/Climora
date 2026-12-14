/**
 * Heat Shield India — Caching, Request Deduplication & Rate Limiting.
 *
 * Designed for serverless compatibility (Next.js / Vercel):
 * - In-process bounded TTL cache + stale retention for warm serverless instances
 * - Request deduplication for concurrent identical queries
 * - HTTP Cache-Control headers (`s-maxage`, `stale-while-revalidate`) for
 *   edge/CDN caching in production so the system does not rely solely on
 *   ephemeral in-memory state.
 * - Lightweight sliding-window rate limiter for API routes.
 */
import type { CacheMetadata } from "./types"

export const CACHE_TTL_SECONDS = {
  currentWeather: 15 * 60, // 15 minutes
  forecast48h: 30 * 60, // 30 minutes
  airQuality: 30 * 60, // 30 minutes
  locationSearch: 24 * 60 * 60, // 24 hours
  historicalLocal: 24 * 60 * 60, // 24 hours (static local SQLite dataset)
} as const

/** Keep stale entries for up to 6 hours so temporary provider outages degrade gracefully. */
const STALE_RETENTION_MS = 6 * 60 * 60 * 1000
const MAX_CACHE_ENTRIES = 500

interface CacheEntry<T> {
  value: T
  cachedAtMs: number
  expiresAtMs: number
  staleUntilMs: number
  ttlSeconds: number
}

class BoundedTtlCache {
  private store = new Map<string, CacheEntry<unknown>>()
  private inflight = new Map<string, Promise<unknown>>()

  getFresh<T>(key: string): { value: T; entry: CacheEntry<T> } | null {
    const raw = this.store.get(key) as CacheEntry<T> | undefined
    if (!raw) return null
    const now = Date.now()
    if (now <= raw.expiresAtMs) {
      // Refresh LRU insertion order
      this.store.delete(key)
      this.store.set(key, raw)
      return { value: raw.value, entry: raw }
    }
    if (now > raw.staleUntilMs) {
      this.store.delete(key)
    }
    return null
  }

  getStale<T>(key: string): { value: T; entry: CacheEntry<T> } | null {
    const raw = this.store.get(key) as CacheEntry<T> | undefined
    if (!raw) return null
    const now = Date.now()
    if (now <= raw.staleUntilMs) {
      return { value: raw.value, entry: raw }
    }
    this.store.delete(key)
    return null
  }

  set<T>(key: string, value: T, ttlSeconds: number): CacheEntry<T> {
    const now = Date.now()
    const entry: CacheEntry<T> = {
      value,
      cachedAtMs: now,
      expiresAtMs: now + ttlSeconds * 1000,
      staleUntilMs: now + Math.max(ttlSeconds * 1000, STALE_RETENTION_MS),
      ttlSeconds,
    }
    if (this.store.size >= MAX_CACHE_ENTRIES && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey)
      }
    }
    this.store.set(key, entry)
    return entry
  }

  /** Deduplicates concurrent identical upstream fetches. */
  async dedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key) as Promise<T> | undefined
    if (existing) {
      return existing
    }
    const promise = fn().finally(() => {
      this.inflight.delete(key)
    })
    this.inflight.set(key, promise)
    return promise
  }

  clear(): void {
    this.store.clear()
    this.inflight.clear()
  }

  stats(): { entries: number; inflight: number } {
    return { entries: this.store.size, inflight: this.inflight.size }
  }
}

// Preserve across Next.js HMR reloads in dev mode
const globalForEnvCache = globalThis as unknown as {
  __heatShieldEnvCache?: BoundedTtlCache
  __heatShieldRateLimiter?: Map<string, { count: number; resetAtMs: number }>
}

export const envCache: BoundedTtlCache =
  globalForEnvCache.__heatShieldEnvCache ??
  (globalForEnvCache.__heatShieldEnvCache = new BoundedTtlCache())

export function buildCacheControlHeader(ttlSeconds: number, staleSeconds = 3600): string {
  return `public, s-maxage=${ttlSeconds}, stale-while-revalidate=${staleSeconds}`
}

export function buildCacheMetadata(params: {
  status: CacheMetadata["status"]
  ttlSeconds: number
  cachedAtMs: number | null
  expiresAtMs: number | null
  staleFallbackUsed?: boolean
}): CacheMetadata {
  const now = Date.now()
  const ageSeconds =
    params.cachedAtMs !== null ? Math.max(0, Math.round((now - params.cachedAtMs) / 1000)) : null

  return {
    status: params.status,
    ttlSeconds: params.ttlSeconds,
    cachedAt: params.cachedAtMs !== null ? new Date(params.cachedAtMs).toISOString() : null,
    expiresAt: params.expiresAtMs !== null ? new Date(params.expiresAtMs).toISOString() : null,
    ageSeconds,
    staleFallbackUsed: Boolean(params.staleFallbackUsed),
    cacheControlHeader:
      params.status === "UNAVAILABLE"
        ? "no-store"
        : buildCacheControlHeader(params.ttlSeconds),
  }
}

/**
 * Lightweight per-client sliding-window rate limiter for API routes.
 * Default: 60 requests per 60 seconds per client key.
 */
export function checkRateLimit(
  clientKey: string,
  limit = 60,
  windowMs = 60_000
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const map =
    globalForEnvCache.__heatShieldRateLimiter ??
    (globalForEnvCache.__heatShieldRateLimiter = new Map())

  const now = Date.now()
  const current = map.get(clientKey)

  if (!current || now >= current.resetAtMs) {
    map.set(clientKey, { count: 1, resetAtMs: now + windowMs })
    return { allowed: true, remaining: limit - 1, retryAfterSeconds: 0 }
  }

  if (current.count >= limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAtMs - now) / 1000))
    return { allowed: false, remaining: 0, retryAfterSeconds }
  }

  current.count += 1
  return { allowed: true, remaining: limit - current.count, retryAfterSeconds: 0 }
}

/** Rounds coordinates to 3 decimals (~110m) for efficient cache key sharing. */
export function coordinateCacheKey(prefix: string, lat: number, lon: number, extra = ""): string {
  const latKey = lat.toFixed(3)
  const lonKey = lon.toFixed(3)
  return extra ? `${prefix}:${latKey}:${lonKey}:${extra}` : `${prefix}:${latKey}:${lonKey}`
}
