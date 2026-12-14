"use client"

import React, { useState, useRef, useMemo, useCallback } from "react"
import {
  Thermometer,
  Layers,
  UserRound,
  Wind,
  CloudRain,
  Leaf,
  AlertTriangle,
  Radio,
  Bell,
  RefreshCw,
  Building2,
  MapPin,
  Flame,
  ChevronRight,
  ChevronDown,
  Target,
  Users,
  Home,
  LineChart,
  Map as MapIcon,
  CheckCircle2,
  MoreHorizontal,
  Search,
  LocateFixed,
  X,
  CheckCheck,
  Info,
  Clock,
  History,
  Waves,
  AlertCircle,
  Sparkles,
  ListChecks,
  GitCompareArrows,
  Zap,
  Navigation,
} from "lucide-react"
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceDot,
  Line,
} from "recharts"
import { ClimoraLogo } from "@/components/branding/ClimoraLogo"
import type {
  HeatPulsePayload,
  HeatPulseScope,
  HeatPulseCityReading,
} from "@/lib/environment/heat-pulse"
import type { EnvironmentalLocation } from "@/lib/environment/types"
import { ALL_36_INDIA_REGIONS } from "@/lib/environment/india-registry"
import { HeatPulseSkyline } from "./heat-pulse-skyline"
import { HeatPulseIndiaMap } from "./heat-pulse-india-map"

export type MobileNavTabId =
  | "analytics"
  | "forecast"
  | "historical"
  | "map"
  | "air_quality"
  | "rainfall"
  | "waterlogging"
  | "hotspots"
  | "plan"

const MAJOR_CITIES = [
  { cityId: "delhi", label: "Delhi" },
  { cityId: "mumbai", label: "Mumbai" },
  { cityId: "bengaluru", label: "Bengaluru" },
  { cityId: "hyderabad", label: "Hyderabad" },
  { cityId: "chennai", label: "Chennai" },
  { cityId: "kolkata", label: "Kolkata" },
  { cityId: "ahmedabad", label: "Ahmedabad" },
  { cityId: "pune", label: "Pune" },
] as const

type ChartFocusMode = "today" | "yesterday" | "7days"

function MiniIndiaIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M11.2 2.2c.7-.2 1.6.2 2 .8.5.7 1.3.9 2.1 1 .7.1 1.1.7.8 1.4-.3.7-.2 1.4.4 1.9.8.6 1.8.8 2.7 1.1.7.2 1.1.8.8 1.5-.3.7-.9 1.2-1.7 1.3-.8.1-1.3.6-1.5 1.4-.3 1.1-1.1 2-2.1 2.7-.8.5-1.3 1.3-1.6 2.2-.4 1.2-.8 2.4-1.3 3.5-.3.6-.9.8-1.4.4-.6-.5-1.1-1.2-1.4-2-.4-1.2-.9-2.4-1.6-3.5-.5-.8-1.2-1.4-2.1-1.8-.8-.4-1.2-1.1-1-1.9.2-.7.8-1.1 1.5-1.2.9-.1 1.5-.6 1.7-1.5.2-.9.6-1.7 1.2-2.4.5-.6.9-1.4 1.1-2.2.2-.7.6-1.4 1.3-1.7z" />
    </svg>
  )
}

function formatUpdatedTime(iso: string | null): string {
  if (!iso) return "Not yet synced"
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
  } catch {
    return iso
  }
}

function getStressTextColor(level: string): string {
  if (level === "Extreme" || level === "Very High") return "text-[#9C2F23]"
  if (level === "High") return "text-[#B84A2E]"
  if (level === "Moderate") return "text-[#A06224]"
  if (level === "Low") return "text-[#3F654D]"
  return "text-[#646960]"
}

function getAqiBadgeTone(category: string | null): string {
  if (!category) return "bg-[#E8ECE5] text-[#5E636E]"
  const lower = category.toLowerCase()
  if (lower.includes("good")) return "bg-[#DDECE0] text-[#2F6A4A]"
  if (lower.includes("moderate")) return "bg-[#F4ECD4] text-[#8E6A1E]"
  if (lower.includes("sensitive")) return "bg-[#F9E3D0] text-[#B85A24]"
  return "bg-[#F5D6CF] text-[#A83B2A]"
}

interface HeatPulseMobileProps {
  payload: HeatPulsePayload | null
  loading: boolean
  syncing: boolean
  fetchError: string | null
  scope: HeatPulseScope
  selectedState: string
  selectedCityId: string | null
  customCityParams: {
    lat: number
    lon: number
    name: string
    state?: string | null
  } | null
  citySearchQuery: string
  citySearchResults: EnvironmentalLocation[]
  searchingCities: boolean
  geoStatus: string | null
  unreadCount: number
  readIds: Set<string>
  overviewSubtitle: string
  monitoringBadgeText: string
  chartFocus: ChartFocusMode
  setChartFocus: (mode: ChartFocusMode) => void
  onSelectNational: () => void
  onSelectState: (stateName: string) => void
  onSelectMajorCity: (cityId: string) => void
  onSelectSearchCity: (loc: EnvironmentalLocation) => void
  onSelectMapCity: (city: HeatPulseCityReading) => void
  onSelectHotspotItem: (item: HeatPulsePayload["trendingHotspots"]["items"][number]) => void
  onCitySearchQueryChange: (q: string) => void
  onUseBrowserGeolocation: () => void
  onRefresh: () => void
  onMarkAllRead: () => void
  onNavigateTab?: (tab: MobileNavTabId) => void
  onOpenIntro?: () => void
}

export function HeatPulseMobile({
  payload,
  loading,
  syncing,
  fetchError,
  scope,
  selectedState,
  selectedCityId,
  customCityParams,
  citySearchQuery,
  citySearchResults,
  searchingCities,
  geoStatus,
  unreadCount,
  readIds,
  overviewSubtitle,
  monitoringBadgeText,
  chartFocus,
  setChartFocus,
  onSelectNational,
  onSelectState,
  onSelectMajorCity,
  onSelectSearchCity,
  onSelectMapCity,
  onSelectHotspotItem,
  onCitySearchQueryChange,
  onUseBrowserGeolocation,
  onRefresh,
  onMarkAllRead,
  onNavigateTab,
  onOpenIntro,
}: HeatPulseMobileProps) {
  const [showAdvisoryBanner, setShowAdvisoryBanner] = useState(true)
  const [advisoryExpanded, setAdvisoryExpanded] = useState(false)
  const [activeKpiPage, setActiveKpiPage] = useState<0 | 1>(0)
  const [usersExpanded, setUsersExpanded] = useState(false)
  const [plannersExpanded, setPlannersExpanded] = useState(false)

  // Sheets & Modals
  const [locationSheetOpen, setLocationSheetOpen] = useState(false)
  const [locationSheetTab, setLocationSheetTab] = useState<"search" | "states">("search")
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [expandedMapOpen, setExpandedMapOpen] = useState(false)
  const [expandedRankingOpen, setExpandedRankingOpen] = useState(false)
  const [moreSheetOpen, setMoreSheetOpen] = useState(false)
  const [detailSheet, setDetailSheet] = useState<{
    title: string
    body: string
    source?: string
  } | null>(null)
  const [selectedHotspotDetail, setSelectedHotspotDetail] = useState<
    HeatPulsePayload["trendingHotspots"]["items"][number] | null
  >(null)

  const carouselRef = useRef<HTMLDivElement>(null)
  const actionsRef = useRef<HTMLElement>(null)
  const topRef = useRef<HTMLDivElement>(null)

  const kpis = payload?.kpis
  const advisories = payload?.advisories ?? []
  const chartData = payload?.temperatureComparison.points ?? []
  const peakToday = payload?.temperatureComparison.peakToday ?? null

  const headerLocationLabel = useMemo(() => {
    if (scope === "national") return "India"
    if (scope === "state") return selectedState
    if (customCityParams) return customCityParams.name
    return payload?.selectedLocationLabel || "India"
  }, [scope, selectedState, customCityParams, payload?.selectedLocationLabel])

  const overviewHeading = useMemo(() => {
    if (scope === "national") return "Live India Overview"
    if (scope === "state") return `Live ${selectedState} Overview`
    const cityLabel = customCityParams?.name || payload?.selectedLocationLabel || "City"
    return `Live ${cityLabel} Overview`
  }, [scope, selectedState, customCityParams, payload?.selectedLocationLabel])

  const handleCarouselScroll = useCallback(() => {
    const el = carouselRef.current
    if (!el || el.clientWidth === 0) return
    const page = Math.round(el.scrollLeft / el.clientWidth) >= 1 ? 1 : 0
    setActiveKpiPage(page)
  }, [])

  const scrollToKpiPage = useCallback((page: 0 | 1) => {
    const el = carouselRef.current
    if (!el) return
    el.scrollTo({ left: page * el.clientWidth, behavior: "smooth" })
    setActiveKpiPage(page)
  }, [])

  const handleCarouselKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowRight") {
        e.preventDefault()
        scrollToKpiPage(1)
      } else if (e.key === "ArrowLeft") {
        e.preventDefault()
        scrollToKpiPage(0)
      }
    },
    [scrollToKpiPage]
  )

  const openLocationSheet = useCallback((tab: "search" | "states") => {
    setLocationSheetTab(tab)
    setLocationSheetOpen(true)
  }, [])

  const scrollToTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: "smooth" })
  }, [])

  const scrollToActions = useCallback(() => {
    actionsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [])

  const CustomMobileChartTooltip = ({ active, payload: entries, label }: any) => {
    if (!active || !entries || entries.length === 0) return null
    return (
      <div className="rounded-xl border border-[#DFE1D6] bg-[#FAF9F3]/95 px-2.5 py-2 shadow-lg backdrop-blur-sm text-[11px]">
        <div className="font-semibold text-[#282D35] mb-1 border-b border-[#DFE1D6] pb-1">
          {label} IST
        </div>
        <div className="space-y-0.5">
          {entries.map((entry: any) => (
            <div key={entry.dataKey} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-[#646960]">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.stroke }} />
                {entry.name}
              </span>
              <span className="font-bold text-[#282D35] tabular-nums">
                {entry.value !== null && entry.value !== undefined ? `${entry.value}°C` : "N/A"}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-1 pt-1 border-t border-[#DFE1D6] text-[9px] text-[#646960]">
          Open-Meteo NWP · 2m Air Temp
        </div>
      </div>
    )
  }

  return (
    <div ref={topRef} className="min-h-screen bg-[#F3F1E7] text-[#282D35] pb-24">
      {/* 1. CLIMORA MOBILE HEADER */}
      <header className="sticky top-0 z-[9940] bg-[#FAF9F3]/95 backdrop-blur-md border-b border-[#DFE1D6] px-3.5 pt-[calc(0.55rem+env(safe-area-inset-top))] pb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ClimoraLogo variant="emblem" surface="light" className="h-8 w-8 shrink-0" />
          <span className="font-serif text-[17px] font-bold tracking-[0.2em] uppercase text-[#282D35] truncate">
            CLIMORA
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#282D35] hover:bg-[#EFECE2] active:scale-95 transition-all"
            aria-label={`Notifications (${unreadCount} unread)`}
          >
            <Bell size={19} strokeWidth={1.9} />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-[#B7745D] text-[9.5px] font-bold text-white leading-none shadow-xs">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => openLocationSheet(scope === "state" ? "states" : "search")}
            className="flex h-9 items-center gap-1.5 rounded-full border border-[#DFE1D6] bg-[#F3F1E7] px-3 text-[12px] font-semibold text-[#282D35] hover:bg-[#E2E9DB]/50 active:scale-95 transition-all max-w-[140px]"
            aria-label="Select location"
          >
            <MapPin size={14} className="text-[#3F654D] shrink-0" />
            <span className="truncate">{headerLocationLabel}</span>
            <ChevronDown size={13} className="text-[#646960] shrink-0" />
          </button>
        </div>
      </header>

      {/* 2. ENVIRONMENTAL ADVISORY BANNER */}
      {showAdvisoryBanner && (
        <div className="bg-[#B7745D] text-[#FAF9F3] px-3.5 py-2 flex items-start justify-between gap-2.5 border-b border-[#A3624C]">
          <button
            type="button"
            onClick={() => setAdvisoryExpanded((v) => !v)}
            className="flex items-start gap-2 min-w-0 text-left flex-1"
            aria-expanded={advisoryExpanded}
          >
            <AlertTriangle size={15} className="shrink-0 mt-0.5 text-[#FAF9F3]" />
            <div className={`text-[11px] leading-[1.35] ${advisoryExpanded ? "" : "line-clamp-2"}`}>
              <span className="font-bold uppercase tracking-wide mr-1">
                {payload?.banner.heading ?? "MONITORING STATUS:"}
              </span>
              <span className="font-normal text-[#FAF9F3]/95">
                {payload?.banner.message ??
                  "Connecting to live Open-Meteo NWP & CAMS feeds across monitored Indian locations — official IMD/CPCB warnings always take priority."}
              </span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setShowAdvisoryBanner(false)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#FAF9F3]/90 hover:bg-black/15 active:scale-95"
            aria-label="Dismiss advisory banner"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* MAIN SCROLLABLE MOBILE CONTENT */}
      <div className="px-3 pt-3 space-y-3">
        {fetchError && (
          <div className="rounded-xl border border-[#E0B5AC] bg-[#F8E5E2] px-3 py-2 text-[11px] text-[#A83B2A] flex items-center justify-between gap-2">
            <span>{fetchError}</span>
            <button
              type="button"
              onClick={onRefresh}
              className="font-semibold underline shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading skeleton preserving exact mobile hierarchy */}
        {loading && !payload ? (
          <div className="space-y-3 animate-pulse">
            <div className="h-[196px] rounded-2xl border border-[#DFE1D6] bg-[#FAF9F3]" />
            <div className="grid grid-cols-2 gap-2.5">
              <div className="h-[94px] rounded-2xl border border-[#DFE1D6] bg-[#FAF9F3]" />
              <div className="h-[94px] rounded-2xl border border-[#EED8C5] bg-[#F8ECE1]" />
              <div className="h-[94px] rounded-2xl border border-[#EDD3D3] bg-[#F7E6E6]" />
              <div className="h-[94px] rounded-2xl border border-[#D3E2EE] bg-[#E5EFF7]" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="h-[220px] rounded-2xl border border-[#DFE1D6] bg-[#FAF9F3]" />
              <div className="h-[220px] rounded-2xl border border-[#DFE1D6] bg-[#FAF9F3]" />
            </div>
            <div className="h-[230px] rounded-2xl border border-[#DFE1D6] bg-[#FAF9F3]" />
          </div>
        ) : (
          <>
            {/* 3. LIVE INDIA OVERVIEW CARD + 4. SELECTOR + 5. MAJOR CITIES */}
            <section className="rounded-2xl border border-[#DFE1D6] bg-[#FAF9F3] shadow-[0_2px_8px_rgba(40,45,53,0.04)] overflow-hidden">
              <div className="relative px-3.5 pt-3.5 pb-3 overflow-hidden">
                <HeatPulseSkyline className="pointer-events-none absolute right-1 bottom-0 h-[78px] w-[225px] opacity-65 z-0" />

                <div className="relative z-10 flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E2E9DB] text-[#3F654D]">
                    <Radio size={20} strokeWidth={2} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h1 className="font-serif text-[20px] leading-[1.15] font-bold text-[#282D35] tracking-tight">
                      {overviewHeading}
                    </h1>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E2E9DB] px-2 py-0.5 text-[10px] font-semibold text-[#3F654D]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#3F654D]" />
                        Heat Pulse
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          payload?.serviceStatus.state === "UNAVAILABLE"
                            ? "bg-[#F8E5E2] text-[#A83B2A]"
                            : payload?.serviceStatus.state === "PARTIAL" ||
                              payload?.serviceStatus.state === "STALE"
                            ? "bg-[#FBF2DC] text-[#8E6319]"
                            : "bg-[#F8ECE1] text-[#B7745D]"
                        }`}
                      >
                        {syncing && <RefreshCw size={10} className="animate-spin" />}
                        {monitoringBadgeText}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="relative z-10 mt-2.5 text-[11px] leading-[1.42] text-[#646960] pr-6">
                  {overviewSubtitle}
                </p>
              </div>

              {/* Segmented View By + Major Cities */}
              <div className="border-t border-[#DFE1D6]/75 px-3.5 py-2.5 space-y-2.5 bg-[#FAF9F3]">
                {/* 4. National / State / City Segmented Control */}
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-medium text-[#646960] shrink-0">
                    View By
                  </span>
                  <div
                    role="tablist"
                    aria-label="Geographical scope"
                    className="flex-1 grid grid-cols-3 gap-1.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={scope === "national"}
                      onClick={onSelectNational}
                      className={`flex h-8 items-center justify-center gap-1.5 rounded-full text-[11.5px] font-semibold transition-all ${
                        scope === "national"
                          ? "bg-[#3F654D] text-white shadow-xs"
                          : "bg-[#F3F1E7] border border-[#DFE1D6] text-[#282D35] hover:bg-[#E2E9DB]/50"
                      }`}
                    >
                      <MiniIndiaIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>National</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={scope === "state"}
                      onClick={() => openLocationSheet("states")}
                      className={`flex h-8 items-center justify-center gap-1.5 rounded-full text-[11.5px] font-semibold transition-all ${
                        scope === "state"
                          ? "bg-[#3F654D] text-white shadow-xs"
                          : "bg-[#F3F1E7] border border-[#DFE1D6] text-[#282D35] hover:bg-[#E2E9DB]/50"
                      }`}
                    >
                      <Layers size={13} className="shrink-0" />
                      <span>State</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={scope === "city" || scope === "coordinates"}
                      onClick={() => openLocationSheet("search")}
                      className={`flex h-8 items-center justify-center gap-1.5 rounded-full text-[11.5px] font-semibold transition-all ${
                        scope === "city" || scope === "coordinates"
                          ? "bg-[#3F654D] text-white shadow-xs"
                          : "bg-[#F3F1E7] border border-[#DFE1D6] text-[#282D35] hover:bg-[#E2E9DB]/50"
                      }`}
                    >
                      <Building2 size={13} className="shrink-0" />
                      <span>City</span>
                    </button>
                  </div>
                </div>

                {/* 5. Major Cities Shortcut Row */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-[#646960] shrink-0">
                    Major Cities:
                  </span>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 flex-1 touch-pan-x">
                    {MAJOR_CITIES.map((c) => {
                      const isActive =
                        scope === "city" && !customCityParams && selectedCityId === c.cityId
                      return (
                        <button
                          key={c.cityId}
                          type="button"
                          onClick={() => onSelectMajorCity(c.cityId)}
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all whitespace-nowrap ${
                            isActive
                              ? "bg-[#3F654D] text-white shadow-xs"
                              : "bg-[#F3F1E7] border border-[#DFE1D6] text-[#282D35] hover:bg-[#E2E9DB]/60"
                          }`}
                        >
                          {c.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* 6. SWIPEABLE ENVIRONMENTAL KPI CAROUSEL (2x2 per page) */}
            <section aria-label="Environmental Key Metrics">
              <div
                ref={carouselRef}
                onScroll={handleCarouselScroll}
                onKeyDown={handleCarouselKeyDown}
                tabIndex={0}
                role="region"
                aria-roledescription="carousel"
                aria-label="Environmental KPI cards"
                className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar scroll-smooth touch-pan-x focus:outline-none"
              >
                {/* CAROUSEL PAGE 1: Current Temp, Peak LST, Human Heat Stress, Wind */}
                <div className="w-full shrink-0 snap-center grid grid-cols-2 gap-2.5 pr-0.5">
                  {/* Top-Left: Current Temperature */}
                  <div className="rounded-2xl border border-[#DFE1D6] bg-[#FAF9F3] p-3 flex flex-col justify-between min-h-[96px]">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#646960]">
                      <Thermometer size={13} className="text-[#646960] shrink-0" />
                      <span className="truncate">Current Temperature</span>
                    </div>
                    <div className="mt-1">
                      <div className="text-[22px] leading-tight font-bold text-[#282D35] tabular-nums">
                        {kpis?.currentTemperature.valueC !== null &&
                        kpis?.currentTemperature.valueC !== undefined
                          ? `${kpis.currentTemperature.valueC.toFixed(1)}°C`
                          : "N/A"}
                      </div>
                      <div className="mt-0.5 text-[10px] font-medium text-[#B7745D] truncate">
                        {kpis?.currentTemperature.deltaVsYesterdayC !== null &&
                        kpis?.currentTemperature.deltaVsYesterdayC !== undefined
                          ? `${kpis.currentTemperature.deltaVsYesterdayC >= 0 ? "↑ +" : "↓ "}${kpis.currentTemperature.deltaVsYesterdayC.toFixed(1)}°C vs yesterday`
                          : kpis?.currentTemperature.sublabel ?? "Open-Meteo NWP"}
                      </div>
                    </div>
                  </div>

                  {/* Top-Right: Peak LST */}
                  <button
                    type="button"
                    onClick={() =>
                      setDetailSheet({
                        title: "Peak Land Surface Temperature (LST)",
                        body:
                          kpis?.peakLst.tooltip ||
                          "Satellite Land Surface Temperature (MODIS/Landsat/ECOSTRESS) is not configured in this live feed. Air temperature is never substituted for LST.",
                        source: kpis?.peakLst.source,
                      })
                    }
                    className="rounded-2xl border border-[#EED8C5] bg-[#F8ECE1] p-3 flex flex-col justify-between min-h-[96px] text-left active:scale-[0.99] transition-transform"
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#8C5B3C] min-w-0">
                        <Layers size={13} className="text-[#C47746] shrink-0" />
                        <span className="truncate">Peak LST</span>
                      </div>
                      <Info size={11} className="text-[#B7745D]/70 shrink-0" />
                    </div>
                    <div className="mt-1">
                      <div className="text-[22px] leading-tight font-bold text-[#282D35] tabular-nums">
                        {kpis?.peakLst.valueC !== null && kpis?.peakLst.valueC !== undefined
                          ? `${kpis.peakLst.valueC.toFixed(1)}°C`
                          : "N/A"}
                      </div>
                      <div className="mt-0.5 text-[10px] font-medium text-[#8C5B3C] truncate">
                        {kpis?.peakLst.valueC !== null && kpis?.peakLst.valueC !== undefined
                          ? kpis.peakLst.acquisitionDate ?? "Satellite LST"
                          : "Satellite not configured"}
                      </div>
                    </div>
                  </button>

                  {/* Bottom-Left: Human Heat Stress */}
                  <button
                    type="button"
                    onClick={() =>
                      setDetailSheet({
                        title: "Human Heat Stress",
                        body: `Category: ${kpis?.humanHeatStress.level ?? "Unavailable"}. ${
                          kpis?.humanHeatStress.basis ??
                          "Computed from live air temperature, humidity, and wind speed."
                        }${
                          kpis?.humanHeatStress.heatIndexC !== null &&
                          kpis?.humanHeatStress.heatIndexC !== undefined
                            ? ` Heat Index: ${kpis.humanHeatStress.heatIndexC}°C.`
                            : ""
                        }${
                          kpis?.humanHeatStress.apparentTempC !== null &&
                          kpis?.humanHeatStress.apparentTempC !== undefined
                            ? ` Apparent Temp: ${kpis.humanHeatStress.apparentTempC}°C.`
                            : ""
                        }`,
                        source: "Open-Meteo NWP · Heat Stress Engine",
                      })
                    }
                    className="rounded-2xl border border-[#EDD3D3] bg-[#F7E6E6] p-3 flex flex-col justify-between min-h-[96px] text-left active:scale-[0.99] transition-transform"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#7A5357]">
                      <UserRound size={13} className="text-[#B7745D] shrink-0" />
                      <span className="truncate">Human Heat Stress</span>
                    </div>
                    <div className="mt-1">
                      <div
                        className={`text-[21px] leading-tight font-bold ${getStressTextColor(
                          kpis?.humanHeatStress.level ?? "Unavailable"
                        )}`}
                      >
                        {kpis?.humanHeatStress.level ?? "N/A"}
                      </div>
                      <div className="mt-0.5 text-[10px] font-medium text-[#646960] truncate">
                        {kpis?.humanHeatStress.metricValueC !== null &&
                        kpis?.humanHeatStress.metricValueC !== undefined
                          ? `${kpis.humanHeatStress.metricLabel} ${kpis.humanHeatStress.metricValueC.toFixed(1)}°C`
                          : "Insufficient data"}
                      </div>
                    </div>
                  </button>

                  {/* Bottom-Right: Wind */}
                  <div className="rounded-2xl border border-[#D3E2EE] bg-[#E5EFF7] p-3 flex flex-col justify-between min-h-[96px]">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#4D6478]">
                      <Wind size={13} className="text-[#4B83A6] shrink-0" />
                      <span className="truncate">Wind</span>
                    </div>
                    <div className="mt-1">
                      <div className="text-[22px] leading-tight font-bold text-[#282D35] tabular-nums">
                        {kpis?.wind.speedKmh !== null && kpis?.wind.speedKmh !== undefined
                          ? `${kpis.wind.speedKmh.toFixed(1)} km/h`
                          : "N/A"}
                      </div>
                      <div className="mt-0.5 text-[10px] font-medium text-[#4D6478] flex items-center gap-1 truncate">
                        <Navigation size={10} className="shrink-0" />
                        <span>
                          {kpis?.wind.compass ?? "N/A"}
                          {kpis?.wind.directionDeg !== null && kpis?.wind.directionDeg !== undefined
                            ? ` (${kpis.wind.directionDeg}°)`
                            : ""}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* CAROUSEL PAGE 2: AQI, Rainfall (24h), Vegetation Health (NDVI), Critical Zones */}
                <div className="w-full shrink-0 snap-center grid grid-cols-2 gap-2.5 pl-0.5">
                  {/* Top-Left: AQI */}
                  <button
                    type="button"
                    onClick={() =>
                      setDetailSheet({
                        title: "Air Quality Index (US EPA AQI)",
                        body: `US AQI: ${kpis?.aqi.usAqi ?? "N/A"} (${
                          kpis?.aqi.category ?? "Unavailable"
                        }). ${
                          kpis?.aqi.pm25 !== null && kpis?.aqi.pm25 !== undefined
                            ? `PM2.5: ${kpis.aqi.pm25} µg/m³. `
                            : ""
                        }Model-based Copernicus CAMS estimates via Open-Meteo Air Quality.`,
                        source: kpis?.aqi.source ?? "Open-Meteo CAMS",
                      })
                    }
                    className="rounded-2xl border border-[#DFE1D6] bg-[#FAF9F3] p-3 flex flex-col justify-between min-h-[96px] text-left active:scale-[0.99] transition-transform"
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className="text-[11px] font-medium text-[#646960] truncate">
                        AQI (US EPA)
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold truncate max-w-[82px] ${getAqiBadgeTone(
                          kpis?.aqi.category ?? null
                        )}`}
                      >
                        {kpis?.aqi.category ?? "N/A"}
                      </span>
                    </div>
                    <div className="mt-1">
                      <div className="text-[22px] leading-tight font-bold text-[#282D35] tabular-nums">
                        {kpis?.aqi.usAqi !== null && kpis?.aqi.usAqi !== undefined
                          ? Math.round(kpis.aqi.usAqi)
                          : "N/A"}
                      </div>
                      <div className="mt-0.5 text-[10px] font-medium text-[#646960] truncate">
                        CAMS model · US AQI
                      </div>
                    </div>
                  </button>

                  {/* Top-Right: Rainfall (24h) */}
                  <div className="rounded-2xl border border-[#D3E2EE] bg-[#E5EFF7] p-3 flex flex-col justify-between min-h-[96px]">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#4D6478]">
                      <CloudRain size={13} className="text-[#4B83A6] shrink-0" />
                      <span className="truncate">Rainfall (24h)</span>
                    </div>
                    <div className="mt-1">
                      <div className="text-[22px] leading-tight font-bold text-[#282D35] tabular-nums">
                        {kpis?.rainfall24h.valueMm !== null &&
                        kpis?.rainfall24h.valueMm !== undefined
                          ? `${kpis.rainfall24h.valueMm.toFixed(1)} mm`
                          : "N/A"}
                      </div>
                      <div className="mt-0.5 text-[10px] font-medium text-[#4D6478] truncate">
                        {kpis?.rainfall24h.statusText ?? "24h window"}
                      </div>
                    </div>
                  </div>

                  {/* Bottom-Left: Vegetation Health (NDVI) */}
                  <button
                    type="button"
                    onClick={() =>
                      setDetailSheet({
                        title: "Vegetation Health (NDVI)",
                        body:
                          kpis?.ndvi.tooltip ||
                          "Satellite NDVI vegetation index is shown only when authentic satellite imagery is configured.",
                        source: kpis?.ndvi.source,
                      })
                    }
                    className="rounded-2xl border border-[#CFE0C8] bg-[#E8F1E4] p-3 flex flex-col justify-between min-h-[96px] text-left active:scale-[0.99] transition-transform"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#3F654D]">
                      <Leaf size={13} className="text-[#3F654D] shrink-0" />
                      <span className="truncate">Vegetation (NDVI)</span>
                    </div>
                    <div className="mt-1">
                      <div className="text-[22px] leading-tight font-bold text-[#282D35] tabular-nums">
                        {kpis?.ndvi.value !== null && kpis?.ndvi.value !== undefined
                          ? kpis.ndvi.value.toFixed(2)
                          : "N/A"}
                      </div>
                      <div className="mt-0.5 text-[10px] font-medium text-[#3F654D] truncate">
                        {kpis?.ndvi.sublabel ?? "Satellite unavailable"}
                      </div>
                    </div>
                  </button>

                  {/* Bottom-Right: Critical Zones */}
                  <button
                    type="button"
                    onClick={() =>
                      setDetailSheet({
                        title: "Critical Zones",
                        body:
                          kpis?.criticalZones.tooltip ||
                          "Counts monitored locations meeting high heat-stress criteria.",
                        source: kpis?.criticalZones.source,
                      })
                    }
                    className="rounded-2xl border border-[#EED8C5] bg-[#F8ECE1] p-3 flex flex-col justify-between min-h-[96px] text-left active:scale-[0.99] transition-transform"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#8C5B3C]">
                      <AlertTriangle size={13} className="text-[#C47746] shrink-0" />
                      <span className="truncate">Critical Zones</span>
                    </div>
                    <div className="mt-1">
                      <div className="text-[22px] leading-tight font-bold text-[#282D35] tabular-nums">
                        {kpis?.criticalZones.displayValue !== null &&
                        kpis?.criticalZones.displayValue !== undefined
                          ? kpis.criticalZones.displayValue
                          : "N/A"}
                      </div>
                      <div className="mt-0.5 text-[10px] font-medium text-[#8C5B3C] truncate">
                        {kpis?.criticalZones.sublabel ?? "Monitored locations"}
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* 7. KPI PAGINATION INDICATORS (Exact count = 2 functional pages) */}
              <div className="flex items-center justify-center gap-2 pt-2">
                {([0, 1] as const).map((pageIdx) => {
                  const isActive = activeKpiPage === pageIdx
                  return (
                    <button
                      key={pageIdx}
                      type="button"
                      onClick={() => scrollToKpiPage(pageIdx)}
                      aria-label={`KPI page ${pageIdx + 1} of 2`}
                      aria-current={isActive ? "true" : undefined}
                      className={`h-2 rounded-full transition-all ${
                        isActive ? "w-5 bg-[#3F654D]" : "w-2 bg-[#C9D0C2]"
                      }`}
                    />
                  )
                })}
              </div>
            </section>

            {/* 8. INDIA AIR TEMPERATURE MAP & WARMEST MONITORED LOCATIONS (SIDE BY SIDE) */}
            <section className="grid grid-cols-2 gap-2.5 max-[339px]:grid-cols-1 items-stretch">
              {/* LEFT CARD: India Air Temperature Map */}
              <div className="rounded-2xl border border-[#DFE1D6] bg-[#FAF9F3] p-2.5 flex flex-col justify-between shadow-[0_2px_8px_rgba(40,45,53,0.03)]">
                <div className="flex items-start justify-between gap-1 mb-1">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <MapPin size={14} className="text-[#3F654D] shrink-0 mt-0.5" />
                    <h2 className="font-serif text-[13px] leading-[1.2] font-bold text-[#282D35]">
                      {payload?.mapMeta.heading ?? "India Air Temperature Map"}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedMapOpen(true)}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#646960] hover:bg-[#EFECE2] active:scale-95"
                    aria-label="Expand India Air Temperature Map"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>

                <div className="flex-1 flex items-center">
                  <HeatPulseIndiaMap
                    compact
                    cities={payload?.cityReadings ?? []}
                    selectedCityId={selectedCityId}
                    selectedState={scope === "state" ? selectedState : null}
                    legendLabel={payload?.mapMeta.legendLabel ?? "Air Temp (°C)"}
                    onSelectCity={onSelectMapCity}
                    onSelectState={onSelectState}
                  />
                </div>
              </div>

              {/* RIGHT CARD: Warmest Monitored Locations */}
              <div className="rounded-2xl border border-[#DFE1D6] bg-[#FAF9F3] p-2.5 flex flex-col justify-between shadow-[0_2px_8px_rgba(40,45,53,0.03)]">
                <div className="flex items-start justify-between gap-1 mb-1.5">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <Flame size={14} className="text-[#D97736] shrink-0 mt-0.5" />
                    <h2 className="font-serif text-[13px] leading-[1.2] font-bold text-[#282D35]">
                      {payload?.trendingHotspots.heading ?? "Warmest Monitored Locations"}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedRankingOpen(true)}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#646960] hover:bg-[#EFECE2] active:scale-95"
                    aria-label="Expand Warmest Monitored Locations"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>

                <div className="flex-1 flex flex-col justify-between gap-1">
                  {(payload?.trendingHotspots.items ?? []).slice(0, 5).length > 0 ? (
                    (payload?.trendingHotspots.items ?? []).slice(0, 5).map((item) => {
                      const delta = item.deltaVsYesterdayC
                      const isUp = delta !== null && delta >= 0
                      return (
                        <button
                          key={`${item.rank}-${item.cityId}`}
                          type="button"
                          onClick={() => setSelectedHotspotDetail(item)}
                          className="flex items-center justify-between gap-1 rounded-lg px-1 py-1 text-left hover:bg-[#F3F1E7] active:bg-[#E2E9DB]/50 transition-colors"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#EFECE2] text-[9px] font-bold text-[#646960] tabular-nums">
                              {item.rank}
                            </span>
                            <div className="min-w-0">
                              <div className="text-[10.5px] font-semibold text-[#282D35] leading-tight truncate">
                                {item.city}
                              </div>
                              <div className="text-[8.5px] text-[#646960] leading-tight truncate">
                                {item.state}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-[10.5px] font-bold text-[#282D35] tabular-nums leading-tight">
                              {item.temperatureC.toFixed(1)}°C
                            </div>
                            {delta !== null && (
                              <div
                                className={`text-[8.5px] font-semibold tabular-nums leading-tight ${
                                  isUp ? "text-[#C45B3B]" : "text-[#3F654D]"
                                }`}
                              >
                                {isUp ? "▲ +" : "▼ "}
                                {delta.toFixed(1)}°C
                              </div>
                            )}
                          </div>
                        </button>
                      )
                    })
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-[10.5px] text-[#646960] text-center py-6">
                      No monitored locations available for this scope.
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* 9. AIR TEMPERATURE COMPARISON CHART */}
            <section className="rounded-2xl border border-[#DFE1D6] bg-[#FAF9F3] p-3.5 shadow-[0_2px_8px_rgba(40,45,53,0.03)] space-y-2.5">
              <div className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <Thermometer size={16} className="text-[#D97736] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <h2 className="font-serif text-[16px] leading-tight font-bold text-[#282D35]">
                        {payload?.temperatureComparison.heading ?? "Air Temperature Comparison"}
                      </h2>
                      <p className="text-[10px] leading-[1.35] text-[#646960] mt-0.5">
                        {payload?.temperatureComparison.subtitle ??
                          "Hourly 2m Air Temperature (Open-Meteo NWP · Satellite LST unavailable)"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Today / Yesterday / 7 Days Segmented Filter */}
                <div className="inline-flex self-end rounded-full border border-[#DFE1D6] bg-[#F3F1E7] p-0.5">
                  {(
                    [
                      { id: "today", label: "Today" },
                      { id: "yesterday", label: "Yesterday" },
                      { id: "7days", label: "7 Days" },
                    ] as const
                  ).map((opt) => {
                    const active = chartFocus === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setChartFocus(opt.id)}
                        className={`rounded-full px-3 py-1 text-[10.5px] font-semibold transition-all ${
                          active
                            ? "bg-[#3F654D] text-white shadow-xs"
                            : "text-[#646960] hover:text-[#282D35]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Chart Container */}
              <div className="h-[180px] w-full">
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 20, right: 8, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="hpMobileTempFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#D97736" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#D97736" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E3D8" vertical={false} />
                      <XAxis
                        dataKey="hourLabel"
                        tick={{ fontSize: 9, fill: "#646960" }}
                        tickLine={false}
                        axisLine={{ stroke: "#DFE1D6" }}
                        interval="preserveStartEnd"
                        minTickGap={26}
                      />
                      <YAxis
                        tick={{ fontSize: 9, fill: "#646960" }}
                        tickLine={false}
                        axisLine={false}
                        domain={["auto", "auto"]}
                        tickFormatter={(v) => `${v}°`}
                      />
                      <Tooltip content={<CustomMobileChartTooltip />} />

                      <Area
                        type="monotone"
                        dataKey="todayC"
                        name="Today"
                        stroke="#D97736"
                        strokeWidth={chartFocus === "today" ? 2.4 : 1.4}
                        strokeOpacity={chartFocus === "today" ? 1 : 0.45}
                        fill="url(#hpMobileTempFill)"
                        connectNulls
                        activeDot={{ r: 4, fill: "#D97736", stroke: "#FAF9F3", strokeWidth: 1.5 }}
                      />

                      <Line
                        type="monotone"
                        dataKey="yesterdayC"
                        name="Yesterday"
                        stroke="#5C627A"
                        strokeWidth={chartFocus === "yesterday" ? 2.2 : 1.3}
                        strokeDasharray="3 3"
                        dot={false}
                        connectNulls
                      />

                      <Line
                        type="monotone"
                        dataKey="sevenDayAvgC"
                        name="7 Days Avg"
                        stroke="#646960"
                        strokeWidth={chartFocus === "7days" ? 2.2 : 1.3}
                        strokeDasharray="4 4"
                        dot={false}
                        connectNulls
                      />

                      {peakToday && chartFocus === "today" && (
                        <ReferenceDot
                          x={peakToday.hourLabel}
                          y={peakToday.valueC}
                          r={3.5}
                          fill="#D97736"
                          stroke="#FAF9F3"
                          strokeWidth={1.5}
                          label={{
                            value: `${peakToday.valueC.toFixed(1)}°C`,
                            position: "top",
                            fill: "#B7602A",
                            fontSize: 10,
                            fontWeight: 700,
                          }}
                        />
                      )}
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-[11px] text-[#646960]">
                    Hourly temperature comparison data unavailable.
                  </div>
                )}
              </div>

              {/* Compact Chart Legend */}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1 border-t border-[#DFE1D6]/70 text-[10px] text-[#646960]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3.5 bg-[#D97736] rounded-full" />
                  Today (Avg:{" "}
                  {payload?.temperatureComparison.todayAvgC !== null &&
                  payload?.temperatureComparison.todayAvgC !== undefined
                    ? `${payload.temperatureComparison.todayAvgC.toFixed(1)}°C`
                    : "N/A"}
                  )
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0 w-3.5 border-t border-dashed border-[#5C627A]" />
                  Yesterday (Avg:{" "}
                  {payload?.temperatureComparison.yesterdayAvgC !== null &&
                  payload?.temperatureComparison.yesterdayAvgC !== undefined
                    ? `${payload.temperatureComparison.yesterdayAvgC.toFixed(1)}°C`
                    : "N/A"}
                  )
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0 w-3.5 border-t border-dashed border-[#646960]" />
                  7 Days Avg (
                  {payload?.temperatureComparison.sevenDayAvgC !== null &&
                  payload?.temperatureComparison.sevenDayAvgC !== undefined
                    ? `${payload.temperatureComparison.sevenDayAvgC.toFixed(1)}°C`
                    : "N/A"}
                  )
                </span>
              </div>
            </section>

            {/* 10. RECOMMENDED ACTIONS (COLLAPSED BY DEFAULT) */}
            <section
              ref={actionsRef}
              className="rounded-2xl border border-[#DFE1D6] bg-[#FAF9F3] p-3.5 shadow-[0_2px_8px_rgba(40,45,53,0.03)] space-y-2.5"
            >
              <div className="flex items-start gap-2">
                <Target size={16} className="text-[#3F654D] shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-serif text-[16px] leading-tight font-bold text-[#282D35]">
                    Recommended Actions
                  </h2>
                  <p className="text-[10.5px] text-[#646960] mt-0.5">
                    Data-driven actions to reduce heat risk, protect people, and build resilience.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {/* Row 1: For Users */}
                <div className="rounded-xl border border-[#DFE1D6] bg-[#F3F1E7]/55 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setUsersExpanded((v) => !v)}
                    aria-expanded={usersExpanded}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left min-h-[44px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Users size={15} className="text-[#3F654D] shrink-0" />
                      <div className="text-[12px] truncate">
                        <span className="font-bold text-[#282D35]">For Users</span>{" "}
                        <span className="text-[10.5px] text-[#646960]">
                          (Individuals &amp; Communities)
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {payload?.recommendations.heatRiskBadge.visible && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${
                            payload.recommendations.heatRiskBadge.tone === "high"
                              ? "bg-[#F5D6CF] text-[#A83B2A]"
                              : payload.recommendations.heatRiskBadge.tone === "moderate"
                              ? "bg-[#FBF2DC] text-[#8E6319]"
                              : "bg-[#E2E9DB] text-[#3F654D]"
                          }`}
                        >
                          {payload.recommendations.heatRiskBadge.label}
                        </span>
                      )}
                      <ChevronDown
                        size={15}
                        className={`text-[#646960] transition-transform duration-200 ${
                          usersExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </button>

                  {usersExpanded && payload?.recommendations && (
                    <div className="px-3 pb-3 pt-1 border-t border-[#DFE1D6]/70 space-y-1.5 text-[11px] text-[#282D35]">
                      <div className="text-[10.5px] font-medium text-[#3F654D] bg-[#E2E9DB]/60 rounded-lg px-2.5 py-1.5">
                        {payload.recommendations.peakWindowGuidance}
                      </div>
                      <ul className="space-y-1.5 pl-1">
                        <li>• {payload.recommendations.userActions.stayHydrated}</li>
                        <li>• {payload.recommendations.userActions.limitOutdoor}</li>
                        <li>• {payload.recommendations.userActions.sunProtection}</li>
                        <li>• {payload.recommendations.userActions.checkAlerts}</li>
                      </ul>
                    </div>
                  )}
                </div>

                {/* Row 2: For Planners */}
                <div className="rounded-xl border border-[#DFE1D6] bg-[#F3F1E7]/55 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setPlannersExpanded((v) => !v)}
                    aria-expanded={plannersExpanded}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left min-h-[44px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 size={15} className="text-[#3F654D] shrink-0" />
                      <div className="text-[12px] truncate">
                        <span className="font-bold text-[#282D35]">For Planners</span>{" "}
                        <span className="text-[10.5px] text-[#646960]">
                          (Urban &amp; Civic Authorities)
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {payload?.recommendations.plannerPriorityBadge.visible && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${
                            payload.recommendations.plannerPriorityBadge.tone === "immediate"
                              ? "bg-[#F5D6CF] text-[#A83B2A]"
                              : payload.recommendations.plannerPriorityBadge.tone === "elevated"
                              ? "bg-[#FBF2DC] text-[#8E6319]"
                              : "bg-[#E2E9DB] text-[#3F654D]"
                          }`}
                        >
                          {payload.recommendations.plannerPriorityBadge.label}
                        </span>
                      )}
                      <ChevronDown
                        size={15}
                        className={`text-[#646960] transition-transform duration-200 ${
                          plannersExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </button>

                  {plannersExpanded && payload?.recommendations && (
                    <div className="px-3 pb-3 pt-1 border-t border-[#DFE1D6]/70 space-y-1.5 text-[11px] text-[#282D35]">
                      <ul className="space-y-1.5 pl-1">
                        <li>• {payload.recommendations.plannerActions.activatePlans}</li>
                        <li>• {payload.recommendations.plannerActions.deployCooling}</li>
                        <li>• {payload.recommendations.plannerActions.protectVulnerable}</li>
                        <li>• {payload.recommendations.plannerActions.monitorRespond}</li>
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </div>

      {/* 11. FIXED MOBILE BOTTOM NAVIGATION */}
      <nav
        aria-label="Heat Pulse mobile navigation"
        className="fixed bottom-0 inset-x-0 z-[9960] border-t border-[#DFE1D6] bg-[#FAF9F3]/95 backdrop-blur-md px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(40,45,53,0.06)]"
      >
        <div className="grid grid-cols-5 items-center gap-1 max-w-md mx-auto">
          <button
            type="button"
            onClick={scrollToTop}
            className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[#646960] hover:text-[#282D35] active:scale-95 transition-all"
          >
            <Home size={19} strokeWidth={1.8} />
            <span className="text-[10px] font-medium">Home</span>
          </button>

          <button
            type="button"
            onClick={scrollToTop}
            aria-current="page"
            className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl bg-[#E2E9DB] text-[#3F654D] active:scale-95 transition-all"
          >
            <LineChart size={19} strokeWidth={2.2} />
            <span className="text-[10px] font-bold">Heat Pulse</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.("map")}
            className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[#646960] hover:text-[#282D35] active:scale-95 transition-all"
          >
            <MapIcon size={19} strokeWidth={1.8} />
            <span className="text-[10px] font-medium">Map</span>
          </button>

          <button
            type="button"
            onClick={scrollToActions}
            className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[#646960] hover:text-[#282D35] active:scale-95 transition-all"
          >
            <CheckCircle2 size={19} strokeWidth={1.8} />
            <span className="text-[10px] font-medium">Actions</span>
          </button>

          <button
            type="button"
            onClick={() => setMoreSheetOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[#646960] hover:text-[#282D35] active:scale-95 transition-all"
          >
            <MoreHorizontal size={19} strokeWidth={1.8} />
            <span className="text-[10px] font-medium">More</span>
          </button>
        </div>
      </nav>

      {/* ── BOTTOM SHEET: LOCATION SELECTOR (India, 36 States/UTs, City/Town Search, GPS) ── */}
      {locationSheetOpen && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setLocationSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Select monitoring location"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[82vh] rounded-t-3xl bg-[#FAF9F3] border-t border-[#DFE1D6] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-serif text-[17px] font-bold text-[#282D35]">
                  Select Location across India
                </h3>
                <p className="text-[11px] text-[#646960]">
                  28 States, 8 Union Territories &amp; any Indian city or town
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLocationSheetOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3F1E7] text-[#282D35]"
                aria-label="Close location selector"
              >
                <X size={16} />
              </button>
            </div>

            {/* Quick actions: National India + Use My Location */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onSelectNational()
                  setLocationSheetOpen(false)
                }}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-[12px] font-semibold ${
                  scope === "national"
                    ? "border-[#3F654D] bg-[#3F654D] text-white"
                    : "border-[#DFE1D6] bg-[#F3F1E7] text-[#282D35]"
                }`}
              >
                <MiniIndiaIcon className="w-3.5 h-3.5" />
                <span>All India (National)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onUseBrowserGeolocation()
                  setLocationSheetOpen(false)
                }}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#DFE1D6] bg-[#E2E9DB]/60 text-[12px] font-semibold text-[#3F654D]"
              >
                <LocateFixed size={14} />
                <span>Use My Location</span>
              </button>
            </div>

            {geoStatus && <p className="text-[11px] text-[#646960]">{geoStatus}</p>}

            {/* Tabs: City Search | States & UTs */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F3F1E7] p-1 border border-[#DFE1D6]">
              <button
                type="button"
                onClick={() => setLocationSheetTab("search")}
                className={`h-8 rounded-lg text-[11.5px] font-semibold transition-all ${
                  locationSheetTab === "search"
                    ? "bg-[#3F654D] text-white"
                    : "text-[#646960]"
                }`}
              >
                City &amp; Town Search
              </button>
              <button
                type="button"
                onClick={() => setLocationSheetTab("states")}
                className={`h-8 rounded-lg text-[11.5px] font-semibold transition-all ${
                  locationSheetTab === "states"
                    ? "bg-[#3F654D] text-white"
                    : "text-[#646960]"
                }`}
              >
                States &amp; UTs (36)
              </button>
            </div>

            {locationSheetTab === "search" ? (
              <div className="flex-1 overflow-y-auto space-y-2.5 min-h-[220px]">
                <div className="relative">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#646960]"
                  />
                  <input
                    type="text"
                    value={citySearchQuery}
                    onChange={(e) => onCitySearchQueryChange(e.target.value)}
                    placeholder="Search any Indian city, town or locality..."
                    className="w-full h-10 rounded-xl border border-[#DFE1D6] bg-white pl-9 pr-3 text-[12.5px] text-[#282D35] focus:outline-none focus:border-[#3F654D]"
                  />
                </div>

                {searchingCities && (
                  <p className="text-[11px] text-[#646960] px-1">Searching Indian locations...</p>
                )}

                {citySearchResults.length > 0 ? (
                  <div className="space-y-1">
                    {citySearchResults.map((loc) => (
                      <button
                        key={loc.locationId}
                        type="button"
                        onClick={() => {
                          onSelectSearchCity(loc)
                          setLocationSheetOpen(false)
                        }}
                        className="w-full flex items-center justify-between rounded-xl border border-[#DFE1D6] bg-white px-3 py-2.5 text-left hover:bg-[#E2E9DB]/40"
                      >
                        <div>
                          <div className="text-[12.5px] font-semibold text-[#282D35]">{loc.cityName}</div>
                          <div className="text-[10.5px] text-[#646960]">
                            {[loc.districtName, loc.stateName].filter(Boolean).join(", ") || "India"}
                          </div>
                        </div>
                        <ChevronRight size={15} className="text-[#646960]" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#646960] px-1">
                      Major Cities
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {MAJOR_CITIES.map((c) => (
                        <button
                          key={c.cityId}
                          type="button"
                          onClick={() => {
                            onSelectMajorCity(c.cityId)
                            setLocationSheetOpen(false)
                          }}
                          className="flex items-center justify-between rounded-xl border border-[#DFE1D6] bg-white px-3 py-2 text-[12px] font-medium text-[#282D35]"
                        >
                          <span>{c.label}</span>
                          <MapPin size={12} className="text-[#3F654D]" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-1.5 min-h-[220px] pr-1">
                {ALL_36_INDIA_REGIONS.map((region) => {
                  const isSelected = scope === "state" && selectedState === region
                  return (
                    <button
                      key={region}
                      type="button"
                      onClick={() => {
                        onSelectState(region)
                        setLocationSheetOpen(false)
                      }}
                      className={`rounded-xl border px-2.5 py-2 text-left text-[11.5px] font-medium transition-colors ${
                        isSelected
                          ? "border-[#3F654D] bg-[#3F654D] text-white"
                          : "border-[#DFE1D6] bg-white text-[#282D35] hover:bg-[#E2E9DB]/40"
                      }`}
                    >
                      {region}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── BOTTOM SHEET: NOTIFICATIONS ── */}
      {notificationsOpen && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setNotificationsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Environmental advisories"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[75vh] rounded-t-3xl bg-[#FAF9F3] border-t border-[#DFE1D6] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell size={17} className="text-[#3F654D]" />
                <h3 className="font-serif text-[17px] font-bold text-[#282D35]">
                  Environmental Advisories
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 rounded-full bg-[#E2E9DB] px-2.5 py-1 text-[10.5px] font-semibold text-[#3F654D]"
                  >
                    <CheckCheck size={12} />
                    Mark read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3F1E7] text-[#282D35]"
                  aria-label="Close notifications"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {advisories.length > 0 ? (
                advisories.map((adv) => {
                  const isRead = readIds.has(adv.id)
                  return (
                    <div
                      key={adv.id}
                      className={`rounded-xl border p-3 space-y-1 ${
                        isRead
                          ? "border-[#DFE1D6] bg-white/70"
                          : "border-[#B7745D]/40 bg-[#F8ECE1]/70"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-[#B7745D]">
                          {adv.title}
                        </span>
                        <span className="text-[10px] text-[#646960]">{adv.locationLabel}</span>
                      </div>
                      <p className="text-[11.5px] text-[#282D35] leading-snug">{adv.message}</p>
                      <div className="text-[9.5px] text-[#646960]">{adv.source}</div>
                    </div>
                  )
                })
              ) : (
                <p className="text-[12px] text-[#646960] py-6 text-center">
                  No active environmental advisories for this selection.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── BOTTOM SHEET: EXPANDED INDIA AIR TEMPERATURE MAP ── */}
      {expandedMapOpen && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setExpandedMapOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Expanded India Air Temperature Map"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[85vh] rounded-t-3xl bg-[#FAF9F3] border-t border-[#DFE1D6] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-serif text-[17px] font-bold text-[#282D35]">
                  {payload?.mapMeta.heading ?? "India Air Temperature Map"}
                </h3>
                <p className="text-[10.5px] text-[#646960]">
                  Tap any state or monitoring marker to inspect &amp; focus
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpandedMapOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3F1E7] text-[#282D35]"
                aria-label="Close expanded map"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <HeatPulseIndiaMap
                cities={payload?.cityReadings ?? []}
                selectedCityId={selectedCityId}
                selectedState={scope === "state" ? selectedState : null}
                coverageCaption={payload?.mapMeta.coverageCaption}
                legendLabel={payload?.mapMeta.legendLabel ?? "Air Temp (°C)"}
                onSelectCity={(city) => {
                  onSelectMapCity(city)
                  setExpandedMapOpen(false)
                }}
                onSelectState={(st) => {
                  onSelectState(st)
                  setExpandedMapOpen(false)
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setExpandedMapOpen(false)
                onNavigateTab?.("map")
              }}
              className="w-full h-10 rounded-xl bg-[#3F654D] text-white text-[12.5px] font-semibold flex items-center justify-center gap-2"
            >
              <MapIcon size={15} />
              <span>Open Full Interactive Heat Map</span>
            </button>
          </div>
        </div>
      )}

      {/* ── BOTTOM SHEET: EXPANDED WARMEST MONITORED LOCATIONS ── */}
      {expandedRankingOpen && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setExpandedRankingOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="All Warmest Monitored Locations"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[82vh] rounded-t-3xl bg-[#FAF9F3] border-t border-[#DFE1D6] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-serif text-[17px] font-bold text-[#282D35]">
                  {payload?.trendingHotspots.heading ?? "Warmest Monitored Locations"}
                </h3>
                <p className="text-[10.5px] text-[#646960]">
                  {payload?.trendingHotspots.note ?? "Live 2m Air Temperature · Tap to focus"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpandedRankingOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3F1E7] text-[#282D35]"
                aria-label="Close warmest locations list"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5">
              {(payload?.trendingHotspots.items ?? []).map((item) => {
                const delta = item.deltaVsYesterdayC
                const isUp = delta !== null && delta >= 0
                return (
                  <button
                    key={`${item.rank}-${item.cityId}`}
                    type="button"
                    onClick={() => {
                      onSelectHotspotItem(item)
                      setExpandedRankingOpen(false)
                    }}
                    className="w-full flex items-center justify-between rounded-xl border border-[#DFE1D6] bg-white px-3 py-2.5 text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFECE2] text-[11px] font-bold text-[#646960]">
                        {item.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold text-[#282D35] truncate">
                          {item.city}
                        </div>
                        <div className="text-[10.5px] text-[#646960] truncate">
                          {item.state} · Stress: {item.heatStressLevel}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[13px] font-bold text-[#282D35] tabular-nums">
                        {item.temperatureC.toFixed(1)}°C
                      </div>
                      {delta !== null && (
                        <div
                          className={`text-[10px] font-semibold tabular-nums ${
                            isUp ? "text-[#C45B3B]" : "text-[#3F654D]"
                          }`}
                        >
                          {isUp ? "▲ +" : "▼ "}
                          {delta.toFixed(1)}°C
                        </div>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── COMPACT DETAIL SHEET FOR RANKING ROW OR KPI EXPLANATION ── */}
      {selectedHotspotDetail && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setSelectedHotspotDetail(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl bg-[#FAF9F3] border-t border-[#DFE1D6] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-3 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-serif text-[18px] font-bold text-[#282D35]">
                  {selectedHotspotDetail.city}, {selectedHotspotDetail.state}
                </h3>
                <p className="text-[11px] text-[#646960]">
                  Rank #{selectedHotspotDetail.rank} · Open-Meteo NWP (2m Air Temp)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHotspotDetail(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3F1E7]"
                aria-label="Close location details"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[#DFE1D6] bg-white p-3">
                <div className="text-[10.5px] text-[#646960]">Air Temperature</div>
                <div className="text-[20px] font-bold text-[#282D35] tabular-nums">
                  {selectedHotspotDetail.temperatureC.toFixed(1)}°C
                </div>
              </div>
              <div className="rounded-xl border border-[#DFE1D6] bg-white p-3">
                <div className="text-[10.5px] text-[#646960]">Heat Stress</div>
                <div
                  className={`text-[18px] font-bold ${getStressTextColor(
                    selectedHotspotDetail.heatStressLevel
                  )}`}
                >
                  {selectedHotspotDetail.heatStressLevel}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onSelectHotspotItem(selectedHotspotDetail)
                setSelectedHotspotDetail(null)
              }}
              className="w-full h-10 rounded-xl bg-[#3F654D] text-white text-[12.5px] font-semibold"
            >
              Switch Heat Pulse to {selectedHotspotDetail.city}
            </button>
          </div>
        </div>
      )}

      {detailSheet && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setDetailSheet(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl bg-[#FAF9F3] border-t border-[#DFE1D6] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-2.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-[16px] font-bold text-[#282D35]">
                {detailSheet.title}
              </h3>
              <button
                type="button"
                onClick={() => setDetailSheet(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3F1E7]"
                aria-label="Close details"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-[12px] leading-relaxed text-[#282D35]">{detailSheet.body}</p>
            {detailSheet.source && (
              <p className="text-[10.5px] text-[#646960]">Source: {detailSheet.source}</p>
            )}
          </div>
        </div>
      )}

      {/* ── BOTTOM SHEET: MORE (Sync Now + All App Sections) ── */}
      {moreSheetOpen && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setMoreSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More Climora sections and tools"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[82vh] rounded-t-3xl bg-[#FAF9F3] border-t border-[#DFE1D6] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-serif text-[17px] font-bold text-[#282D35]">
                  Climora Sections &amp; Sync
                </h3>
                <p className="text-[10.5px] text-[#646960]">
                  Last synced: {formatUpdatedTime(payload?.serviceStatus.lastUpdatedAt ?? null)} ·{" "}
                  {payload?.serviceStatus.label ?? "Live"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3F1E7]"
                aria-label="Close more menu"
              >
                <X size={16} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onRefresh()
                setMoreSheetOpen(false)
              }}
              className="w-full h-10 rounded-xl bg-[#3F654D] text-white text-[12.5px] font-semibold flex items-center justify-center gap-2"
            >
              <RefreshCw size={14} className={syncing ? "animate-spin" : ""} />
              <span>{syncing ? "Syncing Live Data..." : "Sync Now (Refresh Data)"}</span>
            </button>

            <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-2 pt-1">
              {(
                [
                  { id: "forecast", label: "Safe Hours", icon: Clock },
                  { id: "historical", label: "Climate Echo", icon: History },
                  { id: "air_quality", label: "PureAir", icon: Wind },
                  { id: "rainfall", label: "Rainfall", icon: CloudRain },
                  { id: "waterlogging", label: "DrainSafe", icon: Waves },
                  { id: "hotspots", label: "Risk Horizon", icon: AlertCircle },
                  { id: "plan", label: "Intervention Plan", icon: ListChecks },
                ] as const
              ).map((sec) => {
                const Icon = sec.icon
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      setMoreSheetOpen(false)
                      onNavigateTab?.(sec.id)
                    }}
                    className="flex items-center gap-2.5 rounded-xl border border-[#DFE1D6] bg-white px-3 py-2.5 text-left text-[12px] font-semibold text-[#282D35] hover:bg-[#E2E9DB]/40"
                  >
                    <Icon size={15} className="text-[#3F654D] shrink-0" />
                    <span className="truncate">{sec.label}</span>
                  </button>
                )
              })}

              {onOpenIntro && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false)
                    onOpenIntro()
                  }}
                  className="col-span-2 flex items-center justify-center gap-2 rounded-xl border border-[#E07A5F]/40 bg-[#F8ECE1] px-3 py-2.5 text-[12px] font-semibold text-[#B7745D]"
                >
                  <Zap size={14} />
                  <span>Replay Climora Introduction</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
