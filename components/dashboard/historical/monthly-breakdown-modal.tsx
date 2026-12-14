"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  ArrowDownUp,
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  Grid3X3,
  Info,
  Lightbulb,
  Table2,
  TrendingUp,
  X,
} from "lucide-react"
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
import {
  HISTORICAL_ARCHIVE_YEARS,
  MONTHLY_METRICS_CATALOG,
  type HistoricalArchiveYear,
  type HistoricalDailySlicePayload,
  type HistoricalMonthlyRow,
  type HistoricalTimelinePayload,
  type MonthlyMetricDefinition,
  type MonthlyMetricKey,
  type SupportingDayRecord,
} from "@/lib/environment/historical-timeline-types"

interface MonthlyBreakdownModalProps {
  isOpen: boolean
  payload: HistoricalTimelinePayload
  initialTab?: BreakdownTab
  onSelectYear: (year: HistoricalArchiveYear) => void
  onClose: () => void
}

export type BreakdownTab = "table" | "trend" | "matrix" | "daily" | "insights"

function formatMetricValue(val: number | null | undefined, metric: MonthlyMetricDefinition): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—"
  if (metric.key === "rainfallTotalMm") return Math.round(val).toLocaleString("en-IN")
  return val.toFixed(metric.decimals)
}

function getHeatmapCellStyle(
  val: number | null,
  minVal: number,
  maxVal: number,
  palette: MonthlyMetricDefinition["palette"]
): { bg: string; text: string } {
  if (val === null || !Number.isFinite(val)) {
    return { bg: "#F1EFE6", text: "#9A9DA8" }
  }
  const t = maxVal > minVal ? Math.max(0, Math.min(1, (val - minVal) / (maxVal - minVal))) : 0.5

  if (palette === "rain" || palette === "water") {
    const alpha = 0.1 + t * 0.72
    return {
      bg: `rgba(81, 143, 216, ${alpha.toFixed(2)})`,
      text: t > 0.62 ? "#FFFFFF" : "#1E3A5F",
    }
  }
  if (palette === "veg") {
    const alpha = 0.12 + t * 0.72
    return {
      bg: `rgba(100, 139, 72, ${alpha.toFixed(2)})`,
      text: t > 0.65 ? "#FFFFFF" : "#253D1B",
    }
  }
  if (palette === "air") {
    const alpha = 0.12 + t * 0.7
    return {
      bg: `rgba(77, 107, 92, ${alpha.toFixed(2)})`,
      text: t > 0.62 ? "#FFFFFF" : "#1F362C",
    }
  }
  if (palette === "built") {
    const alpha = 0.12 + t * 0.68
    return {
      bg: `rgba(154, 107, 76, ${alpha.toFixed(2)})`,
      text: t > 0.62 ? "#FFFFFF" : "#442C1D",
    }
  }
  if (palette === "heat") {
    const alpha = 0.12 + t * 0.74
    return {
      bg: `rgba(222, 121, 53, ${alpha.toFixed(2)})`,
      text: t > 0.62 ? "#FFFFFF" : "#5C2A0C",
    }
  }
  const alpha = 0.1 + t * 0.6
  return {
    bg: `rgba(106, 124, 144, ${alpha.toFixed(2)})`,
    text: t > 0.65 ? "#FFFFFF" : "#28293D",
  }
}

export function MonthlyBreakdownModal({
  isOpen,
  payload,
  initialTab,
  onSelectYear,
  onClose,
}: MonthlyBreakdownModalProps) {
  const [activeTab, setActiveTab] = useState<BreakdownTab>(initialTab ?? "table")
  const [expandedMonth, setExpandedMonth] = useState<number | null>(null)
  const [selectedMetricKey, setSelectedMetricKey] = useState<MonthlyMetricKey>("airTempPeakC")
  const [dailyMonth, setDailyMonth] = useState<number>(5)
  const [dailySlice, setDailySlice] = useState<HistoricalDailySlicePayload | null>(null)
  const [dailyLoading, setDailyLoading] = useState(false)
  const [dailyError, setDailyError] = useState<string | null>(null)
  const [dailySortKey, setDailySortKey] = useState<keyof SupportingDayRecord>("date")
  const [dailySortAsc, setDailySortAsc] = useState(true)
  const [dailyFilterText, setDailyFilterText] = useState("")

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab)
    }
  }, [isOpen, initialTab])

  const selectedMetric = useMemo(
    () =>
      MONTHLY_METRICS_CATALOG.find((m) => m.key === selectedMetricKey) ??
      MONTHLY_METRICS_CATALOG[0],
    [selectedMetricKey]
  )

  // Build query params matching current location
  const buildLocationQuery = () => {
    const sp = new URLSearchParams()
    if (payload.location.historicalCityId) {
      sp.set("cityId", payload.location.historicalCityId)
    } else {
      sp.set("lat", String(payload.location.latitude))
      sp.set("lon", String(payload.location.longitude))
      sp.set("name", payload.location.cityName)
      if (payload.location.stateName) sp.set("state", payload.location.stateName)
    }
    return sp
  }

  // Fetch bounded daily records only when Daily Explorer tab is active
  useEffect(() => {
    if (!isOpen || activeTab !== "daily") return
    const controller = new AbortController()
    let cancelled = false

    async function loadDaily() {
      setDailyLoading(true)
      setDailyError(null)
      try {
        const sp = buildLocationQuery()
        sp.set("mode", "daily")
        sp.set("year", String(payload.selectedYear))
        sp.set("month", String(dailyMonth))
        const res = await fetch(`/api/environment/historical-timeline?${sp.toString()}`, {
          signal: controller.signal,
        })
        const json = await res.json()
        if (cancelled) return
        if (!res.ok || !json?.ok) {
          setDailyError(json?.error?.message ?? "Could not load daily weather records.")
          setDailySlice(null)
        } else {
          setDailySlice(json as HistoricalDailySlicePayload)
        }
      } catch (err) {
        if (!cancelled && !(err instanceof DOMException && err.name === "AbortError")) {
          setDailyError("Failed to retrieve daily records for the selected month.")
          setDailySlice(null)
        }
      } finally {
        if (!cancelled) setDailyLoading(false)
      }
    }

    loadDaily()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [isOpen, activeTab, payload.selectedYear, payload.location.locationId, dailyMonth])

  const sortedFilteredDays = useMemo(() => {
    const rows = dailySlice?.records ?? []
    const q = dailyFilterText.trim().toLowerCase()
    const filtered = q ? rows.filter((r) => r.date.toLowerCase().includes(q)) : rows
    return [...filtered].sort((a, b) => {
      const av = a[dailySortKey]
      const bv = b[dailySortKey]
      if (av === null && bv === null) return 0
      if (av === null) return 1
      if (bv === null) return -1
      if (typeof av === "string" && typeof bv === "string") {
        return dailySortAsc ? av.localeCompare(bv) : bv.localeCompare(av)
      }
      return dailySortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av)
    })
  }, [dailySlice, dailyFilterText, dailySortKey, dailySortAsc])

  // 5-year matrix stats for selected metric
  const matrixData = useMemo(() => {
    const lookup = new Map<string, HistoricalMonthlyRow>()
    const vals: number[] = []
    for (const row of payload.fiveYearMatrix) {
      lookup.set(`${row.year}-${row.month}`, row)
      const v = row[selectedMetricKey]
      if (typeof v === "number" && Number.isFinite(v)) vals.push(v)
    }
    return {
      lookup,
      minVal: vals.length > 0 ? Math.min(...vals) : 0,
      maxVal: vals.length > 0 ? Math.max(...vals) : 1,
      availableCount: vals.length,
    }
  }, [payload.fiveYearMatrix, selectedMetricKey])

  if (!isOpen) return null

  const triggerExport = (scope: "year_monthly" | "five_year_monthly" | "month_daily" | "year_daily") => {
    const sp = buildLocationQuery()
    sp.set("mode", "export")
    sp.set("scope", scope)
    sp.set("year", String(payload.selectedYear))
    if (scope === "month_daily") sp.set("month", String(dailyMonth))
    window.location.href = `/api/environment/historical-timeline?${sp.toString()}`
  }

  const toggleSort = (key: keyof SupportingDayRecord) => {
    if (dailySortKey === key) {
      setDailySortAsc(!dailySortAsc)
    } else {
      setDailySortKey(key)
      setDailySortAsc(key === "date")
    }
  }

  const trendChartData = payload.monthlyRecordsForYear.map((m) => ({
    month: m.monthShort,
    monthName: m.monthName,
    value: m[selectedMetricKey],
  }))

  return (
    <div
      className="fixed inset-0 z-[9997] flex items-center justify-center bg-[#28293D]/45 backdrop-blur-[2px] p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Climate Echo Monthly Breakdown"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#DCDAD0] bg-[#F3F1E7] text-[#28293D] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2DFD3] bg-[#FAF9F3] px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#4D6B5C]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#3C5649]">
                {payload.location.displayName}
              </span>
              <span className="inline-flex items-center rounded-full border border-[#DCDAD0] bg-[#F3F1E7] px-2.5 py-0.5 text-[10px] font-semibold text-[#585C6E]">
                {payload.provenance.badgeLabel}
              </span>
            </div>
            <h2 className="mt-1 font-serif text-xl sm:text-2xl font-bold text-[#28293D]">
              Climate Echo Monthly Breakdown &amp; Environmental Explorer ({payload.selectedYear})
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {/* Compact Year Switcher inside modal */}
            <div className="hidden sm:flex items-center rounded-full border border-[#DCDAD0] bg-[#F3F1E7] p-0.5">
              {HISTORICAL_ARCHIVE_YEARS.map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => onSelectYear(y)}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    y === payload.selectedYear
                      ? "bg-[#4D6B5C] text-white"
                      : "text-[#4D5061] hover:bg-[#E8E5DA]"
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-[#6B6F80] hover:bg-[#ECEAE0] hover:text-[#28293D] transition-colors cursor-pointer"
              aria-label="Close monthly breakdown"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* View Tabs + CSV Export Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DFD3] bg-[#FAF9F3]/80 px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "table", label: "Monthly Table (12)", icon: <Table2 size={14} /> },
              { id: "trend", label: "Monthly Trend", icon: <TrendingUp size={14} /> },
              { id: "matrix", label: "5-Year Matrix (60)", icon: <Grid3X3 size={14} /> },
              { id: "daily", label: "Daily Explorer", icon: <Calendar size={14} /> },
              { id: "insights", label: "Archive Insights", icon: <Lightbulb size={14} /> },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as BreakdownTab)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === t.id
                    ? "bg-[#4D6B5C] text-white shadow-xs"
                    : "bg-[#EFECE2] text-[#4E5263] hover:bg-[#E5E2D6]"
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => triggerExport("year_monthly")}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#CFCDBB] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#28293D] hover:bg-[#F3F1E7] transition-colors cursor-pointer"
              title={`Download ${payload.selectedYear} 12-month CSV with provenance metadata`}
            >
              <Download size={12} className="text-[#4D6B5C]" />
              <span>{payload.selectedYear} CSV</span>
            </button>
            <button
              type="button"
              onClick={() => triggerExport("five_year_monthly")}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#CFCDBB] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#28293D] hover:bg-[#F3F1E7] transition-colors cursor-pointer"
              title="Download full 2021–2025 60-month archive CSV"
            >
              <Download size={12} className="text-[#4D6B5C]" />
              <span>5-Year CSV</span>
            </button>
            <button
              type="button"
              onClick={() => triggerExport(activeTab === "daily" ? "month_daily" : "year_daily")}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#CFCDBB] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#28293D] hover:bg-[#F3F1E7] transition-colors cursor-pointer"
              title="Download daily weather CSV with provenance metadata"
            >
              <Download size={12} className="text-[#DE7935]" />
              <span>{activeTab === "daily" ? "Month Daily CSV" : `${payload.selectedYear} Daily CSV`}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar">
          {/* Metric Selector Strip (for Trend & Matrix tabs) */}
          {(activeTab === "trend" || activeTab === "matrix") && (
            <div className="rounded-xl border border-[#E2DFD4] bg-[#FAF9F3] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#28293D] flex items-center gap-1.5">
                  <BarChart3 size={14} className="text-[#4D6B5C]" />
                  Environmental Variable Selector
                </span>
                <span className="text-[11px] text-[#6E7282]">
                  Selected: <strong className="text-[#28293D]">{selectedMetric.label}</strong> (
                  {selectedMetric.unit})
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MONTHLY_METRICS_CATALOG.map((m) => {
                  const active = m.key === selectedMetricKey
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setSelectedMetricKey(m.key)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? "border-[#4D6B5C] bg-[#4D6B5C] text-white"
                          : "border-[#DFDDD2] bg-white text-[#4A4E60] hover:bg-[#F3F1E7]"
                      }`}
                    >
                      {m.shortLabel}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* TAB 1: MONTHLY TABLE (12 MONTHS) */}
          {activeTab === "table" && (
            <div className="rounded-xl border border-[#E2DFD4] bg-[#FAF9F3] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E3D9] px-4 py-3">
                <div>
                  <h3 className="font-serif text-base font-bold text-[#28293D]">
                    {payload.selectedYear} Monthly Archive — {payload.location.cityName}
                  </h3>
                  <p className="text-[11px] text-[#6E7282]">
                    Click any month row to inspect its daily weather records. Unavailable metrics
                    display “—” rather than zero.
                  </p>
                </div>
                <span className="text-[11px] font-medium text-[#4D6B5C]">
                  {payload.monthlyRecordsForYear.length} / 12 months available
                </span>
              </div>

              {/* Mobile: Expandable Monthly Cards */}
              <div className="md:hidden p-3 space-y-2">
                {payload.monthlyRecordsForYear.map((m) => {
                  const isExpanded = expandedMonth === m.month
                  const metrics = [
                    { label: "Peak Max Temp", val: m.airTempPeakC !== null ? `${m.airTempPeakC.toFixed(1)} °C` : "—" },
                    { label: "Max Mean Temp", val: m.airTempMaxMeanC !== null ? `${m.airTempMaxMeanC.toFixed(1)} °C` : "—" },
                    { label: "Min Mean Temp", val: m.airTempMinMeanC !== null ? `${m.airTempMinMeanC.toFixed(1)} °C` : "—" },
                    { label: "Mean Temp", val: m.airTempMeanC !== null ? `${m.airTempMeanC.toFixed(1)} °C` : "—" },
                    { label: "Rainfall", val: m.rainfallTotalMm !== null ? `${Math.round(m.rainfallTotalMm).toLocaleString("en-IN")} mm` : "—" },
                    { label: "Humidity", val: m.humidityMeanPct !== null ? `${m.humidityMeanPct.toFixed(0)}%` : "—" },
                    { label: "Wind Speed", val: m.windSpeedMeanKmh !== null ? `${m.windSpeedMeanKmh.toFixed(1)} km/h` : "—" },
                    { label: "Solar Rad.", val: m.solarRadiationMeanMj !== null ? `${m.solarRadiationMeanMj.toFixed(1)} MJ/m²` : "—" },
                    { label: "Cloud Cover", val: m.cloudCoverMeanPct !== null ? `${m.cloudCoverMeanPct.toFixed(0)}%` : "—" },
                    { label: "Day LST Proxy", val: m.lstDayMeanC !== null ? `${m.lstDayMeanC.toFixed(1)} °C` : "—" },
                    { label: "Night LST Proxy", val: m.lstNightMeanC !== null ? `${m.lstNightMeanC.toFixed(1)} °C` : "—" },
                    { label: "NDVI Proxy", val: m.ndvi !== null ? m.ndvi.toFixed(3) : "—" },
                    { label: "NDBI Proxy", val: m.ndbi !== null ? m.ndbi.toFixed(3) : "—" },
                    { label: "NDWI Proxy", val: m.ndwi !== null ? m.ndwi.toFixed(3) : "—" },
                    { label: "PM2.5", val: m.pm25MeanUgM3 !== null ? `${m.pm25MeanUgM3.toFixed(1)} µg/m³` : "—" },
                    { label: "PM10", val: m.pm10MeanUgM3 !== null ? `${m.pm10MeanUgM3.toFixed(1)} µg/m³` : "—" },
                    { label: "Particulate AQI*", val: m.particulateAqiEst !== null ? String(m.particulateAqiEst) : "—" },
                  ]
                  return (
                    <div
                      key={m.monthStart}
                      className="rounded-xl border border-[#E2DFD4] bg-white/85 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedMonth(isExpanded ? null : m.month)}
                        aria-expanded={isExpanded}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold text-[#28293D]">{m.monthName}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#5F6374] tabular-nums">
                            <span className="text-[#DE7935] font-semibold">
                              {m.airTempPeakC !== null ? `${m.airTempPeakC.toFixed(1)}°C` : "—"}
                            </span>
                            <span>·</span>
                            <span className="text-[#518FD8] font-semibold">
                              {m.rainfallTotalMm !== null ? `${Math.round(m.rainfallTotalMm)} mm` : "—"}
                            </span>
                            {m.particulateAqiEst !== null && (
                              <>
                                <span>·</span>
                                <span className="text-[#4D6B5C] font-semibold">
                                  AQI* {m.particulateAqiEst}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F3F1E7] text-[#4D6B5C]">
                          {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </span>
                      </button>

                      {isExpanded && (
                        <div className="border-t border-[#ECEAE0] bg-[#FAF9F3]/80 px-3.5 py-3 space-y-2.5">
                          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                            {metrics.map((item) => (
                              <div key={item.label} className="flex items-center justify-between gap-1 border-b border-[#EFECE2] pb-1">
                                <span className="text-[#6E7282] truncate">{item.label}</span>
                                <span className="font-mono font-semibold text-[#28293D] tabular-nums shrink-0">{item.val}</span>
                              </div>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setDailyMonth(m.month)
                              setActiveTab("daily")
                            }}
                            className="w-full rounded-lg bg-[#4D6B5C] py-2 text-[11.5px] font-semibold text-white hover:bg-[#3F594C] transition-colors cursor-pointer"
                          >
                            Inspect Daily Records for {m.monthName} →
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {/* Desktop: Full 16-column Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-[#E5E3D9] bg-[#F3F1E7] text-[10px] font-bold uppercase tracking-wider text-[#5F6374]">
                      <th className="px-3 py-2.5 sticky left-0 bg-[#F3F1E7]">Month</th>
                      <th className="px-2.5 py-2.5 text-right">Peak °C</th>
                      <th className="px-2.5 py-2.5 text-right">Mean °C</th>
                      <th className="px-2.5 py-2.5 text-right">Rain mm</th>
                      <th className="px-2.5 py-2.5 text-right">RH %</th>
                      <th className="px-2.5 py-2.5 text-right">Wind km/h</th>
                      <th className="px-2.5 py-2.5 text-right">Solar MJ</th>
                      <th className="px-2.5 py-2.5 text-right">Cloud %</th>
                      <th className="px-2.5 py-2.5 text-right">Day LST</th>
                      <th className="px-2.5 py-2.5 text-right">Night LST</th>
                      <th className="px-2.5 py-2.5 text-right">NDVI</th>
                      <th className="px-2.5 py-2.5 text-right">NDBI</th>
                      <th className="px-2.5 py-2.5 text-right">NDWI</th>
                      <th className="px-2.5 py-2.5 text-right">PM2.5</th>
                      <th className="px-2.5 py-2.5 text-right">PM10</th>
                      <th className="px-2.5 py-2.5 text-right">Est. AQI*</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE0] bg-white/75">
                    {payload.monthlyRecordsForYear.map((m) => (
                      <tr
                        key={m.monthStart}
                        onClick={() => {
                          setDailyMonth(m.month)
                          setActiveTab("daily")
                        }}
                        className="hover:bg-[#EEF3EB]/75 transition-colors cursor-pointer"
                        title={`Inspect daily weather records for ${m.monthName} ${m.year}`}
                      >
                        <td className="px-3 py-2.5 font-semibold text-[#28293D] sticky left-0 bg-[#FAF9F3]/95">
                          {m.monthName}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono font-semibold text-[#DE7935]">
                          {m.airTempPeakC !== null ? m.airTempPeakC.toFixed(1) : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono">
                          {m.airTempMeanC !== null ? m.airTempMeanC.toFixed(1) : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono font-semibold text-[#518FD8]">
                          {m.rainfallTotalMm !== null ? Math.round(m.rainfallTotalMm).toLocaleString("en-IN") : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono">
                          {m.humidityMeanPct !== null ? m.humidityMeanPct.toFixed(0) : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono">
                          {m.windSpeedMeanKmh !== null ? m.windSpeedMeanKmh.toFixed(1) : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono">
                          {m.solarRadiationMeanMj !== null ? m.solarRadiationMeanMj.toFixed(1) : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono">
                          {m.cloudCoverMeanPct !== null ? m.cloudCoverMeanPct.toFixed(0) : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono text-[#C85A32]">
                          {m.lstDayMeanC !== null ? m.lstDayMeanC.toFixed(1) : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono text-[#7C5FB8]">
                          {m.lstNightMeanC !== null ? m.lstNightMeanC.toFixed(1) : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono font-semibold text-[#648B48]">
                          {m.ndvi !== null ? m.ndvi.toFixed(3) : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono text-[#8B6246]">
                          {m.ndbi !== null ? m.ndbi.toFixed(3) : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono text-[#3B82A6]">
                          {m.ndwi !== null ? m.ndwi.toFixed(3) : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono">
                          {m.pm25MeanUgM3 !== null ? m.pm25MeanUgM3.toFixed(1) : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono">
                          {m.pm10MeanUgM3 !== null ? m.pm10MeanUgM3.toFixed(1) : "—"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono font-semibold text-[#4D6B5C]">
                          {m.particulateAqiEst !== null ? m.particulateAqiEst : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: MONTHLY TREND CHART */}
          {activeTab === "trend" && (
            <div className="rounded-xl border border-[#E2DFD4] bg-[#FAF9F3] p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#28293D]">
                    {selectedMetric.label} ({selectedMetric.unit}) — {payload.selectedYear}
                  </h3>
                  <p className="text-xs text-[#6E7282]">
                    12-month progression for {payload.location.displayName} ·{" "}
                    {payload.provenance.badgeLabel}
                  </p>
                </div>
              </div>

              {trendChartData.every((d) => d.value === null) ? (
                <div className="flex h-[280px] items-center justify-center rounded-xl border border-dashed border-[#D5D2C5] bg-white/60 text-sm text-[#6E7282] px-4 text-center">
                  {selectedMetric.label} is unavailable for {payload.location.cityName} under{" "}
                  {payload.provenance.shortLabel}. No synthetic values are substituted.
                </div>
              ) : (
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    {selectedMetric.key === "rainfallTotalMm" ? (
                      <BarChart data={trendChartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                        <CartesianGrid stroke="#E5E3D9" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="month" tick={{ fill: "#5F6374", fontSize: 11 }} />
                        <YAxis tick={{ fill: "#5F6374", fontSize: 11 }} />
                        <Tooltip
                          formatter={(val: unknown) => [
                            `${typeof val === "number" ? Math.round(val).toLocaleString("en-IN") : "—"} ${selectedMetric.unit}`,
                            selectedMetric.label,
                          ]}
                          contentStyle={{
                            backgroundColor: "#FAF9F3",
                            borderColor: "#DCDAD0",
                            borderRadius: "12px",
                            fontSize: "12px",
                          }}
                        />
                        <Bar dataKey="value" fill={selectedMetric.color} radius={[6, 6, 0, 0]} />
                      </BarChart>
                    ) : (
                      <AreaChart data={trendChartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                        <defs>
                          <linearGradient id="modalTrendGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={selectedMetric.color} stopOpacity={0.35} />
                            <stop offset="95%" stopColor={selectedMetric.color} stopOpacity={0.03} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="#E5E3D9" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="month" tick={{ fill: "#5F6374", fontSize: 11 }} />
                        <YAxis tick={{ fill: "#5F6374", fontSize: 11 }} domain={["auto", "auto"]} />
                        <Tooltip
                          formatter={(val: unknown) => [
                            `${typeof val === "number" ? val.toFixed(selectedMetric.decimals) : "—"} ${selectedMetric.unit}`,
                            selectedMetric.label,
                          ]}
                          contentStyle={{
                            backgroundColor: "#FAF9F3",
                            borderColor: "#DCDAD0",
                            borderRadius: "12px",
                            fontSize: "12px",
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="value"
                          stroke={selectedMetric.color}
                          strokeWidth={2.5}
                          fill="url(#modalTrendGrad)"
                          dot={{ r: 4, fill: "#FAF9F3", stroke: selectedMetric.color, strokeWidth: 2 }}
                          activeDot={{ r: 6, fill: selectedMetric.color }}
                        />
                      </AreaChart>
                    )}
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: FIVE-YEAR COMPARISON MATRIX (5 YEARS x 12 MONTHS = 60 CELLS) */}
          {activeTab === "matrix" && (
            <div className="rounded-xl border border-[#E2DFD4] bg-[#FAF9F3] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#28293D]">
                    5-Year × 12-Month Matrix — {selectedMetric.label} ({selectedMetric.unit})
                  </h3>
                  <p className="text-xs text-[#6E7282]">
                    Displaying {matrixData.availableCount} available monthly records (2021–2025) for{" "}
                    {payload.location.cityName}. Click any cell to open its Daily Explorer.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-separate border-spacing-1 text-center text-xs">
                  <thead>
                    <tr className="text-[11px] font-semibold text-[#5F6374]">
                      <th className="px-2 py-1.5 text-left">Year</th>
                      {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map(
                        (m) => (
                          <th key={m} className="px-1.5 py-1.5">
                            {m}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {HISTORICAL_ARCHIVE_YEARS.map((y) => (
                      <tr key={y}>
                        <td
                          className={`px-2 py-2 text-left font-bold rounded-lg ${
                            y === payload.selectedYear
                              ? "bg-[#4D6B5C] text-white"
                              : "bg-[#EFECE1] text-[#28293D]"
                          }`}
                        >
                          {y}
                        </td>
                        {Array.from({ length: 12 }, (_, idx) => {
                          const mNum = idx + 1
                          const row = matrixData.lookup.get(`${y}-${mNum}`)
                          const rawVal = row ? row[selectedMetricKey] : null
                          const val = typeof rawVal === "number" && Number.isFinite(rawVal) ? rawVal : null
                          const style = getHeatmapCellStyle(
                            val,
                            matrixData.minVal,
                            matrixData.maxVal,
                            selectedMetric.palette
                          )
                          return (
                            <td key={mNum}>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectYear(y)
                                  setDailyMonth(mNum)
                                  setActiveTab("daily")
                                }}
                                style={{ backgroundColor: style.bg, color: style.text }}
                                className="w-full rounded-lg px-1.5 py-2 font-mono text-[11px] font-semibold transition-transform hover:scale-105 cursor-pointer"
                                title={`${y}-${String(mNum).padStart(2, "0")}: ${formatMetricValue(val, selectedMetric)} ${selectedMetric.unit}`}
                              >
                                {formatMetricValue(val, selectedMetric)}
                              </button>
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: DAILY DATA EXPLORER */}
          {activeTab === "daily" && (
            <div className="space-y-4">
              {/* Month Picker Pills */}
              <div className="rounded-xl border border-[#E2DFD4] bg-[#FAF9F3] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map(
                    (label, idx) => {
                      const mNum = idx + 1
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setDailyMonth(mNum)}
                          className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                            dailyMonth === mNum
                              ? "bg-[#DE7935] text-white"
                              : "bg-white border border-[#E2DFD4] text-[#4E5263] hover:bg-[#EFECE1]"
                          }`}
                        >
                          {label}
                        </button>
                      )
                    }
                  )}
                </div>

                <input
                  type="text"
                  value={dailyFilterText}
                  onChange={(e) => setDailyFilterText(e.target.value)}
                  placeholder="Filter date (e.g. -15)..."
                  className="rounded-full border border-[#DCDAD0] bg-white px-3.5 py-1.5 text-xs text-[#28293D] focus:border-[#4D6B5C] focus:outline-none w-44"
                />
              </div>

              {/* Monthly Satellite Proxies Strip (strictly monthly resolution, never interpolated daily) */}
              {dailySlice && (
                <div className="rounded-xl border border-[#DCE4D7] bg-[#EEF3EB]/70 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#2E4B39]">
                      Monthly Satellite Index Proxies — {dailySlice.monthName} {dailySlice.year}
                    </span>
                    <span className="text-[11px] text-[#556B5D]">
                      {dailySlice.monthlySatelliteProxies.note}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {[
                      {
                        label: "Daytime LST",
                        val:
                          dailySlice.monthlySatelliteProxies.lstDayMeanC !== null
                            ? `${dailySlice.monthlySatelliteProxies.lstDayMeanC.toFixed(1)} °C`
                            : "Unavailable",
                      },
                      {
                        label: "Nighttime LST",
                        val:
                          dailySlice.monthlySatelliteProxies.lstNightMeanC !== null
                            ? `${dailySlice.monthlySatelliteProxies.lstNightMeanC.toFixed(1)} °C`
                            : "Unavailable",
                      },
                      {
                        label: "NDVI Proxy",
                        val:
                          dailySlice.monthlySatelliteProxies.ndvi !== null
                            ? dailySlice.monthlySatelliteProxies.ndvi.toFixed(3)
                            : "Unavailable",
                      },
                      {
                        label: "NDBI Proxy",
                        val:
                          dailySlice.monthlySatelliteProxies.ndbi !== null
                            ? dailySlice.monthlySatelliteProxies.ndbi.toFixed(3)
                            : "Unavailable",
                      },
                      {
                        label: "NDWI Proxy",
                        val:
                          dailySlice.monthlySatelliteProxies.ndwi !== null
                            ? dailySlice.monthlySatelliteProxies.ndwi.toFixed(3)
                            : "Unavailable",
                      },
                    ].map((s) => (
                      <div
                        key={s.label}
                        className="rounded-lg bg-white/80 border border-[#DCE4D7] px-3 py-1.5"
                      >
                        <div className="text-[10px] text-[#617366]">{s.label}</div>
                        <div className="font-mono text-xs font-bold text-[#28293D]">{s.val}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Daily Table */}
              <div className="rounded-xl border border-[#E2DFD4] bg-[#FAF9F3] overflow-hidden">
                {dailyLoading ? (
                  <div className="p-8 text-center text-xs text-[#6E7282]">
                    Loading daily weather records for {payload.selectedYear}...
                  </div>
                ) : dailyError ? (
                  <div className="p-6 text-center text-xs text-[#A94432]">{dailyError}</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs whitespace-nowrap">
                      <thead>
                        <tr className="border-b border-[#E5E3D9] bg-[#F3F1E7] text-[10px] font-bold uppercase tracking-wider text-[#5F6374]">
                          {(
                            [
                              ["date", "Date"],
                              ["airTempMaxC", "Max °C"],
                              ["airTempMeanC", "Mean °C"],
                              ["airTempMinC", "Min °C"],
                              ["rainfallMm", "Rain mm"],
                              ["humidityPct", "RH %"],
                              ["windSpeedKmh", "Wind km/h"],
                              ["cloudCoverPct", "Cloud %"],
                              ["solarRadiationMj", "Solar MJ"],
                              ["pm25UgM3", "PM2.5"],
                              ["pm10UgM3", "PM10"],
                            ] as Array<[keyof SupportingDayRecord, string]>
                          ).map(([key, label]) => (
                            <th key={key} className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() => toggleSort(key)}
                                className="inline-flex items-center gap-1 hover:text-[#28293D] cursor-pointer"
                              >
                                <span>{label}</span>
                                <ArrowDownUp size={10} className="opacity-60" />
                              </button>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECEAE0] bg-white/75">
                        {sortedFilteredDays.map((d) => (
                          <tr key={d.date} className="hover:bg-[#F3F1E7]/70">
                            <td className="px-3 py-2 font-mono font-semibold text-[#28293D]">
                              {d.date}
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold text-[#DE7935]">
                              {d.airTempMaxC !== null ? d.airTempMaxC.toFixed(1) : "—"}
                            </td>
                            <td className="px-3 py-2 font-mono">
                              {d.airTempMeanC !== null ? d.airTempMeanC.toFixed(1) : "—"}
                            </td>
                            <td className="px-3 py-2 font-mono text-[#646879]">
                              {d.airTempMinC !== null ? d.airTempMinC.toFixed(1) : "—"}
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold text-[#518FD8]">
                              {d.rainfallMm !== null ? d.rainfallMm.toFixed(1) : "—"}
                            </td>
                            <td className="px-3 py-2 font-mono">
                              {d.humidityPct !== null ? Math.round(d.humidityPct) : "—"}
                            </td>
                            <td className="px-3 py-2 font-mono">
                              {d.windSpeedKmh !== null ? d.windSpeedKmh.toFixed(1) : "—"}
                            </td>
                            <td className="px-3 py-2 font-mono">
                              {d.cloudCoverPct !== null ? Math.round(d.cloudCoverPct) : "—"}
                            </td>
                            <td className="px-3 py-2 font-mono">
                              {d.solarRadiationMj !== null ? d.solarRadiationMj.toFixed(1) : "—"}
                            </td>
                            <td className="px-3 py-2 font-mono text-[#4D6B5C]">
                              {d.pm25UgM3 !== null ? d.pm25UgM3.toFixed(1) : "—"}
                            </td>
                            <td className="px-3 py-2 font-mono text-[#646879]">
                              {d.pm10UgM3 !== null ? d.pm10UgM3.toFixed(1) : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: HISTORICAL ARCHIVE INSIGHTS */}
          {activeTab === "insights" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {payload.insights.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#E2DFD4] bg-[#FAF9F3] p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#28293D]">{item.title}</span>
                      <span className="rounded-full bg-[#EFECE1] px-2 py-0.5 text-[10px] font-semibold text-[#5B5F70]">
                        {item.isSimulated ? "Simulated Finding" : "ERA5 Reanalysis"}
                      </span>
                    </div>
                    <div className="font-serif text-lg font-bold text-[#4D6B5C]">{item.value}</div>
                    <p className="text-xs leading-relaxed text-[#5C6070]">{item.detail}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#E2DFD4] bg-[#FAF9F3] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#28293D]">
                  <Info size={14} className="text-[#4D6B5C]" />
                  Dataset Provenance &amp; Scientific Limitations
                </div>
                <div className="text-xs text-[#5A5E6F] space-y-1">
                  <div>
                    <strong>Source:</strong> {payload.provenance.provider.name} (
                    {payload.provenance.dataClassification})
                  </div>
                  <div>
                    <strong>Archive Coverage:</strong> {payload.provenance.coveragePeriod} ·{" "}
                    {payload.archiveStats.cityMonthlyRecords} monthly records ·{" "}
                    {payload.archiveStats.cityDailyRecords.toLocaleString("en-IN")} daily records
                    for {payload.location.cityName}
                  </div>
                  {payload.provenance.aqiMethodologyNote && (
                    <div>
                      <strong>AQI Methodology:</strong> {payload.provenance.aqiMethodologyNote}
                    </div>
                  )}
                  <div>
                    <strong>High-Heat Threshold:</strong> {payload.provenance.highHeatThresholdNote}
                  </div>
                </div>
                <ul className="list-disc pl-5 text-[11px] text-[#666A7A] space-y-1 pt-1">
                  {payload.provenance.limitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
