"use client"

import { useMemo, useState } from "react"
import type { Zone, RiskClass } from "@/lib/types"
import { optimize } from "@/lib/optimization"
import { Card, CardHeader, Badge } from "./primitives"
import { GeographicMap } from "./geographic-map"
import {
  ListChecks,
  IndianRupee,
  Users,
  ThermometerSnowflake,
  MapPin,
  CheckCircle2,
  Circle,
  Search,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  Layers,
  Target,
  Banknote,
  TrendingDown,
  Flame,
} from "lucide-react"

type MinRisk = "high" | "medium" | "low"
type Step = 1 | 2 | 3

const RISK_COLOR: Record<RiskClass, string> = {
  high: "text-red-400 border-red-500/40 bg-red-500/10",
  medium: "text-orange-400 border-orange-500/40 bg-orange-500/10",
  low: "text-green-400 border-green-500/40 bg-green-500/10",
}

const RISK_BADGE: Record<RiskClass, string> = {
  high: "bg-red-500/20 text-red-400",
  medium: "bg-orange-500/20 text-orange-400",
  low: "bg-green-500/20 text-green-400",
}

export function OptimizationView({
  zones,
  selectedId,
  onSelect,
}: {
  zones: Zone[]
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const [step, setStep] = useState<Step>(1)
  const [selectedZoneIds, setSelectedZoneIds] = useState<Set<string>>(new Set())
  const [budget, setBudget] = useState(500)
  const [minRisk, setMinRisk] = useState<MinRisk>("medium")
  const [searchQuery, setSearchQuery] = useState("")

  // Filter zones for display (step 1)
  const filteredZones = useMemo(() => {
    const q = searchQuery.toLowerCase()
    return zones.filter(
      (z) =>
        z.name.toLowerCase().includes(q) ||
        z.riskClass.includes(q)
    )
  }, [zones, searchQuery])

  // Selected zones list for step 2/3
  const selectedZones = useMemo(
    () => zones.filter((z) => selectedZoneIds.has(z.id)),
    [zones, selectedZoneIds]
  )

  // Run optimizer only on selected zones (or all if none selected)
  const zonesToOptimize = selectedZoneIds.size > 0 ? selectedZones : zones
  const result = useMemo(
    () => optimize(zonesToOptimize, { budgetLakh: budget, minRisk }),
    [zonesToOptimize, budget, minRisk]
  )
  const planIds = useMemo(() => new Set(result.plan.map((p) => p.zoneId)), [result])

  const toggleZone = (id: string) => {
    setSelectedZoneIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const selectAll = () => setSelectedZoneIds(new Set(filteredZones.map((z) => z.id)))
  const clearAll = () => setSelectedZoneIds(new Set())

  const highRisk = zones.filter((z) => z.riskClass === "high").length
  const medRisk = zones.filter((z) => z.riskClass === "medium").length
  const lowRisk = zones.filter((z) => z.riskClass === "low").length

  return (
    <div className="space-y-4">
      {/* ───── Step Indicator ───── */}
      <div className="flex items-center gap-0">
        {([
          { n: 1, label: "Select Locations", icon: <MapPin size={14} /> },
          { n: 2, label: "Budget & Settings", icon: <Banknote size={14} /> },
          { n: 3, label: "Intervention Plan", icon: <ListChecks size={14} /> },
        ] as { n: Step; label: string; icon: React.ReactNode }[]).map((s, i) => (
          <div key={s.n} className="flex items-center gap-0">
            <button
              type="button"
              onClick={() => {
                if (s.n < step || (s.n === 2 && selectedZoneIds.size > 0))
                  setStep(s.n)
              }}
              className={`flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-all ${
                step === s.n
                  ? "bg-brand text-white shadow-lg shadow-brand/30"
                  : step > s.n
                  ? "bg-brand/20 text-brand hover:bg-brand/30 cursor-pointer"
                  : "bg-muted/50 text-muted-foreground cursor-default"
              }`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                  step > s.n
                    ? "bg-brand/30 text-brand"
                    : step === s.n
                    ? "bg-white/20 text-white"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {step > s.n ? "✓" : s.n}
              </span>
              {s.label}
            </button>
            {i < 2 && (
              <ChevronRight
                size={16}
                className={`mx-1 ${step > s.n + 1 ? "text-brand" : "text-muted-foreground/40"}`}
              />
            )}
          </div>
        ))}

        <div className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
          {selectedZoneIds.size > 0 && (
            <span className="rounded-full bg-brand/20 px-3 py-1 text-xs font-medium text-brand">
              {selectedZoneIds.size} location{selectedZoneIds.size !== 1 ? "s" : ""} selected
            </span>
          )}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════
          STEP 1 — Location Selection
      ═══════════════════════════════════════════════════ */}
      {step === 1 && (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <div className="space-y-4">
            {/* Risk Summary */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "High Risk Zones", count: highRisk, color: "border-red-500/30 bg-red-500/10", text: "text-red-400", dot: "bg-red-500" },
                { label: "Medium Risk Zones", count: medRisk, color: "border-orange-500/30 bg-orange-500/10", text: "text-orange-400", dot: "bg-orange-500" },
                { label: "Low Risk Zones", count: lowRisk, color: "border-green-500/30 bg-green-500/10", text: "text-green-400", dot: "bg-green-500" },
              ].map((r) => (
                <div key={r.label} className={`rounded-xl border p-3 ${r.color}`}>
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${r.dot}`} />
                    <span className={`text-[11px] font-medium uppercase tracking-wide ${r.text}`}>{r.label.split(" ")[0]}</span>
                  </div>
                  <div className={`mt-1 font-mono text-2xl font-bold ${r.text}`}>{r.count}</div>
                  <div className="text-[11px] text-muted-foreground">zones</div>
                </div>
              ))}
            </div>

            {/* Search + Controls */}
            <Card>
              <CardHeader
                icon={<MapPin size={16} />}
                title="Select Locations for Intervention"
                subtitle="Choose one or more Thane localities to include in your plan"
              />
              <div className="p-4 space-y-3">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Search by location name or risk level…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-lg border border-border bg-muted/40 pl-9 pr-4 py-2 text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-brand"
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{filteredZones.length} locations</span>
                  <div className="flex gap-3">
                    <button type="button" onClick={selectAll} className="text-brand hover:underline">Select all</button>
                    <button type="button" onClick={clearAll} className="hover:underline hover:text-foreground">Clear</button>
                  </div>
                </div>

                {/* Location List */}
                <div className="max-h-[420px] overflow-y-auto space-y-1.5 pr-1">
                  {filteredZones.map((zone) => {
                    const risk = zone.riskClass
                    const isSelected = selectedZoneIds.has(zone.id)
                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => toggleZone(zone.id)}
                        className={`w-full flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-all ${
                          isSelected
                            ? "border-brand/60 bg-brand/10 shadow-sm shadow-brand/10"
                            : "border-border/60 bg-muted/20 hover:border-border hover:bg-muted/50"
                        }`}
                      >
                        <div
                          className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md border-2 transition-all ${
                            isSelected ? "border-brand bg-brand" : "border-border"
                          }`}
                        >
                          {isSelected && (
                            <svg viewBox="0 0 10 8" className="h-3 w-3 fill-white">
                              <path d="M1 4l3 3 5-6" stroke="white" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium">{zone.name}</span>
                            <span
                              className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${RISK_BADGE[risk]}`}
                            >
                              {risk}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-3 text-[11px] text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Flame size={10} className="text-orange-400" />
                              {zone.lst.toFixed(1)}°C LST
                            </span>
                            <span className="flex items-center gap-1">
                              <Users size={10} />
                              {compact(zone.population)} pop
                            </span>
                            <span>{zone.lulc.replace("-", " ")}</span>
                          </div>
                        </div>

                        <div className="flex-shrink-0 font-mono text-xs text-muted-foreground">
                          {zone.lat.toFixed(3)}, {zone.lon.toFixed(3)}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            </Card>
          </div>

          {/* Map Preview */}
          <div className="space-y-4">
            <Card>
              <CardHeader icon={<Layers size={16} />} title="Location Preview" subtitle="Selected zones highlighted on map" />
              <div className="relative p-4">
                <GeographicMap
                  zones={zones}
                  selectedId={selectedId}
                  onSelect={(id) => {
                    onSelect(id)
                    toggleZone(id)
                  }}
                  mode="risk"
                  planZoneIds={selectedZoneIds}
                />
              </div>
            </Card>

            {/* Proceed Button */}
            <button
              type="button"
              disabled={selectedZoneIds.size === 0}
              onClick={() => setStep(2)}
              className={`w-full flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-semibold transition-all ${
                selectedZoneIds.size > 0
                  ? "bg-brand text-white shadow-lg shadow-brand/30 hover:bg-brand/90 active:scale-[0.99]"
                  : "bg-muted text-muted-foreground cursor-not-allowed"
              }`}
            >
              Continue with {selectedZoneIds.size} location{selectedZoneIds.size !== 1 ? "s" : ""}
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════
          STEP 2 — Budget & Settings
      ═══════════════════════════════════════════════════ */}
      {step === 2 && (
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-4">
            {/* Selected Locations Summary */}
            <Card>
              <CardHeader icon={<MapPin size={16} />} title="Selected Locations" subtitle={`${selectedZones.length} zones queued for intervention`} />
              <div className="max-h-[200px] overflow-y-auto divide-y divide-border/40">
                {selectedZones.map((z) => {
                  const risk = z.riskClass
                  return (
                    <div key={z.id} className="flex items-center gap-3 px-4 py-2.5">
                      <div className={`h-2 w-2 flex-shrink-0 rounded-full ${risk === "high" ? "bg-red-500" : risk === "medium" ? "bg-orange-500" : "bg-green-500"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="truncate text-sm font-medium">{z.name}</div>
                        <div className="text-[11px] text-muted-foreground">{z.lst.toFixed(1)}°C · {compact(z.population)} pop</div>
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${RISK_BADGE[risk]}`}>{risk}</span>
                      <button
                        type="button"
                        onClick={() => toggleZone(z.id)}
                        className="text-muted-foreground/50 hover:text-red-400 transition-colors text-lg leading-none"
                      >×</button>
                    </div>
                  )
                })}
              </div>
              <div className="border-t border-border/40 px-4 py-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex items-center gap-1.5 text-xs text-brand hover:underline"
                >
                  <ChevronLeft size={12} />
                  Edit location selection
                </button>
              </div>
            </Card>

            {/* Budget Controls */}
            <Card>
              <CardHeader
                icon={<ListChecks size={16} />}
                title="Budget & Optimization Settings"
                subtitle="Configure parameters for your intervention plan"
              />
              <div className="space-y-5 p-5">
                {/* Budget slider */}
                <div>
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="budget" className="text-sm font-medium">Capital Budget</label>
                    <span className="font-mono text-sm tabular-nums text-brand">₹{budget} lakh</span>
                  </div>
                  <input
                    id="budget"
                    type="range"
                    min={50}
                    max={2000}
                    step={50}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="mt-2 w-full accent-[var(--brand)]"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                    <span>₹50L</span>
                    <span>₹20 Cr</span>
                  </div>

                  {/* Budget quick presets */}
                  <div className="mt-3 flex gap-2">
                    {[100, 250, 500, 1000, 2000].map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBudget(b)}
                        className={`flex-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                          budget === b
                            ? "border-brand bg-brand/15 text-brand"
                            : "border-border text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        ₹{b >= 1000 ? `${b / 100}Cr` : `${b}L`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Risk level */}
                <div>
                  <span className="text-sm font-medium">Treat zones from risk level</span>
                  <div className="mt-2 flex gap-2">
                    {(["high", "medium", "low"] as MinRisk[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setMinRisk(r)}
                        className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium capitalize transition-colors ${
                          minRisk === r
                            ? RISK_COLOR[r]
                            : "border-border text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        <div>{r}+</div>
                        <div className="text-[10px] opacity-70 mt-0.5">
                          {r === "high" ? "Critical only" : r === "medium" ? "High & Medium" : "All zones"}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Estimated results preview */}
                <div className="grid grid-cols-3 gap-2 border-t border-border pt-4">
                  <Summary icon={<IndianRupee size={14} />} label="Estimated Spend" value={`₹${result.totalCostLakh}L`} />
                  <Summary icon={<ThermometerSnowflake size={14} />} label="Total Cooling" value={`-${result.totalDeltaT}°C`} />
                  <Summary icon={<Users size={14} />} label="People Cooled" value={compact(result.peopleCooled)} />
                </div>
              </div>
            </Card>

            {/* Proceed Button */}
            <button
              type="button"
              onClick={() => setStep(3)}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-brand py-3.5 text-sm font-semibold text-white shadow-lg shadow-brand/30 hover:bg-brand/90 active:scale-[0.99] transition-all"
            >
              Generate Intervention Plan
              <ArrowRight size={16} />
            </button>
          </div>

          {/* Map */}
          <Card>
            <CardHeader icon={<Target size={16} />} title="Selected Locations on Map" subtitle="Zones queued for intervention" />
            <div className="relative p-4">
              <GeographicMap zones={zones} selectedId={selectedId} onSelect={onSelect} mode="risk" planZoneIds={selectedZoneIds} />
            </div>
          </Card>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════
          STEP 3 — Intervention Plan Results
      ═══════════════════════════════════════════════════ */}
      {step === 3 && (
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-4">
            {/* Back button */}
            <button
              type="button"
              onClick={() => setStep(2)}
              className="flex items-center gap-1.5 text-sm text-brand hover:underline"
            >
              <ChevronLeft size={14} />
              Back to settings
            </button>

            {/* Plan summary */}
            <Card>
              <CardHeader
                icon={<CheckCircle2 size={16} className="text-green-400" />}
                title={`Intervention Plan Ready — ${result.plan.length} actions`}
                subtitle={`For ${selectedZones.length} selected location${selectedZones.length !== 1 ? "s" : ""} · Budget ₹${budget}L`}
              />
              <div className="grid grid-cols-2 gap-3 p-4">
                {[
                  { icon: <IndianRupee size={16} />, label: "Total Spend", value: `₹${result.totalCostLakh}L`, sub: `of ₹${budget}L budget`, color: "text-brand" },
                  { icon: <TrendingDown size={16} />, label: "Avg Cooling", value: `-${result.totalDeltaT}°C`, sub: "total LST reduction", color: "text-cyan-400" },
                  { icon: <Users size={16} />, label: "People Cooled", value: compact(result.peopleCooled), sub: "beneficiaries", color: "text-purple-400" },
                  { icon: <Layers size={16} />, label: "Actions", value: `${result.plan.length}`, sub: "interventions planned", color: "text-orange-400" },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl border border-border bg-muted/30 p-3">
                    <div className={`${s.color} mb-1`}>{s.icon}</div>
                    <div className={`font-mono text-xl font-bold ${s.color}`}>{s.value}</div>
                    <div className="text-xs font-medium text-muted-foreground">{s.label}</div>
                    <div className="text-[10px] text-muted-foreground/60">{s.sub}</div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Map */}
            <Card>
              <CardHeader title="Intervention Placement" subtitle="Dots mark cells selected by the optimizer" />
              <div className="relative p-4">
                <GeographicMap zones={zones} selectedId={selectedId} onSelect={onSelect} mode="risk" planZoneIds={planIds} />
              </div>
            </Card>
          </div>

          {/* Plan Table */}
          <Card>
            <CardHeader
              icon={<ListChecks size={16} />}
              title={`Recommended Actions — ${result.plan.length}`}
              subtitle="Ranked by impact-per-cost · Click any row to zoom map to that location"
            />
            <div className="max-h-[640px] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-card text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className="px-4 py-2 font-medium">#</th>
                    <th className="px-4 py-2 font-medium">Zone</th>
                    <th className="px-4 py-2 font-medium">Intervention</th>
                    <th className="px-4 py-2 text-right font-medium">ΔT</th>
                    <th className="px-4 py-2 text-right font-medium">Cost</th>
                    <th className="px-4 py-2 text-right font-medium">People</th>
                  </tr>
                </thead>
                <tbody>
                  {result.plan.map((p) => (
                    <tr
                      key={p.zoneId}
                      onClick={() => onSelect(p.zoneId)}
                      className={`cursor-pointer border-b border-border/60 transition-colors hover:bg-muted/50 ${
                        p.zoneId === selectedId ? "bg-brand/10" : ""
                      }`}
                    >
                      <td className="px-4 py-2.5 font-mono text-muted-foreground tabular-nums">{p.rank}</td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium">{p.zoneName}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {p.lat.toFixed(3)}, {p.lon.toFixed(3)}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone="brand">{p.intervention.label}</Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--heat-low)]">
                        -{p.intervention.deltaT}°C
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-muted-foreground">
                        ₹{p.intervention.costLakh}L
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-purple-400">
                        {compact(p.peopleCooled)}
                      </td>
                    </tr>
                  ))}
                  {result.plan.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                        Budget too low or no eligible zones. Go back and increase budget or add more locations.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            {/* Budget usage bar */}
            {result.plan.length > 0 && (
              <div className="border-t border-border p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1.5">
                  <span>Budget utilisation</span>
                  <span className="font-mono text-brand">₹{result.totalCostLakh}L / ₹{budget}L</span>
                </div>
                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-brand transition-all duration-700"
                    style={{ width: `${Math.min(100, (result.totalCostLakh / budget) * 100).toFixed(1)}%` }}
                  />
                </div>
                <div className="mt-1 text-right text-[10px] text-muted-foreground">
                  {((result.totalCostLakh / budget) * 100).toFixed(0)}% utilized
                </div>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}

function Summary({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted/50 p-2.5 text-center">
      <div className="flex items-center justify-center text-muted-foreground">{icon}</div>
      <div className="mt-1 font-mono text-sm font-semibold tabular-nums">{value}</div>
      <div className="text-[10px] text-muted-foreground">{label}</div>
    </div>
  )
}

function compact(n: number): string {
  if (n >= 1e7) return `${(n / 1e7).toFixed(1)}Cr`
  if (n >= 1e5) return `${(n / 1e5).toFixed(1)}L`
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}K`
  return `${n}`
}
