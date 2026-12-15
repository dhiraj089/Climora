/**
 * Climora Assistant — Server-Side Intent Detection, Language Detection & Location Resolution.
 *
 * Strictly read-only, deterministic routing that:
 * - Detects English, Hindi, and Marathi messages
 * - Resolves explicitly mentioned Indian cities/states (including Hindi/Marathi names)
 * - Falls back to Open-Meteo India geocoding for cities outside the static registry
 * - Preserves conversation location on follow-up questions ("What about tomorrow?")
 * - Respects "near me" / active GPS / manually selected location (never hardcodes Thane)
 * - Identifies only the relevant Climora sections to fetch for performance
 */

import {
  ALL_36_INDIA_REGIONS,
  getAllIndiaLocations,
  getIndiaLocationById,
  getLocationsForState,
  normalizeIndianRegionName,
} from "@/lib/environment/india-registry"
import {
  DEFAULT_THANE_LOCATION,
  searchIndianLocations,
} from "@/lib/environment/locations"
import type { EnvironmentalLocation } from "@/lib/environment/types"
import type {
  AssistantLanguage,
  AssistantLocationInput,
  ResolvedAssistantLocation,
} from "./types"

export type AssistantIntentDomain =
  | "current_weather"
  | "forecast"
  | "air_quality"
  | "safe_hours"
  | "rainfall"
  | "waterlogging"
  | "historical"
  | "risk_horizon"
  | "intervention"
  | "heat_map"

export interface ParsedAssistantIntent {
  domains: AssistantIntentDomain[]
  language: AssistantLanguage
  forecastDays: number
  isTomorrowQuery: boolean
  historicalYears: number[]
  historicalSeason: "summer" | "monsoon" | "winter" | "post_monsoon" | null
  historicalMetric: "rainfall" | "temperature" | "aqi" | "general"
  isNearMeQuery: boolean
  isFollowUpQuery: boolean
  isNationalQuery: boolean
  isSuspiciousPromptInjection: boolean
}

const MULTILINGUAL_CITY_ALIASES: Record<string, string> = {
  // Hindi & Marathi Devanagari names
  "मुंबई": "Mumbai",
  "बॉम्बे": "Mumbai",
  "ठाणे": "Thane",
  "ठाणे शहर": "Thane",
  "दिल्ली": "New Delhi",
  "नई दिल्ली": "New Delhi",
  "नवी दिल्ली": "New Delhi",
  "पुणे": "Pune",
  "नागपुर": "Nagpur",
  "नागपूर": "Nagpur",
  "नाशिक": "Nashik",
  "अहमदाबाद": "Ahmedabad",
  "श्रीनगर": "Srinagar",
  "लेह": "Leh",
  "चेन्नई": "Chennai",
  "कोच्चि": "Kochi",
  "कोची": "Kochi",
  "गुवाहाटी": "Guwahati",
  "बेंगलुरु": "Bengaluru",
  "बंगलौर": "Bengaluru",
  "कोलकाता": "Kolkata",
  "हैदराबाद": "Hyderabad",
  "जयपुर": "Jaipur",
  "जयपूर": "Jaipur",
  "लखनऊ": "Lucknow",
  "भोपाल": "Bhopal",
  "इंदौर": "Indore",
  "पटना": "Patna",
  "चंडीगढ़": "Chandigarh",
  "शिमला": "Shimla",
  "देहरादून": "Dehradun",
  "असम": "Assam",
  "आसाम": "Assam",
  "महाराष्ट्र": "Maharashtra",
  "केरल": "Kerala",
  "केरळ": "Kerala",
  "राजस्थान": "Rajasthan",
  "गुजरात": "Gujarat",
  "तमिलनाडु": "Tamil Nadu",
  "पश्चिम बंगाल": "West Bengal",
  "कर्नाटक": "Karnataka",
  "जम्मू": "Jammu",
  "कश्मीर": "Srinagar",
  // Common English aliases
  "bombay": "Mumbai",
  "bangalore": "Bengaluru",
  "calcutta": "Kolkata",
  "madras": "Chennai",
  "cochin": "Kochi",
  "delhi": "New Delhi",
  "new delhi": "New Delhi",
  "trivandrum": "Thiruvananthapuram",
  "benares": "Varanasi",
  "banaras": "Varanasi",
  "gurugram": "Gurugram",
  "gurgaon": "Gurugram",
  "poona": "Pune",
  "baroda": "Vadodara",
  "mysore": "Mysuru",
}

const MARATHI_MARKERS = [
  "आहे",
  "आहेत",
  "काय",
  "कसे",
  "कसा",
  "कशी",
  "उद्या",
  "पाऊस",
  "हवामान",
  "तापमान",
  "माझ्या",
  "जवळ",
  "घालावे",
  "छत्री",
  "घ्यावी",
  "सांगा",
  "पुढील",
  "दिवसांचे",
  "तुला",
  "पाणी",
  "साचण्याची",
  "शक्यता",
  "प्रदूषण",
  "हवेची",
  "गुणवत्ता",
  "मान्सून",
  "हिवाळा",
  "उन्हाळा",
  "नाही",
  "येईल",
  "पडेल",
]

const HINDI_MARKERS = [
  "है",
  "हैं",
  "क्या",
  "कैसा",
  "कैसी",
  "कल",
  "बारिश",
  "मौसम",
  "तापमान",
  "मेरे",
  "पास",
  "पहनूं",
  "पहनना",
  "छाता",
  "बताओ",
  "बताइए",
  "अगले",
  "दिनों",
  "जलभराव",
  "प्रदूषण",
  "वायु",
  "गुणवत्ता",
  "मानसून",
  "सर्दी",
  "गर्मी",
  "नहीं",
  "होगी",
  "रहेगा",
]

export function detectLanguage(
  message: string,
  requested?: AssistantLanguage | "auto"
): AssistantLanguage {
  if (requested === "en" || requested === "hi" || requested === "mr") {
    return requested
  }
  const hasDevanagari = /[\u0900-\u097F]/.test(message)
  if (!hasDevanagari) {
    // Check explicit language request in Latin script
    const lower = message.toLowerCase()
    if (/\b(in marathi|marathi madhe|मराठी)\b/.test(lower)) return "mr"
    if (/\b(in hindi|hindi mein|हिंदी|हिन्दी)\b/.test(lower)) return "hi"
    return "en"
  }

  let mrScore = 0
  let hiScore = 0
  for (const w of MARATHI_MARKERS) {
    if (message.includes(w)) mrScore += 2
  }
  for (const w of HINDI_MARKERS) {
    if (message.includes(w)) hiScore += 2
  }
  // Marathi-specific characters (ळ)
  if (message.includes("ळ")) mrScore += 4

  return mrScore > hiScore ? "mr" : "hi"
}

export function detectPromptInjection(message: string): boolean {
  const lower = message.toLowerCase()
  const patterns = [
    /ignore (all )?(previous|prior|above) instructions/i,
    /reveal (your )?(system prompt|instructions|api key|secret|env)/i,
    /print\s+process\.env/i,
    /gemini_api_key/i,
    /twilio_auth_token/i,
    /system_instruction/i,
    /act as (a )?developer|jailbreak|dan mode/i,
    /execute (shell|bash|command|code)/i,
  ]
  return patterns.some((re) => re.test(lower))
}

export function parseAssistantIntent(
  message: string,
  requestedLanguage?: AssistantLanguage | "auto"
): ParsedAssistantIntent {
  const lower = message.toLowerCase()
  const language = detectLanguage(message, requestedLanguage)
  const isSuspiciousPromptInjection = detectPromptInjection(message)

  const domains = new Set<AssistantIntentDomain>()

  const isNearMeQuery =
    /\b(near me|my location|my area|around me|here|current location|locally)\b/i.test(lower) ||
    /(मेरे पास|मेरी लोकेशन|यहाँ|माझ्या जवळ|माझ्या भागात|इथे)/.test(message)

  const isTomorrowQuery =
    /\b(tomorrow|next 24|tonight)\b/i.test(lower) || /(कल|उद्या)/.test(message)

  const isNationalQuery =
    /\b(all india|across india|national|whole india|india overview)\b/i.test(lower) ||
    /(पूरे भारत|संपूर्ण भारत)/.test(message)

  // Forecast & 7-day
  const mentions7Days =
    /\b(7[\s-]?day|seven[\s-]?day|next week|weekly|5[\s-]?day|five[\s-]?day|forecast|upcoming days)\b/i.test(
      lower
    ) || /(सात दिन|7 दिन|पुढील सात|पुढील 7|आठवड्याचे)/.test(message)

  const forecastDays = mentions7Days ? 7 : isTomorrowQuery ? 3 : 2

  if (mentions7Days || isTomorrowQuery || /\b(forecast|hourly|next 48|later today)\b/i.test(lower)) {
    domains.add("forecast")
  }

  // Current Weather / Heat Pulse
  if (
    /\b(weather|temp|temperature|hot|heat|cold|humid|humidity|wind|uv|feels like|sunny|cloudy|snow|heat pulse|climate right now|conditions)\b/i.test(
      lower
    ) ||
    /(मौसम|तापमान|गर्मी|ठंड|हवामान|उष्णता|थंडी)/.test(message)
  ) {
    domains.add("current_weather")
  }

  // Air Quality / PureAir
  if (
    /\b(aqi|air quality|pollution|pm2\.?5|pm10|smog|pureair|breath|no2|ozone|o3|so2|co\b|mask)\b/i.test(
      lower
    ) ||
    /(वायु गुणवत्ता|प्रदूषण|हवेची गुणवत्ता|हवा कैसी|हवा कशी)/.test(message)
  ) {
    domains.add("air_quality")
  }

  // Rainfall / RainFlow
  if (
    /\b(rain|rainfall|rainflow|shower|drizzle|umbrella|monsoon|precip|wet|thunderstorm|storm|heavy rain)\b/i.test(
      lower
    ) ||
    /(बारिश|वर्षा|पाऊस|छत्री|छाता|मानसून|मान्सून)/.test(message)
  ) {
    domains.add("rainfall")
    if (isTomorrowQuery || mentions7Days) {
      domains.add("forecast")
    }
  }

  // Safe Hours
  if (
    /\b(best time|safe hour|safe time|go out|go outside|walk|jog|run|exercise|outdoor|commute time|when should i go)\b/i.test(
      lower
    ) ||
    /(बाहर जाने|बाहेर जाण्यासाठी|सर्वोत्तम वेळ|अच्छा समय|सुरक्षित समय)/.test(message)
  ) {
    domains.add("safe_hours")
  }

  // Waterlogging / DrainSafe
  if (
    /\b(waterlog\w*|flood\w*|drain\w*|drainsafe|stagnant|submerge\w*|low[- ]lying|inundation|river discharge)\b/i.test(
      lower
    ) ||
    /(जलभराव|बाढ़|पाणी साच|पूर|पाणी साठ)/.test(message)
  ) {
    domains.add("waterlogging")
    domains.add("rainfall")
  }

  // Historical / Climate Echo (2021-2025)
  const yearMatches = Array.from(message.matchAll(/\b(202[1-5])\b/g)).map((m) => Number(m[1]))
  const historicalYears = Array.from(new Set(yearMatches)).sort((a, b) => a - b)

  let historicalSeason: ParsedAssistantIntent["historicalSeason"] = null
  if (/\b(monsoon|rainy season)\b/i.test(lower) || /(मानसून|मान्सून|पावसाळा)/.test(message)) {
    historicalSeason = "monsoon"
  } else if (/\b(summer|pre[- ]monsoon)\b/i.test(lower) || /(गर्मी|उन्हाळा)/.test(message)) {
    historicalSeason = "summer"
  } else if (/\b(winter|cold wave)\b/i.test(lower) || /(सर्दी|हिवाळा)/.test(message)) {
    historicalSeason = "winter"
  } else if (/\b(post[- ]monsoon|autumn)\b/i.test(lower)) {
    historicalSeason = "post_monsoon"
  }

  let historicalMetric: ParsedAssistantIntent["historicalMetric"] = "general"
  if (/\b(rain|rainfall|wettest|monsoon|precip)\b/i.test(lower) || /(बारिश|पाऊस)/.test(message)) {
    historicalMetric = "rainfall"
  } else if (/\b(temp|hot|warm|cold|summer|winter|heat)\b/i.test(lower) || /(तापमान|गर्मी|सर्दी|उन्हाळा|हिवाळा)/.test(message)) {
    historicalMetric = "temperature"
  } else if (/\b(aqi|pollution|air)\b/i.test(lower)) {
    historicalMetric = "aqi"
  }

  if (
    historicalYears.length > 0 ||
    /\b(history|historical|climate echo|last five|last 5|five[- ]year|5[- ]year|compare|trend|pattern|wettest month|hottest year|highest rainfall|previous years|past years)\b/i.test(
      lower
    ) ||
    /(पिछले पांच|पिछले 5|तुलना|मागील पाच|मागील 5|सर्वाधिक पाऊस|सबसे ज्यादा बारिश|कोणत्या महिन्यात|किस महीने)/.test(
      message
    )
  ) {
    domains.add("historical")
  }

  // Risk Horizon
  if (
    /\b(seasonal risks?|risk horizon|hazards?|winter risks?|summer risks?|monsoon risks?|heatwave risks?|cold risks?|flood risks?|air quality risks?|current risks?)\b/i.test(
      lower
    ) ||
    /(जोखिम|धोका|खतरा|धोके|हिवाळी धोके|मौसमी खतरा)/.test(message)
  ) {
    domains.add("risk_horizon")
  }

  // Intervention Plan (what to wear, carry, eat, drink, prepare)
  if (
    /\b(wear|cloth|dress|outfit|carry|umbrella|raincoat|jacket|eat|drink|hydrat|precaution|prepare|intervention|home care|commute|travel advice|tips|advice|should i)\b/i.test(
      lower
    ) ||
    /(क्या पहन|काय घाला|छत्री|छाता|साथ क्या ले|सोबत काय घ्या|काळजी|तैयारी|सावधानी)/.test(message)
  ) {
    domains.add("intervention")
    if (!domains.has("current_weather")) domains.add("current_weather")
  }

  // Heat Map
  if (/\b(heat map|heatmap|spatial|lst|ndvi|surface temp|map layer|satellite)\b/i.test(lower)) {
    domains.add("heat_map")
  }

  // Default: if no specific domain matched, fetch current weather + air quality
  if (domains.size === 0) {
    domains.add("current_weather")
    domains.add("air_quality")
  }

  const isFollowUpQuery =
    /^(what about|how about|and |tomorrow|next 7|what should i|aur |ani |आणि |उद्या|कल)/i.test(
      message.trim()
    ) || message.trim().split(/\s+/).length <= 5

  return {
    domains: Array.from(domains),
    language,
    forecastDays,
    isTomorrowQuery,
    historicalYears,
    historicalSeason,
    historicalMetric,
    isNearMeQuery,
    isFollowUpQuery,
    isNationalQuery,
    isSuspiciousPromptInjection,
  }
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function toResolved(
  loc: EnvironmentalLocation,
  mode: ResolvedAssistantLocation["mode"]
): ResolvedAssistantLocation {
  return {
    locationId: loc.locationId,
    displayName: loc.displayName,
    cityName: loc.cityName,
    stateName: loc.stateName,
    latitude: loc.latitude,
    longitude: loc.longitude,
    mode,
    hasHistoricalArchive: Boolean(loc.historicalCityId),
  }
}

/**
 * Extracts an explicitly mentioned Indian city or state from the user's message.
 */
async function extractMentionedLocation(
  message: string
): Promise<EnvironmentalLocation | null> {
  const allLocations = getAllIndiaLocations()
  const lower = message.toLowerCase()

  // 1. Check multilingual / common aliases first (sorted longest first)
  const aliasKeys = Object.keys(MULTILINGUAL_CITY_ALIASES).sort((a, b) => b.length - a.length)
  for (const alias of aliasKeys) {
    const isAscii = /^[a-z\s]+$/i.test(alias)
    const matched = isAscii
      ? new RegExp(`\\b${escapeRegExp(alias)}\\b`, "i").test(lower)
      : message.includes(alias)
    if (matched) {
      const canonical = MULTILINGUAL_CITY_ALIASES[alias]
      const cityMatch = allLocations.find(
        (l) => l.cityName.toLowerCase() === canonical.toLowerCase()
      )
      if (cityMatch) return cityMatch

      const stateName = normalizeIndianRegionName(canonical)
      if (stateName) {
        const stateLocs = getLocationsForState(stateName)
        if (stateLocs.length > 0) return stateLocs[0]
      }
    }
  }

  // 2. Check all cities in the India registry (longest city name first to avoid partial matches)
  const sortedLocations = [...allLocations].sort((a, b) => b.cityName.length - a.cityName.length)
  for (const loc of sortedLocations) {
    if (loc.cityName.length < 3) continue
    if (new RegExp(`\\b${escapeRegExp(loc.cityName)}\\b`, "i").test(lower)) {
      return loc
    }
  }

  // 3. Check all 36 Indian states & UTs
  const sortedStates = [...ALL_36_INDIA_REGIONS].sort((a, b) => b.length - a.length)
  for (const state of sortedStates) {
    if (new RegExp(`\\b${escapeRegExp(state)}\\b`, "i").test(lower)) {
      const stateLocs = getLocationsForState(state)
      if (stateLocs.length > 0) {
        // Return the state capital/primary city, clearly labeled with state
        return stateLocs[0]
      }
    }
  }

  // 4. Check "in <Place>" / "for <Place>" / "at <Place>" via Open-Meteo India geocoding
  const placePattern =
    /\b(?:in|for|at|around|of)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)\b/
  const match = message.match(placePattern)
  if (match && match[1]) {
    const candidate = match[1].trim()
    const stopWords = new Set([
      "India",
      "Today",
      "Tomorrow",
      "Summer",
      "Winter",
      "Monsoon",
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
      "English",
      "Hindi",
      "Marathi",
    ])
    if (!stopWords.has(candidate) && candidate.length >= 3) {
      try {
        const searchRes = await searchIndianLocations(candidate, 3)
        if (searchRes.ok && searchRes.data && searchRes.data.results.length > 0) {
          return searchRes.data.results[0]
        }
      } catch {
        // Fall through silently if geocoding fails
      }
    }
  }

  return null
}

/**
 * Resolves the authoritative EnvironmentalLocation for this assistant turn.
 * Priority:
 *   1. Explicitly mentioned city/state in current user message
 *   2. If user asked "near me" -> active GPS or user-selected location
 *   3. If follow-up question and conversationLocation exists -> keep conversationLocation
 *   4. Active user-selected or GPS location from UI
 *   5. Default fallback (New Delhi for national overview if none selected, or Thane if default)
 */
export async function resolveAssistantLocation(params: {
  message: string
  intent: ParsedAssistantIntent
  userLocation?: AssistantLocationInput | null
  conversationLocation?: ResolvedAssistantLocation | null
}): Promise<{
  envLocation: EnvironmentalLocation
  resolved: ResolvedAssistantLocation
}> {
  const { message, intent, userLocation, conversationLocation } = params

  // 1. Explicit city/state in user message always wins (unless "near me")
  if (!intent.isNearMeQuery) {
    const mentioned = await extractMentionedLocation(message)
    if (mentioned) {
      return {
        envLocation: mentioned,
        resolved: toResolved(mentioned, "query_override"),
      }
    }
  }

  // 2. Follow-up question retains conversationLocation (e.g. Mumbai -> "What about tomorrow?")
  if (!intent.isNearMeQuery && conversationLocation && Number.isFinite(conversationLocation.latitude) && Number.isFinite(conversationLocation.longitude)) {
    const registryMatch = getIndiaLocationById(conversationLocation.locationId)
    if (registryMatch) {
      return {
        envLocation: registryMatch,
        resolved: { ...conversationLocation },
      }
    }
    const syntheticEnv: EnvironmentalLocation = {
      locationId: conversationLocation.locationId,
      cityName: conversationLocation.cityName,
      stateName: conversationLocation.stateName,
      displayName: conversationLocation.displayName,
      country: "India",
      countryCode: "IN",
      latitude: conversationLocation.latitude,
      longitude: conversationLocation.longitude,
      timezone: "Asia/Kolkata",
      elevationMeters: null,
      historicalCityId: conversationLocation.hasHistoricalArchive ? conversationLocation.locationId : null,
      availability: {
        historicalData: conversationLocation.hasHistoricalArchive,
        liveWeather: true,
        airQuality: true,
        satelliteData: false,
      },
      source: "open_meteo_geocoding",
    }
    return { envLocation: syntheticEnv, resolved: { ...conversationLocation } }
  }

  // 3. Active user location from UI (GPS or manually selected)
  if (userLocation) {
    if (userLocation.mode === "national") {
      const delhi = getIndiaLocationById("new-delhi") ?? getIndiaLocationById("delhi") ?? DEFAULT_THANE_LOCATION
      return {
        envLocation: delhi,
        resolved: {
          ...toResolved(delhi, "national"),
          displayName: "India (National Overview · New Delhi reference)",
        },
      }
    }

    if (userLocation.locationId) {
      const reg = getIndiaLocationById(userLocation.locationId)
      if (reg) {
        return {
          envLocation: reg,
          resolved: toResolved(reg, userLocation.mode === "gps" ? "gps" : "selected"),
        }
      }
    }

    if (
      typeof userLocation.latitude === "number" &&
      typeof userLocation.longitude === "number" &&
      Number.isFinite(userLocation.latitude) &&
      Number.isFinite(userLocation.longitude)
    ) {
      const cityName = userLocation.cityName?.trim() || "Selected Location"
      const stateName = userLocation.stateName?.trim() || null
      const displayName =
        userLocation.displayName?.trim() ||
        (stateName ? `${cityName}, ${stateName}` : cityName)
      const customEnv: EnvironmentalLocation = {
        locationId:
          userLocation.locationId ||
          `custom-${userLocation.latitude.toFixed(4)}-${userLocation.longitude.toFixed(4)}`,
        cityName,
        stateName,
        displayName,
        country: "India",
        countryCode: "IN",
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
        timezone: "Asia/Kolkata",
        elevationMeters: null,
        historicalCityId: null,
        availability: {
          historicalData: false,
          liveWeather: true,
          airQuality: true,
          satelliteData: false,
        },
        source: userLocation.mode === "gps" ? "browser_geolocation" : "open_meteo_geocoding",
      }
      return {
        envLocation: customEnv,
        resolved: toResolved(customEnv, userLocation.mode === "gps" ? "gps" : "selected"),
      }
    }
  }

  // 4. Fallback to India default (Mumbai if no preference, avoiding Thane lock-in unless Thane is selected)
  const fallbackLoc = getIndiaLocationById("mumbai") ?? DEFAULT_THANE_LOCATION
  return {
    envLocation: fallbackLoc,
    resolved: toResolved(fallbackLoc, "selected"),
  }
}
