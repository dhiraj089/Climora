/**
 * Heat Shield India — Phase 3 Live Environmental Data Services Integration Test.
 *
 * Tests all 6 /api/environment/* routes against a live Next.js server across:
 *   - 10 historical registry cities: Thane, Mumbai, Delhi, Pune, Bengaluru,
 *     Chennai, Ahmedabad, Kolkata, Hyderabad, Guwahati
 *   - 2 non-historical Indian cities: Mysuru (Karnataka), Varanasi (Uttar Pradesh)
 *   - Caching (LIVE -> CACHED on repeat call)
 *   - Invalid location / invalid coordinate handling
 *   - Missing satellite data (UNAVAILABLE, null values)
 *   - UTCI explicitly UNAVAILABLE (never substituted with apparent temperature)
 *   - US AQI explicitly distinguished from Indian CPCB AQI
 *   - Live data-source status endpoint (/api/environment/status?probe=true)
 *
 * Usage:
 *   node scripts/verifyLiveEnvironmentApi.mjs [baseUrl]
 */

const BASE_URL = process.argv[2] || "http://127.0.0.1:3000"

const HISTORICAL_TEST_CITIES = [
  { query: "Thane", expectedState: "Maharashtra", cityId: "thane" },
  { query: "Mumbai", expectedState: "Maharashtra", cityId: "mumbai" },
  { query: "Delhi", expectedState: "Delhi", cityId: "delhi" },
  { query: "Pune", expectedState: "Maharashtra", cityId: "pune" },
  { query: "Bengaluru", expectedState: "Karnataka", cityId: "bengaluru" },
  { query: "Chennai", expectedState: "Tamil Nadu", cityId: "chennai" },
  { query: "Ahmedabad", expectedState: "Gujarat", cityId: "ahmedabad" },
  { query: "Kolkata", expectedState: "West Bengal", cityId: "kolkata" },
  { query: "Hyderabad", expectedState: "Telangana", cityId: "hyderabad" },
  { query: "Guwahati", expectedState: "Assam", cityId: "guwahati" },
]

const NON_HISTORICAL_TEST_CITIES = [
  { query: "Mysuru", expectedState: "Karnataka" },
  { query: "Varanasi", expectedState: "Uttar Pradesh" },
]

let passed = 0
let failed = 0
const failures = []

function assert(condition, label, detail = "") {
  if (condition) {
    passed++
  } else {
    failed++
    failures.push(`${label}${detail ? ` — ${detail}` : ""}`)
    console.error(`  [FAIL] ${label}${detail ? `: ${detail}` : ""}`)
  }
}

async function fetchJson(path) {
  const res = await fetch(`${BASE_URL}${path}`)
  const json = await res.json()
  return { status: res.status, headers: res.headers, json }
}

async function run() {
  console.log(`\n=== Heat Shield Phase 3 Integration Verification (${BASE_URL}) ===\n`)

  // 1. Test historical + non-historical cities
  const allCities = [...HISTORICAL_TEST_CITIES, ...NON_HISTORICAL_TEST_CITIES]
  const citySummary = []

  for (const city of allCities) {
    // a) Geocoding
    const geo = await fetchJson(`/api/environment/locations?q=${encodeURIComponent(city.query)}&count=5`)
    assert(geo.status === 200 && geo.json.ok === true, `Geocoding ${city.query} HTTP 200`)
    const top = geo.json.data?.results?.[0]
    assert(Boolean(top), `Geocoding ${city.query} returned result`)
    if (!top) continue

    assert(top.countryCode === "IN", `Geocoding ${city.query} countryCode=IN`, top.countryCode)
    assert(typeof top.latitude === "number" && typeof top.longitude === "number", `Geocoding ${city.query} coordinates`)
    assert(Boolean(top.stateName), `Geocoding ${city.query} stateName`, String(top.stateName))
    assert(top.timezone === "Asia/Kolkata", `Geocoding ${city.query} timezone=Asia/Kolkata`, top.timezone)

    // b) Current Weather
    const curUrl = city.cityId
      ? `/api/environment/current?cityId=${encodeURIComponent(city.cityId)}`
      : `/api/environment/current?lat=${top.latitude}&lon=${top.longitude}&name=${encodeURIComponent(top.cityName)}&state=${encodeURIComponent(top.stateName || "")}`

    const cur = await fetchJson(curUrl)
    assert(cur.status === 200 && cur.json.ok === true, `Current weather ${city.query} HTTP 200`)
    assert(cur.json.dataClassification === "MODEL_ESTIMATED", `Current weather ${city.query} classification=MODEL_ESTIMATED`, cur.json.dataClassification)
    assert(cur.json.timezone === "Asia/Kolkata", `Current weather ${city.query} timezone=Asia/Kolkata`)
    assert(typeof cur.json.data?.current?.temperature2m === "number", `Current weather ${city.query} temperature2m`)
    assert(cur.json.units?.temperature2m === "°C", `Current weather ${city.query} temp unit °C`)
    assert(cur.json.units?.windSpeed10m === "km/h", `Current weather ${city.query} wind unit km/h`)
    assert(cur.json.data?.heatStress?.utciC?.classification === "UNAVAILABLE", `Current weather ${city.query} UTCI UNAVAILABLE`)
    assert(cur.json.data?.satelliteStatus?.status === "UNAVAILABLE", `Current weather ${city.query} satellite UNAVAILABLE`)
    assert(cur.json.data?.satelliteStatus?.lstDayC === null, `Current weather ${city.query} lstDayC=null`)

    // c) 48-Hour Forecast
    const fcUrl = city.cityId
      ? `/api/environment/forecast?cityId=${encodeURIComponent(city.cityId)}&hours=48`
      : `/api/environment/forecast?lat=${top.latitude}&lon=${top.longitude}&name=${encodeURIComponent(top.cityName)}&hours=48`

    const fc = await fetchJson(fcUrl)
    assert(fc.status === 200 && fc.json.ok === true, `48h forecast ${city.query} HTTP 200`)
    assert(fc.json.dataClassification === "FORECAST", `48h forecast ${city.query} classification=FORECAST`)
    assert(fc.json.data?.returnedHours === 48, `48h forecast ${city.query} returnedHours=48`, String(fc.json.data?.returnedHours))
    assert(fc.json.data?.forecastType === "NUMERICAL_WEATHER_MODEL_OUTPUT", `48h forecast ${city.query} NWP label`)

    // d) Air Quality
    const aqUrl = city.cityId
      ? `/api/environment/air-quality?cityId=${encodeURIComponent(city.cityId)}`
      : `/api/environment/air-quality?lat=${top.latitude}&lon=${top.longitude}&name=${encodeURIComponent(top.cityName)}`

    const aq = await fetchJson(aqUrl)
    assert(aq.status === 200 && aq.json.ok === true, `Air quality ${city.query} HTTP 200`)
    assert(aq.json.dataClassification === "MODEL_ESTIMATED", `Air quality ${city.query} classification=MODEL_ESTIMATED`)
    assert(aq.json.data?.aqiStandard?.activeStandard === "US_EPA_AQI", `Air quality ${city.query} US EPA AQI labeled`)
    assert(aq.json.data?.aqiStandard?.isIndianCpcbAqi === false, `Air quality ${city.query} not Indian CPCB AQI`)
    assert(typeof aq.json.data?.current?.pm25 === "number", `Air quality ${city.query} pm25 numeric`)
    assert((aq.json.data?.hourlyForecast?.length ?? 0) >= 48, `Air quality ${city.query} >=48h hourly AQ`)

    citySummary.push({
      city: top.displayName,
      historical: top.availability.historicalData,
      lat: top.latitude,
      lon: top.longitude,
      tempC: cur.json.data?.current?.temperature2m,
      apparentC: cur.json.data?.current?.apparentTemperature,
      rhPct: cur.json.data?.current?.relativeHumidity2m,
      pm25: aq.json.data?.current?.pm25,
      usAqi: aq.json.data?.current?.usAqi,
      forecastHours: fc.json.data?.returnedHours,
    })
  }

  console.log("Tested Indian Cities Summary:")
  console.table(citySummary)

  // 2. Verify caching works (repeat call to Thane current weather should return CACHED)
  const cachedCall = await fetchJson(`/api/environment/current?cityId=thane`)
  assert(cachedCall.status === 200 && cachedCall.json.cache?.status === "CACHED", "Caching: repeat Thane current weather returns CACHED", cachedCall.json.cache?.status)

  // 3. Verify historical bridge (Thane -> SYNTHETIC 60 monthly records; Mysuru -> 404 UNAVAILABLE)
  const histThane = await fetchJson(`/api/environment/historical?cityId=thane&granularity=monthly`)
  assert(histThane.status === 200 && histThane.json.dataClassification === "SYNTHETIC" && histThane.json.data?.recordCount === 60, "Historical Thane: SYNTHETIC 60 monthly records")

  const histMysuru = await fetchJson(`/api/environment/historical?lat=12.2958&lon=76.6394&name=Mysuru&state=Karnataka`)
  assert(histMysuru.status === 404 && histMysuru.json.dataClassification === "UNAVAILABLE", "Historical Mysuru: cleanly returns 404 UNAVAILABLE")

  // 4. Verify invalid location & invalid coordinates handling
  const badCity = await fetchJson(`/api/environment/current?cityId=not_a_real_city_xyz`)
  assert(badCity.status === 400 && badCity.json.ok === false, "Invalid cityId returns HTTP 400")

  const badCoord = await fetchJson(`/api/environment/current?lat=999&lon=72.97`)
  assert(badCoord.status === 400 && badCoord.json.ok === false, "Invalid latitude=999 returns HTTP 400")

  const badQuery = await fetchJson(`/api/environment/locations?q=a`)
  assert(badQuery.status === 400 && badQuery.json.ok === false, "Too-short search query returns HTTP 400")

  // 5. Verify live status endpoint
  const statusRes = await fetchJson(`/api/environment/status?probe=true`)
  assert(statusRes.status === 200 && statusRes.json.ok === true, "Status endpoint ?probe=true HTTP 200")
  const sources = statusRes.json.sources || []
  const byId = Object.fromEntries(sources.map((s) => [s.id, s]))
  assert(byId["historical-weather-data"]?.status === "Synthetic development data", "Status: historical is Synthetic development data")
  assert(byId["future-satellite-data"]?.status === "Not configured", "Status: satellite is Not configured")
  assert(["Available", "Cached"].includes(byId["open-meteo-weather"]?.status), "Status: Open-Meteo weather connected", byId["open-meteo-weather"]?.status)
  assert(["Available", "Cached"].includes(byId["open-meteo-forecast"]?.status), "Status: Open-Meteo forecast connected", byId["open-meteo-forecast"]?.status)
  assert(["Available", "Cached"].includes(byId["open-meteo-air-quality"]?.status), "Status: Open-Meteo air quality connected", byId["open-meteo-air-quality"]?.status)
  assert(["Available", "Cached"].includes(byId["india-location-search"]?.status), "Status: India location search connected", byId["india-location-search"]?.status)

  console.log(`\nStatus Endpoint Sources:`)
  console.table(sources.map((s) => ({ id: s.id, status: s.status, classification: s.classification, latencyMs: s.latencyMs })))

  console.log(`\n=== Verification Result: ${passed} passed, ${failed} failed ===`)
  if (failures.length > 0) {
    console.error("Failures:\n" + failures.map((f) => ` - ${f}`).join("\n"))
    process.exit(1)
  }
}

run().catch((err) => {
  console.error("Verification script crashed:", err)
  process.exit(1)
})
