/**
 * Heat Shield India — Phase 4 Geospatial & Satellite API Verification Script.
 *
 * Verifies:
 *   - /api/geospatial/availability (provider status, 10 EE datasets, validation PASSED)
 *   - /api/geospatial/satellite?mode=history (LST day/night, NDVI, NDBI, NDWI, all 20 cities, date-range filter)
 *   - /api/geospatial/satellite?mode=history&classification=SATELLITE_DERIVED (never substitutes synthetic)
 *   - /api/geospatial/satellite?mode=latest (honest UNAVAILABLE when GEE not configured)
 *   - /api/geospatial/satellite?mode=compare (all 20 cities comparison with provenance)
 *   - /api/geospatial/grid?cityId=thane (1 km pilot grid template, null metrics, non-municipal boundary flag)
 *   - /api/geospatial/layers?cityId=thane (terrain, land cover, population interfaces + provenance)
 *   - Existing /api/weather/cities and /api/environment/status remain functional
 */
const BASE = process.env.BASE_URL || "http://127.0.0.1:3000"

async function fetchJson(path) {
  const res = await fetch(`${BASE}${path}`)
  const body = await res.json()
  return { status: res.status, body }
}

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`)
  }
}

async function run() {
  console.log(`[Verify Phase 4] Testing against ${BASE}`)

  // 1. Availability
  const avail = await fetchJson("/api/geospatial/availability")
  assert(avail.status === 200 && avail.body.ok, "availability returned 200 ok")
  assert(
    avail.body.data.providerStatus === "SATELLITE_PROVIDER_NOT_CONFIGURED",
    `expected SATELLITE_PROVIDER_NOT_CONFIGURED, got ${avail.body.data.providerStatus}`
  )
  assert(avail.body.data.supportedHistoricalCitiesCount === 20, "expected 20 historical cities")
  assert(avail.body.data.officialDatasets.length === 10, "expected 10 official EE datasets")
  assert(avail.body.data.validationSummary.status === "PASSED", "expected validation PASSED")
  console.log("  [PASS] /api/geospatial/availability")

  // 2. Monthly satellite history (SYNTHETIC) — Thane 2024
  const hist = await fetchJson(
    "/api/geospatial/satellite?mode=history&cityId=thane&startDate=2024-01-01&endDate=2024-12-31&variable=lst,ndvi,ndbi,ndwi&classification=SYNTHETIC"
  )
  assert(hist.status === 200 && hist.body.ok, "synthetic history 200 ok")
  assert(hist.body.data.recordCount === 12, `expected 12 monthly records for 2024, got ${hist.body.data.recordCount}`)
  assert(hist.body.data.provenance.classification === "SYNTHETIC", "provenance must be SYNTHETIC")
  const sample = hist.body.data.records[0]
  assert(
    typeof sample.lst_day_mean_c === "number" &&
      typeof sample.lst_night_mean_c === "number" &&
      typeof sample.ndvi === "number" &&
      typeof sample.ndbi === "number" &&
      typeof sample.ndwi === "number",
    "sample record must include LST day/night, NDVI, NDBI, NDWI"
  )
  console.log("  [PASS] /api/geospatial/satellite (SYNTHETIC monthly history + date filter)")

  // 3. Authentic SATELLITE_DERIVED separation (must NEVER substitute synthetic)
  const authHist = await fetchJson(
    "/api/geospatial/satellite?mode=history&cityId=thane&classification=SATELLITE_DERIVED"
  )
  assert(authHist.status === 200 && authHist.body.ok, "authentic history 200 ok")
  assert(authHist.body.data.recordCount === 0, "authentic history must return 0 records when unconfigured")
  assert(authHist.body.data.provenance.classification === "UNAVAILABLE", "authentic provenance must be UNAVAILABLE")
  console.log("  [PASS] /api/geospatial/satellite (SATELLITE_DERIVED separation — no synthetic fallback)")

  // 4. Latest authentic satellite observation
  const latest = await fetchJson("/api/geospatial/satellite?mode=latest&cityId=thane")
  assert(latest.status === 200 && latest.body.ok, "latest 200 ok")
  assert(latest.body.data.status === "UNAVAILABLE", "latest must be UNAVAILABLE when unconfigured")
  assert(latest.body.data.lstDayC === null && latest.body.data.ndvi === null, "latest values must be null")
  console.log("  [PASS] /api/geospatial/satellite?mode=latest")

  // 5. Multi-city comparison (all 20 cities)
  const cmp = await fetchJson("/api/geospatial/satellite?mode=compare&year=2025")
  assert(cmp.status === 200 && cmp.body.ok, "compare 200 ok")
  assert(cmp.body.data.cityCount === 20, `expected 20 cities in comparison, got ${cmp.body.data.cityCount}`)
  assert(cmp.body.data.provenance.classification === "SYNTHETIC", "compare provenance must be SYNTHETIC")
  console.log("  [PASS] /api/geospatial/satellite?mode=compare (all 20 cities)")

  // 6. Spatial grid (Thane 1 km pilot)
  const grid = await fetchJson("/api/geospatial/grid?cityId=thane&limit=10")
  assert(grid.status === 200 && grid.body.ok, "grid 200 ok")
  assert(grid.body.data.cellCount === 10, "expected 10 limited cells")
  assert(grid.body.data.isOfficialMunicipalBoundary === false, "must declare non-municipal boundary")
  assert(grid.body.data.cells[0].lstDayC === null && grid.body.data.cells[0].dataClassification === "UNAVAILABLE", "grid cells must not disaggregate synthetic city data")
  console.log("  [PASS] /api/geospatial/grid (Thane 1 km pilot)")

  // 7. Geospatial layers (terrain, land cover, population)
  const layers = await fetchJson("/api/geospatial/layers?cityId=thane")
  assert(layers.status === 200 && layers.body.ok, "layers 200 ok")
  assert(layers.body.data.layers.length === 7, "expected 7 geospatial layer descriptors")
  assert(layers.body.data.provenance.isRealTime === false, "must never claim real-time")
  console.log("  [PASS] /api/geospatial/layers")

  // 8. Existing Phase 2 & Phase 3 routes still healthy
  const weatherCities = await fetchJson("/api/weather/cities")
  assert(weatherCities.status === 200 && weatherCities.body.recordCount === 20, "existing /api/weather/cities healthy")
  const envStatus = await fetchJson("/api/environment/status")
  assert(envStatus.status === 200 && envStatus.body.ok, "existing /api/environment/status healthy")
  console.log("  [PASS] Existing /api/weather/cities & /api/environment/status")

  console.log("[Verify Phase 4] ALL CHECKS PASSED.")
}

run().catch((err) => {
  console.error("[Verify Phase 4] FAILED:", err.message)
  process.exit(1)
})
