import type { Zone, PlanItem } from "./types"
import { simulateAll } from "./scenarios"

// ---------------------------------------------------------------------------
// SPATIAL OPTIMIZATION ENGINE
// ---------------------------------------------------------------------------
// Goal: given a fixed budget, pick the set of (zone, intervention) actions that
// maximises total heat relief for the most people, prioritising high-risk zones.
//
// This is a greedy knapsack on a "priority score" = cooling * exposed-population,
// ranked by score-per-cost. Greedy is near-optimal for this near-linear problem
// and is transparent to municipal planners. SciPy's linprog would be the drop-in
// exact solver in the Python module.
// ---------------------------------------------------------------------------

const RISK_WEIGHT: Record<string, number> = { high: 1.0, medium: 0.6, low: 0.25 }

export interface OptimizationInput {
  budgetLakh: number
  /** only consider zones at or above this risk (default: medium+) */
  minRisk?: "high" | "medium" | "low"
}

export interface OptimizationOutput {
  plan: PlanItem[]
  totalCostLakh: number
  totalDeltaT: number
  peopleCooled: number
  budgetLakh: number
}

const RISK_ORDER: Record<string, number> = { low: 0, medium: 1, high: 2 }

export function optimize(zones: Zone[], input: OptimizationInput): OptimizationOutput {
  const minRisk = input.minRisk ?? "medium"
  const threshold = RISK_ORDER[minRisk]

  // Candidate = best single intervention per eligible zone.
  const candidates = zones
    .filter((z) => RISK_ORDER[z.riskClass] >= threshold)
    .map((z) => {
      // Pick the intervention with the best *value* for this specific zone:
      // relief-per-rupee weighted by exposed, at-risk population. This naturally
      // diversifies the plan — cool roofs win in dense fabric where trees can't
      // go, greening wins where there is planting headroom, etc.
      const options = simulateAll(z)
      const scored = options
        .map((opt) => {
          const priority = opt.deltaT * (z.population / 1000) * RISK_WEIGHT[z.riskClass]
          return { opt, scorePerCost: opt.costLakh > 0 ? priority / opt.costLakh : 0 }
        })
        .sort((a, b) => b.scorePerCost - a.scorePerCost)
      const winner = scored[0]
      return { zone: z, best: winner.opt, scorePerCost: winner.scorePerCost }
    })
    .filter((c) => c.best.deltaT > 0.1) // drop actions with negligible effect
    .sort((a, b) => b.scorePerCost - a.scorePerCost)

  const plan: PlanItem[] = []
  let spent = 0
  let totalDeltaT = 0
  let peopleCooled = 0
  let rank = 1

  for (const c of candidates) {
    if (spent + c.best.costLakh > input.budgetLakh) continue
    spent += c.best.costLakh
    totalDeltaT += c.best.deltaT
    peopleCooled += c.zone.population
    plan.push({
      zoneId: c.zone.id,
      zoneName: c.zone.name,
      lat: c.zone.lat,
      lon: c.zone.lon,
      intervention: c.best,
      rank: rank++,
      cumulativeCostLakh: +spent.toFixed(1),
      peopleCooled: c.zone.population,
    })
  }

  return {
    plan,
    totalCostLakh: +spent.toFixed(1),
    totalDeltaT: +totalDeltaT.toFixed(1),
    peopleCooled,
    budgetLakh: input.budgetLakh,
  }
}
