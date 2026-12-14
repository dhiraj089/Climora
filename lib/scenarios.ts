import type { Zone, InterventionResult, InterventionType } from "./types"

// ---------------------------------------------------------------------------
// COOLING SCENARIO SIMULATION ENGINE
// ---------------------------------------------------------------------------
// For each zone + intervention, estimate the LST reduction (deltaT, deg C).
// Full biophysical modelling (InVEST Urban Cooling, SOLWEIG) is not feasible in
// the hackathon window, so we use a transparent, literature-backed proxy: each
// intervention has a MAX cooling potential (from field/RS studies) scaled by how
// much "headroom" the zone has for that intervention.
//
// Sources for the max-cooling coefficients (peak daytime LST reduction):
//  - Urban greening / tree canopy:  ~2–4.5 C   (Bowler et al. 2010; Ziter 2019)
//  - Cool / reflective roofs:        ~1.5–3 C   (Akbari et al.; Santamouris 2014)
//  - Permeable / cool pavements:     ~0.6–1.8 C (Li et al. 2013)
//  - Urban water bodies:             ~1–2.5 C   (Völker et al. 2013)
// Costs are order-of-magnitude Indian municipal estimates (INR lakh per zone
// cell ~1 km2) and are stated assumptions, not quotes.
// ---------------------------------------------------------------------------

interface Spec {
  type: InterventionType
  label: string
  maxCooling: number // deg C peak potential
  baseCostLakh: number // INR lakh to treat one ~1 km2 cell
  note: string
  /** headroom 0..1: how applicable this intervention is to the zone */
  headroom: (z: Zone) => number
  /** physical feasibility 0..1 */
  feasibility: (z: Zone) => number
}

const SPECS: Spec[] = [
  {
    type: "greening",
    label: "Urban Greening",
    maxCooling: 4.2,
    baseCostLakh: 35,
    note: "Street trees, pocket parks and green corridors add shade + evapotranspiration.",
    // more benefit where vegetation is currently low
    headroom: (z) => clamp(1 - Math.max(z.ndvi, 0) / 0.6),
    // hard to plant in the densest informal fabric
    feasibility: (z) => clamp(1 - z.buildingDensity * 0.7),
  },
  {
    type: "cool-roofs",
    label: "Cool Roofs",
    maxCooling: 2.8,
    baseCostLakh: 18,
    note: "High-albedo reflective coatings on existing rooftops; cheap and fast to deploy.",
    // more benefit where albedo is low and there is lots of roof (density)
    headroom: (z) => clamp((0.22 - z.albedo) / 0.14) * clamp(z.buildingDensity),
    feasibility: (z) => clamp(0.5 + z.buildingDensity * 0.5),
  },
  {
    type: "permeable",
    label: "Permeable Pavements",
    maxCooling: 1.6,
    baseCostLakh: 42,
    note: "Replace impervious asphalt with permeable / lighter paving to cut stored heat.",
    headroom: (z) => clamp(Math.max(z.ndbi, 0) / 0.5),
    feasibility: (z) => clamp(0.8 - z.buildingDensity * 0.3),
  },
  {
    type: "water-bodies",
    label: "Water Bodies",
    maxCooling: 2.3,
    baseCostLakh: 60,
    note: "Restore ponds / add fountains & blue infrastructure for local evaporative cooling.",
    // limited headroom where already near water or very dense
    headroom: (z) => clamp(0.6 - z.buildingDensity * 0.3 + Math.max(0.1 - Math.max(z.ndvi, 0), 0)),
    feasibility: (z) => clamp(0.7 - z.buildingDensity * 0.4),
  },
]

function clamp(x: number, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, x))
}

export function simulateIntervention(zone: Zone, type: InterventionType): InterventionResult {
  const spec = SPECS.find((s) => s.type === type)!
  const headroom = spec.headroom(zone)
  const feasibility = spec.feasibility(zone)
  // Effective cooling scales with headroom; feasibility discounts deliverability.
  const deltaT = +(spec.maxCooling * headroom * (0.6 + 0.4 * feasibility)).toFixed(2)
  // Cost rises where feasibility is low (harder sites cost more).
  const costLakh = +(spec.baseCostLakh * (1.4 - 0.4 * feasibility)).toFixed(1)
  const efficiency = +(deltaT / costLakh).toFixed(4)
  return {
    type,
    label: spec.label,
    deltaT,
    costLakh,
    feasibility: +feasibility.toFixed(2),
    efficiency,
    note: spec.note,
  }
}

export function simulateAll(zone: Zone): InterventionResult[] {
  return SPECS.map((s) => simulateIntervention(zone, s.type)).sort((a, b) => b.deltaT - a.deltaT)
}

export const INTERVENTION_LABELS: Record<InterventionType, string> = {
  greening: "Urban Greening",
  "cool-roofs": "Cool Roofs",
  permeable: "Permeable Pavements",
  "water-bodies": "Water Bodies",
}
