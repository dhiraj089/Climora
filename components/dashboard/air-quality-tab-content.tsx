"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Activity,
  ArrowUpDown,
  Bell,
  ChevronDown,
  ChevronRight,
  Clock,
  Droplets,
  History,
  Home,
  Info,
  Map as MapIcon,
  MapPin,
  Menu,
  MoreHorizontal,
  RefreshCw,
  Search,
  Sparkles,
  Thermometer,
  Users,
  Wind,
} from "lucide-react"
import { ClimoraLogo } from "@/components/branding/ClimoraLogo"
import { useIsDesktop } from "@/hooks/useIsDesktop"
import { THANE_AREAS } from "@/lib/thane-areas"
import type {
  AirQualityPayload,
  CurrentWeatherPayload,
  EnvironmentalApiResponse,
  EnvironmentalLocation,
} from "@/lib/environment/types"
import {
  PUREAIR_DEFAULT_LOCATION,
  PUREAIR_POLLUTANTS,
  formatIstTimeLabel,
  formatRelativeMinutes,
  getPollutantAccentColor,
  getPureAirHealthGuidance,
  getUsAqiVisuals,
  type DailyForecastSummary,
  type HealthGuidanceItem,
  type PollutantDefinition,
} from "@/lib/environment/pureair-utils"
import type { HeatPulseHeaderSyncMeta } from "./analytics-tab-content"
import type { TabId } from "./dashboard"
import {
  SafeHoursLocationModal,
  type SafeHoursSelectedLocation,
} from "./safe-hours-location-modal"
import { PureAirTrendChart } from "./pureair/PureAirTrendChart"
import { PureAirMap } from "./pureair/PureAirMap"
import type { PureAirMapPoint } from "./pureair/PureAirMapImpl"
import { PureAirForecastPanel } from "./pureair/PureAirForecastPanel"
import { PureAirHistoryPanel } from "./pureair/PureAirHistoryPanel"
import {
  AdvisoryModalContent,
  AqiInfoContent,
  DayForecastDetailContent,
  HealthGuidanceDetailContent,
  MobileMoreMenuContent,
  PollutantDetailContent,
  PureAirSheet,
} from "./pureair/PureAirModals"

// Preserve backward-compatible export used by legacy imports if any
export function getAqiInfo(aqi: number | null) {
  const v = getUsAqiVisuals(aqi)
  return {
    level: v.level,
    color: v.color,
    bg: "",
    text: "",
    advice: v.summary,
  }
}

interface Props {
  openLocationPickerSignal?: number
  onHeaderMetaChange?: (meta: HeatPulseHeaderSyncMeta) => void
  onNavigateTab?: (tab: TabId) => void
  onOpenMobileMenu?: () => void
  onShowAlertBanner?: () => void
}

type MobileSubTab = "today" | "forecast" | "history"
type DesktopBottomPanelTab = "forecast" | "history" | "five_year"

const OFFLINE_CACHE_KEY = "climora_pureair_last_bundle_v1"

const COMPARISON_CITIES: Array<{ id: string; name: string; state: string; lat: number; lon: number }> = [
  { id: "thane", name: "Thane", state: "Maharashtra", lat: 19.2183, lon: 72.9781 },
  { id: "mumbai", name: "Mumbai", state: "Maharashtra", lat: 19.076, lon: 72.8777 },
  { id: "delhi", name: "Delhi", state: "Delhi", lat: 28.6139, lon: 77.209 },
  { id: "pune", name: "Pune", state: "Maharashtra", lat: 18.5204, lon: 73.8567 },
  { id: "bengaluru", name: "Bengaluru", state: "Karnataka", lat: 12.9716, lon: 77.5946 },
  { id: "chennai", name: "Chennai", state: "Tamil Nadu", lat: 13.0827, lon: 80.2707 },
  { id: "kolkata", name: "Kolkata", state: "West Bengal", lat: 22.5726, lon: 88.3639 },
  { id: "ahmedabad", name: "Ahmedabad", state: "Gujarat", lat: 23.0225, lon: 72.5714 },
]

function SubtleWindIllustration({ color }: { color: string }) {
  return (
    <div
      className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full shrink-0"
      style={{ backgroundColor: `${color}18` }}
      aria-hidden="true"
    >
      <svg width="42" height="42" viewBox="0 0 48 48" fill="none">
        <path
          d="M8 18H31C34.3137 18 37 15.3137 37 12C37 8.68629 34.3137 6 31 6C28.1 6 25.7 8.05 25.12 10.8"
          stroke={color}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M6 25H38C41.3137 25 44 27.6863 44 31C44 34.3137 41.3137 37 38 37C35.1 37 32.7 34.95 32.12 32.2"
          stroke={color}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M11 32H24C26.2091 32 28 33.7909 28 36C28 38.2091 26.2091 40 24 40"
          stroke={color}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
      </svg>
    </div>
  )
}

function GuidanceIcon({ id }: { id: HealthGuidanceItem["id"] }) {
  if (id === "sensitive") return <Activity size={18} className="text-[#788B70]" />
  if (id === "general") return <Users size={18} className="text-[#788B70]" />
  return <Home size={18} className="text-[#788B70]" />
}

export function AirQualityTabContent({
  openLocationPickerSignal = 0,
  onHeaderMetaChange,
  onNavigateTab,
  onOpenMobileMenu,
}: Props) {
  const isDesktop = useIsDesktop()
  const [selectedLocParams, setSelectedLocParams] = useState<SafeHoursSelectedLocation>({
    cityId: "thane",
    name: "Thane",
    state: "Maharashtra",
    lat: PUREAIR_DEFAULT_LOCATION.latitude,
    lon: PUREAIR_DEFAULT_LOCATION.longitude,
  })
  const [resolvedLocation, setResolvedLocation] = useState<EnvironmentalLocation>(PUREAIR_DEFAULT_LOCATION)
  const [aqResponse, setAqResponse] = useState<EnvironmentalApiResponse<AirQualityPayload> | null>(null)
  const [weatherResponse, setWeatherResponse] = useState<EnvironmentalApiResponse<CurrentWeatherPayload> | null>(null)
  const [mapPoints, setMapPoints] = useState<PureAirMapPoint[]>([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [isOffline, setIsOffline] = useState(false)
  const [lastUpdatedIso, setLastUpdatedIso] = useState<string | null>(null)

  const [mobileTab, setMobileTab] = useState<MobileSubTab>("today")
  const [desktopPanelTab, setDesktopPanelTab] = useState<DesktopBottomPanelTab>("forecast")
  const [mapFullscreen, setMapFullscreen] = useState(false)

  const [locationModalOpen, setLocationModalOpen] = useState(false)
  const [aqiInfoOpen, setAqiInfoOpen] = useState(false)
  const [selectedPollutant, setSelectedPollutant] = useState<PollutantDefinition | null>(null)
  const [selectedGuidance, setSelectedGuidance] = useState<HealthGuidanceItem | null>(null)
  const [selectedDayForecast, setSelectedDayForecast] = useState<DailyForecastSummary | null>(null)
  const [fullForecastModalOpen, setFullForecastModalOpen] = useState(false)
  const [fullHistoryModalOpen, setFullHistoryModalOpen] = useState(false)
  const [advisoryModalOpen, setAdvisoryModalOpen] = useState(false)
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false)

  const [rankingSortDesc, setRankingSortDesc] = useState(true)
  const [rankingSearch, setRankingSearch] = useState("")
  const [selectedMapPointId, setSelectedMapPointId] = useState<string | null>("Thane Station")

  const activeAbortRef = useRef<AbortController | null>(null)
  const mapSectionRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (openLocationPickerSignal > 0) {
      setLocationModalOpen(true)
    }
  }, [openLocationPickerSignal])

  useEffect(() => {
    const updateOnline = () => setIsOffline(typeof navigator !== "undefined" && !navigator.onLine)
    updateOnline()
    window.addEventListener("online", updateOnline)
    window.addEventListener("offline", updateOnline)
    return () => {
      window.removeEventListener("online", updateOnline)
      window.removeEventListener("offline", updateOnline)
    }
  }, [])

  const buildQueryParams = useCallback((loc: SafeHoursSelectedLocation, bypassCache = false) => {
    const p = new URLSearchParams()
    if (loc.cityId) p.set("cityId", loc.cityId)
    if (loc.lat !== null && loc.lat !== undefined) p.set("lat", String(loc.lat))
    if (loc.lon !== null && loc.lon !== undefined) p.set("lon", String(loc.lon))
    if (loc.name) p.set("name", loc.name)
    if (loc.state) p.set("state", loc.state)
    if (bypassCache) p.set("refresh", "true")
    return p
  }, [])

  const fetchPureAirData = useCallback(
    async (loc: SafeHoursSelectedLocation, isRefresh = false) => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort()
      }
      const controller = new AbortController()
      activeAbortRef.current = controller

      if (isRefresh) setRefreshing(true)
      else setLoading(true)

      try {
        const aqParams = buildQueryParams(loc, isRefresh)
        aqParams.set("hours", "96")
        const wxParams = buildQueryParams(loc, isRefresh)

        const [aqSettled, wxSettled] = await Promise.allSettled([
          fetch(`/api/environment/air-quality?${aqParams.toString()}`, { signal: controller.signal }).then((r) => r.json()),
          fetch(`/api/environment/current?${wxParams.toString()}`, { signal: controller.signal }).then((r) => r.json()),
        ])

        if (controller.signal.aborted) return

        const aqJson: EnvironmentalApiResponse<AirQualityPayload> =
          aqSettled.status === "fulfilled"
            ? (aqSettled.value as EnvironmentalApiResponse<AirQualityPayload>)
            : ({ ok: false, data: null } as unknown as EnvironmentalApiResponse<AirQualityPayload>)
        const wxJson: EnvironmentalApiResponse<CurrentWeatherPayload> =
          wxSettled.status === "fulfilled"
            ? (wxSettled.value as EnvironmentalApiResponse<CurrentWeatherPayload>)
            : ({ ok: false, data: null } as unknown as EnvironmentalApiResponse<CurrentWeatherPayload>)

        setAqResponse(aqJson)
        setWeatherResponse(wxJson)

        const activeLoc = aqJson.location ?? wxJson.location ?? PUREAIR_DEFAULT_LOCATION
        setResolvedLocation(activeLoc)

        const fetchedAt = aqJson.fetchTimestamp || new Date().toISOString()
        setLastUpdatedIso(fetchedAt)

        try {
          window.localStorage.setItem(
            OFFLINE_CACHE_KEY,
            JSON.stringify({ aq: aqJson, wx: wxJson, savedAt: fetchedAt })
          )
        } catch {
          // ignore storage quota errors
        }

        const curAqi = aqJson.data?.current?.usAqi ?? null
        const v = getUsAqiVisuals(curAqi)
        const headerFreshnessLabel =
          !aqJson.ok
            ? "Unavailable"
            : aqJson.freshness === "STALE"
            ? "Stale"
            : aqJson.freshness === "CACHED"
            ? "Cached API"
            : "Live API"
        onHeaderMetaChange?.({
          ecoShieldLabel: activeLoc.cityName,
          serviceState: aqJson.ok ? (aqJson.freshness === "STALE" ? "STALE" : "LIVE") : "UNAVAILABLE",
          serviceLabel: headerFreshnessLabel,
          lastUpdatedAt: fetchedAt,
          banner: {
            kind: aqJson.ok ? "application_advisory" : "unavailable_status",
            heading: "AIR QUALITY ADVISORY:",
            message:
              curAqi !== null
                ? `${activeLoc.displayName} US AQI is ${curAqi} (${v.level}). ${v.summary}`
                : `Live air quality telemetry for ${activeLoc.displayName}. Official CPCB/IMD advisories always take priority.`,
            sourceNote: "Open-Meteo Air Quality API (Copernicus CAMS ~40 km grid · MODEL_ESTIMATED)",
          },
        })

        const isThane =
          activeLoc.locationId === "thane" ||
          activeLoc.cityName.toLowerCase() === "thane"

        if (isThane) {
          const areaResponses = await Promise.allSettled(
            THANE_AREAS.slice(0, 8).map((area) =>
              fetch(
                `/api/environment/air-quality?lat=${area.lat}&lon=${area.lon}&name=${encodeURIComponent(area.name)}&state=Maharashtra&hours=1`,
                { signal: controller.signal }
              ).then((r) => r.json() as Promise<EnvironmentalApiResponse<AirQualityPayload>>)
            )
          )
          if (controller.signal.aborted) return
          const pts: PureAirMapPoint[] = THANE_AREAS.slice(0, 8).map((area, idx) => {
            const res = areaResponses[idx]
            const c = res.status === "fulfilled" ? res.value.data?.current : null
            return {
              id: area.name,
              name: area.name,
              state: "Thane, Maharashtra",
              lat: area.lat,
              lon: area.lon,
              usAqi: c?.usAqi ?? null,
              pm25: c?.pm25 ?? null,
              pm10: c?.pm10 ?? null,
              no2: c?.nitrogenDioxide ?? null,
              o3: c?.ozone ?? null,
              co: c?.carbonMonoxide ?? null,
              so2: c?.sulphurDioxide ?? null,
              timestamp: c?.time ?? null,
              isSelected: area.name === "Thane Station",
            }
          })
          setMapPoints(pts)
          setSelectedMapPointId("Thane Station")
        } else {
          const primaryPt: PureAirMapPoint = {
            id: activeLoc.locationId,
            name: activeLoc.cityName,
            state: activeLoc.stateName,
            lat: activeLoc.latitude,
            lon: activeLoc.longitude,
            usAqi: aqJson.data?.current?.usAqi ?? null,
            pm25: aqJson.data?.current?.pm25 ?? null,
            pm10: aqJson.data?.current?.pm10 ?? null,
            no2: aqJson.data?.current?.nitrogenDioxide ?? null,
            o3: aqJson.data?.current?.ozone ?? null,
            co: aqJson.data?.current?.carbonMonoxide ?? null,
            so2: aqJson.data?.current?.sulphurDioxide ?? null,
            timestamp: aqJson.data?.current?.time ?? null,
            isSelected: true,
          }
          const others = COMPARISON_CITIES.filter(
            (c) => c.name.toLowerCase() !== activeLoc.cityName.toLowerCase()
          ).slice(0, 5)
          const compResponses = await Promise.allSettled(
            others.map((c) =>
              fetch(
                `/api/environment/air-quality?cityId=${c.id}&hours=1`,
                { signal: controller.signal }
              ).then((r) => r.json() as Promise<EnvironmentalApiResponse<AirQualityPayload>>)
            )
          )
          if (controller.signal.aborted) return
          const compPts: PureAirMapPoint[] = others.map((city, idx) => {
            const res = compResponses[idx]
            const c = res.status === "fulfilled" ? res.value.data?.current : null
            return {
              id: city.id,
              name: city.name,
              state: city.state,
              lat: city.lat,
              lon: city.lon,
              usAqi: c?.usAqi ?? null,
              pm25: c?.pm25 ?? null,
              pm10: c?.pm10 ?? null,
              no2: c?.nitrogenDioxide ?? null,
              o3: c?.ozone ?? null,
              co: c?.carbonMonoxide ?? null,
              so2: c?.sulphurDioxide ?? null,
              timestamp: c?.time ?? null,
            }
          })
          setMapPoints([primaryPt, ...compPts])
          setSelectedMapPointId(primaryPt.id)
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return
        try {
          const raw = window.localStorage.getItem(OFFLINE_CACHE_KEY)
          if (raw) {
            const parsed = JSON.parse(raw)
            if (parsed?.aq) setAqResponse(parsed.aq)
            if (parsed?.wx) setWeatherResponse(parsed.wx)
            if (parsed?.savedAt) setLastUpdatedIso(parsed.savedAt)
          }
        } catch {
          // ignore
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [buildQueryParams, onHeaderMetaChange]
  )

  useEffect(() => {
    fetchPureAirData(selectedLocParams, false)
    return () => {
      activeAbortRef.current?.abort()
    }
  }, [selectedLocParams, fetchPureAirData])

  const currentAq = aqResponse?.data?.current ?? null
  const hourlyHistory = aqResponse?.data?.hourlyHistory ?? []
  const hourlyForecast = aqResponse?.data?.hourlyForecast ?? []
  const currentWx = weatherResponse?.data?.current ?? null

  const currentAqi = currentAq?.usAqi ?? null
  const aqiVisuals = getUsAqiVisuals(currentAqi)
  const guidanceItems = useMemo(() => getPureAirHealthGuidance(currentAqi), [currentAqi])

  const locationDisplayShort = useMemo(() => {
    if (resolvedLocation.locationId === "thane") return "Thane Station, Thane"
    return resolvedLocation.stateName
      ? `${resolvedLocation.cityName}, ${resolvedLocation.stateName}`
      : resolvedLocation.cityName
  }, [resolvedLocation])

  const sortedRanking = useMemo(() => {
    const q = rankingSearch.trim().toLowerCase()
    const filtered = mapPoints.filter((p) =>
      q ? p.name.toLowerCase().includes(q) || (p.state ?? "").toLowerCase().includes(q) : true
    )
    return [...filtered].sort((a, b) => {
      const av = a.usAqi ?? -1
      const bv = b.usAqi ?? -1
      return rankingSortDesc ? bv - av : av - bv
    })
  }, [mapPoints, rankingSearch, rankingSortDesc])

  const activeMapCenter = useMemo(() => {
    const selectedPt = mapPoints.find((p) => p.id === selectedMapPointId)
    if (selectedPt) {
      return { lat: selectedPt.lat, lon: selectedPt.lon }
    }
    return { lat: resolvedLocation.latitude, lon: resolvedLocation.longitude }
  }, [mapPoints, selectedMapPointId, resolvedLocation.latitude, resolvedLocation.longitude])

  const statusPillLabel = isOffline
    ? `Offline — Last updated ${lastUpdatedIso ? formatIstTimeLabel(lastUpdatedIso) : "earlier"}`
    : !aqResponse?.ok
    ? "Unavailable"
    : aqResponse.freshness === "STALE"
    ? "Stale"
    : aqResponse.freshness === "CACHED"
    ? "Cached API"
    : "Live API"

  const statusDotColor = isOffline
    ? "#D4AA36"
    : !aqResponse?.ok
    ? "#C94D43"
    : aqResponse.freshness === "STALE"
    ? "#E38B34"
    : aqResponse.freshness === "CACHED"
    ? "#718365"
    : "#3F9561"

  const handleSelectLocation = (loc: SafeHoursSelectedLocation) => {
    setSelectedLocParams(loc)
    setLocationModalOpen(false)
  }

  return (
    <div className="w-full overflow-x-hidden text-[#292D36]">
      {/* ===================================================================== */}
      {/* 1. MOBILE LAYOUT (< 768px) — Exact match to Mobile Reference           */}
      {/* ===================================================================== */}
      {isDesktop === false && (
      <div className="pb-24 space-y-4">
        {/* Mobile Header */}
        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2">
            <ClimoraLogo variant="emblem" surface="light" className="h-8 w-8" />
            <span className="font-serif text-base font-bold tracking-[0.16em] uppercase text-[#30343D]">
              CLIMORA
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAdvisoryModalOpen(true)}
              className="h-11 w-11 inline-flex items-center justify-center rounded-full text-[#30343D] hover:bg-[#EAE5D7] transition-colors cursor-pointer"
              aria-label="Air quality advisories"
            >
              <Bell size={20} />
            </button>
            <button
              type="button"
              onClick={() => (onOpenMobileMenu ? onOpenMobileMenu() : setMobileMoreOpen(true))}
              className="h-11 w-11 inline-flex items-center justify-center rounded-full text-[#30343D] hover:bg-[#EAE5D7] transition-colors cursor-pointer"
              aria-label="Open Climora navigation menu"
            >
              <Menu size={20} />
            </button>
          </div>
        </div>

        {/* PureAir Heading */}
        <div>
          <h1 className="font-serif text-[28px] font-bold leading-tight text-[#30343D]">PureAir</h1>
        </div>

        {/* Location Selector + Live API Pill */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setLocationModalOpen(true)}
            className="min-h-[44px] flex-1 min-w-0 inline-flex items-center justify-between gap-2 rounded-full border border-[#E2DDD0] bg-[#FAF8F1] px-3.5 py-2 text-xs font-semibold text-[#30343D] shadow-2xs active:scale-[0.99] cursor-pointer"
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <MapPin size={15} className="text-[#788B70] shrink-0" />
              <span className="truncate">{locationDisplayShort}</span>
            </span>
            <ChevronDown size={15} className="text-[#6C757D] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => !isOffline && fetchPureAirData(selectedLocParams, true)}
            disabled={refreshing || isOffline}
            className="min-h-[44px] shrink-0 inline-flex items-center gap-1.5 rounded-full border border-[#B5D3BE] bg-[#EAF3EC] px-3 py-2 text-[11px] font-bold text-[#47684E] cursor-pointer disabled:opacity-60"
            title="Tap to refresh air quality telemetry"
          >
            <span
              className={`h-2 w-2 rounded-full ${refreshing ? "animate-ping" : ""}`}
              style={{ backgroundColor: statusDotColor }}
            />
            <span>{refreshing ? "Updating…" : statusPillLabel}</span>
          </button>
        </div>

        {/* Segmented Tabs: Today | Forecast | History */}
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#DDDCD1] bg-[#F4F1E8] p-1">
          {(
            [
              { id: "today", label: "Today" },
              { id: "forecast", label: "Forecast" },
              { id: "history", label: "History" },
            ] as const
          ).map((t) => {
            const active = mobileTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setMobileTab(t.id)}
                className={`min-h-[40px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? "bg-[#718365] text-white shadow-xs"
                    : "text-[#414640] hover:bg-[#FCFAF4]/70"
                }`}
              >
                {t.label}
              </button>
            )
          })}
        </div>

        {/* MOBILE TAB: TODAY */}
        {mobileTab === "today" && (
          <div className="space-y-4">
            {/* Current AQI Hero Card */}
            <div
              className="rounded-2xl border p-4 shadow-[0_2px_12px_rgba(41,45,54,0.06)] transition-colors"
              style={{ backgroundColor: aqiVisuals.bgTint, borderColor: aqiVisuals.borderTint }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-serif text-sm font-bold text-[#292D36]">Current AQI</span>
                  <button
                    type="button"
                    onClick={() => setAqiInfoOpen(true)}
                    className="h-7 w-7 inline-flex items-center justify-center rounded-full text-[#414640] hover:bg-black/5 cursor-pointer"
                    aria-label="About US AQI and data source"
                  >
                    <Info size={14} />
                  </button>
                </div>
                <span className="text-[11px] font-medium text-[#414640] flex items-center gap-1">
                  <RefreshCw size={11} className={refreshing ? "animate-spin" : ""} />
                  {formatRelativeMinutes(lastUpdatedIso)}
                </span>
              </div>

              <div className="mt-2 flex items-center justify-between gap-3">
                <div>
                  <div
                    className="font-mono text-[46px] font-extrabold leading-none tabular-nums"
                    style={{ color: aqiVisuals.color }}
                  >
                    {loading ? "…" : currentAqi !== null ? currentAqi : "—"}
                  </div>
                  <span
                    className="mt-2 inline-block rounded-lg px-3 py-1 text-xs font-bold shadow-2xs"
                    style={{ backgroundColor: aqiVisuals.badgeBg, color: aqiVisuals.badgeText }}
                  >
                    {loading ? "Loading…" : aqiVisuals.level}
                  </span>
                </div>
                <SubtleWindIllustration color={aqiVisuals.color} />
              </div>

              <p className="mt-3 text-xs text-[#414640] leading-relaxed">
                {aqiVisuals.summary}
              </p>

              {currentWx && (
                <div className="mt-3 pt-2.5 border-t border-black/10 flex items-center justify-between text-[11px] font-medium text-[#414640]">
                  <span className="flex items-center gap-1">
                    <Thermometer size={12} className="text-[#D98727]" />
                    {currentWx.temperature2m ?? "—"}°C
                  </span>
                  <span className="flex items-center gap-1">
                    <Wind size={12} className="text-[#718365]" />
                    {currentWx.windSpeed10m ?? "—"} km/h
                  </span>
                  <span className="flex items-center gap-1">
                    <Droplets size={12} className="text-[#3F9561]" />
                    {currentWx.relativeHumidity2m ?? "—"}% RH
                  </span>
                </div>
              )}
            </div>

            {/* Six Pollutant Cards */}
            <div>
              <h2 className="font-serif text-[15px] font-bold text-[#292D36] mb-2">
                Pollutants <span className="font-sans font-normal text-xs text-[#62685F]">(μg/m³)</span>
              </h2>
              <div className="grid grid-cols-2 min-[360px]:grid-cols-3 gap-2.5">
                {PUREAIR_POLLUTANTS.map((p) => {
                  const val = currentAq ? currentAq[p.key] : null
                  const accentColor = getPollutantAccentColor(p.key, val)
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => setSelectedPollutant(p)}
                      className="min-h-[76px] rounded-xl border border-[#DDDCD1] bg-[#FCFAF4] p-3 text-left shadow-2xs hover:bg-[#F4F1E8] active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="text-xs font-bold text-[#292D36]">{p.shortName}</span>
                        <ChevronRight size={14} className="text-[#62685F]" />
                      </div>
                      <div className="mt-1">
                        <span
                          className="font-mono text-base font-extrabold tabular-nums"
                          style={{ color: accentColor }}
                        >
                          {val !== null && val !== undefined ? val : "—"}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 24-Hour AQI Trend */}
            <PureAirTrendChart
              title="24-Hour AQI Trend"
              historyPoints={hourlyHistory}
              current={currentAq}
              showMetricSelector={true}
              onInfoClick={() => setAqiInfoOpen(true)}
              height={165}
            />

            {/* Compact Live Air-Quality Map */}
            <PureAirMap
              title="Live Air-Quality Map"
              points={mapPoints}
              centerLat={activeMapCenter.lat}
              centerLon={activeMapCenter.lon}
              selectedId={selectedMapPointId}
              onSelectPoint={(pt) => setSelectedMapPointId(pt.id)}
              onOpenLocationSearch={() => setLocationModalOpen(true)}
              onRecenter={() => setSelectedMapPointId(null)}
              heightClass="h-[195px]"
              showLegendOverlay={false}
              isFullscreen={mapFullscreen}
              onToggleFullscreen={setMapFullscreen}
            />

            {/* Health Guidance */}
            <div>
              <h2 className="font-serif text-[15px] font-bold text-[#30343D] mb-2">
                Health Guidance
              </h2>
              <div className="space-y-2">
                {guidanceItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedGuidance(item)}
                    className="w-full min-h-[60px] rounded-2xl border border-[#E2DDD0] bg-[#FAF8F1] px-3.5 py-3 flex items-center justify-between gap-3 text-left shadow-2xs hover:bg-[#F5F2E9] cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-[#EEF3EC] flex items-center justify-center shrink-0">
                        <GuidanceIcon id={item.id} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#30343D]">{item.title}</div>
                        <div className="text-[11px] text-[#6C757D] line-clamp-1 mt-0.5">
                          {item.shortAdvice}
                        </div>
                      </div>
                    </div>
                    <ChevronRight size={16} className="text-[#6C757D] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* MOBILE TAB: FORECAST */}
        {mobileTab === "forecast" && (
          <PureAirForecastPanel
            hourlyHistory={hourlyHistory}
            hourlyForecast={hourlyForecast}
            current={currentAq}
            locationName={resolvedLocation.displayName}
            mode="full"
            onOpenSafeHours={() => onNavigateTab?.("forecast")}
          />
        )}

        {/* MOBILE TAB: HISTORY */}
        {mobileTab === "history" && (
          <PureAirHistoryPanel location={resolvedLocation} mode="full" />
        )}

        {/* Fixed Mobile Bottom Navigation (5 Items) */}
        <nav
          aria-label="PureAir Mobile Navigation"
          className="fixed bottom-0 inset-x-0 z-[9960] border-t border-[#E2DDD0] bg-[#FAF8F1]/95 backdrop-blur-md px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(48,52,61,0.06)] md:hidden"
        >
          <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
            {(
              [
                { id: "pureair", label: "PureAir", icon: <Wind size={18} />, active: mobileTab === "today" && !mapFullscreen },
                { id: "map", label: "Map", icon: <MapIcon size={18} />, active: mapFullscreen },
                { id: "forecast", label: "Forecast", icon: <Clock size={18} />, active: mobileTab === "forecast" && !mapFullscreen },
                { id: "history", label: "History", icon: <History size={18} />, active: mobileTab === "history" && !mapFullscreen },
                { id: "more", label: "More", icon: <MoreHorizontal size={18} />, active: mobileMoreOpen },
              ] as const
            ).map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => {
                  if (nav.id === "pureair") {
                    setMapFullscreen(false)
                    setMobileTab("today")
                  } else if (nav.id === "map") {
                    setMapFullscreen(true)
                  } else if (nav.id === "forecast") {
                    setMapFullscreen(false)
                    setMobileTab("forecast")
                  } else if (nav.id === "history") {
                    setMapFullscreen(false)
                    setMobileTab("history")
                  } else {
                    setMobileMoreOpen(true)
                  }
                }}
                className={`min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
                  nav.active
                    ? "bg-[#788B70] text-white"
                    : "text-[#4A4E5A] hover:bg-[#EFECE2]"
                }`}
              >
                {nav.icon}
                <span>{nav.label}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>
      )}

      {/* ===================================================================== */}
      {/* 2. TABLET & LAPTOP LAYOUT (>= 768px) — Exact match to Laptop Reference */}
      {/* ===================================================================== */}
      {isDesktop !== false && (
      <div className="space-y-5">
        {/* Top PureAir Title & Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="mt-1 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF3EC] border border-[#D4DFCE] text-[#788B70] shrink-0">
              <Wind size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-serif text-2xl lg:text-[28px] font-bold text-[#30343D] leading-tight">
                  PureAir
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4DFCE] bg-[#EAF2E6] px-2.5 py-0.5 text-[11px] font-bold text-[#4D6B48]">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: statusDotColor }} />
                  {statusPillLabel}
                </span>
              </div>
              <p className="text-xs text-[#6C757D] mt-0.5">
                Real-time air quality, forecasts and long-term trends for healthier, more informed decisions.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => !isOffline && fetchPureAirData(selectedLocParams, true)}
              disabled={refreshing || isOffline}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#D8D2C3] bg-[#FAF8F1] px-3.5 py-1.5 text-xs font-semibold text-[#30343D] hover:bg-[#EFECE2] transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />
              <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
            </button>
            <button
              type="button"
              onClick={() => setFullHistoryModalOpen(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#D8D2C3] bg-[#FAF8F1] px-3.5 py-1.5 text-xs font-semibold text-[#30343D] hover:bg-[#EFECE2] transition-colors cursor-pointer"
            >
              <History size={13} />
              <span>5-Year History</span>
            </button>
            <button
              type="button"
              onClick={() => setFullForecastModalOpen(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#D8D2C3] bg-[#FAF8F1] px-3.5 py-1.5 text-xs font-semibold text-[#30343D] hover:bg-[#EFECE2] transition-colors cursor-pointer"
            >
              <Clock size={13} />
              <span>Forecast</span>
            </button>
          </div>
        </div>

        {/* Location & Weather Strip */}
        <div className="rounded-2xl border border-[#E2DDD0] bg-[#FAF8F1] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-[0_2px_8px_rgba(48,52,61,0.03)]">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setLocationModalOpen(true)}
              className="min-h-[36px] inline-flex items-center gap-2 rounded-xl border border-[#D8D2C3] bg-[#F5F2E9] px-3 py-1.5 text-xs font-semibold text-[#30343D] hover:bg-[#EAE5D7] transition-colors cursor-pointer"
            >
              <MapPin size={14} className="text-[#788B70]" />
              <span>{locationDisplayShort}</span>
              <ChevronDown size={14} className="text-[#6C757D]" />
            </button>

            <div className="h-4 w-px bg-[#E2DDD0]" />

            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-[#6C757D]">Current US AQI:</span>
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                style={{ backgroundColor: aqiVisuals.badgeBg, color: aqiVisuals.badgeText }}
              >
                {currentAqi !== null ? `${currentAqi} (${aqiVisuals.shortLevel})` : "Unavailable"}
              </span>
            </div>

            <span className="text-[11px] text-[#6C757D]">
              Updated: {lastUpdatedIso ? `${formatIstTimeLabel(lastUpdatedIso)} IST` : "—"}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs text-[#30343D] font-medium">
            <span className="flex items-center gap-1.5">
              <Thermometer size={14} className="text-[#DF8D39]" />
              {currentWx?.temperature2m !== null && currentWx?.temperature2m !== undefined
                ? `${currentWx.temperature2m}°C`
                : "—"}
            </span>
            <span className="flex items-center gap-1.5">
              <Wind size={14} className="text-[#788B70]" />
              {currentWx?.windSpeed10m !== null && currentWx?.windSpeed10m !== undefined
                ? `${currentWx.windSpeed10m} km/h`
                : "—"}
            </span>
            <span className="flex items-center gap-1.5">
              <Droplets size={14} className="text-[#5C8357]" />
              {currentWx?.relativeHumidity2m !== null && currentWx?.relativeHumidity2m !== undefined
                ? `${currentWx.relativeHumidity2m}%`
                : "—"}
            </span>
          </div>
        </div>

        {/* Primary Information Row: AQI Now (Left) + 6 Pollutants 3x2 (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div
            className="lg:col-span-4 rounded-2xl border p-5 shadow-[0_2px_10px_rgba(41,45,54,0.05)] flex flex-col justify-between transition-colors"
            style={{ backgroundColor: aqiVisuals.bgTint, borderColor: aqiVisuals.borderTint }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h2 className="font-serif text-base font-bold text-[#292D36]">AQI Now</h2>
                <button
                  type="button"
                  onClick={() => setAqiInfoOpen(true)}
                  className="h-6 w-6 inline-flex items-center justify-center rounded-full text-[#414640] hover:bg-black/5 cursor-pointer"
                  aria-label="About US AQI standard and provenance"
                >
                  <Info size={14} />
                </button>
              </div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#62685F]">
                US EPA AQI
              </span>
            </div>

            <div className="my-3 flex items-center justify-between gap-3">
              <div>
                <div
                  className="font-mono text-5xl font-extrabold leading-none tabular-nums"
                  style={{ color: aqiVisuals.color }}
                >
                  {loading ? "…" : currentAqi !== null ? currentAqi : "—"}
                </div>
                <span
                  className="mt-2.5 inline-block rounded-lg px-3 py-1 text-xs font-bold shadow-2xs"
                  style={{ backgroundColor: aqiVisuals.badgeBg, color: aqiVisuals.badgeText }}
                >
                  {loading ? "Loading…" : aqiVisuals.level}
                </span>
              </div>
              <SubtleWindIllustration color={aqiVisuals.color} />
            </div>

            <p className="text-xs text-[#414640] leading-relaxed">{aqiVisuals.summary}</p>
          </div>

          <div className="lg:col-span-8 grid grid-cols-2 md:grid-cols-3 gap-3">
            {PUREAIR_POLLUTANTS.map((p) => {
              const val = currentAq ? currentAq[p.key] : null
              const accentColor = getPollutantAccentColor(p.key, val)
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setSelectedPollutant(p)}
                  className="rounded-2xl border border-[#DDDCD1] bg-[#FCFAF4] p-4 text-left shadow-[0_2px_8px_rgba(41,45,54,0.04)] hover:bg-[#F4F1E8] transition-colors cursor-pointer flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-sm font-bold text-[#292D36]">{p.shortName}</span>
                    <ChevronRight size={16} className="text-[#62685F]" />
                  </div>
                  <div className="mt-3 flex items-baseline gap-1.5">
                    <span
                      className="font-mono text-2xl font-extrabold tabular-nums"
                      style={{ color: accentColor }}
                    >
                      {val !== null && val !== undefined ? val : "—"}
                    </span>
                    <span className="text-xs font-medium text-[#62685F]">{p.unit}</span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Middle Content: Locality Hotspot Map (Left) + 24h Trend & Forecast/History Panel (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div ref={mapSectionRef} className="lg:col-span-6 flex flex-col">
            <PureAirMap
              title="Locality Hotspot Map"
              subtitle="AQI by locality · Click a marker to see details"
              points={mapPoints}
              centerLat={activeMapCenter.lat}
              centerLon={activeMapCenter.lon}
              selectedId={selectedMapPointId}
              onSelectPoint={(pt) => setSelectedMapPointId(pt.id)}
              onOpenLocationSearch={() => setLocationModalOpen(true)}
              onRecenter={() => setSelectedMapPointId(null)}
              heightClass="h-[340px]"
              fillHeight={true}
              showLegendOverlay={true}
              isFullscreen={mapFullscreen}
              onToggleFullscreen={setMapFullscreen}
            />
          </div>

          <div className="lg:col-span-6 space-y-4 flex flex-col justify-between">
            <PureAirTrendChart
              title="24-Hour AQI Trend"
              historyPoints={hourlyHistory}
              current={currentAq}
              showMetricSelector={true}
              onInfoClick={() => setAqiInfoOpen(true)}
              height={165}
            />

            {/* Forecast / History / 5-Year History Compact Panel */}
            <div className="rounded-2xl border border-[#DDDCD1] bg-[#FCFAF4] p-4 shadow-[0_2px_10px_rgba(41,45,54,0.05)]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="inline-flex rounded-xl border border-[#DDDCD1] bg-[#F4F1E8] p-0.5">
                  {(
                    [
                      { id: "forecast", label: "Forecast" },
                      { id: "history", label: "History" },
                      { id: "five_year", label: "5-Year History" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDesktopPanelTab(t.id)}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                        desktopPanelTab === t.id
                          ? "bg-[#718365] text-white"
                          : "text-[#414640] hover:text-[#292D36]"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    desktopPanelTab === "forecast"
                      ? setFullForecastModalOpen(true)
                      : setFullHistoryModalOpen(true)
                  }
                  className="text-xs font-semibold text-[#47684E] hover:underline cursor-pointer"
                >
                  {desktopPanelTab === "forecast" ? "Forecast →" : "Full Archive →"}
                </button>
              </div>

              {desktopPanelTab === "forecast" ? (
                <PureAirForecastPanel
                  hourlyHistory={hourlyHistory}
                  hourlyForecast={hourlyForecast}
                  current={currentAq}
                  locationName={resolvedLocation.displayName}
                  mode="compact-cards"
                  onSelectDayDetail={(day) => setSelectedDayForecast(day)}
                />
              ) : (
                <PureAirHistoryPanel
                  location={resolvedLocation}
                  mode="compact"
                  onOpenFullHistory={() => setFullHistoryModalOpen(true)}
                />
              )}
            </div>
          </div>
        </div>

        {/* Bottom Content: Locality Ranking (Left) + Recommendations (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Locality Ranking */}
          <div className="lg:col-span-6 rounded-2xl border border-[#DDDCD1] bg-[#FCFAF4] p-4 shadow-[0_2px_10px_rgba(41,45,54,0.05)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Sparkles size={15} className="text-[#718365]" />
                <h3 className="font-serif text-base font-bold text-[#292D36]">
                  Locality Ranking <span className="font-sans text-xs font-normal text-[#62685F]">(Current US AQI)</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
                }}
                className="text-xs font-semibold text-[#47684E] hover:underline cursor-pointer"
              >
                View on Map →
              </button>
            </div>

            <div className="flex items-center gap-2 mb-3">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#62685F]" />
                <input
                  type="text"
                  value={rankingSearch}
                  onChange={(e) => setRankingSearch(e.target.value)}
                  placeholder="Search locality…"
                  className="w-full rounded-xl border border-[#DDDCD1] bg-[#F4F1E8] pl-8 pr-3 py-1.5 text-xs text-[#292D36] placeholder:text-[#73786F] focus:outline-none focus:ring-1 focus:ring-[#718365]"
                />
              </div>
              <button
                type="button"
                onClick={() => setRankingSortDesc((s) => !s)}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DDDCD1] bg-[#F4F1E8] px-3 py-1.5 text-xs font-semibold text-[#292D36] hover:bg-[#EAE5D7] cursor-pointer"
              >
                <ArrowUpDown size={12} />
                <span>{rankingSortDesc ? "Highest first" : "Lowest first"}</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#D8DACF] text-left text-[11px] text-[#62685F]">
                    <th className="py-2 pr-2 font-semibold">#</th>
                    <th className="py-2 px-2 font-semibold">Locality</th>
                    <th className="py-2 px-2 font-semibold">US AQI</th>
                    <th className="py-2 pl-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEAE0]">
                  {sortedRanking.slice(0, 6).map((pt, idx) => {
                    const v = getUsAqiVisuals(pt.usAqi)
                    const isSelectedRow = pt.id === selectedMapPointId
                    return (
                      <tr
                        key={pt.id}
                        onClick={() => setSelectedMapPointId(pt.id)}
                        className={`hover:bg-[#F4F1E8] cursor-pointer transition-colors ${
                          isSelectedRow ? "bg-[#F4F1E8]" : ""
                        }`}
                      >
                        <td className="py-2 pr-2 font-mono text-[#62685F]">{idx + 1}</td>
                        <td className="py-2 px-2 font-semibold text-[#292D36]">{pt.name}</td>
                        <td className="py-2 px-2 font-mono font-bold" style={{ color: v.color }}>
                          {pt.usAqi !== null ? pt.usAqi : "—"}
                        </td>
                        <td className="py-2 pl-2">
                          <span
                            className="inline-block rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={{ backgroundColor: v.badgeBg, color: v.badgeText }}
                            title={v.level}
                          >
                            {v.shortLevel}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recommendations (3 Cards Side-by-Side) */}
          <div className="lg:col-span-6 rounded-2xl border border-[#DDDCD1] bg-[#FCFAF4] p-4 shadow-[0_2px_10px_rgba(41,45,54,0.05)] flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-serif text-base font-bold text-[#292D36]">Recommendations</h3>
              <button
                type="button"
                onClick={() => onNavigateTab?.("forecast")}
                className="text-xs font-semibold text-[#47684E] hover:underline cursor-pointer"
              >
                View Safe Hours →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
              {guidanceItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedGuidance(item)}
                  className="rounded-xl border border-[#DDDCD1] bg-[#F4F1E8] hover:bg-[#EAE6D9] p-3.5 text-left transition-colors cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="h-9 w-9 rounded-xl bg-[#EAF3EC] flex items-center justify-center">
                        <GuidanceIcon id={item.id} />
                      </div>
                      <ChevronRight size={15} className="text-[#62685F]" />
                    </div>
                    <div className="text-xs font-bold text-[#292D36] mb-1">{item.title}</div>
                    <p className="text-[11px] text-[#414640] leading-relaxed line-clamp-4">
                      {item.shortAdvice}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* ===================================================================== */}
      {/* 3. SHARED MODALS & BOTTOM SHEETS                                       */}
      {/* ===================================================================== */}
      <SafeHoursLocationModal
        isOpen={locationModalOpen}
        currentLocationName={resolvedLocation.displayName}
        initialStateFilter={resolvedLocation.stateName}
        onClose={() => setLocationModalOpen(false)}
        onSelect={handleSelectLocation}
      />

      <PureAirSheet
        isOpen={aqiInfoOpen}
        title="About Current US AQI & Data Source"
        subtitle={resolvedLocation.displayName}
        onClose={() => setAqiInfoOpen(false)}
      >
        <AqiInfoContent
          usAqi={currentAqi}
          locationName={resolvedLocation.displayName}
          modelTimestamp={aqResponse?.modelTimestamp ?? null}
          spatialResolution={aqResponse?.spatialResolution ?? "~40 km global grid (Copernicus CAMS)"}
          limitations={aqResponse?.limitations ?? []}
        />
      </PureAirSheet>

      <PureAirSheet
        isOpen={selectedPollutant !== null}
        title={selectedPollutant?.fullName ?? "Pollutant Details"}
        subtitle={resolvedLocation.displayName}
        onClose={() => setSelectedPollutant(null)}
      >
        {selectedPollutant && (
          <PollutantDetailContent
            pollutant={selectedPollutant}
            current={currentAq}
            hourlyHistory={hourlyHistory}
            hourlyForecast={hourlyForecast}
            locationName={resolvedLocation.displayName}
          />
        )}
      </PureAirSheet>

      <PureAirSheet
        isOpen={selectedGuidance !== null}
        title={selectedGuidance?.title ?? "Health Guidance"}
        subtitle={`US AQI: ${currentAqi ?? "Unavailable"} · ${resolvedLocation.cityName}`}
        onClose={() => setSelectedGuidance(null)}
      >
        {selectedGuidance && <HealthGuidanceDetailContent item={selectedGuidance} />}
      </PureAirSheet>

      <PureAirSheet
        isOpen={selectedDayForecast !== null}
        title={
          selectedDayForecast
            ? `${selectedDayForecast.dayLabel} (${selectedDayForecast.dateLabel}) Hourly Forecast`
            : "Daily Forecast"
        }
        subtitle={resolvedLocation.displayName}
        onClose={() => setSelectedDayForecast(null)}
      >
        {selectedDayForecast && <DayForecastDetailContent day={selectedDayForecast} />}
      </PureAirSheet>

      <PureAirSheet
        isOpen={fullForecastModalOpen}
        title={`48-Hour Air Quality Forecast · ${resolvedLocation.cityName}`}
        subtitle="Copernicus CAMS model-based outlook"
        onClose={() => setFullForecastModalOpen(false)}
      >
        <PureAirForecastPanel
          hourlyHistory={hourlyHistory}
          hourlyForecast={hourlyForecast}
          current={currentAq}
          locationName={resolvedLocation.displayName}
          mode="full"
          onOpenSafeHours={() => {
            setFullForecastModalOpen(false)
            onNavigateTab?.("forecast")
          }}
        />
      </PureAirSheet>

      <PureAirSheet
        isOpen={fullHistoryModalOpen}
        title={`5-Year Historical Archive · ${resolvedLocation.cityName}`}
        subtitle="Synthetic Pollution Archive (2021–2025)"
        onClose={() => setFullHistoryModalOpen(false)}
      >
        <PureAirHistoryPanel location={resolvedLocation} mode="full" />
      </PureAirSheet>

      <PureAirSheet
        isOpen={advisoryModalOpen}
        title="Air Quality Advisory"
        subtitle={resolvedLocation.displayName}
        onClose={() => setAdvisoryModalOpen(false)}
      >
        <AdvisoryModalContent
          locationName={resolvedLocation.displayName}
          usAqi={currentAqi}
          isOffline={isOffline}
          lastUpdatedLabel={lastUpdatedIso ? formatIstTimeLabel(lastUpdatedIso) : null}
        />
      </PureAirSheet>

      <PureAirSheet
        isOpen={mobileMoreOpen}
        title="Climora Sections"
        subtitle="Navigate across Environmental Intelligence"
        onClose={() => setMobileMoreOpen(false)}
      >
        <MobileMoreMenuContent
          onSelectTab={(t) => {
            setMobileMoreOpen(false)
            onNavigateTab?.(t)
          }}
          onOpenSidebar={() => {
            setMobileMoreOpen(false)
            onOpenMobileMenu?.()
          }}
        />
      </PureAirSheet>
    </div>
  )
}
