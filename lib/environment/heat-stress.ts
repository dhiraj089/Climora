/**
 * Heat Shield India — Verified Heat Stress & Thermal Risk Calculations.
 *
 * Scientific & integrity rules:
 *   - Apparent Temperature: taken directly from Open-Meteo NWP (Steadman).
 *   - Heat Index: NOAA / Rothfusz (1990) regression equation, computed ONLY
 *     within its documented validity domain (T >= 26.7 °C and RH >= 40%).
 *   - Wet-Bulb Temperature: Stull (2011) empirical arctangent formula
 *     (Journal of Applied Meteorology and Climatology, 50(11), 2267–2269),
 *     valid for T in [-20 °C, 50 °C] and RH in [5%, 99%] (error < 0.3 °C).
 *   - UTCI: explicitly UNAVAILABLE because authentic UTCI requires Mean
 *     Radiant Temperature (Tmrt) derived from directional shortwave and
 *     longwave radiation fluxes not returned by standard Open-Meteo forecast.
 *     NEVER substitute apparent temperature as UTCI.
 */
import type { HeatStressAssessment } from "./types"

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/**
 * NOAA / Rothfusz (1990) Heat Index regression in °C.
 * Returns null if inputs are missing or outside the formula's validity domain
 * (air temperature < 26.7 °C or relative humidity < 40%).
 */
export function computeNoaaHeatIndexC(
  tempC: number | null,
  relativeHumidityPct: number | null
): number | null {
  if (tempC === null || relativeHumidityPct === null) return null
  if (!Number.isFinite(tempC) || !Number.isFinite(relativeHumidityPct)) return null
  if (tempC < 26.7 || relativeHumidityPct < 40 || relativeHumidityPct > 100) {
    return null
  }

  const T = (tempC * 9) / 5 + 32 // °F
  const R = relativeHumidityPct

  let hiF =
    -42.379 +
    2.04901523 * T +
    10.14333127 * R -
    0.22475541 * T * R -
    0.00683783 * T * T -
    0.05481717 * R * R +
    0.00122874 * T * T * R +
    0.00085282 * T * R * R -
    0.00000199 * T * T * R * R

  // NOAA high-humidity adjustment
  if (R > 85 && T >= 80 && T <= 87) {
    hiF += ((R - 85) / 10) * ((87 - T) / 5)
  }

  const hiC = ((hiF - 32) * 5) / 9
  return round2(hiC)
}

/**
 * Stull (2011) Wet-Bulb Temperature (°C) at standard sea-level pressure.
 * Valid for T in [-20, 50] °C and RH in [5, 99] %.
 */
export function computeStullWetBulbC(
  tempC: number | null,
  relativeHumidityPct: number | null
): number | null {
  if (tempC === null || relativeHumidityPct === null) return null
  if (!Number.isFinite(tempC) || !Number.isFinite(relativeHumidityPct)) return null
  if (tempC < -20 || tempC > 50 || relativeHumidityPct < 5 || relativeHumidityPct > 99) {
    return null
  }

  const T = tempC
  const RH = relativeHumidityPct

  const tw =
    T * Math.atan(0.151977 * Math.sqrt(RH + 8.313659)) +
    Math.atan(T + RH) -
    Math.atan(RH - 1.676331) +
    0.00391838 * Math.pow(RH, 1.5) * Math.atan(0.023101 * RH) -
    4.686035

  return round2(tw)
}

const RISK_DISCLAIMER =
  "Model-estimated environmental heat guidance derived from Open-Meteo NWP data; NOT an official IMD heatwave warning or clinical safety advisory."

export function buildHeatStressAssessment(params: {
  temperature2m: number | null
  relativeHumidity2m: number | null
  apparentTemperature: number | null
}): HeatStressAssessment {
  const { temperature2m, relativeHumidity2m, apparentTemperature } = params

  const heatIndexC = computeNoaaHeatIndexC(temperature2m, relativeHumidity2m)
  const wetBulbC = computeStullWetBulbC(temperature2m, relativeHumidity2m)

  // Determine environmental heat risk from verified Heat Index when in domain,
  // otherwise from Open-Meteo apparent temperature.
  const referenceTemp = heatIndexC ?? apparentTemperature
  let riskLevel: HeatStressAssessment["environmentalHeatRisk"]["level"] = "Unavailable"
  let basis = "Insufficient meteorological inputs."
  let outdoorGuidance = "Heat exposure assessment unavailable."

  if (referenceTemp !== null) {
    const metricLabel = heatIndexC !== null ? "NOAA Heat Index" : "Open-Meteo Apparent Temperature"
    basis = `${metricLabel}: ${referenceTemp} °C`

    if (referenceTemp < 27) {
      riskLevel = "Low"
      outdoorGuidance = "Low thermal heat stress expected under standard outdoor activity."
    } else if (referenceTemp < 32) {
      riskLevel = "Moderate"
      outdoorGuidance = "Caution during prolonged strenuous outdoor activity; maintain hydration."
    } else if (referenceTemp < 39) {
      riskLevel = "High"
      outdoorGuidance = "Elevated heat stress; schedule shade breaks and increase fluid intake."
    } else if (referenceTemp < 46) {
      riskLevel = "Very High"
      outdoorGuidance = "High risk of heat exhaustion; minimize strenuous midday outdoor exposure."
    } else {
      riskLevel = "Extreme"
      outdoorGuidance = "Extreme thermal stress conditions; avoid prolonged direct outdoor exposure."
    }
  }

  return {
    apparentTemperatureC: {
      value: apparentTemperature,
      classification: apparentTemperature !== null ? "MODEL_ESTIMATED" : "UNAVAILABLE",
      formula: "Open-Meteo NWP Steadman Apparent Temperature",
    },
    heatIndexC: {
      value: heatIndexC,
      classification: heatIndexC !== null ? "MODEL_ESTIMATED" : "UNAVAILABLE",
      formula: "NOAA Rothfusz (1990) Heat Index regression",
      note:
        heatIndexC !== null
          ? "Computed from Open-Meteo 2m air temperature and 2m relative humidity."
          : "Not applicable or unavailable (NOAA Heat Index requires air temperature >= 26.7 °C and relative humidity >= 40%).",
    },
    wetBulbTemperatureC: {
      value: wetBulbC,
      classification: wetBulbC !== null ? "MODEL_ESTIMATED" : "UNAVAILABLE",
      formula: "Stull (2011) empirical wet-bulb approximation (standard pressure)",
      note:
        wetBulbC !== null
          ? "Estimated within ±0.3 °C accuracy for sea-level pressure; not a direct sling-psychrometer measurement."
          : "Unavailable (outside Stull 2011 validity range or missing T/RH inputs).",
    },
    utciC: {
      value: null,
      classification: "UNAVAILABLE",
      reason:
        "Authentic UTCI requires Mean Radiant Temperature (Tmrt) from directional shortwave and longwave radiation fluxes, which are not provided by the standard Open-Meteo forecast endpoint. Apparent temperature is NOT substituted as UTCI.",
    },
    environmentalHeatRisk: {
      level: riskLevel,
      basis,
      disclaimer: RISK_DISCLAIMER,
    },
    potentialOutdoorExposureRisk: {
      level: riskLevel,
      guidance: outdoorGuidance,
      disclaimer: RISK_DISCLAIMER,
    },
  }
}
