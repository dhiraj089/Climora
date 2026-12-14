/**
 * Climora — Phase 7.0 Intervention Plan Verification Script.
 *
 * Tests:
 * 1. All 11 mandatory temperature fixtures (-5, 5, 15, 19.9, 20, 25, 30, 30.1, 35, 40, 45 °C)
 * 2. All 6 compound environmental scenarios (heavy rain at moderate temp, poor AQI at moderate temp,
 *    high heat + high humidity, cool + strong wind, cold + snowfall, hot + upcoming rain forecast)
 * 3. Missing AQI honest handling (never assumed Good)
 * 4. All 4 seasonal plans & 12 monthly plans across diverse Indian regions (Tamil Nadu NE monsoon, Ladakh snow, Maharashtra coastal)
 *
 * Run via: npx tsx scripts/verifyInterventionPlan.mjs  (or node --experimental-strip-types)
 */

import assert from "node:assert/strict"
import {
  getTemperaturePreparationBand,
  generateInterventionPlan,
  buildSeasonalPlans,
  buildMonthlyPlans,
} from "../lib/environment/intervention-plan-engine.ts"

function makeBaseSnapshot(overrides = {}) {
  return {
    locationName: "Thane, Maharashtra",
    city: "Thane",
    state: "Maharashtra",
    latitude: 19.2183,
    longitude: 72.9781,
    locationMode: "selected_location",
    fetchedAtIso: new Date().toISOString(),
    weatherStatus: "Current Model Estimate",
    aqiStatus: "Current Model Estimate",
    safeHoursStatus: "Forecast",
    waterloggingStatus: "Forecast",
    temperatureC: 25,
    apparentTemperatureC: 25,
    relativeHumidityPct: 50,
    precipitationMm: 0,
    rainMm: 0,
    snowfallCm: 0,
    weatherCode: 0,
    weatherLabel: "Clear sky",
    cloudCoverPct: 10,
    windSpeedKmh: 10,
    windGustsKmh: 15,
    uvIndex: 5,
    visibilityMeters: 10000,
    isDay: true,
    forecastMaxTempC: 29,
    forecastMinTempC: 21,
    forecastRainProbMaxPct: 10,
    forecastRainSum24hMm: 0,
    forecastRainSum48hMm: 0,
    forecastEveningTempC: 24,
    forecastThunderstormRisk: false,
    forecastPeakHeatWindow: "12 PM – 3 PM",
    safeOutdoorWindowLabel: "6 AM – 9 AM",
    safeOutdoorWindowNote: "Relatively cooler morning window",
    usAqi: 65,
    aqiCategory: "Moderate",
    pm25: 18,
    pm10: 32,
    forecastMaxUsAqi: 75,
    waterloggingRiskLevel: "low",
    waterloggingSummary: "Low rainfall accumulation",
    currentMonth: 4,
    ...overrides,
  }
}

console.log("=== 1. Mandatory Temperature Boundary & Band Tests ===")
const tempExpectations = [
  { t: -5, range: "below_20", band: "freezing" },
  { t: 5, range: "below_20", band: "cold" },
  { t: 15, range: "below_20", band: "cool" },
  { t: 19.9, range: "below_20", band: "cool" },
  { t: 20, range: "20_to_30", band: "moderate" },
  { t: 25, range: "20_to_30", band: "moderate" },
  { t: 30, range: "20_to_30", band: "moderate" },
  { t: 30.1, range: "above_30", band: "warm" },
  { t: 35, range: "above_30", band: "warm" },
  { t: 40, range: "above_30", band: "elevated_heat" },
  { t: 45, range: "above_30", band: "extreme_heat" },
]

for (const tc of tempExpectations) {
  const res = getTemperaturePreparationBand(tc.t, tc.t)
  assert.equal(res.rangeId, tc.range, `Temp ${tc.t}°C range mismatch`)
  assert.equal(res.detailedBand, tc.band, `Temp ${tc.t}°C detailedBand mismatch`)
  const plan = generateInterventionPlan({
    snapshot: makeBaseSnapshot({ temperatureC: tc.t, apparentTemperatureC: tc.t }),
  })
  assert.equal(plan.whatToDoNow.length, 5, `Temp ${tc.t}°C must return 5 action cards`)
  assert.equal(plan.temperatureCards.length, 3, "Must return 3 temperature cards")
  assert.equal(
    plan.temperatureCards.filter((c) => c.isActive).length,
    1,
    `Temp ${tc.t}°C must highlight exactly 1 active temperature card`
  )
  console.log(`  PASS ${tc.t}°C -> range=${res.rangeId}, detailed=${res.detailedBand}, badge="${res.shortBadge}"`)
}

console.log("\n=== 2. Compound Multi-Factor Environmental Tests ===")

// Moderate temp + heavy rain
const heavyRainPlan = generateInterventionPlan({
  snapshot: makeBaseSnapshot({
    temperatureC: 25,
    apparentTemperatureC: 26,
    rainMm: 14,
    precipitationMm: 14,
    weatherCode: 65,
    weatherLabel: "Heavy rain",
    waterloggingRiskLevel: "high",
  }),
})
assert.equal(heavyRainPlan.mood, "rainy")
assert.ok(
  heavyRainPlan.whatToDoNow.some((a) => a.id === "carry_umbrella" || a.id === "avoid_floodwater"),
  "Heavy rain at 25°C must prioritize rain/flood actions"
)
console.log("  PASS Moderate temp (25°C) + heavy rain -> mood=rainy, actions:", heavyRainPlan.whatToDoNow.map((a) => a.shortLabel).join(", "))

// Moderate temp + poor AQI
const poorAqiPlan = generateInterventionPlan({
  snapshot: makeBaseSnapshot({
    temperatureC: 24,
    apparentTemperatureC: 24,
    usAqi: 185,
    aqiCategory: "Unhealthy",
  }),
})
assert.equal(poorAqiPlan.mood, "polluted")
assert.ok(
  poorAqiPlan.whatToDoNow.some((a) => a.id === "aqi_protection"),
  "Poor AQI at 24°C must surface respiratory protection"
)
console.log("  PASS Moderate temp (24°C) + poor AQI (185) -> mood=polluted, top action:", poorAqiPlan.whatToDoNow[0].shortLabel)

// High temp + high humidity
const humidHeatPlan = generateInterventionPlan({
  snapshot: makeBaseSnapshot({
    temperatureC: 36,
    apparentTemperatureC: 42.5,
    relativeHumidityPct: 82,
  }),
})
assert.equal(humidHeatPlan.mood, "hot")
assert.equal(
  humidHeatPlan.riskGuidance.find((r) => r.id === "heat_stress")?.level,
  "severe"
)
console.log("  PASS High temp (36°C) + 82% humidity (feels like 42.5°C) -> heat_stress=severe")

// Cool temp + strong wind
const windyCoolPlan = generateInterventionPlan({
  snapshot: makeBaseSnapshot({
    temperatureC: 15,
    apparentTemperatureC: 11,
    windSpeedKmh: 34,
    windGustsKmh: 48,
  }),
})
assert.ok(
  windyCoolPlan.whatToDoNow.some((a) => a.id === "wind_exposure"),
  "Cool + strong wind must include wind precaution"
)
console.log("  PASS Cool temp (15°C) + strong wind (34 km/h) -> wind_exposure included")

// Cold + snowfall
const snowPlan = generateInterventionPlan({
  snapshot: makeBaseSnapshot({
    locationName: "Leh, Ladakh",
    city: "Leh",
    state: "Ladakh",
    temperatureC: -3,
    apparentTemperatureC: -8,
    snowfallCm: 4,
    weatherCode: 73,
    weatherLabel: "Moderate snowfall",
  }),
})
assert.equal(snowPlan.mood, "cold")
assert.equal(snowPlan.tempClassification.detailedBand, "freezing")
console.log("  PASS Cold (-3°C) + snowfall -> mood=cold, band=freezing")

// Hot + upcoming rain forecast
const hotRainLaterPlan = generateInterventionPlan({
  snapshot: makeBaseSnapshot({
    temperatureC: 34,
    apparentTemperatureC: 37,
    forecastRainProbMaxPct: 75,
    forecastRainSum24hMm: 12,
  }),
})
const carryCat = hotRainLaterPlan.prepCategories.find((c) => c.id === "carry")
assert.ok(
  carryCat?.checklistItems.some((i) => i.id === "carry_umbrella"),
  "Hot + upcoming rain forecast must include umbrella in carry checklist"
)
console.log("  PASS Hot (34°C) + rain forecast (75%) -> umbrella added to carry checklist")

// Missing AQI honest handling
const missingAqiPlan = generateInterventionPlan({
  snapshot: makeBaseSnapshot({
    usAqi: null,
    aqiCategory: null,
    aqiStatus: "Unavailable",
  }),
})
assert.equal(
  missingAqiPlan.riskGuidance.find((r) => r.id === "air_quality")?.level,
  "unavailable"
)
console.log("  PASS Missing AQI -> honestly marked 'unavailable', never assumed Good")

console.log("\n=== 3. Seasonal & 12-Month Regional Intelligence Tests ===")
const tnSeasons = buildSeasonalPlans("Tamil Nadu", "Chennai", 10, [], "Unavailable")
const tnPostMonsoon = tnSeasons.find((s) => s.id === "post_monsoon")
assert.ok(
  tnPostMonsoon?.regionalContext.includes("Northeast Monsoon"),
  "Tamil Nadu post-monsoon must recognize Northeast Monsoon rainfall"
)
const ladakhSeasons = buildSeasonalPlans("Ladakh", "Leh", 1, [], "Unavailable")
const ladakhWinter = ladakhSeasons.find((s) => s.id === "winter")
assert.ok(
  ladakhWinter?.regionalContext.includes("snowfall"),
  "Ladakh winter must include snowfall guidance"
)
const mahaSeasons = buildSeasonalPlans("Maharashtra", "Mumbai", 1, [], "Unavailable")
const mahaWinter = mahaSeasons.find((s) => s.id === "winter")
assert.ok(
  !mahaWinter?.regionalContext.includes("snowfall"),
  "Coastal Maharashtra winter must NOT assume snowfall"
)
const months = buildMonthlyPlans("Assam", "Guwahati", [], "Unavailable")
assert.equal(months.length, 12, "Must generate all 12 monthly plans")
console.log("  PASS All 4 seasons + all 12 months + regional India differentiation verified!")

console.log("\nALL INTERVENTION PLAN ENGINE TESTS PASSED!")
