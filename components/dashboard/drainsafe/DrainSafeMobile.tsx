"use client"

import React, { useState } from "react"
import {
  Menu,
  Bell,
  MapPin,
  Droplets,
  CloudRain,
  Star,
  Home,
  Map as MapIcon,
  Archive,
  BarChart3,
  Shield,
  AlertTriangle,
  Layers,
  Network,
  ArrowRight,
  Navigation,
  X,
} from "lucide-react"
import { ClimoraLogo } from "@/components/branding/ClimoraLogo"
import {
  DRAINSAFE_YEARS,
  type DrainSafeMode,
  type DrainSafePayload,
  type DrainSafeYear,
  type MonthlySeverity,
  type RiskTier,
} from "@/lib/environment/drainsafe"
import type { DeviceLocationFix } from "@/lib/environment/geolocation-client"
import type { TabId } from "../dashboard"
import { DrainSafeMap } from "./DrainSafeMap"
import type { DrainSafeModalKind } from "./DrainSafeModals"

type MobileSubView = "map" | "archive" | "insights"

interface DrainSafeMobileProps {
  payload: DrainSafePayload | null
  loading: boolean
  mode: DrainSafeMode
  selectedYear: DrainSafeYear
  latitude: number
  longitude: number
  locationName: string
  deviceLocation: DeviceLocationFix | null
  isTracking: boolean
  isFavorite: boolean
  isExploringDifferentLocation: boolean
  onModeChange: (mode: DrainSafeMode) => void
  onYearChange: (year: DrainSafeYear) => void
  onMapClick: (lat: number, lon: number) => void
  onUseMyLocation: () => void
  onReturnToMyLocation: () => void
  onRecenter: () => void
  onToggleFavorite: () => void
  onOpenModal: (modal: DrainSafeModalKind) => void
  onOpenMobileMenu?: () => void
  onNavigateTab?: (tab: TabId) => void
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

export function DrainSafeMobile({
  payload,
  loading,
  mode,
  selectedYear,
  latitude,
  longitude,
  locationName,
  deviceLocation,
  isTracking,
  isFavorite,
  isExploringDifferentLocation,
  onModeChange,
  onYearChange,
  onMapClick,
  onUseMyLocation,
  onReturnToMyLocation,
  onRecenter,
  onToggleFavorite,
  onOpenModal,
  onOpenMobileMenu,
  onNavigateTab,
  onSelectPocket,
}: DrainSafeMobileProps) {
  const [subView, setSubView] = useState<MobileSubView>("map")
  const [mapExpanded, setMapExpanded] = useState(false)

  const live = payload?.live
  const histYear = payload?.historical.years[selectedYear]
  const merge = payload?.historical.fiveYearMerge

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
          susceptibilityScore: null,
          severity: m.severity,
          source: "5-Year Merge (2021–2025 ERA5)",
        })) ?? []
      : histYear?.monthlyTimeline ?? []

  const maxBarRain = Math.max(1, ...activeTimeline.map((b) => b.rainfallMm ?? 0))

  return (
    <div className="min-h-screen bg-[#F4F1E7] text-[#252A40] pb-24">
      {/* 1. Climora Logo & Mobile Header */}
      <header className="sticky top-0 z-30 bg-[#F4F1E7]/95 backdrop-blur-md border-b border-[#E2DFD3] px-4 py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="p-1.5 rounded-lg text-[#252A40] hover:bg-[#E5EEDB]/60 cursor-pointer"
          aria-label="Open navigation menu"
        >
          <Menu size={20} />
        </button>

        <div className="flex items-center gap-2">
          <ClimoraLogo variant="emblem" surface="light" className="h-6 w-6" />
          <span className="font-serif font-bold tracking-wide text-sm text-[#252A40]">CLIMORA</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenModal({ type: "kpi", kpi: "flood_watch" })}
            className="p-1.5 rounded-lg text-[#252A40] hover:bg-[#E5EEDB]/60 cursor-pointer"
            aria-label="Flood Watch status"
          >
            <Bell size={18} />
          </button>
          <button
            type="button"
            onClick={() => onOpenModal({ type: "location" })}
            className="p-1.5 rounded-lg text-[#4D7546] hover:bg-[#E5EEDB]/60 cursor-pointer"
            aria-label="Change location"
          >
            <MapPin size={18} />
          </button>
        </div>
      </header>

      <div className="px-4 pt-3 space-y-3.5">
        {/* 2 & 3. DrainSafe Heading & Subtitle */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#FBF2DC] border border-[#E8A439]/30 flex items-center justify-center shrink-0">
              <Droplets size={18} className="text-[#B87A14]" />
            </div>
            <div>
              <h1 className="font-serif font-bold text-xl leading-tight text-[#252A40]">DrainSafe</h1>
              <p className="text-[11px] text-[#5C627A]">Live Drain &amp; Flood Risk Intelligence</p>
            </div>
          </div>

          {isExploringDifferentLocation && (
            <button
              type="button"
              onClick={onReturnToMyLocation}
              className="inline-flex items-center gap-1 rounded-full bg-[#E5EEDB] text-[#4D7546] px-2.5 py-1 text-[10px] font-bold shrink-0 cursor-pointer"
            >
              <Navigation size={10} />
              <span>My GPS</span>
            </button>
          )}
        </div>

        {/* 4. Live / By Year / 5-Year Controls */}
        <div className="grid grid-cols-3 rounded-xl bg-[#FCFAF4] border border-[#E2DFD3] p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => onModeChange("live")}
            className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              mode === "live" ? "bg-[#4D7546] text-white" : "text-[#252A40]"
            }`}
          >
            Live
          </button>
          <button
            type="button"
            onClick={() => onModeChange("by_year")}
            className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              mode === "by_year" ? "bg-[#4D7546] text-white" : "text-[#252A40]"
            }`}
          >
            By Year
          </button>
          <button
            type="button"
            onClick={() => onModeChange("five_year_merge")}
            className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              mode === "five_year_merge" ? "bg-[#4D7546] text-white" : "text-[#252A40]"
            }`}
          >
            5-Year
          </button>
        </div>

        {/* 5. Year Selector (2021..2025) */}
        <div className="grid grid-cols-5 gap-1.5">
          {DRAINSAFE_YEARS.map((yr) => {
            const active = mode === "by_year" && selectedYear === yr
            return (
              <button
                key={yr}
                type="button"
                onClick={() => onYearChange(yr)}
                className={`rounded-lg py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#4D7546] text-white border-[#4D7546]"
                    : "bg-[#FCFAF4] text-[#252A40] border-[#E2DFD3]"
                }`}
              >
                {yr}
              </button>
            )
          })}
        </div>

        {/* SUB-VIEW: MAP (Default Primary Mobile Screen) */}
        {subView === "map" && (
          <>
            {/* 6. Two Prominent KPI Cards */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onOpenModal({ type: "kpi", kpi: "susceptibility" })}
                className="text-left rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-3 shadow-2xs cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5C627A]">
                  <Droplets size={13} className="text-[#4D7546]" />
                  <span>Current Risk</span>
                </div>
                <div className={`mt-1.5 font-serif font-bold text-xl ${RISK_TEXT_COLOR[live?.susceptibility.level ?? "Not Assessed"]}`}>
                  {loading && !live ? "…" : live?.susceptibility.level ?? "Not Assessed"}
                </div>
                <div className="text-[10px] text-[#5C627A] mt-0.5">Est. Susceptibility</div>
              </button>

              <button
                type="button"
                onClick={() => onOpenModal({ type: "kpi", kpi: "rainfall" })}
                className="text-left rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-3 shadow-2xs cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5C627A]">
                  <CloudRain size={13} className="text-[#439BD5]" />
                  <span>Live Rainfall</span>
                </div>
                <div className="mt-1.5 flex items-end justify-between gap-1">
                  <span className="font-serif font-bold text-lg text-[#252A40] tabular-nums">
                    {live?.rainfall.currentIntensityMmH !== null && live?.rainfall.currentIntensityMmH !== undefined
                      ? `${live.rainfall.currentIntensityMmH} mm/h`
                      : loading
                      ? "…"
                      : "N/A"}
                  </span>
                  <div className="flex items-end gap-[2px] h-5 shrink-0" aria-hidden="true">
                    {(trendBars.length > 0 ? trendBars.slice(-5) : Array.from({ length: 5 }, () => ({ mm: 0 }))).map((b, i) => (
                      <span
                        key={i}
                        style={{ height: `${b.mm !== null ? Math.max(18, Math.round((b.mm / maxTrend) * 100)) : 18}%` }}
                        className={`w-1 rounded-xs ${b.mm && b.mm > 0 ? "bg-[#439BD5]" : "bg-[#4D7546]/45"}`}
                      />
                    ))}
                  </div>
                </div>
                <div className="text-[10px] text-[#5C627A] mt-0.5">
                  24h: {live?.rainfall.prev24hMm !== null && live?.rainfall.prev24hMm !== undefined ? `${live.rainfall.prev24hMm} mm` : "N/A"}
                </div>
              </button>
            </div>

            {/* 7 & 8. Compact Interactive 3D Map + Expand Button */}
            <DrainSafeMap
              latitude={latitude}
              longitude={longitude}
              locationName={locationName}
              mode={mode}
              selectedYear={selectedYear}
              payload={payload}
              deviceLocation={deviceLocation}
              isTracking={isTracking}
              compact={true}
              expanded={false}
              onToggleExpand={() => setMapExpanded(true)}
              onMapClick={onMapClick}
              onUseMyLocation={onUseMyLocation}
              onRecenter={onRecenter}
              onSelectPocket={onSelectPocket}
            />

            {/* 9, 10, 11, 12. Selected Area Details Card */}
            <div className="rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E2DFD3]">
                <button
                  type="button"
                  onClick={() => onOpenModal({ type: "location" })}
                  className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                >
                  <MapPin size={16} className="text-[#D95A4A] shrink-0" />
                  <span className="font-serif font-bold text-base text-[#252A40] truncate">
                    {locationName}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  className="p-1 text-[#5C627A] cursor-pointer"
                  aria-label="Bookmark area"
                >
                  <Star size={16} className={isFavorite ? "fill-[#E8A439] text-[#E8A439]" : ""} />
                </button>
              </div>

              <div className="divide-y divide-[#E2DFD3] text-xs mt-1">
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#5C627A]">Current Status</span>
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-bold ${RISK_BADGE_STYLE[activeStatusTier]}`}>
                    {activeStatusTier === "Not Assessed" ? "Not Assessed" : `${activeStatusTier} Risk`}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#5C627A]">Worst Month</span>
                  <span className="font-semibold text-[#252A40]">
                    {mode === "by_year"
                      ? histYear?.worstMonth ?? "Not Available"
                      : merge?.worstMonth ?? "Not Available"}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#5C627A]">Avg. Standing Water Duration</span>
                  <span className="font-semibold text-[#5C627A]">Not Available</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenModal({ type: "kpi", kpi: "area_details" })}
                className="mt-2.5 w-full rounded-xl bg-[#E5EEDB] text-[#4D7546] py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Elevation, Forecast &amp; Advisory</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </>
        )}

        {/* SUB-VIEW: ARCHIVE */}
        {subView === "archive" && (
          <div className="space-y-3.5">
            <div className="rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif font-bold text-base">
                  Historical Archive ({mode === "five_year_merge" ? "2021–2025" : selectedYear})
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenModal({ type: "report", year: mode === "five_year_merge" ? "merge" : selectedYear })}
                  className="text-xs font-bold text-[#4D7546] cursor-pointer"
                >
                  Full Report →
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-[#F4F1E7] border border-[#E2DFD3]">
                  <div className="text-[#5C627A]">Annual Rainfall</div>
                  <div className="font-bold text-sm mt-0.5">
                    {histYear?.annualRainfallMm !== null && histYear?.annualRainfallMm !== undefined
                      ? `${histYear.annualRainfallMm} mm`
                      : "Unavailable"}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F4F1E7] border border-[#E2DFD3]">
                  <div className="text-[#5C627A]">5-Yr Recurrence</div>
                  <div className="font-bold text-sm mt-0.5">{merge?.recurrenceLabel ?? "Unavailable"}</div>
                </div>
              </div>

              {/* 12-Month Bars */}
              <div className="h-[140px] flex items-end justify-between gap-1 pt-4">
                {activeTimeline.map((bar) => (
                  <button
                    key={bar.monthIndex}
                    type="button"
                    onClick={() => onOpenModal({ type: "month", month: bar, year: selectedYear })}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-1 cursor-pointer"
                  >
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        style={{
                          height: `${bar.rainfallMm !== null ? Math.max(10, Math.round((bar.rainfallMm / maxBarRain) * 100)) : 10}%`,
                          backgroundColor: BAR_COLOR[bar.severity],
                        }}
                        className="w-full rounded-t-sm"
                      />
                    </div>
                    <span className="text-[9px] text-[#5C627A]">{bar.monthShort.slice(0, 1)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-4 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-serif font-bold text-sm">Heavy-Rain Episodes ({selectedYear})</h3>
                <button
                  type="button"
                  onClick={() => onOpenModal({ type: "events", year: selectedYear })}
                  className="text-xs font-bold text-[#4D7546] cursor-pointer"
                >
                  View All →
                </button>
              </div>
              {(histYear?.episodes ?? []).slice(0, 3).map((ep) => (
                <div key={ep.date} className="flex items-center justify-between py-2 border-b border-[#E2DFD3]/60 last:border-0 text-xs">
                  <div>
                    <div className="font-semibold text-[#D95A4A]">{ep.event}</div>
                    <div className="text-[11px] text-[#5C627A]">{ep.date} · Depth: Not Available</div>
                  </div>
                  <span className="font-bold">{ep.rainfallMm} mm</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SUB-VIEW: INSIGHTS (All 6 KPIs, Correlation, 5-Yr Merge, Forecast, Recommendations) */}
        {subView === "insights" && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onOpenModal({ type: "kpi", kpi: "pockets" })}
                className="text-left rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-3 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-[11px] text-[#5C627A]">
                  <AlertTriangle size={13} className="text-[#D95A4A]" />
                  <span>High-Risk Pockets</span>
                </div>
                <div className="font-serif font-bold text-lg mt-1">
                  {live?.highRiskPockets.status === "Assessed" ? live.highRiskPockets.count : "Not Assessed"}
                </div>
              </button>
              <button
                type="button"
                onClick={() => onOpenModal({ type: "kpi", kpi: "flood_watch" })}
                className="text-left rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-3 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-[11px] text-[#5C627A]">
                  <Shield size={13} className="text-[#4D7546]" />
                  <span>Flood Watch</span>
                </div>
                <div className="font-serif font-bold text-sm text-[#B87A14] mt-1">Not Connected</div>
              </button>
              <button
                type="button"
                onClick={() => onOpenModal({ type: "kpi", kpi: "runoff" })}
                className="text-left rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-3 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-[11px] text-[#5C627A]">
                  <Layers size={13} className="text-[#439BD5]" />
                  <span>Surface Runoff</span>
                </div>
                <div className="font-serif font-bold text-lg mt-1">
                  {live?.surfaceRunoff.estimatedMm !== null && live?.surfaceRunoff.estimatedMm !== undefined
                    ? `${live.surfaceRunoff.estimatedMm} mm`
                    : "Not Assessed"}
                </div>
              </button>
              <button
                type="button"
                onClick={() => onOpenModal({ type: "kpi", kpi: "drainage" })}
                className="text-left rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-3 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-[11px] text-[#5C627A]">
                  <Network size={13} className="text-[#4D7546]" />
                  <span>Drainage Efficiency</span>
                </div>
                <div className="font-serif font-bold text-sm text-[#5C627A] mt-1">Unavailable</div>
              </button>
            </div>

            <div className="rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] p-4 space-y-2 text-xs">
              <div className="font-serif font-bold text-sm">Rainfall Correlation &amp; 5-Year Merge</div>
              <div className="flex justify-between">
                <span className="text-[#5C627A]">Correlation ({selectedYear})</span>
                <span className="font-bold">
                  {histYear?.correlation.pearsonR !== null && histYear?.correlation.pearsonR !== undefined
                    ? `r = ${histYear.correlation.pearsonR} (${histYear.correlation.sampleSize} pts)`
                    : "Insufficient data"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5C627A]">5-Year Merged Risk</span>
                <span className="font-bold">{merge?.mergedRiskLevel ?? "Not Assessed"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5C627A]">High-Risk Months</span>
                <span className="font-bold">{merge?.highRiskMonthsRange ?? "Not Available"}</span>
              </div>
            </div>

            <div className="rounded-2xl bg-[#E5EEDB] border border-[#4D7546]/25 p-4 space-y-1.5 text-xs">
              <div className="font-serif font-bold text-sm text-[#252A40]">Recommendations</div>
              {(live?.advisory.recommendations ?? []).map((rec, i) => (
                <p key={i} className="text-[#252A40] leading-relaxed">• {rec}</p>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Expanded 3D Map Overlay */}
      {mapExpanded && (
        <div className="fixed inset-0 z-[10040] bg-[#1E293B] flex flex-col">
          <div className="bg-[#FCFAF4] border-b border-[#E2DFD3] px-4 py-2.5 flex items-center justify-between">
            <span className="font-serif font-bold text-sm text-[#252A40] truncate">
              DrainSafe 3D · {locationName}
            </span>
            <button
              type="button"
              onClick={() => setMapExpanded(false)}
              className="p-1.5 rounded-lg bg-[#E5EEDB] text-[#252A40] cursor-pointer"
              aria-label="Close expanded map"
            >
              <X size={18} />
            </button>
          </div>
          <div className="flex-1">
            <DrainSafeMap
              latitude={latitude}
              longitude={longitude}
              locationName={locationName}
              mode={mode}
              selectedYear={selectedYear}
              payload={payload}
              deviceLocation={deviceLocation}
              isTracking={isTracking}
              compact={false}
              expanded={true}
              onToggleExpand={() => setMapExpanded(false)}
              onMapClick={onMapClick}
              onUseMyLocation={onUseMyLocation}
              onRecenter={onRecenter}
              onSelectPocket={onSelectPocket}
            />
          </div>
        </div>
      )}

      {/* 13. Fixed Mobile Bottom Navigation */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 bg-[#FCFAF4]/95 backdrop-blur-md border-t border-[#E2DFD3] px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-4"
        aria-label="DrainSafe mobile navigation"
      >
        <button
          type="button"
          onClick={() => onNavigateTab?.("analytics")}
          className="flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium text-[#5C627A] cursor-pointer"
        >
          <Home size={18} />
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={() => setSubView("map")}
          className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold cursor-pointer ${
            subView === "map" ? "text-[#4D7546]" : "text-[#5C627A]"
          }`}
        >
          <MapIcon size={18} />
          <span>Map</span>
        </button>
        <button
          type="button"
          onClick={() => setSubView("archive")}
          className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold cursor-pointer ${
            subView === "archive" ? "text-[#4D7546]" : "text-[#5C627A]"
          }`}
        >
          <Archive size={18} />
          <span>Archive</span>
        </button>
        <button
          type="button"
          onClick={() => setSubView("insights")}
          className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold cursor-pointer ${
            subView === "insights" ? "text-[#4D7546]" : "text-[#5C627A]"
          }`}
        >
          <BarChart3 size={18} />
          <span>Insights</span>
        </button>
      </nav>
    </div>
  )
}
