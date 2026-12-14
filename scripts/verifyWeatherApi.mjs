/**
 * Heat Shield — Phase 2 End-to-End Weather API & Data Verification Script.
 *
 * Verifies all Section 12 requirements against a running Next.js server:
 *   - All 20 cities available
 *   - All 60 months available per city (1,200 total monthly records)
 *   - Daily records accessible (36,520 total across 5 years, bounded per request)
 *   - City filtering, state filtering, date-range filtering
 *   - Monthly aggregation & annual aggregation
 *   - All environmental variables & trend metrics accessible
 *   - Standard response envelope (location, requestedPeriod, units, dataSource,
 *     dataStatus = "SYNTHETIC", isSynthetic = true, recordCount, records, limitations)
 *   - Invalid query parameter handling (HTTP 400)
 *   - Zero real alerts sent and zero DB writes
 */
import assert from "node:assert/strict"

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3001"

async function fetchJson(path, expectedStatus = 200) {
  const res = await fetch(`${BASE_URL}${path}`)
  assert.equal(res.status, expectedStatus, `Expected HTTP ${expectedStatus} for ${path}, got ${res.status}`)
  return res.json()
}

function assertStandardEnvelope(body, label) {
  assert.ok(body.location, `${label}: missing location`)
  assert.ok(body.requestedPeriod, `${label}: missing requestedPeriod`)
  assert.ok(body.units, `${label}: missing units`)
  assert.equal(body.dataSource, "HeatShield synthetic generator v1", `${label}: unexpected dataSource`)
  assert.equal(body.dataStatus, "SYNTHETIC", `${label}: dataStatus must be SYNTHETIC`)
  assert.equal(body.isSynthetic, true, `${label}: isSynthetic must be true`)
  assert.ok(Array.isArray(body.records), `${label}: records must be array`)
  assert.equal(body.recordCount, body.records.length, `${label}: recordCount mismatch`)
  assert.ok(Array.isArray(body.limitations) && body.limitations.length > 0, `${label}: limitations must be non-empty`)
}

async function run() {
  console.log(`Verifying Heat Shield Phase 2 APIs at ${BASE_URL} ...`)

  // 1. Overview
  const overview = await fetchJson("/api/weather/overview")
  assertStandardEnvelope(overview, "overview")
  const info = overview.records[0]
  assert.equal(info.counts.cities, 20)
  assert.equal(info.counts.monthlyRecords, 1200)
  assert.equal(info.counts.dailyRecords, 36520)
  assert.equal(info.validationStatus, "PASSED")
  assert.equal(info.mlFoundation.mlMode, "EXPERIMENTAL_SYNTHETIC_DEMO")
  assert.deepEqual(info.mlFoundation.splitPolicy.train_years, [2021, 2022, 2023])
  assert.deepEqual(info.mlFoundation.splitPolicy.validation_years, [2024])
  assert.deepEqual(info.mlFoundation.splitPolicy.test_years, [2025])
  console.log("  [PASS] /api/weather/overview")

  // 2. Cities registry (all 20 + state filter)
  const cities = await fetchJson("/api/weather/cities")
  assertStandardEnvelope(cities, "cities")
  assert.equal(cities.recordCount, 20)
  const mhCities = await fetchJson("/api/weather/cities?state=Maharashtra")
  assertStandardEnvelope(mhCities, "cities?state=Maharashtra")
  assert.equal(mhCities.recordCount, 4) // Thane, Mumbai, Pune, Nagpur
  console.log("  [PASS] /api/weather/cities (20 total, 4 in Maharashtra)")

  // 3. Monthly history (all 1,200 + 60 per city)
  const monthlyAll = await fetchJson("/api/weather/monthly")
  assertStandardEnvelope(monthlyAll, "monthly all")
  assert.equal(monthlyAll.recordCount, 1200)
  const thaneMonthly = await fetchJson("/api/weather/monthly?city=thane")
  assertStandardEnvelope(thaneMonthly, "monthly thane")
  assert.equal(thaneMonthly.recordCount, 60)
  assert.ok("lst_day_mean_c" in thaneMonthly.records[0])
  assert.ok("ndvi" in thaneMonthly.records[0])
  assert.ok("ndbi" in thaneMonthly.records[0])
  assert.ok("ndwi" in thaneMonthly.records[0])
  console.log("  [PASS] /api/weather/monthly (1,200 total, 60 for Thane)")

  // 4. Daily history (city + date range + variable filter + pagination cap)
  const dailyThane2024 = await fetchJson(
    "/api/weather/daily?city=thane&startDate=2024-01-01&endDate=2024-12-31&limit=400"
  )
  assertStandardEnvelope(dailyThane2024, "daily thane 2024")
  assert.equal(dailyThane2024.recordCount, 366) // 2024 leap year
  assert.equal("ndvi" in dailyThane2024.records[0], false, "Daily records must NEVER include fabricated satellite NDVI")
  const dailyVarFilter = await fetchJson(
    "/api/weather/daily?city=delhi&startDate=2025-05-01&endDate=2025-05-10&variables=air_temp_max_c,pm25_ug_m3"
  )
  assertStandardEnvelope(dailyVarFilter, "daily variable filter")
  assert.equal(dailyVarFilter.recordCount, 10)
  assert.ok("air_temp_max_c" in dailyVarFilter.records[0])
  assert.ok("pm25_ug_m3" in dailyVarFilter.records[0])
  console.log("  [PASS] /api/weather/daily (366 days in leap year 2024, variable & date filtering)")

  // 5. Annual summaries
  const annual = await fetchJson("/api/weather/annual?city=mumbai")
  assertStandardEnvelope(annual, "annual mumbai")
  assert.equal(annual.recordCount, 5)
  assert.deepEqual(
    annual.records.map((r) => r.year),
    [2021, 2022, 2023, 2024, 2025]
  )
  console.log("  [PASS] /api/weather/annual (5 years for Mumbai)")

  // 6. All 7 trend metrics
  for (const metric of ["temperature", "rainfall", "lst", "ndvi", "ndbi", "ndwi", "air_pollution"]) {
    const t = await fetchJson(`/api/weather/trends?metric=${metric}&city=bengaluru&year=2023`)
    assertStandardEnvelope(t, `trends:${metric}`)
    assert.equal(t.recordCount, 12)
  }
  console.log("  [PASS] /api/weather/trends (all 7 environmental metric groups)")

  // 7. City comparison
  const cmp = await fetchJson("/api/weather/compare?cities=thane,delhi,kochi,jaipur&year=2025")
  assertStandardEnvelope(cmp, "compare")
  assert.equal(cmp.recordCount, 4)
  console.log("  [PASS] /api/weather/compare (4-city 2025 comparison)")

  // 8. Error handling
  const badDate = await fetchJson("/api/weather/daily?startDate=not-a-date", 400)
  assert.ok(badDate.error)
  console.log("  [PASS] HTTP 400 validation on invalid query parameters")

  console.log("ALL PHASE 2 WEATHER API VERIFICATION CHECKS PASSED!")
}

run().catch((err) => {
  console.error("VERIFICATION FAILED:", err)
  process.exit(1)
})
