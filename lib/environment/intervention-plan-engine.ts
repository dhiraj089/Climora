/**
 * Climora — Phase 7.0 Personal Weather Preparation Recommendation Engine.
 *
 * Pure, deterministic, multi-factor rule-based engine.
 * Shared identically by Desktop and Mobile layouts and unit-testable with fixtures.
 *
 * STRICT PRINCIPLES:
 * - Never classifies air temperature alone as an official heatwave/cold wave.
 * - Never treats missing data (null) as favorable or zero; genuine 0 stays 0.
 * - Severe hazard guidance takes priority over routine clothing/comfort advice.
 * - No unsupported medical diagnoses, no medication prescriptions, no universal water-volume prescriptions.
 * - Clearly distinguishes general environmental preparation from official IMD/NDMA/CPCB warnings.
 * - Recognizes Indian regional diversity (e.g., Tamil Nadu NE monsoon in Oct–Nov, Himalayan winter snow only in snow-prone regions).
 */

import type {
  ActionNowCard,
  AdvisoryBannerData,
  DataSourceStatus,
  DetailedTempBand,
  EmergencyChecklistItem,
  EmergencyContactItem,
  EmergencyScenarioGuide,
  EnvironmentalSnapshotInput,
  HistoricalMonthlyClimateInput,
  InterventionPlanPayload,
  InterventionSeason,
  MonthlyPlanDetail,
  PrepCategoryRecommendation,
  ReminderRecommendation,
  RiskGuidanceRow,
  RiskSeverity,
  SeasonalPlanCard,
  TemperatureBandClassification,
  TemperatureRangeCard,
  TemperatureRangeId,
  UserProfileId,
  WeatherMood,
} from "./intervention-plan-types"

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const

const MONTH_SHORTS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const

const HIMALAYAN_SNOW_STATES = new Set([
  "jammu and kashmir",
  "ladakh",
  "himachal pradesh",
  "uttarakhand",
  "sikkim",
  "arunachal pradesh",
])

const NE_MONSOON_POST_MONSOON_RAIN_STATES = new Set([
  "tamil nadu",
  "puducherry",
  "andhra pradesh",
  "kerala",
  "andaman and nicobar islands",
  "lakshadweep",
])

const COASTAL_HUMID_STATES = new Set([
  "maharashtra",
  "goa",
  "karnataka",
  "kerala",
  "tamil nadu",
  "andhra pradesh",
  "odisha",
  "west bengal",
  "gujarat",
  "puducherry",
  "andaman and nicobar islands",
  "lakshadweep",
  "dadra and nagar haveli and daman and diu",
])

export function getSeasonForMonth(month: number): InterventionSeason {
  if (month === 12 || month === 1 || month === 2) return "winter"
  if (month >= 3 && month <= 5) return "summer"
  if (month >= 6 && month <= 9) return "monsoon"
  return "post_monsoon"
}

/**
 * Classifies temperature into both the 3-card overview range (<20, 20-30, >30)
 * and the 7 detailed internal preparation bands.
 * Uses air temperature for the primary band and notes apparent temperature when elevated.
 */
export function getTemperaturePreparationBand(
  tempC: number | null,
  apparentTempC: number | null = null
): TemperatureBandClassification {
  if (tempC === null || !Number.isFinite(tempC)) {
    return {
      rangeId: "20_to_30",
      rangeLabel: "Temperature Unavailable",
      detailedBand: "moderate",
      shortBadge: "Unavailable",
      subLabel: "Live temperature pending",
      guidanceTitle: "General Weather Preparation",
      explanation:
        "Live temperature data is currently unavailable. Check local conditions before heading outdoors.",
    }
  }

  let rangeId: TemperatureRangeId = "20_to_30"
  let rangeLabel = "20°C – 30°C"
  if (tempC < 20) {
    rangeId = "below_20"
    rangeLabel = "Below 20°C"
  } else if (tempC > 30) {
    rangeId = "above_30"
    rangeLabel = "Above 30°C"
  }

  const effectiveTemp =
    apparentTempC !== null && Number.isFinite(apparentTempC)
      ? Math.max(tempC, apparentTempC)
      : tempC

  let detailedBand: DetailedTempBand
  let shortBadge: string
  let subLabel: string
  let guidanceTitle: string
  let explanation: string

  if (tempC < 0) {
    detailedBand = "freezing"
    shortBadge = "Freezing Conditions"
    subLabel = "below 0°C"
    guidanceTitle = "Freezing-Condition Preparation"
    explanation =
      "Sub-zero air temperature. Insulated thermal layers, wind protection, and safe indoor heating precautions are essential."
  } else if (tempC < 10) {
    detailedBand = "cold"
    shortBadge = "Cold Weather"
    subLabel = "0°C to <10°C"
    guidanceTitle = "Cold-Weather Preparation"
    explanation =
      "Cold ambient conditions. Wear warm multi-layered clothing, protect extremities, and monitor early-morning fog or chill."
  } else if (tempC < 20) {
    detailedBand = "cool"
    shortBadge = "Cool Conditions"
    subLabel = "10°C to <20°C"
    guidanceTitle = "Cool-Weather Preparation"
    explanation =
      "Cool conditions. Comfortable light layering or a light jacket helps adapt to morning/evening chill."
  } else if (tempC <= 30) {
    detailedBand = "moderate"
    if (effectiveTemp >= 31) {
      shortBadge = "Moderate Heat"
      subLabel = `feels like ${effectiveTemp.toFixed(1)}°C`
      guidanceTitle = "Moderate Temperature with Warm Feels-Like"
      explanation =
        "Air temperature is in the 20°C–30°C range, but humidity or sun raises the feels-like temperature. Stay hydrated and check other hazards."
    } else if (tempC >= 28) {
      shortBadge = "Moderate Heat"
      subLabel = "28°C – 30°C"
      guidanceTitle = "Moderate-to-Warm Preparation"
      explanation =
        "Mildly warm conditions near the upper end of the 20°C–30°C range. Light breathable clothing and regular hydration help stay comfortable."
    } else {
      shortBadge = "Moderate Range"
      subLabel = "20°C – 30°C"
      guidanceTitle = "Moderate-Temperature Preparation"
      explanation =
        "General moderate temperature range. Still check rainfall, air quality, and wind before planning outdoor activity."
    }
  } else if (tempC <= 35) {
    detailedBand = "warm"
    shortBadge = "Warm Conditions"
    subLabel = "above 30°C"
    guidanceTitle = "Warm-Weather Preparation"
    explanation =
      "Warm daytime conditions above 30°C. Use sun protection, wear breathable light fabrics, and keep water handy."
  } else if (tempC <= 40) {
    detailedBand = "elevated_heat"
    shortBadge = "Elevated Heat"
    subLabel = "above 35°C"
    guidanceTitle = "Elevated Heat Preparation"
    explanation =
      "Elevated ambient heat above 35°C. Limit direct midday sun exposure, pace physical exertion, and monitor local heat advisories."
  } else {
    detailedBand = "extreme_heat"
    shortBadge = "Extreme Heat Caution"
    subLabel = "above 40°C"
    guidanceTitle = "Enhanced Extreme-Temperature Precautions"
    explanation =
      "Very high air temperature above 40°C. Minimize outdoor exposure during peak afternoon hours, keep indoor spaces shaded/ventilated, and follow official IMD advisories."
  }

  return {
    rangeId,
    rangeLabel,
    detailedBand,
    shortBadge,
    subLabel,
    guidanceTitle,
    explanation,
  }
}

export function isRainWeatherCode(code: number | null): boolean {
  if (code === null) return false
  return (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    (code >= 95 && code <= 99)
  )
}

export function isSnowWeatherCode(code: number | null): boolean {
  if (code === null) return false
  return (code >= 71 && code <= 77) || code === 85 || code === 86
}

export function isThunderstormCode(code: number | null): boolean {
  if (code === null) return false
  return code >= 95 && code <= 99
}

export function isFogCode(code: number | null): boolean {
  if (code === null) return false
  return code === 45 || code === 48
}

function classifyMood(
  snap: EnvironmentalSnapshotInput,
  band: TemperatureBandClassification
): WeatherMood {
  const activeRain =
    (snap.rainMm !== null && snap.rainMm >= 0.5) ||
    (snap.precipitationMm !== null && snap.precipitationMm >= 0.5) ||
    isRainWeatherCode(snap.weatherCode)

  const activeSnow =
    (snap.snowfallCm !== null && snap.snowfallCm > 0) ||
    isSnowWeatherCode(snap.weatherCode)

  if (activeSnow || band.detailedBand === "freezing" || band.detailedBand === "cold") {
    return "cold"
  }
  if (activeRain) {
    return "rainy"
  }
  if (snap.usAqi !== null && snap.usAqi >= 151) {
    return "polluted"
  }
  if (
    band.detailedBand === "elevated_heat" ||
    band.detailedBand === "extreme_heat" ||
    band.detailedBand === "warm" ||
    (snap.apparentTemperatureC !== null && snap.apparentTemperatureC >= 34)
  ) {
    return "hot"
  }
  if (band.detailedBand === "cool") {
    return "cold"
  }
  return "moderate"
}

export const VERIFIED_INDIA_EMERGENCY_CONTACTS: EmergencyContactItem[] = [
  {
    number: "112",
    label: "National Emergency Response (ERSS)",
    description: "Unified pan-India emergency helpline for police, fire, and medical assistance.",
    source: "Ministry of Home Affairs, Govt. of India (ERSS-112)",
  },
  {
    number: "108",
    label: "Emergency Ambulance & Medical Response",
    description: "Emergency medical transport and acute illness response across Indian states.",
    source: "National Health Mission / State EMS",
  },
  {
    number: "1078",
    label: "NDMA National Disaster Helpline",
    description: "Disaster management helpline for floods, cyclones, landslides, and severe weather.",
    source: "National Disaster Management Authority (NDMA)",
  },
  {
    number: "1070",
    label: "State Emergency Operations Center",
    description: "State-level disaster control room for local flood, storm, and relief advisories.",
    source: "State Disaster Management Authority (SDMA)",
  },
  {
    number: "101",
    label: "Fire & Rescue Services",
    description: "Emergency rescue during structural hazards, electrical fires, or storm damage.",
    source: "India Fire & Emergency Services",
  },
]

export const EMERGENCY_SCENARIOS: EmergencyScenarioGuide[] = [
  {
    id: "extreme_heat",
    title: "Extreme Heat & Heat Stress",
    severityHint: "heat",
    whenToAct: "When ambient or feels-like temperature rises sharply, or an official IMD heat advisory is issued.",
    immediateSteps: [
      "Move to a shaded, cool, or well-ventilated indoor space immediately.",
      "Sip cool drinking water steadily; loosen tight clothing and apply a cool damp cloth to neck, wrists, or forehead.",
      "Check on elderly relatives, children, and outdoor workers.",
    ],
    avoidActions: [
      "Do not continue strenuous outdoor exertion during peak heat hours.",
      "Never leave children, elderly persons, or pets inside a parked vehicle.",
    ],
    whenToSeekHelp:
      "Call 108 or 112 immediately if someone shows confusion, fainting, rapid pulse, hot dry skin, or persistent vomiting.",
  },
  {
    id: "heavy_rain",
    title: "Heavy Rainfall & Waterlogging",
    severityHint: "rain",
    whenToAct: "During intense downpours, poor drainage buildup, or official IMD rainfall warnings.",
    immediateSteps: [
      "Stay indoors or move to higher ground if water begins pooling near ground-floor entries.",
      "Switch off main electrical supply if water approaches power sockets or appliances.",
      "Keep emergency documents, medicines, and phone chargers in waterproof pouches.",
    ],
    avoidActions: [
      "Do not walk, cycle, or drive through moving or knee-deep floodwater—open drains and live wires may be hidden.",
      "Avoid parking under old trees or unstable hoardings.",
    ],
    whenToSeekHelp:
      "Contact 112 or 1070/1078 if stranded by rising water or if electrical hazards occur.",
  },
  {
    id: "thunderstorm",
    title: "Thunderstorms & Lightning",
    severityHint: "storm",
    whenToAct: "When thunder is heard, lightning is visible, or convective storm alerts are active.",
    immediateSteps: [
      "Take shelter inside a sturdy enclosed building or hard-topped vehicle with windows closed.",
      "Unplug sensitive electronics and stay away from windows, metal pipes, and open terraces.",
      "Wait at least 30 minutes after the last thunder before resuming outdoor activity.",
    ],
    avoidActions: [
      "Do not shelter under isolated trees, metal sheds, or open water bodies.",
      "Avoid using wired electrical appliances during active lightning.",
    ],
    whenToSeekHelp:
      "Call 112 or 108 immediately for any lightning injury or storm-related trauma.",
  },
  {
    id: "flooding",
    title: "Urban & Riverine Flooding",
    severityHint: "flood",
    whenToAct: "When local authorities issue flood alerts or water levels rise rapidly in low-lying areas.",
    immediateSteps: [
      "Follow official municipal or SDMA evacuation routes early.",
      "Store clean drinking water and keep battery-powered lighting ready.",
      "Stay tuned to official IMD and district disaster updates.",
    ],
    avoidActions: [
      "Never cross submerged bridges, underpasses, or fast-flowing streets.",
      "Avoid consuming flood-contaminated water or unwashed produce.",
    ],
    whenToSeekHelp:
      "Call 1078 (NDMA), 1070 (State EOC), or 112 for rescue assistance.",
  },
  {
    id: "severe_cold",
    title: "Severe Cold & Hypothermia Risk",
    severityHint: "cold",
    whenToAct: "During sub-zero temperatures, sharp overnight chills, or cold-wave conditions.",
    immediateSteps: [
      "Wear dry, multi-layered insulated clothing covering head, ears, hands, and feet.",
      "Keep living spaces draft-free and ensure safe, well-ventilated indoor heating.",
      "Consume warm meals and warm beverages to maintain comfort.",
    ],
    avoidActions: [
      "Never burn charcoal, coal, or unvented fuel heaters inside a closed room (carbon monoxide hazard).",
      "Do not remain in wet clothing during cold or windy weather.",
    ],
    whenToSeekHelp:
      "Call 108 or 112 if someone experiences uncontrollable shivering, slurred speech, numbness, or drowsiness.",
  },
  {
    id: "poor_visibility",
    title: "Dense Fog & Poor Visibility",
    severityHint: "visibility",
    whenToAct: "When morning/night fog reduces visibility below 1 km or during winter highway commutes.",
    immediateSteps: [
      "Delay non-essential early-morning road travel until visibility improves.",
      "Use low-beam headlights and fog lamps while maintaining extra following distance.",
      "Check official rail, flight, and highway advisories before departing.",
    ],
    avoidActions: [
      "Do not use high-beam headlights in dense fog (glare reduces visibility further).",
      "Avoid sudden lane changes or stopping on active highway lanes.",
    ],
    whenToSeekHelp:
      "Call 112 for road emergencies or accidents during low-visibility conditions.",
  },
  {
    id: "severe_air",
    title: "Severe Air Pollution Episodes",
    severityHint: "air",
    whenToAct: "When US AQI or CPCB AQI reaches Unhealthy / Very Poor / Severe levels.",
    immediateSteps: [
      "Shift strenuous exercise and outdoor play indoors.",
      "Wear a well-fitting N95/FFP2 particulate respirator when outdoor exposure is unavoidable.",
      "Close outdoor-facing windows during peak smog hours if indoor temperature remains comfortable; use HEPA filtration if available.",
    ],
    avoidActions: [
      "Avoid outdoor jogging or heavy exertion near busy traffic corridors during smog peaks.",
      "Do not assume cloth masks filter fine PM2.5 particles effectively.",
    ],
    whenToSeekHelp:
      "Seek prompt medical attention or call 108 for severe shortness of breath, chest tightness, or persistent wheezing.",
  },
]

const PROFILE_NOTES: Record<
  UserProfileId,
  { title: string; subtitle: string; focusPoints: string[] }
> = {
  individuals: {
    title: "For Individuals",
    subtitle: "Everyday personal preparation for outdoor, indoor, and daily errands.",
    focusPoints: [
      "Balances comfort, hydration, clothing, and daily outdoor timing.",
      "Highlights practical carry items based on live weather and 24–48h forecast.",
    ],
  },
  commuters: {
    title: "For Commuters",
    subtitle: "Transit-focused essentials, weather shifts, rain protection, and visibility prep.",
    focusPoints: [
      "Prioritizes hands-free weather gear, electronics protection, and buffer time.",
      "Tracks evening temperature drops, rain forecasts, fog visibility, and roadside AQI.",
    ],
  },
  families: {
    title: "For Families",
    subtitle: "Household readiness and outing preparation for children and adults together.",
    focusPoints: [
      "Adds extra hydration, shade/rain backup gear, and home-environment checks.",
      "Flags sensitive-group air quality and peak sun windows for family outings.",
    ],
  },
  seniors: {
    title: "For Senior Citizens",
    subtitle: "Extra caution during heat, cold, rain, and poor air quality episodes.",
    focusPoints: [
      "Encourages avoiding peak heat/cold exposure and slippery wet walkways.",
      "Reminds users to follow official advisories and personal healthcare guidance.",
    ],
  },
}

function buildWhatToDoNow(
  snap: EnvironmentalSnapshotInput,
  band: TemperatureBandClassification,
  profile: UserProfileId
): ActionNowCard[] {
  const cards: ActionNowCard[] = []
  const temp = snap.temperatureC
  const apparent = snap.apparentTemperatureC ?? temp
  const rainNow = (snap.rainMm ?? 0) >= 0.5 || (snap.precipitationMm ?? 0) >= 0.5 || isRainWeatherCode(snap.weatherCode)
  const heavyRainNow = (snap.rainMm ?? 0) >= 7.5 || (snap.precipitationMm ?? 0) >= 7.5
  const rainSoon =
    (snap.forecastRainProbMaxPct ?? 0) >= 55 || (snap.forecastRainSum24hMm ?? 0) >= 4
  const thunderNowOrSoon = isThunderstormCode(snap.weatherCode) || snap.forecastThunderstormRisk
  const snowNow = (snap.snowfallCm ?? 0) > 0 || isSnowWeatherCode(snap.weatherCode)
  const poorAqi = snap.usAqi !== null && snap.usAqi >= 151
  const moderateAqi = snap.usAqi !== null && snap.usAqi >= 101 && snap.usAqi < 151
  const windy = (snap.windSpeedKmh ?? 0) >= 28 || (snap.windGustsKmh ?? 0) >= 40
  const lowVis = (snap.visibilityMeters !== null && snap.visibilityMeters <= 2000) || isFogCode(snap.weatherCode)
  const highHumidity = (snap.relativeHumidityPct ?? 0) >= 75
  const hotOrWarm =
    band.detailedBand === "warm" ||
    band.detailedBand === "elevated_heat" ||
    band.detailedBand === "extreme_heat" ||
    (apparent !== null && apparent >= 30.5)
  const coldOrFreezing = band.detailedBand === "freezing" || band.detailedBand === "cold"
  const cool = band.detailedBand === "cool"
  const waterloggingHigh = snap.waterloggingRiskLevel === "high" || snap.waterloggingRiskLevel === "severe"
  const peakWindowText = snap.forecastPeakHeatWindow ?? "peak sun hours"

  const sourceNote = `${snap.weatherStatus} · ${snap.locationName}`

  // Priority 1: Thunderstorm / Flood / Extreme Heat / Freezing
  if (thunderNowOrSoon) {
    cards.push({
      id: "check_alerts_storm",
      title: "Check Storm Alerts",
      shortLabel: "Check Local Alerts",
      iconKey: "alerts",
      tone: "coral",
      priority: 1,
      reason: "Thunderstorm activity is indicated in current or upcoming weather data.",
      details: [
        "Monitor official IMD local warnings before traveling.",
        "Avoid open terraces, water bodies, and isolated trees if thunder approaches.",
      ],
      sourceNote,
    })
  }

  if (heavyRainNow || waterloggingHigh) {
    cards.push({
      id: "avoid_floodwater",
      title: "Avoid Floodwater",
      shortLabel: "Avoid Floodwater",
      iconKey: "flood_avoid",
      tone: "indigo",
      priority: 2,
      reason: heavyRainNow
        ? `Heavy rainfall (${(snap.rainMm ?? snap.precipitationMm ?? 0).toFixed(1)} mm) increases local pooling risk.`
        : "Elevated waterlogging susceptibility is indicated for this area.",
      details: [
        "Avoid walking or driving through stagnant or fast-flowing street water.",
        "Check DrainSafe and local municipal advisories before commuting.",
      ],
      sourceNote,
    })
  }

  // Priority 2: Active Rain or Rain Forecast
  if (rainNow || rainSoon) {
    cards.push({
      id: "carry_umbrella",
      title: "Carry an Umbrella",
      shortLabel: "Carry Umbrella",
      iconKey: "umbrella",
      tone: "blue",
      priority: rainNow ? 3 : 6,
      reason: rainNow
        ? `Active rainfall detected (${snap.weatherLabel}).`
        : `Rain is forecast within 24h (up to ${snap.forecastRainProbMaxPct ?? 60}% probability).`,
      details: [
        "Keep a compact umbrella or raincoat ready before stepping out.",
        "Wear footwear with good grip on wet surfaces.",
      ],
      sourceNote,
    })
  }

  if (rainNow) {
    cards.push({
      id: "rain_protection",
      title: "Wear Rain Protection",
      shortLabel: "Rain Protection",
      iconKey: "raincoat",
      tone: "teal",
      priority: 4,
      reason: `Current weather indicates ${snap.weatherLabel.toLowerCase()}.`,
      details: [
        "Use water-resistant outerwear and quick-drying clothing.",
        "Keep a dry spare layer if commuting long distances.",
      ],
      sourceNote,
    })
    cards.push({
      id: "protect_electronics",
      title: "Protect Electronics",
      shortLabel: "Protect Devices",
      iconKey: "electronics",
      tone: "indigo",
      priority: 5,
      reason: "Active rain can damage phones, laptops, and power banks during transit.",
      details: [
        "Place phones, chargers, and documents inside a waterproof pouch or bag cover.",
        "Avoid charging wet devices or touching damp electrical cords.",
      ],
      sourceNote,
    })
  }

  // Priority 2b: Air quality elevated
  if (poorAqi || moderateAqi) {
    cards.push({
      id: "aqi_protection",
      title: poorAqi ? "Use N95 Mask Outdoors" : "Check Current AQI",
      shortLabel: poorAqi ? "Wear N95 Mask" : "Check AQI",
      iconKey: poorAqi ? "mask" : "aqi_check",
      tone: poorAqi ? "coral" : "amber",
      priority: poorAqi ? 3 : 8,
      reason: `Modeled US AQI is ${snap.usAqi} (${snap.aqiCategory ?? "Elevated"}) in ${snap.locationName}.`,
      details: [
        poorAqi
          ? "Limit strenuous outdoor exertion and consider a well-fitting N95/FFP2 respirator outdoors."
          : "Sensitive groups (children, seniors, respiratory conditions) should pace prolonged outdoor activity.",
        "Note: Masks reduce exposure but do not eliminate all air pollution risk; check official CPCB bulletins.",
      ],
      sourceNote: `${snap.aqiStatus} · ${snap.locationName}`,
    })
  }

  // Priority 2c: Cold / Freezing / Snow
  if (coldOrFreezing || snowNow || cool) {
    cards.push({
      id: "wear_layers",
      title: coldOrFreezing ? "Wear Warm Layers" : "Wear Light Layers",
      shortLabel: coldOrFreezing ? "Warm Layers" : "Wear Layers",
      iconKey: "layers",
      tone: "blue",
      priority: coldOrFreezing ? 3 : 9,
      reason:
        temp !== null
          ? `Current temperature is ${temp.toFixed(1)}°C${apparent !== null ? ` (feels like ${apparent.toFixed(1)}°C)` : ""}.`
          : "Cool to cold conditions indicated.",
      details: coldOrFreezing
        ? [
            "Layer thermal innerwear with an insulated outer jacket, warm socks, and head/ear protection.",
            "Keep clothing dry to retain warmth.",
          ]
        : [
            "Wear comfortable breathable layers with a light jacket or cardigan for cooler breeze.",
            "Check overnight lows if returning late.",
          ],
      sourceNote,
    })

    if (coldOrFreezing || snowNow) {
      cards.push({
        id: "keep_dry",
        title: "Keep Yourself Dry",
        shortLabel: "Stay Dry & Warm",
        iconKey: "keep_dry",
        tone: "teal",
        priority: 4,
        reason: snowNow
          ? "Snowfall conditions increase rapid heat loss if clothing becomes damp."
          : "Damp clothing in cold weather increases discomfort and chill risk.",
        details: [
          "Change out of damp socks or outer layers promptly.",
          "Use water-resistant footwear if roads are frosty or wet.",
        ],
        sourceNote,
      })
      cards.push({
        id: "overnight_chill",
        title: "Check Overnight Lows",
        shortLabel: "Check Night Temp",
        iconKey: "thermometer_cold",
        tone: "indigo",
        priority: 6,
        reason:
          snap.forecastMinTempC !== null
            ? `Overnight minimum is forecast near ${snap.forecastMinTempC.toFixed(1)}°C.`
            : "Nighttime temperatures typically drop further after sunset.",
        details: [
          "Prepare warm bedding and draft-free sleeping spaces before nightfall.",
          "Ensure any room heater is used safely with proper ventilation.",
        ],
        sourceNote,
      })
    }
  }

  if (lowVis) {
    cards.push({
      id: "check_visibility",
      title: "Check Visibility",
      shortLabel: "Visibility Caution",
      iconKey: "fog_eye",
      tone: "indigo",
      priority: 5,
      reason:
        snap.visibilityMeters !== null
          ? `Reported visibility is ${(snap.visibilityMeters / 1000).toFixed(1)} km.`
          : "Fog or mist conditions may reduce road visibility.",
      details: [
        "Allow extra commute time and use low-beam/fog lights if driving.",
        "Check official transit updates before early-morning travel.",
      ],
      sourceNote,
    })
  }

  if (windy) {
    cards.push({
      id: "wind_exposure",
      title: "Prepare for Wind",
      shortLabel: "Wind Caution",
      iconKey: "wind_shield",
      tone: "teal",
      priority: 7,
      reason: `Wind speeds around ${Math.round(snap.windSpeedKmh ?? 0)} km/h${snap.windGustsKmh ? ` (gusts ${Math.round(snap.windGustsKmh)} km/h)` : ""}.`,
      details: [
        "Secure loose balcony items and use a wind-resistant outer layer if outdoors.",
        "Watch for blowing dust or falling branches during gusts.",
      ],
      sourceNote,
    })
  }

  // Priority 3: Heat / Warm / Moderate comfort actions (matching approved reference cards!)
  if (hotOrWarm || band.detailedBand === "moderate") {
    cards.push({
      id: "stay_hydrated",
      title: "Stay Hydrated",
      shortLabel: "Stay Hydrated",
      iconKey: "water_bottle",
      tone: "blue",
      priority: hotOrWarm ? 4 : 10,
      reason:
        apparent !== null
          ? `Feels like ${apparent.toFixed(1)}°C${highHumidity ? ` with ${Math.round(snap.relativeHumidityPct!)}% humidity` : ""}.`
          : "Regular hydration supports daily comfort.",
      details: [
        "Sip safe drinking water regularly throughout the day, especially before and after going outdoors.",
        "Follow personal medical advice if you have any fluid restrictions.",
      ],
      sourceNote,
    })

    if (!rainNow && (hotOrWarm || (snap.uvIndex !== null && snap.uvIndex >= 4) || snap.isDay !== false)) {
      cards.push({
        id: "sun_protection",
        title: "Use Sun Protection",
        shortLabel: "Use Sun Protection",
        iconKey: "sun_hat",
        tone: "amber",
        priority: hotOrWarm ? 5 : 11,
        reason:
          snap.uvIndex !== null
            ? `UV index is around ${snap.uvIndex.toFixed(1)} with ${snap.weatherLabel.toLowerCase()} skies.`
            : `Daytime exposure under ${snap.weatherLabel.toLowerCase()} conditions.`,
        details: [
          "Wear a wide-brimmed hat or cap, UV-protective sunglasses, and suitable sunscreen on exposed skin.",
          "Seek shaded walkways where available.",
        ],
        sourceNote,
      })
    }

    if (!rainNow && !coldOrFreezing) {
      cards.push({
        id: "light_clothes",
        title: "Wear Light & Breathable Clothes",
        shortLabel: "Wear Light Clothes",
        iconKey: "shirt",
        tone: "green",
        priority: hotOrWarm ? 6 : 12,
        reason:
          temp !== null
            ? `Ambient temperature is ${temp.toFixed(1)}°C${highHumidity ? " with humid air" : ""}.`
            : "Breathable fabrics support airflow and comfort.",
        details: [
          "Choose loose, light-colored cotton or linen clothing that allows sweat to evaporate.",
          profile === "commuters"
            ? "Pick comfortable footwear and breathable layers for transit."
            : "Keep a light extra layer handy if entering heavily air-conditioned spaces.",
        ],
        sourceNote,
      })
    }

    cards.push({
      id: "keep_indoor_cool",
      title: "Keep Indoor Cool",
      shortLabel: "Keep Indoor Cool",
      iconKey: "home_cool",
      tone: "teal",
      priority: hotOrWarm ? 7 : 13,
      reason: hotOrWarm
        ? "Shading sun-facing windows reduces indoor heat buildup during warm hours."
        : "Good cross-ventilation helps keep indoor rooms comfortable.",
      details: [
        "Draw curtains or blinds on sun-facing windows during peak afternoon heat.",
        "Ventilate rooms during cooler morning or evening hours if outdoor air quality permits.",
      ],
      sourceNote,
    })

    cards.push({
      id: "avoid_heavy_activity",
      title: hotOrWarm ? "Avoid Heavy Activity" : "Pace Outdoor Activity",
      shortLabel: "Avoid Heavy Activity",
      subtitle: hotOrWarm && snap.forecastPeakHeatWindow ? `(${snap.forecastPeakHeatWindow})` : undefined,
      iconKey: "avoid_activity",
      tone: "coral",
      priority: hotOrWarm ? 8 : 14,
      reason:
        hotOrWarm
          ? `Higher heat load expected around ${peakWindowText}${snap.safeOutdoorWindowLabel ? `; cooler window near ${snap.safeOutdoorWindowLabel}` : ""}.`
          : snap.safeOutdoorWindowNote ?? "Schedule intense workouts during more comfortable forecast periods.",
      details: [
        hotOrWarm
          ? `Shift strenuous outdoor work or workouts away from ${peakWindowText}.`
          : "Check Safe Hours for the most comfortable outdoor timing window today.",
        profile === "seniors"
          ? "Take frequent seated shade breaks and avoid rushing outdoors."
          : "Listen to your body and take shade/water breaks whenever needed.",
      ],
      sourceNote,
    })
  }

  // Always ensure we have at least 5 relevant, non-duplicate cards sorted by priority
  if (cards.length < 5) {
    const fallbacks: ActionNowCard[] = [
      {
        id: "check_local_alerts",
        title: "Check Local Alerts",
        shortLabel: "Check Alerts",
        iconKey: "alerts",
        tone: "amber",
        priority: 20,
        reason: "Weather conditions can shift quickly; official IMD/CPCB updates always take precedence.",
        details: [
          "Review Risk Horizon and official local advisories before long trips.",
        ],
        sourceNote,
      },
      {
        id: "stay_hydrated_general",
        title: "Stay Hydrated",
        shortLabel: "Stay Hydrated",
        iconKey: "water_bottle",
        tone: "blue",
        priority: 21,
        reason: "Maintaining hydration is helpful across cold, rainy, and warm weather alike.",
        details: [
          "Keep safe drinking water accessible throughout the day.",
        ],
        sourceNote,
      },
      {
        id: "keep_indoor_comfortable",
        title: "Keep Indoor Safe",
        shortLabel: "Home Readiness",
        iconKey: "home_cool",
        tone: "teal",
        priority: 22,
        reason: "Adjust indoor ventilation and shelter to match current outdoor conditions.",
        details: [
          "Keep windows sealed during heavy rain or severe smog, and ventilate when outdoor conditions are favorable.",
        ],
        sourceNote,
      },
      {
        id: "check_overnight_general",
        title: "Check Evening Temp",
        shortLabel: "Evening Temp",
        iconKey: "thermometer_cold",
        tone: "indigo",
        priority: 23,
        reason:
          snap.forecastMinTempC !== null
            ? `Overnight low is forecast near ${snap.forecastMinTempC.toFixed(1)}°C.`
            : "Temperatures can drop noticeably after sunset.",
        details: [
          "Keep a light jacket or extra layer handy if returning after dusk.",
        ],
        sourceNote,
      },
      {
        id: "check_aqi_general",
        title: "Check Air Quality",
        shortLabel: "Check AQI",
        iconKey: "aqi_check",
        tone: "green",
        priority: 24,
        reason:
          snap.usAqi !== null
            ? `Current modeled US AQI is ${snap.usAqi} (${snap.aqiCategory ?? "Modeled"}).`
            : "Check PureAir and CPCB updates before prolonged outdoor exertion.",
        details: [
          "Review PureAir if planning an outdoor run or commute along busy roads.",
        ],
        sourceNote,
      },
    ]
    for (const fb of fallbacks) {
      if (cards.length >= 5) break
      if (!cards.some((c) => c.iconKey === fb.iconKey)) {
        cards.push(fb)
      }
    }
  }

  // Deduplicate by id and sort by priority, take top 5
  const seen = new Set<string>()
  return cards
    .sort((a, b) => a.priority - b.priority)
    .filter((c) => {
      if (seen.has(c.id)) return false
      seen.add(c.id)
      return true
    })
    .slice(0, 5)
}

function buildPrepCategories(
  snap: EnvironmentalSnapshotInput,
  band: TemperatureBandClassification,
  profile: UserProfileId
): PrepCategoryRecommendation[] {
  const temp = snap.temperatureC
  const apparent = snap.apparentTemperatureC ?? temp
  const rainNow = (snap.rainMm ?? 0) >= 0.5 || (snap.precipitationMm ?? 0) >= 0.5 || isRainWeatherCode(snap.weatherCode)
  const rainSoon = (snap.forecastRainProbMaxPct ?? 0) >= 50 || (snap.forecastRainSum24hMm ?? 0) >= 3
  const snowNow = (snap.snowfallCm ?? 0) > 0 || isSnowWeatherCode(snap.weatherCode)
  const poorAqi = snap.usAqi !== null && snap.usAqi >= 151
  const elevatedAqi = snap.usAqi !== null && snap.usAqi >= 101
  const windy = (snap.windSpeedKmh ?? 0) >= 25 || (snap.windGustsKmh ?? 0) >= 38
  const lowVis = (snap.visibilityMeters !== null && snap.visibilityMeters <= 2000) || isFogCode(snap.weatherCode)
  const eveningCooler =
    temp !== null &&
    snap.forecastEveningTempC !== null &&
    temp - snap.forecastEveningTempC >= 5 &&
    snap.forecastEveningTempC < 21
  const season = getSeasonForMonth(snap.currentMonth)

  // 1. WHAT TO WEAR
  let wearSummary = "Light, breathable clothing (cotton or linen)."
  const wearBullets: string[] = []
  let wearReason =
    temp !== null
      ? `Based on ${temp.toFixed(1)}°C${apparent !== null ? ` (feels like ${apparent.toFixed(1)}°C)` : ""} and ${snap.weatherLabel.toLowerCase()}.`
      : "Based on current seasonal conditions."

  if (band.detailedBand === "freezing" || band.detailedBand === "cold" || snowNow) {
    wearSummary =
      band.detailedBand === "freezing" || snowNow
        ? "Insulated thermal layers, warm coat, gloves, and winter cap."
        : "Warm layered clothing, insulated jacket, and warm socks."
    wearBullets.push(
      "Start with a breathable thermal base layer and add a warm mid-layer plus windproof jacket.",
      "Protect ears, hands, and feet with a cap, gloves, and warm socks.",
      "Choose closed, insulated, non-slip footwear."
    )
  } else if (rainNow) {
    wearSummary = "Raincoat or water-resistant outerwear, quick-drying clothes, and non-slip footwear."
    wearBullets.push(
      "Wear water-resistant outerwear or a breathable raincoat over quick-drying fabrics.",
      "Avoid heavy denim or long trailing hems that absorb street water.",
      "Use sturdy, non-slip sandals or water-resistant shoes."
    )
  } else if (band.detailedBand === "cool") {
    wearSummary = "Comfortable layered clothing with a light jacket or cardigan."
    wearBullets.push(
      "A light jacket, sweatshirt, or full-sleeve cotton shirt is comfortable without heavy winter bulk.",
      "Layering lets you adjust easily between sunny afternoons and cooler evenings."
    )
    if (windy) {
      wearBullets.push("Add a light windbreaker to reduce wind chill.")
    }
  } else if (
    band.detailedBand === "warm" ||
    band.detailedBand === "elevated_heat" ||
    band.detailedBand === "extreme_heat"
  ) {
    wearSummary = "Lightweight, loose, breathable cotton or linen with sun-protective hat."
    wearBullets.push(
      "Choose loose-fitting, light-colored cotton or linen clothing to aid airflow.",
      "Add a wide-brimmed hat or cap when walking in direct sunlight.",
      "Wear breathable, comfortable footwear."
    )
  } else {
    wearSummary = "Light, breathable clothing (cotton or linen)."
    wearBullets.push(
      "Comfortable cotton or linen clothing works well for moderate 20°C–30°C temperatures.",
      "Choose breathable footwear suited to your daily walk or commute."
    )
  }

  if (eveningCooler) {
    wearBullets.push(
      `Temperatures are forecast to dip near ${snap.forecastEveningTempC?.toFixed(1)}°C later—keep a light layer handy.`
    )
    wearReason += ` Evening drop to ~${snap.forecastEveningTempC?.toFixed(1)}°C expected.`
  }
  if (rainSoon && !rainNow) {
    wearBullets.push("Rain is possible later today—prefer quick-drying fabrics and slip-resistant shoes.")
  }
  if (profile === "commuters") {
    wearBullets.push("Commuter tip: Pick crease-resistant, quick-drying clothes suitable for transit.")
  } else if (profile === "seniors") {
    wearBullets.push("Senior tip: Prioritize easy-to-wear breathable layers and stable, non-slip footwear.")
  }

  // 2. WHAT TO EAT / DRINK
  let eatSummary = "Hydrating foods like fruits, salads, curd and light meals."
  const eatBullets: string[] = []
  let eatReason = "General seasonal food and hydration guidance tailored to ambient weather."

  if (band.detailedBand === "freezing" || band.detailedBand === "cold" || season === "winter") {
    eatSummary = "Warm meals, soups, dal, seasonal vegetables, and steady hydration."
    eatBullets.push(
      "Prefer freshly cooked warm meals such as soups, dal, khichdi, and seasonal vegetables.",
      "Continue sipping water or warm herbal/plain drinks—thirst signals can feel lower in cold weather.",
      "Maintain balanced, nutritious meal timing."
    )
    eatReason = "Cool/cold weather favors warm, balanced meals alongside regular hydration."
  } else if (rainNow || season === "monsoon") {
    eatSummary = "Freshly prepared warm meals, safe drinking water, and washed produce."
    eatBullets.push(
      "Prioritize freshly cooked meals and clean, safe drinking water (boiled or filtered where needed).",
      "Wash fruits and leafy vegetables thoroughly before eating.",
      "Prefer light, freshly prepared warm foods during damp, humid weather."
    )
    eatReason = "Wet/humid conditions benefit from food hygiene, safe water, and fresh preparation."
  } else if (
    band.detailedBand === "warm" ||
    band.detailedBand === "elevated_heat" ||
    band.detailedBand === "extreme_heat" ||
    season === "summer"
  ) {
    eatSummary = "Hydrating foods like water-rich fruits, salads, curd, and light meals."
    eatBullets.push(
      "Drink safe water steadily throughout the day rather than waiting until very thirsty.",
      "Include water-rich seasonal fruits (e.g., watermelon, cucumber, citrus), salads, or curd according to preference.",
      "Prefer lighter, balanced meals during peak afternoon warmth."
    )
    eatReason = "Warm conditions increase fluid loss through perspiration."
  } else {
    eatSummary = "Balanced meals, seasonal fruits and vegetables, and steady hydration."
    eatBullets.push(
      "Enjoy balanced home-style meals with seasonal fruits and vegetables.",
      "Keep regular water intake steady through outdoor and indoor hours."
    )
  }

  const eatCautionNote =
    "General nutrition and hydration guidance only—not medical advice. If you have a medically prescribed fluid or dietary restriction, follow your healthcare professional's guidance."

  // 3. WHAT TO CARRY
  const carryItems: Array<{ id: string; label: string; category: "carry" }> = []
  const carryBullets: string[] = []
  const carryParts: string[] = []

  carryItems.push({ id: "carry_water", label: "Refillable water bottle", category: "carry" })
  carryParts.push("Water bottle")
  carryBullets.push("Carry a refillable bottle of safe drinking water.")

  if (rainNow || rainSoon) {
    carryItems.push({ id: "carry_umbrella", label: "Umbrella or compact raincoat", category: "carry" })
    carryItems.push({ id: "carry_waterproof", label: "Waterproof pouch / bag cover for phone & electronics", category: "carry" })
    carryParts.push("umbrella", "waterproof bag cover")
    carryBullets.push(
      rainNow
        ? "Pack an umbrella or raincoat—rain is active now."
        : "Pack an umbrella—rain is forecast later today.",
      "Carry a waterproof cover or zip pouch for phone and electronics."
    )
  }

  if (
    !rainNow &&
    (band.detailedBand === "warm" ||
      band.detailedBand === "elevated_heat" ||
      band.detailedBand === "extreme_heat" ||
      band.detailedBand === "moderate")
  ) {
    carryItems.push({ id: "carry_hat", label: "Cap or wide-brimmed hat", category: "carry" })
    carryItems.push({ id: "carry_sunglasses", label: "UV-protective sunglasses", category: "carry" })
    carryParts.push("cap/hat", "sunglasses")
    carryBullets.push("Pack a cap/hat and sunglasses for daytime glare and sun exposure.")
    if (band.detailedBand !== "moderate" || (snap.uvIndex ?? 0) >= 5) {
      carryItems.push({ id: "carry_sunscreen", label: "Sunscreen for exposed skin", category: "carry" })
      carryBullets.push("Keep broad-spectrum sunscreen handy for extended outdoor time.")
    }
  }

  if (band.detailedBand === "freezing" || band.detailedBand === "cold" || eveningCooler) {
    carryItems.push({
      id: "carry_layer",
      label: band.detailedBand === "freezing" || band.detailedBand === "cold" ? "Warm jacket, scarf & gloves" : "Light jacket or shawl for evening",
      category: "carry",
    })
    carryParts.push(band.detailedBand === "freezing" || band.detailedBand === "cold" ? "warm scarf & gloves" : "light evening layer")
    carryBullets.push(
      band.detailedBand === "freezing" || band.detailedBand === "cold"
        ? "Carry warm gloves, scarf, and wind-resistant outer layer."
        : "Carry a light jacket for cooler evening temperatures."
    )
  }

  if (poorAqi || elevatedAqi) {
    carryItems.push({
      id: "carry_mask",
      label: "Well-fitting N95/FFP2 particulate mask",
      category: "carry",
    })
    carryParts.push("N95 mask")
    carryBullets.push(
      `Pack a well-fitting N95/FFP2 mask (current US AQI: ${snap.usAqi ?? "elevated"}).`
    )
  }

  carryItems.push({
    id: "carry_first_aid",
    label: "Small personal first-aid & emergency contact card",
    category: "carry",
  })
  carryParts.push("small first-aid kit")
  carryBullets.push("Keep a charged phone, basic first-aid items, and emergency contacts handy.")

  if (profile === "families") {
    carryItems.push({ id: "carry_family_extra", label: "Extra drinking water & spare dry wipes/cloth", category: "carry" })
    carryBullets.push("Family tip: Pack extra water and a light spare layer for children.")
  }

  const carrySummary = `${carryParts.slice(0, 4).join(", ")}.`

  // 4. OUTDOOR SAFETY
  const outdoorBullets: string[] = []
  let outdoorSummary = snap.safeOutdoorWindowLabel
    ? `More comfortable window around ${snap.safeOutdoorWindowLabel}.`
    : "Check current hazards and Safe Hours before outdoor plans."

  if (snap.safeOutdoorWindowLabel) {
    outdoorBullets.push(
      `Relatively suitable outdoor period: ${snap.safeOutdoorWindowLabel} (${snap.safeOutdoorWindowNote ?? "based on 48h forecast; not a safety guarantee"}).`
    )
  } else {
    outdoorBullets.push(
      "No clearly lower-risk outdoor window is highlighted right now—check Safe Hours before scheduling strenuous activity."
    )
  }
  if (snap.forecastPeakHeatWindow) {
    outdoorBullets.push(`Higher heat period expected around ${snap.forecastPeakHeatWindow}—prefer shade and lighter exertion.`)
  }
  if (rainNow || rainSoon) {
    outdoorBullets.push(
      `Rainfall expected (${snap.forecastRainSum24hMm !== null ? `~${snap.forecastRainSum24hMm.toFixed(1)} mm in 24h` : "watch local radar"})—avoid waterlogged stretches.`
    )
  }
  if (poorAqi || elevatedAqi) {
    outdoorBullets.push(
      `Air quality is ${snap.aqiCategory ?? "elevated"} (US AQI ${snap.usAqi})—adjust strenuous outdoor exercise.`
    )
  } else if (snap.usAqi === null) {
    outdoorBullets.push("Air quality data is currently unavailable—check local CPCB updates if sensitive.")
  }
  if (lowVis) {
    outdoorBullets.push("Reduced visibility detected—use caution during early-morning walks or cycling.")
  }
  if (windy) {
    outdoorBullets.push(`Gusty winds (~${Math.round(snap.windGustsKmh ?? snap.windSpeedKmh ?? 0)} km/h)—watch for dust and falling branches.`)
  }

  // 5. HOME CARE
  const homeBullets: string[] = []
  let homeSummary = "Balance shade, safe ventilation, and indoor comfort."

  if (
    band.detailedBand === "warm" ||
    band.detailedBand === "elevated_heat" ||
    band.detailedBand === "extreme_heat"
  ) {
    homeSummary = "Shade sun-facing windows, reduce indoor heat sources, and ventilate in cooler hours."
    homeBullets.push(
      "Close curtains/blinds on sun-facing windows during peak afternoon heat.",
      "Minimize unnecessary heat-generating appliances during midday hours.",
      poorAqi
        ? "Outdoor AQI is elevated—balance cooling with indoor air filtration rather than sealing rooms into dangerous heat."
        : "Open windows for cross-ventilation during cooler early-morning or late-evening hours."
    )
  } else if (rainNow || rainSoon) {
    homeSummary = "Check roof/window seals, protect electronics, and keep accessible drains clear."
    homeBullets.push(
      "Inspect window latches, balcony drains, and roof edges safely before heavy rain.",
      "Keep electrical sockets, extension cords, and appliances dry and elevated.",
      "Monitor local flood or municipal advisories if in a low-lying area."
    )
  } else if (band.detailedBand === "freezing" || band.detailedBand === "cold") {
    homeSummary = "Reduce cold drafts, prepare warm bedding, and follow safe heating practices."
    homeBullets.push(
      "Seal window/door drafts to retain indoor warmth overnight.",
      "Use safe, well-ventilated heating—never burn charcoal or unvented fuel indoors.",
      "Keep warm blankets and dry indoor footwear ready."
    )
  } else {
    homeSummary = poorAqi
      ? "Adjust window ventilation for outdoor AQI and use indoor filtration if available."
      : "Maintain comfortable cross-ventilation and inspect seasonal home readiness."
    homeBullets.push(
      poorAqi
        ? "Limit outdoor air entry during peak smog hours while ensuring rooms stay thermally comfortable."
        : "Use natural cross-ventilation during pleasant hours to keep indoor air fresh.",
      "Keep an emergency torch, charged power bank, and basic first-aid kit accessible."
    )
  }

  // 6. COMMUTE / TRAVEL
  const travelBullets: string[] = []
  let travelSummary = "Carry weather essentials and check live conditions before heading out."

  if (rainNow || rainSoon || snap.waterloggingRiskLevel === "high" || snap.waterloggingRiskLevel === "severe") {
    travelSummary = "Allow extra travel time, carry rain gear, and avoid flooded roads."
    travelBullets.push(
      "Allow extra transit time for wet-road slowdowns.",
      "Avoid entering flooded underpasses or waterlogged streets.",
      "Check official local transit and municipal updates before departing."
    )
  } else if (lowVis) {
    travelSummary = "Check fog/visibility conditions and allow extra transit time."
    travelBullets.push(
      "Use low-beam headlights and fog lamps in low visibility; avoid sudden maneuvers.",
      "Check official rail, flight, and highway status before early-morning travel."
    )
  } else if (
    band.detailedBand === "elevated_heat" ||
    band.detailedBand === "extreme_heat"
  ) {
    travelSummary = "Carry water, use shaded waiting areas, and avoid prolonged peak-sun transit."
    travelBullets.push(
      "Carry drinking water and sun protection for any walking or waiting segments.",
      "Never leave passengers or pets in a parked vehicle."
    )
  } else {
    travelBullets.push(
      "Carry weather-appropriate essentials (water bottle, light layer or sun gear).",
      "Check current rainfall, AQI, and official transit updates before long journeys."
    )
  }
  if (poorAqi) {
    travelBullets.push("Keep vehicle windows closed with cabin recirculation on during heavy roadside smog.")
  }

  const supportingFactors = [
    temp !== null ? `Air temp: ${temp.toFixed(1)}°C` : "Air temp: Unavailable",
    apparent !== null ? `Feels like: ${apparent.toFixed(1)}°C` : "Feels like: Unavailable",
    snap.relativeHumidityPct !== null ? `Humidity: ${Math.round(snap.relativeHumidityPct)}%` : "Humidity: Unavailable",
    snap.usAqi !== null ? `US AQI: ${snap.usAqi} (${snap.aqiCategory ?? "Modeled"})` : "AQI: Unavailable",
  ]

  return [
    {
      id: "wear",
      title: "What to Wear",
      desktopTitle: "What to Wear",
      shortSummary: wearSummary,
      reason: wearReason,
      bullets: wearBullets,
      checklistItems: [
        { id: "chk_wear_outfit", label: wearSummary, category: "wear" },
      ],
      supportingFactors,
      relatedTab: "analytics",
      relatedTabLabel: "Open Heat Pulse",
    },
    {
      id: "carry",
      title: "What to Carry",
      desktopTitle: "What to Carry",
      shortSummary: carrySummary,
      reason: rainNow || rainSoon
        ? "Updated for active or forecast rainfall alongside daily essentials."
        : poorAqi
        ? "Includes respiratory protection due to elevated AQI."
        : "Matched to current temperature, sun, and forecast shifts.",
      bullets: carryBullets,
      checklistItems: carryItems,
      supportingFactors,
      relatedTab: "rainfall",
      relatedTabLabel: "Check RainFlow",
    },
    {
      id: "eat_drink",
      title: "What to Eat / Drink",
      desktopTitle: "What to Eat",
      shortSummary: eatSummary,
      reason: eatReason,
      bullets: eatBullets,
      checklistItems: [
        { id: "chk_hydrate_plan", label: "Keep safe drinking water & light seasonal food ready", category: "eat_drink" },
      ],
      supportingFactors,
      cautionNote: eatCautionNote,
    },
    {
      id: "outdoor_safety",
      title: "Outdoor Safety",
      desktopTitle: "Outdoor Safety",
      shortSummary: outdoorSummary,
      reason: snap.safeHoursStatus === "Unavailable"
        ? "Safe Hours forecast unavailable; using current snapshot."
        : "Integrated with Safe Hours 48h suitability & multi-hazard checks.",
      bullets: outdoorBullets,
      checklistItems: [
        { id: "chk_safe_hours", label: "Check Safe Hours before outdoor activity", category: "outdoor_safety" },
      ],
      supportingFactors,
      relatedTab: "forecast",
      relatedTabLabel: "Open Safe Hours",
    },
    {
      id: "home_care",
      title: "Home Care",
      desktopTitle: "Home Care",
      shortSummary: homeSummary,
      reason: "Balances thermal comfort, rain/drain readiness, and indoor air quality.",
      bullets: homeBullets,
      checklistItems: [
        { id: "chk_home_ready", label: homeSummary, category: "home_care" },
      ],
      supportingFactors,
      relatedTab: "waterlogging",
      relatedTabLabel: "Open DrainSafe",
    },
    {
      id: "commute_travel",
      title: "Commute / Travel",
      desktopTitle: "Commute & Travel",
      shortSummary: travelSummary,
      reason: "Weather-based transit preparation (does not invent live traffic or road closures).",
      bullets: travelBullets,
      checklistItems: [
        { id: "chk_commute_ready", label: "Review weather & official transit alerts before leaving", category: "commute_travel" },
      ],
      supportingFactors,
      relatedTab: "hotspots",
      relatedTabLabel: "Open Risk Horizon",
      cautionNote: "Climora provides weather preparation only and does not report live traffic or confirm route-level road safety.",
    },
  ]
}

function buildTemperatureRangeCards(
  activeBand: TemperatureBandClassification
): TemperatureRangeCard[] {
  return [
    {
      id: "below_20",
      heading: "< 20°C",
      subheading: "Cold Conditions",
      isActive: activeBand.rangeId === "below_20",
      bullets: [
        "Wear warm, layered clothing",
        "Keep yourself dry",
        "Prefer warm, nutritious food",
        "Be cautious of fog and low visibility",
      ],
      detailedGuidance:
        "Internally subdivided into Cool (10°C–<20°C: light layers), Cold (0°C–<10°C: insulated jacket & warm socks), and Freezing (<0°C: thermal layers, wind protection & safe indoor heating).",
      note: "General preparation range—also check wind chill, rain, snowfall, and official cold advisories.",
    },
    {
      id: "20_to_30",
      heading: "20°C – 30°C",
      subheading: "Comfort Range",
      isActive: activeBand.rangeId === "20_to_30",
      bullets: [
        "Wear comfortable, light clothing",
        "Stay hydrated",
        "Maintain good ventilation",
        "Ideal for most outdoor activities",
      ],
      detailedGuidance:
        "Moderate temperature range. High humidity, rainfall, or elevated AQI can still make outdoor activity unsuitable—always check the live multi-factor advisory.",
      note: "General preparation range—not a universal guarantee of outdoor safety.",
    },
    {
      id: "above_30",
      heading: "> 30°C",
      subheading: "High Heat Risk",
      isActive: activeBand.rangeId === "above_30",
      bullets: [
        "Wear light, loose and breathable clothes",
        "Drink plenty of water and electrolytes",
        "Avoid direct sun (peak afternoon hours)",
        "Use hat, sunglasses and sunscreen",
      ],
      detailedGuidance:
        "Internally subdivided into Warm (>30°C–35°C), Elevated Heat (>35°C–40°C), and Enhanced Extreme-Temperature Precautions (>40°C). Combine with humidity and official IMD alerts.",
      note: "Follow healthcare guidance for fluid or electrolyte intake if you have medical conditions.",
    },
  ]
}

function aggregateSeasonHistorical(
  monthly: HistoricalMonthlyClimateInput[],
  months: number[],
  fallbackSource: DataSourceStatus
) {
  const subset = monthly.filter((m) => months.includes(m.month))
  if (subset.length === 0) {
    return {
      avgTempC: null,
      maxTempC: null,
      minTempC: null,
      avgRainfallMm: null,
      sourceLabel: fallbackSource,
    }
  }
  const means = subset.map((m) => m.meanTempC).filter((v): v is number => v !== null)
  const maxes = subset.map((m) => m.maxTempC).filter((v): v is number => v !== null)
  const mins = subset.map((m) => m.minTempC).filter((v): v is number => v !== null)
  const rains = subset.map((m) => m.rainfallMm).filter((v): v is number => v !== null)

  const avg = (arr: number[]) =>
    arr.length > 0 ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null

  return {
    avgTempC: avg(means),
    maxTempC: maxes.length > 0 ? Math.round(Math.max(...maxes) * 10) / 10 : null,
    minTempC: mins.length > 0 ? Math.round(Math.min(...mins) * 10) / 10 : null,
    avgRainfallMm: avg(rains),
    sourceLabel: subset[0].sourceLabel,
  }
}

export function buildSeasonalPlans(
  stateName: string,
  cityName: string,
  currentMonth: number,
  monthlyHistory: HistoricalMonthlyClimateInput[],
  fallbackSource: DataSourceStatus
): SeasonalPlanCard[] {
  const st = stateName.trim().toLowerCase()
  const isSnowRegion = HIMALAYAN_SNOW_STATES.has(st)
  const isNeMonsoonRegion = NE_MONSOON_POST_MONSOON_RAIN_STATES.has(st)
  const isCoastal = COASTAL_HUMID_STATES.has(st)
  const activeSeason = getSeasonForMonth(currentMonth)

  const summerHist = aggregateSeasonHistorical(monthlyHistory, [3, 4, 5, 6], fallbackSource)
  const monsoonHist = aggregateSeasonHistorical(monthlyHistory, [6, 7, 8, 9], fallbackSource)
  const postMonsoonHist = aggregateSeasonHistorical(monthlyHistory, [10, 11], fallbackSource)
  const winterHist = aggregateSeasonHistorical(monthlyHistory, [12, 1, 2], fallbackSource)

  return [
    {
      id: "summer",
      name: "Summer",
      period: "(Mar – Jun)",
      shortDescription: "Beat the heat, stay hydrated and safe.",
      imagePath: "/assets/historical/seasons/summer.webp",
      isCurrentSeason: activeSeason === "summer",
      overview: `Rising daytime heat and strong solar radiation across ${cityName}, ${stateName}. Focus on hydration, shade, breathable fabrics, and pacing midday outdoor tasks.`,
      regionalContext: isCoastal
        ? `${stateName} experiences warm, humid pre-monsoon air where elevated feels-like temperatures persist even below 40°C.`
        : isSnowRegion
        ? `Higher-altitude areas of ${stateName} remain milder, though daytime UV exposure can still be strong.`
        : `Inland ${stateName} can experience intense dry heat during April–June; monitor IMD heat advisories.`,
      historicalNote:
        summerHist.avgTempC !== null
          ? `2021–2025 ${summerHist.sourceLabel}: mean ~${summerHist.avgTempC}°C (typical highs up to ${summerHist.maxTempC ?? "—"}°C).`
          : "General regional seasonal pattern (2021–2025 historical series not loaded for this location).",
      historicalStats: summerHist,
      whatToWear: [
        "Loose, light-colored cotton or linen clothing.",
        "Wide-brimmed hat or cap and UV-protective sunglasses.",
        "Breathable, comfortable footwear.",
      ],
      whatToEatDrink: [
        "Safe drinking water steadily through the day.",
        "Water-rich seasonal fruits, salads, curd, and light balanced meals.",
        "Follow personal medical advice if you have fluid restrictions.",
      ],
      whatToCarry: [
        "Refillable water bottle, cap/hat, sunglasses, and sunscreen.",
        "Small cotton handkerchief or cooling towel for commutes.",
      ],
      outdoorPrep: [
        "Schedule errands and exercise in cooler early-morning or evening Safe Hours.",
        "Take regular shaded breaks and never leave people or pets in parked cars.",
      ],
      homePrep: [
        "Draw curtains/blinds on sun-facing windows during peak afternoon hours.",
        "Use fans/cooling safely and ventilate rooms during cooler morning hours.",
      ],
      commutePrep: [
        "Carry drinking water and use shaded transit stops.",
        "Check vehicle coolant and tire pressure before long highway drives.",
      ],
      emergencyPrecautions: [
        "Know early signs of heat exhaustion (dizziness, headache, nausea) and cool down immediately.",
        "Call 108 or 112 for severe heatstroke symptoms (confusion, fainting, hot dry skin).",
      ],
    },
    {
      id: "monsoon",
      name: "Monsoon",
      period: "(Jun – Sep)",
      shortDescription: "Stay dry, prevent infections and be flood-ready.",
      imagePath: "/assets/historical/seasons/monsoon.webp",
      isCurrentSeason: activeSeason === "monsoon",
      overview: `Southwest monsoon brings heavy spells, high humidity, and local waterlogging potential in ${cityName}, ${stateName}. Focus on rain gear, food/water hygiene, and safe transit.`,
      regionalContext: isCoastal
        ? `Coastal ${stateName} often sees intense monsoon bursts and high-tide urban drainage stress.`
        : `${stateName} experiences periodic monsoon downpours and thunderstorms; check RainFlow and DrainSafe regularly.`,
      historicalNote:
        monsoonHist.avgRainfallMm !== null
          ? `2021–2025 ${monsoonHist.sourceLabel}: average monthly rainfall ~${monsoonHist.avgRainfallMm} mm, mean temp ~${monsoonHist.avgTempC ?? "—"}°C.`
          : "General regional monsoon guidance (check RainFlow for live precipitation).",
      historicalStats: monsoonHist,
      whatToWear: [
        "Breathable raincoat or water-resistant outerwear.",
        "Quick-drying synthetic/cotton blends and sturdy non-slip footwear.",
      ],
      whatToEatDrink: [
        "Freshly prepared warm meals and safe filtered/boiled drinking water.",
        "Wash fruits and vegetables thoroughly; avoid uncovered street food in heavy rain.",
      ],
      whatToCarry: [
        "Umbrella or raincoat, waterproof bag cover, and waterproof phone pouch.",
        "Small dry towel and charged power bank.",
      ],
      outdoorPrep: [
        "Avoid walking or driving through stagnant or moving floodwater.",
        "Seek indoor shelter promptly during lightning or thunderstorm warnings.",
      ],
      homePrep: [
        "Inspect window seals, balcony drains, and roof outlets safely before storms.",
        "Keep electrical appliances and extension cords away from damp floors.",
      ],
      commutePrep: [
        "Allow extra buffer time and check official municipal/transit advisories.",
        "Avoid flooded underpasses and low-lying shortcuts.",
      ],
      emergencyPrecautions: [
        "Keep NDMA (1078), State EOC (1070), and National Emergency (112) numbers saved.",
        "Switch off main power if floodwater approaches indoor electrical outlets.",
      ],
    },
    {
      id: "post_monsoon",
      name: "Post-Monsoon",
      period: "(Oct – Nov)",
      shortDescription: "Manage humidity, allergies and rising pollution.",
      imagePath: "/assets/historical/seasons/post-monsoon.webp",
      isCurrentSeason: activeSeason === "post_monsoon",
      overview: `Transitional season in ${cityName}, ${stateName} with shifting humidity, warm afternoons, cooler nights, and regional rainfall or air-quality shifts.`,
      regionalContext: isNeMonsoonRegion
        ? `Important: ${stateName} receives significant Northeast Monsoon rainfall during October–November—keep full rain and drainage readiness active.`
        : `Many parts of ${stateName} transition toward drier weather with October heat and rising late-autumn particulate pollution; check PureAir daily.`,
      historicalNote:
        postMonsoonHist.avgTempC !== null
          ? `2021–2025 ${postMonsoonHist.sourceLabel}: mean ~${postMonsoonHist.avgTempC}°C, avg monthly rain ~${postMonsoonHist.avgRainfallMm ?? "—"} mm.`
          : "Regional seasonal transition guide (Oct–Nov varies widely across India).",
      historicalStats: postMonsoonHist,
      whatToWear: [
        isNeMonsoonRegion
          ? "Quick-drying breathable clothing with rain gear ready."
          : "Breathable daytime wear plus a light layer for cooler evenings.",
      ],
      whatToEatDrink: [
        "Balanced meals with seasonal produce and steady hydration.",
        "Freshly cooked foods during humid transition weeks.",
      ],
      whatToCarry: [
        isNeMonsoonRegion
          ? "Umbrella, waterproof phone pouch, and water bottle."
          : "Water bottle, sunglasses, and N95 mask if local AQI rises.",
      ],
      outdoorPrep: [
        "Monitor PureAir AQI during festival/crop-residue smog episodes.",
        isNeMonsoonRegion
          ? "Watch IMD coastal/cyclonic rainfall advisories."
          : "Check afternoon warmth and evening chill before outings.",
      ],
      homePrep: [
        "Ventilate during cleaner morning/afternoon windows; reduce dust accumulation.",
        "Prevent stagnant water around flower pots and balconies after late showers.",
      ],
      commutePrep: [
        "Prepare for sunny afternoons and occasional late showers or morning haze.",
      ],
      emergencyPrecautions: [
        "Sensitive individuals should keep prescribed inhalers/medications accessible during pollution spikes (follow doctor's advice).",
      ],
    },
    {
      id: "winter",
      name: "Winter",
      period: "(Dec – Feb)",
      shortDescription: "Stay warm, prevent cold-related health issues.",
      imagePath: "/assets/historical/seasons/winter.webp",
      isCurrentSeason: activeSeason === "winter",
      overview: `Cool to cold mornings and evenings across ${cityName}, ${stateName}, with potential morning fog and winter air-quality inversion.`,
      regionalContext: isSnowRegion
        ? `${stateName} can experience sub-zero temperatures, frost, and snowfall at higher elevations—prepare full winter insulation and road-clearance checks.`
        : isCoastal
        ? `Coastal ${stateName} has mild winters (cool mornings, pleasant days); heavy winter gear is rarely needed, though light evening layers help.`
        : `Northern/inland ${stateName} experiences crisp cold mornings, dense fog risk, and occasional cold waves—layer up and check visibility.`,
      historicalNote:
        winterHist.avgTempC !== null
          ? `2021–2025 ${winterHist.sourceLabel}: mean ~${winterHist.avgTempC}°C (typical lows down to ${winterHist.minTempC ?? "—"}°C).`
          : "Regional winter preparation guide tailored to selected state.",
      historicalStats: winterHist,
      whatToWear: isSnowRegion
        ? [
            "Thermal innerwear, fleece/wool mid-layer, and insulated windproof jacket.",
            "Warm cap, gloves, scarf, and insulated waterproof boots.",
          ]
        : isCoastal
        ? [
            "Comfortable cotton daytime wear with a light cardigan or jacket for early mornings.",
          ]
        : [
            "Warm layered clothing, sweater/jacket, and warm socks for mornings and nights.",
            "Scarf or cap during cold waves.",
          ],
      whatToEatDrink: [
        "Warm nutritious meals (soups, dal, seasonal vegetables).",
        "Keep drinking water regularly even when thirst feels low.",
      ],
      whatToCarry: [
        isSnowRegion
          ? "Insulated gloves, warm cap, lip balm, and emergency thermal layer."
          : "Light-to-warm jacket, water bottle, and N95 mask if winter AQI rises.",
      ],
      outdoorPrep: [
        "Check morning visibility/fog before early-morning walks or drives.",
        "Check PureAir during winter morning smog inversions.",
      ],
      homePrep: [
        "Reduce cold drafts around doors/windows and prepare warm bedding.",
        "Never use unvented charcoal or fuel heaters inside closed rooms.",
      ],
      commutePrep: [
        "Use low-beam/fog lights in dense fog and allow extra travel time.",
        isSnowRegion
          ? "Check official mountain road and snowfall clearance bulletins."
          : "Check rail/flight fog advisories before early-morning travel.",
      ],
      emergencyPrecautions: [
        "Check on elderly family members during cold waves.",
        "Seek medical help (108/112) for shivering/numbness/hypothermia signs or carbon monoxide symptoms.",
      ],
    },
  ]
}

export function buildMonthlyPlans(
  stateName: string,
  cityName: string,
  monthlyHistory: HistoricalMonthlyClimateInput[],
  fallbackSource: DataSourceStatus
): MonthlyPlanDetail[] {
  const st = stateName.trim().toLowerCase()
  const isSnowRegion = HIMALAYAN_SNOW_STATES.has(st)
  const isNeMonsoonRegion = NE_MONSOON_POST_MONSOON_RAIN_STATES.has(st)
  const isCoastal = COASTAL_HUMID_STATES.has(st)

  const histByMonth = new Map<number, HistoricalMonthlyClimateInput>()
  for (const h of monthlyHistory) {
    histByMonth.set(h.month, h)
  }

  return MONTH_NAMES.map((name, idx) => {
    const month = idx + 1
    const season = getSeasonForMonth(month)
    const h = histByMonth.get(month)

    let typicalConditions = ""
    let regionalNote = ""
    let hazards: string[] = []
    let whatToWear: string[] = []
    let whatToCarry: string[] = []
    let eatDrink: string[] = []
    let outdoorPrecautions: string[] = []
    let homePrep: string[] = []
    let travelPrep: string[] = []

    if (season === "winter") {
      typicalConditions = isSnowRegion
        ? `Cold to freezing winter conditions in ${cityName}, with snowfall possible at higher elevations.`
        : isCoastal
        ? `Pleasant daytime warmth with mild, cool mornings in ${cityName}.`
        : `Cool to cold mornings and evenings in ${cityName}, with possible morning fog and winter haze.`
      regionalNote = isSnowRegion
        ? `${stateName} winter requires insulated thermal protection and snow/ice awareness.`
        : isCoastal
        ? `Coastal ${stateName} stays mild; light layering suffices.`
        : `Inland ${stateName} can see sharp nighttime temperature drops and morning fog.`
      hazards = isSnowRegion
        ? ["Freezing chill", "Snowfall / icy roads", "Low visibility"]
        : isCoastal
        ? ["Morning haze", "Localized AQI inversion"]
        : ["Cold mornings", "Dense fog", "Winter smog / AQI"]
      whatToWear = isSnowRegion
        ? ["Thermal base layer, wool sweater, insulated waterproof jacket", "Warm cap, gloves, and insulated footwear"]
        : isCoastal
        ? ["Breathable cotton wear", "Light jacket or shawl for early mornings"]
        : ["Layered clothing with warm sweater/jacket", "Warm socks and scarf during cold spells"]
      whatToCarry = isSnowRegion
        ? ["Gloves, warm cap, water bottle, charged phone"]
        : ["Light-to-warm jacket, water bottle, N95 mask if AQI rises"]
      eatDrink = ["Warm meals (soups, dal, seasonal vegetables)", "Regular water intake throughout the day"]
      outdoorPrecautions = ["Check morning fog and AQI before early walks", "Dress in layers for morning-to-afternoon swings"]
      homePrep = ["Reduce cold drafts and prepare warm bedding", "Use safe, ventilated heating practices only"]
      travelPrep = ["Check fog/visibility updates before dawn travel", "Allow extra buffer for winter transit delays"]
    } else if (season === "summer") {
      typicalConditions = isSnowRegion
        ? `Mild spring-to-summer transition in ${cityName} with crisp mornings and strong daytime UV.`
        : `Warm to hot daytime temperatures in ${cityName}, building toward pre-monsoon peak.`
      regionalNote = isCoastal
        ? `High coastal humidity in ${stateName} raises feels-like temperatures during afternoon hours.`
        : `Dry heat and strong afternoon sun intensify across ${stateName} through April and May.`
      hazards = month >= 4 ? ["Elevated heat", "High UV exposure", "Dehydration risk"] : ["Rising afternoon warmth", "UV exposure"]
      whatToWear = ["Lightweight, loose cotton or linen clothing", "Wide-brimmed hat/cap and breathable footwear"]
      whatToCarry = ["Refillable water bottle, sunglasses, cap/hat, sunscreen"]
      eatDrink = ["Steady safe drinking water", "Water-rich fruits, salads, curd, and light balanced meals"]
      outdoorPrecautions = ["Favor early morning or late evening Safe Hours", "Take shaded breaks during peak sun"]
      homePrep = ["Shade sun-facing windows before midday", "Ventilate indoors during cooler morning hours"]
      travelPrep = ["Carry water on every commute", "Check vehicle cooling and avoid parked-car heat"]
    } else if (season === "monsoon") {
      typicalConditions = `Active southwest monsoon in ${cityName} with frequent rainfall, high humidity, and cloudy skies.`
      regionalNote = isCoastal
        ? `Coastal ${stateName} can receive intense rainfall bursts and localized urban waterlogging.`
        : `Monsoon showers and thunderstorms occur periodically across ${stateName}.`
      hazards = ["Heavy rainfall", "Localized waterlogging", "Thunderstorms & lightning"]
      whatToWear = ["Water-resistant jacket or raincoat", "Quick-drying fabrics and non-slip footwear"]
      whatToCarry = ["Umbrella/raincoat, waterproof pouch for electronics, dry cloth"]
      eatDrink = ["Freshly prepared warm meals", "Safe filtered/boiled water and thoroughly washed produce"]
      outdoorPrecautions = ["Avoid entering floodwater or open drains", "Take indoor shelter during thunder/lightning"]
      homePrep = ["Check roof/window leaks and clear accessible drains safely", "Protect electrical sockets from dampness"]
      travelPrep = ["Allow extra travel time and check RainFlow/DrainSafe", "Avoid submerged underpasses"]
    } else {
      typicalConditions = isNeMonsoonRegion
        ? `Active Northeast Monsoon rainfall period in ${cityName} with humid, rainy spells.`
        : `Post-monsoon transition in ${cityName} with warm days, receding humidity, and cooler nights.`
      regionalNote = isNeMonsoonRegion
        ? `${stateName} receives major annual rainfall in Oct–Nov—maintain full flood and rain readiness.`
        : `Monitor October heat early in the month and rising particulate AQI toward November in ${stateName}.`
      hazards = isNeMonsoonRegion
        ? ["Northeast monsoon heavy rain", "Waterlogging", "Coastal wind gusts"]
        : ["Humidity transition", "Rising AQI / smog", "Day-night temperature swings"]
      whatToWear = isNeMonsoonRegion
        ? ["Quick-drying clothes, raincoat, non-slip footwear"]
        : ["Breathable daytime wear with a light evening layer"]
      whatToCarry = isNeMonsoonRegion
        ? ["Umbrella, waterproof phone pouch, water bottle"]
        : ["Water bottle, sunglasses, N95 mask if AQI elevates"]
      eatDrink = ["Balanced seasonal meals", "Safe drinking water and washed seasonal produce"]
      outdoorPrecautions = isNeMonsoonRegion
        ? ["Check rainfall alerts before outdoor plans"]
        : ["Check PureAir AQI and afternoon heat before strenuous exercise"]
      homePrep = isNeMonsoonRegion
        ? ["Keep drainage clear and electronics protected from rain"]
        : ["Ventilate during clean-air windows and prevent stagnant rainwater around home"]
      travelPrep = isNeMonsoonRegion
        ? ["Check official weather/coastal advisories and avoid flooded stretches"]
        : ["Watch for morning haze or sudden late-season showers"]
    }

    return {
      month,
      name,
      shortName: MONTH_SHORTS[idx],
      season,
      typicalConditions,
      regionalNote,
      hazards,
      historicalStats: {
        meanTempC: h?.meanTempC ?? null,
        maxTempC: h?.maxTempC ?? null,
        minTempC: h?.minTempC ?? null,
        rainfallMm: h?.rainfallMm ?? null,
        humidityPct: h?.humidityPct ?? null,
        pm25: h?.pm25 ?? null,
        sourceLabel: h?.sourceLabel ?? fallbackSource,
      },
      whatToWear,
      whatToCarry,
      eatDrink,
      outdoorPrecautions,
      homePrep,
      travelPrep,
    }
  })
}

function buildRiskGuidance(
  snap: EnvironmentalSnapshotInput,
  band: TemperatureBandClassification
): RiskGuidanceRow[] {
  const rows: RiskGuidanceRow[] = []

  // 1. Heat stress & dehydration
  const apparent = snap.apparentTemperatureC ?? snap.temperatureC
  let heatLevel: RiskSeverity = "unavailable"
  let heatLabel = "Unavailable"
  let heatSummary = "Temperature data unavailable."
  let heatAction = "Check local temperature before extended outdoor exposure."
  if (apparent !== null) {
    if (apparent >= 41) {
      heatLevel = "severe"
      heatLabel = "High / Severe"
      heatSummary = `Feels like ${apparent.toFixed(1)}°C — elevated heat-stress concern.`
      heatAction = "Minimize peak-sun exposure, rest in shade, and hydrate steadily."
    } else if (apparent >= 35) {
      heatLevel = "high"
      heatLabel = "Elevated"
      heatSummary = `Feels like ${apparent.toFixed(1)}°C — limit prolonged midday exertion.`
      heatAction = "Wear light fabrics, use sun protection, and keep water handy."
    } else if (apparent >= 28) {
      heatLevel = "moderate"
      heatLabel = "Moderate"
      heatSummary = `Feels like ${apparent.toFixed(1)}°C — stay hydrated during active hours.`
      heatAction = "Prefer breathable clothing and shaded breaks during warmer periods."
    } else {
      heatLevel = "low"
      heatLabel = "Low"
      heatSummary = `Feels like ${apparent.toFixed(1)}°C — low heat-stress concern.`
      heatAction = "Standard daily hydration is sufficient."
    }
  }
  rows.push({
    id: "heat_stress",
    label: "Heat stress and dehydration risk",
    level: heatLevel,
    levelLabel: heatLabel,
    summary: heatSummary,
    actionNote: heatAction,
    sourceStatus: snap.weatherStatus,
  })

  // 2. Air quality
  let aqiLevel: RiskSeverity = "unavailable"
  let aqiLabel = "Unavailable"
  let aqiSummary = "Air quality feed unavailable — do not assume air is clean."
  let aqiAction = "Check official CPCB AQI updates if you have respiratory sensitivities."
  if (snap.usAqi !== null) {
    if (snap.usAqi >= 201) {
      aqiLevel = "severe"
      aqiLabel = `Very Unhealthy (AQI ${snap.usAqi})`
      aqiSummary = "Avoid strenuous outdoor exposure and consider N95 protection."
      aqiAction = "Shift exercise indoors and follow official CPCB pollution advisories."
    } else if (snap.usAqi >= 151) {
      aqiLevel = "high"
      aqiLabel = `Unhealthy (AQI ${snap.usAqi})`
      aqiSummary = "Limit prolonged outdoor exertion; sensitive groups should stay indoors."
      aqiAction = "Use a well-fitting N95/FFP2 respirator if prolonged outdoor exposure is unavoidable."
    } else if (snap.usAqi >= 101) {
      aqiLevel = "moderate"
      aqiLabel = `Moderate–Elevated (AQI ${snap.usAqi})`
      aqiSummary = "Sensitive groups should pace prolonged outdoor exertion."
      aqiAction = "Monitor PureAir before heavy outdoor workouts."
    } else if (snap.usAqi >= 51) {
      aqiLevel = "moderate"
      aqiLabel = `Moderate (AQI ${snap.usAqi})`
      aqiSummary = "Limit prolonged strenuous exposure near busy traffic corridors."
      aqiAction = "Acceptable for most daily activities; sensitive individuals should stay alert."
    } else {
      aqiLevel = "low"
      aqiLabel = `Good (AQI ${snap.usAqi})`
      aqiSummary = "Low modeled particulate concern."
      aqiAction = "Favorable modeled air quality for routine outdoor plans."
    }
  }
  rows.push({
    id: "air_quality",
    label: "Air quality",
    level: aqiLevel,
    levelLabel: aqiLabel,
    summary: aqiSummary,
    actionNote: aqiAction,
    sourceStatus: snap.aqiStatus,
  })

  // 3. Rainfall risk
  const rain48 = snap.forecastRainSum48hMm
  const rainProb = snap.forecastRainProbMaxPct
  const rainNow = (snap.rainMm ?? 0) >= 0.5 || (snap.precipitationMm ?? 0) >= 0.5
  let rainLevel: RiskSeverity = "unavailable"
  let rainLabel = "Unavailable"
  let rainSummary = "Rainfall forecast unavailable."
  let rainAction = "Check local weather before travel."
  if (rain48 !== null || rainProb !== null || snap.rainMm !== null) {
    if ((snap.rainMm ?? 0) >= 7.5 || (rain48 ?? 0) >= 35 || snap.forecastThunderstormRisk) {
      rainLevel = "high"
      rainLabel = "High"
      rainSummary = `Significant rain/storm signal (~${(rain48 ?? snap.rainMm ?? 0).toFixed(1)} mm in 48h).`
      rainAction = "Carry full rain gear and avoid waterlogged stretches."
    } else if (rainNow || (rain48 ?? 0) >= 5 || (rainProb ?? 0) >= 50) {
      rainLevel = "moderate"
      rainLabel = "Moderate"
      rainSummary = `Rain possible (~${(rain48 ?? 0).toFixed(1)} mm, up to ${rainProb ?? 50}% prob in 48h).`
      rainAction = "Pack an umbrella and protect electronics."
    } else {
      rainLevel = "low"
      rainLabel = "Low"
      rainSummary = "No significant rain expected in the next 48h."
      rainAction = "Standard daily commute prep."
    }
  }
  rows.push({
    id: "rainfall_risk",
    label: "Rainfall risk",
    level: rainLevel,
    levelLabel: rainLabel,
    summary: rainSummary,
    actionNote: rainAction,
    sourceStatus: snap.weatherStatus,
  })

  // 4. Cold risk
  const temp = snap.temperatureC
  let coldLevel: RiskSeverity = "unavailable"
  let coldLabel = "Unavailable"
  let coldSummary = "Temperature unavailable."
  let coldAction = "Check local lows."
  if (temp !== null) {
    if (band.detailedBand === "freezing") {
      coldLevel = "severe"
      coldLabel = "High / Freezing"
      coldSummary = `Sub-zero conditions (${temp.toFixed(1)}°C) — strong chill protection needed.`
      coldAction = "Wear insulated thermal layers and keep living spaces safely heated."
    } else if (band.detailedBand === "cold") {
      coldLevel = "high"
      coldLabel = "Elevated"
      coldSummary = `Cold conditions (${temp.toFixed(1)}°C) — wear warm layered clothing.`
      coldAction = "Protect extremities and watch for morning fog."
    } else if (band.detailedBand === "cool") {
      coldLevel = "moderate"
      coldLabel = "Mild / Cool"
      coldSummary = `Cool air (${temp.toFixed(1)}°C) — light layering recommended.`
      coldAction = "Keep a light jacket handy for mornings/evenings."
    } else {
      coldLevel = "low"
      coldLabel = "Low"
      coldSummary = "No cold-weather stress indicated."
      coldAction = "No cold-weather gear required."
    }
  }
  rows.push({
    id: "cold_risk",
    label: "Cold risk",
    level: coldLevel,
    levelLabel: coldLabel,
    summary: coldSummary,
    actionNote: coldAction,
    sourceStatus: snap.weatherStatus,
  })

  // Optional 5th row if waterlogging or low visibility is elevated
  if (snap.waterloggingRiskLevel === "high" || snap.waterloggingRiskLevel === "severe") {
    rows.push({
      id: "waterlogging_risk",
      label: "Waterlogging susceptibility",
      level: snap.waterloggingRiskLevel,
      levelLabel: snap.waterloggingRiskLevel === "severe" ? "Severe" : "Elevated",
      summary: snap.waterloggingSummary ?? "Elevated local drainage stress indicated.",
      actionNote: "Avoid low-lying roads and check DrainSafe before travel.",
      sourceStatus: snap.waterloggingStatus,
    })
  }

  return rows
}

function buildEmergencyChecklist(
  snap: EnvironmentalSnapshotInput,
  band: TemperatureBandClassification
): EmergencyChecklistItem[] {
  const rainRisk =
    (snap.rainMm ?? 0) >= 0.5 ||
    (snap.forecastRainProbMaxPct ?? 0) >= 50 ||
    isRainWeatherCode(snap.weatherCode)
  const coldRisk = band.detailedBand === "freezing" || band.detailedBand === "cold"
  const heatRisk =
    band.detailedBand === "warm" ||
    band.detailedBand === "elevated_heat" ||
    band.detailedBand === "extreme_heat" ||
    (snap.apparentTemperatureC ?? 0) >= 30
  const aqiRisk = snap.usAqi !== null && snap.usAqi >= 101

  return [
    {
      id: "first_aid",
      title: "First-Aid Ready",
      iconKey: "first_aid",
      relevant: true,
      reason: "Core everyday emergency preparedness for home and travel.",
      steps: [
        "Keep antiseptic wipes, bandages, basic personal medications, and ORS packets accessible.",
        "Check expiry dates every season.",
      ],
    },
    {
      id: "stay_hydrated_chk",
      title: coldRisk ? "Stay Warm" : "Stay Hydrated",
      iconKey: coldRisk ? "warmth" : "hydrate",
      relevant: true,
      reason: coldRisk
        ? `Cold temperature (${snap.temperatureC?.toFixed(1) ?? "—"}°C) requires dry thermal layers.`
        : "Regular safe drinking water supports daily comfort and heat resilience.",
      steps: coldRisk
        ? [
            "Keep dry thermal layers, warm socks, and blankets accessible.",
            "Sip warm fluids and avoid staying in damp clothes.",
          ]
        : [
            "Carry a refillable bottle of safe drinking water.",
            "Sip steadily during outdoor travel and warm hours.",
          ],
    },
    {
      id: "limit_sun_chk",
      title: rainRisk ? "Rain Ready" : coldRisk ? "Fog & Cold Prep" : "Limit Sun",
      subtitle: !rainRisk && !coldRisk && heatRisk && snap.forecastPeakHeatWindow
        ? `(${snap.forecastPeakHeatWindow})`
        : undefined,
      iconKey: rainRisk ? "umbrella" : coldRisk ? "warmth" : "sun_limit",
      relevant: rainRisk || coldRisk || heatRisk,
      reason: rainRisk
        ? "Active or forecast rainfall requires waterproof protection."
        : coldRisk
        ? "Cold mornings/evenings require layered protection and visibility checks."
        : "Peak daytime sun raises UV and heat load.",
      steps: rainRisk
        ? ["Pack umbrella/raincoat and waterproof phone pouch.", "Avoid entering flooded roads."]
        : coldRisk
        ? ["Check morning visibility before travel.", "Use layered windproof outerwear."]
        : ["Prefer shaded routes and schedule heavy activity in Safe Hours.", "Use hat and sunglasses."],
    },
    {
      id: "carry_mask_chk",
      title: "Carry Mask",
      iconKey: "mask",
      relevant: aqiRisk || snap.usAqi === null,
      reason: aqiRisk
        ? `Modeled US AQI is ${snap.usAqi} (${snap.aqiCategory ?? "Elevated"}).`
        : snap.usAqi === null
        ? "AQI feed is unavailable—keep a particulate mask handy if sensitive."
        : "Optional today (low modeled AQI), useful near heavy traffic dust.",
      steps: [
        "Keep a clean, well-fitting N95/FFP2 respirator in your bag for polluted corridors.",
        "Replace masks when damp or soiled.",
      ],
    },
    {
      id: "check_alerts_chk",
      title: "Check Alerts",
      iconKey: "alerts",
      relevant: true,
      reason: "Official IMD, NDMA, and CPCB warnings always supersede model estimates.",
      steps: [
        "Review Risk Horizon and official IMD local bulletins before travel.",
        "Enable Smart Alerts in Climora for timely in-app nudges.",
      ],
    },
    {
      id: "know_emergency_nos",
      title: "Know Emergency Nos.",
      iconKey: "emergency_call",
      relevant: true,
      reason: "Quick access to verified pan-India emergency helplines.",
      steps: [
        "112 — National Emergency Response (Police/Fire/Medical).",
        "108 — Ambulance · 1078 — NDMA Disaster · 1070 — State EOC · 101 — Fire.",
      ],
    },
  ]
}

function buildAdvisoryBanner(
  snap: EnvironmentalSnapshotInput,
  band: TemperatureBandClassification
): AdvisoryBannerData {
  const rainNow = (snap.rainMm ?? 0) >= 0.5 || (snap.precipitationMm ?? 0) >= 0.5 || isRainWeatherCode(snap.weatherCode)
  const thunder = isThunderstormCode(snap.weatherCode) || snap.forecastThunderstormRisk
  const poorAqi = snap.usAqi !== null && snap.usAqi >= 151
  const sourceNote = `Application guidance from ${snap.weatherStatus} (${snap.locationName}). Official IMD/CPCB warnings always take priority.`

  if (thunder) {
    return {
      severity: "high",
      heading: "Advisory:",
      message: `Thunderstorm activity indicated near ${snap.locationName}. Stay indoors during lightning, carry rain protection, and check official IMD alerts.`,
      isOfficialWarning: false,
      sourceNote,
    }
  }
  if (band.detailedBand === "extreme_heat") {
    return {
      severity: "high",
      heading: "Advisory:",
      message: `Very high heat (${snap.temperatureC?.toFixed(1)}°C) in ${snap.locationName}. Stay hydrated, avoid peak sun${snap.forecastPeakHeatWindow ? ` (${snap.forecastPeakHeatWindow})` : ""}, and monitor official IMD heat alerts.`,
      isOfficialWarning: false,
      sourceNote,
    }
  }
  if (band.detailedBand === "freezing") {
    return {
      severity: "high",
      heading: "Advisory:",
      message: `Freezing conditions (${snap.temperatureC?.toFixed(1)}°C) in ${snap.locationName}. Wear insulated thermal layers, keep dry, and follow safe indoor heating practices.`,
      isOfficialWarning: false,
      sourceNote,
    }
  }
  if (rainNow) {
    return {
      severity: "elevated",
      heading: "Advisory:",
      message: `Rainfall active in ${snap.locationName} (${snap.weatherLabel}). Carry rain protection, keep devices dry, and avoid waterlogged roads.`,
      isOfficialWarning: false,
      sourceNote,
    }
  }
  if (poorAqi) {
    return {
      severity: "elevated",
      heading: "Advisory:",
      message: `Elevated air pollution in ${snap.locationName} (modeled US AQI ${snap.usAqi}). Limit strenuous outdoor activity and consider N95 protection.`,
      isOfficialWarning: false,
      sourceNote,
    }
  }
  if (band.detailedBand === "elevated_heat" || band.detailedBand === "warm" || (snap.apparentTemperatureC ?? 0) >= 31) {
    return {
      severity: "moderate",
      heading: "Advisory:",
      message: `${band.shortBadge} in ${snap.locationName}. Stay hydrated, wear light breathable clothes, and pace activity during peak warmth${snap.forecastPeakHeatWindow ? ` (${snap.forecastPeakHeatWindow})` : ""}.`,
      isOfficialWarning: false,
      sourceNote,
    }
  }
  if (band.detailedBand === "cold" || band.detailedBand === "cool") {
    return {
      severity: "moderate",
      heading: "Advisory:",
      message: `${band.shortBadge} (${snap.temperatureC?.toFixed(1)}°C) in ${snap.locationName}. Wear comfortable layers and check morning/evening visibility.`,
      isOfficialWarning: false,
      sourceNote,
    }
  }
  return {
    severity: "normal",
    heading: "Advisory:",
    message: `Moderate conditions in ${snap.locationName}${snap.temperatureC !== null ? ` (${snap.temperatureC.toFixed(1)}°C)` : ""}. Stay hydrated and check forecast updates before outdoor plans.`,
    isOfficialWarning: false,
    sourceNote,
  }
}

function buildReminderRecommendations(
  snap: EnvironmentalSnapshotInput,
  band: TemperatureBandClassification
): ReminderRecommendation[] {
  const hot =
    band.detailedBand === "warm" ||
    band.detailedBand === "elevated_heat" ||
    band.detailedBand === "extreme_heat" ||
    (snap.apparentTemperatureC ?? 0) >= 30
  const rain =
    (snap.rainMm ?? 0) >= 0.5 ||
    (snap.forecastRainProbMaxPct ?? 0) >= 45 ||
    (snap.forecastRainSum48hMm ?? 0) >= 3
  const cold =
    band.detailedBand === "freezing" ||
    band.detailedBand === "cold" ||
    band.detailedBand === "cool" ||
    (snap.forecastMinTempC !== null && snap.forecastMinTempC < 16)

  return [
    {
      id: "hydration",
      title: "Hydration Reminder",
      shortTitle: "Hydration Reminder",
      recommendedEnabled: true,
      defaultTime: "11:00",
      reason: hot
        ? `Feels like ${snap.apparentTemperatureC?.toFixed(1) ?? snap.temperatureC?.toFixed(1) ?? "warm"}°C — regular water breaks help maintain comfort.`
        : "Gentle daytime hydration nudge while Climora is open.",
      triggerSummary: "In-app nudge at your chosen interval",
    },
    {
      id: "heat_exposure",
      title: "Heat Exposure Alert",
      shortTitle: "Heat Exposure Alert",
      recommendedEnabled: hot,
      defaultTime: "12:00",
      reason: hot
        ? `Peak daytime temperature forecast up to ${snap.forecastMaxTempC?.toFixed(1) ?? snap.temperatureC?.toFixed(1) ?? "—"}°C.`
        : "Not currently elevated; enable if you want alerts when temperatures cross 32°C.",
      triggerSummary: "Alerts when temperature or feels-like rises into elevated heat",
    },
    {
      id: "rain_readiness",
      title: "Rain Readiness Alert",
      shortTitle: "Rain Readiness Alert",
      recommendedEnabled: rain,
      defaultTime: "08:00",
      reason: rain
        ? `Rain signal detected (up to ${snap.forecastRainProbMaxPct ?? 60}% probability in forecast).`
        : "Low rain risk in the next 48h; enable for umbrella nudges on rainy days.",
      triggerSummary: "Nudges before commute if rainfall is forecast",
    },
    {
      id: "cold_advice",
      title: "Cold Advice Alert",
      shortTitle: "Cold Advice Alert",
      recommendedEnabled: cold,
      defaultTime: "07:00",
      reason: cold
        ? `Cool/cold lows forecast near ${snap.forecastMinTempC?.toFixed(1) ?? snap.temperatureC?.toFixed(1) ?? "—"}°C.`
        : "Low cold risk currently; enable for chilly mornings or winter trips.",
      triggerSummary: "Morning layering & visibility nudge when temperatures drop below 18°C",
    },
  ]
}

/**
 * Master pure generator for Intervention Plan.
 * Used by the server API route and directly testable with synthetic fixtures.
 */
export function generateInterventionPlan(params: {
  snapshot: EnvironmentalSnapshotInput
  profile?: UserProfileId
  monthlyHistory?: HistoricalMonthlyClimateInput[]
  historicalSourceLabel?: DataSourceStatus
  historicalNotice?: string
  serviceState?: "LIVE" | "PARTIAL" | "CACHED" | "UNAVAILABLE"
  serviceLabel?: string
  limitations?: string[]
}): InterventionPlanPayload {
  const profile = params.profile ?? "individuals"
  const snap = params.snapshot
  const monthlyHistory = params.monthlyHistory ?? []
  const historicalSourceLabel = params.historicalSourceLabel ?? "Unavailable"

  const tempClassification = getTemperaturePreparationBand(
    snap.temperatureC,
    snap.apparentTemperatureC
  )
  const mood = classifyMood(snap, tempClassification)
  const advisoryBanner = buildAdvisoryBanner(snap, tempClassification)
  const whatToDoNow = buildWhatToDoNow(snap, tempClassification, profile)
  const temperatureCards = buildTemperatureRangeCards(tempClassification)
  const prepCategories = buildPrepCategories(snap, tempClassification, profile)
  const seasonalPlans = buildSeasonalPlans(
    snap.state,
    snap.city,
    snap.currentMonth,
    monthlyHistory,
    historicalSourceLabel
  )
  const monthlyPlans = buildMonthlyPlans(
    snap.state,
    snap.city,
    monthlyHistory,
    historicalSourceLabel
  )
  const riskGuidance = buildRiskGuidance(snap, tempClassification)
  const emergencyChecklist = buildEmergencyChecklist(snap, tempClassification)
  const reminderRecommendations = buildReminderRecommendations(snap, tempClassification)

  const limitations = [
    ...(params.limitations ?? []),
    "Preparation guidance is general environmental advice and not a medical diagnosis or treatment plan.",
    "Official IMD, NDMA, CPCB, and local municipal advisories always take priority over modeled estimates.",
  ]

  return {
    generatedAtIso: new Date().toISOString(),
    location: {
      displayName: snap.locationName,
      city: snap.city,
      state: snap.state,
      latitude: snap.latitude,
      longitude: snap.longitude,
      mode: snap.locationMode,
    },
    serviceState: params.serviceState ?? "LIVE",
    serviceLabel: params.serviceLabel ?? "Live Earth Pulse",
    weatherStatus: snap.weatherStatus,
    aqiStatus: snap.aqiStatus,
    historicalSourceLabel,
    historicalNotice:
      params.historicalNotice ??
      "Historical seasonal context uses 2021–2025 reanalysis or synthetic archive when loaded and is never substituted for live weather.",
    snapshot: snap,
    mood,
    tempClassification,
    advisoryBanner,
    whatToDoNow,
    temperatureCards,
    prepCategories,
    seasonalPlans,
    monthlyPlans,
    riskGuidance,
    emergencyChecklist,
    emergencyScenarios: EMERGENCY_SCENARIOS,
    emergencyContacts: VERIFIED_INDIA_EMERGENCY_CONTACTS,
    reminderRecommendations,
    profileNotes: PROFILE_NOTES,
    limitations,
  }
}
