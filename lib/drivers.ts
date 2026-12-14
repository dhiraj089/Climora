import type { Zone, DriverContribution } from "./types"

// ---------------------------------------------------------------------------
// HEAT DRIVER ANALYSIS (SHAP-style attribution)
// ---------------------------------------------------------------------------
// The real system trains a Random Forest on LST and runs TreeSHAP to attribute
// each zone's temperature to its features. Here we reproduce the SAME additive
// attribution structure analytically from the feature values, so the demo shows
// per-zone, feature-level explanations that always sum to 100%.
//
// The per-feature weights below mirror the LST generator in synthetic-data.ts,
// which is exactly what a well-fit SHAP model would recover.
// ---------------------------------------------------------------------------

const CITY_BASE_LST = 33 // reference "cool" surface temperature (deg C)

export function computeDrivers(zone: Zone): DriverContribution[] {
  // Signed contributions to LST above the city base (deg C), same coefficients
  // as the generator. Only positive (heating) contributions are attributed.
  const contributions = [
    {
      key: "no-vegetation",
      label: "No tree / green cover",
      shapValue: 10 * (1 - Math.max(zone.ndvi, 0)),
    },
    {
      key: "dense-buildings",
      label: "Dense built-up mass",
      shapValue: 14 * Math.max(zone.ndbi, 0) + 6 * zone.buildingDensity,
    },
    {
      key: "dark-surfaces",
      label: "Dark low-albedo surfaces",
      shapValue: 18 * Math.max(0.15 - zone.albedo, 0),
    },
    {
      key: "humidity",
      label: "High humidity load",
      shapValue: 0.08 * Math.max(zone.humidity - 50, 0),
    },
  ]

  const total = contributions.reduce((s, c) => s + c.shapValue, 0) || 1
  return contributions
    .map((c) => ({
      key: c.key,
      label: c.label,
      shapValue: +c.shapValue.toFixed(2),
      percent: Math.round((c.shapValue / total) * 100),
    }))
    .sort((a, b) => b.percent - a.percent)
}

/** Plain-language, planner-friendly summary of the top driver. */
export function driverSummary(zone: Zone): string {
  const [top] = computeDrivers(zone)
  const map: Record<string, string> = {
    "no-vegetation": "This zone runs hot mainly because it has almost no vegetation to provide shade and evaporative cooling.",
    "dense-buildings": "This zone runs hot mainly because dense buildings trap heat and block airflow.",
    "dark-surfaces": "This zone runs hot mainly because dark roads and roofs absorb sunlight instead of reflecting it.",
    humidity: "This zone feels hot mainly because high coastal humidity amplifies the perceived temperature.",
  }
  return map[top.key] ?? "Multiple factors contribute roughly equally to this zone's heat."
}
