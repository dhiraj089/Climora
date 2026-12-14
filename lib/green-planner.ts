import type { Zone, RiskClass } from "./types"
import { computeUTCI, classifyRisk } from "./synthetic-data"

export type PlacedInterventionType = "tree" | "green_roof" | "water_body" | "pocket_park"

export interface PlacedIntervention {
  id: string
  type: PlacedInterventionType
  lat: number
  lon: number
  wardId: string
  wardName: string
  timestamp: number
  coolingRadiusMeters: number
  costInr: number // in INR (not lakh)
}

export interface InterventionSpec {
  type: PlacedInterventionType
  label: string
  icon: string
  color: string
  coolingRadiusMeters: number
  costInr: number
  costDisplay: string
  ndviDelta: number
  albedoDelta: number
  directCoolingDelta: number // Direct evaporative cooling in °C
  description: string
  badgeText: string
}

export const INTERVENTION_SPECS: Record<PlacedInterventionType, InterventionSpec> = {
  tree: {
    type: "tree",
    label: "Virtual Tree / Street Canopy",
    icon: "🌳",
    color: "#16a34a",
    coolingRadiusMeters: 180,
    costInr: 15000,
    costDisplay: "₹15,000 / tree",
    ndviDelta: 0.05, // Each tree increases NDVI by +0.05 per placement
    albedoDelta: 0.01,
    directCoolingDelta: 0.4,
    description: "Canopy shade & evapotranspiration. +0.05 NDVI per tree.",
    badgeText: "+0.05 NDVI · ~0.8°C LST Drop",
  },
  green_roof: {
    type: "green_roof",
    label: "Green / Cool Roof",
    icon: "🏢",
    color: "#059669",
    coolingRadiusMeters: 120,
    costInr: 250000,
    costDisplay: "₹2.5 Lakh / bldg",
    ndviDelta: 0.02,
    albedoDelta: 0.08, // High albedo reflective / vegetative roof
    directCoolingDelta: 0.6,
    description: "Reflective and vegetative rooftop insulation reducing building heat flux.",
    badgeText: "+0.08 Albedo · ~1.4°C LST Drop",
  },
  water_body: {
    type: "water_body",
    label: "Urban Water Pond / Wetland",
    icon: "💧",
    color: "#0284c7",
    coolingRadiusMeters: 280,
    costInr: 800000,
    costDisplay: "₹8.0 Lakh / pond",
    ndviDelta: 0.03,
    albedoDelta: 0.03,
    directCoolingDelta: 1.8, // Strong evaporative microclimate cooling
    description: "Restored pond / fountain providing intense evaporative heat reduction.",
    badgeText: "Evaporative Cooling · ~2.2°C LST Drop",
  },
  pocket_park: {
    type: "pocket_park",
    label: "Micro-Pocket Park & Permeable Ground",
    icon: "🌿",
    color: "#10b981",
    coolingRadiusMeters: 220,
    costInr: 500000,
    costDisplay: "₹5.0 Lakh / park",
    ndviDelta: 0.12,
    albedoDelta: 0.04,
    directCoolingDelta: 1.0,
    description: "Permeable turf and community pocket green zone replacing impervious concrete.",
    badgeText: "+0.12 NDVI · ~1.8°C LST Drop",
  },
}

/**
 * Finds the nearest zone for a given GPS coordinate
 */
export function findNearestZone(lat: number, lon: number, zones: Zone[]): Zone | null {
  if (!zones || zones.length === 0) return null
  let bestZone: Zone | null = null
  let minDistanceSq = Number.POSITIVE_INFINITY

  for (const zone of zones) {
    const dLat = zone.lat - lat
    const dLon = zone.lon - lon
    const distSq = dLat * dLat + dLon * dLon
    if (distSq < minDistanceSq) {
      minDistanceSq = distSq
      bestZone = zone
    }
  }

  return bestZone
}

export interface ZoneImpactInfo {
  originalLst: number
  simulatedLst: number
  lstDelta: number
  originalUtci: number
  simulatedUtci: number
  utciDelta: number
  originalRisk: RiskClass
  simulatedRisk: RiskClass
  interventionCount: number
  treeCount: number
  roofCount: number
  waterCount: number
  parkCount: number
  totalCostInr: number
}

/**
 * Recalculates simulated zones based on placed interventions.
 * Uses exact physical LST and UTCI equations:
 * LST_excess = 13 + ndbi*14 + (1 - ndvi)*10 + buildingDensity*6 - (albedo - 0.15)*8
 * LST = AirTemp + LST_excess - DirectWaterCooling
 */
export function recalculateSimulatedZones(
  baselineZones: Zone[],
  interventions: PlacedIntervention[]
): {
  simulatedZones: Zone[]
  zoneImpactMap: Map<string, ZoneImpactInfo>
  summary: {
    totalInterventions: number
    totalTrees: number
    totalRoofs: number
    totalWater: number
    totalParks: number
    totalCostInr: number
    totalCostLakh: number
    maxLstDrop: number
    avgLstDrop: number
    affectedWardsCount: number
  }
} {
  // Group interventions by zone ID
  const zoneInterventions = new Map<string, PlacedIntervention[]>()
  for (const item of interventions) {
    const list = zoneInterventions.get(item.wardId) || []
    list.push(item)
    zoneInterventions.set(item.wardId, list)
  }

  const zoneImpactMap = new Map<string, ZoneImpactInfo>()
  let totalCostInr = 0
  let totalTrees = 0
  let totalRoofs = 0
  let totalWater = 0
  let totalParks = 0
  let maxLstDrop = 0
  let totalLstDropSum = 0
  let affectedWardsCount = 0

  const simulatedZones: Zone[] = baselineZones.map((zone) => {
    const placed = zoneInterventions.get(zone.id)
    if (!placed || placed.length === 0) {
      return { ...zone }
    }

    affectedWardsCount++
    let addedNdvi = 0
    let addedAlbedo = 0
    let directCooling = 0
    let zoneCost = 0
    let trees = 0
    let roofs = 0
    let waters = 0
    let parks = 0

    for (const item of placed) {
      const spec = INTERVENTION_SPECS[item.type]
      if (!spec) continue
      zoneCost += spec.costInr
      totalCostInr += spec.costInr

      if (item.type === "tree") {
        trees++
        totalTrees++
        addedNdvi += spec.ndviDelta
        addedAlbedo += spec.albedoDelta
        directCooling += spec.directCoolingDelta
      } else if (item.type === "green_roof") {
        roofs++
        totalRoofs++
        addedNdvi += spec.ndviDelta
        addedAlbedo += spec.albedoDelta
        directCooling += spec.directCoolingDelta
      } else if (item.type === "water_body") {
        waters++
        totalWater++
        addedNdvi += spec.ndviDelta
        addedAlbedo += spec.albedoDelta
        directCooling += spec.directCoolingDelta
      } else if (item.type === "pocket_park") {
        parks++
        totalParks++
        addedNdvi += spec.ndviDelta
        addedAlbedo += spec.albedoDelta
        directCooling += spec.directCoolingDelta
      }
    }

    // Apply biological and physical caps
    const newNdvi = Math.min(0.88, Math.max(zone.ndvi + addedNdvi, 0))
    const newAlbedo = Math.min(0.55, Math.max(zone.albedo + addedAlbedo, 0.05))
    const newNdbi = Math.max(-0.6, zone.ndbi - (parks * 0.04 + trees * 0.02))

    // Physical formula recalculation
    const originalLstExcess =
      13 +
      zone.ndbi * 14 +
      (1 - Math.max(zone.ndvi, 0)) * 10 +
      zone.buildingDensity * 6 -
      (zone.albedo - 0.15) * 8

    const newLstExcess =
      13 +
      newNdbi * 14 +
      (1 - Math.max(newNdvi, 0)) * 10 +
      zone.buildingDensity * 6 -
      (newAlbedo - 0.15) * 8

    // Cap total cooling to physically sound limits for the zone
    const formulaLstDrop = Math.max(0, originalLstExcess - newLstExcess)
    const totalLstDrop = Math.min(8.5, formulaLstDrop + directCooling * 0.5)

    const simulatedLst = +(zone.lst - totalLstDrop).toFixed(2)
    const simulatedUtci = +computeUTCI(zone.airTemp, simulatedLst, zone.humidity).toFixed(2)
    const simulatedRisk = classifyRisk(simulatedUtci)

    const lstDelta = +(zone.lst - simulatedLst).toFixed(2)
    const utciDelta = +(zone.utci - simulatedUtci).toFixed(2)

    if (lstDelta > maxLstDrop) maxLstDrop = lstDelta
    totalLstDropSum += lstDelta

    zoneImpactMap.set(zone.id, {
      originalLst: zone.lst,
      simulatedLst,
      lstDelta,
      originalUtci: zone.utci,
      simulatedUtci,
      utciDelta,
      originalRisk: zone.riskClass,
      simulatedRisk,
      interventionCount: placed.length,
      treeCount: trees,
      roofCount: roofs,
      waterCount: waters,
      parkCount: parks,
      totalCostInr: zoneCost,
    })

    return {
      ...zone,
      ndvi: newNdvi,
      albedo: newAlbedo,
      ndbi: newNdbi,
      lst: simulatedLst,
      utci: simulatedUtci,
      riskClass: simulatedRisk,
    }
  })

  const avgLstDrop = affectedWardsCount > 0 ? +(totalLstDropSum / affectedWardsCount).toFixed(2) : 0

  return {
    simulatedZones,
    zoneImpactMap,
    summary: {
      totalInterventions: interventions.length,
      totalTrees,
      totalRoofs,
      totalWater,
      totalParks,
      totalCostInr,
      totalCostLakh: +(totalCostInr / 100000).toFixed(2),
      maxLstDrop: +maxLstDrop.toFixed(2),
      avgLstDrop,
      affectedWardsCount,
    },
  }
}
