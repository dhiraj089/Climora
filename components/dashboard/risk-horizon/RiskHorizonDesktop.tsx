"use client"

import React, { useMemo, useState } from "react"
import {
  RefreshCw,
  MapPin,
  Bell,
  TrendingUp,
  Layers,
  Crosshair,
  Search,
  ChevronRight,
  Calendar,
  BarChart2,
  ShieldCheck,
  User,
  Car,
  Building2,
  AlertCircle,
  Thermometer,
  Wind,
  CloudRain,
  Snowflake,
  Info,
  Map as MapIcon,
} from "lucide-react"
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts"
import { getAllIndiaLocations } from "@/lib/environment/india-registry"
import type {
  RiskHazardFilter,
  RiskHorizonPayload,
  RiskHorizonScope,
  RiskHotspotPoint,
  RiskSeason,
} from "@/lib/environment/risk-horizon-types"
import { RiskHorizonMap } from "./RiskHorizonMap"
import type { RiskHorizonModalState } from "./RiskHorizonModals"
import {
  HazardIcon,
  MONTHS_LIST,
  RiskHorizonEmblem,
  SeasonIcon,
  formatIstTimestamp,
  severityBadgeClass,
  severityLabel,
} from "./RiskHorizonShared"

interface RiskHorizonDesktopProps {
  payload: RiskHorizonPayload
  scope: RiskHorizonScope
  selectedSeason: RiskSeason
  selectedMonth: number
  riskFilter: RiskHazardFilter
  selectedHotspotId: string | null
  focusTarget: { latitude: number; longitude: number; zoom?: number; seq: number } | null
  refreshing: boolean
  elapsedSec: number
  isMapExpanded: boolean
  onToggleMapExpand: () => void
  onRefresh: () => void
  onScopeChange: (scope: RiskHorizonScope) => void
  onSeasonChange: (season: RiskSeason) => void
  onMonthChange: (month: number) => void
  onRiskFilterChange: (filter: RiskHazardFilter) => void
  onSelectHotspot: (hotspot: RiskHotspotPoint) => void
  onSelectRegionSearch: (loc: {
    latitude: number
    longitude: number
    displayName: string
    city: string
    state: string
  }) => void
  onRequestDeviceLocation: () => void
  onRecenterMap: () => void
  onOpenModal: (modal: RiskHorizonModalState) => void
}

const DESKTOP_RISK_FILTERS: Array<{ id: RiskHazardFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "combined", label: "Combined" },
  { id: "heat", label: "Heat" },
  { id: "cold", label: "Cold" },
  { id: "rain", label: "Rain" },
  { id: "flood", label: "Flood" },
  { id: "air_quality", label: "Air Quality" },
]

const SEASONS: Array<{ id: RiskSeason; label: string }> = [
  { id: "winter", label: "Winter" },
  { id: "summer", label: "Summer" },
  { id: "monsoon", label: "Monsoon" },
  { id: "post_monsoon", label: "Post-Monsoon" },
]

export function RiskHorizonDesktop({
  payload,
  scope,
  selectedSeason,
  selectedMonth,
  riskFilter,
  selectedHotspotId,
  focusTarget,
  refreshing,
  elapsedSec,
  isMapExpanded,
  onToggleMapExpand,
  onRefresh,
  onScopeChange,
  onSeasonChange,
  onMonthChange,
  onRiskFilterChange,
  onSelectHotspot,
  onSelectRegionSearch,
  onRequestDeviceLocation,
  onRecenterMap,
  onOpenModal,
}: RiskHorizonDesktopProps) {
  const [regionQuery, setRegionQuery] = useState("")
  const [searchFocused, setSearchFocused] = useState(false)

  const allIndiaLocations = useMemo(() => getAllIndiaLocations(), [])
  const searchMatches = useMemo(() => {
    const q = regionQuery.trim().toLowerCase()
    if (!q) return []
    return allIndiaLocations
      .filter(
        (l) =>
          l.cityName.toLowerCase().includes(q) ||
          (l.stateName ?? "").toLowerCase().includes(q) ||
          (l.districtName ?? "").toLowerCase().includes(q)
      )
      .slice(0, 8)
  }, [allIndiaLocations, regionQuery])

  // Filter detected risks list by active riskFilter
  const filteredDetectedRisks = useMemo(() => {
    if (riskFilter === "all") return payload.detectedRisks
    if (riskFilter === "combined") return payload.detectedRisks.filter((r) => r.isCombined)
    return payload.detectedRisks.filter(
      (r) => r.activeHazards.includes(riskFilter) || r.dominantHazard === riskFilter
    )
  }, [payload.detectedRisks, riskFilter])

  const donutData = useMemo(() => {
    const nonZero = payload.distribution.slices.filter((s) => s.count > 0)
    if (nonZero.length === 0) {
      return [{ category: "none", label: "Baseline", count: 1, pct: 100, colorHex: "#D5DCD4" }]
    }
    return nonZero
  }, [payload.distribution.slices])

  return (
    <div className="space-y-4 pb-4">
      {/* 1. Risk Horizon Heading Card */}
      <section className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] px-5 py-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <RiskHorizonEmblem className="h-11 w-11" />
            <h1 className="font-serif text-[26px] font-bold tracking-tight text-[#25283C] shrink-0">
              Risk Horizon
            </h1>
            <div className="hidden lg:block h-8 w-px bg-[#DFDDD0] shrink-0" />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[#2E3248] leading-snug">
                Seasonal risk hotspots across India and your live location
              </p>
              <p className="text-[11.5px] text-[#5C627A] leading-snug">
                Track where heat, cold, rainfall, flood and air-quality risks are most active by month, season and region.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-[#C7D7CC] bg-[#EEF4F0] px-3.5 py-2 text-xs font-semibold text-[#2A513B] hover:bg-[#E1ECE5] disabled:opacity-60 transition-colors shadow-2xs cursor-pointer"
            >
              <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />
              <span>{refreshing ? "Scanning…" : "Scan & Refresh"}</span>
            </button>
            <div className="text-right text-[11px] text-[#5C627A] leading-tight">
              <div>Last updated: {formatIstTimestamp(payload.lastUpdatedIso)}</div>
              <div className="text-[10px] text-[#7A8196]">
                {elapsedSec < 60 ? `Updated ${elapsedSec}s ago` : `Updated ${Math.floor(elapsedSec / 60)}m ago`}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Six Horizontal Desktop KPI Cards */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {/* Card 1: Active Risk Zones */}
        <button
          type="button"
          onClick={() => onOpenModal({ type: "all_risks" })}
          className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-3.5 text-left shadow-xs hover:border-[#84A59D] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#5C627A]">
            <MapPin size={14} className="text-[#C8664B] shrink-0" />
            <span className="truncate">Active Risk Zones</span>
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#25283C] tabular-nums">
            {payload.kpis.activeRiskZones.count}
          </div>
          <div className="mt-1 inline-flex items-center rounded-md bg-[#E6F1E9] px-2 py-0.5 text-[10.5px] font-semibold text-[#2D6A45]">
            {payload.kpis.activeRiskZones.comparisonText}
          </div>
        </button>

        {/* Card 2: Dominant Seasonal Risk */}
        <button
          type="button"
          onClick={() => onOpenModal({ type: "kpi_detail", kpiId: "dominant" })}
          className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-3.5 text-left shadow-xs hover:border-[#84A59D] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#5C627A]">
            <HazardIcon hazard={payload.kpis.dominantSeasonalRisk.hazard} size={14} className="shrink-0" />
            <span className="truncate">Dominant Seasonal Risk</span>
          </div>
          <div className="mt-1.5 text-[15px] font-bold text-[#25283C] leading-snug">
            {payload.kpis.dominantSeasonalRisk.title}
          </div>
          <div className="mt-1 text-[11px] text-[#5C627A]">
            {payload.kpis.dominantSeasonalRisk.periodLabel}
          </div>
        </button>

        {/* Card 3: Live Location Risk */}
        <button
          type="button"
          onClick={() => onOpenModal({ type: "my_location" })}
          className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-3.5 text-left shadow-xs hover:border-[#84A59D] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#5C627A]">
            <Crosshair size={14} className="text-[#B85C43] shrink-0" />
            <span className="truncate">Live Location Risk</span>
          </div>
          <div className="mt-1.5">
            <span className={`inline-block rounded-md px-2.5 py-0.5 text-sm font-bold ${severityBadgeClass(payload.kpis.liveLocationRisk.severity)}`}>
              {severityLabel(payload.kpis.liveLocationRisk.severity)}
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-[#5C627A] truncate">
            {payload.kpis.liveLocationRisk.locationLabel}
          </div>
        </button>

        {/* Card 4: Alerts Next 7 Days */}
        <button
          type="button"
          onClick={() => onOpenModal({ type: "alerts", window: "7d" })}
          className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-3.5 text-left shadow-xs hover:border-[#84A59D] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#5C627A]">
            <Bell size={14} className="text-[#C85A4B] shrink-0" />
            <span className="truncate">Alerts Next 7 Days</span>
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#25283C] tabular-nums">
            {payload.kpis.alertsNext7Days.count}
          </div>
          <div className="mt-1 inline-flex items-center rounded-md bg-[#FCE7E2] px-2 py-0.5 text-[10.5px] font-semibold text-[#B5412F]">
            {payload.kpis.alertsNext7Days.comparisonText}
          </div>
        </button>

        {/* Card 5: 5-Year Trend */}
        <button
          type="button"
          onClick={() => onOpenModal({ type: "historical", initialTab: "trend" })}
          className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-3.5 text-left shadow-xs hover:border-[#84A59D] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#5C627A]">
            <TrendingUp size={14} className="text-[#3D6B4F] shrink-0" />
            <span className="truncate">5-Year Trend</span>
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#25283C] tabular-nums">
            {payload.kpis.fiveYearTrend.displayValue}
          </div>
          <div className="mt-1 text-[10.5px] text-[#5C627A] truncate">
            {payload.kpis.fiveYearTrend.metricLabel}
          </div>
        </button>

        {/* Card 6: India Coverage */}
        <button
          type="button"
          onClick={() => onOpenModal({ type: "kpi_detail", kpiId: "coverage" })}
          className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-3.5 text-left shadow-xs hover:border-[#84A59D] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#5C627A]">
            <Layers size={14} className="text-[#3D6B4F] shrink-0" />
            <span className="truncate">India Coverage</span>
          </div>
          <div className="mt-1.5 text-[17px] font-bold text-[#25283C] leading-snug">
            {payload.coverage.coverageLabel}
          </div>
          <div className="mt-1 text-[10.5px] text-[#5C627A] truncate">
            {payload.coverage.coverageSubtext}
          </div>
        </button>
      </section>

      {/* 3. Scope, Season, Month & Risk Type, Region Search Controls */}
      <section className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] px-4 py-3 shadow-xs space-y-2.5">
        {/* Row 1: Scope | Season | Month */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          {/* Scope */}
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#3D405B] flex items-center gap-1">
              Scope
              <Info size={12} className="text-[#84A59D]" />
            </span>
            <div className="inline-flex items-center rounded-full border border-[#DCD9CA] bg-white p-0.5">
              <button
                type="button"
                onClick={() => onScopeChange("india")}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer ${
                  scope === "india" ? "bg-[#3D6B4F] text-white shadow-2xs" : "text-[#3D405B] hover:bg-[#F2EFE4]"
                }`}
              >
                <MapIcon size={12} />
                <span>All India</span>
              </button>
              <button
                type="button"
                onClick={() => onScopeChange("live")}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer ${
                  scope === "live" ? "bg-[#3D6B4F] text-white shadow-2xs" : "text-[#3D405B] hover:bg-[#F2EFE4]"
                }`}
              >
                <Crosshair size={12} />
                <span>Live Location</span>
              </button>
            </div>
          </div>

          <div className="hidden xl:block h-5 w-px bg-[#DFDDD0]" />

          {/* Season */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-[#3D405B] mr-0.5">Season</span>
            {SEASONS.map((s) => {
              const active = selectedSeason === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSeasonChange(s.id)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? "border-[#3D6B4F] bg-[#3D6B4F] text-white shadow-2xs"
                      : "border-[#DCD9CA] bg-white text-[#3D405B] hover:bg-[#F2EFE4]"
                  }`}
                >
                  <SeasonIcon season={s.id} size={12} />
                  <span>{s.label}</span>
                </button>
              )
            })}
          </div>

          <div className="hidden xl:block h-5 w-px bg-[#DFDDD0]" />

          {/* All 12 Months */}
          <div className="flex flex-wrap items-center gap-1">
            <span className="font-semibold text-[#3D405B] mr-1">Month</span>
            <div className="inline-flex flex-wrap items-center rounded-xl border border-[#DCD9CA] bg-white p-0.5">
              {MONTHS_LIST.map((m) => {
                const active = selectedMonth === m.num
                return (
                  <button
                    key={m.num}
                    type="button"
                    onClick={() => onMonthChange(m.num)}
                    title={
                      m.num === payload.currentIstMonth
                        ? `${m.full} (Current Live Month)`
                        : `${m.full} (2021–2025 Historical Pattern)`
                    }
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-[#3D6B4F] text-white shadow-2xs"
                        : "text-[#4E546B] hover:bg-[#F2EFE4]"
                    }`}
                  >
                    {m.short}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Row 2: Risk Type | Region Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#ECEAE0] text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-[#3D405B] mr-1">Risk Type</span>
            {DESKTOP_RISK_FILTERS.map((rf) => {
              const active = riskFilter === rf.id
              return (
                <button
                  key={rf.id}
                  type="button"
                  onClick={() => onRiskFilterChange(rf.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? "border-[#3D6B4F] bg-[#3D6B4F] text-white shadow-2xs"
                      : "border-[#DCD9CA] bg-white text-[#3D405B] hover:bg-[#F2EFE4]"
                  }`}
                >
                  <HazardIcon hazard={rf.id} size={12} className={active ? "!text-white" : ""} />
                  <span>{rf.label}</span>
                </button>
              )
            })}
          </div>

          {/* Region Search */}
          <div className="relative flex items-center gap-2 min-w-[260px] flex-1 max-w-[380px]">
            <span className="font-semibold text-[#3D405B] shrink-0">Region</span>
            <div className="relative flex-1">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]" />
              <input
                type="text"
                value={regionQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setRegionQuery(e.target.value)}
                placeholder="Search state, district or city (e.g., Delhi, Kerala, Thane)"
                className="w-full rounded-full border border-[#DCD9CA] bg-white py-1.5 pl-8 pr-3 text-[11.5px] text-[#25283C] placeholder:text-[#7A8196] focus:border-[#3D6B4F] focus:outline-none"
              />
              {searchFocused && searchMatches.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-30 mt-1 rounded-xl border border-[#D8D6C8] bg-white py-1 shadow-xl max-h-64 overflow-y-auto">
                  {searchMatches.map((loc) => (
                    <button
                      key={loc.locationId}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        onSelectRegionSearch({
                          latitude: loc.latitude,
                          longitude: loc.longitude,
                          displayName: loc.displayName,
                          city: loc.cityName,
                          state: loc.stateName ?? "India",
                        })
                        setRegionQuery(loc.displayName)
                        setSearchFocused(false)
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 text-left text-xs hover:bg-[#EFF6F1] cursor-pointer"
                    >
                      <span className="font-semibold text-[#24273A] truncate">
                        {loc.cityName}, {loc.stateName}
                      </span>
                      <span className="text-[10px] text-[#5C627A] shrink-0 ml-2">
                        {loc.districtName ?? loc.regionType}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Historical Month Banner when viewing non-current month */}
        {payload.isHistoricalMonthView && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6D4A7] bg-[#FBF4E1] px-3 py-1.5 text-[11px] text-[#7A5912]">
            <span>
              <strong>Historical Seasonal Pattern ({MONTHS_LIST[selectedMonth - 1]?.full}):</strong>{" "}
              Showing 2021–2025 Synthetic Development Archive monthly patterns — not live current weather.
            </span>
            <button
              type="button"
              onClick={() => onMonthChange(payload.currentIstMonth)}
              className="font-bold underline hover:text-[#4F390A] cursor-pointer"
            >
              Return to Current Month ({MONTHS_LIST[payload.currentIstMonth - 1]?.short})
            </button>
          </div>
        )}
      </section>

      {/* 4. Central 3-Column Visual Grid: Map | Detected Seasonal Risks | My Location */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Large Satellite Map */}
        <div className={isMapExpanded ? "lg:col-span-12" : "lg:col-span-6 xl:col-span-6"}>
          <RiskHorizonMap
            hotspots={payload.hotspots}
            scope={scope}
            riskFilter={riskFilter}
            selectedHotspotId={selectedHotspotId}
            focusTarget={focusTarget}
            userLocation={{
              latitude: payload.myLocation.latitude,
              longitude: payload.myLocation.longitude,
              label: payload.myLocation.displayName,
            }}
            isExpanded={isMapExpanded}
            onToggleExpand={onToggleMapExpand}
            onScopeChange={onScopeChange}
            onSelectHotspot={onSelectHotspot}
            onRecenter={onRecenterMap}
          />
        </div>

        {/* Detected Seasonal Risks Panel */}
        <div
          className={`${
            isMapExpanded ? "lg:col-span-7" : "lg:col-span-3 xl:col-span-3"
          } flex flex-col rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-4 shadow-xs`}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <AlertCircle size={15} className="text-[#C8664B] shrink-0" />
              <h2 className="font-serif text-[15px] font-bold text-[#25283C] truncate">
                Detected Seasonal Risks ({filteredDetectedRisks.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenModal({ type: "all_risks" })}
              className="text-[11px] font-semibold text-[#3D6B4F] hover:underline shrink-0 cursor-pointer"
            >
              View All
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto max-h-[395px] pr-0.5">
            {filteredDetectedRisks.length === 0 ? (
              <div className="rounded-xl border border-[#E6E3D7] bg-white p-5 text-center text-xs text-[#5C627A]">
                No elevated risks match the selected filter right now.
              </div>
            ) : (
              filteredDetectedRisks.slice(0, 6).map((risk) => (
                <button
                  key={risk.locationId}
                  type="button"
                  onClick={() => onSelectHotspot(risk)}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    selectedHotspotId === risk.locationId
                      ? "border-[#3D6B4F] bg-[#EFF6F1]"
                      : "border-[#E6E3D7] bg-white hover:border-[#84A59D]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F3EA]">
                      <HazardIcon hazard={risk.dominantHazard} size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] font-bold text-[#25283C] truncate">
                        {risk.cityName}, {risk.stateName}
                      </div>
                      <div className="text-[10.5px] text-[#5C627A] truncate">
                        {risk.hazardTitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11.5px] font-bold text-[#25283C] tabular-nums">
                      {risk.primaryDisplayValue}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${severityBadgeClass(
                        risk.severity
                      )}`}
                    >
                      {severityLabel(risk.severity, true)}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* My Location Panel (Always anchored to user's personal location) */}
        <div
          className={`${
            isMapExpanded ? "lg:col-span-5" : "lg:col-span-3 xl:col-span-3"
          } flex flex-col justify-between rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-4 shadow-xs`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <MapPin size={15} className="text-[#3D6B4F]" />
                <h2 className="font-serif text-[15px] font-bold text-[#25283C]">My Location</h2>
              </div>
              <button
                type="button"
                onClick={onRequestDeviceLocation}
                title="Locate / Recenter on my device GPS"
                aria-label="Use my live device location"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#DCD9CA] bg-white text-[#3D6B4F] hover:bg-[#EFF6F1] transition-colors cursor-pointer"
              >
                <Crosshair size={13} />
              </button>
            </div>

            <div>
              <div className="text-[15px] font-bold text-[#25283C]">
                {payload.myLocation.displayName}
              </div>
              <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-[#EFF4E8] px-2.5 py-1 text-xs font-semibold text-[#3D405B]">
                <span>Current Risk:</span>
                <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${severityBadgeClass(payload.myLocation.currentRisk)}`}>
                  {severityLabel(payload.myLocation.currentRisk)}
                </span>
              </div>
            </div>

            <div className="divide-y divide-[#ECEAE0] rounded-xl border border-[#E6E3D7] bg-white px-3 text-xs">
              <div className="flex items-center justify-between py-2.5">
                <span className="flex items-center gap-1.5 text-[#5C627A]">
                  <Thermometer size={13} className="text-[#E97B3A]" />
                  <span>{payload.myLocation.tempLabel}</span>
                </span>
                <span className="font-bold text-[#25283C] tabular-nums">
                  {payload.myLocation.tempValueC !== null ? `${payload.myLocation.tempValueC.toFixed(1)} °C` : "Unavailable"}
                </span>
              </div>

              <div className="flex items-center justify-between py-2.5">
                <span className="flex items-center gap-1.5 text-[#5C627A]">
                  <Wind size={13} className="text-[#8B5CF6]" />
                  <span>Air Quality (AQI)</span>
                </span>
                <span className="font-bold text-[#25283C] tabular-nums">
                  {payload.myLocation.usAqi !== null
                    ? `${payload.myLocation.usAqi} (${payload.myLocation.usAqiCategory ?? "US"})`
                    : "Not Assessed"}
                </span>
              </div>

              <div className="flex items-center justify-between py-2.5">
                <span className="flex items-center gap-1.5 text-[#5C627A]">
                  <CloudRain size={13} className="text-[#2E7DD1]" />
                  <span>Rain (24h)</span>
                </span>
                <span className="font-bold text-[#25283C] tabular-nums">
                  {payload.myLocation.rain24hMm !== null ? `${payload.myLocation.rain24hMm.toFixed(1)} mm` : "Unavailable"}
                </span>
              </div>

              <div className="flex items-center justify-between py-2.5">
                <span className="flex items-center gap-1.5 text-[#5C627A]">
                  <Snowflake size={13} className="text-[#4A90D9]" />
                  <span>Cold Risk</span>
                </span>
                <span className="font-bold text-[#25283C]">
                  {severityLabel(payload.myLocation.coldRisk)}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenModal({ type: "my_location" })}
            className="mt-3 w-full inline-flex items-center justify-center gap-1 rounded-xl border border-[#D8D6C8] bg-white py-2 text-xs font-semibold text-[#2E5740] hover:bg-[#EFF6F1] transition-colors cursor-pointer"
          >
            <span>View detailed local outlook</span>
            <ChevronRight size={14} />
          </button>
        </div>
      </section>

      {/* 5. Five Bottom Analytical Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3.5">
        {/* Card 1: Risk Type Distribution */}
        <div className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-1.5 mb-2">
            <Info size={14} className="text-[#5C627A]" />
            <h3 className="font-serif text-[14px] font-bold text-[#25283C]">Risk Type Distribution</h3>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative h-[126px] w-[126px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="count"
                    nameKey="label"
                    innerRadius={38}
                    outerRadius={56}
                    paddingAngle={2}
                    onClick={(_, index) => {
                      const item = donutData[index]
                      if (item?.category && item.category !== "none") {
                        onRiskFilterChange(item.category as RiskHazardFilter)
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {donutData.map((entry) => (
                      <Cell key={entry.category} fill={entry.colorHex} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-bold text-[#25283C] leading-none tabular-nums">
                  {payload.distribution.totalUniqueZones}
                </span>
                <span className="text-[9.5px] font-medium text-[#5C627A] mt-0.5">Risk Zones</span>
              </div>
            </div>

            <div className="flex-1 space-y-1 text-[11px]">
              {payload.distribution.slices.map((s) => (
                <button
                  key={s.category}
                  type="button"
                  onClick={() => onRiskFilterChange(s.category)}
                  className={`w-full flex items-center justify-between rounded px-1 py-0.5 hover:bg-[#EFECE1] transition-colors cursor-pointer ${
                    riskFilter === s.category ? "bg-[#E6F0E8] font-bold" : ""
                  }`}
                >
                  <span className="flex items-center gap-1 truncate text-[#3D405B]">
                    <HazardIcon hazard={s.category} size={11} />
                    <span className="truncate">{s.label}</span>
                  </span>
                  <span className="font-bold text-[#25283C] tabular-nums">{s.pct}%</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Card 2: 7-Day Risk Outlook */}
        <div className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-4 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <Calendar size={14} className="text-[#3D6B4F]" />
              <h3 className="font-serif text-[14px] font-bold text-[#25283C]">7-Day Risk Outlook</h3>
            </div>
            <p className="text-[11px] text-[#5C627A] mt-0.5">
              Next 7 days ({scope === "live" ? payload.myLocation.cityName : "All India"})
            </p>
          </div>

          <div className="grid grid-cols-7 gap-1 mt-3">
            {payload.sevenDayOutlook.map((day) => (
              <button
                key={day.dateIso}
                type="button"
                onClick={() => onOpenModal({ type: "day_outlook", day })}
                className="flex flex-col items-center rounded-xl border border-[#E6E3D7] bg-white px-0.5 py-2 hover:border-[#3D6B4F] transition-colors cursor-pointer"
              >
                <span className="text-[10px] font-bold text-[#25283C]">{day.dayShort}</span>
                <span className="text-[9px] text-[#5C627A] leading-tight">{day.dateLabel.split(" ")[1]}</span>
                <div className="my-2">
                  <HazardIcon hazard={day.dominantHazard} size={13} />
                </div>
                <span className={`rounded px-1 py-0.5 text-[9px] font-bold ${severityBadgeClass(day.severity)}`}>
                  {severityLabel(day.severity, true)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Card 3: 5-Year Seasonal Pattern */}
        <div
          onClick={() => onOpenModal({ type: "historical", initialTab: "trend" })}
          className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-4 shadow-xs flex flex-col justify-between cursor-pointer hover:border-[#84A59D] transition-colors"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <TrendingUp size={14} className="text-[#3D6B4F]" />
                <h3 className="font-serif text-[14px] font-bold text-[#25283C]">5-Year Seasonal Pattern</h3>
              </div>
              <p className="text-[10.5px] text-[#5C627A] mt-0.5">
                Qualifying hazard days ({payload.historical.provenance})
              </p>
            </div>
          </div>

          <div className="h-[115px] w-full mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={payload.historical.fiveYearPattern} margin={{ top: 5, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E5D8" />
                <XAxis dataKey="year" tick={{ fontSize: 10, fill: "#5C627A" }} />
                <YAxis tick={{ fontSize: 10, fill: "#5C627A" }} />
                <Tooltip contentStyle={{ fontSize: 11, borderRadius: 10 }} />
                <Line type="monotone" dataKey="heatDays" name="Heat" stroke="#E97B3A" strokeWidth={2} dot={{ r: 2.5 }} />
                <Line type="monotone" dataKey="coldDays" name="Cold" stroke="#4A90D9" strokeWidth={2} dot={{ r: 2.5 }} />
                <Line type="monotone" dataKey="rainFloodDays" name="Rain/Flood" stroke="#2E8B57" strokeWidth={2} dot={{ r: 2.5 }} />
                <Line type="monotone" dataKey="airQualityDays" name="Air Quality" stroke="#8B5CF6" strokeWidth={2} dot={{ r: 2.5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[9.5px] text-[#5C627A]">
            <span className="flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-[#E97B3A]" />Heat</span>
            <span className="flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-[#4A90D9]" />Cold</span>
            <span className="flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-[#2E8B57]" />Rain/Flood</span>
            <span className="flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-[#8B5CF6]" />Air Quality</span>
          </div>
        </div>

        {/* Card 4: Most Affected Months */}
        <div
          onClick={() => onOpenModal({ type: "historical", initialTab: "months" })}
          className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-4 shadow-xs flex flex-col justify-between cursor-pointer hover:border-[#84A59D] transition-colors"
        >
          <div>
            <div className="flex items-center gap-1.5">
              <BarChart2 size={14} className="text-[#3D6B4F]" />
              <h3 className="font-serif text-[14px] font-bold text-[#25283C]">Most Affected Months</h3>
            </div>
            <p className="text-[10.5px] text-[#5C627A] mt-0.5">
              Share of qualifying hazard days (2021–2025)
            </p>
          </div>

          <div className="space-y-2.5 mt-3">
            {payload.historical.mostAffectedMonths.map((band) => (
              <div key={band.id} className="space-y-1">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="font-medium text-[#3D405B] truncate pr-1">
                    {band.label} ({band.hazardSummary})
                  </span>
                  <span className="font-bold text-[#25283C] tabular-nums shrink-0">{band.sharePct}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#EAE7DB] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${Math.max(4, band.sharePct)}%`, backgroundColor: band.colorHex }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Card 5: Recommended Actions */}
        <div className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-1.5 mb-2">
            <ShieldCheck size={14} className="text-[#3D6B4F]" />
            <h3 className="font-serif text-[14px] font-bold text-[#25283C]">Recommended Actions</h3>
          </div>

          <div className="space-y-2">
            {payload.recommendations.map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => onOpenModal({ type: "actions", groupId: group.id })}
                className="w-full flex items-center justify-between gap-2 rounded-xl border border-[#E6E3D7] bg-white px-2.5 py-2 text-left hover:border-[#3D6B4F] transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EFF6F1] text-[#3D6B4F] mt-0.5">
                    {group.id === "individuals" ? (
                      <User size={13} />
                    ) : group.id === "travelers" ? (
                      <Car size={13} />
                    ) : (
                      <Building2 size={13} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-bold text-[#25283C]">{group.desktopTitle}</div>
                    <div className="text-[10px] text-[#5C627A] line-clamp-2 leading-snug">
                      {group.shortSummary}
                    </div>
                  </div>
                </div>
                <ChevronRight size={13} className="text-[#84A59D] shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
