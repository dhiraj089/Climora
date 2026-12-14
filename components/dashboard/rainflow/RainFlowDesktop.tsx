"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Car,
  CloudRain,
  CloudSun,
  Crosshair,
  Database,
  Download,
  Droplets,
  GitCompareArrows,
  Info,
  MapPin,
  Maximize2,
  PauseCircle,
  RefreshCw,
  Share2,
  Umbrella,
  Waves,
} from "lucide-react"
import {
  formatLocationAccuracy,
  type DeviceLocationFix,
  type LiveLocationStatus,
} from "@/lib/environment/geolocation-client"
import type {
  RainfallOverviewPayload,
  RainfallRecommendation,
} from "@/lib/environment/rainfall"
import type { HistoricalArchiveState } from "../rainfall-tab-content"
import { RainFlowMap } from "./RainFlowMap"
import {
  ArchiveDetailModal,
  CompareLocationsModal,
  FloodWatchModal,
  ForecastDetailModal,
  FullscreenMapModal,
  IntensityBadge,
  RecommendationDetailModal,
  WeatherGlyph,
} from "./RainFlowModals"

interface RainFlowDesktopProps {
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
  onRefreshWeather: () => void
  historical: HistoricalArchiveState
  onSelectHistState: (state: string) => void
  onSelectHistCity: (cityId: string) => void
}

function getStatusBadge(status: LiveLocationStatus): {
  label: string
  classes: string
  dot: string
} {
  switch (status) {
    case "active":
      return {
        label: "Location Active",
        classes: "border-[#B9D3C2] bg-[#E5EFE7] text-[#2F5B48]",
        dot: "bg-[#439A67]",
      }
    case "locating":
      return {
        label: "Locating",
        classes: "border-[#BFDBFE] bg-[#EBF3FC] text-[#1D4ED8]",
        dot: "bg-[#3B82F6]",
      }
    case "approximate":
      return {
        label: "Approximate Location",
        classes: "border-[#FDE68A] bg-[#FEF3C7] text-[#B45309]",
        dot: "bg-[#D97706]",
      }
    case "permission_denied":
      return {
        label: "Permission Denied",
        classes: "border-[#FCA5A5] bg-[#FEE2E2] text-[#B91C1C]",
        dot: "bg-[#DC2626]",
      }
    case "refresh_required":
      return {
        label: "Location Refresh Required",
        classes: "border-[#FDBA74] bg-[#FFEDD5] text-[#C2410C]",
        dot: "bg-[#EA580C]",
      }
    case "unavailable":
      return {
        label: "Location Unavailable",
        classes: "border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]",
        dot: "bg-[#64748B]",
      }
    default:
      return {
        label: "Location Required",
        classes: "border-[#BFDBFE] bg-[#EBF3FC] text-[#1D4ED8]",
        dot: "bg-[#3B82F6]",
      }
  }
}

export function RainFlowDesktop({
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
  onRefreshWeather,
  historical,
  onSelectHistState,
  onSelectHistCity,
}: RainFlowDesktopProps) {
  const [trendMode, setTrendMode] = useState<"mm" | "intensity">("mm")
  const [archiveMetric, setArchiveMetric] = useState<
    "monsoon" | "annual" | "peak" | "rainyDays"
  >("monsoon")
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(0)
  const [elapsedSec, setElapsedSec] = useState<number>(0)

  const [compareOpen, setCompareOpen] = useState(false)
  const [forecastOpen, setForecastOpen] = useState(false)
  const [floodOpen, setFloodOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [focusedYear, setFocusedYear] = useState<number | null>(null)
  const [mapFullscreenOpen, setMapFullscreenOpen] = useState(false)
  const [activeRec, setActiveRec] = useState<RainfallRecommendation | null>(null)
  const [accuracyTooltipOpen, setAccuracyTooltipOpen] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(null), 3200)
  }

  // Local 1-second elapsed-time clock without network requests
  useEffect(() => {
    if (!payload?.lastUpdatedIso) {
      setElapsedSec(0)
      return
    }
    const updateElapsed = () => {
      const diff = Math.max(
        0,
        Math.floor((Date.now() - new Date(payload.lastUpdatedIso).getTime()) / 1000)
      )
      setElapsedSec(diff)
    }
    updateElapsed()
    const id = setInterval(updateElapsed, 1000)
    return () => clearInterval(id)
  }, [payload?.lastUpdatedIso])

  const elapsedLabel = useMemo(() => {
    if (!payload?.lastUpdatedIso) return "Refresh Weather"
    if (elapsedSec < 60) return `Updated ${elapsedSec}s ago`
    const mins = Math.floor(elapsedSec / 60)
    const secs = elapsedSec % 60
    return `Updated ${mins}m ${secs}s ago`
  }, [elapsedSec, payload?.lastUpdatedIso])

  const locationDisplayName = liveLocation?.displayName || "Location not active"
  const statusBadge = getStatusBadge(locationStatus)
  const accuracyLabel = liveLocation
    ? formatLocationAccuracy(liveLocation.accuracyMeters)
    : "Accuracy: —"

  const handleShare = async () => {
    const placeLabel = liveLocation?.displayName || "My Location"
    const rateTxt =
      payload?.kpis.currentRainMmH !== null && payload?.kpis.currentRainMmH !== undefined
        ? `${payload.kpis.currentRainMmH} mm/h`
        : "N/A"
    const weekTxt =
      payload?.kpis.weeklyAvgMm !== null && payload?.kpis.weeklyAvgMm !== undefined
        ? `${payload.kpis.weeklyAvgMm} mm`
        : "N/A"
    // Do not include precise GPS coordinates in shared message
    const shareText = `Climora RainFlow (${placeLabel}): Live ${rateTxt}, Rolling 7d ${weekTxt}, Flood Watch: ${payload?.kpis.floodWatch.level ?? "Not Assessed"}. Source: Open-Meteo.`
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: `Climora RainFlow · ${placeLabel}`,
          text: shareText,
        })
        return
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareText)
        showToast("Local RainFlow summary copied to clipboard (coordinates omitted).")
      }
    } catch {
      showToast("Share cancelled or clipboard unavailable.")
    }
  }

  const handleDownload = () => {
    const placeLabel = liveLocation?.displayName || "Current Location"
    const liveRow = payload?.mapPoints[0]
    const archiveYears = historical.archive?.years ?? []

    const lines: string[] = []
    lines.push("Section,Location,Period_Or_Time,Rainfall_mm,Rate_mm_h,Humidity_pct,Source")
    if (liveRow) {
      lines.push(
        [
          '"Live Weather"',
          `"${placeLabel}"`,
          `"${payload?.lastUpdatedIst ?? "Now"}"`,
          liveRow.todayAccumMm ?? "N/A",
          liveRow.currentMmH ?? "N/A",
          liveRow.humidityPct ?? "N/A",
          '"Open-Meteo NWP Model"',
        ].join(",")
      )
    }
    for (const y of archiveYears) {
      lines.push(
        [
          '"5-Year Monsoon Archive"',
          `"${historical.selectedCityName ?? historical.selectedState ?? "Archive"}"`,
          `"${y.year} (Jun-Sep)"`,
          y.monsoonMm ?? "N/A",
          '"N/A"',
          '"N/A"',
          `"${historical.archive?.isSynthetic ? "Climora Synthetic Archive" : "Open-Meteo ERA5 Reanalysis"}"`,
        ].join(",")
      )
    }

    const csv = lines.join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `climora-rainflow-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    showToast("Downloaded RainFlow live & archive CSV report.")
  }

  // Preceding 24 completed hours grouped into 8 three-hour buckets
  const chart24hBuckets = useMemo(() => {
    const hours = payload?.hourly24h ?? []
    if (hours.length === 0) return []
    const buckets: Array<{ label: string; value: number | null }> = []
    for (let i = 0; i < hours.length; i += 3) {
      const slice = hours.slice(i, i + 3)
      const valid = slice.map((s) => s.mm).filter((v): v is number => v !== null)
      const val =
        valid.length === 0
          ? null
          : trendMode === "mm"
          ? Math.round(valid.reduce((s, x) => s + x, 0) * 10) / 10
          : Math.round((valid.reduce((s, x) => s + x, 0) / valid.length) * 10) / 10
      buckets.push({
        label: slice[0]?.hourLabel ?? "",
        value: val,
      })
    }
    return buckets
  }, [payload?.hourly24h, trendMode])

  const total24hMm = useMemo(() => {
    const hours = payload?.hourly24h ?? []
    const valid = hours.map((h) => h.mm).filter((v): v is number => v !== null)
    if (valid.length === 0) return null
    return Math.round(valid.reduce((s, h) => s + h, 0) * 10) / 10
  }, [payload?.hourly24h])

  const hasAny24hRain = useMemo(
    () => chart24hBuckets.some((b) => (b.value ?? 0) > 0),
    [chart24hBuckets]
  )

  const max24hVal = Math.max(...chart24hBuckets.map((b) => b.value ?? 0), 1)

  const archiveYears = historical.archive?.years ?? []
  const maxArchiveVal = Math.max(
    ...archiveYears.map((y) => {
      if (archiveMetric === "monsoon") return y.monsoonMm ?? 0
      if (archiveMetric === "annual") return y.annualMm ?? 0
      if (archiveMetric === "rainyDays") return y.rainyDaysCount ?? 0
      return y.peakMonthMm ?? 0
    }),
    10
  )

  const floodLevel = payload?.kpis.floodWatch.level ?? "Not Assessed"
  const floodBadgeStyle =
    floodLevel === "Severe"
      ? "bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]"
      : floodLevel === "High"
      ? "bg-[#FFEDD5] text-[#C2410C] border-[#FDBA74]"
      : floodLevel === "Moderate"
      ? "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]"
      : "bg-[#F1F5F9] text-[#64748B] border-[#CBD5E1]"

  const scopeSuffix = liveLocation ? `(${liveLocation.city || liveLocation.displayName})` : "(Location Required)"

  return (
    <div className="space-y-4">
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-[10050] rounded-xl bg-[#3D405B] px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toastMsg}
        </div>
      )}

      {/* 1. Hero Section */}
      <section className="relative overflow-hidden rounded-2xl border border-[#84A59D]/25 bg-[#FAF9F3] px-6 py-5 shadow-xs">
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-[55%] bg-cover bg-center opacity-85"
          style={{ backgroundImage: "url('/assets/rainflow/monsoon-hero.jpg')" }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FAF9F3] via-[#FAF9F3]/90 to-transparent" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#BFDBFE] bg-[#EBF3FC] text-[#2563EB] shadow-2xs">
              <CloudRain size={26} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-serif text-2xl font-bold tracking-tight text-[#3D405B]">
                  Live RainFlow
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9D3C2] bg-[#E5EFE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#2F5B48]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#439A67]" />
                  {payload?.serviceLabel ?? "Location-First"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFocusedYear(null)
                    setArchiveOpen(true)
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EBF3FC] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors cursor-pointer"
                >
                  <Database size={11} />
                  <span>5-Year Archive</span>
                </button>
              </div>
              <p className="mt-1 text-xs text-[#5C627A]">
                Real-time rainfall monitoring &amp; forecast for your current location · Auto-refreshes every 5 minutes
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefreshWeather}
            disabled={refreshing || locationStatus === "locating"}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#84A59D]/30 bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#3D405B] shadow-2xs hover:bg-white transition-colors cursor-pointer disabled:opacity-60"
            title={payload ? `Last fetched at ${payload.lastUpdatedIst}` : "Refresh live weather"}
          >
            <RefreshCw
              size={13}
              className={refreshing ? "animate-spin text-[#3B82F6]" : "text-[#5B7A67]"}
            />
            <span>{refreshing ? "Updating…" : elapsedLabel}</span>
          </button>
        </div>
      </section>

      {/* 2. Top KPI Cards Row (6 Cards) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {/* KPI 1: Current Rain */}
        <div className="rounded-2xl border border-[#84A59D]/25 bg-white/85 p-3.5 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EBF3FC] text-[#2563EB]">
              <Droplets size={14} />
            </span>
            <div className="leading-tight min-w-0">
              <div className="text-[11px] font-semibold text-[#3D405B]">Current Rain</div>
              <div className="text-[10px] text-[#5C627A] truncate">{scopeSuffix}</div>
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline gap-1">
            <span className="font-mono text-2xl font-bold text-[#3D405B] tabular-nums">
              {loading
                ? "—"
                : payload?.kpis.currentRainMmH !== null && payload?.kpis.currentRainMmH !== undefined
                ? payload.kpis.currentRainMmH.toFixed(1)
                : "N/A"}
            </span>
            {payload?.kpis.currentRainMmH !== null && payload?.kpis.currentRainMmH !== undefined && (
              <span className="text-xs font-semibold text-[#5C627A]">mm/h</span>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
            {payload?.kpis.currentRainMmH === 0 ? (
              <span className="text-[#5C627A]">0.0 mm/h — No Rain</span>
            ) : payload?.kpis.deltaVsLastHourMmH !== null && payload?.kpis.deltaVsLastHourMmH !== undefined ? (
              <>
                <span
                  className={`font-semibold ${
                    payload.kpis.deltaVsLastHourMmH >= 0 ? "text-[#2F5B48]" : "text-[#C2410C]"
                  }`}
                >
                  {payload.kpis.deltaVsLastHourMmH >= 0 ? "+" : ""}
                  {payload.kpis.deltaVsLastHourMmH} mm/h
                </span>
                <span className="text-[#5C627A]">vs. last hour</span>
              </>
            ) : (
              <span className="text-[#5C627A]">
                {liveLocation ? "Data Unavailable" : "Enable location"}
              </span>
            )}
          </div>
        </div>

        {/* KPI 2: Today's Rainfall (Local midnight to now) */}
        <div className="rounded-2xl border border-[#84A59D]/25 bg-white/85 p-3.5 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EBF3FC] text-[#2563EB]">
              <MapPin size={14} />
            </span>
            <div className="leading-tight min-w-0">
              <div className="text-[11px] font-semibold text-[#3D405B]">Today&apos;s Rainfall</div>
              <div className="text-[10px] text-[#5C627A] truncate">Midnight to now</div>
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline gap-1">
            <span className="font-mono text-2xl font-bold text-[#3D405B] tabular-nums">
              {loading
                ? "—"
                : payload?.kpis.todayAccumMm !== null && payload?.kpis.todayAccumMm !== undefined
                ? payload.kpis.todayAccumMm.toFixed(1)
                : "N/A"}
            </span>
            {payload?.kpis.todayAccumMm !== null && payload?.kpis.todayAccumMm !== undefined && (
              <span className="text-xs font-semibold text-[#5C627A]">mm</span>
            )}
          </div>
          <div className="mt-1.5 text-[10px] text-[#5C627A]">
            {payload?.kpis.todayAccumMm === 0
              ? "No rainfall recorded today"
              : payload?.kpis.todayAccumMm !== null && payload?.kpis.todayAccumMm !== undefined
              ? "Completed intervals today"
              : liveLocation
              ? "N/A — Data Unavailable"
              : "Awaiting location"}
          </div>
        </div>

        {/* KPI 3: Weekly Accumulation */}
        <div className="rounded-2xl border border-[#84A59D]/25 bg-white/85 p-3.5 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E5EFE7] text-[#2F5B48]">
              <CalendarDays size={14} />
            </span>
            <div className="leading-tight min-w-0">
              <div className="text-[11px] font-semibold text-[#3D405B]">Weekly Accumulation</div>
              <div className="text-[10px] text-[#5C627A] truncate">
                {payload?.kpis.weeklyPartialCoverage ? "Partial 7d Coverage" : "Preceding 7d"}
              </div>
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline gap-1">
            <span className="font-mono text-2xl font-bold text-[#3D405B] tabular-nums">
              {payload?.kpis.weeklyAvgMm !== null && payload?.kpis.weeklyAvgMm !== undefined
                ? payload.kpis.weeklyAvgMm
                : "N/A"}
            </span>
            {payload?.kpis.weeklyAvgMm !== null && payload?.kpis.weeklyAvgMm !== undefined && (
              <span className="text-xs font-semibold text-[#5C627A]">mm</span>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
            {payload?.kpis.weeklyDeltaPct !== null && payload?.kpis.weeklyDeltaPct !== undefined ? (
              <>
                <span
                  className={`font-semibold ${
                    payload.kpis.weeklyDeltaPct >= 0 ? "text-[#2F5B48]" : "text-[#C2410C]"
                  }`}
                >
                  {payload.kpis.weeklyDeltaPct >= 0 ? "↑ +" : "↓ "}
                  {payload.kpis.weeklyDeltaPct}%
                </span>
                <span className="text-[#5C627A]">vs. prev 7d</span>
              </>
            ) : payload?.kpis.weeklyDeltaMm !== null && payload?.kpis.weeklyDeltaMm !== undefined ? (
              <span className="text-[#5C627A]">
                {payload.kpis.weeklyDeltaMm >= 0 ? "+" : ""}
                {payload.kpis.weeklyDeltaMm} mm vs. prev 7d
              </span>
            ) : (
              <span className="text-[#5C627A]">
                {liveLocation ? "Comparison unavailable" : "Awaiting location"}
              </span>
            )}
          </div>
        </div>

        {/* KPI 4: Rain Probability */}
        <div className="rounded-2xl border border-[#84A59D]/25 bg-white/85 p-3.5 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E5EFE7] text-[#5B7A67]">
              <CloudSun size={14} />
            </span>
            <div className="leading-tight min-w-0">
              <div className="text-[11px] font-semibold text-[#3D405B]">Rain Probability</div>
              <div className="text-[10px] text-[#5C627A] truncate">
                {payload?.kpis.rainProbabilityPeriod ?? "Next 3 hours"}
              </div>
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline gap-0.5">
            <span className="font-mono text-2xl font-bold text-[#3D405B] tabular-nums">
              {loading
                ? "—"
                : payload?.kpis.rainProbabilityPct !== null &&
                  payload?.kpis.rainProbabilityPct !== undefined
                ? payload.kpis.rainProbabilityPct
                : "N/A"}
            </span>
            {payload?.kpis.rainProbabilityPct !== null &&
              payload?.kpis.rainProbabilityPct !== undefined && (
                <span className="text-sm font-semibold text-[#5C627A]">%</span>
              )}
          </div>
          <div className="mt-1.5 text-[10px] text-[#5C627A]">
            {payload?.kpis.rainProbabilityPct !== null &&
            payload?.kpis.rainProbabilityPct !== undefined
              ? "Open-Meteo precipitation chance"
              : liveLocation
              ? "Forecast probability N/A"
              : "Awaiting location"}
          </div>
        </div>

        {/* KPI 5: Flood Watch Level */}
        <div className="rounded-2xl border border-[#84A59D]/25 bg-white/85 p-3.5 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FEF3C7] text-[#D97706]">
              <AlertTriangle size={14} />
            </span>
            <div className="text-[11px] font-semibold text-[#3D405B]">Flood Watch Level</div>
          </div>
          <div className="mt-2.5">
            <span
              className={`inline-flex items-center rounded-lg border px-3 py-0.5 text-xs font-bold ${floodBadgeStyle}`}
            >
              {floodLevel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setFloodOpen(true)}
            className="mt-2 inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#5C627A] hover:text-[#3D405B] cursor-pointer text-left"
          >
            <span className="truncate">
              {payload?.kpis.floodWatch.label ?? "Not assessed"}
            </span>
          </button>
        </div>

        {/* KPI 6: Humidity */}
        <div className="rounded-2xl border border-[#84A59D]/25 bg-white/85 p-3.5 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EBF3FC] text-[#2563EB]">
              <Droplets size={14} />
            </span>
            <div className="leading-tight min-w-0">
              <div className="text-[11px] font-semibold text-[#3D405B]">Humidity</div>
              <div className="text-[10px] text-[#5C627A] truncate">{scopeSuffix}</div>
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline gap-0.5">
            <span className="font-mono text-2xl font-bold text-[#3D405B] tabular-nums">
              {payload?.kpis.humidityAvgPct !== null && payload?.kpis.humidityAvgPct !== undefined
                ? payload.kpis.humidityAvgPct
                : "N/A"}
            </span>
            {payload?.kpis.humidityAvgPct !== null && payload?.kpis.humidityAvgPct !== undefined && (
              <span className="text-sm font-semibold text-[#5C627A]">%</span>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
            {payload?.kpis.humidityDeltaPct !== null && payload?.kpis.humidityDeltaPct !== undefined ? (
              <>
                <span
                  className={`font-semibold ${
                    payload.kpis.humidityDeltaPct >= 0 ? "text-[#2F5B48]" : "text-[#C2410C]"
                  }`}
                >
                  {payload.kpis.humidityDeltaPct >= 0 ? "↑ +" : "↓ "}
                  {payload.kpis.humidityDeltaPct}%
                </span>
                <span className="text-[#5C627A]">vs. 24h ago</span>
              </>
            ) : (
              <span className="text-[#5C627A]">
                {liveLocation ? "24h comparison N/A" : "Awaiting location"}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* 3. Live Location Bar (Replaces National/State/City/Locality/Search Filter Row) */}
      <section className="relative flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#84A59D]/25 bg-white/85 px-4 py-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#B9D3C2] bg-[#E5EFE7]/80 px-2.5 py-1 text-xs font-bold text-[#2F5B48]">
            <MapPin size={13} className="text-[#439A67] shrink-0" />
            <span>My Current Location</span>
          </div>

          <span className="text-sm font-bold text-[#3D405B] truncate max-w-[280px]">
            {locationDisplayName}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge.classes}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusBadge.dot}`} />
            {statusBadge.label}
          </span>

          <div className="relative">
            <button
              type="button"
              onClick={() => setAccuracyTooltipOpen((o) => !o)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#84A59D]/25 bg-[#FAF9F3] px-2.5 py-1 text-[11px] font-medium text-[#5C627A] hover:text-[#3D405B] cursor-pointer"
              title="View GPS accuracy and weather model resolution details"
            >
              <span>{accuracyLabel}</span>
              <Info size={11} />
            </button>

            {accuracyTooltipOpen && (
              <div className="absolute left-0 top-9 z-[10010] w-72 rounded-xl border border-[#84A59D]/30 bg-[#FAF9F3] p-3 text-[11px] text-[#3D405B] shadow-xl">
                <div className="font-bold text-[#3D405B] mb-1">
                  Location &amp; Weather Model Resolution
                </div>
                <p className="text-[#5C627A] leading-relaxed">
                  {liveLocation
                    ? `Device reported ${formatLocationAccuracy(
                        liveLocation.accuracyMeters
                      )} via Browser Geolocation.`
                    : "Device location is not active yet."}
                </p>
                <p className="mt-1.5 text-[#5C627A] leading-relaxed">
                  Open-Meteo weather values represent a meteorological NWP grid (~9–25 km), not
                  street-level rain gauges.
                </p>
                <button
                  type="button"
                  onClick={() => setAccuracyTooltipOpen(false)}
                  className="mt-2 text-[10px] font-bold text-[#5B7A67] cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>

          {!liveLocation ? (
            <button
              type="button"
              onClick={onEnableLocation}
              disabled={locationStatus === "locating"}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B7A67] px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:opacity-95 cursor-pointer disabled:opacity-60"
            >
              <Crosshair
                size={13}
                className={locationStatus === "locating" ? "animate-spin" : ""}
              />
              <span>
                {locationStatus === "locating"
                  ? "Locating…"
                  : locationStatus === "permission_denied" ||
                    locationStatus === "unavailable" ||
                    locationStatus === "refresh_required"
                  ? "Retry Location"
                  : "Enable My Location"}
              </span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={onRefreshLocation}
                disabled={locationStatus === "locating"}
                className="inline-flex items-center gap-1 rounded-xl border border-[#84A59D]/30 bg-[#FAF9F3] px-2.5 py-1.5 text-xs font-semibold text-[#2F5B48] hover:bg-[#E5EFE7] cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  size={12}
                  className={locationStatus === "locating" ? "animate-spin" : ""}
                />
                <span>Refresh Location</span>
              </button>
              {isTracking && (
                <button
                  type="button"
                  onClick={onStopTracking}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#84A59D]/30 bg-[#FAF9F3] px-2.5 py-1.5 text-xs font-semibold text-[#5C627A] hover:bg-[#F2E9E4] cursor-pointer"
                  title="Stop active GPS tracking"
                >
                  <PauseCircle size={12} />
                  <span>Stop Tracking</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#84A59D]/30 bg-[#FAF9F3] px-3 py-1.5 text-xs font-semibold text-[#3D405B] hover:bg-[#F2E9E4] transition-colors cursor-pointer"
          >
            <GitCompareArrows size={13} />
            <span>Compare</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#84A59D]/30 bg-[#FAF9F3] px-3 py-1.5 text-xs font-semibold text-[#3D405B] hover:bg-[#F2E9E4] transition-colors cursor-pointer"
          >
            <Share2 size={13} />
            <span>Share</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#84A59D]/30 bg-[#FAF9F3] px-3 py-1.5 text-xs font-semibold text-[#3D405B] hover:bg-[#F2E9E4] transition-colors cursor-pointer"
          >
            <Download size={13} />
            <span>Download</span>
          </button>
        </div>

        {(!liveLocation || locationError || weatherError) && (
          <div className="w-full flex flex-wrap items-center justify-between gap-2 border-t border-[#84A59D]/15 pt-2 text-[11px] text-[#5C627A]">
            <span>
              {locationError ||
                weatherError ||
                "Allow location access to receive rainfall updates and weather forecasts for your area."}
            </span>
          </div>
        )}
      </section>

      {/* 4. Main Content Area (Left Live Map, Right 3 Stacked Cards) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Live Location Rainfall Map */}
        <div className="lg:col-span-6 rounded-2xl border border-[#84A59D]/25 bg-white/85 p-4 shadow-2xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EBF3FC] text-[#2563EB]">
                <CloudRain size={17} />
              </span>
              <div>
                <h2 className="font-serif text-base font-bold text-[#3D405B]">
                  {liveLocation ? liveLocation.displayName : "Your Location"} · Live Rainfall Map
                </h2>
                <p className="text-[11px] text-[#5C627A]">
                  {liveLocation
                    ? `Point-based Open-Meteo estimate · Accuracy ${accuracyLabel}`
                    : "Enable location access to center map on your coordinates"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {payload && (
                <>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#B9D3C2] bg-[#E5EFE7] px-2 py-0.5 text-[10px] font-semibold text-[#2F5B48]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#439A67]" />
                    Live
                  </span>
                  <span className="text-[11px] text-[#5C627A]">
                    Updated {payload.lastUpdatedIst}
                  </span>
                </>
              )}
              <button
                type="button"
                onClick={() => setMapFullscreenOpen(true)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#84A59D]/25 bg-[#FAF9F3] text-[#3D405B] hover:bg-[#F2E9E4] cursor-pointer"
                title="Fullscreen map"
              >
                <Maximize2 size={13} />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-[480px]">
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
              onOpenFullscreen={() => setMapFullscreenOpen(true)}
              heightClass="h-full min-h-[480px]"
            />
          </div>
        </div>

        {/* Right: 3 Stacked Cards */}
        <div className="lg:col-span-6 flex flex-col gap-4">
          {/* Card 1: Next 5 Days Rainfall Forecast */}
          <div className="rounded-2xl border border-[#84A59D]/25 bg-white/85 p-4 shadow-2xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EBF3FC] text-[#2563EB]">
                  <CalendarDays size={16} />
                </span>
                <div>
                  <h3 className="font-serif text-sm font-bold text-[#3D405B]">
                    Next 5 Days Rainfall Forecast
                  </h3>
                  <p className="text-[11px] text-[#5C627A]">{locationDisplayName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForecastOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-[#84A59D]/30 bg-[#FAF9F3] px-2.5 py-1 text-[11px] font-semibold text-[#3D405B] hover:bg-[#F2E9E4] cursor-pointer"
              >
                <span>View Details</span>
                <ArrowRight size={12} />
              </button>
            </div>

            {!payload || payload.forecast5d.length === 0 ? (
              <div className="rounded-xl border border-[#84A59D]/20 bg-[#FAF9F3] p-6 text-center text-xs text-[#5C627A]">
                {liveLocation
                  ? "Forecast data unavailable for this location."
                  : "Enable My Location to load your local 5-day rainfall forecast."}
              </div>
            ) : (
              <div className="grid grid-cols-5 gap-2">
                {payload.forecast5d.map((day, idx) => {
                  const isSelected = idx === selectedDayIdx
                  return (
                    <button
                      key={day.date || idx}
                      type="button"
                      onClick={() => setSelectedDayIdx(idx)}
                      className={`flex flex-col items-center rounded-xl border p-2.5 text-center transition-all cursor-pointer ${
                        isSelected
                          ? "border-[#93C5FD] bg-[#EBF3FC]/80 shadow-2xs"
                          : "border-[#84A59D]/20 bg-[#FAF9F3]/70 hover:bg-[#F4F1DE]"
                      }`}
                    >
                      <span className="text-xs font-bold text-[#3D405B]">{day.dayLabel}</span>
                      <span className="text-[10px] text-[#5C627A] mb-2">{day.dateLabel}</span>
                      <WeatherGlyph intensity={day.intensity} size={22} />
                      <span className="mt-2 font-mono text-xs font-bold text-[#3D405B]">
                        {day.totalMm !== null ? `${day.totalMm} mm` : "N/A"}
                      </span>
                      <span className="text-[9px] text-[#5C627A]">
                        {day.maxProbPct !== null ? `${day.maxProbPct}% prob` : ""}
                      </span>
                      <div className="mt-1">
                        <IntensityBadge intensity={day.intensity} />
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Card 2: 24-Hour Rainfall Trend */}
          <div className="rounded-2xl border border-[#84A59D]/25 bg-white/85 p-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EBF3FC] text-[#2563EB]">
                  <BarChart3 size={16} />
                </span>
                <div>
                  <h3 className="font-serif text-sm font-bold text-[#3D405B]">
                    24-Hour Rainfall Trend (Preceding 24h)
                  </h3>
                  <p className="text-[11px] text-[#5C627A]">
                    {locationDisplayName} · Total (24h):{" "}
                    {total24hMm !== null ? `${total24hMm} mm` : "N/A"}
                  </p>
                </div>
              </div>
              <div className="inline-flex rounded-xl border border-[#84A59D]/25 bg-[#F4F1DE]/70 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setTrendMode("mm")}
                  className={`rounded-lg px-2.5 py-1 cursor-pointer transition-colors ${
                    trendMode === "mm" ? "bg-[#5B7A67] text-white" : "text-[#5C627A]"
                  }`}
                >
                  Rainfall (mm)
                </button>
                <button
                  type="button"
                  onClick={() => setTrendMode("intensity")}
                  className={`rounded-lg px-2.5 py-1 cursor-pointer transition-colors ${
                    trendMode === "intensity" ? "bg-[#5B7A67] text-white" : "text-[#5C627A]"
                  }`}
                >
                  Intensity (mm/h)
                </button>
              </div>
            </div>

            {chart24hBuckets.length === 0 ? (
              <div className="flex h-32 items-center justify-center text-xs text-[#5C627A]">
                {liveLocation
                  ? "Rainfall history unavailable."
                  : "Enable My Location to view your preceding 24-hour rainfall trend."}
              </div>
            ) : !hasAny24hRain ? (
              <div className="flex flex-col justify-end h-32 px-1">
                <div className="mb-4 text-center text-xs font-medium text-[#5C627A]">
                  No rainfall recorded in the last 24 hours (0.0 mm across completed intervals)
                </div>
                <div className="border-t border-[#84A59D]/40 pt-1.5 flex justify-between text-[10px] font-medium text-[#5C627A]">
                  {chart24hBuckets.map((b, i) => (
                    <span key={`${b.label}-${i}`}>{b.label}</span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-end gap-2.5 h-36 pt-5 pb-1 px-1">
                {chart24hBuckets.map((b, i) => {
                  const val = b.value ?? 0
                  const pct = val > 0 ? Math.max(8, (val / max24hVal) * 100) : 0
                  return (
                    <div
                      key={`${b.label}-${i}`}
                      className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                    >
                      <span className="font-mono text-[10px] font-semibold text-[#3D405B]">
                        {b.value !== null ? b.value : "N/A"}
                      </span>
                      <div className="w-full max-w-[38px] flex-1 flex items-end justify-center">
                        {val > 0 ? (
                          <div
                            className="w-full rounded-t-md bg-gradient-to-t from-[#93C5FD] to-[#3B82F6] transition-all duration-500"
                            style={{ height: `${pct}%` }}
                            title={`${b.label}: ${val} ${trendMode === "mm" ? "mm" : "mm/h"}`}
                          />
                        ) : (
                          <div className="w-full h-[2px] bg-[#CBD5E1]" />
                        )}
                      </div>
                      <span className="text-[10px] font-medium text-[#5C627A] whitespace-nowrap">
                        {b.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Card 3: Independent 5-Year Monsoon History */}
          <div className="rounded-2xl border border-[#84A59D]/25 bg-white/85 p-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E5EFE7] text-[#2F5B48]">
                  <Database size={16} />
                </span>
                <div>
                  <h3 className="font-serif text-sm font-bold text-[#3D405B]">
                    5-Year Monsoon History ({historical.selectedCityName ?? historical.selectedState ?? "Archive"})
                  </h3>
                  <p className="text-[11px] text-[#5C627A]">
                    {historical.loading
                      ? "Loading 2021–2025 monsoon archive…"
                      : historical.archive?.matchedScopeLabel ?? "Select State & City below"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFocusedYear(null)
                  setArchiveOpen(true)
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[#84A59D]/30 bg-[#FAF9F3] px-2.5 py-1 text-[11px] font-semibold text-[#2F5B48] hover:bg-[#E5EFE7] cursor-pointer"
              >
                <span>View Archive</span>
                <ArrowRight size={11} />
              </button>
            </div>

            {/* Historical-Only Dependent Filter Row: State -> City -> Metric */}
            <div className="flex flex-wrap items-center gap-2 mb-2 rounded-xl border border-[#84A59D]/20 bg-[#FAF9F3] p-2">
              <select
                value={historical.selectedState ?? ""}
                onChange={(e) => {
                  if (e.target.value) onSelectHistState(e.target.value)
                }}
                aria-label="Select historical state"
                className="rounded-lg border border-[#84A59D]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3D405B] cursor-pointer"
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
                aria-label="Select historical city"
                className="rounded-lg border border-[#84A59D]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3D405B] cursor-pointer"
              >
                {historical.cities.length === 0 ? (
                  <option value="">No cities in state</option>
                ) : (
                  historical.cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>

              <select
                value={archiveMetric}
                onChange={(e) =>
                  setArchiveMetric(
                    e.target.value as "monsoon" | "annual" | "peak" | "rainyDays"
                  )
                }
                aria-label="Select historical metric"
                className="ml-auto rounded-lg border border-[#84A59D]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3D405B] cursor-pointer"
              >
                <option value="monsoon">Monsoon Totals (Jun–Sep)</option>
                <option value="annual">Annual Rainfall</option>
                <option value="peak">Peak Month</option>
                <option value="rainyDays">Rainy Days</option>
              </select>
            </div>

            {archiveYears.length === 0 ? (
              <div className="flex h-32 items-center justify-center text-xs text-[#5C627A]">
                {historical.loading
                  ? "Fetching 2021–2025 archive…"
                  : "Historical archive unavailable for this selection."}
              </div>
            ) : (
              <div className="flex items-end gap-3 h-32 pt-5 pb-1 px-2">
                {archiveYears.map((y) => {
                  const rawVal =
                    archiveMetric === "monsoon"
                      ? y.monsoonMm
                      : archiveMetric === "annual"
                      ? y.annualMm
                      : archiveMetric === "rainyDays"
                      ? y.rainyDaysCount
                      : y.peakMonthMm
                  const val = rawVal ?? 0
                  const pct =
                    rawVal !== null && val > 0
                      ? Math.max(12, (val / maxArchiveVal) * 100)
                      : 0
                  const unit = archiveMetric === "rainyDays" ? "d" : "mm"
                  return (
                    <button
                      key={y.year}
                      type="button"
                      onClick={() => {
                        setFocusedYear(y.year)
                        setArchiveOpen(true)
                      }}
                      className="flex-1 flex flex-col items-center gap-1 h-full justify-end group cursor-pointer"
                      title={`Click to inspect ${y.year} breakdown`}
                    >
                      <span className="font-mono text-[10px] font-bold text-[#3D405B] group-hover:text-[#2F5B48]">
                        {rawVal !== null ? `${rawVal.toLocaleString("en-IN")} ${unit}` : "N/A"}
                      </span>
                      <div className="w-full max-w-[68px] flex-1 flex items-end">
                        {pct > 0 ? (
                          <div
                            className="w-full rounded-t-md bg-gradient-to-t from-[#A3C4AE] to-[#74A586] group-hover:opacity-90 transition-all duration-500"
                            style={{ height: `${pct}%` }}
                          />
                        ) : (
                          <div className="w-full h-[2px] bg-[#CBD5E1]" />
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-[#5C627A]">{y.year}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 5. Bottom Insight Section: Rainfall Insights & Recommendations */}
      <section className="rounded-2xl border border-[#84A59D]/25 bg-white/85 p-4 shadow-2xs">
        <div className="flex items-center gap-2.5 mb-3.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EBF3FC] text-[#2563EB]">
            <Droplets size={14} />
          </span>
          <div>
            <h2 className="font-serif text-base font-bold text-[#3D405B]">
              Rainfall Insights &amp; Recommendations
            </h2>
            <p className="text-[11px] text-[#5C627A]">
              Actionable guidance grounded in {locationDisplayName} conditions
            </p>
          </div>
        </div>

        {!payload ? (
          <div className="rounded-xl border border-[#84A59D]/20 bg-[#FAF9F3] p-4 text-xs text-[#5C627A]">
            Enable My Location to receive rainfall recommendations tailored to your area.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {payload.recommendations.map((rec) => {
              const cardStyle =
                rec.category === "commute"
                  ? "border-[#BFDBFE] bg-[#EBF3FC]/70"
                  : rec.category === "flood"
                  ? "border-[#FDE68A] bg-[#FEF3C7]/60"
                  : rec.category === "umbrella"
                  ? "border-[#BAE6FD] bg-[#E0F2FE]/65"
                  : "border-[#B9D3C2] bg-[#E5EFE7]/70"
              const iconBg =
                rec.category === "commute"
                  ? "bg-white text-[#2563EB]"
                  : rec.category === "flood"
                  ? "bg-white text-[#D97706]"
                  : rec.category === "umbrella"
                  ? "bg-white text-[#0284C7]"
                  : "bg-white text-[#2F5B48]"
              const Icon =
                rec.category === "commute"
                  ? Car
                  : rec.category === "flood"
                  ? AlertTriangle
                  : rec.category === "umbrella"
                  ? Umbrella
                  : Waves

              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setActiveRec(rec)}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-transform hover:-translate-y-0.5 cursor-pointer ${cardStyle}`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-2xs ${iconBg}`}
                  >
                    <Icon size={17} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#3D405B]">{rec.title}</div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#5C627A] line-clamp-3">
                      {rec.summary}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* Modals */}
      <CompareLocationsModal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        points={payload?.mapPoints ?? []}
        livePayload={payload}
        archive={historical.archive}
        locationName={locationDisplayName}
      />
      <ForecastDetailModal
        open={forecastOpen}
        onClose={() => setForecastOpen(false)}
        forecast7d={payload?.forecast7d ?? []}
        scopeLabel={locationDisplayName}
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
