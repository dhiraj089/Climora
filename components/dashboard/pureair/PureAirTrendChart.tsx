"use client"

import React, { useMemo, useState } from "react"
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { Info, TrendingUp } from "lucide-react"
import type { AirQualityMetrics } from "@/lib/environment/types"
import {
  formatIstTimeLabel,
  getUsAqiVisuals,
  type PollutantKey,
} from "@/lib/environment/pureair-utils"

export type TrendMetric = "usAqi" | PollutantKey

const METRIC_LABELS: Record<TrendMetric, { label: string; unit: string }> = {
  usAqi: { label: "AQI", unit: "US AQI" },
  pm25: { label: "PM2.5", unit: "μg/m³" },
  pm10: { label: "PM10", unit: "μg/m³" },
  nitrogenDioxide: { label: "NO₂", unit: "μg/m³" },
  ozone: { label: "O₃", unit: "μg/m³" },
  carbonMonoxide: { label: "CO", unit: "μg/m³" },
  sulphurDioxide: { label: "SO₂", unit: "μg/m³" },
}

interface Props {
  title?: string
  historyPoints: AirQualityMetrics[]
  forecastPoints?: AirQualityMetrics[]
  current: AirQualityMetrics | null
  showMetricSelector?: boolean
  includeForecastSegment?: boolean
  onInfoClick?: () => void
  height?: number
}

export function PureAirTrendChart({
  title = "24-Hour AQI Trend",
  historyPoints,
  forecastPoints = [],
  current,
  showMetricSelector = true,
  includeForecastSegment = false,
  onInfoClick,
  height = 175,
}: Props) {
  const [metric, setMetric] = useState<TrendMetric>("usAqi")

  const chartData = useMemo(() => {
    const getVal = (pt: AirQualityMetrics): number | null => {
      const v = pt[metric]
      return typeof v === "number" && Number.isFinite(v) ? v : null
    }

    const hist = historyPoints.slice(-24).map((pt) => ({
      time: pt.time,
      label: formatIstTimeLabel(pt.time),
      histValue: getVal(pt),
      forecastValue: null as number | null,
      kind: "MODEL_ESTIMATED" as const,
    }))

    if (!includeForecastSegment) {
      // Append current point if not already represented at the tail
      if (current) {
        const curVal = getVal(current)
        if (curVal !== null) {
          const last = hist[hist.length - 1]
          if (!last || last.time !== current.time) {
            hist.push({
              time: current.time,
              label: "Now",
              histValue: curVal,
              forecastValue: null,
              kind: "MODEL_ESTIMATED",
            })
          }
        }
      }
      return hist
    }

    const fc = forecastPoints.slice(0, 48).map((pt, idx) => ({
      time: pt.time,
      label: formatIstTimeLabel(pt.time),
      histValue: idx === 0 && hist.length ? hist[hist.length - 1].histValue : null,
      forecastValue: getVal(pt),
      kind: "FORECAST" as const,
    }))

    return [...hist, ...fc]
  }, [historyPoints, forecastPoints, current, metric, includeForecastSegment])

  const latestPoint = useMemo(() => {
    for (let i = chartData.length - 1; i >= 0; i--) {
      const v = chartData[i].histValue
      if (v !== null) return { ...chartData[i], value: v }
    }
    return null
  }, [chartData])

  const currentAqi = current?.usAqi ?? null
  const visuals = getUsAqiVisuals(currentAqi)
  const strokeColor = metric === "usAqi" ? visuals.color : "#C94D43"
  const gradId = `pureair-grad-${metric}-${includeForecastSegment ? "fc" : "hist"}`

  return (
    <div className="rounded-2xl border border-[#DDDCD1] bg-[#FCFAF4] p-4 shadow-[0_2px_10px_rgba(41,45,54,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <TrendingUp size={16} className="text-[#718365] shrink-0" />
          <h3 className="font-serif text-[15px] sm:text-base font-bold text-[#292D36]">{title}</h3>
          {onInfoClick && (
            <button
              type="button"
              onClick={onInfoClick}
              aria-label="Trend data provenance and details"
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#62685F] hover:bg-[#F4F1E8] hover:text-[#292D36] transition-colors cursor-pointer"
            >
              <Info size={13} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {latestPoint && (
            <span
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold text-white shadow-xs"
              style={{ backgroundColor: strokeColor }}
            >
              {latestPoint.value} · Now
            </span>
          )}
        </div>
      </div>

      {showMetricSelector && (
        <div className="flex items-center gap-1 overflow-x-auto pb-2 mb-1 no-scrollbar">
          {(Object.keys(METRIC_LABELS) as TrendMetric[]).map((m) => {
            const active = metric === m
            return (
              <button
                key={m}
                type="button"
                onClick={() => setMetric(m)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-[#718365] text-white shadow-2xs"
                    : "bg-[#F4F1E8] text-[#414640] border border-[#E5E3D8] hover:bg-[#EAE5D7]"
                }`}
              >
                {METRIC_LABELS[m].label}
              </button>
            )
          })}
        </div>
      )}

      {chartData.length === 0 ? (
        <div
          className="flex items-center justify-center text-xs text-[#62685F] bg-[#F4F1E8]/70 rounded-xl"
          style={{ height }}
        >
          Hourly trend data unavailable for this location.
        </div>
      ) : (
        <div style={{ width: "100%", height }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 12, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.22} />
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E0D5" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: "#62685F" }}
                tickLine={false}
                axisLine={{ stroke: "#D8DACF" }}
                minTickGap={26}
              />
              <YAxis
                tick={{ fontSize: 10, fill: "#62685F" }}
                tickLine={false}
                axisLine={false}
                domain={metric === "usAqi" ? [0, (dataMax: number) => Math.max(200, Math.ceil(dataMax / 50) * 50)] : [0, "auto"]}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#FCFAF4",
                  border: "1px solid #DDDCD1",
                  borderRadius: "10px",
                  fontSize: "12px",
                  color: "#292D36",
                  boxShadow: "0 4px 16px rgba(41,45,54,0.1)",
                }}
                formatter={(val, name) => {
                  const label = name === "forecastValue" ? `${METRIC_LABELS[metric].label} (Forecast)` : `${METRIC_LABELS[metric].label} (Model Est.)`
                  return [`${val ?? "—"} ${METRIC_LABELS[metric].unit}`, label]
                }}
                labelFormatter={(label) => `Time: ${label} IST`}
              />
              <Area
                type="linear"
                dataKey="histValue"
                stroke={strokeColor}
                strokeWidth={2}
                fill={`url(#${gradId})`}
                connectNulls={false}
                isAnimationActive={false}
              />
              {includeForecastSegment && (
                <Area
                  type="linear"
                  dataKey="forecastValue"
                  stroke="#718365"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  fill="none"
                  connectNulls={false}
                  isAnimationActive={false}
                />
              )}
              {latestPoint && (
                <ReferenceDot
                  x={latestPoint.label}
                  y={latestPoint.value}
                  r={4.5}
                  fill={strokeColor}
                  stroke="#FCFAF4"
                  strokeWidth={2}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-2 flex items-center justify-between text-[10px] text-[#6C757D]">
        <span>
          {includeForecastSegment
            ? "Solid: CAMS model estimate · Dashed: 48h forecast"
            : "Preceding 24h · Copernicus CAMS model estimate (IST)"}
        </span>
        <span>{METRIC_LABELS[metric].unit}</span>
      </div>
    </div>
  )
}
