"use client"

import type { Zone } from "@/lib/types"
import { GRID_COLS, GRID_ROWS } from "@/lib/synthetic-data"
import { lstColor, RISK_COLORS } from "@/lib/summary"

interface HeatMapProps {
  zones: Zone[]
  selectedId: string | null
  onSelect: (id: string) => void
  mode?: "lst" | "risk"
  /** zone ids to mark with an intervention pin */
  planZoneIds?: Set<string>
}

const CELL = 34
const GAP = 3
const PAD = 8

export function HeatMap({ zones, selectedId, onSelect, mode = "lst", planZoneIds }: HeatMapProps) {
  const width = GRID_COLS * (CELL + GAP) - GAP + PAD * 2
  const height = GRID_ROWS * (CELL + GAP) - GAP + PAD * 2

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full max-w-[520px]"
        role="img"
        aria-label="Schematic heat map of Mumbai grid cells colored by land surface temperature"
      >
        {zones.map((z) => {
          const x = PAD + z.col * (CELL + GAP)
          const y = PAD + z.row * (CELL + GAP)
          const fill = z.lulc === "water" ? "oklch(0.45 0.09 240)" : mode === "lst" ? lstColor(z.lst) : RISK_COLORS[z.riskClass]
          const selected = z.id === selectedId
          const hasPin = planZoneIds?.has(z.id)
          
          const val = mode === "lst" ? z.lst : z.utci
          const isDarkBg = z.lulc === "water" || (mode === "lst" && z.lst > 39.5) || (mode === "risk" && z.riskClass === "high")
          const textColor = isDarkBg ? "rgba(255, 255, 255, 0.95)" : "rgba(15, 23, 42, 0.9)"

          return (
            <g key={z.id} className="cursor-pointer" onClick={() => onSelect(z.id)}>
              <rect
                x={x}
                y={y}
                width={CELL}
                height={CELL}
                rx={5}
                fill={fill}
                stroke={selected ? "var(--brand)" : "var(--border)"}
                strokeWidth={selected ? 2.5 : 0.75}
                opacity={z.lulc === "water" ? 0.85 : 1}
              >
                <title>{`${z.name}: LST ${z.lst}°C, UTCI ${z.utci}°C (${z.riskClass} risk)`}</title>
              </rect>
              {z.lulc !== "water" && (
                <text
                  x={x + CELL / 2}
                  y={y + CELL / 2}
                  dominantBaseline="central"
                  textAnchor="middle"
                  className="font-mono font-bold select-none pointer-events-none"
                  style={{
                    fontSize: "10px",
                    fill: textColor,
                  }}
                >
                  {Math.round(val)}
                </text>
              )}
              {hasPin ? (
                <circle cx={x + CELL - 7} cy={y + 7} r={3.5} fill="var(--brand)" stroke="var(--background)" strokeWidth={1} />
              ) : null}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
