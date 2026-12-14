"use client"

import React, { useState } from "react"
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LabelList,
} from "recharts"
import { BarChart3, ChevronRight, X, ExternalLink, Info } from "lucide-react"
import type {
  FiveYearPatternPoint,
  HeatMapPayload,
} from "@/lib/environment/heat-map-types"

interface FiveYearPatternCardProps {
  pattern: HeatMapPayload["selectedLocation"]["fiveYearPattern"]
  locationName: string
  onOpenClimateEcho: () => void
}

type DetailMetricKey =
  | "peakAirTempC"
  | "meanAirTempC"
  | "highHeatDays"
  | "lstDayMeanC"
  | "lstNightMeanC"
  | "ndvi"
  | "ndbi"
  | "ndwi"
  | "rainfallTotalMm"
  | "pm25Mean"
  | "pm10Mean"

const DETAIL_METRICS: Array<{
  key: DetailMetricKey
  label: string
  unit: string
  color: string
}> = [
  { key: "peakAirTempC", label: "Peak Air Temp", unit: "°C", color: "#C43C35" },
  { key: "meanAirTempC", label: "Mean Air Temp", unit: "°C", color: "#E47734" },
  { key: "highHeatDays", label: "High-Heat Days (≥40°C)", unit: "days", color: "#EC9658" },
  { key: "lstDayMeanC", label: "Daytime LST Proxy", unit: "°C", color: "#D9483B" },
  { key: "lstNightMeanC", label: "Nighttime LST Proxy", unit: "°C", color: "#8B5CF6" },
  { key: "ndvi", label: "Vegetation (NDVI)", unit: "index", color: "#52745D" },
  { key: "ndbi", label: "Built-up (NDBI)", unit: "index", color: "#A16207" },
  { key: "ndwi", label: "Water Index (NDWI)", unit: "index", color: "#4D9DB9" },
  { key: "rainfallTotalMm", label: "Annual Rainfall", unit: "mm", color: "#2563EB" },
  { key: "pm25Mean", label: "Mean PM2.5", unit: "μg/m³", color: "#9333EA" },
  { key: "pm10Mean", label: "Mean PM10", unit: "μg/m³", color: "#6D28D9" },
]

export function FiveYearPatternCard({
  pattern,
  locationName,
  onOpenClimateEcho,
}: FiveYearPatternCardProps) {
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [selectedMetric, setSelectedMetric] = useState<DetailMetricKey>("peakAirTempC")

  const isSynthetic = pattern.classification === "SYNTHETIC"
  const chartData = pattern.records.map((r) => ({
    year: String(r.year),
    peakTemp: r.peakAirTempC ?? 0,
    highHeatDays: r.highHeatDays ?? 0,
    raw: r,
  }))

  const activeMetricSpec =
    DETAIL_METRICS.find((m) => m.key === selectedMetric) ?? DETAIL_METRICS[0]

  const detailChartData = pattern.records.map((r) => ({
    year: String(r.year),
    value: r[selectedMetric],
  }))

  const hasDetailMetricValues = detailChartData.some(
    (d) => d.value !== null && d.value !== undefined
  )

  return (
    <>
      <section className="rounded-[14px] border border-[#E3DFD3] bg-[#FAF9F3] p-3 shadow-[0_2px_10px_-4px_rgba(38,39,57,0.08)]">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <BarChart3 size={15} className="text-[#52745D] shrink-0" />
            <h3 className="font-serif text-[14px] font-bold text-[#262739] truncate">
              5-Year Pattern{" "}
              <span className="font-sans text-[12px] font-normal text-[#6B6F80]">
                (2021–2025)
              </span>
            </h3>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide shrink-0 ${
                isSynthetic
                  ? "bg-[#FCEEE4] text-[#A84D1F] border border-[#F0CEB8]"
                  : pattern.classification === "REANALYSIS"
                  ? "bg-[#E7F1EC] text-[#2F6347] border border-[#C3DEC9]"
                  : "bg-[#ECEAE0] text-[#666A7A]"
              }`}
              title={pattern.sourceLabel}
            >
              {isSynthetic ? "Synthetic" : pattern.classification === "REANALYSIS" ? "ERA5" : "N/A"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDetailsOpen(true)}
            className="inline-flex items-center gap-0.5 rounded-md border border-[#DCD8CB] bg-[#F3F1E7] px-2 py-0.5 text-[11px] font-semibold text-[#3D405B] hover:bg-[#E9E6D9] transition-colors shrink-0 cursor-pointer"
          >
            <span>View Details</span>
            <ChevronRight size={12} />
          </button>
        </div>

        {/* Inline Legend Matching Reference */}
        <div className="flex items-center justify-center gap-4 text-[10px] text-[#5B5F70] mb-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex items-center">
              <span className="h-[2px] w-3 bg-[#C43C35]" />
              <span className="h-2 w-2 -ml-2 rounded-full border-2 border-[#C43C35] bg-white" />
            </span>
            <span>Peak Temp (°C)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[#F2A66E]" />
            <span>High-Heat Days (≥{pattern.highHeatThresholdC}°C)</span>
          </span>
        </div>

        {pattern.available && chartData.length > 0 ? (
          <div className="h-[136px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={chartData}
                margin={{ top: 8, right: 4, left: -4, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="#E8E4D8"
                  strokeDasharray="2 2"
                  vertical={false}
                />
                <XAxis
                  dataKey="year"
                  tick={{ fontSize: 10, fill: "#5B5F70" }}
                  axisLine={{ stroke: "#DEDAD0" }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="temp"
                  domain={["dataMin - 3", "dataMax + 3"]}
                  tickFormatter={(v) => String(Math.round(Number(v)))}
                  tick={{ fontSize: 10, fill: "#5B5F70" }}
                  axisLine={false}
                  tickLine={false}
                  width={34}
                />
                <YAxis
                  yAxisId="days"
                  orientation="right"
                  tick={{ fontSize: 10, fill: "#7A7E8F" }}
                  axisLine={false}
                  tickLine={false}
                  width={26}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FAF9F3",
                    borderColor: "#DCD7C9",
                    borderRadius: "10px",
                    fontSize: "11px",
                    color: "#262739",
                    boxShadow: "0 8px 20px -6px rgba(38,39,57,0.2)",
                  }}
                  formatter={(value: unknown, name: unknown) => {
                    const num = Number(value)
                    if (name === "peakTemp") return [`${num.toFixed(1)}°C`, "Peak Air Temp"]
                    return [`${num} days`, `Days ≥ ${pattern.highHeatThresholdC}°C`]
                  }}
                />
                <Bar
                  yAxisId="days"
                  dataKey="highHeatDays"
                  fill="#F2A66E"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                >
                  <LabelList
                    dataKey="highHeatDays"
                    position="insideTop"
                    fill="#542E15"
                    fontSize={10}
                    fontWeight={700}
                    offset={4}
                  />
                </Bar>
                <Line
                  yAxisId="temp"
                  type="monotone"
                  dataKey="peakTemp"
                  stroke="#C43C35"
                  strokeWidth={2}
                  dot={{ r: 3.5, fill: "#FFFFFF", stroke: "#C43C35", strokeWidth: 2 }}
                  activeDot={{ r: 5, fill: "#C43C35", stroke: "#FFFFFF", strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-[132px] items-center justify-center rounded-lg border border-dashed border-[#DAD5C7] bg-[#F3F1E7]/70 px-4 text-center text-[11px] text-[#666A7A]">
            {pattern.unavailableReason ?? "2021–2025 pattern unavailable for this location."}
          </div>
        )}

        <div className="mt-1 flex items-center justify-between gap-2 text-[9.5px] text-[#6E7282]">
          <span className="truncate">
            {isSynthetic
              ? "Synthetic 2021–2025 demo archive (not verified climate trend)."
              : "ECMWF ERA5 2021–2025 reanalysis · Threshold days ≠ official IMD heatwaves."}
          </span>
        </div>
      </section>

      {/* ── VIEW DETAILS MODAL (Multi-Variable 2021–2025 Explorer + Climate Echo Link) ── */}
      {detailsOpen && (
        <div
          className="fixed inset-0 z-[9998] flex items-center justify-center bg-[#262739]/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="5-Year Historical Pattern Details"
          onClick={() => setDetailsOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-[#DCD7C9] bg-[#FAF9F3] p-5 text-[#262739] shadow-2xl max-h-[88vh] overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E1D5] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#52745D]">
                    2021–2025 Multi-Variable Explorer
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      isSynthetic
                        ? "bg-[#FCEEE4] text-[#A84D1F]"
                        : "bg-[#E7F1EC] text-[#2F6347]"
                    }`}
                  >
                    {pattern.classification}
                  </span>
                </div>
                <h3 className="mt-1 font-serif text-xl font-bold">
                  {locationName} — Five-Year Pattern (2021–2025)
                </h3>
                <p className="text-xs text-[#646879] mt-0.5">{pattern.sourceLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsOpen(false)}
                className="rounded-lg border border-[#DCD8CB] p-1.5 text-[#5C6070] hover:bg-[#EFECE1] cursor-pointer"
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            {/* Metric Selector Pills */}
            <div className="flex flex-wrap gap-1.5">
              {DETAIL_METRICS.map((m) => {
                const active = m.key === selectedMetric
                const available = pattern.records.some(
                  (r: FiveYearPatternPoint) => r[m.key] !== null
                )
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setSelectedMetric(m.key)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                      active
                        ? "border-[#52745D] bg-[#52745D] text-white"
                        : available
                        ? "border-[#DCD8CB] bg-white text-[#3D405B] hover:bg-[#F3F1E7]"
                        : "border-[#E6E2D6] bg-[#F3F1E7]/60 text-[#9CA3AF]"
                    }`}
                  >
                    {m.label}
                  </button>
                )
              })}
            </div>

            {/* Detail Chart */}
            <div className="rounded-xl border border-[#E5E1D5] bg-white/75 p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#262739]">
                  {activeMetricSpec.label} ({activeMetricSpec.unit})
                </span>
                <span className="text-[11px] text-[#646879]">Annual Summary 2021–2025</span>
              </div>
              {hasDetailMetricValues ? (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={detailChartData}
                      margin={{ top: 12, right: 16, left: -8, bottom: 4 }}
                    >
                      <CartesianGrid stroke="#EAE6D9" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="year" tick={{ fontSize: 11, fill: "#4B4F62" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#4B4F62" }} />
                      <Tooltip
                        formatter={(val: unknown) => [
                          `${val} ${activeMetricSpec.unit}`,
                          activeMetricSpec.label,
                        ]}
                      />
                      <Bar
                        dataKey="value"
                        fill={activeMetricSpec.color}
                        fillOpacity={0.78}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={44}
                      />
                      <Line
                        type="monotone"
                        dataKey="value"
                        stroke={activeMetricSpec.color}
                        strokeWidth={2}
                        dot={{ r: 4, fill: "#fff", stroke: activeMetricSpec.color, strokeWidth: 2 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-44 flex items-center justify-center text-xs text-[#6B6F80] text-center px-6">
                  {activeMetricSpec.label} is not available in ECMWF ERA5 reanalysis for non-archive cities.
                  Select one of the 20 archive cities (e.g., Delhi, Mumbai, Thane, Jaipur) in Synthetic Demo Mode to inspect simulated satellite indices and particulate proxies.
                </div>
              )}
            </div>

            {/* Scientific Disclosure */}
            <div className="flex items-start gap-2 rounded-xl border border-[#E5DEC9] bg-[#F3F1E7] p-3 text-[11px] text-[#4C5063]">
              <Info size={15} className="text-[#52745D] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>{pattern.thresholdDisclaimer}</p>
                {isSynthetic && (
                  <p className="font-semibold text-[#9B481F]">
                    SYNTHETIC ARCHIVE NOTICE: Local 2021–2025 archive values are simulated development fixtures and do NOT establish actual real-world climate change trends.
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDetailsOpen(false)}
                className="rounded-lg border border-[#DCD8CB] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#3D405B] hover:bg-[#F3F1E7] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setDetailsOpen(false)
                  onOpenClimateEcho()
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#52745D] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#43614D] transition-colors cursor-pointer"
              >
                <span>Open Full Timeline in Climate Echo</span>
                <ExternalLink size={13} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
