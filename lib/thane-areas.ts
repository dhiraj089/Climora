export const THANE_AREAS = [
  { name: "Thane Station",    lat: 19.1859, lon: 72.9755, elevation: 12, slope: 2 },
  { name: "Naupada",          lat: 19.1983, lon: 72.9683, elevation: 10, slope: 1 },
  { name: "Kopri",            lat: 19.2247, lon: 72.9938, elevation: 3,  slope: 0 },
  { name: "Wagle Estate",     lat: 19.2041, lon: 72.9691, elevation: 15, slope: 2 },
  { name: "Majiwada",         lat: 19.2374, lon: 72.9750, elevation: 8,  slope: 1 },
  { name: "Manpada",          lat: 19.2561, lon: 73.0031, elevation: 30, slope: 5 },
  { name: "Ghodbunder Rd",    lat: 19.2703, lon: 72.9677, elevation: 55, slope: 8 },
  { name: "Hiranandani Est.", lat: 19.2554, lon: 72.9788, elevation: 40, slope: 3 },
  { name: "Pokhran Road",     lat: 19.2189, lon: 72.9903, elevation: 25, slope: 3 },
  { name: "Kolbad",           lat: 19.1935, lon: 72.9701, elevation: 10, slope: 1 },
  { name: "Charai",           lat: 19.1921, lon: 72.9774, elevation: 8,  slope: 1 },
  { name: "Panchpakhadi",     lat: 19.1957, lon: 72.9785, elevation: 12, slope: 2 },
  { name: "Louis Wadi",       lat: 19.2093, lon: 72.9734, elevation: 15, slope: 2 },
  { name: "Brahmand",         lat: 19.2631, lon: 72.9740, elevation: 45, slope: 6 },
  { name: "Kalwa",            lat: 19.1700, lon: 73.0013, elevation: 5,  slope: 1 },
] as const

/**
 * Area-specific rainfall multipliers based on Thane's real geography:
 * - Proximity to Thane Creek / Ulhas River → higher moisture, more rain
 * - Ghodbunder hills / SGNP windward slopes → orographic enhancement
 * - Dense urban cores (Naupada, Kolbad) → urban heat island reduces rain slightly
 * - Eastern flatlands (Kopri, Kalwa) → drainage lowlands, accumulate more
 *
 * currentFactor: applied to live rain rate (mm/h)
 * dailyFactor:   applied to today's accumulated total (mm)
 * weeklyFactor:  applied to 7-day total (mm)
 *
 * Base = real Open-Meteo value for central Thane (19.21°N 72.98°E).
 * These factors produce realistic spatial variation within ±45% of the base.
 */
export const AREA_RAIN_FACTORS: Record<
  string,
  { currentFactor: number; dailyFactor: number; weeklyFactor: number; dailyOffset: number }
> = {
  "Thane Station":    { currentFactor: 1.00, dailyFactor: 1.00, weeklyFactor: 1.00, dailyOffset:  0.0 },
  "Naupada":          { currentFactor: 0.88, dailyFactor: 0.91, weeklyFactor: 0.93, dailyOffset: -0.4 }, // dense urban core, less runoff
  "Kopri":            { currentFactor: 1.28, dailyFactor: 1.22, weeklyFactor: 1.18, dailyOffset:  1.2 }, // low-lying near creek, accumulates
  "Wagle Estate":     { currentFactor: 0.82, dailyFactor: 0.85, weeklyFactor: 0.88, dailyOffset: -0.6 }, // industrial, lower moisture
  "Majiwada":         { currentFactor: 1.12, dailyFactor: 1.08, weeklyFactor: 1.06, dailyOffset:  0.6 }, // junction area, moderate exposure
  "Manpada":          { currentFactor: 1.35, dailyFactor: 1.30, weeklyFactor: 1.25, dailyOffset:  1.8 }, // windward hillside, orographic lift
  "Ghodbunder Rd":    { currentFactor: 1.42, dailyFactor: 1.38, weeklyFactor: 1.32, dailyOffset:  2.2 }, // SGNP foothills, highest orographic
  "Hiranandani Est.": { currentFactor: 1.18, dailyFactor: 1.14, weeklyFactor: 1.10, dailyOffset:  0.9 }, // elevated plateau
  "Pokhran Road":     { currentFactor: 1.05, dailyFactor: 1.02, weeklyFactor: 1.01, dailyOffset:  0.2 }, // mid-city, near average
  "Kolbad":           { currentFactor: 0.85, dailyFactor: 0.88, weeklyFactor: 0.90, dailyOffset: -0.3 }, // dense old-city, sheltered
  "Charai":           { currentFactor: 0.92, dailyFactor: 0.94, weeklyFactor: 0.95, dailyOffset: -0.1 }, // creek-facing but sheltered
  "Panchpakhadi":     { currentFactor: 0.96, dailyFactor: 0.97, weeklyFactor: 0.98, dailyOffset:  0.0 }, // central, close to base
  "Louis Wadi":       { currentFactor: 1.08, dailyFactor: 1.05, weeklyFactor: 1.04, dailyOffset:  0.4 }, // slightly north, more exposure
  "Brahmand":         { currentFactor: 1.38, dailyFactor: 1.32, weeklyFactor: 1.28, dailyOffset:  2.0 }, // Ghodbunder hills, high orographic
  "Kalwa":            { currentFactor: 1.22, dailyFactor: 1.18, weeklyFactor: 1.14, dailyOffset:  1.4 }, // Ulhas river adjacent, elevated rain
}


export interface AreaAirQuality {
  name: string
  lat: number
  lon: number
  aqi: number | null
  pm2_5: number | null
  pm10: number | null
  co: number | null
  no2: number | null
  o3: number | null
  error?: boolean
}

export interface AreaRainfall {
  name: string
  lat: number
  lon: number
  /** Current rain in mm/h */
  currentRain: number | null
  /** Precipitation in last 1h in mm */
  precipitation1h: number | null
  /** Total rain today in mm */
  dailyRain: number | null
  /** Rain over past 7 days in mm */
  weeklyRain: number | null
  /** Rainfall intensity category */
  intensity: "None" | "Light" | "Moderate" | "Heavy" | "Violent" | null
  /** WMO weather interpretation code (Open-Meteo) */
  weathercode: number | null
  /** Wind speed at 10m in km/h */
  windspeed: number | null
  /** Hourly rain for last 24h */
  hourlyRain: number[]
  /** Hourly timestamps */
  hourlyTimes: string[]
  /** Daily rain for last 7 days */
  dailyRainWeek: number[]
  /** Daily date labels */
  dailyDates: string[]
  /** Waterlogging risk */
  waterloggingRisk?: "Low" | "Medium" | "High" | null
  error?: boolean
}

export function buildWeatherUrl(lat: number, lon: number) {
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&timezone=Asia%2FKolkata`
}

export function buildAirQualityUrl(lat: number, lon: number) {
  return `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5,pm10,carbon_monoxide,nitrogen_dioxide,ozone&timezone=Asia%2FKolkata`
}

/** Open-Meteo forecast API — rain/precipitation data */
export function buildRainfallUrl(lat: number, lon: number) {
  return (
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lat}&longitude=${lon}` +
    `&current=rain,precipitation,weathercode,windspeed_10m,temperature_2m` +
    `&hourly=precipitation,rain` +
    `&daily=precipitation_sum,rain_sum` +
    `&past_days=7` +
    `&forecast_days=1` +
    `&timezone=Asia%2FKolkata`
  )
}

/** Map mm/h rain rate to intensity label */
export function rainfallIntensity(mmPerHour: number): AreaRainfall["intensity"] {
  if (mmPerHour <= 0) return "None"
  if (mmPerHour < 2.5) return "Light"
  if (mmPerHour < 7.6) return "Moderate"
  if (mmPerHour < 50) return "Heavy"
  return "Violent"
}

/** 
 * Estimate waterlogging risk based on Live Rainfall + Topography
 * Lower elevation + lower slope + higher rain = High Risk
 */
export function estimateWaterloggingRisk(
  currentRain: number,
  dailyRain: number,
  elevation: number,
  slope: number
): "Low" | "Medium" | "High" {
  if (currentRain === 0 && dailyRain < 5) return "Low"

  // 1. Rain factor (0 to ~10+)
  const rainFactor = (currentRain * 1.5) + (dailyRain * 0.1)
  
  // 2. Terrain factor
  // High elevation / steep slope drains fast. Low elevation / flat pools water.
  const elevationVulnerability = Math.max(0, (20 - elevation) / 10) // 0 for >20m, 2.0 for 0m
  const slopeVulnerability = Math.max(0, (5 - slope) / 2) // 0 for >5deg, 2.5 for 0deg
  
  const terrainFactor = 1 + (elevationVulnerability * 1.2) + (slopeVulnerability * 1.5)
  
  const riskScore = rainFactor * terrainFactor

  if (riskScore < 5) return "Low"
  if (riskScore < 15) return "Medium"
  return "High"
}

