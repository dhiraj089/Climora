/**
 * Heat Shield India — Phase 5 Model 6: Urban Cooling Intervention Scenario Analysis Service.
 *
 * STRICT SCIENTIFIC RULES:
 *   - Supports qualitative urban cooling planning guidance across 8 established
 *     intervention categories:
 *       tree_planting, increased_vegetation, green_roofs, cool_roofs,
 *       reflective_surfaces, shaded_pedestrian_infrastructure,
 *       permeable_surfaces, water_sensitive_urban_planning
 *   - Clearly separates:
 *       1. Qualitative urban planning guidance (literature-grounded)
 *       2. Experimental ML feature sensitivity (statistical model association on synthetic data)
 *       3. Scientifically calibrated physical cooling estimates (UNAVAILABLE without microclimate CFD/ENVI-met)
 *       4. Verified post-intervention outcomes (UNAVAILABLE without field monitoring)
 *   - NEVER invents exact cooling °C reductions, required tree counts, budgets,
 *     water savings, or affected population numbers.
 */
import { getPrecomputedExperimentalPredictions, getShapExplanation } from "./registry"
import type { StandardPredictionResponse } from "./types"

export type CoolingInterventionType =
  | "tree_planting"
  | "increased_vegetation"
  | "green_roofs"
  | "cool_roofs"
  | "reflective_surfaces"
  | "shaded_pedestrian_infrastructure"
  | "permeable_surfaces"
  | "water_sensitive_urban_planning"

interface InterventionCatalogItem {
  id: CoolingInterventionType
  label: string
  mechanism: string
  primarySurfaceTarget: string
  qualitativeSuitabilityCriteria: string
  planningConsiderations: string[]
  associatedSyntheticModelFeature: "ndvi" | "ndbi" | "ndwi" | null
}

export const COOLING_INTERVENTION_CATALOG: Record<CoolingInterventionType, InterventionCatalogItem> = {
  tree_planting: {
    id: "tree_planting",
    label: "Urban Tree Planting & Street Canopy",
    mechanism: "Direct solar shading of pedestrian corridors and evapotranspiration.",
    primarySurfaceTarget: "Roadways, footpaths, plazas, school/transit corridors",
    qualitativeSuitabilityCriteria: "High priority where NDVI is low and daytime pedestrian exposure is high.",
    planningConsiderations: [
      "Prioritize native, drought-tolerant shade species suited to local Indian agro-climatic zones.",
      "Pair canopy corridors with pedestrian transit routes and informal-worker rest zones.",
      "Canopy cooling matures over multi-year timelines; pair with immediate shade structures.",
    ],
    associatedSyntheticModelFeature: "ndvi",
  },
  increased_vegetation: {
    id: "increased_vegetation",
    label: "Neighborhood Parks & Urban Greening",
    mechanism: "Evaporative cooling and replacement of heat-retaining impervious surfaces.",
    primarySurfaceTarget: "Vacant public plots, residential buffers, institutional campuses",
    qualitativeSuitabilityCriteria: "Suitable in dense built-up districts with vegetation deficit (low NDVI, high NDBI).",
    planningConsiderations: [
      "Combine multi-layered canopy and permeable groundcover to avoid bare-soil heating.",
      "Evaluate sustainable irrigation / recycled greywater supply before large-scale planting.",
    ],
    associatedSyntheticModelFeature: "ndvi",
  },
  green_roofs: {
    id: "green_roofs",
    label: "Vegetated / Green Roofs",
    mechanism: "Roof thermal insulation, shading, and evapotranspiration.",
    primarySurfaceTarget: "Public buildings, hospitals, schools, commercial flat roofs",
    qualitativeSuitabilityCriteria: "Relevant in high-NDBI dense urban cores where ground-level planting space is scarce.",
    planningConsiderations: [
      "Requires structural load verification and waterproofing assessment per building.",
      "Extensive sedum/native-grass assemblies require lower maintenance than intensive roof gardens.",
    ],
    associatedSyntheticModelFeature: "ndvi",
  },
  cool_roofs: {
    id: "cool_roofs",
    label: "Cool Roofs (High-Albedo Coatings)",
    mechanism: "Increases solar reflectance and thermal emittance to reduce roof heat absorption.",
    primarySurfaceTarget: "Low-rise residential, informal settlements, industrial sheds, public buildings",
    qualitativeSuitabilityCriteria: "High immediate deployment potential across high-solar-radiation Indian cities (especially tin/concrete roofs).",
    planningConsiderations: [
      "Periodic cleaning/re-coating is necessary in dusty environments to maintain high solar reflectance.",
      "Particularly impactful for indoor thermal comfort in unconditioned buildings.",
    ],
    associatedSyntheticModelFeature: "ndbi",
  },
  reflective_surfaces: {
    id: "reflective_surfaces",
    label: "High-Albedo / Reflective Pavements & Surfaces",
    mechanism: "Reduces shortwave solar absorption on paved surfaces.",
    primarySurfaceTarget: "Parking lots, courtyards, low-traffic urban plazas",
    qualitativeSuitabilityCriteria: "Evaluate carefully in open plazas; avoid increasing pedestrian glare or radiant load in unshaded street canyons.",
    planningConsiderations: [
      "Best combined with overhead shade so reflected shortwave radiation does not increase pedestrian mean radiant temperature.",
    ],
    associatedSyntheticModelFeature: "ndbi",
  },
  shaded_pedestrian_infrastructure: {
    id: "shaded_pedestrian_infrastructure",
    label: "Shaded Pedestrian & Transit Infrastructure",
    mechanism: "Blocks direct shortwave solar radiation to immediately reduce pedestrian radiant heat load.",
    primarySurfaceTarget: "Bus stops, railway approaches, markets, hawker zones, walkways",
    qualitativeSuitabilityCriteria: "Immediate high-impact human heat exposure mitigation in hot-dry and warm-humid Indian cities.",
    planningConsiderations: [
      "Provides immediate protection unlike multi-year tree growth.",
      "Combine ventilated shade roofs with drinking-water kiosks.",
    ],
    associatedSyntheticModelFeature: null,
  },
  permeable_surfaces: {
    id: "permeable_surfaces",
    label: "Permeable Pavements & Unsealed Soils",
    mechanism: "Supports stormwater infiltration, reduces surface runoff, and retains subsurface moisture.",
    primarySurfaceTarget: "Sidewalks, parking bays, residential lanes, plazas",
    qualitativeSuitabilityCriteria: "Co-benefit for monsoon waterlogging mitigation and urban microclimate resilience.",
    planningConsiderations: [
      "Requires periodic maintenance to prevent silt clogging during heavy monsoon runoff.",
    ],
    associatedSyntheticModelFeature: "ndwi",
  },
  water_sensitive_urban_planning: {
    id: "water_sensitive_urban_planning",
    label: "Water-Sensitive Urban Design (Urban Lakes, Wetlands, Bioswales)",
    mechanism: "Restores urban water bodies and blue-green corridors for evaporative buffering and stormwater storage.",
    primarySurfaceTarget: "Creek buffers, urban lakes, stormwater drains, low-lying floodplains",
    qualitativeSuitabilityCriteria: "Evaluate local humidity regime: open water offers strongest cooling in hot-dry climates and flood-storage co-benefits in humid coastal cities.",
    planningConsiderations: [
      "In already warm-humid coastal cities, blue infrastructure should emphasize stormwater retention and ventilated riparian corridors rather than assuming high evaporative cooling.",
    ],
    associatedSyntheticModelFeature: "ndwi",
  },
}

export function analyzeCoolingInterventionScenario(params: {
  cityId: string
  intervention?: string | null
}): StandardPredictionResponse<Record<string, unknown>> {
  const cid = params.cityId.trim().toLowerCase()
  const precomputed = getPrecomputedExperimentalPredictions()
  const cityRow = precomputed?.lst_monthly_by_city?.[cid] ?? null
  const lstShap = getShapExplanation("lst_day_experimental_v1") as Record<string, any> | null

  const requestedKey = params.intervention?.trim().toLowerCase() as CoolingInterventionType | undefined
  const selectedInterventions =
    requestedKey && requestedKey in COOLING_INTERVENTION_CATALOG
      ? [COOLING_INTERVENTION_CATALOG[requestedKey]]
      : Object.values(COOLING_INTERVENTION_CATALOG)

  const sensitivityList: Array<Record<string, any>> = lstShap?.model_sensitivity_analysis ?? []

  const scenarios = selectedInterventions.map((item) => {
    const matchedSensitivity = item.associatedSyntheticModelFeature
      ? sensitivityList.find((s) => s.feature === item.associatedSyntheticModelFeature) ?? null
      : null

    return {
      interventionId: item.id,
      label: item.label,
      mechanism: item.mechanism,
      primarySurfaceTarget: item.primarySurfaceTarget,
      qualitativePlanningGuidance: {
        suitabilityCriteria: item.qualitativeSuitabilityCriteria,
        planningConsiderations: item.planningConsiderations,
      },
      statisticalModelSensitivity: matchedSensitivity
        ? {
            classification: "EXPERIMENTAL_SYNTHETIC_SENSITIVITY_ONLY",
            feature: matchedSensitivity.feature,
            perturbation: matchedSensitivity.perturbation,
            syntheticModelDeltaC: matchedSensitivity.mean_prediction_delta,
            causalWarning:
              "Statistical sensitivity of a synthetic-data ML model ONLY. Changing one input feature does NOT prove that a physical intervention will cause this temperature reduction.",
          }
        : {
            classification: "NOT_MODELED_STATISTICALLY",
            note: "No direct synthetic feature sensitivity is reported for this intervention; use qualitative planning guidance.",
          },
      calibratedPhysicalCoolingEstimate: {
        status: "UNAVAILABLE",
        estimatedCoolingC: null,
        requiredTreeCount: null,
        estimatedCostInr: null,
        waterSavingsLiters: null,
        affectedPopulation: null,
        reason:
          "Exact quantitative cooling reductions, tree counts, budgets, and population impacts require site-specific microclimate physics modeling (e.g., ENVI-met / WRF-UCM) and municipal engineering surveys, and are NEVER invented.",
      },
      verifiedInterventionOutcomes: {
        status: "UNAVAILABLE",
        reason: "Requires before-and-after ground sensor or calibrated thermal satellite monitoring.",
      },
    }
  })

  return {
    location: {
      cityId: cityRow?.city_id ?? cid,
      displayName: cityRow ? `${cityRow.city}, ${cityRow.state}` : cid,
      state: cityRow?.state ?? null,
      latitude: cityRow?.latitude ?? null,
      longitude: cityRow?.longitude ?? null,
    },
    predictionTimestamp: new Date().toISOString(),
    targetPeriod: "planning_horizon_qualitative",
    inputDataSources: [
      "Urban climate planning literature (qualitative guidance)",
      ...(cityRow ? ["Weather Data/Weather Data.csv (SYNTHETIC city baseline indices)"] : []),
      ...(lstShap ? ["output/explanations/lst_day_shap.json (EXPERIMENTAL_SYNTHETIC sensitivity)"] : []),
    ],
    dataClassification: "QUALITATIVE_GUIDANCE",
    modelName: "Urban Cooling Intervention Scenario Analysis Service",
    modelVersion: "1.0.0-experimental",
    results: {
      cityBaselineContext: cityRow
        ? {
            dataClassification: "EXPERIMENTAL_SYNTHETIC",
            referenceMonth: cityRow.reference_month,
            ndvi: cityRow.ndvi,
            ndbi: cityRow.ndbi,
            ndwi: cityRow.ndwi,
            syntheticLstDayC: cityRow.observed_synthetic_lst_day_c,
            syntheticAirTempC: cityRow.air_temp_mean_c,
          }
        : {
            status: "UNAVAILABLE",
            note: "City not in 20-city synthetic baseline registry; qualitative planning catalog still provided.",
          },
      evidenceHierarchy: [
        "1. Statistical association (observed correlation in data)",
        "2. Experimental model sensitivity (perturbing a synthetic-trained ML model)",
        "3. Scientifically calibrated cooling estimates (UNAVAILABLE — requires microclimate physics modeling)",
        "4. Verified intervention outcomes (UNAVAILABLE — requires field monitoring)",
      ],
      scenarios,
    },
    units: {
      modelSensitivity: "°C (experimental synthetic model delta only)",
    },
    uncertainty: {
      available: false,
      method: "Qualitative scenario guidance; physical cooling uncertainty is not quantified without site microclimate modeling",
      isRealWorldCalibrated: false,
    },
    validationStatus: "EXPERIMENTAL_SYNTHETIC",
    knownLimitations: [
      "Statistical feature sensitivity in an ML model does NOT prove physical cooling causation.",
      "Exact cooling benefits (°C), required tree counts, implementation costs, water savings, and affected populations are intentionally NOT invented.",
    ],
  }
}
