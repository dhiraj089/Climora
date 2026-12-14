/**
 * Heat Shield India — Phase 5 Environmental Recommendation Engine.
 *
 * STRICT SAFETY & GOVERNANCE RULES:
 *   - Public-facing recommendations use ONLY verified/authentic live weather,
 *     authentic 48-hour NWP forecasts, air quality feeds, and deterministic
 *     scientific heat stress calculations (NOAA HI, Stull Wet-Bulb, Steadman AT).
 *   - NEVER uses synthetic ML outputs to generate public safety advice.
 *   - NEVER guarantees that any activity or time window is completely safe.
 *   - Explicitly surfaces stale or unavailable data limitations.
 *   - Official IMD, NDMA, CPCB, and municipal emergency warnings ALWAYS take priority.
 */
import type {
  AirQualityPayload,
  CurrentWeatherPayload,
  EnvironmentalApiResponse,
  EnvironmentalLocation,
  Forecast48hPayload,
  HourlyForecastPoint,
} from "@/lib/environment"
import { evaluateScientificHeatStress } from "@/lib/predictions/heat-stress-service"
import type { StandardPredictionResponse } from "@/lib/predictions/types"
import type {
  EnvironmentalRecommendationPayload,
  LowerRiskTimeWindow,
  RecommendationPersona,
} from "./types"

const VALID_PERSONAS: RecommendationPersona[] = [
  "general_citizen",
  "student",
  "commuter",
  "outdoor_worker",
  "athlete",
  "urban_planner",
  "environmental_researcher",
]

export function normalizePersona(raw?: string | null): RecommendationPersona {
  const key = (raw ?? "general_citizen").trim().toLowerCase() as RecommendationPersona
  return VALID_PERSONAS.includes(key) ? key : "general_citizen"
}

function getPersonaPrecautions(persona: RecommendationPersona, heatLevel: string): string[] {
  const highHeat = heatLevel === "High" || heatLevel === "Very High" || heatLevel === "Extreme"
  switch (persona) {
    case "outdoor_worker":
      return [
        "Schedule physically demanding tasks during cooler early-morning hours where feasible.",
        "Take regular shaded rest breaks and hydrate with water and oral rehydration electrolytes.",
        ...(highHeat
          ? ["Implement buddy-system monitoring for heat exhaustion symptoms (dizziness, nausea, confusion)."]
          : []),
      ]
    case "athlete":
      return [
        "Adjust training intensity and duration according to ambient heat index and wet-bulb temperature.",
        "Pre-hydrate and favor shaded or early-morning sessions during elevated thermal stress.",
      ]
    case "commuter":
      return [
        "Carry drinking water, wear breathable light-colored clothing, and use shaded waiting areas.",
        "Allow extra travel buffer during heavy forecast rainfall periods.",
      ]
    case "student":
      return [
        "Carry a refillable water bottle and avoid prolonged direct sun exposure during midday transit or recess.",
        "Check school/institution advisories during severe heat or heavy rain alerts.",
      ]
    case "urban_planner":
      return [
        "Prioritize shaded pedestrian corridors, cool roofs, and drinking-water access in high-exposure transit zones.",
        "Use authentic Landsat/MODIS rasters and ground monitoring before committing capital budgets.",
      ]
    case "environmental_researcher":
      return [
        "Distinguish ambient 2m air temperature, NOAA Heat Index, Stull Wet-Bulb, and surface LST in all reporting.",
        "Verify model provenance: live NWP forecasts (MODEL_ESTIMATED/FORECAST) vs offline synthetic ML benchmarks.",
      ]
    default:
      return [
        "Stay hydrated, wear light sun-protective clothing, and seek shade during peak afternoon heat.",
        ...(highHeat
          ? ["Check on elderly family members, young children, and individuals with chronic conditions."]
          : []),
      ]
  }
}

function extractLowerRiskWindows(hourly: HourlyForecastPoint[]): LowerRiskTimeWindow[] {
  if (!hourly || hourly.length === 0) return []
  const windows: LowerRiskTimeWindow[] = []
  let current: HourlyForecastPoint[] = []

  const flush = () => {
    if (current.length >= 2) {
      const temps = current.map((h) => h.temperature2m ?? 0)
      const precips = current.map((h) => h.precipitation ?? 0)
      windows.push({
        startTime: current[0].time,
        endTime: current[current.length - 1].time,
        minTempC: Math.round(Math.min(...temps) * 10) / 10,
        maxTempC: Math.round(Math.max(...temps) * 10) / 10,
        maxPrecipMm: Math.round(Math.max(...precips) * 10) / 10,
        note: "Relatively cooler, drier window in the 48h NWP forecast (lower relative risk, not a safety guarantee).",
      })
    }
    current = []
  }

  for (const hr of hourly) {
    const t = hr.temperature2m
    const p = hr.precipitation ?? 0
    const hourOfDay = Number(hr.time.slice(11, 13))
    const daytimeOrEarly = hourOfDay >= 5 && hourOfDay <= 20
    if (daytimeOrEarly && t !== null && t <= 32.0 && p < 2.0) {
      current.push(hr)
    } else {
      flush()
    }
  }
  flush()
  return windows.slice(0, 4)
}

export function buildEnvironmentalRecommendations(params: {
  location: EnvironmentalLocation
  persona?: string | null
  currentWeather: EnvironmentalApiResponse<CurrentWeatherPayload> | null
  forecast48h: EnvironmentalApiResponse<Forecast48hPayload> | null
  airQuality: EnvironmentalApiResponse<AirQualityPayload> | null
}): StandardPredictionResponse<EnvironmentalRecommendationPayload> {
  const persona = normalizePersona(params.persona)
  const freshnessWarnings: string[] = []

  const curr = params.currentWeather?.ok ? params.currentWeather.data?.current ?? null : null
  const fcHourly = params.forecast48h?.ok ? params.forecast48h.data?.hourly ?? [] : []
  const aqCurr = params.airQuality?.ok ? params.airQuality.data?.current ?? null : null

  if (!curr) {
    freshnessWarnings.push("Live current weather data is currently unavailable.")
  } else if (params.currentWeather?.freshness === "STALE") {
    freshnessWarnings.push(
      `Current weather data is STALE (fetched ${params.currentWeather.fetchTimestamp}); verify with official IMD updates.`
    )
  }
  if (fcHourly.length === 0) {
    freshnessWarnings.push("48-hour weather forecast is currently unavailable.")
  } else if (params.forecast48h?.freshness === "STALE") {
    freshnessWarnings.push(
      `48-hour forecast is STALE (fetched ${params.forecast48h.fetchTimestamp}).`
    )
  }
  if (!aqCurr) {
    freshnessWarnings.push("Air quality data is currently unavailable.")
  } else if (params.airQuality?.freshness === "STALE") {
    freshnessWarnings.push(
      `Air quality data is STALE (fetched ${params.airQuality.fetchTimestamp}).`
    )
  }

  const heatStress = evaluateScientificHeatStress({
    cityId: params.location.historicalCityId,
    displayName: params.location.displayName,
    state: params.location.stateName,
    latitude: params.location.latitude,
    longitude: params.location.longitude,
    airTempC: curr?.temperature2m ?? null,
    relativeHumidityPct: curr?.relativeHumidity2m ?? null,
    windSpeed10mKmh: curr?.windSpeed10m ?? null,
    nwpApparentTempC: curr?.apparentTemperature ?? null,
  })

  const heatLevel = String((heatStress.results as Record<string, any>).heatStressCategory ?? "Unavailable")
  const precautions = getPersonaPrecautions(persona, heatLevel)
  const windows = extractLowerRiskWindows(fcHourly)

  const usAqi = aqCurr?.usAqi ?? null
  const pm25 = aqCurr?.pm25 ?? null
  let aqiGuidance = "Air quality data is unavailable; consult official CPCB / SAFAR bulletins."
  if (usAqi !== null) {
    if (usAqi <= 50) aqiGuidance = `US AQI ${usAqi} (Good): Standard outdoor air quality precautions.`
    else if (usAqi <= 100) aqiGuidance = `US AQI ${usAqi} (Moderate): Sensitive individuals should monitor symptoms during prolonged outdoor exertion.`
    else if (usAqi <= 150) aqiGuidance = `US AQI ${usAqi} (Unhealthy for Sensitive Groups): Children, older adults, and people with respiratory/cardiac conditions should reduce prolonged heavy outdoor exertion.`
    else if (usAqi <= 200) aqiGuidance = `US AQI ${usAqi} (Unhealthy): Consider reducing strenuous outdoor activity and wearing a well-fitted N95/KN95 respirator if exposed.`
    else aqiGuidance = `US AQI ${usAqi} (Very Unhealthy / Hazardous): Minimize outdoor exposure and follow official CPCB / local health advisories.`
  }

  const rain24h =
    fcHourly.length > 0
      ? Math.round(fcHourly.slice(0, 24).reduce((acc, h) => acc + (h.precipitation ?? 0), 0) * 100) / 100
      : null
  const rain48h =
    fcHourly.length > 0
      ? Math.round(fcHourly.slice(0, 48).reduce((acc, h) => acc + (h.precipitation ?? 0), 0) * 100) / 100
      : null

  let rainGuidance = "48-hour rainfall forecast is unavailable."
  if (rain24h !== null) {
    if (rain24h >= 64.5) {
      rainGuidance = `Heavy forecast rainfall (${rain24h} mm in 24h): Monitor official IMD/municipal flood alerts, avoid flooded underpasses, and allow extra commute margin. Note: rainfall forecast alone does not predict exact road-level waterlogging.`
    } else if (rain24h >= 15.6) {
      rainGuidance = `Moderate forecast rainfall (${rain24h} mm in 24h): Carry rain protection and anticipate slower traffic.`
    } else if (rain24h > 0) {
      rainGuidance = `Light forecast rainfall (${rain24h} mm in 24h): Minor showers possible.`
    } else {
      rainGuidance = "No significant rainfall indicated in the next 24-hour forecast."
    }
  }

  const alertExplanations = [
    "Heat Index (NOAA Rothfusz 1990) estimates combined heat and humidity discomfort when T >= 26.7 °C and RH >= 40%.",
    "Wet-Bulb Temperature (Stull 2011) reflects evaporative cooling limits; high wet-bulb values increase heat-stress risk even at moderate air temperatures.",
    "UTCI is reported as UNAVAILABLE unless genuine Mean Radiant Temperature (Tmrt) is available.",
  ]

  const inputSources: string[] = []
  if (curr) inputSources.push("Open-Meteo NWP Current Weather (MODEL_ESTIMATED)")
  if (fcHourly.length > 0) inputSources.push("Open-Meteo NWP 48-Hour Forecast (FORECAST)")
  if (aqCurr) inputSources.push("Open-Meteo CAMS Air Quality (MODEL_ESTIMATED)")
  inputSources.push("Scientific Human Heat Stress Formulas (NOAA 1990, Stull 2011, Steadman 1994)")

  const payload: EnvironmentalRecommendationPayload = {
    persona,
    dataFreshnessWarnings: freshnessWarnings,
    officialWarningPriorityNotice:
      "Official IMD (India Meteorological Department), NDMA, CPCB, and local municipal emergency warnings ALWAYS take priority over automated recommendations.",
    safetyGuaranteeDisclaimer:
      "Lower-risk windows and precautions are informational guidance based on forecast models; NO activity or time window is guaranteed to be completely safe.",
    outdoorActivityGuidance: {
      status: curr ? "AVAILABLE" : "UNAVAILABLE",
      heatRiskLevel: heatLevel,
      summary: String((heatStress.results as Record<string, any>).outdoorGuidance ?? "Unavailable"),
      precautions,
    },
    lowerRiskTimeWindows48h: {
      status: fcHourly.length > 0 ? "AVAILABLE" : "UNAVAILABLE",
      windows,
      note:
        windows.length > 0
          ? "Derived strictly from the authentic 48-hour Open-Meteo NWP forecast (daytime/early hours with T <= 32 °C and precip < 2 mm/h)."
          : "No qualifying cooler/drier daytime window found in the next 48 hours, or forecast unavailable.",
    },
    airQualityAwareness: {
      status: aqCurr ? "AVAILABLE" : "UNAVAILABLE",
      usAqi,
      pm25UgM3: pm25,
      guidance: aqiGuidance,
    },
    rainfallPreparedness: {
      status: fcHourly.length > 0 ? "AVAILABLE" : "UNAVAILABLE",
      forecast24hMm: rain24h,
      forecast48hMm: rain48h,
      guidance: rainGuidance,
    },
    environmentalAlertExplanations: alertExplanations,
    ...(persona === "urban_planner" || persona === "environmental_researcher"
      ? {
          greenInfrastructurePlanning: [
            "Prioritize shaded pedestrian corridors, cool roofs, and native tree canopy along high-exposure transit corridors.",
            "Integrate permeable pavements and blue-green stormwater corridors for monsoon co-benefits.",
            "Validate site-specific interventions with authentic thermal satellite imagery and ground sensors.",
          ],
        }
      : {}),
    syntheticModelOutputsUsed: false,
  }

  return {
    location: {
      cityId: params.location.historicalCityId,
      displayName: params.location.displayName,
      state: params.location.stateName,
      latitude: params.location.latitude,
      longitude: params.location.longitude,
    },
    predictionTimestamp: new Date().toISOString(),
    targetPeriod: "current_to_48h",
    inputDataSources: inputSources,
    dataClassification: curr || fcHourly.length > 0 ? "FORECAST" : "UNAVAILABLE",
    modelName: "Environmental Recommendation Engine",
    modelVersion: "1.0.0",
    results: payload,
    units: {
      temperature: "°C",
      rainfall: "mm",
      pm25: "µg/m³",
      aqi: "US AQI",
    },
    uncertainty: {
      available: false,
      method: "Rule-based guidance over NWP/CAMS forecasts; subject to NWP forecast uncertainty",
      isRealWorldCalibrated: false,
    },
    validationStatus: "AWAITING_REAL_DATA_VALIDATION",
    knownLimitations: [
      "Derived solely from authentic NWP/CAMS feeds and deterministic scientific heat stress formulas; zero synthetic ML outputs are used.",
      "Does not guarantee that any outdoor activity or time window is completely safe.",
      "Official IMD, NDMA, and CPCB emergency warnings always take precedence.",
    ],
  }
}
