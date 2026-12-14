"use client"

import React, { useMemo, useState } from "react"
import {
  Bell,
  MapPin,
  ChevronDown,
  AlertTriangle,
  X,
  RefreshCw,
  Crosshair,
  Flame,
  Wind,
  CloudRain,
  TrendingUp,
  AlertCircle,
  Calendar,
  ShieldCheck,
  User,
  Car,
  Building2,
  ChevronRight,
  Home,
  Map as MapIcon,
  LayoutGrid,
  SlidersHorizontal,
} from "lucide-react"
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
} from "recharts"
import { ClimoraLogo } from "@/components/branding/ClimoraLogo"
import { CLIMORA_BRAND } from "@/lib/branding"
import type { TabId } from "../dashboard"
import type {
  RiskHazardFilter,
  RiskHorizonPayload,
  RiskHorizonScope,
  RiskHotspotPoint,
} from "@/lib/environment/risk-horizon-types"
import { RiskHorizonMap } from "./RiskHorizonMap"
import type { RiskHorizonModalState } from "./RiskHorizonModals"
import {
  HazardIcon,
  MONTHS_LIST,
  RiskHorizonEmblem,
  severityBadgeClass,
  severityLabel,
} from "./RiskHorizonShared"

interface RiskHorizonMobileProps {
  payload: RiskHorizonPayload
  scope: RiskHorizonScope
  selectedMonth: number
  riskFilter: RiskHazardFilter
  selectedHotspotId: string | null
  focusTarget: { latitude: number; longitude: number; zoom?: number; seq: number } | null
  refreshing: boolean
  isMapExpanded: boolean
  onToggleMapExpand: () => void
  onRefresh: () => void
  onScopeChange: (scope: RiskHorizonScope) => void
  onMonthChange: (month: number) => void
  onRiskFilterChange: (filter: RiskHazardFilter) => void
  onSelectHotspot: (hotspot: RiskHotspotPoint) => void
  onRecenterMap: () => void
  onOpenModal: (modal: RiskHorizonModalState) => void
  onNavigateTab?: (tab: TabId) => void
  onOpenMobileMenu?: () => void
}

const MOBILE_RISK_FILTERS: Array<{ id: RiskHazardFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "heat", label: "Heat" },
  { id: "cold", label: "Winter" },
  { id: "rain", label: "Rain" },
  { id: "flood", label: "Flood" },
  { id: "air_quality", label: "Air" },
  { id: "combined", label: "Combined" },
]

export function RiskHorizonMobile({
  payload,
  scope,
  selectedMonth,
  riskFilter,
  selectedHotspotId,
  focusTarget,
  refreshing,
  isMapExpanded,
  onToggleMapExpand,
  onRefresh,
  onScopeChange,
  onMonthChange,
  onRiskFilterChange,
  onSelectHotspot,
  onRecenterMap,
  onOpenModal,
  onNavigateTab,
  onOpenMobileMenu,
}: RiskHorizonMobileProps) {
  const [showBanner, setShowBanner] = useState(true)
  const [unreadCleared, setUnreadCleared] = useState(false)

  const hasAlerts = payload.next48hAlerts.length > 0 && !unreadCleared

  const filteredDetectedRisks = useMemo(() => {
    if (riskFilter === "all") return payload.detectedRisks
    if (riskFilter === "combined") return payload.detectedRisks.filter((r) => r.isCombined)
    return payload.detectedRisks.filter(
      (r) => r.activeHazards.includes(riskFilter) || r.dominantHazard === riskFilter
    )
  }, [payload.detectedRisks, riskFilter])

  return (
    <div className="min-h-screen bg-[#F4F1DE] text-[#25283C] pb-24">
      {/* 1. Climora Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-[#F4F1DE]/95 px-3.5 py-2.5 backdrop-blur-md border-b border-[#E4E1D5]">
        <div className="flex items-center gap-2 min-w-0">
          <ClimoraLogo variant="emblem" surface="light" className="h-7 w-7 shrink-0" />
          <span className="font-serif text-[15px] font-bold tracking-[0.14em] uppercase text-[#25283C] truncate">
            {CLIMORA_BRAND.name}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Notification Bell */}
          <button
            type="button"
            onClick={() => {
              setUnreadCleared(true)
              onOpenModal({ type: "alerts", window: "notifications" })
            }}
            aria-label="Notifications and advisories"
            className="relative flex h-8 w-8 items-center justify-center rounded-xl border border-[#DDDAD0] bg-[#FAF9F3] text-[#3D405B] shadow-2xs cursor-pointer"
          >
            <Bell size={15} />
            {hasAlerts && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#D94A38] ring-2 ring-[#FAF9F3]" />
            )}
          </button>

          {/* Actual Current Location Selector */}
          <button
            type="button"
            onClick={() => onOpenModal({ type: "location_search" })}
            className="flex max-w-[165px] items-center gap-1 rounded-xl border border-[#D4DFD5] bg-[#EDF4EE] px-2.5 py-1.5 text-[11px] font-semibold text-[#254533] shadow-2xs cursor-pointer"
          >
            <MapPin size={12} className="text-[#3D6B4F] shrink-0" />
            <span className="truncate">{payload.myLocation.displayName}</span>
            <ChevronDown size={12} className="shrink-0 text-[#5C627A]" />
          </button>
        </div>
      </header>

      <div className="px-3.5 pt-2.5 space-y-3">
        {/* 2. Environmental Advisory Banner */}
        {showBanner && (
          <div className="flex items-start justify-between gap-2 rounded-xl bg-[#BE755D] px-3 py-2 text-[11px] leading-snug text-[#FAF9F3] shadow-xs">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <p className="min-w-0">
                <strong className="font-bold uppercase tracking-wide mr-1">
                  {payload.advisoryBanner.heading}
                </strong>
                <span>{payload.advisoryBanner.message}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowBanner(false)}
              aria-label="Dismiss advisory"
              className="p-0.5 text-[#FAF9F3]/85 hover:text-white shrink-0 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* 3. Risk Horizon Heading & Refresh Button */}
        <section className="flex items-center justify-between gap-2.5 pt-0.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <RiskHorizonEmblem className="h-11 w-11" />
            <div className="min-w-0">
              <h1 className="font-serif text-[22px] font-bold leading-tight text-[#25283C]">
                Risk Horizon
              </h1>
              <p className="text-[11px] leading-snug text-[#5C627A]">
                Live seasonal hazard hotspots and risk signals across India and your live location.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh Risk Horizon data"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C7D7CC] bg-[#E8F1EB] text-[#2D583F] shadow-2xs disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          </button>
        </section>

        {/* 4. India / Live Location Segmented Control */}
        <section className="grid grid-cols-2 rounded-full border border-[#DCD9CA] bg-[#FAF9F3] p-0.5 shadow-2xs">
          <button
            type="button"
            onClick={() => onScopeChange("india")}
            className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold transition-colors cursor-pointer ${
              scope === "india" ? "bg-[#3D6B4F] text-white shadow-xs" : "text-[#3D405B]"
            }`}
          >
            <MapIcon size={13} />
            <span>India</span>
          </button>
          <button
            type="button"
            onClick={() => onScopeChange("live")}
            className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold transition-colors cursor-pointer ${
              scope === "live" ? "bg-[#3D6B4F] text-white shadow-xs" : "text-[#3D405B]"
            }`}
          >
            <Crosshair size={13} />
            <span>Live Location</span>
          </button>
        </section>

        {/* 5. Risk Type Filter Row + Compact Season/Month Sheet Button */}
        <section className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          <span className="text-[11px] font-bold text-[#3D405B] shrink-0 mr-0.5">Risk Type</span>
          {MOBILE_RISK_FILTERS.map((rf) => {
            const active = riskFilter === rf.id
            return (
              <button
                key={rf.id}
                type="button"
                onClick={() => onRiskFilterChange(rf.id)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? "border-[#3D6B4F] bg-[#3D6B4F] text-white"
                    : "border-[#DCD9CA] bg-[#FAF9F3] text-[#3D405B]"
                }`}
              >
                <HazardIcon hazard={rf.id} size={11} className={active ? "!text-white" : ""} />
                <span>{rf.label}</span>
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => onOpenModal({ type: "mobile_filters" })}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#C7D7CC] bg-[#EBF3EE] px-2.5 py-1 text-[11px] font-semibold text-[#2B583E] cursor-pointer"
          >
            <SlidersHorizontal size={11} />
            <span>{MONTHS_LIST[selectedMonth - 1]?.short}</span>
          </button>
        </section>

        {payload.isHistoricalMonthView && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E6D4A7] bg-[#FBF4E1] px-3 py-1.5 text-[10.5px] text-[#7A5912]">
            <span>
              <strong>{MONTHS_LIST[selectedMonth - 1]?.short}</strong> 2021–2025 pattern (Archive)
            </span>
            <button
              type="button"
              onClick={() => onMonthChange(payload.currentIstMonth)}
              className="font-bold underline shrink-0 cursor-pointer"
            >
              Live Month
            </button>
          </div>
        )}

        {/* 6. Six Mobile KPI Cards (3 columns x 2 rows on >= 360px, 2 columns on 320px) */}
        <section className="grid grid-cols-2 min-[360px]:grid-cols-3 gap-2">
          {/* Row 1, Card 1: Active Hotspots */}
          <button
            type="button"
            onClick={() => onOpenModal({ type: "all_risks" })}
            className="rounded-xl border border-[#DFDDD0] bg-[#FAF9F3] p-2.5 text-left shadow-2xs cursor-pointer"
          >
            <div className="flex items-center gap-1 text-[10px] font-semibold text-[#4E546B]">
              <MapPin size={11} className="text-[#C8664B] shrink-0" />
              <span className="truncate">Active Hotspots</span>
            </div>
            <div className="mt-1 text-lg font-bold text-[#25283C] leading-none tabular-nums">
              {payload.kpis.activeRiskZones.count}
            </div>
            <div className="mt-1.5 inline-block rounded bg-[#E6F1E9] px-1.5 py-0.5 text-[9px] font-semibold text-[#2D6A45] truncate max-w-full">
              {payload.kpis.activeRiskZones.comparisonText}
            </div>
          </button>

          {/* Row 1, Card 2: Heat Risk */}
          <button
            type="button"
            onClick={() => onRiskFilterChange("heat")}
            className="rounded-xl border border-[#DFDDD0] bg-[#FAF9F3] p-2.5 text-left shadow-2xs cursor-pointer"
          >
            <div className="flex items-center gap-1 text-[10px] font-semibold text-[#4E546B]">
              <Flame size={11} className="text-[#E97B3A] shrink-0" />
              <span className="truncate">Heat Risk</span>
            </div>
            <div className="mt-1">
              <span className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-bold ${severityBadgeClass(payload.kpis.mobileCategoryRisks.heat.severity)}`}>
                {severityLabel(payload.kpis.mobileCategoryRisks.heat.severity)}
              </span>
            </div>
            <div className="mt-1 text-[9.5px] text-[#5C627A] truncate">
              {payload.kpis.mobileCategoryRisks.heat.topCities.length > 0
                ? `(${payload.kpis.mobileCategoryRisks.heat.topCities.join(", ")})`
                : "(Baseline)"}
            </div>
          </button>

          {/* Row 1, Card 3: Air Quality Risk */}
          <button
            type="button"
            onClick={() => onRiskFilterChange("air_quality")}
            className="rounded-xl border border-[#DFDDD0] bg-[#FAF9F3] p-2.5 text-left shadow-2xs cursor-pointer"
          >
            <div className="flex items-center gap-1 text-[10px] font-semibold text-[#4E546B]">
              <Wind size={11} className="text-[#8B5CF6] shrink-0" />
              <span className="truncate">Air Quality Risk</span>
            </div>
            <div className="mt-1">
              <span className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-bold ${severityBadgeClass(payload.kpis.mobileCategoryRisks.airQuality.severity)}`}>
                {severityLabel(payload.kpis.mobileCategoryRisks.airQuality.severity)}
              </span>
            </div>
            <div className="mt-1 text-[9.5px] text-[#5C627A] truncate">
              {payload.kpis.mobileCategoryRisks.airQuality.topCities.length > 0
                ? `(${payload.kpis.mobileCategoryRisks.airQuality.topCities.join(", ")})`
                : "(Baseline)"}
            </div>
          </button>

          {/* Row 2, Card 1: Rain/Flood Risk */}
          <button
            type="button"
            onClick={() => onRiskFilterChange("rain")}
            className="rounded-xl border border-[#DFDDD0] bg-[#FAF9F3] p-2.5 text-left shadow-2xs cursor-pointer"
          >
            <div className="flex items-center gap-1 text-[10px] font-semibold text-[#4E546B]">
              <CloudRain size={11} className="text-[#2E7DD1] shrink-0" />
              <span className="truncate">Rain/Flood Risk</span>
            </div>
            <div className="mt-1">
              <span className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-bold ${severityBadgeClass(payload.kpis.mobileCategoryRisks.rainFlood.severity)}`}>
                {severityLabel(payload.kpis.mobileCategoryRisks.rainFlood.severity)}
              </span>
            </div>
            <div className="mt-1 text-[9.5px] text-[#5C627A] truncate">
              {payload.kpis.mobileCategoryRisks.rainFlood.topCities.length > 0
                ? `(${payload.kpis.mobileCategoryRisks.rainFlood.topCities.join(", ")})`
                : "(Dry / Low)"}
            </div>
          </button>

          {/* Row 2, Card 2: Next 48h Alerts */}
          <button
            type="button"
            onClick={() => onOpenModal({ type: "alerts", window: "48h" })}
            className="rounded-xl border border-[#DFDDD0] bg-[#FAF9F3] p-2.5 text-left shadow-2xs cursor-pointer"
          >
            <div className="flex items-center gap-1 text-[10px] font-semibold text-[#4E546B]">
              <Bell size={11} className="text-[#C85A4B] shrink-0" />
              <span className="truncate">Next 48h Alerts</span>
            </div>
            <div className="mt-1 text-lg font-bold text-[#25283C] leading-none tabular-nums">
              {payload.kpis.next48hAlerts.count}
            </div>
            <div className="mt-1.5 inline-block rounded bg-[#FCE7E2] px-1.5 py-0.5 text-[9px] font-semibold text-[#B5412F] truncate max-w-full">
              {payload.kpis.next48hAlerts.comparisonText}
            </div>
          </button>

          {/* Row 2, Card 3: 5-Year Trend */}
          <button
            type="button"
            onClick={() => onOpenModal({ type: "historical", initialTab: "trend" })}
            className="rounded-xl border border-[#DFDDD0] bg-[#FAF9F3] p-2.5 text-left shadow-2xs cursor-pointer"
          >
            <div className="flex items-center gap-1 text-[10px] font-semibold text-[#4E546B]">
              <TrendingUp size={11} className="text-[#3D6B4F] shrink-0" />
              <span className="truncate">5-Year Trend</span>
            </div>
            <div className="mt-1 text-lg font-bold text-[#25283C] leading-none tabular-nums">
              {payload.kpis.fiveYearTrend.displayValue}
            </div>
            <div className="mt-1.5 text-[9px] text-[#5C627A] truncate">
              {payload.kpis.fiveYearTrend.metricLabel}
            </div>
          </button>
        </section>

        {/* 7. Large Interactive Satellite Risk Map */}
        <section>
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
            isMobile={true}
            isExpanded={isMapExpanded}
            onToggleExpand={onToggleMapExpand}
            onScopeChange={onScopeChange}
            onSelectHotspot={onSelectHotspot}
            onRecenter={onRecenterMap}
          />
        </section>

        {/* 8. Detected Seasonal Risks (Preview top 3 + View All) */}
        <section className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-3.5 shadow-2xs">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-1.5">
              <AlertCircle size={14} className="text-[#C8664B]" />
              <h2 className="font-serif text-[14px] font-bold text-[#25283C]">
                Detected Seasonal Risks ({filteredDetectedRisks.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenModal({ type: "all_risks" })}
              className="text-[11px] font-semibold text-[#3D6B4F] cursor-pointer"
            >
              View All →
            </button>
          </div>

          {filteredDetectedRisks.length === 0 ? (
            <div className="rounded-xl border border-[#E6E3D7] bg-white p-4 text-center text-xs text-[#5C627A]">
              No elevated seasonal hazards currently match this filter.
            </div>
          ) : (
            <div className="divide-y divide-[#ECEAE0] rounded-xl border border-[#E6E3D7] bg-white overflow-hidden">
              {filteredDetectedRisks.slice(0, 3).map((risk) => (
                <button
                  key={risk.locationId}
                  type="button"
                  onClick={() => onSelectHotspot(risk)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left active:bg-[#EFF6F1] cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <HazardIcon hazard={risk.dominantHazard} size={16} className="shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#25283C] truncate">
                        {risk.cityName}, {risk.stateName}
                      </div>
                      <div className="text-[10.5px] text-[#5C627A] truncate">
                        {risk.hazardTitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-bold text-[#25283C] tabular-nums">
                      {risk.primaryDisplayValue}
                    </span>
                    <span className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${severityBadgeClass(risk.severity)}`}>
                      {severityLabel(risk.severity, true)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 9. Side-by-Side 7-Day Risk Outlook & 5-Year Hotspot Trend */}
        <section className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
          {/* 7-Day Risk Outlook */}
          <div className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-3 shadow-2xs">
            <div className="flex items-center gap-1.5">
              <Calendar size={13} className="text-[#3D6B4F] shrink-0" />
              <h3 className="font-serif text-[12.5px] font-bold text-[#25283C] truncate">
                7-Day Risk Outlook
              </h3>
            </div>
            <p className="text-[9.5px] text-[#5C627A] mb-2">
              Next 7 days ({scope === "live" ? payload.myLocation.cityName : "All India"})
            </p>
            <div className="grid grid-cols-7 gap-0.5">
              {payload.sevenDayOutlook.map((day) => (
                <button
                  key={day.dateIso}
                  type="button"
                  onClick={() => onOpenModal({ type: "day_outlook", day })}
                  className="flex flex-col items-center rounded-lg bg-white border border-[#ECEAE0] py-1.5 px-0.5 cursor-pointer"
                >
                  <span className="text-[8.5px] font-bold text-[#25283C]">
                    {day.dayShort.slice(0, 2)}
                  </span>
                  <span className="text-[8px] text-[#5C627A]">
                    {day.dateLabel.split(" ")[1]}
                  </span>
                  <span className={`mt-1.5 rounded px-0.5 py-0.5 text-[7.5px] font-bold ${severityBadgeClass(day.severity)}`}>
                    {severityLabel(day.severity, true)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* 5-Year Hotspot Trend */}
          <div
            onClick={() => onOpenModal({ type: "historical", initialTab: "trend" })}
            className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-3 shadow-2xs cursor-pointer"
          >
            <div className="flex items-center gap-1.5">
              <TrendingUp size={13} className="text-[#3D6B4F] shrink-0" />
              <h3 className="font-serif text-[12.5px] font-bold text-[#25283C] truncate">
                5-Year Hotspot Trend
              </h3>
            </div>
            <p className="text-[9.5px] text-[#5C627A] truncate mb-1">
              2021–2025 ({payload.historical.sourceMode === "era5_reanalysis" ? "ERA5" : "Archive"})
            </p>
            <div className="h-[72px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={payload.historical.fiveYearPattern} margin={{ top: 4, right: 4, left: -30, bottom: 0 }}>
                  <XAxis dataKey="year" tick={{ fontSize: 8.5, fill: "#5C627A" }} />
                  <YAxis tick={{ fontSize: 8.5, fill: "#5C627A" }} />
                  <Line type="monotone" dataKey="heatDays" stroke="#E97B3A" strokeWidth={1.8} dot={{ r: 1.8 }} />
                  <Line type="monotone" dataKey="rainFloodDays" stroke="#2E8B57" strokeWidth={1.8} dot={{ r: 1.8 }} />
                  <Line type="monotone" dataKey="airQualityDays" stroke="#8B5CF6" strokeWidth={1.8} dot={{ r: 1.8 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* 10. Recommended Actions (3 compact horizontal cards) */}
        <section className="rounded-2xl border border-[#DFDDD0] bg-[#FAF9F3] p-3.5 shadow-2xs">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-[#3D6B4F]" />
              <h2 className="font-serif text-[14px] font-bold text-[#25283C]">Recommended Actions</h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenModal({ type: "actions" })}
              className="text-[11px] font-semibold text-[#3D6B4F] cursor-pointer"
            >
              View All →
            </button>
          </div>

          <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2">
            {payload.recommendations.map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => onOpenModal({ type: "actions", groupId: group.id })}
                className="flex flex-col justify-between rounded-xl border border-[#E6E3D7] bg-white p-2.5 text-left cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#EFF6F1] text-[#3D6B4F]">
                      {group.id === "individuals" ? (
                        <User size={11} />
                      ) : group.id === "travelers" ? (
                        <Car size={11} />
                      ) : (
                        <Building2 size={11} />
                      )}
                    </span>
                    <span className="text-[11px] font-bold text-[#25283C] truncate">
                      {group.mobileTitle}
                    </span>
                  </div>
                  <ChevronRight size={11} className="text-[#84A59D] shrink-0" />
                </div>
                <p className="text-[9.5px] leading-snug text-[#5C627A] line-clamp-3">
                  {group.shortSummary}
                </p>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* 11. Fixed Mobile Bottom Navigation */}
      <nav
        aria-label="Risk Horizon mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#DFDDD0] bg-[#FAF9F3]/96 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md shadow-[0_-4px_16px_rgba(37,40,60,0.06)]"
      >
        <div className="grid grid-cols-5 gap-1 text-[10px] font-semibold">
          <button
            type="button"
            onClick={() => onNavigateTab?.("analytics")}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[#5C627A] cursor-pointer"
          >
            <Home size={18} />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (isMapExpanded) onToggleMapExpand()
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#E3EFE7] py-1.5 text-[#254E38] cursor-pointer"
          >
            <TrendingUp size={18} />
            <span className="truncate">Risk Horizon</span>
          </button>

          <button
            type="button"
            onClick={onToggleMapExpand}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 cursor-pointer ${
              isMapExpanded ? "bg-[#E3EFE7] text-[#254E38]" : "text-[#5C627A]"
            }`}
          >
            <MapIcon size={18} />
            <span>Map</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal({ type: "alerts", window: "48h" })}
            className="relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[#5C627A] cursor-pointer"
          >
            <Bell size={18} />
            {hasAlerts && (
              <span className="absolute right-4 top-1.5 h-2 w-2 rounded-full bg-[#D94A38]" />
            )}
            <span>Alerts</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenMobileMenu?.()}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[#5C627A] cursor-pointer"
          >
            <LayoutGrid size={18} />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
