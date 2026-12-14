"use client"

import React, { useEffect, useState, useRef, useCallback, useMemo } from "react"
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
  Maximize2,
  Flame,
  ChevronRight,
  MoreVertical,
  Target,
  Users,
  Droplet,
  Home,
  Sun,
  BarChart3,
  Search,
  LocateFixed,
  X,
  CheckCheck,
  Info,
  ArrowUp,
  ArrowDown,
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
import type { Zone } from "@/lib/types"
import type {
  HeatPulsePayload,
  HeatPulseScope,
  HeatPulseServiceState,
  HeatPulseCityReading,
} from "@/lib/environment/heat-pulse"
import type { EnvironmentalLocation } from "@/lib/environment/types"
import { ALL_36_INDIA_REGIONS } from "@/lib/environment/india-registry"
import { HeatPulseSkyline } from "./heat-pulse-skyline"
import { HeatPulseIndiaMap } from "./heat-pulse-india-map"
import { HeatPulseMobile, type MobileNavTabId } from "./heat-pulse-mobile"
import { useIsDesktop } from "@/hooks/useIsDesktop"
import { requestCurrentDeviceLocation } from "@/lib/environment/geolocation-client"

export interface HeatPulseHeaderSyncMeta {
  ecoShieldLabel: string
  serviceState: HeatPulseServiceState
  serviceLabel: string
  lastUpdatedAt: string | null
  banner: HeatPulsePayload["banner"]
}

interface Props {
  zones?: Zone[]
  onNavigateTab?: (tab: MobileNavTabId) => void
  onHeaderMetaChange?: (meta: HeatPulseHeaderSyncMeta) => void
  onOpenIntro?: () => void
}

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

const ALL_INDIAN_STATES_AND_UTS = ALL_36_INDIA_REGIONS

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

function getAqiBadgeTone(category: string | null): string {
  if (!category) return "bg-[#E8ECE5] text-[#5E636E]"
  const lower = category.toLowerCase()
  if (lower.includes("good")) return "bg-[#DDECE0] text-[#2F6A4A]"
  if (lower.includes("moderate")) return "bg-[#F4ECD4] text-[#8E6A1E]"
  if (lower.includes("sensitive")) return "bg-[#F9E3D0] text-[#B85A24]"
  return "bg-[#F5D6CF] text-[#A83B2A]"
}

function getStressTextColor(level: string): string {
  if (level === "Extreme" || level === "Very High") return "text-[#9C2F23]"
  if (level === "High") return "text-[#B84A2E]"
  if (level === "Moderate") return "text-[#A06224]"
  if (level === "Low") return "text-[#376653]"
  return "text-[#6B707B]"
}

export function AnalyticsTabContent({ onNavigateTab, onHeaderMetaChange, onOpenIntro }: Props) {
  const isDesktop = useIsDesktop()
  const [scope, setScope] = useState<HeatPulseScope>("national")
  const [selectedState, setSelectedState] = useState<string>("Maharashtra")
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null)
  const [customCityParams, setCustomCityParams] = useState<{
    lat: number
    lon: number
    name: string
    state?: string | null
  } | null>(null)

  const [payload, setPayload] = useState<HeatPulsePayload | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [syncing, setSyncing] = useState<boolean>(false)
  const [fetchError, setFetchError] = useState<string | null>(null)

  // Chart interactive states
  const [chartFocus, setChartFocus] = useState<ChartFocusMode>("today")
  const [showYesterdayLine, setShowYesterdayLine] = useState<boolean>(true)
  const [showSevenDayLine, setShowSevenDayLine] = useState<boolean>(true)
  const [showChartMenu, setShowChartMenu] = useState<boolean>(false)

  // Notification panel state (backed by real advisories)
  const [showNotifications, setShowNotifications] = useState<boolean>(false)
  const [readIds, setReadIds] = useState<Set<string>>(new Set())

  // City search state (Open-Meteo Geocoding)
  const [citySearchQuery, setCitySearchQuery] = useState<string>("")
  const [citySearchResults, setCitySearchResults] = useState<EnvironmentalLocation[]>([])
  const [searchingCities, setSearchingCities] = useState<boolean>(false)
  const [geoStatus, setGeoStatus] = useState<string | null>(null)

  const abortControllerRef = useRef<AbortController | null>(null)
  const requestSeqRef = useRef<number>(0)
  const notifRef = useRef<HTMLDivElement>(null)
  const chartMenuRef = useRef<HTMLDivElement>(null)

  const loadHeatPulse = useCallback(
    async (opts?: { refresh?: boolean }) => {
      // Cancel any outdated in-flight request so rapid location switches never overwrite newer state
      abortControllerRef.current?.abort()
      const controller = new AbortController()
      abortControllerRef.current = controller
      const seq = ++requestSeqRef.current

      if (opts?.refresh) {
        setSyncing(true)
      } else if (!payload) {
        setLoading(true)
      } else {
        setSyncing(true)
      }
      setFetchError(null)

      try {
        const sp = new URLSearchParams()
        sp.set("scope", scope)
        if (scope === "state") {
          sp.set("state", selectedState)
        } else if (scope === "city" || scope === "coordinates") {
          if (customCityParams) {
            sp.set("lat", String(customCityParams.lat))
            sp.set("lon", String(customCityParams.lon))
            sp.set("name", customCityParams.name)
            if (customCityParams.state) sp.set("state", customCityParams.state)
          } else if (selectedCityId) {
            sp.set("cityId", selectedCityId)
          } else {
            sp.set("cityId", "thane")
          }
        }
        if (opts?.refresh) {
          sp.set("refresh", "true")
        }

        const res = await fetch(`/api/environment/heat-pulse?${sp.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        })
        const json = await res.json()
        // Ignore stale response if a newer selection was triggered
        if (seq !== requestSeqRef.current) return

        if (json?.data) {
          const nextPayload = json.data as HeatPulsePayload
          setPayload(nextPayload)
          onHeaderMetaChange?.({
            ecoShieldLabel: nextPayload.ecoShieldBadgeLabel,
            serviceState: nextPayload.serviceStatus.state,
            serviceLabel: nextPayload.serviceStatus.label,
            lastUpdatedAt: nextPayload.serviceStatus.lastUpdatedAt,
            banner: nextPayload.banner,
          })
        } else {
          setFetchError(json?.error?.message ?? "Unable to load Heat Pulse data.")
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return
        if (seq !== requestSeqRef.current) return
        setFetchError(err instanceof Error ? err.message : "Network error loading Heat Pulse.")
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false)
          setSyncing(false)
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scope, selectedState, selectedCityId, customCityParams, onHeaderMetaChange]
  )

  useEffect(() => {
    loadHeatPulse()

    const POLL_MS = 300_000 // 5 minutes
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return
      loadHeatPulse({ refresh: true })
    }, POLL_MS)

    const onVisibility = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        loadHeatPulse()
      }
    }
    document.addEventListener("visibilitychange", onVisibility)

    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisibility)
      abortControllerRef.current?.abort()
    }
  }, [loadHeatPulse])

  // Close popovers on outside click
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false)
      }
      if (chartMenuRef.current && !chartMenuRef.current.contains(e.target as Node)) {
        setShowChartMenu(false)
      }
    }
    document.addEventListener("mousedown", handleOutside)
    return () => document.removeEventListener("mousedown", handleOutside)
  }, [])

  // Debounced India-wide geocoding search when in City view
  useEffect(() => {
    const q = citySearchQuery.trim()
    if (scope !== "city" || q.length < 2) {
      setCitySearchResults([])
      return
    }
    const timer = setTimeout(async () => {
      setSearchingCities(true)
      try {
        const res = await fetch(`/api/environment/locations?q=${encodeURIComponent(q)}&count=6`)
        const json = await res.json()
        if (json?.ok && Array.isArray(json.data?.results)) {
          setCitySearchResults(json.data.results)
        } else {
          setCitySearchResults([])
        }
      } catch {
        setCitySearchResults([])
      } finally {
        setSearchingCities(false)
      }
    }, 320)
    return () => clearTimeout(timer)
  }, [citySearchQuery, scope])

  const handleSelectMajorCity = useCallback((cityId: string) => {
    setScope("city")
    setCustomCityParams(null)
    setSelectedCityId(cityId)
    setCitySearchQuery("")
    setCitySearchResults([])
  }, [])

  const handleSelectMapCity = useCallback((city: HeatPulseCityReading) => {
    setScope("city")
    setCustomCityParams(null)
    setSelectedCityId(city.cityId)
  }, [])

  const handleSelectHotspotItem = useCallback(
    (item: HeatPulsePayload["trendingHotspots"]["items"][number]) => {
      setScope("city")
      if (item.cityId.startsWith("in-")) {
        setSelectedCityId(null)
        setCustomCityParams({
          lat: item.latitude,
          lon: item.longitude,
          name: item.city,
          state: item.state,
        })
      } else {
        setCustomCityParams(null)
        setSelectedCityId(item.cityId)
      }
    },
    []
  )

  const handleSelectMapState = useCallback((stateName: string) => {
    setScope("state")
    setSelectedState(stateName)
    setSelectedCityId(null)
    setCustomCityParams(null)
  }, [])

  const handleUseBrowserGeolocation = useCallback(async () => {
    setGeoStatus("Requesting location permission...")
    try {
      const fix = await requestCurrentDeviceLocation()
      setGeoStatus(null)
      setScope("city")
      setSelectedCityId(null)
      setCustomCityParams({
        lat: fix.latitude,
        lon: fix.longitude,
        name: fix.city ?? fix.suburb ?? fix.locality ?? fix.displayName,
        state: fix.state ?? "India",
      })
    } catch (err) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Location permission declined or unavailable."
      setGeoStatus(msg)
    }
  }, [])

  const advisories = payload?.advisories ?? []
  const unreadCount = useMemo(
    () => advisories.filter((a) => !readIds.has(a.id)).length,
    [advisories, readIds]
  )

  const markAllRead = () => {
    setReadIds(new Set(advisories.map((a) => a.id)))
  }

  // Dynamic header subtitle grounded in actual scope & monitored coverage
  const overviewSubtitle = useMemo(() => {
    if (!payload) {
      return "Current climate and hazard signals across monitored Indian cities — temperature, heat stress, air quality, rainfall and more."
    }
    if (payload.scope === "city" || payload.scope === "coordinates") {
      return `Current climate and hazard signals for ${payload.selectedLocationLabel} — temperature, heat stress, air quality, rainfall and more.`
    }
    if (payload.scope === "state") {
      return `Current climate and hazard signals across ${payload.selectedLocationLabel} (${payload.coverage.successfulLocationCount}/${payload.coverage.monitoredCityCount} sampled locations) — temperature, heat stress, air quality, rainfall and more.`
    }
    return `Current climate and hazard signals across ${payload.coverage.successfulLocationCount} sampled Indian locations (${payload.coverage.representedStatesCount}/${payload.coverage.totalIndianStatesAndUts} states & UTs) — temperature, heat stress, air quality, rainfall and more.`
  }, [payload])

  const monitoringBadgeText = useMemo(() => {
    if (syncing) return "Updating..."
    if (!payload) return "Loading"
    switch (payload.serviceStatus.state) {
      case "LIVE":
        return "Live Monitoring"
      case "CACHED":
        return "Live Monitoring"
      case "PARTIAL":
        return "Partial Data"
      case "STALE":
        return "Stale Data"
      default:
        return "Unavailable"
    }
  }, [payload, syncing])

  const mobileProps = {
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
    onSelectNational: () => {
      setScope("national")
      setSelectedCityId(null)
      setCustomCityParams(null)
    },
    onSelectState: (stateName: string) => {
      setScope("state")
      setSelectedState(stateName)
      setSelectedCityId(null)
      setCustomCityParams(null)
    },
    onSelectMajorCity: handleSelectMajorCity,
    onSelectSearchCity: (loc: EnvironmentalLocation) => {
      setScope("city")
      setSelectedCityId(null)
      setCustomCityParams({
        lat: loc.latitude,
        lon: loc.longitude,
        name: loc.cityName,
        state: loc.stateName ?? "India",
      })
      setCitySearchQuery("")
      setCitySearchResults([])
    },
    onSelectMapCity: handleSelectMapCity,
    onSelectHotspotItem: handleSelectHotspotItem,
    onCitySearchQueryChange: setCitySearchQuery,
    onUseBrowserGeolocation: handleUseBrowserGeolocation,
    onRefresh: () => loadHeatPulse({ refresh: true }),
    onMarkAllRead: markAllRead,
    onNavigateTab,
    onOpenIntro,
  }

  // Skeleton loading state preserving exact layout proportions
  if (loading && !payload) {
    if (isDesktop === false) {
      return <HeatPulseMobile {...mobileProps} />
    }
    return (
      <div className="space-y-3.5 animate-pulse">
        <div className="h-[136px] rounded-2xl border border-[#E0E1D7] bg-[#FAF9F3]" />
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-[106px] rounded-xl border border-[#E0E1D7] bg-[#FAF9F3]" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-6 h-[320px] rounded-2xl border border-[#E0E1D7] bg-[#FAF9F3]" />
          <div className="lg:col-span-3 h-[320px] rounded-2xl border border-[#E0E1D7] bg-[#FAF9F3]" />
          <div className="lg:col-span-3 h-[320px] rounded-2xl border border-[#E0E1D7] bg-[#FAF9F3]" />
        </div>
        <div className="h-[168px] rounded-2xl border border-[#E0E1D7] bg-[#FAF9F3]" />
      </div>
    )
  }

  const kpis = payload?.kpis
  const chartData = payload?.temperatureComparison.points ?? []
  const peakToday = payload?.temperatureComparison.peakToday ?? null

  const CustomChartTooltip = ({ active, payload: entries, label }: any) => {
    if (!active || !entries || entries.length === 0) return null
    return (
      <div className="rounded-xl border border-[#E0E1D7] bg-[#FAF9F3]/95 px-3 py-2 shadow-lg backdrop-blur-sm text-xs">
        <div className="font-semibold text-[#242536] mb-1 border-b border-[#E6E5DC] pb-1">
          {label} IST
        </div>
        <div className="space-y-1">
          {entries.map((entry: any) => (
            <div key={entry.dataKey} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-[#5A5F6B]">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: entry.stroke }}
                />
                {entry.name}
              </span>
              <span className="font-bold text-[#242536] tabular-nums">
                {entry.value !== null && entry.value !== undefined ? `${entry.value}°C` : "N/A"}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-1.5 pt-1 border-t border-[#E6E5DC] text-[9.5px] text-[#6B707B]">
          Open-Meteo NWP · 2m Air Temp
        </div>
      </div>
    )
  }

  if (isDesktop === false) {
    return <HeatPulseMobile {...mobileProps} />
  }

  return (
    <div className="space-y-3.5 text-[#242536] heat-pulse-fade-up">
      {/* ── 1. MAIN LIVE INDIA OVERVIEW HEADER CARD ── */}
      <section className="rounded-2xl border border-[#E0E1D7] bg-[#FAF9F3] shadow-[0_2px_10px_rgba(36,37,54,0.04)] overflow-visible">
        {/* Top Banner Area with Subtle Indian Skyline */}
        <div className="relative px-4 sm:px-5 pt-4 pb-3.5 overflow-hidden rounded-t-2xl">
          {/* Subtle Sage-Green Indian Skyline Illustration */}
          <HeatPulseSkyline className="hidden lg:block absolute right-[135px] bottom-0 h-[108px] w-[360px] z-0" />

          <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {/* Left Heading Block */}
            <div className="flex items-start sm:items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E4EDDF] border border-[#CBE0C8] text-[#376653]">
                <Radio size={20} strokeWidth={2.1} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="font-serif text-[21px] sm:text-[24px] font-bold tracking-tight text-[#242536] leading-tight">
                    Live India Overview
                  </h1>
                  <span className="hidden sm:inline-block h-5 w-px bg-[#D7D9CE]" />
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F1E7] border border-[#D1E2CE] px-2.5 py-0.5 text-[11px] font-semibold text-[#376653]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        payload?.serviceStatus.state === "UNAVAILABLE"
                          ? "bg-[#C95D48]"
                          : "bg-[#376653] heat-pulse-dot"
                      }`}
                    />
                    Heat Pulse
                  </span>
                  <span className="inline-flex items-center rounded-full bg-[#FBEBDD] border border-[#F0D5BC] px-2.5 py-0.5 text-[11px] font-semibold text-[#C96B33]">
                    {monitoringBadgeText}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#5E636E] leading-relaxed max-w-2xl">
                  {overviewSubtitle}
                </p>
              </div>
            </div>

            {/* Right Controls: Notification Bell + Sync Now */}
            <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
              {/* Notification Bell */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setShowNotifications((prev) => !prev)}
                  className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#E0E1D7] bg-[#FAF9F3] text-[#3D405B] hover:bg-[#F3F1E7] transition-colors shadow-2xs cursor-pointer"
                  title="Environmental advisories & notifications"
                  aria-label="Open notifications"
                >
                  <Bell size={16} strokeWidth={2} />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#D9533F] px-1 text-[10px] font-bold text-white shadow-xs">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {showNotifications && (
                  <div className="absolute right-0 top-11 z-50 w-80 rounded-xl border border-[#E0E1D7] bg-[#FAF9F3] p-3 shadow-xl animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center justify-between border-b border-[#E6E5DC] pb-2 mb-2">
                      <div className="flex items-center gap-1.5">
                        <Bell size={14} className="text-[#376653]" />
                        <span className="text-xs font-bold text-[#242536]">
                          Environmental Advisories ({advisories.length})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={markAllRead}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#376653] hover:underline cursor-pointer"
                          >
                            <CheckCheck size={12} />
                            Mark read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowNotifications(false)}
                          className="p-0.5 text-[#6B707B] hover:text-[#242536] cursor-pointer"
                          aria-label="Close notifications"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>

                    {advisories.length === 0 ? (
                      <div className="py-5 text-center text-xs text-[#6B707B]">
                        No active application advisories for {payload?.selectedLocationLabel ?? "this view"}.
                        <div className="mt-1 text-[10px] opacity-80">
                          Official IMD/CPCB warnings always take priority.
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-0.5">
                        {advisories.map((adv) => {
                          const isUnread = !readIds.has(adv.id)
                          return (
                            <div
                              key={adv.id}
                              onClick={() =>
                                setReadIds((prev) => new Set(prev).add(adv.id))
                              }
                              className={`rounded-lg border p-2.5 text-xs transition-colors cursor-pointer ${
                                isUnread
                                  ? "border-[#E6C5BA] bg-[#FBEBDD]/50"
                                  : "border-[#E6E5DC] bg-[#F3F1E7]/50"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[#242536] leading-tight">
                                  {adv.title}
                                </span>
                                {adv.metricLabel && (
                                  <span className="shrink-0 rounded bg-[#F8E5E2] px-1.5 py-0.5 text-[10px] font-bold text-[#A83B2A]">
                                    {adv.metricLabel}
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-[11px] text-[#5A5F6B] leading-snug">
                                {adv.message}
                              </p>
                              <div className="mt-1.5 flex items-center justify-between text-[9.5px] text-[#7A7F8A]">
                                <span>{adv.source}</span>
                                <span>{formatUpdatedTime(adv.timestamp)}</span>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Sync Now Button */}
              <button
                type="button"
                onClick={() => loadHeatPulse({ refresh: true })}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E0E1D7] bg-[#FAF9F3] px-3.5 py-2 text-xs font-semibold text-[#242536] hover:bg-[#F3F1E7] disabled:opacity-60 transition-colors shadow-2xs cursor-pointer"
                title={
                  payload?.serviceStatus.lastUpdatedAt
                    ? `Last synced at ${formatUpdatedTime(payload.serviceStatus.lastUpdatedAt)}`
                    : "Refresh live environmental feeds"
                }
              >
                <RefreshCw
                  size={13.5}
                  className={`text-[#376653] ${syncing ? "animate-spin" : ""}`}
                />
                <span>{syncing ? "Syncing..." : "Sync Now"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Controls Bar: View By + Major Cities */}
        <div className="border-t border-[#E6E5DC] bg-[#F5F3EA]/75 px-4 sm:px-5 py-2.5 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 rounded-b-2xl">
          {/* Left: View By Segmented Control */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xs font-semibold text-[#4A4E5A] shrink-0">View By</span>
            <div className="inline-flex items-center rounded-full border border-[#DDDCD2] bg-[#EFECE2] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setScope("national")
                  setSelectedCityId(null)
                  setCustomCityParams(null)
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  scope === "national"
                    ? "bg-[#376653] text-white shadow-xs"
                    : "text-[#3D405B] hover:text-[#242536]"
                }`}
              >
                <MiniIndiaIcon className="h-3.5 w-3.5" />
                <span>National</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setScope("state")
                  setSelectedCityId(null)
                  setCustomCityParams(null)
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  scope === "state"
                    ? "bg-[#376653] text-white shadow-xs"
                    : "text-[#3D405B] hover:text-[#242536]"
                }`}
              >
                <Layers size={13} />
                <span>State</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setScope("city")
                  if (!selectedCityId && !customCityParams) {
                    setSelectedCityId("delhi")
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  scope === "city"
                    ? "bg-[#376653] text-white shadow-xs"
                    : "text-[#3D405B] hover:text-[#242536]"
                }`}
              >
                <Building2 size={13} />
                <span>City</span>
              </button>
            </div>
          </div>

          <span className="hidden xl:block h-5 w-px bg-[#DFDFD5] shrink-0" />

          {/* Right: Major Cities Quick Selector */}
          <div className="flex items-center gap-2 min-w-0 flex-1 xl:justify-end">
            <span className="text-xs font-medium text-[#5E636E] shrink-0">Major Cities:</span>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 xl:pb-0 custom-scrollbar">
              {MAJOR_CITIES.map((city) => {
                const isActive =
                  scope === "city" &&
                  !customCityParams &&
                  selectedCityId === city.cityId
                return (
                  <button
                    key={city.cityId}
                    type="button"
                    onClick={() => handleSelectMajorCity(city.cityId)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-semibold transition-all cursor-pointer border ${
                      isActive
                        ? "bg-[#376653] text-white border-[#376653] shadow-2xs"
                        : "bg-[#EFECE2] text-[#3D405B] border-[#DFDFD5] hover:bg-[#E6E3D7]"
                    }`}
                  >
                    {city.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Contextual State / City Selector Drawer (cleanly expands only when State or City is active) */}
        {scope === "state" && (
          <div className="border-t border-[#E6E5DC] bg-[#FAF9F3] px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 rounded-b-2xl">
            <div className="flex items-center gap-2.5 flex-wrap">
              <label
                htmlFor="heat-pulse-state-select"
                className="text-xs font-semibold text-[#4A4E5A]"
              >
                Select State / UT:
              </label>
              <select
                id="heat-pulse-state-select"
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value)}
                className="rounded-lg border border-[#D8D9CE] bg-[#F3F1E7] px-3 py-1 text-xs font-semibold text-[#242536] focus:outline-none focus:ring-1 focus:ring-[#376653]"
              >
                {ALL_INDIAN_STATES_AND_UTS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="text-[11px] text-[#5E636E]">
              {payload?.scope === "state" && payload.selectedState === selectedState
                ? `Monitoring ${payload.coverage.successfulLocationCount}/${payload.coverage.monitoredCityCount} sampled location(s) in ${selectedState} via Open-Meteo NWP & CAMS.`
                : `Loading representative monitoring locations in ${selectedState}...`}
            </div>
          </div>
        )}

        {scope === "city" && (
          <div className="border-t border-[#E6E5DC] bg-[#FAF9F3] px-4 sm:px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-b-2xl">
            <div className="relative flex-1 max-w-md">
              <div className="flex items-center gap-2 rounded-lg border border-[#D8D9CE] bg-[#F3F1E7] px-2.5 py-1">
                <Search size={13.5} className="text-[#5E636E] shrink-0" />
                <input
                  type="text"
                  value={citySearchQuery}
                  onChange={(e) => setCitySearchQuery(e.target.value)}
                  placeholder="Search any Indian city, town or district..."
                  className="w-full bg-transparent text-xs text-[#242536] placeholder:text-[#7A7F8A] focus:outline-none"
                />
                {citySearchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setCitySearchQuery("")
                      setCitySearchResults([])
                    }}
                    className="text-[#6B707B] hover:text-[#242536]"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {(searchingCities || citySearchResults.length > 0) && (
                <div className="absolute left-0 right-0 top-9 z-40 rounded-xl border border-[#E0E1D7] bg-[#FAF9F3] p-1.5 shadow-lg">
                  {searchingCities ? (
                    <div className="px-2.5 py-2 text-xs text-[#6B707B]">Searching India...</div>
                  ) : (
                    citySearchResults.map((loc) => (
                      <button
                        key={loc.locationId}
                        type="button"
                        onClick={() => {
                          setScope("city")
                          if (loc.historicalCityId) {
                            setCustomCityParams(null)
                            setSelectedCityId(loc.historicalCityId)
                          } else {
                            setSelectedCityId(null)
                            setCustomCityParams({
                              lat: loc.latitude,
                              lon: loc.longitude,
                              name: loc.cityName,
                              state: loc.stateName,
                            })
                          }
                          setCitySearchQuery("")
                          setCitySearchResults([])
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[#EFECE2] transition-colors cursor-pointer"
                      >
                        <span className="font-semibold text-[#242536]">{loc.displayName}</span>
                        <span className="text-[10px] text-[#6B707B]">
                          {loc.historicalCityId ? "Registry + Live" : "Live Weather"}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                aria-label="Select from monitored Indian locations"
                value={selectedCityId ?? ""}
                onChange={(e) => {
                  if (e.target.value) {
                    setCustomCityParams(null)
                    setSelectedCityId(e.target.value)
                  }
                }}
                className="rounded-lg border border-[#D8D9CE] bg-[#F3F1E7] px-2.5 py-1 text-xs font-medium text-[#242536] focus:outline-none max-w-[230px]"
              >
                <option value="">All India Registry ({payload?.registryCities.length ?? 137})...</option>
                {(payload?.registryCities ?? []).map((c) => (
                  <option key={c.cityId} value={c.cityId}>
                    {c.city}, {c.state}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleUseBrowserGeolocation}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D9CE] bg-[#F3F1E7] px-2.5 py-1 text-xs font-semibold text-[#376653] hover:bg-[#E8ECE5] transition-colors cursor-pointer"
                title="Uses browser geolocation only after your explicit permission"
              >
                <LocateFixed size={13} />
                <span>My Location</span>
              </button>
              {geoStatus && <span className="text-[11px] text-[#6B707B]">{geoStatus}</span>}
            </div>
          </div>
        )}
      </section>

      {fetchError && (
        <div className="rounded-xl border border-[#E6C5BA] bg-[#F8E5E2] px-4 py-2.5 text-xs text-[#8E3524] flex items-center justify-between">
          <span>{fetchError}</span>
          <button
            type="button"
            onClick={() => loadHeatPulse({ refresh: true })}
            className="font-bold underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* ── 2. EXACT EIGHT ENVIRONMENTAL KPI CARDS ── */}
      <section
        aria-label="Key Environmental Indicators"
        className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5"
      >
        {/* CARD 1 — CURRENT TEMPERATURE */}
        <div
          className="rounded-xl border border-[#DCE4D5] bg-[#F4F7EE] p-3 flex flex-col justify-between min-h-[108px] transition-transform duration-200 hover:-translate-y-0.5 shadow-[0_1px_4px_rgba(36,37,54,0.03)]"
          title={`${kpis?.currentTemperature.source ?? "Open-Meteo NWP"} · ${payload?.coverage.aggregationMethod ?? ""}`}
        >
          <div className="flex items-start gap-2">
            <Thermometer size={17} className="text-[#376653] shrink-0 mt-0.5" strokeWidth={2} />
            <span className="text-[11px] font-semibold text-[#3D405B] leading-tight">
              Current Temperature
            </span>
          </div>
          <div className="mt-2">
            <div className="text-[21px] font-bold text-[#242536] tabular-nums leading-none">
              {kpis?.currentTemperature.valueC !== null &&
              kpis?.currentTemperature.valueC !== undefined
                ? `${kpis.currentTemperature.valueC}°C`
                : "N/A"}
            </div>
            <div className="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-[#376653] truncate">
              {kpis?.currentTemperature.deltaVsYesterdayC !== null &&
              kpis?.currentTemperature.deltaVsYesterdayC !== undefined ? (
                <>
                  {kpis.currentTemperature.deltaVsYesterdayC >= 0 ? (
                    <ArrowUp size={10} className="text-[#C95D48] shrink-0" />
                  ) : (
                    <ArrowDown size={10} className="text-[#376653] shrink-0" />
                  )}
                  <span
                    className={
                      kpis.currentTemperature.deltaVsYesterdayC >= 0
                        ? "text-[#B84A2E]"
                        : "text-[#376653]"
                    }
                  >
                    {kpis.currentTemperature.sublabel}
                  </span>
                </>
              ) : (
                <span className="text-[#5E636E]">{kpis?.currentTemperature.sublabel ?? "Unavailable"}</span>
              )}
            </div>
          </div>
        </div>

        {/* CARD 2 — PEAK LST */}
        <div
          className="rounded-xl border border-[#F0D5BC] bg-[#FBEBDD] p-3 flex flex-col justify-between min-h-[108px] transition-transform duration-200 hover:-translate-y-0.5 shadow-[0_1px_4px_rgba(36,37,54,0.03)]"
          title={kpis?.peakLst.tooltip}
        >
          <div className="flex items-start gap-2">
            <Layers size={17} className="text-[#D97236] shrink-0 mt-0.5" strokeWidth={2} />
            <span className="text-[11px] font-semibold text-[#3D405B] leading-tight">
              Peak LST
            </span>
          </div>
          <div className="mt-2">
            <div className="text-[21px] font-bold text-[#242536] tabular-nums leading-none">
              {kpis?.peakLst.valueC !== null && kpis?.peakLst.valueC !== undefined
                ? `${kpis.peakLst.valueC}°C`
                : "N/A"}
            </div>
            <div className="mt-1.5 text-[10px] font-medium text-[#A45A28] truncate">
              {kpis?.peakLst.sublabel ?? "Satellite unavailable"}
            </div>
          </div>
        </div>

        {/* CARD 3 — HUMAN HEAT STRESS */}
        <div
          className="rounded-xl border border-[#ECD0CB] bg-[#F8E5E2] p-3 flex flex-col justify-between min-h-[108px] transition-transform duration-200 hover:-translate-y-0.5 shadow-[0_1px_4px_rgba(36,37,54,0.03)]"
          title={`${kpis?.humanHeatStress.basis ?? "NOAA Heat Index / Apparent Temp"} · UTCI unavailable without Tmrt`}
        >
          <div className="flex items-start gap-2">
            <UserRound size={17} className="text-[#C95D48] shrink-0 mt-0.5" strokeWidth={2} />
            <span className="text-[11px] font-semibold text-[#3D405B] leading-tight">
              Human Heat Stress
            </span>
          </div>
          <div className="mt-2">
            <div
              className={`text-[19px] font-bold leading-none truncate ${getStressTextColor(
                kpis?.humanHeatStress.level ?? "Unavailable"
              )}`}
            >
              {kpis?.humanHeatStress.level && kpis.humanHeatStress.level !== "Unavailable"
                ? kpis.humanHeatStress.level
                : "N/A"}
            </div>
            <div className="mt-1.5 text-[10px] font-medium text-[#7C4B42] truncate">
              {kpis?.humanHeatStress.metricLabel ?? "Unavailable"}
            </div>
          </div>
        </div>

        {/* CARD 4 — AQI */}
        <div
          className="rounded-xl border border-[#D9DFD5] bg-[#ECEFE9] p-3 flex flex-col justify-between min-h-[108px] transition-transform duration-200 hover:-translate-y-0.5 shadow-[0_1px_4px_rgba(36,37,54,0.03)]"
          title={`${kpis?.aqi.source ?? "Open-Meteo CAMS"} · ${kpis?.aqi.aggregationMethod ?? "US EPA AQI"} (not Indian CPCB NAQI)`}
        >
          <div className="flex items-start gap-2">
            <Wind size={17} className="text-[#4F6D61] shrink-0 mt-0.5" strokeWidth={2} />
            <span className="text-[11px] font-semibold text-[#3D405B] leading-tight">
              AQI
            </span>
          </div>
          <div className="mt-2">
            <div className="text-[21px] font-bold text-[#242536] tabular-nums leading-none">
              {kpis?.aqi.usAqi !== null && kpis?.aqi.usAqi !== undefined ? kpis.aqi.usAqi : "N/A"}
            </div>
            <div className="mt-1.5 flex items-center gap-1">
              <span
                className={`inline-block rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold truncate max-w-full ${getAqiBadgeTone(
                  kpis?.aqi.category ?? null
                )}`}
              >
                {kpis?.aqi.category ? `${kpis.aqi.category} · US` : "US AQI N/A"}
              </span>
            </div>
          </div>
        </div>

        {/* CARD 5 — RAINFALL (24H) */}
        <div
          className="rounded-xl border border-[#CEE0EE] bg-[#E4EFF7] p-3 flex flex-col justify-between min-h-[108px] transition-transform duration-200 hover:-translate-y-0.5 shadow-[0_1px_4px_rgba(36,37,54,0.03)]"
          title={`${kpis?.rainfall24h.source ?? "Open-Meteo NWP"} · ${kpis?.rainfall24h.aggregationMethod ?? "Preceding 24h Rainfall"}`}
        >
          <div className="flex items-start gap-2">
            <CloudRain size={17} className="text-[#4A80A8] shrink-0 mt-0.5" strokeWidth={2} />
            <span className="text-[11px] font-semibold text-[#3D405B] leading-tight">
              Rainfall (24h)
            </span>
          </div>
          <div className="mt-2">
            <div className="text-[21px] font-bold text-[#242536] tabular-nums leading-none">
              {kpis?.rainfall24h.valueMm !== null && kpis?.rainfall24h.valueMm !== undefined
                ? `${kpis.rainfall24h.valueMm.toFixed(1)} mm`
                : "N/A"}
            </div>
            <div className="mt-1.5 text-[10px] font-medium text-[#466C8A] truncate">
              {kpis?.rainfall24h.statusText ?? "Unavailable"}
            </div>
          </div>
        </div>

        {/* CARD 6 — WIND */}
        <div
          className="rounded-xl border border-[#D9DFD5] bg-[#ECEFE9] p-3 flex flex-col justify-between min-h-[108px] transition-transform duration-200 hover:-translate-y-0.5 shadow-[0_1px_4px_rgba(36,37,54,0.03)]"
          title={`${kpis?.wind.source ?? "Open-Meteo NWP 10m Wind"} · ${kpis?.wind.aggregationMethod ?? ""}`}
        >
          <div className="flex items-start gap-2">
            <Wind size={17} className="text-[#5B746A] shrink-0 mt-0.5" strokeWidth={2} />
            <span className="text-[11px] font-semibold text-[#3D405B] leading-tight">
              Wind
            </span>
          </div>
          <div className="mt-2">
            <div className="text-[20px] font-bold text-[#242536] tabular-nums leading-none truncate">
              {kpis?.wind.speedKmh !== null && kpis?.wind.speedKmh !== undefined
                ? `${kpis.wind.speedKmh} km/h`
                : "N/A"}
            </div>
            <div className="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-[#5A6660]">
              <Navigation
                size={10}
                className="shrink-0"
                style={{
                  transform:
                    kpis?.wind.directionDeg !== null && kpis?.wind.directionDeg !== undefined
                      ? `rotate(${kpis.wind.directionDeg}deg)`
                      : undefined,
                }}
              />
              <span>{kpis?.wind.compass ?? "Unavailable"}</span>
            </div>
          </div>
        </div>

        {/* CARD 7 — VEGETATION HEALTH (NDVI) */}
        <div
          className="rounded-xl border border-[#D3E3CC] bg-[#E8F1E4] p-3 flex flex-col justify-between min-h-[108px] transition-transform duration-200 hover:-translate-y-0.5 shadow-[0_1px_4px_rgba(36,37,54,0.03)]"
          title={kpis?.ndvi.tooltip}
        >
          <div className="flex items-start gap-2">
            <Leaf size={17} className="text-[#4B8356] shrink-0 mt-0.5" strokeWidth={2} />
            <span className="text-[11px] font-semibold text-[#3D405B] leading-tight">
              Vegetation Health (NDVI)
            </span>
          </div>
          <div className="mt-2">
            <div className="text-[21px] font-bold text-[#242536] tabular-nums leading-none">
              {kpis?.ndvi.value !== null && kpis?.ndvi.value !== undefined
                ? kpis.ndvi.value.toFixed(2)
                : "N/A"}
            </div>
            <div className="mt-1.5 text-[10px] font-medium text-[#47714F] truncate">
              {kpis?.ndvi.sublabel ?? "Satellite unavailable"}
            </div>
          </div>
        </div>

        {/* CARD 8 — CRITICAL ZONES */}
        <div
          className="rounded-xl border border-[#ECD0CB] bg-[#F8E5E2] p-3 flex flex-col justify-between min-h-[108px] transition-transform duration-200 hover:-translate-y-0.5 shadow-[0_1px_4px_rgba(36,37,54,0.03)]"
          title={kpis?.criticalZones.tooltip}
        >
          <div className="flex items-start gap-2">
            <AlertTriangle size={17} className="text-[#C95D48] shrink-0 mt-0.5" strokeWidth={2} />
            <span className="text-[11px] font-semibold text-[#3D405B] leading-tight">
              Critical Zones
            </span>
          </div>
          <div className="mt-2">
            <div className="text-[21px] font-bold text-[#242536] tabular-nums leading-none">
              {kpis?.criticalZones.displayValue !== null && kpis?.criticalZones.displayValue !== undefined
                ? kpis.criticalZones.displayValue
                : "N/A"}
            </div>
            <div className="mt-1.5 text-[10px] font-medium text-[#9A4B3E] truncate">
              {kpis?.criticalZones.sublabel ?? "Spatial data unavailable"}
            </div>
          </div>
        </div>
      </section>

      {/* ── 3. EXACT THREE-COLUMN MAIN DASHBOARD GRID (50% / 25% / 25%) ── */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        {/* LEFT COLUMN (50%): Surface Temperature (LST) Comparison */}
        <div className="lg:col-span-6 rounded-2xl border border-[#E0E1D7] bg-[#FAF9F3] p-4 sm:p-5 flex flex-col justify-between shadow-[0_2px_10px_rgba(36,37,54,0.03)]">
          {/* Chart Header */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-2.5 min-w-0">
              <Thermometer size={18} className="text-[#376653] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 className="font-serif text-[15px] font-bold text-[#242536] leading-tight">
                  {payload?.temperatureComparison.heading ?? "Air Temperature Comparison"}
                </h2>
                <p className="mt-0.5 text-[11px] text-[#5E636E] leading-snug">
                  {payload?.temperatureComparison.subtitle ??
                    "Hourly 2m Air Temperature comparison (Open-Meteo NWP · Hourly satellite LST unavailable)"}
                </p>
              </div>
            </div>

            {/* Top-Right Controls: Today | Yesterday | 7 Days + More Options */}
            <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
              <div className="inline-flex items-center rounded-full border border-[#DDDCD2] bg-[#F3F1E7] p-0.5 text-[11px] font-semibold">
                {(
                  [
                    { id: "today", label: "Today" },
                    { id: "yesterday", label: "Yesterday" },
                    { id: "7days", label: "7 Days" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setChartFocus(item.id)}
                    className={`rounded-full px-2.5 py-0.5 transition-all cursor-pointer ${
                      chartFocus === item.id
                        ? "bg-[#376653] text-white shadow-2xs"
                        : "text-[#4A4E5A] hover:text-[#242536]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="relative" ref={chartMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowChartMenu((prev) => !prev)}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#5E636E] hover:bg-[#EFECE2] hover:text-[#242536] transition-colors cursor-pointer"
                  aria-label="Chart options"
                >
                  <MoreVertical size={15} />
                </button>
                {showChartMenu && (
                  <div className="absolute right-0 top-8 z-30 w-56 rounded-xl border border-[#E0E1D7] bg-[#FAF9F3] p-2.5 shadow-lg text-xs space-y-2">
                    <div className="font-bold text-[#242536] border-b border-[#E6E5DC] pb-1">
                      Comparison Series
                    </div>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-[#4A4E5A]">Show Yesterday</span>
                      <input
                        type="checkbox"
                        checked={showYesterdayLine}
                        onChange={(e) => setShowYesterdayLine(e.target.checked)}
                        className="accent-[#376653]"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-[#4A4E5A]">Show 7-Day Avg</span>
                      <input
                        type="checkbox"
                        checked={showSevenDayLine}
                        onChange={(e) => setShowSevenDayLine(e.target.checked)}
                        className="accent-[#376653]"
                      />
                    </label>
                    <div className="pt-1.5 border-t border-[#E6E5DC] text-[10px] text-[#6B707B] leading-snug flex gap-1.5">
                      <Info size={12} className="shrink-0 mt-0.5 text-[#376653]" />
                      <span>
                        Hourly satellite LST is unavailable; plotting Open-Meteo 2m Air Temp (°C).
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Chart Body */}
          <div className="mt-3 h-[215px] w-full">
            {payload?.temperatureComparison.metricType === "UNAVAILABLE" ||
            chartData.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[#DDDCD2] bg-[#F3F1E7]/50 px-4 text-center">
                <Thermometer size={22} className="text-[#83A99A] mb-1.5" />
                <p className="text-xs font-semibold text-[#242536]">
                  Temperature comparison data unavailable
                </p>
                <p className="mt-0.5 text-[11px] text-[#6B707B] max-w-xs">
                  Neither satellite LST nor live Open-Meteo hourly air temperature is currently
                  available for this selection.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 24, right: 12, left: -12, bottom: 2 }}>
                  <defs>
                    <linearGradient id="heatPulseTempArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#E77C32" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#E77C32" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#E6E5DC" strokeDasharray="0" vertical={false} />
                  <XAxis
                    dataKey="hourLabel"
                    stroke="#8C9099"
                    fontSize={10}
                    tickLine={false}
                    axisLine={{ stroke: "#D5D6CC" }}
                    interval={1}
                    tickMargin={6}
                  />
                  <YAxis
                    stroke="#8C9099"
                    fontSize={10}
                    tickLine={false}
                    axisLine={{ stroke: "#D5D6CC" }}
                    domain={["dataMin - 2", "dataMax + 3"]}
                    tickFormatter={(v) => `${Number(v).toFixed(0)}°`}
                    label={{
                      value: payload?.temperatureComparison.yAxisLabel ?? "Air Temp (°C)",
                      angle: -90,
                      position: "insideLeft",
                      offset: 18,
                      style: { fontSize: 10, fill: "#5E636E", fontWeight: 600 },
                    }}
                  />
                  <Tooltip content={<CustomChartTooltip />} />

                  {/* Today Primary Orange Area */}
                  <Area
                    type="monotone"
                    name="Today"
                    dataKey="todayC"
                    stroke="#E77C32"
                    strokeWidth={chartFocus === "today" ? 2.6 : 1.8}
                    strokeOpacity={chartFocus === "today" ? 1 : 0.45}
                    fill="url(#heatPulseTempArea)"
                    fillOpacity={chartFocus === "today" ? 1 : 0.3}
                    connectNulls
                    isAnimationActive={true}
                    animationDuration={650}
                  />

                  {/* Yesterday Navy Dashed Line */}
                  {showYesterdayLine && (
                    <Line
                      type="monotone"
                      name="Yesterday"
                      dataKey="yesterdayC"
                      stroke="#35394D"
                      strokeWidth={chartFocus === "yesterday" ? 2.4 : 1.5}
                      strokeDasharray="4 4"
                      dot={false}
                      connectNulls
                      isAnimationActive={true}
                      animationDuration={650}
                    />
                  )}

                  {/* 7-Day Average Green Dashed Line */}
                  {showSevenDayLine && (
                    <Line
                      type="monotone"
                      name="7 Days Avg"
                      dataKey="sevenDayAvgC"
                      stroke="#376653"
                      strokeWidth={chartFocus === "7days" ? 2.4 : 1.5}
                      strokeDasharray="3 3"
                      dot={false}
                      connectNulls
                      isAnimationActive={true}
                      animationDuration={650}
                    />
                  )}

                  {/* Peak Marker + Floating Value Badge */}
                  {peakToday && chartFocus === "today" && (
                    <ReferenceDot
                      x={peakToday.hourLabel}
                      y={peakToday.valueC}
                      r={4.5}
                      fill="#E77C32"
                      stroke="#FAF9F3"
                      strokeWidth={2}
                      label={{
                        value: `${peakToday.valueC}°C`,
                        position: "top",
                        offset: 8,
                        fill: "#C45E1A",
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Bottom Legend matching reference */}
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[11px] font-medium text-[#4A4E5A]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[2.5px] w-4 rounded-full bg-[#E77C32]" />
              <span>
                Today (Avg:{" "}
                {payload?.temperatureComparison.todayAvgC !== null &&
                payload?.temperatureComparison.todayAvgC !== undefined
                  ? `${payload.temperatureComparison.todayAvgC}°C`
                  : "N/A"}
                )
              </span>
            </span>
            {showYesterdayLine && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 border-t-2 border-dashed border-[#35394D]" />
                <span>
                  Yesterday (Avg:{" "}
                  {payload?.temperatureComparison.yesterdayAvgC !== null &&
                  payload?.temperatureComparison.yesterdayAvgC !== undefined
                    ? `${payload.temperatureComparison.yesterdayAvgC}°C`
                    : "N/A"}
                  )
                </span>
              </span>
            )}
            {showSevenDayLine && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 border-t-2 border-dashed border-[#376653]" />
                <span>
                  7 Days Avg (Avg:{" "}
                  {payload?.temperatureComparison.sevenDayAvgC !== null &&
                  payload?.temperatureComparison.sevenDayAvgC !== undefined
                    ? `${payload.temperatureComparison.sevenDayAvgC}°C`
                    : "N/A"}
                  )
                </span>
              </span>
            )}
          </div>
        </div>

        {/* CENTER COLUMN (25%): India Air Temperature Map */}
        <div className="lg:col-span-3 rounded-2xl border border-[#E0E1D7] bg-[#FAF9F3] p-4 flex flex-col justify-between shadow-[0_2px_10px_rgba(36,37,54,0.03)]">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <MapPin size={16} className="text-[#376653] shrink-0" />
              <h2 className="font-serif text-[14.5px] font-bold text-[#242536] truncate">
                {payload?.mapMeta.heading ?? "India Air Temperature Map"}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab?.("map")}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E0E1D7] bg-[#F3F1E7] text-[#4A4E5A] hover:bg-[#E8ECE5] hover:text-[#242536] transition-colors cursor-pointer"
              title="Expand to full Heat Map view"
              aria-label="Expand Heat Map"
            >
              <Maximize2 size={13} />
            </button>
          </div>

          <div className="flex-1 flex items-center">
            <HeatPulseIndiaMap
              cities={payload?.cityReadings ?? []}
              selectedCityId={
                scope === "city" || scope === "coordinates"
                  ? payload?.selectedCity?.locationId ?? selectedCityId
                  : null
              }
              selectedState={
                scope === "state"
                  ? selectedState
                  : scope === "city" || scope === "coordinates"
                  ? payload?.selectedState ?? null
                  : null
              }
              coverageCaption={payload?.mapMeta.coverageCaption}
              legendLabel={payload?.mapMeta.legendLabel}
              onSelectCity={handleSelectMapCity}
              onSelectState={handleSelectMapState}
            />
          </div>
        </div>

        {/* RIGHT COLUMN (25%): Warmest Monitored Locations */}
        <div className="lg:col-span-3 rounded-2xl border border-[#E0E1D7] bg-[#FAF9F3] p-4 flex flex-col justify-between shadow-[0_2px_10px_rgba(36,37,54,0.03)]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Flame size={16} className="text-[#D96B43] shrink-0" />
                <h2 className="font-serif text-[14.5px] font-bold text-[#242536] truncate">
                  {payload?.trendingHotspots.heading ?? "Warmest Monitored Locations"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab?.("hotspots")}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#5E636E] hover:bg-[#EFECE2] hover:text-[#242536] transition-colors cursor-pointer"
                title="Open Hotspots page"
                aria-label="Open Hotspots page"
              >
                <ChevronRight size={16} />
              </button>
            </div>
            <p className="mt-0.5 text-[10px] text-[#6B707B] leading-tight">
              {payload?.trendingHotspots.note ??
                "Warmest monitored locations (Live Air Temp · Spatial LST N/A)"}
            </p>
          </div>

          <div className="mt-2.5 flex-1 flex flex-col justify-between space-y-1.5">
            {payload?.trendingHotspots.items && payload.trendingHotspots.items.length > 0 ? (
              payload.trendingHotspots.items.map((item) => (
                <button
                  key={item.cityId}
                  type="button"
                  onClick={() => handleSelectHotspotItem(item)}
                  className="group w-full flex items-center justify-between gap-2 rounded-xl border border-transparent bg-[#F5F3EA]/65 px-2.5 py-2 text-left hover:border-[#DDDCD2] hover:bg-[#EFECE2] transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#EAE6D9] text-[11px] font-bold text-[#5E5A4F] group-hover:bg-[#376653] group-hover:text-white transition-colors">
                      {item.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#242536] truncate leading-tight">
                        {item.city}
                      </div>
                      <div className="text-[10px] text-[#6B707B] truncate leading-tight">
                        {item.district && scope === "state"
                          ? `${item.district}`
                          : item.state}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold text-[#242536] tabular-nums">
                      {item.temperatureC.toFixed(1)}°C
                    </span>
                    {item.deltaVsYesterdayC !== null ? (
                      <span
                        className={`text-[10px] font-semibold tabular-nums ${
                          item.deltaVsYesterdayC >= 0 ? "text-[#C95D48]" : "text-[#376653]"
                        }`}
                      >
                        {item.deltaVsYesterdayC >= 0 ? "▲" : "▼"}{" "}
                        {item.deltaVsYesterdayC >= 0 ? "+" : ""}
                        {item.deltaVsYesterdayC.toFixed(1)}°C
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#8C9099]">—</span>
                    )}
                  </div>
                </button>
              ))
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#DDDCD2] bg-[#F3F1E7]/50 p-4 text-center">
                <Flame size={20} className="text-[#C99B88] mb-1.5" />
                <p className="text-xs font-semibold text-[#242536]">
                  Hotspot data unavailable
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#6B707B]">
                  Live monitored city readings and satellite LST rasters are currently unavailable.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── 4. FULL-WIDTH RECOMMENDED ACTIONS SECTION ── */}
      <section className="rounded-2xl border border-[#E0E1D7] bg-[#FAF9F3] p-4 sm:p-5 shadow-[0_2px_10px_rgba(36,37,54,0.03)]">
        {/* Section Heading */}
        <div className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3">
          <div className="flex items-center gap-2">
            <Target size={18} className="text-[#376653] shrink-0" />
            <h2 className="font-serif text-[16px] font-bold text-[#242536]">
              Recommended Actions
            </h2>
          </div>
          <p className="text-xs text-[#5E636E]">
            Data-driven actions to reduce heat risk, protect people, and build resilience.
          </p>
        </div>

        {/* Two Horizontal Subcards: For Users | For Planners */}
        <div className="mt-3.5 grid grid-cols-1 xl:grid-cols-2 gap-3.5">
          {/* LEFT SUBCARD: For Users */}
          <div className="rounded-xl border border-[#E4E4DA] bg-[#F4F3EC] p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-[#376653] shrink-0" />
                <span className="font-serif text-[13.5px] font-bold text-[#242536]">
                  For Users
                </span>
                <span className="text-[11.5px] text-[#6B707B]">
                  (Individuals &amp; Communities)
                </span>
              </div>

              {payload?.recommendations.heatRiskBadge.visible && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                    payload.recommendations.heatRiskBadge.tone === "high"
                      ? "bg-[#F6DDD6] text-[#B84A2E]"
                      : payload.recommendations.heatRiskBadge.tone === "moderate"
                      ? "bg-[#F5E9CE] text-[#9A6B1A]"
                      : "bg-[#E0ECE2] text-[#376653]"
                  }`}
                >
                  {payload.recommendations.heatRiskBadge.label}
                </span>
              )}
            </div>

            <div className="mt-3 pt-3 border-t border-[#E4E4DA] grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-0 sm:divide-x sm:divide-[#E4E4DA]">
              <div className="sm:pr-3">
                <Droplet size={16} className="text-[#376653] mb-1.5" />
                <div className="text-xs font-bold text-[#242536] leading-snug">
                  Stay hydrated
                </div>
                <p className="mt-0.5 text-[10.5px] text-[#5E636E] leading-snug">
                  {payload?.recommendations.userActions.stayHydrated ?? "Drink water regularly"}
                </p>
              </div>
              <div className="sm:px-3">
                <Home size={16} className="text-[#376653] mb-1.5" />
                <div className="text-xs font-bold text-[#242536] leading-snug">
                  Limit outdoor activity
                </div>
                <p className="mt-0.5 text-[10.5px] text-[#5E636E] leading-snug">
                  {payload?.recommendations.userActions.limitOutdoor ??
                    "Avoid peak afternoon heat"}
                </p>
              </div>
              <div className="sm:px-3">
                <Sun size={16} className="text-[#376653] mb-1.5" />
                <div className="text-xs font-bold text-[#242536] leading-snug">
                  Use sun protection
                </div>
                <p className="mt-0.5 text-[10.5px] text-[#5E636E] leading-snug">
                  {payload?.recommendations.userActions.sunProtection ??
                    "Hat, sunscreen, light clothing"}
                </p>
              </div>
              <div className="sm:pl-3">
                <Thermometer size={16} className="text-[#376653] mb-1.5" />
                <div className="text-xs font-bold text-[#242536] leading-snug">
                  Check local alerts
                </div>
                <p className="mt-0.5 text-[10.5px] text-[#5E636E] leading-snug">
                  {payload?.recommendations.userActions.checkAlerts ??
                    "Review official IMD & local alerts"}
                </p>
              </div>
            </div>
          </div>

          {/* RIGHT SUBCARD: For Planners */}
          <div className="rounded-xl border border-[#E4E4DA] bg-[#F4F3EC] p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Building2 size={16} className="text-[#376653] shrink-0" />
                <span className="font-serif text-[13.5px] font-bold text-[#242536]">
                  For Planners
                </span>
                <span className="text-[11.5px] text-[#6B707B]">
                  (Urban &amp; Civic Authorities)
                </span>
              </div>

              {payload?.recommendations.plannerPriorityBadge.visible && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                    payload.recommendations.plannerPriorityBadge.tone === "immediate"
                      ? "bg-[#F6DDD6] text-[#B84A2E]"
                      : payload.recommendations.plannerPriorityBadge.tone === "elevated"
                      ? "bg-[#F5E9CE] text-[#9A6B1A]"
                      : "bg-[#E0ECE2] text-[#376653]"
                  }`}
                >
                  {payload.recommendations.plannerPriorityBadge.label}
                </span>
              )}
            </div>

            <div className="mt-3 pt-3 border-t border-[#E4E4DA] grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-0 sm:divide-x sm:divide-[#E4E4DA]">
              <div className="sm:pr-3">
                <Leaf size={16} className="text-[#376653] mb-1.5" />
                <div className="text-xs font-bold text-[#242536] leading-snug">
                  Activate heat action plans
                </div>
                <p className="mt-0.5 text-[10.5px] text-[#5E636E] leading-snug">
                  {payload?.recommendations.plannerActions.activatePlans ??
                    "Review readiness for high-risk areas"}
                </p>
              </div>
              <div className="sm:px-3">
                <Layers size={16} className="text-[#376653] mb-1.5" />
                <div className="text-xs font-bold text-[#242536] leading-snug">
                  Deploy cooling measures
                </div>
                <p className="mt-0.5 text-[10.5px] text-[#5E636E] leading-snug">
                  {payload?.recommendations.plannerActions.deployCooling ??
                    "Shade, cooling spaces & interventions"}
                </p>
              </div>
              <div className="sm:px-3">
                <Users size={16} className="text-[#376653] mb-1.5" />
                <div className="text-xs font-bold text-[#242536] leading-snug">
                  Protect vulnerable groups
                </div>
                <p className="mt-0.5 text-[10.5px] text-[#5E636E] leading-snug">
                  {payload?.recommendations.plannerActions.protectVulnerable ??
                    "Elderly, outdoor workers & communities"}
                </p>
              </div>
              <div className="sm:pl-3">
                <BarChart3 size={16} className="text-[#376653] mb-1.5" />
                <div className="text-xs font-bold text-[#242536] leading-snug">
                  Monitor &amp; respond
                </div>
                <p className="mt-0.5 text-[10.5px] text-[#5E636E] leading-snug">
                  {payload?.recommendations.plannerActions.monitorRespond ??
                    "Track verified heat & AQI signals"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

export { AnalyticsTabContent as HeatPulseTabContent }
