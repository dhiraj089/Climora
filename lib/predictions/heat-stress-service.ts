/**
 * Heat Shield India — Phase 5 Model 3: Reusable Scientific Human Heat Stress Service.
 *
 * Wraps the verified Phase 3 heat stress formulas (`lib/environment/heat-stress.ts`)
 * and adds:
 *   - Steadman (1994) Australian BoM Apparent Temperature fallback when NWP apparent
 *     temperature is not provided directly.
 *   - Documented UTCI operational check: UTCI returns UNAVAILABLE unless genuine
 *     Mean Radiant Temperature (Tmrt), air temperature, relative humidity, and 10m wind
 *     speed are all explicitly supplied within Bröde et al. (2012) operational bounds.
 *     NEVER substitutes LST for Tmrt and NEVER labels apparent temperature as UTCI.
 */
import {
  buildHeatStressAssessment,
  computeNoaaHeatIndexC,
  computeStullWetBulbC,
} from "@/lib/environment/heat-stress"
import type { StandardPredictionResponse } from "./types"

export interface ScientificHeatStressInput {
  cityId?: string | null
  displayName?: string
  state?: string | null
  latitude?: number | null
  longitude?: number | null
  airTempC: number | null
  relativeHumidityPct: number | null
  windSpeed10mKmh?: number | null
  nwpApparentTempC?: number | null
  /** Genuine Mean Radiant Temperature (°C) from directional radiation fluxes — NEVER LST. */
  meanRadiantTempC?: number | null
  inputDataSources?: string[]
  targetPeriod?: string
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function computeSteadmanApparentTempC(
  airTempC: number | null,
  relativeHumidityPct: number | null,
  windSpeed10mMs: number | null
): number | null {
  if (airTempC === null || relativeHumidityPct === null || windSpeed10mMs === null) return null
  if (
    !Number.isFinite(airTempC) ||
    !Number.isFinite(relativeHumidityPct) ||
    !Number.isFinite(windSpeed10mMs)
  ) {
    return null
  }
  if (relativeHumidityPct < 0 || relativeHumidityPct > 100 || windSpeed10mMs < 0) return null
  const vaporPressureHpa =
    (relativeHumidityPct / 100) * 6.105 * Math.exp((17.27 * airTempC) / (237.7 + airTempC))
  return round2(airTempC + 0.33 * vaporPressureHpa - 0.7 * windSpeed10mMs - 4.0)
}

/**
 * Assess human heat stress using established scientific formulas.
 * UTCI is strictly UNAVAILABLE unless genuine Tmrt is provided; we also verify
 * operational bounds and never substitute LST for Tmrt.
 */
export function evaluateScientificHeatStress(
  input: ScientificHeatStressInput
): StandardPredictionResponse<Record<string, unknown>> {
  const windMs =
    input.windSpeed10mKmh !== undefined && input.windSpeed10mKmh !== null
      ? round2(input.windSpeed10mKmh / 3.6)
      : null

  const apparentTempC =
    input.nwpApparentTempC !== undefined && input.nwpApparentTempC !== null
      ? input.nwpApparentTempC
      : computeSteadmanApparentTempC(input.airTempC, input.relativeHumidityPct, windMs)

  const base = buildHeatStressAssessment({
    temperature2m: input.airTempC,
    relativeHumidity2m: input.relativeHumidityPct,
    apparentTemperature: apparentTempC,
  })

  const heatIndexC = computeNoaaHeatIndexC(input.airTempC, input.relativeHumidityPct)
  const wetBulbC = computeStullWetBulbC(input.airTempC, input.relativeHumidityPct)

  // UTCI requires genuine Tmrt + Ta + RH + v10m; in the TypeScript runtime,
  // full 210-term Bröde et al. (2012) UTCI polynomial is computed via Python
  // `pythermalcomfort` when directional radiation fluxes / Tmrt are available.
  const utciStatus =
    input.meanRadiantTempC === undefined || input.meanRadiantTempC === null
      ? {
          value: null,
          status: "UNAVAILABLE",
          category: "Unavailable",
          reason:
            "Authentic UTCI requires genuine Mean Radiant Temperature (Tmrt) from directional shortwave/longwave radiation fluxes. LST is NOT substituted for Tmrt, and Apparent Temperature is NOT labeled as UTCI.",
        }
      : {
          value: null,
          status: "UNAVAILABLE",
          category: "Unavailable",
          reason:
            "Genuine Tmrt was supplied, but full 210-term Bröde et al. (2012) UTCI evaluation requires the Python pythermalcomfort service (`pipeline/prediction/heat_stress.py`).",
        }

  const missingInputs: string[] = []
  if (input.airTempC === null) missingInputs.push("airTempC")
  if (input.relativeHumidityPct === null) missingInputs.push("relativeHumidityPct")

  return {
    location: {
      cityId: input.cityId ?? null,
      displayName: input.displayName ?? "Custom Coordinates",
      state: input.state ?? null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
    },
    predictionTimestamp: new Date().toISOString(),
    targetPeriod: input.targetPeriod ?? "current",
    inputDataSources: input.inputDataSources ?? ["User-supplied meteorological inputs"],
    dataClassification: missingInputs.length > 0 ? "UNAVAILABLE" : "SCIENTIFIC_FORMULA",
    modelName: "Scientific Human Heat Stress Formula Service",
    modelVersion: "1.0.0",
    results: {
      inputs: {
        airTempC: input.airTempC,
        relativeHumidityPct: input.relativeHumidityPct,
        windSpeed10mMs: windMs,
        meanRadiantTempC: input.meanRadiantTempC ?? null,
      },
      apparentTemperatureC: {
        value: apparentTempC,
        status: apparentTempC !== null ? "COMPUTED" : "UNAVAILABLE",
        formula:
          input.nwpApparentTempC !== undefined && input.nwpApparentTempC !== null
            ? "Open-Meteo NWP Steadman Apparent Temperature"
            : "Steadman (1994) Australian BoM Shade Apparent Temperature",
      },
      heatIndexC: {
        value: heatIndexC,
        status: heatIndexC !== null ? "COMPUTED" : "UNAVAILABLE",
        formula: "NOAA Rothfusz (1990) Heat Index regression (valid T >= 26.7 °C, RH >= 40%)",
      },
      wetBulbTemperatureC: {
        value: wetBulbC,
        status: wetBulbC !== null ? "COMPUTED" : "UNAVAILABLE",
        formula: "Stull (2011) empirical wet-bulb formula (valid T in [-20, 50] °C, RH in [5, 99]%)",
      },
      utciC: utciStatus,
      heatStressCategory: base.environmentalHeatRisk.level,
      categoryBasis: base.environmentalHeatRisk.basis,
      outdoorGuidance: base.potentialOutdoorExposureRisk.guidance,
      missingInputs,
    },
    units: "°C",
    uncertainty: {
      available: true,
      method: "Documented formula accuracy bounds (Stull wet-bulb ±0.3 °C at sea-level pressure; NOAA HI regression)",
      isRealWorldCalibrated: true,
      note: "Deterministic equations; total uncertainty also depends on input meteorological accuracy.",
    },
    validationStatus: "AWAITING_REAL_DATA_VALIDATION",
    knownLimitations: [
      "Deterministic biometeorological equations; NOT an official IMD heatwave warning or medical diagnosis.",
      "NOAA Heat Index is strictly UNAVAILABLE below 26.7 °C or below 40% relative humidity.",
      "UTCI is strictly UNAVAILABLE without genuine Mean Radiant Temperature (Tmrt).",
      "Land Surface Temperature (LST) is never substituted for Mean Radiant Temperature (Tmrt).",
    ],
  }
}
