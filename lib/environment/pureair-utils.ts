import type { AirQualityMetrics, EnvironmentalLocation } from "./types"

export const PUREAIR_DEFAULT_LOCATION: EnvironmentalLocation = {
  locationId: "thane",
  providerLocationId: 1254661,
  cityName: "Thane",
  stateName: "Maharashtra",
  districtName: "Thane District",
  localityName: null,
  displayName: "Thane, Maharashtra",
  country: "India",
  countryCode: "IN",
  latitude: 19.2183,
  longitude: 72.9781,
  timezone: "Asia/Kolkata",
  elevationMeters: 11,
  population: 1841488,
  historicalCityId: "thane",
  availability: {
    historicalData: true,
    liveWeather: true,
    airQuality: true,
    satelliteData: false,
  },
  source: "historical_registry",
}

export type PollutantKey = "pm25" | "pm10" | "nitrogenDioxide" | "ozone" | "carbonMonoxide" | "sulphurDioxide"

export interface UsAqiVisuals {
  level: string
  shortLevel: string
  color: string
  bgTint: string
  borderTint: string
  badgeBg: string
  badgeText: string
  summary: string
}

/**
 * Official US EPA AQI classification mapped to PureAir's approved visual palette.
 * Never classifies unavailable data as Good, and never mixes US AQI with Indian CPCB AQI.
 */
export function getUsAqiVisuals(aqi: number | null): UsAqiVisuals {
  if (aqi === null || !Number.isFinite(aqi)) {
    return {
      level: "Unavailable",
      shortLevel: "Unavailable",
      color: "#92958F",
      bgTint: "#F4F1E8",
      borderTint: "#DDDCD1",
      badgeBg: "#92958F",
      badgeText: "#FFFFFF",
      summary: "Current air quality data is temporarily unavailable for this location.",
    }
  }
  if (aqi <= 50) {
    return {
      level: "Good",
      shortLevel: "Good",
      color: "#3F9561",
      bgTint: "#EAF3EC",
      borderTint: "#B5D3BE",
      badgeBg: "#3F9561",
      badgeText: "#FFFFFF",
      summary: "Air quality is satisfactory, and air pollution poses little or no risk.",
    }
  }
  if (aqi <= 100) {
    return {
      level: "Moderate",
      shortLevel: "Moderate",
      color: "#D4AA36",
      bgTint: "#FAF3DF",
      borderTint: "#E4CE88",
      badgeBg: "#D4AA36",
      badgeText: "#292D36",
      summary: "Air quality is acceptable. Unusually sensitive people should consider limiting prolonged outdoor exertion.",
    }
  }
  if (aqi <= 150) {
    return {
      level: "Unhealthy for Sensitive Groups",
      shortLevel: "Sensitive Groups",
      color: "#E38B34",
      bgTint: "#FBF0E4",
      borderTint: "#E9BC8C",
      badgeBg: "#E38B34",
      badgeText: "#FFFFFF",
      summary: "Members of sensitive groups may experience health effects. The general public is less likely to be affected.",
    }
  }
  if (aqi <= 200) {
    return {
      level: "Unhealthy",
      shortLevel: "Unhealthy",
      color: "#C94D43",
      bgTint: "#F8EAE5",
      borderTint: "#E5B2A8",
      badgeBg: "#C94D43",
      badgeText: "#FFFFFF",
      summary: "Air quality is unhealthy. Limit prolonged or strenuous outdoor activity, especially for sensitive groups.",
    }
  }
  if (aqi <= 300) {
    return {
      level: "Very Unhealthy",
      shortLevel: "Very Unhealthy",
      color: "#8952A0",
      bgTint: "#F3ECF8",
      borderTint: "#CBB2DC",
      badgeBg: "#8952A0",
      badgeText: "#FFFFFF",
      summary: "Health alert: the risk of health effects is increased for everyone. Avoid prolonged outdoor exertion.",
    }
  }
  return {
    level: "Hazardous",
    shortLevel: "Hazardous",
    color: "#803345",
    bgTint: "#F6E8EC",
    borderTint: "#D19DA9",
    badgeBg: "#803345",
    badgeText: "#FFFFFF",
    summary: "Health warning of emergency conditions: everyone is more likely to be affected. Stay indoors where possible.",
  }
}

export const US_AQI_LEGEND = [
  { label: "Good", shortLabel: "Good", range: "0–50", color: "#3F9561" },
  { label: "Moderate", shortLabel: "Moderate", range: "51–100", color: "#D4AA36" },
  { label: "Unhealthy for Sensitive Groups", shortLabel: "Sensitive Groups", range: "101–150", color: "#E38B34" },
  { label: "Unhealthy", shortLabel: "Unhealthy", range: "151–200", color: "#C94D43" },
  { label: "Very Unhealthy", shortLabel: "Very Unhealthy", range: "201–300", color: "#8952A0" },
  { label: "Hazardous", shortLabel: "Hazardous", range: "301+", color: "#803345" },
] as const

/**
 * Returns a restrained, concentration-driven accent color for pollutant cards
 * based on standard US EPA / WHO ambient concentration thresholds (μg/m³).
 */
export function getPollutantAccentColor(key: PollutantKey, value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "#73786F"
  }
  switch (key) {
    case "pm25":
      if (value > 55.4) return "#C94D43"
      if (value > 35.4) return "#D98727"
      if (value > 12.0) return "#D4AA36"
      return "#3F9561"
    case "pm10":
      if (value > 154) return "#C94D43"
      if (value > 54) return "#D98727"
      return "#3F9561"
    case "nitrogenDioxide":
      if (value > 100) return "#C94D43"
      if (value > 40) return "#D98727"
      if (value > 20) return "#D4AA36"
      return "#3F9561"
    case "ozone":
      if (value > 160) return "#C94D43"
      if (value > 100) return "#D98727"
      return "#3F9561"
    case "carbonMonoxide":
      if (value > 4400) return "#D98727"
      return "#292D36"
    case "sulphurDioxide":
      if (value > 75) return "#C94D43"
      if (value > 40) return "#D98727"
      return "#3F9561"
    default:
      return "#292D36"
  }
}

export interface PollutantDefinition {
  key: PollutantKey
  shortName: string
  fullName: string
  unit: string
  explanation: string
  healthContext: string
  environmentalContext: string
}

export const PUREAIR_POLLUTANTS: PollutantDefinition[] = [
  {
    key: "pm25",
    shortName: "PM2.5",
    fullName: "Fine Particulate Matter (PM2.5)",
    unit: "μg/m³",
    explanation: "Fine particulate matter — airborne particles with aerodynamic diameter 2.5 micrometers or smaller.",
    healthContext: "Fine particles can penetrate deep into the respiratory tract and enter the bloodstream, irritating airways and affecting cardiovascular and respiratory health.",
    environmentalContext: "Concentrations vary with regional meteorology, atmospheric mixing height, and local or transported combustion and aerosol plumes.",
  },
  {
    key: "pm10",
    shortName: "PM10",
    fullName: "Coarse Particulate Matter (PM10)",
    unit: "μg/m³",
    explanation: "Coarse particulate matter — inhalable airborne particles with diameter 10 micrometers or smaller.",
    healthContext: "Inhalable coarse particles can irritate the eyes, nose, and throat, and aggravate asthma or chronic bronchitis.",
    environmentalContext: "Often influenced by resuspended road and mineral dust, dry surface conditions, wind speed, and regional aerosol transport.",
  },
  {
    key: "nitrogenDioxide",
    shortName: "NO2",
    fullName: "Nitrogen Dioxide (NO₂)",
    unit: "μg/m³",
    explanation: "Nitrogen dioxide — a reactive gaseous oxide of nitrogen formed during high-temperature combustion.",
    healthContext: "Elevated nitrogen dioxide can inflame airway linings and increase susceptibility to respiratory infections, particularly in children and people with asthma.",
    environmentalContext: "NO₂ also participates in atmospheric photochemistry that contributes to ground-level ozone and secondary particulate matter.",
  },
  {
    key: "ozone",
    shortName: "O3",
    fullName: "Ground-Level Ozone (O₃)",
    unit: "μg/m³",
    explanation: "Ground-level ozone — a secondary oxidant gas formed by sunlight-driven reactions between nitrogen oxides and volatile organic compounds.",
    healthContext: "Ozone can trigger chest tightness, coughing, throat irritation, and reduced lung function during outdoor exertion.",
    environmentalContext: "Typically peaks during sunny afternoon hours when photochemical production is highest and decreases after sunset.",
  },
  {
    key: "carbonMonoxide",
    shortName: "CO",
    fullName: "Carbon Monoxide (CO)",
    unit: "μg/m³",
    explanation: "Carbon monoxide — a colorless, odorless gas produced by incomplete combustion of carbon-containing fuels.",
    healthContext: "High ambient or enclosed-space concentrations reduce oxygen delivery in the body; outdoor ambient levels are typically much lower than indoor enclosed exposures.",
    environmentalContext: "Disperses with wind and vertical mixing, and tends to accumulate during calm, stagnant atmospheric inversions.",
  },
  {
    key: "sulphurDioxide",
    shortName: "SO2",
    fullName: "Sulphur Dioxide (SO₂)",
    unit: "μg/m³",
    explanation: "Sulphur dioxide — a pungent gas released primarily from sulphur-containing fuel combustion and industrial processes.",
    healthContext: "Short-term exposure can constrict airways and cause breathing difficulty, especially for people with asthma during physical activity.",
    environmentalContext: "Can be transported across regional airsheds and oxidize into fine sulfate particulates under humid atmospheric conditions.",
  },
]

export interface HealthGuidanceItem {
  id: "sensitive" | "general" | "home"
  title: string
  shortAdvice: string
  detailedPrecautions: string[]
  disclaimer: string
}

export function getPureAirHealthGuidance(aqi: number | null): HealthGuidanceItem[] {
  const disclaimer =
    "General public-health guidance based on US EPA AQI categories from model-estimated air quality. Not personal medical advice; follow official CPCB/IMD advisories and your clinician's instructions."

  if (aqi === null || !Number.isFinite(aqi)) {
    return [
      {
        id: "sensitive",
        title: "Sensitive Groups",
        shortAdvice: "Air quality reading unavailable. Check local CPCB advisories before strenuous activity.",
        detailedPrecautions: [
          "Live AQI data is currently unavailable for this location.",
          "Children, older adults, and people with asthma or heart/lung conditions should monitor local symptoms and official advisories.",
        ],
        disclaimer,
      },
      {
        id: "general",
        title: "General Public",
        shortAdvice: "Data unavailable. Refresh or verify official local air quality updates.",
        detailedPrecautions: [
          "Try refreshing telemetry or checking nearby locations.",
          "Pay attention to visibility and respiratory comfort when planning outdoor exercise.",
        ],
        disclaimer,
      },
      {
        id: "home",
        title: "At Home",
        shortAdvice: "Maintain normal ventilation while monitoring local air quality updates.",
        detailedPrecautions: [
          "Keep indoor spaces clean and well-ventilated when outdoor air appears clear.",
          "Use exhaust fans while cooking to reduce indoor particulate buildup.",
        ],
        disclaimer,
      },
    ]
  }

  if (aqi <= 50) {
    return [
      {
        id: "sensitive",
        title: "Sensitive Groups",
        shortAdvice: "Conditions are favorable for normal outdoor activity.",
        detailedPrecautions: [
          "Air quality is in the Good range (0–50 US AQI).",
          "People with asthma or respiratory sensitivities should still carry routine rescue medication as a precaution.",
        ],
        disclaimer,
      },
      {
        id: "general",
        title: "General Public",
        shortAdvice: "Ideal conditions for outdoor exercise, walking, and commuting.",
        detailedPrecautions: [
          "Enjoy outdoor activities with minimal air-pollution risk.",
          "Remember that heat, UV, and rainfall conditions should still be checked separately in Safe Hours.",
        ],
        disclaimer,
      },
      {
        id: "home",
        title: "At Home",
        shortAdvice: "Open windows for natural cross-ventilation during comfortable hours.",
        detailedPrecautions: [
          "Natural ventilation helps refresh indoor air.",
          "Use kitchen exhaust ventilation when cooking.",
        ],
        disclaimer,
      },
    ]
  }

  if (aqi <= 100) {
    return [
      {
        id: "sensitive",
        title: "Sensitive Groups",
        shortAdvice: "Unusually sensitive individuals should watch for mild symptoms during prolonged exertion.",
        detailedPrecautions: [
          "Children, older adults, and people with respiratory or cardiovascular conditions may consider shorter or less intense outdoor sessions.",
          "Keep prescribed inhalers or medications accessible during outdoor travel.",
        ],
        disclaimer,
      },
      {
        id: "general",
        title: "General Public",
        shortAdvice: "Outdoor activity is generally acceptable; monitor air quality if exercising near heavy traffic.",
        detailedPrecautions: [
          "Most people can continue usual outdoor routines.",
          "Prefer parks or lower-traffic corridors over congested roadways for brisk exercise.",
        ],
        disclaimer,
      },
      {
        id: "home",
        title: "At Home",
        shortAdvice: "Ventilate during lower-traffic hours and keep indoor dust low.",
        detailedPrecautions: [
          "Open windows during cleaner morning or breezy periods.",
          "Damp-mop dusty floors rather than dry sweeping.",
        ],
        disclaimer,
      },
    ]
  }

  if (aqi <= 150) {
    return [
      {
        id: "sensitive",
        title: "Sensitive Groups",
        shortAdvice: "Reduce prolonged or heavy outdoor exertion and keep medication handy.",
        detailedPrecautions: [
          "Children, older adults, and people with asthma, COPD, or heart disease should cut back on prolonged or strenuous outdoor activity.",
          "Take frequent breaks indoors and watch for coughing, wheezing, or shortness of breath.",
        ],
        disclaimer,
      },
      {
        id: "general",
        title: "General Public",
        shortAdvice: "Keep strenuous outdoor workouts lighter and watch for lower-pollution windows.",
        detailedPrecautions: [
          "General public is less likely to be affected, though prolonged exertion near busy roads may cause mild irritation.",
          "Check the Forecast tab for relatively lower-pollution hours.",
        ],
        disclaimer,
      },
      {
        id: "home",
        title: "At Home",
        shortAdvice: "Keep roadside windows closed during peak traffic; use air filtration if available.",
        detailedPrecautions: [
          "Close windows facing busy roads during rush hours.",
          "If using an air purifier with a HEPA filter, run it in occupied rooms.",
        ],
        disclaimer,
      },
    ]
  }

  if (aqi <= 200) {
    return [
      {
        id: "sensitive",
        title: "Sensitive Groups",
        shortAdvice: "Avoid prolonged outdoor exertion and keep medication handy.",
        detailedPrecautions: [
          "People with respiratory or heart conditions, children, and older adults should avoid prolonged or heavy outdoor exertion.",
          "Move physical activity indoors and consider a well-fitting N95/KN95 mask if outdoor travel is unavoidable.",
        ],
        disclaimer,
      },
      {
        id: "general",
        title: "General Public",
        shortAdvice: "Keep outdoor activity light and stay alert to updates.",
        detailedPrecautions: [
          "Reduce prolonged or heavy outdoor exertion and take more breaks.",
          "Choose cleaner indoor spaces for exercise and monitor upcoming 48-hour forecast trends.",
        ],
        disclaimer,
      },
      {
        id: "home",
        title: "At Home",
        shortAdvice: "Keep windows closed, run a HEPA air purifier if available, and monitor AQI updates.",
        detailedPrecautions: [
          "Keep exterior doors and windows closed during elevated pollution periods.",
          "Avoid burning incense, candles, or indoor smoke sources that further degrade indoor air.",
        ],
        disclaimer,
      },
    ]
  }

  return [
    {
      id: "sensitive",
      title: "Sensitive Groups",
      shortAdvice: "Remain indoors and avoid all physical exertion outdoors.",
      detailedPrecautions: [
        "All sensitive groups should stay indoors with clean filtered air and keep necessary medications immediately accessible.",
        "Seek medical guidance promptly if experiencing chest tightness, wheezing, or unusual fatigue.",
      ],
      disclaimer,
    },
    {
      id: "general",
      title: "General Public",
      shortAdvice: "Avoid outdoor exertion; wear a well-fitting N95 mask if travel is essential.",
      detailedPrecautions: [
        "Everyone may experience health effects; reschedule outdoor events and workouts.",
        "Follow official CPCB/IMD health advisories for your city.",
      ],
      disclaimer,
    },
    {
      id: "home",
      title: "At Home",
      shortAdvice: "Seal drafts, run HEPA air purification continuously, and avoid indoor smoke.",
      detailedPrecautions: [
        "Keep all windows closed and seal gaps where outdoor haze enters.",
        "Run HEPA air purifiers on medium-high in bedrooms and living areas.",
      ],
      disclaimer,
    },
  ]
}

export interface DailyForecastSummary {
  dateKey: string
  dayLabel: string
  dateLabel: string
  avgAqi: number | null
  peakAqi: number | null
  minAqi: number | null
  avgPm25: number | null
  hoursCount: number
  points: AirQualityMetrics[]
}

export function groupForecastByDay(points: AirQualityMetrics[]): DailyForecastSummary[] {
  const byDate = new Map<string, AirQualityMetrics[]>()
  for (const p of points) {
    const dateKey = p.time.slice(0, 10)
    const list = byDate.get(dateKey) ?? []
    list.push(p)
    byDate.set(dateKey, list)
  }

  const entries = Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b))
  return entries.map(([dateKey, dayPoints], idx) => {
    const aqis = dayPoints.map((d) => d.usAqi).filter((v): v is number => v !== null)
    const pm25s = dayPoints.map((d) => d.pm25).filter((v): v is number => v !== null)
    const dt = new Date(`${dateKey}T12:00:00+05:30`)
    const dayLabel =
      idx === 0
        ? "Today"
        : dt.toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" })
    const dateLabel = dt.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "Asia/Kolkata",
    })
    return {
      dateKey,
      dayLabel,
      dateLabel,
      avgAqi: aqis.length ? Math.round(aqis.reduce((s, v) => s + v, 0) / aqis.length) : null,
      peakAqi: aqis.length ? Math.max(...aqis) : null,
      minAqi: aqis.length ? Math.min(...aqis) : null,
      avgPm25: pm25s.length
        ? Number((pm25s.reduce((s, v) => s + v, 0) / pm25s.length).toFixed(1))
        : null,
      hoursCount: dayPoints.length,
      points: dayPoints,
    }
  })
}

export function findLowestPollutionWindow(
  points: AirQualityMetrics[],
  windowSize = 3
): { startLabel: string; endLabel: string; avgAqi: number } | null {
  const valid = points.slice(0, 48).filter((p) => p.usAqi !== null)
  if (valid.length < windowSize) return null
  let bestSum = Infinity
  let bestIdx = 0
  for (let i = 0; i <= valid.length - windowSize; i++) {
    let sum = 0
    for (let j = 0; j < windowSize; j++) {
      sum += valid[i + j].usAqi ?? 0
    }
    if (sum < bestSum) {
      bestSum = sum
      bestIdx = i
    }
  }
  const formatTime = (iso: string) => {
    const d = new Date(`${iso}:00+05:30`.replace(/:00:00\+05:30$/, ":00+05:30"))
    if (Number.isNaN(d.getTime())) return iso.slice(11, 16)
    return d.toLocaleString("en-IN", {
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    })
  }
  return {
    startLabel: formatTime(valid[bestIdx].time),
    endLabel: formatTime(valid[bestIdx + windowSize - 1].time),
    avgAqi: Math.round(bestSum / windowSize),
  }
}

export function formatIstTimeLabel(iso: string): string {
  const normalized = iso.length === 16 ? `${iso}:00+05:30` : iso
  const d = new Date(normalized)
  if (Number.isNaN(d.getTime())) return iso.slice(11, 16) || iso
  return d.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  })
}

export function formatRelativeMinutes(iso: string | null): string {
  if (!iso) return "Updated recently"
  const normalized = iso.length === 16 ? `${iso}:00+05:30` : iso
  const ms = Date.parse(normalized)
  if (Number.isNaN(ms)) return "Updated recently"
  const diffMin = Math.max(0, Math.round((Date.now() - ms) / 60000))
  if (diffMin < 1) return "Updated just now"
  if (diffMin === 1) return "Updated 1 min ago"
  if (diffMin < 60) return `Updated ${diffMin} min ago`
  const hrs = Math.round(diffMin / 60)
  return hrs === 1 ? "Updated 1 hr ago" : `Updated ${hrs} hrs ago`
}
