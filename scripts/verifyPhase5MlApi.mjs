/**
 * Heat Shield India — Phase 5 API Verification Script.
 * Verifies all new Phase 5 ML, prediction, explainability, and recommendation
 * endpoints alongside existing Phase 2/3/4 endpoints.
 */
const BASE = process.env.HEATSHIELD_BASE_URL || "http://localhost:3000"

const CHECKS = [
  { name: "GET /api/models", path: "/api/models" },
  { name: "GET /api/models/explainability (lst_day)", path: "/api/models/explainability?modelId=lst_day_experimental_v1&city=thane" },
  { name: "GET /api/predictions/heat-stress (manual)", path: "/api/predictions/heat-stress?airTempC=36&rhPct=62&windKmh=10" },
  { name: "GET /api/predictions/lst (thane)", path: "/api/predictions/lst?city=thane" },
  { name: "GET /api/predictions/temperature (thane 1d)", path: "/api/predictions/temperature?city=thane&horizon=1" },
  { name: "GET /api/predictions/temperature (unsupported 48h)", path: "/api/predictions/temperature?city=thane&horizon=48h", expectStatus: 400 },
  { name: "GET /api/predictions/hotspots (thane)", path: "/api/predictions/hotspots?city=thane" },
  { name: "GET /api/predictions/flood (thane)", path: "/api/predictions/flood?city=thane" },
  { name: "GET /api/predictions/cooling (thane)", path: "/api/predictions/cooling?city=thane&intervention=tree_planting" },
  { name: "GET /api/recommendations (thane outdoor_worker)", path: "/api/recommendations?city=thane&persona=outdoor_worker" },
  { name: "Existing Phase 2 /api/weather/cities", path: "/api/weather/cities" },
  { name: "Existing Phase 3 /api/environment/status", path: "/api/environment/status" },
  { name: "Existing Phase 4 /api/geospatial/availability", path: "/api/geospatial/availability" },
]

let failed = 0
for (const c of CHECKS) {
  const expected = c.expectStatus ?? 200
  try {
    const res = await fetch(`${BASE}${c.path}`)
    const ok = res.status === expected
    const body = await res.json().catch(() => ({}))
    const tag = ok ? "PASS" : "FAIL"
    if (!ok) failed++
    console.log(`[${tag}] ${c.name} -> HTTP ${res.status} (expected ${expected}) | keys=${Object.keys(body).slice(0, 6).join(",")}`)
  } catch (err) {
    failed++
    console.error(`[FAIL] ${c.name} -> ${err.message}`)
  }
}

if (failed > 0) {
  console.error(`\nPhase 5 API verification failed: ${failed} check(s) failed.`)
  process.exit(1)
}
console.log(`\nAll ${CHECKS.length} Phase 5 + existing API checks passed!`)
