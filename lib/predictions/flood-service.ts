/**
 * Heat Shield India — Phase 5 Model 5: Flood & Waterlogging Readiness Service.
 *
 * STRICT SCIENTIFIC & SAFETY GOVERNANCE:
 *   - Explicitly differentiates:
 *       1. Heavy Rainfall Indicator (derived from authentic Open-Meteo live/forecast rainfall)
 *       2. Flood Susceptibility (requires DEM, slope, soil moisture, drainage, imperviousness)
 *       3. Observed Waterlogging (requires verified municipal/sensor incident feeds)
 *       4. Predicted Flood Probability (requires supervised model trained on verified historical flood labels)
 *   - NEVER fabricates flood events, flood probabilities, or road safety claims.
 *   - Returns `NOT_TRAINED` / `UNAVAILABLE` for supervised flood prediction and clearly
 *     documents all missing datasets required to train a credible flood model.
 */
import type { StandardPredictionResponse } from "./types"

export interface FloodReadinessInput {
  cityId?: string | null
  displayName: string
  state?: string | null
  latitude?: number | null
  longitude?: number | null
  currentRainMmH?: number | null
  forecastRain24hMm?: number | null
  forecastRain48hMm?: number | null
  inputDataSources?: string[]
}

function classifyImdRainfallIndicator(rain24hMm: number | null): {
  category: string
  basis: string
} {
  if (rain24hMm === null || !Number.isFinite(rain24hMm)) {
    return {
      category: "Unavailable",
      basis: "24-hour forecast rainfall total is unavailable.",
    }
  }
  // IMD 24-hour rainfall intensity terminology (strictly rainfall intensity, NOT a flood probability!)
  if (rain24hMm >= 204.5) {
    return { category: "Extremely Heavy Rainfall Indicator", basis: `Forecast 24h rain ${rain24hMm} mm (>= 204.5 mm IMD threshold)` }
  }
  if (rain24hMm >= 115.6) {
    return { category: "Very Heavy Rainfall Indicator", basis: `Forecast 24h rain ${rain24hMm} mm (115.6–204.4 mm IMD threshold)` }
  }
  if (rain24hMm >= 64.5) {
    return { category: "Heavy Rainfall Indicator", basis: `Forecast 24h rain ${rain24hMm} mm (64.5–115.5 mm IMD threshold)` }
  }
  if (rain24hMm >= 15.6) {
    return { category: "Moderate Rainfall Indicator", basis: `Forecast 24h rain ${rain24hMm} mm (15.6–64.4 mm)` }
  }
  if (rain24hMm > 0) {
    return { category: "Light Rainfall Indicator", basis: `Forecast 24h rain ${rain24hMm} mm (> 0–15.5 mm)` }
  }
  return { category: "No Significant Forecast Rainfall", basis: "Forecast 24h rain 0 mm" }
}

export function evaluateFloodAndWaterloggingReadiness(
  input: FloodReadinessInput
): StandardPredictionResponse<Record<string, unknown>> {
  const rainIndicator = classifyImdRainfallIndicator(input.forecastRain24hMm ?? null)

  return {
    location: {
      cityId: input.cityId ?? null,
      displayName: input.displayName,
      state: input.state ?? null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
    },
    predictionTimestamp: new Date().toISOString(),
    targetPeriod: "current_to_48h",
    inputDataSources: input.inputDataSources ?? [
      "Open-Meteo NWP live & 48h precipitation forecast (FORECAST / MODEL_ESTIMATED)",
    ],
    dataClassification:
      input.forecastRain24hMm !== undefined && input.forecastRain24hMm !== null
        ? "FORECAST"
        : "UNAVAILABLE",
    modelName: "Flood & Waterlogging Susceptibility Readiness Service",
    modelVersion: "0.1.0-readiness",
    results: {
      heavyRainfallIndicator: {
        status: input.forecastRain24hMm !== null && input.forecastRain24hMm !== undefined ? "AVAILABLE" : "UNAVAILABLE",
        category: rainIndicator.category,
        basis: rainIndicator.basis,
        currentRainMmH: input.currentRainMmH ?? null,
        forecastRain24hMm: input.forecastRain24hMm ?? null,
        forecastRain48hMm: input.forecastRain48hMm ?? null,
        note: "Rainfall intensity indicator ONLY — rainfall alone is NOT a verified flood or waterlogging prediction.",
      },
      floodSusceptibilityModel: {
        status: "NOT_TRAINED",
        susceptibilityScore: null,
        reason:
          "Terrain elevation (DEM), slope, soil moisture, impervious surface maps, and municipal stormwater drainage networks are not yet integrated.",
      },
      observedWaterlogging: {
        status: "UNAVAILABLE",
        incidents: [],
        reason: "No verified live municipal waterlogging sensor or incident feed is connected.",
      },
      predictedFloodProbability: {
        status: "NOT_TRAINED",
        probability: null,
        roadSafetyGuarantee: false,
        reason:
          "A credible supervised flood model requires verified historical flood and waterlogging incident labels. Synthetic flood events are NOT generated for production training.",
      },
      availableInputs: [
        "current_rainfall_mm_h (via Phase 3 Open-Meteo)",
        "forecast_rainfall_24h_48h_mm (via Phase 3 Open-Meteo)",
      ],
      missingRequiredInputs: [
        "High-resolution Digital Elevation Model (DEM) & terrain slope",
        "Antecedent soil moisture (SMAP / ERA5-Land)",
        "Municipal stormwater drainage capacity & culvert geometry",
        "Verified impervious surface & surface-water rasters",
        "Verified historical flood & waterlogging incident labels (municipal/IMD/NDMA)",
      ],
    },
    units: {
      rainfall: "mm",
      rainfallRate: "mm/h",
    },
    uncertainty: {
      available: false,
      method: "Supervised flood model not trained; no flood probability is emitted",
      isRealWorldCalibrated: false,
    },
    validationStatus: "NOT_TRAINED",
    knownLimitations: [
      "Supervised flood & waterlogging prediction is NOT_TRAINED due to missing verified historical flood labels and hydrological/DEM datasets.",
      "Rainfall alone is NEVER presented as a verified flood prediction.",
      "This service NEVER claims that specific roads, underpasses, or localities are safe from waterlogging.",
      "Always follow official IMD, NDMA, and local municipal corporation flood alerts.",
    ],
  }
}
