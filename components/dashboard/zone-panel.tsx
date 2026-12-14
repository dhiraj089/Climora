"use client"

import type { Zone } from "@/lib/types"
import { computeDrivers, driverSummary } from "@/lib/drivers"
import { simulateAll } from "@/lib/scenarios"
import { LULC_LABELS } from "@/lib/synthetic-data"
import { RISK_LABELS } from "@/lib/summary"
import { Card, CardHeader, Badge, MeterRow } from "./primitives"
import { MapPin, Sparkles, Snowflake } from "lucide-react"

const DRIVER_COLORS: Record<string, string> = {
  "no-vegetation": "var(--heat-low)",
  "dense-buildings": "var(--heat-high)",
  "dark-surfaces": "var(--heat-medium)",
  humidity: "var(--brand)",
}

function Feature({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted/50 px-3 py-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="mt-0.5 font-mono text-sm tabular-nums">{value}</div>
    </div>
  )
}

export function ZonePanel({ zone }: { zone: Zone }) {
  const drivers = computeDrivers(zone)
  const scenarios = simulateAll(zone)
  const tone = zone.riskClass

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader
          icon={<MapPin size={16} />}
          title={zone.name}
          subtitle={`${LULC_LABELS[zone.lulc]} · ${zone.lat}°N, ${zone.lon}°E`}
          action={<Badge tone={tone}>{RISK_LABELS[zone.riskClass]}</Badge>}
        />
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Feature label="Surface temp (LST)" value={`${zone.lst}°C`} />
            <Feature label="Thermal comfort (UTCI)" value={`${zone.utci}°C`} />
            <Feature label="Air temp (ERA5)" value={`${zone.airTemp}°C`} />
            <Feature label="Vegetation (NDVI)" value={zone.ndvi.toFixed(2)} />
            <Feature label="Built-up (NDBI)" value={zone.ndbi.toFixed(2)} />
            <Feature label="Albedo" value={zone.albedo.toFixed(2)} />
            <Feature label="Humidity" value={`${zone.humidity}%`} />
            <Feature label="Build density" value={`${Math.round(zone.buildingDensity * 100)}%`} />
            <Feature label="Population" value={zone.population.toLocaleString("en-IN")} />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          icon={<Sparkles size={16} />}
          title="Why is this zone hot?"
          subtitle="SHAP attribution of surface heat to each driver"
        />
        <div className="space-y-4 p-5">
          <p className="rounded-lg bg-muted/50 p-3 text-sm leading-relaxed text-muted-foreground text-pretty">
            {driverSummary(zone)}
          </p>
          {drivers.map((d) => (
            <MeterRow
              key={d.key}
              label={d.label}
              value={d.percent}
              color={DRIVER_COLORS[d.key]}
              sub={`+${d.shapValue}°C contributed to surface temperature`}
            />
          ))}
        </div>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader
          icon={<Snowflake size={16} />}
          title="Cooling scenario simulation"
          subtitle="Estimated per-intervention temperature drop for this zone (literature-backed proxy)"
        />
        <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
          {scenarios.map((s, i) => (
            <div
              key={s.type}
              className="flex flex-col rounded-lg border border-border p-4"
              style={i === 0 ? { borderColor: "var(--brand)" } : undefined}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{s.label}</span>
                {i === 0 ? <Badge tone="brand">Best</Badge> : null}
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--heat-low)]">
                -{s.deltaT}°C
              </div>
              <dl className="mt-3 space-y-1 text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <dt>Cost</dt>
                  <dd className="font-mono tabular-nums">₹{s.costLakh}L</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Feasibility</dt>
                  <dd className="font-mono tabular-nums">{Math.round(s.feasibility * 100)}%</dd>
                </div>
                <div className="flex justify-between">
                  <dt>°C per ₹L</dt>
                  <dd className="font-mono tabular-nums">{s.efficiency.toFixed(3)}</dd>
                </div>
              </dl>
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground text-pretty">{s.note}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
