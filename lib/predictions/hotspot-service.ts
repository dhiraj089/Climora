/**
 * Heat Shield India — Phase 5 Model 4: Urban Heat Hotspot Analysis Service.
 *
 * Uses available satellite/geospatial & weather data from Phase 4 & Phase 2/3.
 *
 * STRICT SCIENTIFIC RULES:
 *   - Explicitly distinguishes:
 *       1. Absolute surface temperature (LST)
 *       2. Surface Urban Heat Island (SUHI) intensity (urban vs reference anomaly)
 *       3. Ambient 2m air temperature
 *       4. Human heat stress
 *   - NEVER classifies city-level monthly synthetic data as verified street-level
 *     or ward-level hotspots.
 *   - NEVER fabricates locality or ward data.
 *   - Clearly reports EXPERIMENTAL_SYNTHETIC or UNAVAILABLE when authentic
 *     high-resolution satellite rasters (Landsat/MODIS/Sentinel via GEE) are not configured.
 */
import { getSatelliteAvailability } from "@/lib/geospatial"
import { getPrecomputedExperimentalPredictions, isExperimentalMlEnabled } from "./registry"
import type { StandardPredictionResponse } from "./types"

export interface HotspotThresholds {
  surfaceTempAnomalyHighC: number
  surfaceTempAnomalyModerateC: number
  vegetationDeficitNdviBelow: number
  builtUpHighNdbiAbove: number
  surfaceAirExcessHighC: number
}

export const DOCUMENTED_HOTSPOT_THRESHOLDS: HotspotThresholds = {
  surfaceTempAnomalyHighC: 2.0,
  surfaceTempAnomalyModerateC: 0.75,
  vegetationDeficitNdviBelow: 0.25,
  builtUpHighNdbiAbove: 0.2,
  surfaceAirExcessHighC: 8.0,
}

export function analyzeUrbanHeatHotspot(params: {
  cityId: string
  liveAirTempC?: number | null
  liveHeatStressCategory?: string | null
}): StandardPredictionResponse<Record<string, unknown>> {
  const cid = params.cityId.trim().toLowerCase()
  const satAvailability = getSatelliteAvailability()
  const hasAuthenticRasters = Boolean(satAvailability.authenticSatelliteAvailable)

  if (!hasAuthenticRasters && !isExperimentalMlEnabled()) {
    return {
      location: { cityId: cid, displayName: cid, latitude: null, longitude: null },
      predictionTimestamp: new Date().toISOString(),
      targetPeriod: "current",
      inputDataSources: ["Phase 4 Geospatial Availability Registry"],
      dataClassification: "UNAVAILABLE",
      modelName: "Urban Heat Hotspot Analysis Service",
      modelVersion: "1.0.0-experimental",
      results: {
        status: "UNAVAILABLE",
        streetLevelHotspotsAvailable: false,
        reason:
          "Authentic high-resolution satellite LST rasters (Landsat/MODIS/Sentinel) are not yet configured, and experimental synthetic analysis is disabled in production.",
      },
      units: "°C / index",
      uncertainty: {
        available: false,
        method: "Not applicable (authentic spatial rasters unavailable)",
        isRealWorldCalibrated: false,
      },
      validationStatus: "UNAVAILABLE",
      knownLimitations: [
        "Authentic satellite rasters are not yet configured.",
        "City-level monthly synthetic data is never promoted as verified street-level hotspots.",
      ],
    }
  }

  const precomputed = getPrecomputedExperimentalPredictions()
  const lstMap: Record<string, any> = precomputed?.lst_monthly_by_city ?? {}
  const cityRow = lstMap[cid]

  if (!cityRow) {
    return {
      location: { cityId: cid, displayName: cid, latitude: null, longitude: null },
      predictionTimestamp: new Date().toISOString(),
      targetPeriod: "latest_monthly_synthetic",
      inputDataSources: ["Phase 5 Precomputed Synthetic Monthly Registry"],
      dataClassification: "UNAVAILABLE",
      modelName: "Urban Heat Hotspot Analysis Service",
      modelVersion: "1.0.0-experimental",
      results: {
        status: "UNAVAILABLE",
        streetLevelHotspotsAvailable: false,
        reason: `City '${cid}' is not present in the 20-city synthetic reference dataset and authentic satellite rasters are not configured.`,
      },
      units: "°C / index",
      uncertainty: {
        available: false,
        method: "Unavailable for unseen location without authentic rasters",
        isRealWorldCalibrated: false,
      },
      validationStatus: "UNAVAILABLE",
      knownLimitations: [
        "No authentic satellite raster or synthetic city reference available for this location.",
      ],
    }
  }

  // Compute cross-city reference median LST for experimental spatial comparison
  const allCities = Object.values(lstMap)
  const lstValues = allCities
    .map((c: any) => Number(c.observed_synthetic_lst_day_c))
    .filter((v) => Number.isFinite(v))
    .sort((a, b) => a - b)
  const referenceMedianLst =
    lstValues.length > 0 ? lstValues[Math.floor(lstValues.length / 2)] : cityRow.observed_synthetic_lst_day_c

  const absSurfaceTempC = Number(cityRow.observed_synthetic_lst_day_c)
  const suhiAnomalyVs20CityMedianC = Math.round((absSurfaceTempC - referenceMedianLst) * 100) / 100
  const syntheticAirTempC = Number(cityRow.air_temp_mean_c)
  const surfaceMinusAirC = Math.round((absSurfaceTempC - syntheticAirTempC) * 100) / 100
  const ndvi = Number(cityRow.ndvi)
  const ndbi = Number(cityRow.ndbi)
  const ndwi = Number(cityRow.ndwi)

  let hotspotClass: "Elevated Experimental Surface Thermal Anomaly" | "Moderate Experimental Surface Thermal Anomaly" | "Baseline Experimental Surface Thermal Profile" =
    "Baseline Experimental Surface Thermal Profile"
  if (
    suhiAnomalyVs20CityMedianC >= DOCUMENTED_HOTSPOT_THRESHOLDS.surfaceTempAnomalyHighC ||
    surfaceMinusAirC >= DOCUMENTED_HOTSPOT_THRESHOLDS.surfaceAirExcessHighC + 4
  ) {
    hotspotClass = "Elevated Experimental Surface Thermal Anomaly"
  } else if (
    suhiAnomalyVs20CityMedianC >= DOCUMENTED_HOTSPOT_THRESHOLDS.surfaceTempAnomalyModerateC
  ) {
    hotspotClass = "Moderate Experimental Surface Thermal Anomaly"
  }

  const vegetationDeficitFlag = ndvi < DOCUMENTED_HOTSPOT_THRESHOLDS.vegetationDeficitNdviBelow
  const builtUpIntensityFlag = ndbi > DOCUMENTED_HOTSPOT_THRESHOLDS.builtUpHighNdbiAbove

  return {
    location: {
      cityId: cityRow.city_id,
      displayName: `${cityRow.city}, ${cityRow.state}`,
      state: cityRow.state,
      latitude: cityRow.latitude,
      longitude: cityRow.longitude,
    },
    predictionTimestamp: new Date().toISOString(),
    targetPeriod: cityRow.reference_month,
    inputDataSources: [
      "Weather Data/Weather Data.csv (SYNTHETIC city-level monthly proxies)",
      ...(params.liveAirTempC !== undefined && params.liveAirTempC !== null
        ? ["Open-Meteo NWP current 2m air temperature (MODEL_ESTIMATED)"]
        : []),
    ],
    dataClassification: "EXPERIMENTAL_SYNTHETIC",
    modelName: "Urban Heat Hotspot Analysis Service",
    modelVersion: "1.0.0-experimental",
    results: {
      spatialResolution: "CITY_LEVEL_MONTHLY_SYNTHETIC_ONLY",
      streetLevelHotspotsAvailable: false,
      wardLevelDataFabricated: false,
      distinctThermalDimensions: {
        absoluteSurfaceTemperatureC: {
          value: absSurfaceTempC,
          classification: "EXPERIMENTAL_SYNTHETIC",
          note: "Synthetic city-level monthly daytime LST proxy; NOT a satellite measurement.",
        },
        surfaceUrbanHeatAnomalyVsReferenceC: {
          value: suhiAnomalyVs20CityMedianC,
          referenceDescription: `20-city synthetic reference median daytime LST (${referenceMedianLst} °C)`,
          note: "Cross-city experimental comparison; true intra-urban SUHI requires authentic rural-buffer vs urban-core Landsat/MODIS rasters.",
        },
        ambientAirTemperatureC: {
          syntheticMonthlyMeanC: syntheticAirTempC,
          liveCurrent2mC: params.liveAirTempC ?? null,
          surfaceMinusSyntheticAirC: surfaceMinusAirC,
        },
        humanHeatStress: {
          category: params.liveHeatStressCategory ?? "Unavailable (call /api/predictions/heat-stress with live weather)",
          note: "Human heat stress depends on air temperature, humidity, wind, and radiation — distinct from surface LST.",
        },
      },
      experimentalHotspotClassification: hotspotClass,
      surfaceIndices: {
        ndvi,
        ndbi,
        ndwi,
        vegetationDeficitDetected: vegetationDeficitFlag,
        highBuiltUpSignalDetected: builtUpIntensityFlag,
      },
      populationExposureAssessment: {
        status: "UNAVAILABLE",
        reason: "Verified gridded population density (e.g., WorldPop/Census ward grids) is not yet integrated.",
      },
      documentedThresholds: DOCUMENTED_HOTSPOT_THRESHOLDS,
    },
    units: {
      temperature: "°C",
      indices: "unitless (-1 to 1)",
    },
    uncertainty: {
      available: false,
      method: "City-level synthetic proxy comparison; authentic spatial uncertainty requires calibrated satellite rasters",
      isRealWorldCalibrated: false,
    },
    validationStatus: "EXPERIMENTAL_SYNTHETIC",
    knownLimitations: [
      "Derived from city-level monthly SYNTHETIC proxies; NEVER interpret as verified street-level or ward-level hotspots.",
      "Authentic Google Earth Engine Landsat 8/9, Sentinel-2, and MODIS LST rasters are required for real intra-urban hotspot mapping.",
      "No locality, ward, or population exposure figures are fabricated.",
    ],
  }
}
