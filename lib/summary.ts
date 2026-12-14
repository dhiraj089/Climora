import type { Zone, RiskClass } from "./types"

export interface CitySummary {
  totalZones: number
  highRisk: number
  mediumRisk: number
  lowRisk: number
  meanLst: number
  maxLst: number
  meanAirTemp: number
  maxAirTemp: number
  hottestZone: Zone
  meanUtci: number
  populationAtHighRisk: number
  meanNdvi: number
}

export function summarize(zones: Zone[]): CitySummary {
  const counts: Record<RiskClass, number> = { high: 0, medium: 0, low: 0 }
  let lstSum = 0
  let airSum = 0
  let utciSum = 0
  let ndviSum = 0
  let maxLst = Number.NEGATIVE_INFINITY
  let maxAir = Number.NEGATIVE_INFINITY
  let hottest = zones[0]
  let popHigh = 0

  for (const z of zones) {
    counts[z.riskClass]++
    lstSum += z.lst
    airSum += z.airTemp
    utciSum += z.utci
    ndviSum += z.ndvi
    if (z.lst > maxLst) {
      maxLst = z.lst
      hottest = z
    }
    if (z.airTemp > maxAir) {
      maxAir = z.airTemp
    }
    if (z.riskClass === "high") popHigh += z.population
  }

  const n = zones.length
  return {
    totalZones: n,
    highRisk: counts.high,
    mediumRisk: counts.medium,
    lowRisk: counts.low,
    meanLst: +(lstSum / n).toFixed(1),
    maxLst: +maxLst.toFixed(1),
    meanAirTemp: +(airSum / n).toFixed(1),
    maxAirTemp: +maxAir.toFixed(1),
    hottestZone: hottest,
    meanUtci: +(utciSum / n).toFixed(1),
    populationAtHighRisk: popHigh,
    meanNdvi: +(ndviSum / n).toFixed(2),
  }
}

/** Color ramp used consistently across map, legend and charts. */
export const RISK_COLORS: Record<RiskClass, string> = {
  high: "var(--heat-high)",
  medium: "var(--heat-medium)",
  low: "var(--heat-low)",
}

export const RISK_LABELS: Record<RiskClass, string> = {
  high: "High heat risk",
  medium: "Medium heat risk",
  low: "Low heat risk",
}

/** Continuous LST -> color for the heat map fill (deg C). */
export function lstColor(lst: number): string {
  // Map ~28..48 C to a green -> yellow -> red ramp using HSL hue 120 -> 0.
  const t = Math.max(0, Math.min(1, (lst - 30) / 16))
  const hue = 120 - t * 120
  const light = 50 - t * 8
  return `hsl(${hue.toFixed(0)} 72% ${light.toFixed(0)}%)`
}
