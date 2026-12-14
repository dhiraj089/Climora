# Heat Shield India — Live Environmental Data Services (Phase 3)

## Overview

Phase 3 introduces a centralized, server-side environmental data architecture under `lib/environment/` and `app/api/environment/` that connects Heat Shield India to authentic external environmental data providers while strictly preserving the Phase 2 synthetic historical dataset (`Weather Data/`, `data/weather/`, `lib/weather/`, `app/api/weather/`).

## Architecture

```text
lib/environment/
├── types.ts        # Standardized response envelopes, location & environmental interfaces
├── validation.ts   # SSRF allowlisting, coordinate/query validation, numeric sanitization
├── cache.ts        # Bounded TTL cache, stale retention, request deduplication, rate limiting
├── http.ts         # Resilient HTTPS client (timeouts, backoff retries, HTTP 429 handling)
├── provenance.ts   # Official provider registry, attribution, licensing, WMO & US EPA AQI helpers
├── satellite.ts    # Future authentic satellite (LST/NDVI/NDBI/NDWI) interfaces (UNAVAILABLE)
├── heat-stress.ts  # Verified NOAA Heat Index, Stull (2011) Wet-Bulb, UTCI=UNAVAILABLE
├── locations.ts    # India-wide geocoding (countryCode=IN) + 20-city historical registry bridge
├── weather.ts      # Live current weather & daily summary (Open-Meteo Forecast API)
├── forecast.ts     # 48-hour consecutive hourly forecast from current IST hour
├── air-quality.ts  # Live & 48h CAMS air quality (Open-Meteo Air Quality API, US EPA AQI)
├── historical.ts   # Phase 2 SQLite historical data bridge (SYNTHETIC)
├── status.ts       # Transparent live data-source health & connectivity reporting
└── index.ts        # Barrel export
```

## Caching & Performance

Application cache durations (these govern application reuse, **not** provider update frequency):

| Service | Application TTL | Stale Fallback Retention | Edge `Cache-Control` |
| --- | --- | --- | --- |
| Current Weather | 15 minutes (900s) | Up to 6 hours | `public, s-maxage=900, stale-while-revalidate=3600` |
| 48-Hour Weather Forecast | 30 minutes (1800s) | Up to 6 hours | `public, s-maxage=1800, stale-while-revalidate=3600` |
| Air Quality (CAMS) | 30 minutes (1800s) | Up to 6 hours | `public, s-maxage=1800, stale-while-revalidate=3600` |
| India Location Search | 24 hours (86400s) | Up to 24 hours | `public, s-maxage=86400, stale-while-revalidate=3600` |
| Historical Local Data | 24 hours (86400s) | Static local SQLite | `public, s-maxage=86400, stale-while-revalidate=3600` |
| Live Status Endpoint | No cache | N/A | `no-store` |

### Resilience & Serverless Compatibility
- **Request deduplication**: Concurrent identical requests share a single in-flight upstream promise.
- **On-demand retrieval**: No background polling of all Indian cities; data is fetched only when requested.
- **Serverless edge caching**: Every route emits standard `Cache-Control` (`s-maxage` + `stale-while-revalidate`) headers compatible with Vercel Edge/CDN caching, so production does not rely solely on ephemeral in-memory server state.
- **Timeouts & Retries**: 8-second `AbortController` timeout per attempt, up to 2 exponential-backoff retries on transient 5xx/network errors, and explicit `HTTP 429` handling respecting `Retry-After` (capped at 3s).
- **API Rate Limiting**: Lightweight sliding-window rate limiter (60 req/min per client IP per route; 30 req/min on `/status`).

## Failure Handling Contract

When an upstream provider fails (network error, timeout, 5xx, 429, or empty payload):
1. If a last valid cached response exists within the stale retention window, it is returned with `cache.status = "STALE"`, `freshness = "STALE"`, `cache.staleFallbackUsed = true`, original `modelTimestamp`, and the upstream error details.
2. If no cached response exists, the API returns `ok: false`, `dataClassification: "UNAVAILABLE"`, `data: null`, and structured `error` metadata.
3. **Never** substitutes synthetic historical values, random temperatures, or fabricated alerts for unavailable live data.

## Security & Licensing

- **SSRF Protection**: `assertAllowedProviderUrl` enforces HTTPS and strictly allowlists only:
  - `geocoding-api.open-meteo.com`
  - `api.open-meteo.com`
  - `air-quality-api.open-meteo.com`
- **No Exposed Secrets**: Open-Meteo's free non-commercial tier requires no API key. Existing `GEMINI_API_KEY` and Twilio variables remain server-side and untouched; no real alerts are sent.
- **Open-Meteo Licensing**: Free API access is used strictly within Open-Meteo's non-commercial terms (CC BY 4.0). Commercial or high-volume production deployments require a paid Open-Meteo commercial API license.
- **Geolocation Privacy**: Browser geolocation contracts (`BrowserGeolocationRequest`) require `explicitUserPermission: true` and `persistLocation: false`. User coordinates are never auto-collected or permanently stored.
