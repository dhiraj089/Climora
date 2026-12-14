"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import { useIsDesktop } from "@/hooks/useIsDesktop"
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Calendar,
  CloudRain,
  CloudSun,
  Droplet,
  Flame,
  History,
  Leaf,
  MapPin,
  Minus,
  RefreshCw,
  Search,
  Snowflake,
  Sun,
  Thermometer,
  Wind,
} from "lucide-react"
import type { HeatPulseHeaderSyncMeta } from "./analytics-tab-content"
import {
  HIGH_HEAT_THRESHOLD_C,
  HISTORICAL_ARCHIVE_YEARS,
  type AnnualMetricDelta,
  type HistoricalArchiveYear,
  type HistoricalTimelinePayload,
  type NotableHistoricalEvent,
  type SeasonalTimelineSection,
} from "@/lib/environment/historical-timeline-types"
import { HistoricalWaterfrontSkyline } from "./historical/waterfront-skyline"
import { SeasonalMiniChart } from "./historical/seasonal-charts"
import { MonthlyBreakdownModal, type BreakdownTab } from "./historical/monthly-breakdown-modal"
import { EventDetailModal, SeasonDetailModal } from "./historical/event-detail-modal"
import {
  HistoricalLocationModal,
  type HistoricalLocationSelection,
} from "./historical/historical-location-modal"
import {
  ClimateEchoMobile,
  type ClimateEchoMobileNavTabId,
} from "./climate-echo-mobile"

const QUICK_CITIES: HistoricalLocationSelection[] = [
  { cityId: "thane", name: "Thane", state: "Maharashtra", lat: 19.2183, lon: 72.9781 },
  { cityId: "mumbai", name: "Mumbai", state: "Maharashtra", lat: 19.076, lon: 72.8777 },
  { cityId: "delhi", name: "Delhi", state: "Delhi", lat: 28.6139, lon: 77.209 },
  { cityId: "ahmedabad", name: "Ahmedabad", state: "Gujarat", lat: 23.0225, lon: 72.5714 },
]

interface HistoricalTabContentProps {
  openLocationPickerSignal?: number
  onHeaderMetaChange?: (meta: HeatPulseHeaderSyncMeta) => void
  onNavigateTab?: (tab: ClimateEchoMobileNavTabId) => void
  onOpenMobileMenu?: () => void
  onOpenIntro?: () => void
}

function DeltaPill({
  delta,
  tone,
}: {
  delta: AnnualMetricDelta
  tone: "warm_up_bad" | "rain_neutral" | "veg_up_good" | "aqi_down_good"
}) {
  if (delta.direction === "baseline" || delta.direction === "unavailable") {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#EFECE1] px-2 py-0.5 text-[10px] font-semibold text-[#686C7C] whitespace-nowrap">
        {delta.formatted}
      </span>
    )
  }

  let pillClass = "bg-[#EFECE1] text-[#55596B]"
  if (delta.direction === "up") {
    if (tone === "veg_up_good") pillClass = "bg-[#E6F2E6] text-[#2F6D3F]"
    else if (tone === "warm_up_bad" || tone === "aqi_down_good")
      pillClass = "bg-[#FCEBE6] text-[#B84A32]"
    else pillClass = "bg-[#E6F0FA] text-[#2E66A8]"
  } else if (delta.direction === "down") {
    if (tone === "veg_up_good") pillClass = "bg-[#FCEBE6] text-[#B84A32]"
    else if (tone === "warm_up_bad" || tone === "aqi_down_good")
      pillClass = "bg-[#E6F2E6] text-[#2F6D3F]"
    else pillClass = "bg-[#FCEBE6] text-[#B84A32]"
  }

  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold whitespace-nowrap tabular-nums ${pillClass}`}
    >
      {delta.direction === "up" && <ArrowUp size={10} strokeWidth={2.5} />}
      {delta.direction === "down" && <ArrowDown size={10} strokeWidth={2.5} />}
      {delta.direction === "flat" && <Minus size={10} strokeWidth={2.5} />}
      <span>{delta.formatted}</span>
    </span>
  )
}

function SeasonIcon({ id }: { id: SeasonalTimelineSection["id"] }) {
  if (id === "summer") return <Sun size={18} className="text-[#DE7935] shrink-0" />
  if (id === "monsoon") return <CloudRain size={18} className="text-[#518FD8] shrink-0" />
  if (id === "post_monsoon") return <CloudSun size={18} className="text-[#D98838] shrink-0" />
  return <Snowflake size={18} className="text-[#8468C9] shrink-0" />
}

function SeasonHighlightPill({ section }: { section: SeasonalTimelineSection }) {
  const cls =
    section.id === "summer"
      ? "bg-[#FCECE3] text-[#C4542E]"
      : section.id === "monsoon"
      ? "bg-[#E5F0FB] text-[#2D68B0]"
      : section.id === "post_monsoon"
      ? "bg-[#E6F2E7] text-[#356C3E]"
      : "bg-[#EFEAF9] text-[#6B4DB2]"

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap tabular-nums ${cls}`}
    >
      {section.highlightLabel}: {section.highlightValue}
    </span>
  )
}

function EventCategoryBadge({ event }: { event: NotableHistoricalEvent }) {
  const cls =
    event.category === "heat"
      ? "bg-[#FCECE3] text-[#C4542E]"
      : event.category === "rainfall" || event.category === "monsoon_peak"
      ? "bg-[#E5F0FB] text-[#2D68B0]"
      : event.category === "cool"
      ? "bg-[#EFEAF9] text-[#6B4DB2]"
      : "bg-[#E7F3E5] text-[#3D6E35]"

  return (
    <span
      className={`inline-flex min-w-[78px] justify-center rounded-md px-2 py-1 text-[10.5px] font-bold whitespace-nowrap ${cls}`}
    >
      {event.dateBadge}
    </span>
  )
}

function EventCategoryIcon({ category }: { category: NotableHistoricalEvent["category"] }) {
  if (category === "heat") {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FCEFE6] text-[#DE7935]">
        <Flame size={14} />
      </span>
    )
  }
  if (category === "rainfall" || category === "monsoon_peak") {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EAF2FB] text-[#518FD8]">
        <CloudRain size={14} />
      </span>
    )
  }
  if (category === "cool") {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFEAF9] text-[#8468C9]">
        <Snowflake size={14} />
      </span>
    )
  }
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EEF5E7] text-[#648B48]">
      <Leaf size={14} />
    </span>
  )
}

function ComparisonRowIcon({ rowKey }: { rowKey: string }) {
  switch (rowKey) {
    case "maxTemp":
      return <Thermometer size={14} className="text-[#DE7935] shrink-0" />
    case "totalRainfall":
      return <Droplet size={14} className="text-[#518FD8] shrink-0" />
    case "aqi":
      return <Wind size={14} className="text-[#4E8C5E] shrink-0" />
    case "ndvi":
      return <Leaf size={14} className="text-[#648B48] shrink-0" />
    default:
      return <Flame size={14} className="text-[#DE7935] shrink-0" />
  }
}

export function HistoricalTabContent({
  openLocationPickerSignal = 0,
  onHeaderMetaChange,
  onNavigateTab,
  onOpenMobileMenu,
  onOpenIntro,
}: HistoricalTabContentProps) {
  const isDesktop = useIsDesktop()
  const [selectedYear, setSelectedYear] = useState<HistoricalArchiveYear>(2025)
  const [selectedLocation, setSelectedLocation] = useState<HistoricalLocationSelection>(
    QUICK_CITIES[0]
  )
  const [payload, setPayload] = useState<HistoricalTimelinePayload | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [isUpdating, setIsUpdating] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [isBreakdownOpen, setIsBreakdownOpen] = useState(false)
  const [breakdownInitialTab, setBreakdownInitialTab] = useState<BreakdownTab>("table")
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false)
  const [activeEvent, setActiveEvent] = useState<NotableHistoricalEvent | null>(null)
  const [activeSeason, setActiveSeason] = useState<SeasonalTimelineSection | null>(null)

  const requestSeqRef = useRef(0)
  const hasPayloadRef = useRef(false)

  // Open location picker if triggered from global header Eco-Shield pill
  useEffect(() => {
    if (openLocationPickerSignal > 0) {
      setIsLocationModalOpen(true)
    }
  }, [openLocationPickerSignal])

  const fetchTimeline = useCallback(
    async (loc: HistoricalLocationSelection, year: HistoricalArchiveYear, signal: AbortSignal) => {
      const seq = ++requestSeqRef.current
      setErrorMessage(null)
      if (!hasPayloadRef.current) {
        setLoading(true)
      } else {
        setIsUpdating(true)
      }

      try {
        const sp = new URLSearchParams()
        sp.set("year", String(year))
        if (loc.cityId) {
          sp.set("cityId", loc.cityId)
        } else if (loc.lat != null && loc.lon != null) {
          sp.set("lat", String(loc.lat))
          sp.set("lon", String(loc.lon))
          sp.set("name", loc.name)
          if (loc.state) sp.set("state", loc.state)
        } else {
          sp.set("cityId", "thane")
        }

        const res = await fetch(`/api/environment/historical-timeline?${sp.toString()}`, {
          signal,
        })
        const json = await res.json()

        if (seq !== requestSeqRef.current) return

        if (!res.ok || !json?.ok) {
          setErrorMessage(
            json?.error?.message ??
              "Historical climate data is currently unavailable for the selected location."
          )
        } else {
          const data = json as HistoricalTimelinePayload
          hasPayloadRef.current = true
          setPayload(data)
          onHeaderMetaChange?.({
            serviceState: "LIVE",
            serviceLabel: "Live Earth Pulse",
            ecoShieldLabel: `${data.location.cityName} Eco-Shield`,
            lastUpdatedAt: new Date().toISOString(),
            banner: {
              kind: "neutral_status",
              heading: data.provenance.isSynthetic
                ? "ARCHIVE PROVENANCE:"
                : "REANALYSIS PROVENANCE:",
              message: data.provenance.isSynthetic
                ? `${data.location.displayName} (2021–2025) uses the Climora synthetic development weather archive (1,200 monthly · 36,520 daily records) — not verified historical observations.`
                : `${data.location.displayName} (2021–2025) uses Open-Meteo ECMWF ERA5 historical reanalysis — gridded model output, not direct ground station measurements.`,
              sourceNote: data.provenance.provider.name,
            },
          })
        }
      } catch (err) {
        if (seq !== requestSeqRef.current) return
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          setErrorMessage("Could not connect to the historical climate data service.")
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false)
          setIsUpdating(false)
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onHeaderMetaChange]
  )

  useEffect(() => {
    const controller = new AbortController()
    fetchTimeline(selectedLocation, selectedYear, controller.signal)
    return () => controller.abort()
  }, [selectedLocation, selectedYear, fetchTimeline])

  // Check if current location is outside the 4 default quick cities
  const isCustomCity = !QUICK_CITIES.some(
    (q) =>
      (q.cityId && selectedLocation.cityId && q.cityId === selectedLocation.cityId) ||
      q.name.toLowerCase() === selectedLocation.name.toLowerCase()
  )

  const seasonList: SeasonalTimelineSection[] = payload
    ? [
        payload.seasons.summer,
        payload.seasons.monsoon,
        payload.seasons.postMonsoon,
        payload.seasons.winter,
      ]
    : []

  if (isDesktop === false) {
    return (
      <ClimateEchoMobile
        payload={payload}
        selectedYear={selectedYear}
        selectedLocation={selectedLocation}
        quickCities={QUICK_CITIES}
        isCustomCity={isCustomCity}
        loading={loading}
        isUpdating={isUpdating}
        errorMessage={errorMessage}
        onSelectYear={setSelectedYear}
        onSelectLocation={setSelectedLocation}
        onRetry={() => {
          const c = new AbortController()
          fetchTimeline(selectedLocation, selectedYear, c.signal)
        }}
        onOpenLocationModal={() => setIsLocationModalOpen(true)}
        onOpenBreakdown={(tab) => {
          setBreakdownInitialTab(tab)
          setIsBreakdownOpen(true)
        }}
        onSelectSeason={setActiveSeason}
        onSelectEvent={setActiveEvent}
        onOpenMobileMenu={onOpenMobileMenu}
        onNavigateTab={onNavigateTab}
        onOpenIntro={onOpenIntro}
      />
    )
  }

  return (
    <div className="space-y-4 text-[#28293D] heat-pulse-fade-up">
      {/* ═══════════════════════════════════════════════════════════════
          1. MAIN HISTORICAL HEADER + SUBTLE GATEWAY OF INDIA SKYLINE
         ═══════════════════════════════════════════════════════════════ */}
      <section className="relative overflow-hidden rounded-2xl px-1 pt-1 pb-2 min-h-[96px] flex flex-col justify-center">
        {/* Subtle low-contrast Indian waterfront cityscape illustration on right */}
        <HistoricalWaterfrontSkyline className="hidden lg:block absolute right-0 bottom-0 top-[-4px] w-[410px] xl:w-[465px] opacity-95" />

        <div className="relative z-10 flex items-start gap-3.5 max-w-3xl">
          {/* Soft lavender rounded historical icon */}
          <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E8E2F8] text-[#6D55B2] shadow-2xs border border-[#DCD3F2]">
            <History size={22} strokeWidth={2} />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-serif text-[26px] sm:text-[31px] font-bold tracking-tight text-[#28293D] leading-tight">
                Climate Echo — A Five-Year Journey
              </h1>
              {payload && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold tracking-tight ${
                    payload.provenance.isSynthetic
                      ? "border-[#D8D5C5] bg-[#FAF9F3]/90 text-[#595D6F]"
                      : "border-[#C6DAEC] bg-[#EEF5FC]/95 text-[#2C5F96]"
                  }`}
                  title={payload.provenance.limitations[0]}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      payload.provenance.isSynthetic ? "bg-[#819961]" : "bg-[#518FD8]"
                    }`}
                  />
                  {payload.provenance.badgeLabel}
                </span>
              )}
            </div>
            <p className="mt-1 text-[12.5px] sm:text-[13px] text-[#5B5F70] leading-snug max-w-2xl">
              Explore five years of environmental patterns, seasonal changes and climate trends
              across India.
            </p>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════
          2. INTERACTIVE FIVE-YEAR SELECTOR (2021 | 2022 | 2023 | 2024 | 2025)
         ═══════════════════════════════════════════════════════════════ */}
      <nav
        aria-label="Select Climate Echo archive year"
        className="w-full overflow-x-auto rounded-2xl border border-[#DFDDD2] bg-[#FAF9F3] p-1.5 shadow-[0_2px_10px_-4px_rgba(40,41,61,0.06)]"
      >
        <div className="grid grid-cols-5 min-w-[360px]">
          {HISTORICAL_ARCHIVE_YEARS.map((yr, idx) => {
            const isSelected = yr === selectedYear
            const nextIsSelected = HISTORICAL_ARCHIVE_YEARS[idx + 1] === selectedYear
            const showDivider = idx < HISTORICAL_ARCHIVE_YEARS.length - 1 && !isSelected && !nextIsSelected
            return (
              <div
                key={yr}
                className={`relative flex items-center ${
                  showDivider ? "after:absolute after:right-0 after:top-1/4 after:h-1/2 after:w-px after:bg-[#E4E1D5]" : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedYear(yr)}
                  aria-pressed={isSelected}
                  className={`w-full rounded-xl py-2 text-[14px] sm:text-[15px] transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? "bg-[#4D6B5C] text-white font-semibold shadow-sm"
                      : "text-[#383B4E] font-medium hover:bg-[#F2EFE5]"
                  }`}
                >
                  {yr}
                </button>
              </div>
            )
          })}
        </div>
      </nav>

      {/* Error State (preserves layout clarity without fabricating numbers) */}
      {errorMessage && (
        <div className="rounded-2xl border border-[#E5C6BE] bg-[#FCF2EF] px-4 py-3.5 text-xs text-[#9E3C2B] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle size={16} className="shrink-0" />
            <div>
              <span className="font-semibold">Historical data unavailable: </span>
              {errorMessage}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const c = new AbortController()
              fetchTimeline(selectedLocation, selectedYear, c.signal)
            }}
            className="shrink-0 rounded-full border border-[#DDB5AA] bg-white px-3 py-1 text-[11px] font-semibold text-[#9E3C2B] hover:bg-[#FAF1EE] cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          3. EXACT FIVE ANNUAL SUMMARY CARDS
         ═══════════════════════════════════════════════════════════════ */}
      <section
        aria-label="Annual environmental summary metrics"
        className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 transition-opacity duration-200 ${
          isUpdating ? "opacity-75" : "opacity-100"
        }`}
      >
        {loading && !payload ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-[74px] rounded-2xl border border-[#E2DFD4] bg-[#FAF9F3] p-3.5 animate-pulse"
            >
              <div className="h-3 w-20 rounded bg-[#E9E6DA]" />
              <div className="mt-2.5 h-5 w-24 rounded bg-[#E4E1D5]" />
            </div>
          ))
        ) : payload ? (
          <>
            {/* CARD 1 — MAX TEMP */}
            <div
              className="rounded-2xl border border-[#E2DFD4] bg-[#FAF9F3] px-3.5 py-3 shadow-[0_2px_10px_-4px_rgba(40,41,61,0.05)] flex items-center justify-between gap-2"
              title={
                payload.annualSummary.maxTempDate
                  ? `Annual peak daily max temperature recorded on ${payload.annualSummary.maxTempDate}`
                  : "Annual peak daily maximum air temperature"
              }
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FCEFE6] text-[#DE7935]">
                  <Thermometer size={18} />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#5E6274] truncate">Max Temp</div>
                  <div className="mt-0.5 text-[18px] font-bold tracking-tight text-[#DE7935] tabular-nums leading-none">
                    {payload.annualSummary.maxTempC !== null
                      ? `${payload.annualSummary.maxTempC.toFixed(1)} °C`
                      : "N/A"}
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end shrink-0">
                <DeltaPill delta={payload.cardDeltas.maxTemp} tone="warm_up_bad" />
                <span className="mt-1 text-[10px] font-medium text-[#7C8090]">
                  {payload.cardDeltas.maxTemp.comparisonLabel}
                </span>
              </div>
            </div>

            {/* CARD 2 — TOTAL RAINFALL */}
            <div
              className="rounded-2xl border border-[#E2DFD4] bg-[#FAF9F3] px-3.5 py-3 shadow-[0_2px_10px_-4px_rgba(40,41,61,0.05)] flex items-center justify-between gap-2"
              title="Total calendar-year precipitation sum (daily records aggregated)"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FB] text-[#518FD8]">
                  <Droplet size={18} />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#5E6274] truncate">
                    Total Rainfall
                  </div>
                  <div className="mt-0.5 text-[18px] font-bold tracking-tight text-[#3E7EC8] tabular-nums leading-none">
                    {payload.annualSummary.totalRainfallMm !== null
                      ? `${Math.round(payload.annualSummary.totalRainfallMm).toLocaleString("en-IN")} mm`
                      : "N/A"}
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end shrink-0">
                <DeltaPill delta={payload.cardDeltas.totalRainfall} tone="rain_neutral" />
                <span className="mt-1 text-[10px] font-medium text-[#7C8090]">
                  {payload.cardDeltas.totalRainfall.comparisonLabel}
                </span>
              </div>
            </div>

            {/* CARD 3 — PARTICULATE AQI (EST.) */}
            <div
              className="rounded-2xl border border-[#E2DFD4] bg-[#FAF9F3] px-3.5 py-3 shadow-[0_2px_10px_-4px_rgba(40,41,61,0.05)] flex items-center justify-between gap-2"
              title={
                payload.provenance.aqiMethodologyNote ??
                "Particulate-only AQI estimate (not official CPCB AQI)"
              }
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EBF4EC] text-[#4E8A5B]">
                  <Wind size={18} />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#5E6274] truncate">
                    {payload.annualSummary.particulateAqiEst !== null
                      ? "Particulate AQI*"
                      : "Average PM2.5"}
                  </div>
                  <div className="mt-0.5 text-[18px] font-bold tracking-tight text-[#478252] tabular-nums leading-none">
                    {payload.annualSummary.particulateAqiEst !== null
                      ? payload.annualSummary.particulateAqiEst
                      : "N/A"}
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end shrink-0">
                <DeltaPill delta={payload.cardDeltas.aqi} tone="aqi_down_good" />
                <span className="mt-1 text-[10px] font-medium text-[#7C8090]">
                  {payload.annualSummary.avgPm25UgM3 !== null
                    ? `${payload.cardDeltas.aqi.comparisonLabel}`
                    : "Not in ERA5"}
                </span>
              </div>
            </div>

            {/* CARD 4 — NDVI PROXY */}
            <div
              className="rounded-2xl border border-[#E2DFD4] bg-[#FAF9F3] px-3.5 py-3 shadow-[0_2px_10px_-4px_rgba(40,41,61,0.05)] flex items-center justify-between gap-2"
              title={
                payload.provenance.isSynthetic
                  ? "Annual mean synthetic NDVI vegetation proxy (-1 to 1, development dataset)"
                  : "Satellite NDVI proxy unavailable in Open-Meteo ERA5 weather reanalysis"
              }
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF5E7] text-[#648B48]">
                  <Leaf size={18} />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#5E6274] truncate">
                    NDVI Proxy
                  </div>
                  <div className="mt-0.5 text-[18px] font-bold tracking-tight text-[#5A803E] tabular-nums leading-none">
                    {payload.annualSummary.ndviProxy !== null
                      ? payload.annualSummary.ndviProxy.toFixed(2)
                      : "N/A"}
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end shrink-0">
                <DeltaPill delta={payload.cardDeltas.ndvi} tone="veg_up_good" />
                <span className="mt-1 text-[10px] font-medium text-[#7C8090]">
                  {payload.annualSummary.ndviProxy !== null
                    ? payload.cardDeltas.ndvi.comparisonLabel
                    : "Not in ERA5"}
                </span>
              </div>
            </div>

            {/* CARD 5 — HIGH-HEAT DAYS */}
            <div
              className="rounded-2xl border border-[#E2DFD4] bg-[#FAF9F3] px-3.5 py-3 shadow-[0_2px_10px_-4px_rgba(40,41,61,0.05)] flex items-center justify-between gap-2"
              title={payload.provenance.highHeatThresholdNote}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FCEFE6] text-[#DE7935]">
                  <Flame size={18} />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#5E6274] truncate">
                    High-Heat Days
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    <span className="text-[18px] font-bold tracking-tight text-[#DE7935] tabular-nums leading-none">
                      {payload.annualSummary.highHeatDays !== null
                        ? payload.annualSummary.highHeatDays
                        : "N/A"}
                    </span>
                    <span className="text-[10px] font-medium text-[#8B8F9E]">
                      ≥{HIGH_HEAT_THRESHOLD_C}°C
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end shrink-0">
                <DeltaPill delta={payload.cardDeltas.highHeatDays} tone="warm_up_bad" />
                <span className="mt-1 text-[10px] font-medium text-[#7C8090]">
                  {payload.cardDeltas.highHeatDays.comparisonLabel}
                </span>
              </div>
            </div>
          </>
        ) : null}
      </section>

      {/* ═══════════════════════════════════════════════════════════════
          4. MAIN TWO-COLUMN LAYOUT (LEFT ~63% TIMELINE | RIGHT ~37% COMPARE & EVENTS)
         ═══════════════════════════════════════════════════════════════ */}
      <section
        className={`grid grid-cols-1 lg:grid-cols-12 gap-5 items-start transition-opacity duration-200 ${
          isUpdating ? "opacity-75" : "opacity-100"
        }`}
      >
        {/* ── LEFT COLUMN: SEASONAL CLIMATE TIMELINE ── */}
        <div className="lg:col-span-7 xl:col-span-8 relative">
          {/* Vertical olive-green timeline connector outside seasonal cards */}
          <div
            className="hidden sm:block absolute left-[8px] top-[34px] bottom-[34px] w-[2px] bg-[#8BA368] rounded-full"
            aria-hidden="true"
          />

          <div className="space-y-3.5">
            {loading && !payload
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="flex items-start gap-3.5">
                    <span className="hidden sm:block mt-6 h-[17px] w-[17px] rounded-full border-[3px] border-[#819961] bg-[#F3F1E7] shrink-0 z-10" />
                    <div className="flex-1 h-[132px] rounded-2xl border border-[#E2DFD4] bg-[#FAF9F3] p-4 animate-pulse" />
                  </div>
                ))
              : seasonList.map((season) => (
                  <div key={season.id} className="flex items-start gap-3.5">
                    {/* Circular timeline marker node */}
                    <span
                      className="hidden sm:block mt-6 h-[18px] w-[18px] rounded-full border-[3px] border-[#819961] bg-[#F3F1E7] shrink-0 z-10 shadow-2xs"
                      aria-hidden="true"
                    />

                    {/* Seasonal Card */}
                    <article
                      onClick={() => setActiveSeason(season)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          setActiveSeason(season)
                        }
                      }}
                      className="flex-1 rounded-2xl border border-[#E2DFD4] bg-[#FAF9F3] p-3.5 shadow-[0_3px_14px_-6px_rgba(40,41,61,0.07)] hover:border-[#C8C5B6] hover:shadow-[0_6px_18px_-6px_rgba(40,41,61,0.1)] transition-all cursor-pointer"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-[126px_1fr_196px] xl:grid-cols-[138px_1fr_224px] gap-3.5 items-center">
                        {/* LEFT: Realistic Seasonal Image */}
                        <div className="relative overflow-hidden rounded-xl border border-[#E2DFD4] h-[106px] sm:h-[108px] w-full bg-[#ECEAE0]">
                          <img
                            src={season.imageSrc}
                            alt={season.imageAlt}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                          />
                        </div>

                        {/* CENTER: Season Icon + Title + Date Range + Summary */}
                        <div className="min-w-0 pr-1">
                          <div className="flex items-center gap-2">
                            <SeasonIcon id={season.id} />
                            <h2 className="font-serif text-[17px] font-bold text-[#28293D] leading-tight">
                              {season.title}
                            </h2>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#75798A]">
                            <span>{season.periodLabel}</span>
                            {season.isPartialOrNonConsecutive && (
                              <span
                                className="rounded bg-[#EFEAF9] px-1.5 py-0.2 text-[9.5px] font-semibold text-[#6D4FB2]"
                                title={season.coverageNote}
                              >
                                Non-consecutive
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 text-[11.5px] leading-[1.45] text-[#4C5061] line-clamp-3">
                            {season.summary}
                          </p>
                        </div>

                        {/* RIGHT: Compact Season-Specific Chart */}
                        <div className="min-w-0 border-t sm:border-t-0 sm:border-l border-[#ECE9DD] pt-2.5 sm:pt-0 sm:pl-3">
                          <div className="mb-1 flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-semibold text-[#3C4052] truncate">
                              {season.chartTitle}
                            </span>
                            <SeasonHighlightPill section={season} />
                          </div>
                          <SeasonalMiniChart section={season} />
                        </div>
                      </div>
                    </article>
                  </div>
                ))}
          </div>
        </div>

        {/* ── RIGHT COLUMN: COMPARE WITH PREVIOUS YEAR + NOTABLE EVENTS ── */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-4">
          {/* UPPER RIGHT CARD: Compare with Previous Year */}
          <div className="rounded-2xl border border-[#E2DFD4] bg-[#FAF9F3] p-4 shadow-[0_3px_14px_-6px_rgba(40,41,61,0.07)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <RefreshCw size={16} className="text-[#4D6B5C]" />
                <h2 className="font-serif text-[16px] font-bold text-[#28293D]">
                  Compare with Previous Year
                </h2>
              </div>
            </div>
            <p className="mt-0.5 text-[11.5px] font-medium text-[#737788]">
              {payload
                ? payload.previousYear
                  ? `${payload.selectedYear} vs ${payload.previousYear} (Annual)`
                  : `${payload.selectedYear} Baseline Year (2020 unavailable)`
                : "Annual comparison"}
            </p>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="text-[11px] font-semibold text-[#646879]">
                    <th className="pb-2 pr-2 font-medium text-[#7A7E8E]" />
                    <th className="pb-2 px-2 text-center">
                      <span className="inline-block rounded-md bg-[#EFECE1] px-2.5 py-0.5 text-[11px] font-semibold text-[#565A6C]">
                        {payload?.previousYear ?? "—"}
                      </span>
                    </th>
                    <th className="pb-2 px-2 text-center bg-[#EEF4EB] rounded-t-lg">
                      <span className="inline-block rounded-md bg-[#E0ECDC] px-2.5 py-0.5 text-[11px] font-bold text-[#2F573D]">
                        {payload?.selectedYear ?? selectedYear}
                      </span>
                    </th>
                    <th className="pb-2 pl-2 text-right font-medium text-[#7A7E8E]" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEAE0] text-[12px]">
                  {loading && !payload
                    ? Array.from({ length: 5 }).map((_, i) => (
                        <tr key={i}>
                          <td colSpan={4} className="py-2.5">
                            <div className="h-4 w-full rounded bg-[#ECEAE0] animate-pulse" />
                          </td>
                        </tr>
                      ))
                    : payload?.comparisonRows.map((row, idx) => {
                        const tone =
                          row.key === "maxTemp" || row.key === "highHeatDays"
                            ? "warm_up_bad"
                            : row.key === "totalRainfall"
                            ? "rain_neutral"
                            : row.key === "ndvi"
                            ? "veg_up_good"
                            : "aqi_down_good"
                        const isLast = idx === payload.comparisonRows.length - 1
                        return (
                          <tr key={row.key} title={row.note}>
                            <td className="py-2.5 pr-2">
                              <div className="flex items-center gap-2 font-medium text-[#3A3E52]">
                                <ComparisonRowIcon rowKey={row.key} />
                                <span className="truncate">{row.label}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-center font-mono text-[12px] text-[#5B5F70] tabular-nums">
                              {row.previousFormatted}
                            </td>
                            <td
                              className={`py-2.5 px-2 text-center font-mono text-[12px] font-bold text-[#28293D] bg-[#EEF4EB] tabular-nums ${
                                isLast ? "rounded-b-lg" : ""
                              }`}
                            >
                              {row.selectedFormatted}
                            </td>
                            <td className="py-2.5 pl-2 text-right">
                              <DeltaPill delta={row.change} tone={tone} />
                            </td>
                          </tr>
                        )
                      })}
                </tbody>
              </table>
            </div>
          </div>

          {/* LOWER RIGHT CARD: Notable Events ([SELECTED YEAR]) */}
          <div className="rounded-2xl border border-[#E2DFD4] bg-[#FAF9F3] p-4 shadow-[0_3px_14px_-6px_rgba(40,41,61,0.07)]">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#ECEAE0]">
              <div className="flex items-center gap-2">
                <Calendar size={16} className="text-[#4D6B5C]" />
                <h2 className="font-serif text-[16px] font-bold text-[#28293D]">
                  Notable Events ({selectedYear})
                </h2>
              </div>
              {payload && (
                <span className="rounded-full bg-[#EFECE1] px-2 py-0.5 text-[10px] font-semibold text-[#5E6274]">
                  {payload.provenance.shortLabel}
                </span>
              )}
            </div>

            <div className="divide-y divide-[#ECEAE0]">
              {loading && !payload ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="py-3 flex items-center gap-3 animate-pulse">
                    <div className="h-6 w-20 rounded bg-[#ECEAE0]" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-28 rounded bg-[#ECEAE0]" />
                      <div className="h-3 w-44 rounded bg-[#F0EEE5]" />
                    </div>
                  </div>
                ))
              ) : payload && payload.notableEvents.length > 0 ? (
                payload.notableEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setActiveEvent(ev)}
                    className="w-full py-2.5 flex items-center gap-3 text-left hover:bg-[#F3F1E7]/80 -mx-2 px-2 rounded-xl transition-colors cursor-pointer group"
                    title="Click to inspect supporting daily records"
                  >
                    <EventCategoryBadge event={ev} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-bold text-[#28293D] group-hover:text-[#4D6B5C] transition-colors truncate">
                        {ev.title}
                      </div>
                      <div className="text-[11px] text-[#5E6274] leading-snug line-clamp-2">
                        {ev.description}
                      </div>
                    </div>
                    <EventCategoryIcon category={ev.category} />
                  </button>
                ))
              ) : (
                <div className="py-5 text-center text-xs text-[#737788]">
                  No qualifying extremes detected in this period.
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════
          5. BOTTOM BAR: INDIA-WIDE CITY SELECTOR + VIEW MONTHLY BREAKDOWN
         ═══════════════════════════════════════════════════════════════ */}
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
        {/* Left: City selector pills + searchable India-wide trigger */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsLocationModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold text-[#4B4F60] hover:bg-[#EAE7DC] hover:text-[#28293D] transition-colors cursor-pointer"
            title="Search Climate Echo archive cities or any Indian location"
          >
            <MapPin size={14} className="text-[#5E6274]" />
            <span>City:</span>
          </button>

          {QUICK_CITIES.map((city) => {
            const isSelected =
              (city.cityId &&
                selectedLocation.cityId &&
                city.cityId === selectedLocation.cityId) ||
              city.name.toLowerCase() === selectedLocation.name.toLowerCase()
            return (
              <button
                key={city.name}
                type="button"
                onClick={() => setSelectedLocation(city)}
                aria-pressed={isSelected}
                className={`rounded-full px-4 py-1.5 text-xs transition-all cursor-pointer ${
                  isSelected
                    ? "bg-[#DE7935] text-white font-semibold shadow-xs"
                    : "bg-[#EAE7DC] text-[#3B3E52] font-medium hover:bg-[#E1DDD0]"
                }`}
              >
                {city.name}
              </button>
            )
          })}

          {isCustomCity && (
            <button
              type="button"
              onClick={() => setIsLocationModalOpen(true)}
              className="rounded-full bg-[#DE7935] text-white font-semibold px-4 py-1.5 text-xs shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
              title="Click to change city"
            >
              <span>{selectedLocation.name}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsLocationModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-full border border-[#D8D5C8] bg-[#FAF9F3] px-3 py-1.5 text-[11.5px] font-medium text-[#4E5263] hover:bg-[#EFECE1] transition-colors cursor-pointer"
            title="Browse all 20 archive cities or search any Indian location"
          >
            <Search size={12} className="text-[#4D6B5C]" />
            <span>More India Cities</span>
          </button>
        </div>

        {/* Right: Dark sage-green View Monthly Breakdown button */}
        <button
          type="button"
          disabled={!payload}
          onClick={() => {
            setBreakdownInitialTab("table")
            setIsBreakdownOpen(true)
          }}
          className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#4D6B5C] hover:bg-[#3F594C] disabled:opacity-50 text-white px-5 py-2.5 text-xs sm:text-[13px] font-semibold shadow-sm transition-all cursor-pointer shrink-0"
        >
          <BarChart3 size={15} />
          <span>View Monthly Breakdown</span>
          <ArrowRight size={15} />
        </button>
      </section>

      {/* Subtle Compact Provenance Footnote (scientific transparency without altering layout) */}
      {payload && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#777B8C] px-1">
          <span>
            *{" "}
            {payload.provenance.isSynthetic
              ? `Particulate AQI (Est.) computed from daily PM2.5/PM10 (24-hr NAQI breakpoints; not official CPCB AQI). High-Heat Days use ≥${HIGH_HEAT_THRESHOLD_C}°C threshold (not IMD heatwave). Synthetic 2021–2025 development archive (${payload.archiveStats.totalArchiveMonthlyRecords.toLocaleString("en-IN")} monthly · ${payload.archiveStats.totalArchiveDailyRecords.toLocaleString("en-IN")} daily rows across 20 cities).`
              : `Open-Meteo ECMWF ERA5 gridded reanalysis (2021–2025, CC BY 4.0 non-commercial). High-Heat Days use ≥${HIGH_HEAT_THRESHOLD_C}°C threshold. Satellite proxies & PM2.5 are unavailable in ERA5.`}
          </span>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          MODALS (Monthly Breakdown, Event Supporting Records, Season Detail, India Location Picker)
         ═══════════════════════════════════════════════════════════════ */}
      {payload && (
        <>
          <MonthlyBreakdownModal
            isOpen={isBreakdownOpen}
            payload={payload}
            initialTab={breakdownInitialTab}
            onSelectYear={(y) => setSelectedYear(y)}
            onClose={() => setIsBreakdownOpen(false)}
          />
          <EventDetailModal
            event={activeEvent}
            cityName={payload.location.cityName}
            provenance={payload.provenance}
            onClose={() => setActiveEvent(null)}
          />
          <SeasonDetailModal
            season={activeSeason}
            cityName={payload.location.cityName}
            provenance={payload.provenance}
            onOpenMonthlyBreakdown={() => {
              setBreakdownInitialTab("table")
              setIsBreakdownOpen(true)
            }}
            onClose={() => setActiveSeason(null)}
          />
          <HistoricalLocationModal
            isOpen={isLocationModalOpen}
            currentLocationName={payload.location.displayName}
            supportedArchiveCities={payload.supportedArchiveCities}
            onClose={() => setIsLocationModalOpen(false)}
            onSelect={(loc) => setSelectedLocation(loc)}
          />
        </>
      )}
    </div>
  )
}
