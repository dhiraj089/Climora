"use client"

import React, { useMemo, useRef, useState } from "react"
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  CalendarDays,
  Car,
  ChevronRight,
  CloudRain,
  CloudSun,
  Crosshair,
  Database,
  Droplets,
  ExternalLink,
  Home,
  Info,
  Map as MapIcon,
  MapPin,
  MoreHorizontal,
  PauseCircle,
  RefreshCw,
  Shield,
  Sun,
  Umbrella,
  Waves,
} from "lucide-react"
import { ClimoraLogo } from "@/components/branding/ClimoraLogo"
import {
  formatLocationAccuracy,
  type DeviceLocationFix,
  type LiveLocationStatus,
} from "@/lib/environment/geolocation-client"
import type {
  RainfallOverviewPayload,
  RainfallRecommendation,
} from "@/lib/environment/rainfall"
import type { TabId } from "../dashboard"
import type { HistoricalArchiveState } from "../rainfall-tab-content"
import { RainFlowMap } from "./RainFlowMap"
import {
  ArchiveDetailModal,
  FloodWatchModal,
  ForecastDetailModal,
  FullscreenMapModal,
  ModalShell,
  RecommendationDetailModal,
  WeatherGlyph,
} from "./RainFlowModals"

interface MonsoonWatchMobileProps {
  payload: RainfallOverviewPayload | null
  loading: boolean
  refreshing: boolean
  weatherError: string | null
  liveLocation: DeviceLocationFix | null
  locationStatus: LiveLocationStatus
  locationError: string | null
  isTracking: boolean
  onEnableLocation: () => void
  onRefreshLocation: () => void
  onStopTracking: () => void
  historical: HistoricalArchiveState
  onSelectHistState: (state: string) => void
  onSelectHistCity: (cityId: string) => void
  onNavigateTab?: (tab: TabId) => void
  onOpenMobileMenu?: () => void
}

function getMobileStatusLabel(status: LiveLocationStatus): string {
  switch (status) {
    case "active":
      return "Location Active"
    case "locating":
      return "Locating…"
    case "approximate":
      return "Approximate Location"
    case "permission_denied":
      return "Permission Denied"
    case "refresh_required":
      return "Refresh Required"
    case "unavailable":
      return "Location Unavailable"
    default:
      return "Enable Location"
  }
}

export function MonsoonWatchMobile({
  payload,
  loading,
  refreshing,
  weatherError,
  liveLocation,
  locationStatus,
  locationError,
  isTracking,
  onEnableLocation,
  onRefreshLocation,
  onStopTracking,
  historical,
  onSelectHistState,
  onSelectHistCity,
  onNavigateTab,
  onOpenMobileMenu,
}: MonsoonWatchMobileProps) {
  const [trendUnit, setTrendUnit] = useState<"mm" | "mmh">("mm")
  const [selectedDayIdx, setSelectedDayIdx] = useState(0)
  const [mapFullscreenOpen, setMapFullscreenOpen] = useState(false)
  const [forecastOpen, setForecastOpen] = useState(false)
  const [floodOpen, setFloodOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [focusedYear, setFocusedYear] = useState<number | null>(null)
  const [locationInfoOpen, setLocationInfoOpen] = useState(false)
  const [todayDetailOpen, setTodayDetailOpen] = useState(false)
  const [activeRec, setActiveRec] = useState<RainfallRecommendation | null>(null)

  const mapSectionRef = useRef<HTMLDivElement>(null)
  const insightsSectionRef = useRef<HTMLDivElement>(null)

  const scrollToMap = () => {
    mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
  }

  const scrollToInsights = () => {
    insightsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  const hourly24h = payload?.hourly24h ?? []
  const peakHour = useMemo(() => {
    let best: { hourLabel: string; mm: number | null } = { hourLabel: "—", mm: null }
    for (const h of hourly24h) {
      if (h.mm !== null && (best.mm === null || h.mm > best.mm)) {
        best = { hourLabel: h.hourLabel, mm: h.mm }
      }
    }
    return best
  }, [hourly24h])

  const hasAny24hRain = useMemo(
    () => hourly24h.some((h) => (h.mm ?? 0) > 0),
    [hourly24h]
  )

  const maxHourVal = Math.max(...hourly24h.map((h) => h.mm ?? 0), 1)
  const archiveYears = historical.archive?.years ?? []
  const maxArchiveVal = Math.max(...archiveYears.map((y) => y.monsoonMm ?? 0), 10)

  const placeLabel = liveLocation?.displayName || "My Location"
  const shortPlaceChip =
    liveLocation?.suburb ||
    liveLocation?.locality ||
    liveLocation?.city ||
    liveLocation?.displayName ||
    "Enable Location"

  const statusLabel = getMobileStatusLabel(locationStatus)
  const accuracyLabel = liveLocation
    ? formatLocationAccuracy(liveLocation.accuracyMeters)
    : "Accuracy unavailable"

  return (
    <div className="min-h-screen bg-[#F4F1DE] pb-24 text-[#3D405B]">
      {/* 1. Climora Mobile Header */}
      <header className="sticky top-0 z-[9940] flex items-center justify-between border-b border-[#84A59D]/20 bg-[#FAF9F3]/95 px-3.5 py-2.5 backdrop-blur-md">
        <ClimoraLogo variant="horizontal" surface="light" className="h-6 w-auto" />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFloodOpen(true)}
            className="relative flex h-8 w-8 items-center justify-center rounded-full border border-[#84A59D]/25 bg-white text-[#3D405B] cursor-pointer"
            aria-label="Rainfall caution notifications"
          >
            <Bell size={15} />
            {payload?.advisory.active && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#E07A5F]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setLocationInfoOpen(true)}
            className="inline-flex items-center gap-1 rounded-full border border-[#B9D3C2] bg-[#E5EFE7]/80 px-2.5 py-1 text-[11px] font-semibold text-[#2F5B48] cursor-pointer"
          >
            <MapPin size={12} className="text-[#439A67] shrink-0" />
            <span className="max-w-[115px] truncate">{shortPlaceChip}</span>
          </button>
        </div>
      </header>

      <div className="px-3.5 pt-3 space-y-3">
        {/* 2. MonsoonWatch Title */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#BFDBFE] bg-[#EBF3FC] text-[#2563EB]">
            <CloudRain size={21} />
          </div>
          <div>
            <h1 className="font-serif text-xl font-bold leading-tight text-[#3D405B]">
              MonsoonWatch
            </h1>
            <p className="text-[11px] text-[#5C627A]">
              Live rainfall, forecasts &amp; monsoon insights for your area
            </p>
          </div>
        </div>

        {/* 3. Location-Specific Advisory */}
        <button
          type="button"
          onClick={() => setFloodOpen(true)}
          className="flex w-full items-center justify-between gap-2.5 rounded-xl bg-[#9F6550] px-3.5 py-2.5 text-left text-white shadow-xs cursor-pointer"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[#FAF9F3]" />
            <p className="text-[11px] leading-snug text-[#FAF9F3]">
              <strong className="font-bold">
                {payload?.advisory.heading ?? "LIVE STATUS:"}
              </strong>{" "}
              {payload?.advisory.message ??
                locationError ??
                "Allow location access to receive local rainfall updates."}
            </p>
          </div>
          <ChevronRight size={16} className="shrink-0 text-white/80" />
        </button>

        {/* 4. Live Rainfall Overview */}
        <div className="relative overflow-hidden rounded-2xl border border-[#84A59D]/25 bg-[#FAF9F3] p-4 shadow-2xs">
          <div
            className="pointer-events-none absolute inset-y-0 right-0 w-[52%] bg-cover bg-center opacity-85"
            style={{ backgroundImage: "url('/assets/rainflow/monsoon-hero.jpg')" }}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FAF9F3] via-[#FAF9F3]/85 to-transparent" />

          <div className="relative z-10 max-w-[68%]">
            <h2 className="font-serif text-base font-bold leading-snug text-[#3D405B]">
              {liveLocation ? `${shortPlaceChip} Rain Overview` : "Local Rain Overview"}
            </h2>
            <p className="mt-1 text-[11px] leading-relaxed text-[#5C627A]">
              Real-time rainfall, probability, and local forecast for your device coordinates.
            </p>
            <button
              type="button"
              onClick={scrollToMap}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#5B7A67] px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-xs hover:opacity-95 cursor-pointer"
            >
              <span>Track Live Rain</span>
              <ArrowRight size={12} />
            </button>
          </div>
        </div>

        {/* 5. My Current Location Bar (Tappable for accuracy & source details) */}
        <div className="rounded-2xl border border-[#84A59D]/25 bg-white/90 px-3.5 py-2.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setLocationInfoOpen(true)}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer flex-1"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E5EFE7] text-[#2F5B48]">
                <MapPin size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#5B7A67]">
                    My Location
                  </span>
                  <span className="text-[10px] text-[#5C627A]">· {statusLabel}</span>
                </div>
                <div className="text-xs font-bold text-[#3D405B] truncate">
                  {liveLocation ? placeLabel : "Location access required"}
                </div>
              </div>
              <Info size={13} className="shrink-0 text-[#5C627A]" />
            </button>

            {liveLocation ? (
              <button
                type="button"
                onClick={onRefreshLocation}
                disabled={locationStatus === "locating" || refreshing}
                aria-label="Refresh Location"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#84A59D]/30 bg-[#FAF9F3] text-[#2F5B48] cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  size={14}
                  className={locationStatus === "locating" || refreshing ? "animate-spin" : ""}
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={onEnableLocation}
                disabled={locationStatus === "locating"}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#5B7A67] px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-60"
              >
                <Crosshair
                  size={12}
                  className={locationStatus === "locating" ? "animate-spin" : ""}
                />
                <span>
                  {locationStatus === "permission_denied" ||
                  locationStatus === "unavailable" ||
                  locationStatus === "refresh_required"
                    ? "Retry Location"
                    : "Enable My Location"}
                </span>
              </button>
            )}
          </div>

          {(!liveLocation || locationError || weatherError) && (
            <p className="mt-1.5 text-[10px] leading-snug text-[#5C627A]">
              {locationError ||
                weatherError ||
                "Allow location access to receive rainfall updates and weather forecasts for your area."}
            </p>
          )}
        </div>

        {/* 6. Four Compact KPI Cards (2x2 Grid) */}
        <div className="grid grid-cols-2 gap-2.5">
          {/* Top-left: Current Rain (tappable for Today's Rainfall & Humidity details) */}
          <button
            type="button"
            onClick={() => setTodayDetailOpen(true)}
            className="rounded-xl border border-[#84A59D]/25 bg-white/90 p-3 text-left shadow-2xs cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1 text-[10px] font-semibold text-[#5C627A]">
              <span className="flex items-center gap-1.5 truncate">
                <Droplets size={12} className="text-[#2563EB] shrink-0" />
                <span>Current Rain</span>
              </span>
              <ChevronRight size={11} className="shrink-0 text-[#5C627A]" />
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-1">
              <span className="font-mono text-base font-bold text-[#3D405B]">
                {loading
                  ? "—"
                  : payload?.kpis.currentRainMmH !== null &&
                    payload?.kpis.currentRainMmH !== undefined
                  ? `${payload.kpis.currentRainMmH.toFixed(1)} mm/h`
                  : "N/A"}
              </span>
              {payload?.kpis.currentRainMmH === 0 ? (
                <span className="rounded-full bg-[#F1F5F9] px-1.5 py-0.5 text-[9px] font-bold text-[#475569]">
                  No Rain
                </span>
              ) : (
                payload?.kpis.deltaVsLastHourMmH !== null &&
                payload?.kpis.deltaVsLastHourMmH !== undefined && (
                  <span className="rounded-full bg-[#E5EFE7] px-1.5 py-0.5 text-[9px] font-bold text-[#2F5B48]">
                    {payload.kpis.deltaVsLastHourMmH >= 0 ? "+" : ""}
                    {payload.kpis.deltaVsLastHourMmH}
                  </span>
                )
              )}
            </div>
          </button>

          {/* Top-right: Flood Watch */}
          <button
            type="button"
            onClick={() => setFloodOpen(true)}
            className="rounded-xl border border-[#84A59D]/25 bg-white/90 p-3 text-left shadow-2xs cursor-pointer"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#5C627A]">
              <Waves size={12} className="text-[#2563EB]" />
              <span>Flood Watch</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-1">
              <span className="font-mono text-sm font-bold text-[#3D405B]">
                {payload?.kpis.floodWatch.level ?? "Not Assessed"}
              </span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                  (payload?.kpis.floodWatch.districtsUnderWatch ?? 0) > 0
                    ? "bg-[#FEE2E2] text-[#B91C1C]"
                    : "bg-[#F1F5F9] text-[#64748B]"
                }`}
              >
                {(payload?.kpis.floodWatch.districtsUnderWatch ?? 0) > 0
                  ? "Caution"
                  : "No Gauge"}
              </span>
            </div>
          </button>

          {/* Bottom-left: Weekly Total */}
          <button
            type="button"
            onClick={() => setTodayDetailOpen(true)}
            className="rounded-xl border border-[#84A59D]/25 bg-white/90 p-3 text-left shadow-2xs cursor-pointer"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#5C627A]">
              <CalendarDays size={12} className="text-[#2F5B48]" />
              <span className="truncate">Weekly Total (7d)</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-1">
              <span className="font-mono text-base font-bold text-[#3D405B]">
                {payload?.kpis.weeklyAvgMm !== null && payload?.kpis.weeklyAvgMm !== undefined
                  ? `${payload.kpis.weeklyAvgMm} mm`
                  : "N/A"}
              </span>
              {payload?.kpis.weeklyDeltaPct !== null &&
                payload?.kpis.weeklyDeltaPct !== undefined && (
                  <span className="rounded-full bg-[#E5EFE7] px-1.5 py-0.5 text-[9px] font-bold text-[#2F5B48]">
                    {payload.kpis.weeklyDeltaPct >= 0 ? "+" : ""}
                    {payload.kpis.weeklyDeltaPct}%
                  </span>
                )}
            </div>
          </button>

          {/* Bottom-right: Rain Probability */}
          <div className="rounded-xl border border-[#84A59D]/25 bg-white/90 p-3 shadow-2xs">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#5C627A]">
              <CloudSun size={12} className="text-[#5B7A67]" />
              <span className="truncate">Rain Probability</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-1">
              <span className="font-mono text-base font-bold text-[#3D405B]">
                {payload?.kpis.rainProbabilityPct !== null &&
                payload?.kpis.rainProbabilityPct !== undefined
                  ? `${payload.kpis.rainProbabilityPct}%`
                  : "N/A"}
              </span>
              <span className="rounded-full bg-[#DBEAFE] px-1.5 py-0.5 text-[9px] font-bold text-[#1D4ED8]">
                {payload?.kpis.rainProbabilityPeriod ?? "Next 3h"}
              </span>
            </div>
          </div>
        </div>

        {/* 7. Local Rainfall Map */}
        <div
          ref={mapSectionRef}
          className="rounded-2xl border border-[#84A59D]/25 bg-white/90 p-3 shadow-2xs"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <MapIcon size={16} className="text-[#5B7A67] shrink-0" />
              <div className="min-w-0">
                <h3 className="font-serif text-sm font-bold text-[#3D405B] truncate">
                  Local Rainfall Map
                </h3>
                <p className="text-[10px] text-[#5C627A] truncate">
                  {liveLocation ? `${placeLabel} (${accuracyLabel})` : "Awaiting location"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMapFullscreenOpen(true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#84A59D]/30 bg-[#FAF9F3] px-2.5 py-1 text-[11px] font-semibold text-[#3D405B] cursor-pointer"
            >
              <span>Open Map</span>
              <ExternalLink size={11} />
            </button>
          </div>

          <RainFlowMap
            points={payload?.mapPoints ?? []}
            scope="locality"
            selectedLocationId={payload?.selectedLocalityId ?? payload?.selectedCityId ?? null}
            userLocation={
              liveLocation
                ? {
                    lat: liveLocation.latitude,
                    lon: liveLocation.longitude,
                    accuracyMeters: liveLocation.accuracyMeters,
                    label: liveLocation.displayName,
                  }
                : null
            }
            compact={true}
            heightClass="h-[220px]"
          />
        </div>

        {/* 8. Next Five Days Forecast */}
        <div className="rounded-2xl border border-[#84A59D]/25 bg-white/90 p-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <CalendarDays size={15} className="text-[#5B7A67] shrink-0" />
              <h3 className="font-serif text-sm font-bold text-[#3D405B] truncate">
                Next 5 Days Forecast
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setForecastOpen(true)}
              className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-[#5B7A67] cursor-pointer"
            >
              <span>Full Forecast</span>
              <ArrowRight size={11} />
            </button>
          </div>

          {!payload || payload.forecast5d.length === 0 ? (
            <div className="rounded-xl border border-[#84A59D]/20 bg-[#FAF9F3] p-4 text-center text-[11px] text-[#5C627A]">
              {liveLocation
                ? "Forecast unavailable."
                : "Enable My Location to view your local 5-day forecast."}
            </div>
          ) : (
            <div className="grid grid-cols-5 gap-1.5">
              {payload.forecast5d.map((day, idx) => {
                const active = idx === selectedDayIdx
                return (
                  <button
                    key={day.date || idx}
                    type="button"
                    onClick={() => setSelectedDayIdx(idx)}
                    className={`flex flex-col items-center rounded-xl border p-2 text-center cursor-pointer ${
                      active
                        ? "border-[#93C5FD] bg-[#EBF3FC]"
                        : "border-[#84A59D]/20 bg-[#FAF9F3]"
                    }`}
                  >
                    <span className="text-[10px] font-bold text-[#3D405B]">{day.dayLabel}</span>
                    <span className="text-[9px] text-[#5C627A] mb-1.5">{day.dateLabel}</span>
                    <WeatherGlyph intensity={day.intensity} size={18} />
                    <span className="mt-1.5 font-mono text-[10px] font-bold text-[#3D405B]">
                      {day.totalMm !== null ? `${day.totalMm} mm` : "N/A"}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* 9. 24-Hour Rainfall Trend */}
        <div className="rounded-2xl border border-[#84A59D]/25 bg-white/90 p-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5">
              <BarChart3 size={15} className="text-[#5B7A67]" />
              <h3 className="font-serif text-sm font-bold text-[#3D405B]">
                24-Hour Rainfall Trend
              </h3>
            </div>
            <div className="inline-flex rounded-full border border-[#84A59D]/25 bg-[#F4F1DE] p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => setTrendUnit("mm")}
                className={`rounded-full px-2 py-0.5 cursor-pointer ${
                  trendUnit === "mm" ? "bg-[#5B7A67] text-white" : "text-[#5C627A]"
                }`}
              >
                mm
              </button>
              <button
                type="button"
                onClick={() => setTrendUnit("mmh")}
                className={`rounded-full px-2 py-0.5 cursor-pointer ${
                  trendUnit === "mmh" ? "bg-[#5B7A67] text-white" : "text-[#5C627A]"
                }`}
              >
                mm/h
              </button>
            </div>
          </div>

          {hourly24h.length === 0 ? (
            <div className="py-5 text-center text-[11px] text-[#5C627A]">
              {liveLocation ? "24-hour history unavailable." : "Enable My Location to load 24h trend."}
            </div>
          ) : !hasAny24hRain ? (
            <div className="py-5 text-center text-[11px] font-medium text-[#5C627A] border-b border-[#84A59D]/30">
              No rainfall recorded in the last 24 hours
            </div>
          ) : (
            <>
              <div className="flex justify-end mb-1">
                <span className="rounded-full border border-[#84A59D]/25 bg-[#FAF9F3] px-2.5 py-0.5 text-[10px] font-bold text-[#3D405B]">
                  Peak: {peakHour.mm ?? 0} {trendUnit === "mm" ? "mm" : "mm/h"} at{" "}
                  {peakHour.hourLabel}
                </span>
              </div>
              <div className="flex items-end gap-0.5 h-20 pt-2">
                {hourly24h.map((h) => {
                  const val = h.mm ?? 0
                  const pct = val > 0 ? Math.max(8, (val / maxHourVal) * 100) : 0
                  return (
                    <div
                      key={h.unixTime}
                      className="flex-1 flex items-end h-full"
                      title={`${h.hourLabel}: ${h.mm !== null ? `${h.mm} mm` : "N/A"}`}
                    >
                      {val > 0 ? (
                        <div
                          className="w-full rounded-t-xs bg-[#4CA6E5]"
                          style={{ height: `${pct}%` }}
                        />
                      ) : (
                        <div className="w-full h-[2px] bg-[#CBD5E1]" />
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          )}
          <div className="mt-1 flex justify-between text-[9px] text-[#5C627A]">
            <span>{hourly24h[0]?.hourLabel ?? "24h ago"}</span>
            <span>{hourly24h[12]?.hourLabel ?? "12h ago"}</span>
            <span>{hourly24h[hourly24h.length - 1]?.hourLabel ?? "Now"}</span>
          </div>
        </div>

        {/* 10. Independent 5-Year Monsoon Archive */}
        <div className="rounded-2xl border border-[#84A59D]/25 bg-white/90 p-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-1.5">
              <Database size={15} className="text-[#5B7A67]" />
              <h3 className="font-serif text-sm font-bold text-[#3D405B]">
                5-Year Monsoon Archive
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setFocusedYear(null)
                setArchiveOpen(true)
              }}
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#5B7A67] cursor-pointer"
            >
              <span>View Archive</span>
              <ArrowRight size={11} />
            </button>
          </div>
          <p className="text-[10px] text-[#5C627A] mb-2 truncate">
            {historical.loading
              ? "Loading 2021–2025 archive…"
              : historical.archive?.matchedScopeLabel ?? "Select State & City"}
          </p>

          {/* Archive-only State & City Selectors */}
          <div className="grid grid-cols-2 gap-2 mb-2.5">
            <select
              value={historical.selectedState ?? ""}
              onChange={(e) => {
                if (e.target.value) onSelectHistState(e.target.value)
              }}
              aria-label="Select archive state"
              className="w-full rounded-lg border border-[#84A59D]/30 bg-[#FAF9F3] px-2 py-1.5 text-[11px] font-semibold text-[#3D405B]"
            >
              <option value="" disabled>
                Select State
              </option>
              {historical.states.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={historical.selectedCityId ?? ""}
              onChange={(e) => {
                if (e.target.value) onSelectHistCity(e.target.value)
              }}
              aria-label="Select archive city"
              className="w-full rounded-lg border border-[#84A59D]/30 bg-[#FAF9F3] px-2 py-1.5 text-[11px] font-semibold text-[#3D405B]"
            >
              {historical.cities.length === 0 ? (
                <option value="">No cities</option>
              ) : (
                historical.cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex items-end gap-2.5 h-24 pt-4">
            {archiveYears.map((y, idx) => {
              const val = y.monsoonMm ?? 0
              const pct =
                y.monsoonMm !== null && val > 0 ? Math.max(15, (val / maxArchiveVal) * 100) : 0
              const barColor =
                idx === 3 ? "bg-[#60A5FA]" : idx === 4 ? "bg-[#74A586]" : "bg-[#93C5FD]"
              return (
                <button
                  key={y.year}
                  type="button"
                  onClick={() => {
                    setFocusedYear(y.year)
                    setArchiveOpen(true)
                  }}
                  className="flex-1 flex flex-col items-center gap-1 h-full justify-end cursor-pointer"
                >
                  <span className="font-mono text-[9px] font-bold text-[#3D405B]">
                    {y.monsoonMm !== null
                      ? `${Math.round(y.monsoonMm).toLocaleString("en-IN")} mm`
                      : "N/A"}
                  </span>
                  <div className="w-full flex-1 flex items-end">
                    {pct > 0 ? (
                      <div
                        className={`w-full rounded-t-md ${barColor}`}
                        style={{ height: `${pct}%` }}
                      />
                    ) : (
                      <div className="w-full h-[2px] bg-[#CBD5E1]" />
                    )}
                  </div>
                  <span className="text-[10px] font-semibold text-[#5C627A]">{y.year}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* 11. Recommendations */}
        <div
          ref={insightsSectionRef}
          className="rounded-2xl border border-[#84A59D]/25 bg-white/90 p-3 shadow-2xs"
        >
          <div className="flex items-center gap-1.5 mb-2.5">
            <Shield size={15} className="text-[#5B7A67]" />
            <h3 className="font-serif text-sm font-bold text-[#3D405B]">
              Recommendations for You
            </h3>
          </div>

          {!payload ? (
            <div className="rounded-xl border border-[#84A59D]/20 bg-[#FAF9F3] p-3 text-[11px] text-[#5C627A]">
              Enable My Location to receive local rainfall guidance.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {payload.recommendations.map((rec) => {
                const Icon =
                  rec.category === "umbrella"
                    ? Umbrella
                    : rec.category === "drainage"
                    ? Car
                    : rec.category === "commute"
                    ? Bell
                    : CloudRain
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => setActiveRec(rec)}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#84A59D]/20 bg-[#FAF9F3] p-2.5 text-left cursor-pointer hover:bg-[#F2E9E4]/60"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <Icon size={15} className="mt-0.5 shrink-0 text-[#5B7A67]" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#3D405B] truncate">
                          {rec.shortMobileTitle}
                        </div>
                        <div className="text-[9px] text-[#5C627A] line-clamp-2 leading-tight mt-0.5">
                          {rec.shortMobileSummary}
                        </div>
                      </div>
                    </div>
                    <ChevronRight size={13} className="shrink-0 text-[#5C627A]" />
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* 12. Existing Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-[9950] flex items-center justify-around border-t border-[#84A59D]/25 bg-[#FAF9F3]/95 px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur-md">
        <button
          type="button"
          onClick={() => onNavigateTab?.("analytics")}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[#5C627A] cursor-pointer"
        >
          <Home size={18} />
          <span className="text-[10px] font-medium">Home</span>
        </button>

        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="flex flex-col items-center gap-0.5 rounded-xl bg-[#5B7A67] px-3 py-1 text-white shadow-2xs cursor-pointer"
        >
          <CloudRain size={18} />
          <span className="text-[10px] font-semibold">MonsoonWatch</span>
        </button>

        <button
          type="button"
          onClick={() => setForecastOpen(true)}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[#5C627A] cursor-pointer"
        >
          <Sun size={18} />
          <span className="text-[10px] font-medium">Forecast</span>
        </button>

        <button
          type="button"
          onClick={scrollToInsights}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[#5C627A] cursor-pointer"
        >
          <BarChart3 size={18} />
          <span className="text-[10px] font-medium">Insights</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenMobileMenu?.()}
          className="flex flex-col items-center gap-0.5 px-2 py-1 text-[#5C627A] cursor-pointer"
        >
          <MoreHorizontal size={18} />
          <span className="text-[10px] font-medium">More</span>
        </button>
      </nav>

      {/* Location Accuracy & Source Bottom/Modal Sheet */}
      <ModalShell
        open={locationInfoOpen}
        onClose={() => setLocationInfoOpen(false)}
        title="My Current Location"
        subtitle={statusLabel}
      >
        <div className="space-y-3 text-xs text-[#3D405B]">
          <div className="rounded-xl border border-[#84A59D]/25 bg-white p-3.5 space-y-1.5">
            <div className="font-bold text-sm text-[#3D405B]">{placeLabel}</div>
            <div className="text-[#5C627A]">
              Device Accuracy: <strong className="text-[#3D405B]">{accuracyLabel}</strong>
            </div>
            <div className="text-[#5C627A]">
              Tracking:{" "}
              <strong className="text-[#3D405B]">
                {isTracking ? "Active while viewing MonsoonWatch" : "Paused / Off"}
              </strong>
            </div>
            <div className="text-[#5C627A]">
              Weather Source:{" "}
              <strong className="text-[#3D405B]">Open-Meteo NWP Model (~9–25 km grid)</strong>
            </div>
          </div>

          <p className="text-[11px] text-[#5C627A] leading-relaxed">
            GPS accuracy measures device positioning precision. Meteorological model values
            represent a wider grid cell rather than street-level rain gauges.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                onRefreshLocation()
                setLocationInfoOpen(false)
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B7A67] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>{liveLocation ? "Refresh Location" : "Enable My Location"}</span>
            </button>
            {isTracking && (
              <button
                type="button"
                onClick={() => {
                  onStopTracking()
                  setLocationInfoOpen(false)
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#84A59D]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#3D405B] cursor-pointer"
              >
                <PauseCircle size={13} />
                <span>Stop Tracking</span>
              </button>
            )}
          </div>
        </div>
      </ModalShell>

      {/* Today's Rainfall & Humidity Detail Modal (accessible from mobile KPIs) */}
      <ModalShell
        open={todayDetailOpen}
        onClose={() => setTodayDetailOpen(false)}
        title="Local Rainfall & Humidity Details"
        subtitle={placeLabel}
      >
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl border border-[#84A59D]/25 bg-white p-3.5">
            <div className="text-[#5C627A]">Today&apos;s Rainfall</div>
            <div className="font-mono text-lg font-bold text-[#1D4ED8] mt-1">
              {payload?.kpis.todayAccumMm !== null && payload?.kpis.todayAccumMm !== undefined
                ? `${payload.kpis.todayAccumMm.toFixed(1)} mm`
                : "N/A"}
            </div>
            <div className="text-[10px] text-[#5C627A] mt-0.5">Local midnight to now</div>
          </div>
          <div className="rounded-xl border border-[#84A59D]/25 bg-white p-3.5">
            <div className="text-[#5C627A]">Relative Humidity</div>
            <div className="font-mono text-lg font-bold text-[#2F5B48] mt-1">
              {payload?.kpis.humidityAvgPct !== null && payload?.kpis.humidityAvgPct !== undefined
                ? `${payload.kpis.humidityAvgPct}%`
                : "N/A"}
            </div>
            <div className="text-[10px] text-[#5C627A] mt-0.5">Current surface reading</div>
          </div>
        </div>
      </ModalShell>

      <ForecastDetailModal
        open={forecastOpen}
        onClose={() => setForecastOpen(false)}
        forecast7d={payload?.forecast7d ?? []}
        scopeLabel={placeLabel}
      />
      <FloodWatchModal
        open={floodOpen}
        onClose={() => setFloodOpen(false)}
        payload={payload}
      />
      <ArchiveDetailModal
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        archive={historical.archive}
        focusedYear={focusedYear}
      />
      <RecommendationDetailModal
        item={activeRec}
        onClose={() => setActiveRec(null)}
      />
      <FullscreenMapModal
        open={mapFullscreenOpen}
        onClose={() => setMapFullscreenOpen(false)}
        payload={payload}
        selectedPointId={payload?.selectedLocalityId ?? payload?.selectedCityId ?? null}
        userLocation={
          liveLocation
            ? {
                lat: liveLocation.latitude,
                lon: liveLocation.longitude,
                accuracyMeters: liveLocation.accuracyMeters,
                label: liveLocation.displayName,
              }
            : null
        }
      />
    </div>
  )
}
