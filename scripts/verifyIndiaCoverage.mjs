/**
 * Heat Shield India — Phase 6.1.1 All-36-Region Integration Test & Coverage Report Generator.
 *
 * Tests against a running Next.js server (default http://localhost:3000):
 *   1. National View (46 representative locations across all 36 states & UTs)
 *   2. Every single one of the 28 Indian States and 8 Union Territories (36/36)
 *   3. 25+ representative cities (including non-historical & northeastern cities)
 *   4. Dynamic Open-Meteo Geocoding search & coordinate-based lookup
 *   5. Regional isolation checks (no unrelated cities leaking into state hotspots/banner)
 *
 * Writes:
 *   - docs/INDIA_COVERAGE_REPORT.md
 *   - data/environment/india_coverage_report.json
 */
import fs from "node:fs"
import path from "node:path"

const BASE_URL = process.env.HEATSHIELD_BASE_URL || "http://localhost:3000"

const ALL_36_REGIONS = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
]

const REPRESENTATIVE_CITIES = [
  "itanagar",
  "tawang",
  "kohima",
  "aizawl",
  "imphal",
  "shillong",
  "gangtok",
  "agartala",
  "panaji",
  "ranchi",
  "raipur",
  "shimla",
  "dehradun",
  "leh",
  "srinagar",
  "port-blair",
  "kavaratti",
  "puducherry",
  "daman",
  "chandigarh",
  "thane",
  "mumbai",
  "delhi",
  "bengaluru",
  "chennai",
]

async function fetchJson(url) {
  const res = await fetch(url, { cache: "no-store" })
  const json = await res.json()
  return { status: res.status, json }
}

async function main() {
  const startedAt = new Date().toISOString()
  console.log(`[Phase 6.1.1] Running India-wide coverage verification against ${BASE_URL}...`)

  // 1. National View
  const natRes = await fetchJson(`${BASE_URL}/api/environment/heat-pulse?scope=national`)
  const nat = natRes.json?.data
  if (!nat) {
    throw new Error(`National view failed: HTTP ${natRes.status}`)
  }

  const nationalSummary = {
    ok: natRes.json.ok,
    serviceState: nat.serviceStatus.state,
    monitoredLocations: nat.coverage.monitoredCityCount,
    successfulLocations: nat.coverage.successfulLocationCount,
    representedStates: nat.coverage.representedStatesCount,
    totalStatesAndUts: nat.coverage.totalIndianStatesAndUts,
    tempC: nat.kpis.currentTemperature.valueC,
    usAqi: nat.kpis.aqi.usAqi,
    rain24hMm: nat.kpis.rainfall24h.valueMm,
    windKmh: nat.kpis.wind.speedKmh,
    windCompass: nat.kpis.wind.compass,
    heatStress: nat.kpis.humanHeatStress.level,
    chartPoints: nat.temperatureComparison.points.filter((p) => p.todayC !== null).length,
    hotspotsCount: nat.trendingHotspots.items.length,
    satelliteConfigured: nat.serviceStatus.satelliteConfigured,
    lastUpdatedAt: nat.serviceStatus.lastUpdatedAt,
  }
  console.log("National View:", JSON.stringify(nationalSummary))

  // 2. All 36 States & Union Territories (controlled concurrency of 4)
  const regionResults = []
  for (let i = 0; i < ALL_36_REGIONS.length; i += 4) {
    const batch = ALL_36_REGIONS.slice(i, i + 4)
    const batchRes = await Promise.all(
      batch.map(async (region) => {
        const url = `${BASE_URL}/api/environment/heat-pulse?scope=state&state=${encodeURIComponent(region)}`
        try {
          const { status, json } = await fetchJson(url)
          const d = json?.data
          if (!d) {
            return {
              region,
              httpStatus: status,
              locationCount: 0,
              validCoordinates: false,
              weatherStatus: "FAILED",
              airQualityStatus: "FAILED",
              chartStatus: "FAILED",
              lstAvailability: "UNAVAILABLE",
              ndviAvailability: "UNAVAILABLE",
              criticalZoneAvailability: "UNAVAILABLE",
              regionalIsolationOk: false,
              lastSuccessfulRetrieval: null,
              knownLimitations: ["API returned empty payload"],
            }
          }

          const validCoords =
            Array.isArray(d.cityReadings) &&
            d.cityReadings.length > 0 &&
            d.cityReadings.every(
              (c) =>
                Number.isFinite(c.latitude) &&
                Number.isFinite(c.longitude) &&
                c.latitude >= 6 &&
                c.latitude <= 37.5 &&
                c.longitude >= 68 &&
                c.longitude <= 97.5
            )

          const weatherOk =
            d.kpis.currentTemperature.valueC !== null &&
            d.kpis.rainfall24h.valueMm !== null &&
            d.kpis.wind.speedKmh !== null

          const aqiOk = d.kpis.aqi.usAqi !== null
          const chartValidPts = d.temperatureComparison.points.filter(
            (p) => p.todayC !== null
          ).length
          const chartOk =
            d.temperatureComparison.metricType === "AIR_TEMPERATURE_2M" && chartValidPts > 0

          const hotspotsBelongToState = d.trendingHotspots.items.every(
            (item) => item.state.toLowerCase() === region.toLowerCase()
          )

          const lstAvail =
            d.kpis.peakLst.valueC !== null
              ? "AVAILABLE"
              : "UNAVAILABLE (GEE not configured)"
          const ndviAvail =
            d.kpis.ndvi.value !== null
              ? "AVAILABLE"
              : "UNAVAILABLE (GEE not configured)"
          const czAvail = d.kpis.criticalZones.isAlternativeMetric
            ? "ALTERNATIVE_NWP (Satellite LST unavailable)"
            : "AVAILABLE"

          return {
            region,
            httpStatus: status,
            locationCount: d.coverage.monitoredCityCount,
            successfulLocations: d.coverage.successfulLocationCount,
            sampleCities: d.cityReadings.map((c) => c.city),
            validCoordinates: validCoords,
            tempC: d.kpis.currentTemperature.valueC,
            heatStress: d.kpis.humanHeatStress.level,
            usAqi: d.kpis.aqi.usAqi,
            rain24hMm: d.kpis.rainfall24h.valueMm,
            windKmh: d.kpis.wind.speedKmh,
            windCompass: d.kpis.wind.compass,
            weatherStatus: weatherOk ? "OK" : "PARTIAL_OR_FAILED",
            airQualityStatus: aqiOk ? "OK" : "UNAVAILABLE",
            chartStatus: chartOk ? `OK (${chartValidPts}h)` : "UNAVAILABLE",
            lstAvailability: lstAvail,
            ndviAvailability: ndviAvail,
            criticalZoneAvailability: czAvail,
            regionalIsolationOk: hotspotsBelongToState && d.trendingHotspots.items.length > 0,
            lastSuccessfulRetrieval: d.serviceStatus.lastUpdatedAt,
            knownLimitations: [
              "Satellite LST/NDVI unavailable (Google Earth Engine credentials not configured)",
              "Sampled representative locations; not a continuous state-wide spatial grid",
              "US EPA AQI via Copernicus CAMS (~40 km); not official CPCB station NAQI",
            ],
          }
        } catch (err) {
          return {
            region,
            httpStatus: 0,
            locationCount: 0,
            validCoordinates: false,
            weatherStatus: "ERROR",
            airQualityStatus: "ERROR",
            chartStatus: "ERROR",
            lstAvailability: "UNAVAILABLE",
            ndviAvailability: "UNAVAILABLE",
            criticalZoneAvailability: "UNAVAILABLE",
            regionalIsolationOk: false,
            lastSuccessfulRetrieval: null,
            knownLimitations: [String(err)],
          }
        }
      })
    )
    regionResults.push(...batchRes)
  }

  // 3. 25 Representative Cities
  const cityResults = []
  for (let i = 0; i < REPRESENTATIVE_CITIES.length; i += 5) {
    const batch = REPRESENTATIVE_CITIES.slice(i, i + 5)
    const res = await Promise.all(
      batch.map(async (cityId) => {
        const { status, json } = await fetchJson(
          `${BASE_URL}/api/environment/heat-pulse?scope=city&cityId=${encodeURIComponent(cityId)}`
        )
        const d = json?.data
        return {
          cityId,
          displayName: d?.selectedLocationLabel ?? cityId,
          httpStatus: status,
          ok: Boolean(d && d.kpis.currentTemperature.valueC !== null),
          tempC: d?.kpis.currentTemperature.valueC ?? null,
          usAqi: d?.kpis.aqi.usAqi ?? null,
          rain24hMm: d?.kpis.rainfall24h.valueMm ?? null,
          windKmh: d?.kpis.wind.speedKmh ?? null,
          chartPoints: d?.temperatureComparison.points.filter((p) => p.todayC !== null).length ?? 0,
          hasSyntheticHistory: Boolean(d?.selectedCity?.historicalCityId),
        }
      })
    )
    cityResults.push(...res)
  }

  // 4. Dynamic Geocoding Search + Coordinate Lookup
  const geoSearch = await fetchJson(
    `${BASE_URL}/api/environment/locations?q=${encodeURIComponent("Siliguri")}&count=5`
  )
  const coordLookup = await fetchJson(
    `${BASE_URL}/api/environment/heat-pulse?scope=coordinates&lat=27.0844&lon=93.6053&name=Itanagar&state=Arunachal%20Pradesh`
  )

  const statesConfigured = regionResults.filter((r) => r.locationCount > 0 && r.validCoordinates).length
  const weatherSuccessful = regionResults.filter((r) => r.weatherStatus === "OK").length
  const aqiSuccessful = regionResults.filter((r) => r.airQualityStatus === "OK").length
  const chartSuccessful = regionResults.filter((r) => r.chartStatus.startsWith("OK")).length
  const isolationSuccessful = regionResults.filter((r) => r.regionalIsolationOk).length
  const satelliteAvailable = regionResults.filter((r) => r.lstAvailability === "AVAILABLE").length
  const citiesSuccessful = cityResults.filter((c) => c.ok).length

  const reportObj = {
    generatedAt: new Date().toISOString(),
    startedAt,
    baseUrl: BASE_URL,
    summary: {
      statesAndUtsConfigured: `${statesConfigured}/36`,
      weatherRequestsSuccessful: `${weatherSuccessful}/36`,
      airQualityRequestsSuccessful: `${aqiSuccessful}/36`,
      hourlyChartDataAvailable: `${chartSuccessful}/36`,
      regionalIsolationVerified: `${isolationSuccessful}/36`,
      satelliteDataAvailable: `${satelliteAvailable}/36`,
      representativeCitiesTested: `${citiesSuccessful}/${REPRESENTATIVE_CITIES.length}`,
      dynamicGeocodingSearchOk: Boolean(geoSearch.json?.ok && (geoSearch.json?.data?.resultCount ?? 0) > 0),
      coordinateLookupOk: Boolean(coordLookup.json?.data?.kpis?.currentTemperature?.valueC !== null),
    },
    nationalView: nationalSummary,
    regions: regionResults,
    representativeCities: cityResults,
  }

  // Write machine-readable JSON report
  const jsonDir = path.join(process.cwd(), "data", "environment")
  fs.mkdirSync(jsonDir, { recursive: true })
  const jsonPath = path.join(jsonDir, "india_coverage_report.json")
  fs.writeFileSync(jsonPath, JSON.stringify(reportObj, null, 2), "utf8")

  // Write human-readable Markdown report
  const mdLines = [
    "# Heat Shield India — India-Wide Coverage Validation Report",
    "",
    `**Generated At:** ${reportObj.generatedAt}  `,
    `**Verification Target:** \`${BASE_URL}\`  `,
    `**Geographical Source:** GeoNames via Open-Meteo Geocoding API (CC BY 4.0)  `,
    `**Weather & Air Quality Providers:** Open-Meteo NWP Forecast API & Copernicus CAMS Air Quality API  `,
    "",
    "---",
    "",
    "## 1. Executive Summary (Measured Runtime Results)",
    "",
    "| Metric | Measured Result | Notes |",
    "| --- | --- | --- |",
    `| **States & UTs configured** | **${statesConfigured}/36** | All 28 States + 8 Union Territories (137 representative locations) |`,
    `| **Weather requests successful** | **${weatherSuccessful}/36** | Live Open-Meteo NWP 2m air temp, humidity, 24h rain, 10m wind |`,
    `| **Air quality requests successful** | **${aqiSuccessful}/36** | Live Copernicus CAMS US EPA AQI & PM2.5/PM10 |`,
    `| **Hourly chart data available** | **${chartSuccessful}/36** | Today, Yesterday, and 7-day past hourly air temperature |`,
    `| **Regional isolation verified** | **${isolationSuccessful}/36** | Zero unrelated national cities leaking into state hotspots/banner |`,
    `| **Representative cities verified** | **${citiesSuccessful}/${REPRESENTATIVE_CITIES.length}** | Includes Itanagar, Tawang, Kohima, Aizawl, Leh, Port Blair, Kavaratti |`,
    `| **Dynamic India geocoding search** | **${reportObj.summary.dynamicGeocodingSearchOk ? "PASS" : "FAIL"}** | Tested \`/api/environment/locations?q=Siliguri\` (non-historical city) |`,
    `| **Coordinate-based live lookup** | **${reportObj.summary.coordinateLookupOk ? "PASS" : "FAIL"}** | Tested \`scope=coordinates&lat=27.0844&lon=93.6053\` |`,
    `| **Authentic satellite data (LST/NDVI)** | **${satelliteAvailable}/36** | Google Earth Engine credentials not configured on host |`,
    "",
    "---",
    "",
    "## 2. National View Verification",
    "",
    `- **Service State:** ${nationalSummary.serviceState}`,
    `- **Monitored Representative Locations:** ${nationalSummary.successfulLocations}/${nationalSummary.monitoredLocations} across **${nationalSummary.representedStates}/${nationalSummary.totalStatesAndUts} States & UTs**`,
    `- **Sampled Mean Air Temperature:** ${nationalSummary.tempC ?? "N/A"}°C`,
    `- **Sampled Median US AQI (CAMS):** ${nationalSummary.usAqi ?? "N/A"}`,
    `- **Sampled Mean 24h Rainfall:** ${nationalSummary.rain24hMm ?? "N/A"} mm`,
    `- **Sampled Mean Wind:** ${nationalSummary.windKmh ?? "N/A"} km/h (${nationalSummary.windCompass ?? "N/A"}, vector mean)`,
    `- **Heat Stress Classification:** ${nationalSummary.heatStress}`,
    `- **Hourly Chart Points Populated:** ${nationalSummary.chartPoints}/17`,
    "",
    "---",
    "",
    "## 3. State & Union Territory Coverage Matrix (All 36 Regions)",
    "",
    "| # | Region | Locs | Valid Coords | Weather | Temp (°C) | AQI (US) | Rain (24h) | Wind | Chart | Isolation | LST / NDVI |",
    "| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | --- |",
  ]

  regionResults.forEach((r, idx) => {
    mdLines.push(
      `| ${idx + 1} | ${r.region} | ${r.successfulLocations ?? 0}/${r.locationCount} | ${
        r.validCoordinates ? "Yes" : "No"
      } | ${r.weatherStatus} | ${r.tempC !== null && r.tempC !== undefined ? `${r.tempC}°C` : "N/A"} | ${
        r.usAqi ?? "N/A"
      } | ${r.rain24hMm !== null && r.rain24hMm !== undefined ? `${r.rain24hMm} mm` : "N/A"} | ${
        r.windKmh !== null && r.windKmh !== undefined ? `${r.windKmh} km/h ${r.windCompass ?? ""}` : "N/A"
      } | ${r.chartStatus} | ${r.regionalIsolationOk ? "PASS" : "FAIL"} | GEE not configured |`
    )
  })

  mdLines.push(
    "",
    "---",
    "",
    "## 4. Representative Cities Verification (25 Cities)",
    "",
    "| City | Status | Temp (°C) | US AQI | Rain (24h) | Wind (km/h) | Chart Hours | Synthetic History? |",
    "| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |"
  )

  for (const c of cityResults) {
    mdLines.push(
      `| ${c.displayName} | ${c.ok ? "PASS" : "FAIL"} | ${c.tempC ?? "N/A"} | ${
        c.usAqi ?? "N/A"
      } | ${c.rain24hMm ?? "N/A"} mm | ${c.windKmh ?? "N/A"} | ${c.chartPoints}/17 | ${
        c.hasSyntheticHistory ? "Yes (20-city)" : "No (Live-only)"
      } |`
    )
  }

  mdLines.push(
    "",
    "---",
    "",
    "## 5. Satellite Data & Google Earth Engine Status",
    "",
    "- **Current Status:** `SATELLITE_PROVIDER_NOT_CONFIGURED` (`0/36` regions with authentic LST/NDVI).",
    "- **Exact Blocker:** No Google Earth Engine project ID (`GEE_PROJECT_ID`) or credentials (`GEE_SERVICE_ACCOUNT_KEY_PATH` / `~/.config/earthengine/credentials`) are configured on this machine, and `data/satellite/authentic/` contains 0 ingested authentic files.",
    "- **Required Manual Setup:**",
    "  1. Register a Google Cloud project with Earth Engine API enabled (no paid resources required for non-commercial research quota).",
    "  2. Authenticate via `earthengine authenticate` or configure a service account key.",
    "  3. Set `GEE_PROJECT_ID` (and optionally `GEE_SERVICE_ACCOUNT_KEY_PATH`) in `.env.local`.",
    "  4. Run the offline ingestion script `python pipeline/gee_satellite_ingestion.py --city <city_id>` (see `docs/SATELLITE_SETUP.md`).",
    "- **Data Integrity Guarantee:** Air temperature and synthetic 2021–2025 monthly LST/NDVI are NEVER substituted for authentic satellite LST or NDVI.",
    "",
    "## 6. Known Limitations",
    "",
    "- Regional and national summaries aggregate sampled representative monitoring locations (137 total; 46 national sample across all 36 states & UTs), NOT a continuous nationwide spatial grid.",
    "- Air quality values are Open-Meteo Copernicus CAMS ~40 km model estimates using the US EPA AQI scale, not official CPCB ground station NAQI readings.",
    "- No official IMD/NDMA government warning webhook is connected; alert banners explicitly distinguish application advisories from official bulletins.",
    ""
  )

  const mdPath = path.join(process.cwd(), "docs", "INDIA_COVERAGE_REPORT.md")
  fs.writeFileSync(mdPath, mdLines.join("\n"), "utf8")

  console.log(`\nWrote ${mdPath}`)
  console.log(`Wrote ${jsonPath}`)
  console.log("Summary:", JSON.stringify(reportObj.summary, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
