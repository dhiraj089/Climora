"use client"

import React from "react"
import {
  Droplets,
  CloudRain,
  AlertTriangle,
  Shield,
  Layers,
  Network,
  MapPin,
  Star,
  MoreVertical,
  Info,
  ArrowRight,
  Waves,
  RefreshCw,
  Navigation,
} from "lucide-react"
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid,
} from "recharts"
import {
  DRAINSAFE_YEARS,
  type DrainSafeMode,
  type DrainSafePayload,
  type DrainSafeYear,
  type MonthlySeverity,
  type RiskTier,
} from "@/lib/environment/drainsafe"
import type { DeviceLocationFix } from "@/lib/environment/geolocation-client"
import { DrainSafeMap } from "./DrainSafeMap"
import type { DrainSafeModalKind } from "./DrainSafeModals"

interface DrainSafeDesktopProps {
  payload: DrainSafePayload | null
  loading: boolean
  refreshing: boolean
  error: string | null
  mode: DrainSafeMode
  selectedYear: DrainSafeYear
  archiveTab: "by_year" | "five_year_merge"
  latitude: number
  longitude: number
  locationName: string
  deviceLocation: DeviceLocationFix | null
  isTracking: boolean
  isFavorite: boolean
  isExploringDifferentLocation: boolean
  onModeChange: (mode: DrainSafeMode) => void
  onYearChange: (year: DrainSafeYear) => void
  onArchiveTabChange: (tab: "by_year" | "five_year_merge") => void
  onMapClick: (lat: number, lon: number) => void
  onUseMyLocation: () => void
  onReturnToMyLocation: () => void
  onRecenter: () => void
  onRefresh: () => void
  onToggleFavorite: () => void
  onOpenModal: (modal: DrainSafeModalKind) => void
  onSelectPocket: (pocket: { name: string; lat: number; lon: number }) => void
}

const RISK_TEXT_COLOR: Record<RiskTier, string> = {
  Low: "text-[#4D7546]",
  Moderate: "text-[#E8A439]",
  High: "text-[#D95A4A]",
  Severe: "text-[#8545AC]",
  "Not Assessed": "text-[#5C627A]",
}

const RISK_BADGE_STYLE: Record<RiskTier, string> = {
  Low: "bg-[#E5EEDB] text-[#4D7546] border-[#4D7546]/25",
  Moderate: "bg-[#FBF2DC] text-[#B87A14] border-[#E8A439]/35",
  High: "bg-[#FCE8E6] text-[#D95A4A] border-[#D95A4A]/35",
  Severe: "bg-[#F3E8FA] text-[#8545AC] border-[#8545AC]/35",
  "Not Assessed": "bg-[#EFECE2] text-[#5C627A] border-[#E2DFD3]",
}

const BAR_COLOR: Record<MonthlySeverity, string> = {
  low: "#4D7546",
  moderate: "#E8A439",
  high: "#D95A4A",
  severe: "#8545AC",
  unavailable: "#CBD5E1",
}

export function DrainSafeDesktop({
  payload,
  loading,
  refreshing,
  error,
  mode,
  selectedYear,
  archiveTab,
  latitude,
  longitude,
  locationName,
  deviceLocation,
  isTracking,
  isFavorite,
  isExploringDifferentLocation,
  onModeChange,
  onYearChange,
  onArchiveTabChange,
  onMapClick,
  onUseMyLocation,
  onReturnToMyLocation,
  onRecenter,
  onRefresh,
  onToggleFavorite,
  onOpenModal,
  onSelectPocket,
}: DrainSafeDesktopProps) {
  const live = payload?.live
  const histYear = payload?.historical.years[selectedYear]
  const merge = payload?.historical.fiveYearMerge

  const activeTimeline =
    mode === "five_year_merge"
      ? merge?.monthlyRecurrence.map((m) => ({
          monthIndex: m.monthIndex,
          monthShort: m.monthShort,
          rainfallMm: m.avgRainfallMm,
          rainyDays: null,
          heavyRainDays: m.yearsWithHeavyRain,
          peakDayMm: null,
          peakDate: null,
          incidentCount: null,
          susceptibilityScore: m.avgRainfallMm !== null ? Math.min(100, Math.round((m.avgRainfallMm / 450) * 100)) : null,
          severity: m.severity,
          source: "5-Year Merge (2021–2025 ERA5)",
        })) ?? []
      : histYear?.monthlyTimeline ?? []

  const maxBarRain = Math.max(
    1,
    ...activeTimeline.map((b) => b.rainfallMm ?? 0)
  )

  const peakBar = activeTimeline.reduce<(typeof activeTimeline)[number] | null>(
    (best, cur) =>
      (cur.rainfallMm ?? -1) > (best?.rainfallMm ?? -1) ? cur : best,
    null
  )

  const activeStatusTier: RiskTier =
    mode === "live"
      ? live?.susceptibility.level ?? "Not Assessed"
      : mode === "five_year_merge"
      ? merge?.mergedRiskLevel ?? "Not Assessed"
      : histYear?.hasAdequateCoverage
      ? histYear.monthlyTimeline.some((m) => m.severity === "severe")
        ? "Severe"
        : histYear.monthlyTimeline.some((m) => m.severity === "high")
        ? "High"
        : "Moderate"
      : "Not Assessed"

  const trendBars = live?.rainfall.recentHourlyTrendMm ?? []
  const maxTrend = Math.max(0.5, ...trendBars.map((t) => t.mm ?? 0))

  return (
    <div className="space-y-4 text-[#252A40]">
      {/* C & D & E: Main DrainSafe Heading + Live / By Year / 5-Year Merge + 2021-2025 */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-xl bg-[#FBF2DC] border border-[#E8A439]/30 flex items-center justify-center shrink-0 shadow-2xs">
            <Waves size={22} className="text-[#B87A14]" />
          </div>
          <div>
            <h1 className="font-serif font-bold text-2xl sm:text-[26px] leading-tight text-[#252A40]">
              Live Drain &amp; Flood Risk Intelligence
            </h1>
            <p className="text-xs sm:text-sm text-[#5C627A] mt-0.5">
              Real-time drainage, rainfall and flood risk insights for smarter, safer cities.
            </p>
          </div>
        </div>

        {/* Mode & Year Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl bg-[#FCFAF4] border border-[#E2DFD3] p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => onModeChange("live")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                mode === "live"
                  ? "bg-[#4D7546] text-white shadow-xs"
                  : "text-[#252A40] hover:bg-[#E5EEDB]/60"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${mode === "live" ? "bg-[#86EFAC]" : "bg-[#94A3B8]"}`} />
              <span>Live</span>
            </button>
            <button
              type="button"
              onClick={() => onModeChange("by_year")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                mode === "by_year"
                  ? "bg-[#4D7546] text-white shadow-xs"
                  : "text-[#252A40] hover:bg-[#E5EEDB]/60"
              }`}
            >
              By Year
            </button>
            <button
              type="button"
              onClick={() => onModeChange("five_year_merge")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                mode === "five_year_merge"
                  ? "bg-[#4D7546] text-white shadow-xs"
                  : "text-[#252A40] hover:bg-[#E5EEDB]/60"
              }`}
            >
              5-Year Merge
            </button>
          </div>

          <div className="h-6 w-px bg-[#E2DFD3] hidden sm:block" />

          <div className="inline-flex items-center rounded-xl bg-[#FCFAF4] border border-[#E2DFD3] p-1 shadow-2xs">
            {DRAINSAFE_YEARS.map((yr) => {
              const active = mode === "by_year" && selectedYear === yr
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => onYearChange(yr)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-[#4D7546] text-white shadow-xs"
                      : "text-[#252A40] hover:bg-[#E5EEDB]/60"
                  }`}
                >
                  {yr}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FCFAF4] border border-[#E2DFD3] px-2.5 py-2 text-xs font-semibold text-[#252A40] hover:bg-[#E5EEDB]/60 cursor-pointer disabled:opacity-50"
            title="Refresh live data"
            aria-label="Refresh live data"
          >
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* Error / Exploration Banner */}
      {error && (
        <div className="rounded-xl border border-[#D95A4A]/35 bg-[#FCE8E6] px-4 py-2.5 text-xs text-[#A83B2A] flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={onRefresh} className="font-bold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* F: Six KPI Cards in a Horizontal Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {/* Card 1: Current Waterlogging Risk */}
        <button
          type="button"
          onClick={() => onOpenModal({ type: "kpi", kpi: "susceptibility" })}
          className="text-left rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-3.5 shadow-2xs hover:border-[#4D7546]/50 transition-all cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-[#5C627A]">
            <span className="h-6 w-6 rounded-full bg-[#E5EEDB] flex items-center justify-center text-[#4D7546] shrink-0">
              <Droplets size={13} />
            </span>
            <span className="leading-tight">Current Waterlogging Risk</span>
          </div>
          <div className={`mt-2.5 font-serif font-bold text-2xl ${RISK_TEXT_COLOR[live?.susceptibility.level ?? "Not Assessed"]}`}>
            {loading && !live ? "…" : live?.susceptibility.level ?? "Not Assessed"}
          </div>
          <div className="text-[10px] text-[#5C627A] mt-0.5 truncate">
            Estimated Susceptibility
          </div>
        </button>

        {/* Card 2: Live Rainfall */}
        <button
          type="button"
          onClick={() => onOpenModal({ type: "kpi", kpi: "rainfall" })}
          className="text-left rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-3.5 shadow-2xs hover:border-[#439BD5]/50 transition-all cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-[#5C627A]">
            <span className="h-6 w-6 rounded-full bg-[#E5EEDB] flex items-center justify-center text-[#4D7546] shrink-0">
              <CloudRain size={13} />
            </span>
            <span className="leading-tight">Live Rainfall</span>
          </div>
          <div className="mt-2.5 flex items-end justify-between gap-2">
            <div className="font-serif font-bold text-xl sm:text-2xl text-[#252A40] tabular-nums">
              {live?.rainfall.currentIntensityMmH !== null && live?.rainfall.currentIntensityMmH !== undefined
                ? `${live.rainfall.currentIntensityMmH} mm/h`
                : loading
                ? "…"
                : "Unavailable"}
            </div>
            {/* Real hourly trend bars */}
            <div className="flex items-end gap-[2px] h-6 shrink-0" aria-hidden="true">
              {(trendBars.length > 0 ? trendBars : Array.from({ length: 6 }, () => ({ mm: 0 }))).map((b, i) => {
                const h = b.mm !== null ? Math.max(15, Math.round((b.mm / maxTrend) * 100)) : 15
                return (
                  <span
                    key={i}
                    style={{ height: `${h}%` }}
                    className={`w-1 rounded-xs ${b.mm && b.mm > 0 ? "bg-[#439BD5]" : "bg-[#4D7546]/45"}`}
                  />
                )
              })}
            </div>
          </div>
          <div className="text-[10px] text-[#5C627A] mt-0.5 truncate">
            24h: {live?.rainfall.prev24hMm !== null && live?.rainfall.prev24hMm !== undefined ? `${live.rainfall.prev24hMm} mm` : "N/A"}
          </div>
        </button>

        {/* Card 3: High-Risk Pockets */}
        <button
          type="button"
          onClick={() => onOpenModal({ type: "kpi", kpi: "pockets" })}
          className="text-left rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-3.5 shadow-2xs hover:border-[#D95A4A]/50 transition-all cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-[#5C627A]">
            <span className="h-6 w-6 rounded-full bg-[#FCE8E6] flex items-center justify-center text-[#D95A4A] shrink-0">
              <AlertTriangle size={13} />
            </span>
            <span className="leading-tight">High-Risk Pockets</span>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <span className="font-serif font-bold text-2xl text-[#252A40] tabular-nums">
              {live?.highRiskPockets.status === "Assessed" && live.highRiskPockets.count !== null
                ? live.highRiskPockets.count
                : "Not Assessed"}
            </span>
            {live?.highRiskPockets.status === "Assessed" && (
              <span className="rounded-full bg-[#E5EEDB] text-[#4D7546] px-2 py-0.5 text-[10px] font-bold">
                {live.highRiskPockets.pockets.length} pts
              </span>
            )}
          </div>
          <div className="text-[10px] text-[#5C627A] mt-0.5 truncate">
            {live?.highRiskPockets.status === "Assessed" ? "Verified localities" : "No hazard-grid feed"}
          </div>
        </button>

        {/* Card 4: Flood Watch Level */}
        <button
          type="button"
          onClick={() => onOpenModal({ type: "kpi", kpi: "flood_watch" })}
          className="text-left rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-3.5 shadow-2xs hover:border-[#E8A439]/50 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-[#5C627A]">
            <div className="flex items-center gap-2">
              <span className="h-6 w-6 rounded-full bg-[#E5EEDB] flex items-center justify-center text-[#4D7546] shrink-0">
                <Shield size={13} />
              </span>
              <span className="leading-tight">Flood Watch Level</span>
            </div>
            <Info size={12} className="text-[#94A3B8] shrink-0" />
          </div>
          <div className="mt-2.5 font-serif font-bold text-base sm:text-lg text-[#B87A14] leading-tight">
            Not Connected
          </div>
          <div className="text-[10px] text-[#5C627A] mt-1 truncate">
            {live?.floodWatch.riverDischarge.latestM3s !== null && live?.floodWatch.riverDischarge.latestM3s !== undefined
              ? `River: ${live.floodWatch.riverDischarge.latestM3s} m³/s`
              : `Caution: ${live?.floodWatch.rainfallCautionLevel ?? "Unavailable"}`}
          </div>
        </button>

        {/* Card 5: Surface Runoff */}
        <button
          type="button"
          onClick={() => onOpenModal({ type: "kpi", kpi: "runoff" })}
          className="text-left rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-3.5 shadow-2xs hover:border-[#439BD5]/50 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-[#5C627A]">
            <div className="flex items-center gap-2">
              <span className="h-6 w-6 rounded-full bg-[#E5EEDB] flex items-center justify-center text-[#4D7546] shrink-0">
                <Layers size={13} />
              </span>
              <span className="leading-tight">Surface Runoff</span>
            </div>
            <Info size={12} className="text-[#94A3B8] shrink-0" />
          </div>
          <div className="mt-2.5 font-serif font-bold text-xl sm:text-2xl text-[#252A40] tabular-nums">
            {live?.surfaceRunoff.estimatedMm !== null && live?.surfaceRunoff.estimatedMm !== undefined
              ? `${live.surfaceRunoff.estimatedMm} mm`
              : "Not Assessed"}
          </div>
          <div className="text-[10px] text-[#5C627A] mt-0.5 truncate">
            Estimated 24h (SCS-CN)
          </div>
        </button>

        {/* Card 6: Drainage Efficiency */}
        <button
          type="button"
          onClick={() => onOpenModal({ type: "kpi", kpi: "drainage" })}
          className="text-left rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-3.5 shadow-2xs hover:border-[#4D7546]/50 transition-all cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-[#5C627A]">
            <span className="h-6 w-6 rounded-full bg-[#E5EEDB] flex items-center justify-center text-[#4D7546] shrink-0">
              <Network size={13} />
            </span>
            <span className="leading-tight">Drainage Efficiency</span>
          </div>
          <div className="mt-2.5 font-serif font-bold text-base text-[#5C627A]">
            Data Unavailable
          </div>
          <div className="mt-2 h-2 w-full rounded-full bg-[#E2DFD3] overflow-hidden">
            <div className="h-full w-0 bg-[#4D7546] rounded-full" />
          </div>
        </button>
      </div>

      {/* G & H: 3D Map (Left) + Selected Area Panel (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8">
          <DrainSafeMap
            latitude={latitude}
            longitude={longitude}
            locationName={locationName}
            mode={mode}
            selectedYear={selectedYear}
            payload={payload}
            deviceLocation={deviceLocation}
            isTracking={isTracking}
            onMapClick={onMapClick}
            onUseMyLocation={onUseMyLocation}
            onRecenter={onRecenter}
            onSelectPocket={onSelectPocket}
          />
        </div>

        {/* Right: Selected Area Information Panel */}
        <div className="lg:col-span-4 rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-4 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E2DFD3]">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin size={17} className="text-[#D95A4A] shrink-0" />
                <h2 className="font-serif font-bold text-base sm:text-lg text-[#252A40] truncate">
                  Selected Area: {locationName}
                </h2>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  className="p-1.5 rounded-lg hover:bg-[#E5EEDB] text-[#5C627A] cursor-pointer"
                  title="Bookmark area"
                  aria-label="Bookmark area"
                >
                  <Star size={15} className={isFavorite ? "fill-[#E8A439] text-[#E8A439]" : ""} />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenModal({ type: "kpi", kpi: "area_details" })}
                  className="p-1.5 rounded-lg hover:bg-[#E5EEDB] text-[#5C627A] cursor-pointer"
                  title="Expand technical area details & forecast"
                  aria-label="Expand technical area details"
                >
                  <MoreVertical size={15} />
                </button>
              </div>
            </div>

            {isExploringDifferentLocation && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-[#E5EEDB]/70 px-2.5 py-1.5 text-[11px]">
                <span className="text-[#4D7546] font-medium">Exploring custom area</span>
                <button
                  type="button"
                  onClick={onReturnToMyLocation}
                  className="inline-flex items-center gap-1 font-bold text-[#252A40] hover:underline cursor-pointer"
                >
                  <Navigation size={11} />
                  Return to My Location
                </button>
              </div>
            )}

            <div className="divide-y divide-[#E2DFD3] text-xs sm:text-sm mt-1">
              <div className="py-3 flex items-center justify-between gap-2">
                <span className="text-[#5C627A]">Current Status</span>
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${RISK_BADGE_STYLE[activeStatusTier]}`}>
                  <span className="h-2 w-2 rounded-full bg-current" />
                  {activeStatusTier === "Not Assessed" ? "Not Assessed" : `${activeStatusTier} Risk`}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-2">
                <span className="text-[#5C627A]">Past 5-Year Status</span>
                <span className="font-semibold text-[#252A40] text-right">
                  {merge?.recurrenceLabel ?? "Loading…"}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-2">
                <span className="text-[#5C627A]">Worst Month</span>
                <span className="font-semibold text-[#252A40]">
                  {mode === "by_year"
                    ? histYear?.worstMonth
                      ? `${histYear.worstMonth} (${histYear.worstMonthRainfallMm} mm)`
                      : "Not Available"
                    : merge?.worstMonth
                    ? `${merge.worstMonth} (peak rainfall)`
                    : "Not Available"}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-2">
                <span className="text-[#5C627A]">Avg. Standing Water Duration</span>
                <span className="font-semibold text-[#5C627A]">Not Available</span>
              </div>
            </div>
          </div>

          {/* Advisory Box */}
          <div className="mt-3 pt-2">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-serif font-bold text-sm text-[#252A40]">Advisory</span>
              <button
                type="button"
                onClick={() => onOpenModal({ type: "kpi", kpi: "area_details" })}
                className="text-[11px] font-semibold text-[#4D7546] hover:underline cursor-pointer"
              >
                Elevation &amp; Forecast →
              </button>
            </div>
            <div className="rounded-xl bg-[#E5EEDB] border border-[#4D7546]/20 p-3 flex items-start gap-2.5 text-xs text-[#252A40]">
              <Shield size={16} className="text-[#4D7546] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {live?.advisory.text ?? "Loading location-specific advisory…"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* I: Three Analytical Cards Below the Map */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Rainfall to Waterlogging Correlation */}
        <div className="rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-4 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <CloudRain size={16} className="text-[#4D7546]" />
              <h3 className="font-serif font-bold text-base text-[#252A40]">
                Rainfall to Waterlogging Correlation
              </h3>
            </div>
            <span className="rounded-full bg-[#E5EEDB] text-[#4D7546] px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap">
              {histYear?.correlation.pearsonR !== null && histYear?.correlation.pearsonR !== undefined
                ? `r = ${histYear.correlation.pearsonR}`
                : "Insufficient data"}
            </span>
          </div>

          <div className="h-[175px] w-full">
            {histYear && histYear.correlation.points.length >= 5 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 10, bottom: 8, left: -18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2DFD3" />
                  <XAxis
                    type="number"
                    dataKey="rainfallMm"
                    name="Rainfall"
                    unit=" mm"
                    tick={{ fontSize: 10, fill: "#5C627A" }}
                  />
                  <YAxis
                    type="number"
                    dataKey="susceptibilityScore"
                    name="Susceptibility"
                    domain={[0, 100]}
                    tick={{ fontSize: 10, fill: "#5C627A" }}
                  />
                  <RechartsTooltip
                    cursor={{ strokeDasharray: "3 3" }}
                    contentStyle={{
                      backgroundColor: "#FCFAF4",
                      borderColor: "#E2DFD3",
                      borderRadius: "10px",
                      fontSize: "11px",
                    }}
                  />
                  <Scatter
                    name="Modeled Susceptibility"
                    data={histYear.correlation.points}
                    fill="#4D7546"
                    fillOpacity={0.75}
                  />
                </ScatterChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#5C627A] text-center px-4">
                Insufficient paired rainy-day records for {selectedYear}.
              </div>
            )}
          </div>
          <div className="text-[10px] text-[#5C627A] mt-1">
            {histYear?.correlation.sampleSize ?? 0} paired rainy days ({selectedYear} ERA5) · Y-axis: Modeled Susceptibility (observed depth unavailable)
          </div>
        </div>

        {/* Card 2: Monthly Risk Timeline */}
        <div className="rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-4 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="font-serif font-bold text-base text-[#252A40]">
              Monthly Risk Timeline ({mode === "five_year_merge" ? "2021–2025" : selectedYear})
            </h3>
            {peakBar && peakBar.rainfallMm !== null && (
              <span className="rounded-full bg-[#D95A4A] text-white px-2.5 py-0.5 text-[10px] font-bold whitespace-nowrap">
                {peakBar.monthShort}: {peakBar.rainfallMm} mm
              </span>
            )}
          </div>

          <div className="h-[175px] flex items-end justify-between gap-1.5 pt-6 pb-1">
            {activeTimeline.map((bar) => {
              const heightPct =
                bar.rainfallMm !== null
                  ? Math.max(10, Math.round((bar.rainfallMm / maxBarRain) * 100))
                  : 12
              return (
                <button
                  key={bar.monthIndex}
                  type="button"
                  onClick={() => onOpenModal({ type: "month", month: bar, year: selectedYear })}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-1 group cursor-pointer"
                  title={`${bar.monthShort}: ${bar.rainfallMm !== null ? `${bar.rainfallMm} mm` : "Unavailable"}`}
                >
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: BAR_COLOR[bar.severity],
                      }}
                      className="w-full max-w-[18px] rounded-t-md transition-all group-hover:opacity-80"
                    />
                  </div>
                  <span className="text-[10px] font-medium text-[#5C627A]">{bar.monthShort}</span>
                </button>
              )
            })}
          </div>

          <div className="text-[10px] text-[#5C627A] mt-1">
            Click any month bar for rainfall, rainy days, heavy-rain days &amp; source details.
          </div>
        </div>

        {/* Card 3: Historical Archive */}
        <div className="rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-4 shadow-2xs flex flex-col justify-between">
          <div>
            <h3 className="font-serif font-bold text-base text-[#252A40]">Historical Archive</h3>
            <p className="text-xs text-[#5C627A] mt-0.5">
              Explore past waterlogging patterns and compare with the 5-year merged view.
            </p>
          </div>

          <div className="grid grid-cols-12 gap-3 items-center my-3">
            <div className="col-span-7 space-y-2.5">
              <div className="inline-flex w-full rounded-xl bg-[#F4F1E7] border border-[#E2DFD3] p-0.5">
                <button
                  type="button"
                  onClick={() => onArchiveTabChange("by_year")}
                  className={`flex-1 rounded-lg py-1 text-[11px] font-semibold cursor-pointer ${
                    archiveTab === "by_year" ? "bg-[#4D7546] text-white" : "text-[#252A40]"
                  }`}
                >
                  By Year
                </button>
                <button
                  type="button"
                  onClick={() => onArchiveTabChange("five_year_merge")}
                  className={`flex-1 rounded-lg py-1 text-[11px] font-semibold cursor-pointer ${
                    archiveTab === "five_year_merge" ? "bg-[#4D7546] text-white" : "text-[#252A40]"
                  }`}
                >
                  5-Year Merge
                </button>
              </div>

              <select
                value={selectedYear}
                onChange={(e) => onYearChange(Number(e.target.value) as DrainSafeYear)}
                className="w-full rounded-xl border border-[#E2DFD3] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#252A40]"
              >
                {DRAINSAFE_YEARS.map((y) => (
                  <option key={y} value={y}>
                    Year: {y}
                  </option>
                ))}
              </select>
            </div>

            {/* Compact Data-Driven Spatial Pattern Preview */}
            <div className="col-span-5 rounded-xl bg-[#252A40] p-2 text-center relative overflow-hidden">
              <div className="grid grid-cols-4 gap-1 opacity-90">
                {(activeTimeline.slice(0, 12)).map((m) => (
                  <div
                    key={m.monthIndex}
                    style={{ backgroundColor: BAR_COLOR[m.severity] }}
                    className="h-3.5 rounded-xs"
                    title={`${m.monthShort}: ${m.severity}`}
                  />
                ))}
              </div>
              <div className="mt-1.5 text-[10px] font-bold text-[#FCFAF4]">
                {archiveTab === "five_year_merge" ? "2021–2025 Merge" : `${selectedYear} Pattern`}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onOpenModal({
                type: "report",
                year: archiveTab === "five_year_merge" ? "merge" : selectedYear,
              })
            }
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E5EEDB] hover:bg-[#d7e6c8] text-[#4D7546] font-bold text-xs py-2 transition-colors cursor-pointer"
          >
            <span>View Report</span>
            <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {/* J: Bottom Analytical Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Bottom-Left: Recent Incidents / Historical Events */}
        <div className="rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="font-serif font-bold text-base text-[#252A40]">
                Recent Incidents / Historical Heavy-Rain Episodes
              </h3>
              <p className="text-[11px] text-[#5C627A]">
                Open-Meteo ERA5 Reanalysis ({selectedYear}) · Verified municipal flood-depth logs not connected
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenModal({ type: "events", year: selectedYear })}
              className="inline-flex items-center gap-1 rounded-xl bg-[#E5EEDB] hover:bg-[#d7e6c8] text-[#4D7546] px-3 py-1.5 text-xs font-bold shrink-0 cursor-pointer"
            >
              <span>View All Events</span>
              <ArrowRight size={12} />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2DFD3] text-left text-[#5C627A]">
                  <th className="py-2 pr-2 font-semibold">Date</th>
                  <th className="py-2 pr-2 font-semibold">Event</th>
                  <th className="py-2 pr-2 font-semibold">Rainfall</th>
                  <th className="py-2 pr-2 font-semibold">Max Depth</th>
                  <th className="py-2 font-semibold">Area / Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DFD3]/60">
                {(histYear?.episodes ?? []).slice(0, 3).map((ep) => (
                  <tr key={ep.date}>
                    <td className="py-2 pr-2 font-medium whitespace-nowrap">{ep.date}</td>
                    <td className="py-2 pr-2 text-[#D95A4A] font-semibold">{ep.event}</td>
                    <td className="py-2 pr-2 font-bold tabular-nums">{ep.rainfallMm} mm</td>
                    <td className="py-2 pr-2 text-[#5C627A]">Not Available</td>
                    <td className="py-2 text-[#5C627A] truncate max-w-[180px]">{ep.areaNotes}</td>
                  </tr>
                ))}
                {(!histYear || histYear.episodes.length === 0) && (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-[#5C627A]">
                      No heavy-rain episodes (&gt;= 35 mm/day) recorded in {selectedYear}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom-Right: 5-Year Merge (2021-2025) */}
        <button
          type="button"
          onClick={() => onOpenModal({ type: "kpi", kpi: "five_year" })}
          className="text-left rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-4 shadow-2xs hover:border-[#4D7546]/50 transition-all cursor-pointer flex items-center justify-between gap-4"
        >
          <div className="space-y-3 flex-1 min-w-0">
            <div>
              <div className="flex items-center gap-1.5">
                <Layers size={16} className="text-[#4D7546]" />
                <h3 className="font-serif font-bold text-base text-[#252A40]">
                  5-Year Merge (2021–2025)
                </h3>
                <Info size={13} className="text-[#94A3B8]" />
              </div>
              <p className="text-xs text-[#5C627A] mt-0.5">
                Combined modeled susceptibility &amp; recurrence from {merge?.coveredYears.length ?? 0} of 5 years.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div>
                <div className="text-[11px] text-[#5C627A]">Merged Risk Level</div>
                <div className={`font-serif font-bold text-base mt-0.5 ${RISK_TEXT_COLOR[merge?.mergedRiskLevel ?? "Not Assessed"]}`}>
                  {merge?.mergedRiskLevel ?? "Not Assessed"}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#5C627A]">High-Risk Months</div>
                <div className="font-serif font-bold text-base text-[#252A40] mt-0.5">
                  {merge?.highRiskMonthsRange ?? "Not Available"}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#5C627A]">Avg. Duration</div>
                <div className="font-serif font-bold text-base text-[#5C627A] mt-0.5">
                  {merge?.averageDurationLabel ?? "Not Available"}
                </div>
              </div>
            </div>
          </div>

          {/* 5-Year Recurrence Mini Grid */}
          <div className="hidden sm:flex flex-col items-center justify-center rounded-xl bg-[#F4F1E7] border border-[#E2DFD3] p-2.5 shrink-0 w-28">
            <div className="grid grid-cols-4 gap-1 w-full">
              {(merge?.monthlyRecurrence ?? []).map((m) => (
                <div
                  key={m.monthIndex}
                  style={{ backgroundColor: BAR_COLOR[m.severity] }}
                  className="h-3.5 rounded-xs"
                  title={`${m.monthShort}: ${m.yearsWithHeavyRain}/${m.coveredYearsCount} yrs`}
                />
              ))}
            </div>
            <span className="text-[10px] font-bold text-[#5C627A] mt-1.5">2021–2025</span>
          </div>
        </button>
      </div>
    </div>
  )
}
