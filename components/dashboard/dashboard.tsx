"use client"

import { useMemo, useState, useEffect, useCallback, useRef } from "react"
import { useWeatherSound } from "@/hooks/useWeatherSound"
import { generateZones, computeUTCI, classifyRisk } from "@/lib/synthetic-data"
import { summarize } from "@/lib/summary"
import { USE_REAL_DATA } from "@/lib/real-data"
import { THANE_AREAS, buildWeatherUrl } from "@/lib/thane-areas"
import type { Zone } from "@/lib/types"
import { StatCards } from "./stat-cards"
import { GeographicMap } from "./geographic-map"
import { InterventionPlanTabContent } from "./intervention-plan/InterventionPlanTabContent"
import { AirQualityTabContent } from "./air-quality-tab-content"
import { RainfallTabContent } from "./rainfall-tab-content"
import { WaterloggingTabContent } from "./waterlogging-tab-content"
import { AnalyticsTabContent, type HeatPulseHeaderSyncMeta } from "./analytics-tab-content"
import { HotspotsTabContent } from "./hotspots-tab-content"
import { HistoricalTabContent } from "./historical-tab-content"
import { ForecastTabContent } from "./forecast-tab-content"
import { EnvironmentalIntelligenceMapView } from "./heat-map/environmental-intelligence-map-view"
import { Card, CardHeader, Badge } from "./primitives"
import { IntroOverlay } from "./intro-overlay"
import { ClimoraLogo } from "@/components/branding/ClimoraLogo"
import { CLIMORA_BRAND, getClimoraPageTitle } from "@/lib/branding"

function formatLocationLabel(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback
  const cleaned = raw.replace(/\s*Eco-Shield$/i, "").trim()
  return cleaned || fallback
}
import {
  Shield,
  Map as MapIcon,
  Sparkles,
  ListChecks,
  GitCompareArrows,
  Layers,
  FlaskConical,
  Wind,
  CloudRain,
  Waves,
  LineChart,
  AlertCircle,
  History,
  Clock,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Compass,
  Zap,
  Volume2,
  VolumeX,
  AlertTriangle
} from "lucide-react"

export type TabId =
  | "analytics"
  | "forecast"
  | "historical"
  | "map"
  | "air_quality"
  | "rainfall"
  | "waterlogging"
  | "hotspots"
  | "plan"

interface TabItem {
  id: TabId
  label: string
  icon: React.ReactNode
}

interface TabGroup {
  title: string
  items: TabItem[]
}

const TAB_GROUPS: TabGroup[] = [
  {
    title: "Analysis & Forecast",
    items: [
      { id: "analytics", label: "Heat Pulse", icon: <LineChart size={18} /> },
      { id: "forecast", label: "Safe Hours", icon: <Clock size={18} /> },
      { id: "historical", label: "Climate Echo", icon: <History size={18} /> },
    ],
  },
  {
    title: "Geospatial Views",
    items: [
      { id: "map", label: "Heat Map", icon: <MapIcon size={18} /> },
    ],
  },
  {
    title: "Environmental Hazards",
    items: [
      { id: "air_quality", label: "PureAir", icon: <Wind size={18} /> },
      { id: "rainfall", label: "RainFlow", icon: <CloudRain size={18} /> },
      { id: "waterlogging", label: "DrainSafe", icon: <Waves size={18} /> },
      { id: "hotspots", label: "Risk Horizon", icon: <Compass size={18} /> },
    ],
  },
  {
    title: "Decision & AI",
    items: [
      { id: "plan", label: "Intervention Plan", icon: <ListChecks size={18} /> },
    ],
  },
]

const ALL_TABS: TabItem[] = TAB_GROUPS.flatMap((g) => g.items)

export function Dashboard() {
  const initialZones = useMemo(() => generateZones(), [])
  const [zones, setZones] = useState<Zone[]>(initialZones)

  useEffect(() => {
    const controller = new AbortController()
    async function fetchLiveTemps() {
      try {
        const res = await fetch("/api/environment/current?cityId=thane", {
          signal: controller.signal,
        })
        if (!res.ok) return
        const json = await res.json()
        const baseTemp = json?.data?.current?.temperature2m
        if (typeof baseTemp !== "number" || !Number.isFinite(baseTemp) || controller.signal.aborted) {
          return
        }

        setZones((prev) =>
          prev.map((z) => {
            const airTemp = +(baseTemp + ((z.row % 3) - 1) * 0.4).toFixed(2)
            const lstExcess =
              13 +
              z.ndbi * 14 +
              (1 - Math.max(z.ndvi, 0)) * 10 +
              z.buildingDensity * 6 -
              (z.albedo - 0.15) * 8
            const lst = +(airTemp + lstExcess).toFixed(2)
            const utci = +computeUTCI(airTemp, lst, z.humidity).toFixed(2)
            const riskClass = classifyRisk(utci)
            return { ...z, airTemp, lst, utci, riskClass }
          })
        )
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          console.error("Live weather fetch failed:", err)
        }
      }
    }
    fetchLiveTemps()
    return () => {
      controller.abort()
    }
  }, [])

  const summary = useMemo(() => summarize(zones), [zones])
  const [tab, setTab] = useState<TabId>("analytics")

  useEffect(() => {
    if (typeof window === "undefined") return
    const params = new URLSearchParams(window.location.search)
    const requested = params.get("tab")?.trim().toLowerCase()
    if (!requested) return

    if (requested === "thane" || requested === "thane-live" || requested === "thane_live") {
      setTab("map")
      params.set("tab", "map")
      const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`
      window.history.replaceState(null, "", nextUrl)
      return
    }

    if (requested === "drainsafe" || requested === "drain-safe") {
      setTab("waterlogging")
      return
    }

    if (
      requested === "risk-horizon" ||
      requested === "risk_horizon" ||
      requested === "riskhorizon" ||
      requested === "hotspots"
    ) {
      setTab("hotspots")
      return
    }

    if (
      requested === "intervention" ||
      requested === "intervention-plan" ||
      requested === "intervention_plan" ||
      requested === "plan"
    ) {
      setTab("plan")
      return
    }

    // Redirect obsolete user-facing routes cleanly to Intervention Plan
    if (requested === "drivers" || requested === "model" || requested === "architecture") {
      setTab("plan")
      params.set("tab", "plan")
      const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`
      window.history.replaceState(null, "", nextUrl)
      return
    }

    const matched = ALL_TABS.find((t) => t.id === requested)
    if (matched) {
      setTab(matched.id)
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    const handleNavigateTab = (event: Event) => {
      const custom = event as CustomEvent<{ tab?: TabId }>
      const targetTab = custom.detail?.tab
      if (!targetTab) return
      if (ALL_TABS.some((t) => t.id === targetTab)) {
        setTab(targetTab)
        try {
          const params = new URLSearchParams(window.location.search)
          params.set("tab", targetTab)
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}?${params.toString()}${window.location.hash}`
          )
        } catch {
          // Ignore history API restrictions
        }
      }
    }
    window.addEventListener("climora:navigate-tab", handleNavigateTab)
    return () => window.removeEventListener("climora:navigate-tab", handleNavigateTab)
  }, [])
  const [selectedId, setSelectedId] = useState<string>(summary.hottestZone.id)
  const [searchQuery, setSearchQuery] = useState("")
  const [searchError, setSearchError] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [isMobileOpen, setIsMobileOpen] = useState(false)
  const [showLiveAlertBanner, setShowLiveAlertBanner] = useState(true)
  const [showIntro, setShowIntro] = useState(true)
  const lastHiddenAtRef = useRef<number | null>(null)

  useEffect(() => {
    if (typeof window === "undefined") return
    const LEGACY_INTRO_KEYS = ["climora_intro_seen", "climora_intro_session"]

    try {
      // Remove legacy intro-suppression keys while preserving all user preferences and app data
      for (const key of LEGACY_INTRO_KEYS) {
        window.sessionStorage.removeItem(key)
        window.localStorage.removeItem(key)
      }
    } catch {
      // Ignore storage access errors in restricted browsing contexts
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return

    // Account for iOS standalone PWA restoring an existing web-app session after a long idle period,
    // without treating normal short app switches (visibilitychange) as a new launch.
    const STANDALONE_IDLE_RELAUNCH_MS = 30 * 60 * 1000
    const isStandaloneApp = () =>
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(display-mode: standalone)").matches) ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        lastHiddenAtRef.current = Date.now()
        return
      }
      if (
        document.visibilityState === "visible" &&
        lastHiddenAtRef.current !== null &&
        isStandaloneApp()
      ) {
        const hiddenDurationMs = Date.now() - lastHiddenAtRef.current
        lastHiddenAtRef.current = null
        if (hiddenDurationMs >= STANDALONE_IDLE_RELAUNCH_MS) {
          setShowIntro(true)
        }
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange)
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [])

  const handleEnterDashboard = useCallback(() => {
    setShowIntro(false)
  }, [])
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [heatPulseMeta, setHeatPulseMeta] = useState<HeatPulseHeaderSyncMeta | null>(null)
  const [safeHoursMeta, setSafeHoursMeta] = useState<HeatPulseHeaderSyncMeta | null>(null)
  const [historicalMeta, setHistoricalMeta] = useState<HeatPulseHeaderSyncMeta | null>(null)
  const [heatMapMeta, setHeatMapMeta] = useState<HeatPulseHeaderSyncMeta | null>(null)
  const [pureAirMeta, setPureAirMeta] = useState<HeatPulseHeaderSyncMeta | null>(null)
  const [rainFlowMeta, setRainFlowMeta] = useState<HeatPulseHeaderSyncMeta | null>(null)
  const [drainSafeMeta, setDrainSafeMeta] = useState<HeatPulseHeaderSyncMeta | null>(null)
  const [riskHorizonMeta, setRiskHorizonMeta] = useState<HeatPulseHeaderSyncMeta | null>(null)
  const [interventionPlanMeta, setInterventionPlanMeta] = useState<HeatPulseHeaderSyncMeta | null>(null)
  const [safeHoursLocationTrigger, setSafeHoursLocationTrigger] = useState(0)
  const [historicalLocationTrigger, setHistoricalLocationTrigger] = useState(0)
  const [heatMapLocationTrigger, setHeatMapLocationTrigger] = useState(0)
  const [pureAirLocationTrigger, setPureAirLocationTrigger] = useState(0)
  const [drainSafeLocationTrigger, setDrainSafeLocationTrigger] = useState(0)
  const [riskHorizonLocationTrigger, setRiskHorizonLocationTrigger] = useState(0)
  const [interventionPlanLocationTrigger, setInterventionPlanLocationTrigger] = useState(0)
  const { play, playForTab, setEnabled: setSoundEngineEnabled } = useWeatherSound()

  const toggleSound = useCallback(() => {
    const next = !soundEnabled
    setSoundEnabled(next)
    setSoundEngineEnabled(next)
    if (next) play("eco_chime")
  }, [soundEnabled, play, setSoundEngineEnabled])

  const selectedZone = zones.find((z) => z.id === selectedId) ?? summary.hottestZone
  const activeTabMeta = ALL_TABS.find((t) => t.id === tab)

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = getClimoraPageTitle(activeTabMeta?.label)
    }
  }, [tab, activeTabMeta?.label])

  const activeHeaderMeta =
    tab === "forecast"
      ? (safeHoursMeta ?? heatPulseMeta)
      : tab === "historical"
      ? (historicalMeta ?? heatPulseMeta)
      : tab === "map"
      ? (heatMapMeta ?? heatPulseMeta)
      : tab === "air_quality"
      ? (pureAirMeta ?? heatPulseMeta)
      : tab === "rainfall"
      ? (rainFlowMeta ?? heatPulseMeta)
      : tab === "waterlogging"
      ? (drainSafeMeta ?? heatPulseMeta)
      : tab === "hotspots"
      ? (riskHorizonMeta ?? heatPulseMeta)
      : tab === "plan"
      ? (interventionPlanMeta ?? heatPulseMeta)
      : heatPulseMeta

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!searchQuery.trim()) {
      setSearchError(false)
      return
    }

    play("ui_search")
    const q = searchQuery.toLowerCase().trim()
    const found = zones.find((z) => {
      if (z.name.toLowerCase().includes(q)) return true
      const cellIdPattern = new RegExp(`^(?:cell\\s*)?${z.row}\\s*[-–,\\s]\\s*${z.col}$`, "i")
      if (cellIdPattern.test(q)) return true
      return false
    })

    if (found) {
      setSelectedId(found.id)
      setSearchError(false)
      play("success_chime")
    } else {
      setSearchError(true)
      play("ui_dismiss")
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row relative overflow-x-hidden">
      {/* Climora Cinematic Intro Overlay */}
      <IntroOverlay
        isOpen={showIntro}
        onEnter={handleEnterDashboard}
      />
      {/* Mobile Backdrop Overlay */}
      {isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 z-[9990] bg-slate-950/80 backdrop-blur-md transition-opacity md:hidden"
        />
      )}

      {/* ── 3D Slide-In Left Sidebar (Dark Earth #3D405B) ── */}
      <aside
        className={`fixed md:sticky top-0 left-0 z-[9995] h-screen flex flex-col border-r border-[#84A59D]/30 bg-[#3D405B] text-[#F4F1DE] backdrop-blur-xl sidebar-3d-panel perspective-1000 ${
          isMobileOpen
            ? "translate-x-0 animate-slide-in-3d w-[280px]"
            : "-translate-x-full md:translate-x-0"
        } ${isCollapsed ? "md:w-[76px]" : "md:w-[280px]"}`}
      >
        {/* Sidebar Header & Brand */}
        <div
          className={`flex border-b border-[#84A59D]/20 ${
            isCollapsed
              ? "flex-col items-center justify-center gap-2.5 px-2 py-4"
              : "flex-row items-center justify-between px-4 py-4"
          }`}
        >
          <div className={`flex items-center overflow-hidden ${isCollapsed ? "justify-center" : "gap-2.5"}`}>
            {isCollapsed ? (
              <div
                className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2E3146]/90 border border-[#84A59D]/30 shadow-[0_0_15px_rgba(132,165,157,0.22)] transition-transform hover:scale-105"
                title={`${CLIMORA_BRAND.name} — ${CLIMORA_BRAND.slogan}`}
                aria-label={CLIMORA_BRAND.name}
              >
                <ClimoraLogo variant="emblem" surface="dark" className="h-7 w-7" />
              </div>
            ) : tab === "waterlogging" ? (
              <button
                type="button"
                onClick={() => setDrainSafeLocationTrigger((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D9CE] bg-[#EFECE2] px-3 py-1 text-xs font-semibold text-[#242536] hover:bg-[#E6E3D7] transition-colors cursor-pointer"
                title="Change DrainSafe location across India"
              >
                <span>{formatLocationLabel(drainSafeMeta?.ecoShieldLabel ?? heatPulseMeta?.ecoShieldLabel, "Thane")}</span>
              </button>
            ) : tab === "hotspots" ? (
              <button
                type="button"
                onClick={() => setRiskHorizonLocationTrigger((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D9CE] bg-[#EFECE2] px-3 py-1 text-xs font-semibold text-[#242536] hover:bg-[#E6E3D7] transition-colors cursor-pointer"
                title="Select Risk Horizon location across India"
              >
                <span>{formatLocationLabel(riskHorizonMeta?.ecoShieldLabel ?? heatPulseMeta?.ecoShieldLabel, "India")}</span>
              </button>
            ) : tab === "plan" ? (
              <button
                type="button"
                onClick={() => setInterventionPlanLocationTrigger((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D9CE] bg-[#EFECE2] px-3 py-1 text-xs font-semibold text-[#242536] hover:bg-[#E6E3D7] transition-colors cursor-pointer"
                title="Change Intervention Plan location"
              >
                <span>{formatLocationLabel(interventionPlanMeta?.ecoShieldLabel ?? heatPulseMeta?.ecoShieldLabel, "India")}</span>
              </button>
            ) : (
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ClimoraLogo variant="emblem" surface="dark" className="h-8 w-8 shrink-0" />
                  <span className="font-serif text-base font-bold tracking-[0.18em] uppercase text-[#F4F1DE] truncate">
                    {CLIMORA_BRAND.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 pl-0.5 mt-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#84A59D] animate-pulse shrink-0" />
                  <span className="text-[10px] tracking-wide text-[#84A59D] truncate font-medium">
                    {CLIMORA_BRAND.slogan}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Desktop Collapse Toggle */}
          <button
            type="button"
            onClick={() => { setIsCollapsed(!isCollapsed); play(isCollapsed ? "ui_open" : "ui_close") }}
            className="hidden md:flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#84A59D]/30 bg-[#2E3146] text-[#84A59D] hover:text-white hover:bg-[#84A59D]/20 transition-colors shadow-sm"
            title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={() => { setIsMobileOpen(false); play("ui_close") }}
            className="flex md:hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#84A59D]/30 text-[#84A59D] hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Sidebar Navigation Items */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6 custom-scrollbar preserve-3d">
          {TAB_GROUPS.map((group, idx) => (
            <div key={idx} className="space-y-1.5">
              {!isCollapsed && (
                <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#84A59D]/80">
                  {group.title}
                </div>
              )}
              <div className="space-y-1">
                {group.items.map((t) => {
                  const isActive = tab === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTab(t.id)
                        setIsMobileOpen(false)
                        playForTab(t.id)
                      }}
                      className={`tab-3d-item w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                        isActive
                          ? "active-3d"
                          : "text-[#F2E9E4]/80 hover:text-white hover:bg-[#84A59D]/15"
                      }`}
                      title={isCollapsed ? t.label : undefined}
                    >
                      <span className={`shrink-0 transition-transform ${isActive ? "scale-110 text-white" : "text-[#84A59D]"}`}>
                        {t.icon}
                      </span>
                      {!isCollapsed && <span className="truncate">{t.label}</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Mobile Sidebar Intro Replay Control */}
        <div className="px-3 pb-2 md:hidden">
          <button
            type="button"
            onClick={() => {
              setIsMobileOpen(false)
              setShowIntro(true)
            }}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#E07A5F]/40 bg-[#E07A5F]/15 px-3 py-2 text-xs font-bold text-[#F4F1DE] hover:bg-[#E07A5F]/25 transition-colors cursor-pointer"
            title="Replay Climora Intro"
          >
            <Zap size={14} className="text-[#E07A5F]" />
            <span>Replay Intro</span>
          </button>
        </div>

        {/* Sidebar Footer */}
        {!isCollapsed && (
          <div className="px-3 py-3 border-t border-[#84A59D]/20 bg-[#2E3146]/60 flex items-center justify-center gap-2 text-[9px] tracking-[0.1em] uppercase text-[#84A59D] font-medium">
            <ClimoraLogo variant="emblem" surface="dark" className="h-4 w-4 shrink-0" />
            <span className="truncate">{CLIMORA_BRAND.descriptor}</span>
          </div>
        )}
      </aside>

      {/* ── Main Content Area ── */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar */}
        <header className={`${tab === "air_quality" || tab === "analytics" || tab === "forecast" || tab === "historical" || tab === "rainfall" || tab === "waterlogging" || tab === "hotspots" || tab === "plan" ? "hidden md:flex" : "flex"} sticky top-0 z-[9980] border-b border-[#84A59D]/25 bg-[#F4F1DE]/90 backdrop-blur-md px-4 py-3 sm:px-6 items-center justify-between gap-4 shadow-sm`}>
          <div className="flex items-center gap-3">
            {/* Mobile Hamburger Toggle */}
            <button
              type="button"
              onClick={() => { setIsMobileOpen(true); play("ui_open") }}
              className="flex md:hidden h-9 w-9 items-center justify-center rounded-lg border border-[#84A59D]/30 bg-white/60 text-[#3D405B] hover:bg-[#F2E9E4]"
            >
              <Menu size={18} />
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex md:hidden items-center shrink-0">
                <ClimoraLogo variant="emblem" surface="light" className="h-7 w-7" />
              </div>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#5C627A] shrink-0">
                <ClimoraLogo variant="emblem" surface="light" className="h-4 w-4 hidden md:inline-block" />
                <span className="font-medium text-[#3D405B]/80">{CLIMORA_BRAND.name}</span>
                <span className="text-[#84A59D]">/</span>
              </span>
              <div className="flex items-center gap-2 font-serif font-bold text-[#3D405B] text-sm sm:text-base truncate">
                <span className="text-[#84A59D] shrink-0">{activeTabMeta?.icon}</span>
                <span className="truncate">{activeTabMeta?.label}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setShowIntro(true)}
              className="flex items-center gap-1.5 rounded-full border border-[#E07A5F]/40 bg-[#E07A5F]/15 px-3 py-1 text-xs font-bold text-[#E07A5F] hover:bg-[#E07A5F]/25 transition-all shadow-sm cursor-pointer"
              title="Replay Climora Intro"
            >
              <Zap size={14} className="animate-pulse" />
              <span>Intro</span>
            </button>
            {/* 🔊 Sound Toggle */}
            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? "Mute weather sounds" : "Enable weather sounds"}
              className="flex items-center justify-center h-7 w-7 rounded-full border border-[#84A59D]/40 bg-[#84A59D]/10 text-[#376653] hover:bg-[#84A59D]/20 transition-all shadow-2xs cursor-pointer"
              aria-label={soundEnabled ? "Mute audio" : "Enable audio"}
            >
              {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                activeHeaderMeta?.serviceState === "UNAVAILABLE"
                  ? "border-[#E0B5AC] bg-[#F8E5E2] text-[#A83B2A]"
                  : activeHeaderMeta?.serviceState === "PARTIAL" || activeHeaderMeta?.serviceState === "STALE"
                  ? "border-[#E6CFA3] bg-[#FBF2DC] text-[#8E6319]"
                  : "border-[#B9D3C2] bg-[#E5EFE7] text-[#2F5B48]"
              }`}
              title={
                activeHeaderMeta?.lastUpdatedAt
                  ? `Status: ${activeHeaderMeta.serviceLabel} · Last updated ${new Date(activeHeaderMeta.lastUpdatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })}`
                  : "Environmental data service status"
              }
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  activeHeaderMeta?.serviceState === "UNAVAILABLE"
                    ? "bg-[#C95D48]"
                    : activeHeaderMeta?.serviceState === "PARTIAL" || activeHeaderMeta?.serviceState === "STALE"
                    ? "bg-[#D99B29]"
                    : "bg-[#439A67] heat-pulse-dot"
                }`}
              />
              <span>{activeHeaderMeta?.serviceLabel ?? "Live Earth Pulse"}</span>
            </span>
            {tab === "forecast" ? (
              <button
                type="button"
                onClick={() => setSafeHoursLocationTrigger((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D9CE] bg-[#EFECE2] px-3 py-1 text-xs font-semibold text-[#242536] hover:bg-[#E6E3D7] transition-colors cursor-pointer"
                title="Change Safe Hours location across India"
              >
                <span>{formatLocationLabel(safeHoursMeta?.ecoShieldLabel ?? heatPulseMeta?.ecoShieldLabel, "Thane")}</span>
              </button>
            ) : tab === "historical" ? (
              <button
                type="button"
                onClick={() => setHistoricalLocationTrigger((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D9CE] bg-[#EFECE2] px-3 py-1 text-xs font-semibold text-[#242536] hover:bg-[#E6E3D7] transition-colors cursor-pointer"
                title="Change Climate Echo location across India"
              >
                <span>{formatLocationLabel(historicalMeta?.ecoShieldLabel ?? heatPulseMeta?.ecoShieldLabel, "Thane")}</span>
              </button>
            ) : tab === "map" ? (
              <button
                type="button"
                onClick={() => setHeatMapLocationTrigger((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D9CE] bg-[#EFECE2] px-3 py-1 text-xs font-semibold text-[#242536] hover:bg-[#E6E3D7] transition-colors cursor-pointer"
                title="Change Environmental Intelligence Map location across India"
              >
                <span>{formatLocationLabel(heatMapMeta?.ecoShieldLabel ?? heatPulseMeta?.ecoShieldLabel, "India")}</span>
              </button>
            ) : tab === "air_quality" ? (
              <button
                type="button"
                onClick={() => setPureAirLocationTrigger((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D9CE] bg-[#EFECE2] px-3 py-1 text-xs font-semibold text-[#242536] hover:bg-[#E6E3D7] transition-colors cursor-pointer"
                title="Change PureAir location across India"
              >
                <span>{formatLocationLabel(pureAirMeta?.ecoShieldLabel ?? heatPulseMeta?.ecoShieldLabel, "Thane")}</span>
              </button>
            ) : tab === "waterlogging" ? (
              <button
                type="button"
                onClick={() => setDrainSafeLocationTrigger((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D9CE] bg-[#EFECE2] px-3 py-1 text-xs font-semibold text-[#242536] hover:bg-[#E6E3D7] transition-colors cursor-pointer"
                title="Change DrainSafe location across India"
              >
                <span>{formatLocationLabel(drainSafeMeta?.ecoShieldLabel ?? heatPulseMeta?.ecoShieldLabel, "Thane")}</span>
              </button>
            ) : tab === "hotspots" ? (
              <button
                type="button"
                onClick={() => setRiskHorizonLocationTrigger((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D9CE] bg-[#EFECE2] px-3 py-1 text-xs font-semibold text-[#242536] hover:bg-[#E6E3D7] transition-colors cursor-pointer"
                title="Select Risk Horizon location across India"
              >
                <span>{formatLocationLabel(riskHorizonMeta?.ecoShieldLabel ?? heatPulseMeta?.ecoShieldLabel, "India")}</span>
              </button>
            ) : tab === "plan" ? (
              <button
                type="button"
                onClick={() => setInterventionPlanLocationTrigger((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D9CE] bg-[#EFECE2] px-3 py-1 text-xs font-semibold text-[#242536] hover:bg-[#E6E3D7] transition-colors cursor-pointer"
                title="Change Intervention Plan location"
              >
                <span>{formatLocationLabel(interventionPlanMeta?.ecoShieldLabel ?? heatPulseMeta?.ecoShieldLabel, "India")}</span>
              </button>
            ) : (
              <span className="inline-flex items-center rounded-full border border-[#D8D9CE] bg-[#EFECE2] px-3 py-1 text-xs font-semibold text-[#242536]">
                {tab === "analytics"
                  ? formatLocationLabel(heatPulseMeta?.ecoShieldLabel, "India")
                  : tab === "rainfall"
                  ? formatLocationLabel(rainFlowMeta?.ecoShieldLabel, "India")
                  : "Thane"}
              </span>
            )}
          </div>
        </header>

        {/* ⚠️ Eco Alert / Status Banner (Grounded in live environmental service status) */}
        {showLiveAlertBanner && tab !== "plan" && (
          <div className={`${tab === "air_quality" || tab === "analytics" || tab === "forecast" || tab === "historical" || tab === "rainfall" || tab === "waterlogging" || tab === "hotspots" ? "hidden md:flex" : "flex"} bg-[#BE755D] border-b border-[#A8624B]/60 px-4 sm:px-6 py-2 text-xs text-[#FAF9F3] shadow-xs items-center justify-between gap-3 z-[9970]`}>
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle size={14} className="text-[#FAF9F3] shrink-0" />
              <span className="font-bold uppercase tracking-wide shrink-0">
                {activeHeaderMeta?.banner.heading ?? "MONITORING STATUS:"}
              </span>
              <span className="truncate font-medium text-[#FAF9F3]/95">
                {activeHeaderMeta?.banner.message ??
                  "Connecting to live Open-Meteo NWP & CAMS feeds across monitored Indian cities — official IMD/CPCB warnings always take priority."}
              </span>
            </div>
            <button
              type="button"
              onClick={() => { setShowLiveAlertBanner(false); play("ui_dismiss") }}
              className="p-1 rounded text-[#FAF9F3]/85 hover:text-white hover:bg-black/15 transition-colors shrink-0 cursor-pointer"
              title="Dismiss Banner"
              aria-label="Dismiss alert banner"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Tab View Container */}
        <main className={`flex-1 ${tab === "analytics" || tab === "forecast" || tab === "historical" || tab === "rainfall" || tab === "waterlogging" || tab === "hotspots" || tab === "plan" ? "p-0 md:p-5 lg:p-6" : "p-3.5 sm:p-5 lg:p-6"} max-w-[1440px] w-full mx-auto space-y-5`}>
          {tab === "map" ? (
            <EnvironmentalIntelligenceMapView
              openLocationPickerSignal={heatMapLocationTrigger}
              onHeaderMetaChange={setHeatMapMeta}
              onNavigateTab={(target) => {
                setTab(target)
                playForTab(target)
              }}
            />
          ) : null}

          {tab === "plan" ? (
            <InterventionPlanTabContent
              onHeaderMetaChange={setInterventionPlanMeta}
              openLocationPickerSignal={interventionPlanLocationTrigger}
              onOpenMobileMenu={() => {
                setIsMobileOpen(true)
                play("ui_open")
              }}
              onNavigateTab={(target) => {
                setTab(target)
                playForTab(target)
              }}
            />
          ) : null}
          {tab === "analytics" ? (
            <AnalyticsTabContent
              zones={zones}
              onNavigateTab={(target) => {
                setTab(target)
                playForTab(target)
              }}
              onHeaderMetaChange={setHeatPulseMeta}
              onOpenIntro={() => setShowIntro(true)}
            />
          ) : null}
          {tab === "forecast" ? (
            <ForecastTabContent
              heatPulseEcoShieldLabel={heatPulseMeta?.ecoShieldLabel ?? null}
              openLocationPickerSignal={safeHoursLocationTrigger}
              onHeaderMetaChange={setSafeHoursMeta}
              onNavigateTab={(target) => {
                setTab(target)
                playForTab(target)
              }}
              onOpenMobileMenu={() => {
                setIsMobileOpen(true)
                play("ui_open")
              }}
              onOpenIntro={() => setShowIntro(true)}
            />
          ) : null}
          {tab === "historical" ? (
            <HistoricalTabContent
              openLocationPickerSignal={historicalLocationTrigger}
              onHeaderMetaChange={setHistoricalMeta}
              onNavigateTab={(target) => {
                setTab(target)
                playForTab(target)
              }}
              onOpenMobileMenu={() => {
                setIsMobileOpen(true)
                play("ui_open")
              }}
              onOpenIntro={() => setShowIntro(true)}
            />
          ) : null}
          {tab === "air_quality" ? (
            <AirQualityTabContent
              openLocationPickerSignal={pureAirLocationTrigger}
              onHeaderMetaChange={setPureAirMeta}
              onNavigateTab={(target) => {
                setTab(target)
                playForTab(target)
              }}
              onOpenMobileMenu={() => {
                setIsMobileOpen(true)
                play("ui_open")
              }}
              onShowAlertBanner={() => setShowLiveAlertBanner(true)}
            />
          ) : null}
          {tab === "rainfall" ? (
            <RainfallTabContent
              onHeaderMetaChange={setRainFlowMeta}
              onNavigateTab={(target) => {
                setTab(target)
                playForTab(target)
              }}
              onOpenMobileMenu={() => {
                setIsMobileOpen(true)
                play("ui_open")
              }}
            />
          ) : null}
          {tab === "waterlogging" ? (
            <WaterloggingTabContent
              onHeaderMetaChange={setDrainSafeMeta}
              openLocationPickerSignal={drainSafeLocationTrigger}
              onOpenMobileMenu={() => setIsMobileOpen(true)}
              onNavigateTab={(target) => {
                setTab(target)
                playForTab(target)
              }}
            />
          ) : null}
          {tab === "hotspots" ? (
            <HotspotsTabContent
              zones={zones}
              onHeaderMetaChange={setRiskHorizonMeta}
              openLocationPickerSignal={riskHorizonLocationTrigger}
              onOpenMobileMenu={() => {
                setIsMobileOpen(true)
                play("ui_open")
              }}
              onNavigateTab={(target) => {
                setTab(target)
                playForTab(target)
              }}
            />
          ) : null}
          <footer className={`${tab === "air_quality" || tab === "analytics" || tab === "forecast" || tab === "rainfall" || tab === "hotspots" || tab === "plan" ? "hidden md:flex" : "flex"} mt-10 border-t border-border pt-6 pb-2 flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs leading-relaxed text-muted-foreground`}>
            <div className="flex items-center gap-3 flex-wrap">
              <ClimoraLogo variant="horizontal" surface="light" className="h-6 w-auto" />
              <span className="hidden sm:inline text-[#84A59D]/60">·</span>
              <span className="font-medium text-[#3D405B]">{CLIMORA_BRAND.slogan}</span>
              <span className="hidden md:inline text-[#84A59D]/60">·</span>
              <span className="hidden md:inline text-[10px] tracking-[0.12em] uppercase text-[#5C627A]">
                {CLIMORA_BRAND.descriptor}
              </span>
            </div>
            <a
              href="https://dhirajjadhavportfolio.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-medium text-[#5C627A] hover:text-[#3D405B] transition-colors shrink-0"
            >
              Created by {CLIMORA_BRAND.developer}
            </a>
          </footer>
        </main>
      </div>
    </div>
  )
}

function ZoneQuickCard({ zone, onOpen }: { zone: ReturnType<typeof generateZones>[number]; onOpen: () => void }) {
  const { play } = useWeatherSound()
  return (
    <Card>
      <CardHeader
        title={zone.name}
        subtitle={`Selected locality · ${zone.lat}°N, ${zone.lon}°E`}
        action={<Badge tone={zone.riskClass}>{zone.riskClass} risk</Badge>}
      />
      <div className="space-y-3 p-5">
        <div className="grid grid-cols-2 gap-3">
          <Big label="Surface temp" value={`${zone.lst}°C`} tone="var(--heat-high)" />
          <Big label="Thermal comfort" value={`${zone.utci}°C`} tone="var(--heat-medium)" />
        </div>
        <button
          type="button"
          onClick={() => { play("heatwave"); onOpen() }}
          className="w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-brand-foreground transition-opacity hover:opacity-90"
        >
          Analyse drivers & simulate cooling
        </button>
      </div>
    </Card>
  )
}

function Big({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-lg bg-muted/50 p-3">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="mt-1 font-mono text-xl font-semibold tabular-nums" style={{ color: tone }}>
        {value}
      </div>
    </div>
  )
}

function ZonePicker({
  zones,
  selectedId,
  onSelect,
}: {
  zones: ReturnType<typeof generateZones>
  selectedId: string
  onSelect: (id: string) => void
}) {
  const { play } = useWeatherSound()
  const named = zones.filter((z) => !z.name.startsWith("Thane Zone")).slice(0, 30)
  return (
    <Card className="p-4">
      <label htmlFor="zone-select" className="mb-2 block text-xs font-medium text-muted-foreground">
        Jump to a known Thane locality
      </label>
      <div className="flex flex-wrap gap-2">
        {named.map((z) => (
          <button
            key={z.id}
            type="button"
            onClick={() => { play("raindrop"); onSelect(z.id) }}
            className={`rounded-full border px-3 py-1 text-xs transition-colors ${
              z.id === selectedId
                ? "border-brand bg-brand/15 text-brand"
                : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            {z.name}
          </button>
        ))}
      </div>
      <input type="hidden" id="zone-select" value={selectedId} readOnly />
    </Card>
  )
}
