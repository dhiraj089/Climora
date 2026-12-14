"use client"

import React from "react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import type { SeasonalTimelineSection } from "@/lib/environment/historical-timeline-types"

interface SeasonalMiniChartProps {
  section: SeasonalTimelineSection
}

function getNiceDomain(
  values: number[],
  chartType: SeasonalTimelineSection["chartType"]
): [number, number] {
  if (values.length === 0) return [0, 100]
  const minVal = Math.min(...values)
  const maxVal = Math.max(...values)

  if (chartType === "bar_blue") {
    const ceil = Math.max(50, Math.ceil((maxVal * 1.15) / 50) * 50)
    return [0, ceil]
  }
  const pad = Math.max(2, (maxVal - minVal) * 0.35)
  const lo = Math.max(0, Math.floor(minVal - pad))
  const hi = Math.ceil(maxVal + pad)
  return hi > lo ? [lo, hi] : [lo, lo + 5]
}

function SeasonalTooltip({
  active,
  payload,
  unit,
  chartTitle,
}: {
  active?: boolean
  payload?: Array<{
    value?: number | null
    payload?: {
      label: string
      value: number | null
      secondaryValue?: number | null
      secondaryLabel?: string
      isGap?: boolean
    }
  }>
  unit: string
  chartTitle: string
}) {
  if (!active || !payload || payload.length === 0) return null
  const pt = payload[0]?.payload
  if (!pt || pt.isGap || pt.value === null) return null

  return (
    <div className="rounded-xl border border-[#DCDDD0] bg-[#FAF9F3]/98 px-3 py-2 text-xs shadow-md backdrop-blur-xs">
      <div className="font-semibold text-[#28293D]">{pt.label}</div>
      <div className="mt-0.5 font-mono text-[12px] font-bold text-[#28293D]">
        {chartTitle.split("(")[0].trim()}:{" "}
        <span>
          {unit === "mm" ? Math.round(pt.value).toLocaleString("en-IN") : pt.value}{" "}
          {unit}
        </span>
      </div>
      {pt.secondaryValue !== null && pt.secondaryValue !== undefined && pt.secondaryLabel && (
        <div className="mt-0.5 text-[11px] text-[#666978]">
          {pt.secondaryLabel}: <span className="font-semibold">{pt.secondaryValue}</span>
        </div>
      )}
    </div>
  )
}

export function SeasonalMiniChart({ section }: SeasonalMiniChartProps) {
  const numericValues = section.points
    .map((p) => p.value)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v))

  const [yMin, yMax] = getNiceDomain(numericValues, section.chartType)

  if (numericValues.length === 0) {
    return (
      <div className="flex h-[84px] w-full items-center justify-center rounded-lg border border-dashed border-[#DCDDD0] bg-[#F5F3EA] text-[11px] text-[#7A7D8B]">
        Data unavailable for this period
      </div>
    )
  }

  if (section.chartType === "bar_blue") {
    return (
      <div className="h-[88px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={section.points}
            margin={{ top: 6, right: 6, left: -24, bottom: 0 }}
            barCategoryGap="28%"
          >
            <CartesianGrid stroke="#E6E4D9" strokeDasharray="2 2" vertical={false} />
            <XAxis
              dataKey="label"
              axisLine={{ stroke: "#DCD9CC" }}
              tickLine={false}
              tick={{ fill: "#6D707E", fontSize: 10 }}
              dy={2}
            />
            <YAxis
              domain={[yMin, yMax]}
              tickCount={4}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "#7A7D8B", fontSize: 10 }}
            />
            <Tooltip
              cursor={{ fill: "rgba(81, 143, 216, 0.08)" }}
              content={<SeasonalTooltip unit={section.chartUnit} chartTitle={section.chartTitle} />}
            />
            <Bar
              dataKey="value"
              fill="#6FA3DF"
              radius={[4, 4, 0, 0]}
              maxBarSize={30}
              isAnimationActive={true}
              animationDuration={450}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    )
  }

  const palette =
    section.chartType === "area_orange"
      ? { stroke: "#DF6A4B", fillTop: "#E88463", dotFill: "#DF6A4B", gradId: `grad-orange-${section.id}` }
      : section.chartType === "area_green"
      ? { stroke: "#5B9A5D", fillTop: "#89BA85", dotFill: "#5B9A5D", gradId: `grad-green-${section.id}` }
      : { stroke: "#9470D9", fillTop: "#B79CE6", dotFill: "#9470D9", gradId: `grad-lavender-${section.id}` }

  return (
    <div className="h-[88px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={section.points}
          margin={{ top: 8, right: 10, left: -24, bottom: 0 }}
        >
          <defs>
            <linearGradient id={palette.gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={palette.fillTop} stopOpacity={0.35} />
              <stop offset="95%" stopColor={palette.fillTop} stopOpacity={0.03} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#E6E4D9" strokeDasharray="2 2" vertical={false} />
          <XAxis
            dataKey="label"
            axisLine={{ stroke: "#DCD9CC" }}
            tickLine={false}
            tick={{ fill: "#6D707E", fontSize: 10 }}
            dy={2}
            interval={0}
          />
          <YAxis
            domain={[yMin, yMax]}
            tickCount={4}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#7A7D8B", fontSize: 10 }}
          />
          <Tooltip
            content={<SeasonalTooltip unit={section.chartUnit} chartTitle={section.chartTitle} />}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={palette.stroke}
            strokeWidth={2}
            fill={`url(#${palette.gradId})`}
            connectNulls={false}
            dot={(props: { cx?: number; cy?: number; payload?: { value: number | null; isGap?: boolean }; index?: number }) => {
              if (props.payload?.isGap || props.payload?.value === null || props.cx == null || props.cy == null) {
                return <g key={`empty-${props.index ?? 0}`} />
              }
              return (
                <circle
                  key={`dot-${props.index ?? 0}`}
                  cx={props.cx}
                  cy={props.cy}
                  r={3.5}
                  fill="#FAF9F3"
                  stroke={palette.dotFill}
                  strokeWidth={2}
                />
              )
            }}
            activeDot={{ r: 5, fill: palette.dotFill, stroke: "#FAF9F3", strokeWidth: 2 }}
            isAnimationActive={true}
            animationDuration={450}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
