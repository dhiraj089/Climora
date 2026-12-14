"use client"

import React, { useRef, useState } from "react"
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Bell,
  Calendar,
  ChevronDown,
  CloudRain,
  CloudSun,
  Compass,
  Droplet,
  Flame,
  History,
  Home,
  Info,
  Layers,
  Leaf,
  LineChart,
  Map as MapIcon,
  MapPin,
  Menu,
  Minus,
  MoreHorizontal,
  RefreshCw,
  Search,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Sun,
  Thermometer,
  Waves,
  Wind,
  X,
} from "lucide-react"
import { ClimoraLogo } from "@/components/branding/ClimoraLogo"
import {
  HIGH_HEAT_THRESHOLD_C,
  HISTORICAL_ARCHIVE_YEARS,
  type AnnualMetricDelta,
  type HistoricalArchiveYear,
  type HistoricalTimelinePayload,
  type NotableHistoricalEvent,
  type SeasonalTimelineSection,
} from "@/lib/environment/historical-timeline-types"
import type { HistoricalLocationSelection } from "./historical/historical-location-modal"
import { SeasonalMiniChart } from "./historical/seasonal-charts"
import { HistoricalWaterfrontSkyline } from "./historical/waterfront-skyline"
import type { BreakdownTab } from "./historical/monthly-breakdown-modal"

export type ClimateEchoMobileNavTabId =
  | "analytics"
  | "forecast"
  | "historical"
  | "map"
  | "air_quality"
  | "rainfall"
  | "waterlogging"
  | "hotspots"
  | "plan"

interface ClimateEchoMobileProps {
  payload: HistoricalTimelinePayload | null
  selectedYear: HistoricalArchiveYear
  selectedLocation: HistoricalLocationSelection
  quickCities: HistoricalLocationSelection[]
  isCustomCity: boolean
  loading: boolean
  isUpdating: boolean
  errorMessage: string | null
  onSelectYear: (year: HistoricalArchiveYear) => void
  onSelectLocation: (loc: HistoricalLocationSelection) => void
  onRetry: () => void
  onOpenLocationModal: () => void
  onOpenBreakdown: (tab: BreakdownTab) => void
  onSelectSeason: (season: SeasonalTimelineSection) => void
  onSelectEvent: (event: NotableHistoricalEvent) => void
  onOpenMobileMenu?: () => void
  onNavigateTab?: (tab: ClimateEchoMobileNavTabId) => void
  onOpenIntro?: () => void
}

interface KpiDetailInfo {
  title: string
  value: string
  delta: AnnualMetricDelta
  methodology: string
  provenanceLabel: string
}

function MobileDeltaPill({
  delta,
  tone,
}: {
  delta: AnnualMetricDelta
  tone: "warm_up_bad" | "rain_neutral" | "veg_up_good" | "aqi_down_good"
}) {
  if (delta.direction === "baseline" || delta.direction === "unavailable") {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#EFECE1] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#656C63] whitespace-nowrap">
        {delta.formatted}
      </span>
    )
  }

  let pillClass = "bg-[#EFECE1] text-[#424841]"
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
      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold whitespace-nowrap tabular-nums ${pillClass}`}
    >
      {delta.direction === "up" && <ArrowUp size={9} strokeWidth={2.5} />}
      {delta.direction === "down" && <ArrowDown size={9} strokeWidth={2.5} />}
      {delta.direction === "flat" && <Minus size={9} strokeWidth={2.5} />}
      <span>{delta.formatted}</span>
    </span>
  )
}

function SeasonIcon({ id }: { id: SeasonalTimelineSection["id"] }) {
  if (id === "summer") return <Sun size={16} className="text-[#D16C32] shrink-0" />
  if (id === "monsoon") return <CloudRain size={16} className="text-[#528ACB] shrink-0" />
  if (id === "post_monsoon") return <CloudSun size={16} className="text-[#4E7950] shrink-0" />
  return <Snowflake size={16} className="text-[#7563CC] shrink-0" />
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
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[9.5px] font-bold whitespace-nowrap tabular-nums ${cls}`}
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
      className={`inline-flex min-w-[74px] justify-center rounded-md px-1.5 py-1 text-[10px] font-bold whitespace-nowrap ${cls}`}
    >
      {event.dateBadge}
    </span>
  )
}

function EventCategoryIcon({ category }: { category: NotableHistoricalEvent["category"] }) {
  if (category === "heat") {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FCEFE6] text-[#D16C32]">
        <Flame size={14} />
      </span>
    )
  }
  if (category === "rainfall" || category === "monsoon_peak") {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EAF2FB] text-[#528ACB]">
        <CloudRain size={14} />
      </span>
    )
  }
  if (category === "cool") {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFEAF9] text-[#7563CC]">
        <Snowflake size={14} />
      </span>
    )
  }
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EEF5E7] text-[#4E7950]">
      <Leaf size={14} />
    </span>
  )
}

function ComparisonRowIcon({ rowKey }: { rowKey: string }) {
  switch (rowKey) {
    case "maxTemp":
      return <Thermometer size={13} className="text-[#D16C32] shrink-0" />
    case "totalRainfall":
      return <Droplet size={13} className="text-[#528ACB] shrink-0" />
    case "aqi":
      return <Wind size={13} className="text-[#4E7950] shrink-0" />
    case "ndvi":
      return <Leaf size={13} className="text-[#4E7950] shrink-0" />
    default:
      return <Flame size={13} className="text-[#D16C32] shrink-0" />
  }
}

export function ClimateEchoMobile({
  payload,
  selectedYear,
  selectedLocation,
  quickCities,
  isCustomCity,
  loading,
  isUpdating,
  errorMessage,
  onSelectYear,
  onSelectLocation,
  onRetry,
  onOpenLocationModal,
  onOpenBreakdown,
  onSelectSeason,
  onSelectEvent,
  onOpenMobileMenu,
  onNavigateTab,
  onOpenIntro,
}: ClimateEchoMobileProps) {
  const topRef = useRef<HTMLDivElement>(null)
  const [showProvenanceBanner, setShowProvenanceBanner] = useState(true)
  const [provenanceExpanded, setProvenanceExpanded] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [moreSheetOpen, setMoreSheetOpen] = useState(false)
  const [activeKpiDetail, setActiveKpiDetail] = useState<KpiDetailInfo | null>(null)

  const seasonList: SeasonalTimelineSection[] = payload
    ? [
        payload.seasons.summer,
        payload.seasons.monsoon,
        payload.seasons.postMonsoon,
        payload.seasons.winter,
      ]
    : []

  const headerCityLabel = payload?.location.cityName ?? selectedLocation.name ?? "Thane"

  const scrollToTop = () => {
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  const provenanceSummaryText = payload
    ? payload.provenance.isSynthetic
      ? `${payload.location.displayName} (2021–2025) uses the Climora synthetic development weather archive (${payload.archiveStats.totalArchiveMonthlyRecords.toLocaleString("en-IN")} monthly · ${payload.archiveStats.totalArchiveDailyRecords.toLocaleString("en-IN")} daily records).`
      : `${payload.location.displayName} (2021–2025) uses Open-Meteo ECMWF ERA5 historical weather reanalysis — gridded model output, not ground station observations.`
    : `${selectedLocation.name} (2021–2025) — loading historical climate archive coverage...`

  return (
    <div ref={topRef} className="min-h-screen bg-[#F4F1E5] text-[#252936] pb-24 overflow-x-clip">
      {/* 1. EXACT CLIMORA MOBILE HEADER */}
      <header className="sticky top-0 z-[9940] bg-[#FCFAF3]/95 backdrop-blur-md border-b border-[#E1DFD3] px-3 pt-[calc(0.55rem+env(safe-area-inset-top))] pb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => (onOpenMobileMenu ? onOpenMobileMenu() : setMoreSheetOpen(true))}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#252936] hover:bg-[#EFECE1] active:scale-95 transition-all cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu size={20} strokeWidth={2} />
          </button>
          <ClimoraLogo variant="emblem" surface="light" className="h-8 w-8 shrink-0" />
          <span className="font-serif text-[16px] font-bold tracking-[0.18em] uppercase text-[#252936] truncate">
            CLIMORA
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#252936] hover:bg-[#EFECE1] active:scale-95 transition-all cursor-pointer"
            aria-label="Archive provenance and status notifications"
          >
            <Bell size={19} strokeWidth={1.9} />
            <span
              className={`absolute top-2 right-2 h-2 w-2 rounded-full ${
                payload?.provenance.isSynthetic ? "bg-[#B77960]" : "bg-[#46664F]"
              }`}
            />
          </button>

          <button
            type="button"
            onClick={onOpenLocationModal}
            className="flex h-9 items-center gap-1.5 rounded-full border border-[#E1DFD3] bg-[#F4F1E5] px-2.5 text-[12px] font-semibold text-[#252936] hover:bg-[#E3EAD9]/60 active:scale-95 transition-all max-w-[132px] cursor-pointer"
            aria-label="Select Climate Echo location"
          >
            <MapPin size={13} className="text-[#46664F] shrink-0" />
            <span className="truncate">{headerCityLabel}</span>
            <ChevronDown size={13} className="text-[#656C63] shrink-0" />
          </button>
        </div>
      </header>

      {/* 2. ARCHIVE PROVENANCE BANNER */}
      {showProvenanceBanner && (
        <div className="bg-[#B77960] text-[#FAF9F3] px-3.5 py-2 flex items-start justify-between gap-2 border-b border-[#A3624C]">
          <button
            type="button"
            onClick={() => setProvenanceExpanded((v) => !v)}
            className="flex items-start gap-2 min-w-0 text-left flex-1 cursor-pointer"
            aria-expanded={provenanceExpanded}
          >
            <AlertTriangle size={15} className="shrink-0 mt-0.5 text-[#FAF9F3]" />
            <div className={`text-[11px] leading-[1.35] ${provenanceExpanded ? "" : "line-clamp-2"}`}>
              <span className="font-bold uppercase tracking-wide mr-1">
                {payload?.provenance.isSynthetic === false
                  ? "REANALYSIS PROVENANCE:"
                  : "ARCHIVE PROVENANCE:"}
              </span>
              <span className="font-normal text-[#FAF9F3]/95">{provenanceSummaryText}</span>
              {provenanceExpanded && payload && (
                <div className="mt-1.5 pt-1.5 border-t border-white/20 text-[10.5px] text-[#FAF9F3]/90 space-y-0.5">
                  <div>Source: {payload.provenance.provider.name}</div>
                  <div>Coverage: {payload.provenance.coveragePeriod} · {payload.provenance.spatialResolution}</div>
                  {payload.provenance.limitations[0] && <div>{payload.provenance.limitations[0]}</div>}
                </div>
              )}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setShowProvenanceBanner(false)}
            className="p-1 rounded text-[#FAF9F3]/85 hover:text-white hover:bg-black/15 transition-colors shrink-0 cursor-pointer"
            aria-label="Dismiss provenance banner"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* MAIN MOBILE BODY */}
      <div className="px-3.5 pt-3.5 space-y-3.5">
        {/* 3, 4, 5. CLIMATE ECHO HEADING + STATUS BADGE + DESCRIPTION + SKYLINE */}
        <section className="relative overflow-hidden rounded-2xl pb-1">
          <HistoricalWaterfrontSkyline className="pointer-events-none absolute right-0 bottom-0 w-[165px] sm:w-[230px] opacity-80 z-0" />

          <div className="relative z-10 flex items-start gap-2.5">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8E2F8] text-[#7563CC] border border-[#DCD3F2] shadow-2xs">
              <History size={20} strokeWidth={2} />
            </div>

            <div className="min-w-0 flex-1">
              <h1 className="font-serif text-[21px] leading-[1.18] font-bold tracking-tight text-[#252936]">
                Climate Echo — A Five-Year Journey
              </h1>

              {payload && (
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(true)}
                  className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-tight cursor-pointer ${
                    payload.provenance.isSynthetic
                      ? "border-[#E1DFD3] bg-[#FCFAF3]/95 text-[#424841]"
                      : "border-[#C6DAEC] bg-[#EEF5FC]/95 text-[#2C5F96]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      payload.provenance.isSynthetic ? "bg-[#86965F]" : "bg-[#528ACB]"
                    }`}
                  />
                  <span>{payload.provenance.badgeLabel}</span>
                </button>
              )}

              <p className="mt-1.5 text-[11.5px] leading-[1.4] text-[#424841] max-w-[78%]">
                Explore five years of environmental patterns, seasonal changes and climate trends
                across India.
              </p>
            </div>
          </div>
        </section>

        {/* 6. EXACT FIVE-YEAR SELECTOR (2021 | 2022 | 2023 | 2024 | 2025) */}
        <nav
          aria-label="Select Climate Echo archive year"
          className="w-full rounded-2xl border border-[#E1DFD3] bg-[#FCFAF3] p-1 shadow-[0_2px_10px_-4px_rgba(37,41,54,0.06)]"
        >
          <div className="grid grid-cols-5">
            {HISTORICAL_ARCHIVE_YEARS.map((yr, idx) => {
              const isSelected = yr === selectedYear
              const nextIsSelected = HISTORICAL_ARCHIVE_YEARS[idx + 1] === selectedYear
              const showDivider =
                idx < HISTORICAL_ARCHIVE_YEARS.length - 1 && !isSelected && !nextIsSelected
              return (
                <div
                  key={yr}
                  className={`relative flex items-center ${
                    showDivider
                      ? "after:absolute after:right-0 after:top-1/4 after:h-1/2 after:w-px after:bg-[#E1DFD3]"
                      : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectYear(yr)}
                    aria-pressed={isSelected}
                    className={`w-full min-h-[38px] rounded-xl py-1.5 text-[13.5px] transition-all duration-200 cursor-pointer ${
                      isSelected
                        ? "bg-[#46664F] text-white font-semibold shadow-sm"
                        : "text-[#252936] font-medium hover:bg-[#F4F1E5]"
                    }`}
                  >
                    {yr}
                  </button>
                </div>
              )
            })}
          </div>
        </nav>

        {/* Error State */}
        {errorMessage && (
          <div className="rounded-2xl border border-[#E5C6BE] bg-[#FCF2EF] px-3.5 py-3 text-xs text-[#9E3C2B] flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle size={15} className="shrink-0" />
              <div className="min-w-0">
                <span className="font-semibold">Historical data unavailable: </span>
                <span className="break-words">{errorMessage}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="shrink-0 rounded-full border border-[#DDB5AA] bg-white px-3 py-1 text-[11px] font-semibold text-[#9E3C2B] cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* 7. EXACT FIVE ANNUAL KPI CARDS */}
        <section
          aria-label="Annual environmental summary metrics"
          className={`flex gap-2 overflow-x-auto snap-x pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden transition-opacity duration-200 ${
            isUpdating ? "opacity-75" : "opacity-100"
          }`}
        >
          {loading && !payload ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="min-w-[106px] flex-1 h-[108px] rounded-2xl border border-[#E1DFD3] bg-[#FCFAF3] p-2.5 animate-pulse shrink-0"
              >
                <div className="h-6 w-6 rounded-lg bg-[#EAE7DC]" />
                <div className="mt-2 h-2.5 w-14 rounded bg-[#EAE7DC]" />
                <div className="mt-1.5 h-4 w-16 rounded bg-[#E1DFD3]" />
              </div>
            ))
          ) : payload ? (
            <>
              {/* CARD 1: Max Temp */}
              <button
                type="button"
                onClick={() =>
                  setActiveKpiDetail({
                    title: "Annual Maximum Temperature",
                    value:
                      payload.annualSummary.maxTempC !== null
                        ? `${payload.annualSummary.maxTempC.toFixed(1)} °C`
                        : "N/A",
                    delta: payload.cardDeltas.maxTemp,
                    methodology: payload.annualSummary.maxTempDate
                      ? `Maximum valid daily air_temp_max_c recorded on ${payload.annualSummary.maxTempDate}.`
                      : "Maximum valid daily maximum air temperature for the calendar year.",
                    provenanceLabel: payload.provenance.badgeLabel,
                  })
                }
                className="min-w-[106px] flex-1 snap-start rounded-2xl border border-[#E1DFD3] bg-[#FCFAF3] p-2.5 text-left shadow-[0_2px_8px_-4px_rgba(37,41,54,0.05)] flex flex-col justify-between gap-1.5 cursor-pointer active:scale-[0.98] transition-transform"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FCEFE6] text-[#D16C32]">
                  <Thermometer size={14} />
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-[#656C63] truncate">Max Temp</div>
                  <div className="mt-0.5 text-[15px] font-bold tracking-tight text-[#D16C32] tabular-nums leading-tight">
                    {payload.annualSummary.maxTempC !== null
                      ? `${payload.annualSummary.maxTempC.toFixed(1)} °C`
                      : "N/A"}
                  </div>
                </div>
                <div className="flex flex-col items-start gap-0.5">
                  <MobileDeltaPill delta={payload.cardDeltas.maxTemp} tone="warm_up_bad" />
                  <span className="text-[9.5px] font-medium text-[#656C63]">
                    {payload.cardDeltas.maxTemp.comparisonLabel}
                  </span>
                </div>
              </button>

              {/* CARD 2: Total Rainfall */}
              <button
                type="button"
                onClick={() =>
                  setActiveKpiDetail({
                    title: "Annual Total Rainfall",
                    value:
                      payload.annualSummary.totalRainfallMm !== null
                        ? `${Math.round(payload.annualSummary.totalRainfallMm).toLocaleString("en-IN")} mm`
                        : "N/A",
                    delta: payload.cardDeltas.totalRainfall,
                    methodology:
                      "Sum of valid daily rainfall records across the selected calendar year without double-counting.",
                    provenanceLabel: payload.provenance.badgeLabel,
                  })
                }
                className="min-w-[106px] flex-1 snap-start rounded-2xl border border-[#E1DFD3] bg-[#FCFAF3] p-2.5 text-left shadow-[0_2px_8px_-4px_rgba(37,41,54,0.05)] flex flex-col justify-between gap-1.5 cursor-pointer active:scale-[0.98] transition-transform"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#EAF2FB] text-[#528ACB]">
                  <Droplet size={14} />
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-[#656C63] truncate">
                    Total Rainfall
                  </div>
                  <div className="mt-0.5 text-[15px] font-bold tracking-tight text-[#3E7EC8] tabular-nums leading-tight">
                    {payload.annualSummary.totalRainfallMm !== null
                      ? `${Math.round(payload.annualSummary.totalRainfallMm).toLocaleString("en-IN")} mm`
                      : "N/A"}
                  </div>
                </div>
                <div className="flex flex-col items-start gap-0.5">
                  <MobileDeltaPill delta={payload.cardDeltas.totalRainfall} tone="rain_neutral" />
                  <span className="text-[9.5px] font-medium text-[#656C63]">
                    {payload.cardDeltas.totalRainfall.comparisonLabel}
                  </span>
                </div>
              </button>

              {/* CARD 3: Particulate AQI (Estimated) */}
              <button
                type="button"
                onClick={() =>
                  setActiveKpiDetail({
                    title:
                      payload.annualSummary.particulateAqiEst !== null
                        ? "Particulate AQI (Estimated)"
                        : "Particulate AQI (Unavailable)",
                    value:
                      payload.annualSummary.particulateAqiEst !== null
                        ? String(payload.annualSummary.particulateAqiEst)
                        : "N/A",
                    delta: payload.cardDeltas.aqi,
                    methodology:
                      payload.provenance.aqiMethodologyNote ??
                      "Particulate AQI estimate computed from PM2.5 and PM10 using 24-hr NAQI breakpoints (not official CPCB AQI). Unavailable in ERA5 reanalysis.",
                    provenanceLabel: payload.provenance.badgeLabel,
                  })
                }
                className="min-w-[106px] flex-1 snap-start rounded-2xl border border-[#E1DFD3] bg-[#FCFAF3] p-2.5 text-left shadow-[0_2px_8px_-4px_rgba(37,41,54,0.05)] flex flex-col justify-between gap-1.5 cursor-pointer active:scale-[0.98] transition-transform"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#EBF4EC] text-[#4E7950]">
                  <Wind size={14} />
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-[#656C63] truncate">
                    Particulate AQI*
                  </div>
                  <div className="mt-0.5 text-[15px] font-bold tracking-tight text-[#4E7950] tabular-nums leading-tight">
                    {payload.annualSummary.particulateAqiEst !== null
                      ? payload.annualSummary.particulateAqiEst
                      : "N/A"}
                  </div>
                </div>
                <div className="flex flex-col items-start gap-0.5">
                  <MobileDeltaPill delta={payload.cardDeltas.aqi} tone="aqi_down_good" />
                  <span className="text-[9.5px] font-medium text-[#656C63]">
                    {payload.annualSummary.avgPm25UgM3 !== null
                      ? payload.cardDeltas.aqi.comparisonLabel
                      : "Not in ERA5"}
                  </span>
                </div>
              </button>

              {/* CARD 4: NDVI Proxy */}
              <button
                type="button"
                onClick={() =>
                  setActiveKpiDetail({
                    title: "Annual Mean NDVI Proxy",
                    value:
                      payload.annualSummary.ndviProxy !== null
                        ? payload.annualSummary.ndviProxy.toFixed(2)
                        : "N/A",
                    delta: payload.cardDeltas.ndvi,
                    methodology: payload.provenance.isSynthetic
                      ? "Annual arithmetic mean of valid monthly synthetic NDVI proxy records (-1 to 1) in the development archive."
                      : "Satellite NDVI proxy is unavailable in Open-Meteo ERA5 weather reanalysis.",
                    provenanceLabel: payload.provenance.badgeLabel,
                  })
                }
                className="min-w-[106px] flex-1 snap-start rounded-2xl border border-[#E1DFD3] bg-[#FCFAF3] p-2.5 text-left shadow-[0_2px_8px_-4px_rgba(37,41,54,0.05)] flex flex-col justify-between gap-1.5 cursor-pointer active:scale-[0.98] transition-transform"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#EEF5E7] text-[#4E7950]">
                  <Leaf size={14} />
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-[#656C63] truncate">
                    NDVI Proxy
                  </div>
                  <div className="mt-0.5 text-[15px] font-bold tracking-tight text-[#4E7950] tabular-nums leading-tight">
                    {payload.annualSummary.ndviProxy !== null
                      ? payload.annualSummary.ndviProxy.toFixed(2)
                      : "N/A"}
                  </div>
                </div>
                <div className="flex flex-col items-start gap-0.5">
                  <MobileDeltaPill delta={payload.cardDeltas.ndvi} tone="veg_up_good" />
                  <span className="text-[9.5px] font-medium text-[#656C63]">
                    {payload.annualSummary.ndviProxy !== null
                      ? payload.cardDeltas.ndvi.comparisonLabel
                      : "Not in ERA5"}
                  </span>
                </div>
              </button>

              {/* CARD 5: High-Heat Days */}
              <button
                type="button"
                onClick={() =>
                  setActiveKpiDetail({
                    title: `High-Heat Days (≥${HIGH_HEAT_THRESHOLD_C}°C)`,
                    value:
                      payload.annualSummary.highHeatDays !== null
                        ? String(payload.annualSummary.highHeatDays)
                        : "N/A",
                    delta: payload.cardDeltas.highHeatDays,
                    methodology: payload.provenance.highHeatThresholdNote,
                    provenanceLabel: payload.provenance.badgeLabel,
                  })
                }
                className="min-w-[106px] flex-1 snap-start rounded-2xl border border-[#E1DFD3] bg-[#FCFAF3] p-2.5 text-left shadow-[0_2px_8px_-4px_rgba(37,41,54,0.05)] flex flex-col justify-between gap-1.5 cursor-pointer active:scale-[0.98] transition-transform"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FCEFE6] text-[#D16C32]">
                  <Flame size={14} />
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-[#656C63] truncate">
                    High-Heat Days
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    <span className="text-[15px] font-bold tracking-tight text-[#D16C32] tabular-nums leading-tight">
                      {payload.annualSummary.highHeatDays !== null
                        ? payload.annualSummary.highHeatDays
                        : "N/A"}
                    </span>
                    <span className="text-[9px] font-medium text-[#656C63]">
                      ≥{HIGH_HEAT_THRESHOLD_C}°C
                    </span>
                  </div>
                </div>
                <div className="flex flex-col items-start gap-0.5">
                  <MobileDeltaPill delta={payload.cardDeltas.highHeatDays} tone="warm_up_bad" />
                  <span className="text-[9.5px] font-medium text-[#656C63]">
                    {payload.cardDeltas.highHeatDays.comparisonLabel}
                  </span>
                </div>
              </button>
            </>
          ) : null}
        </section>

        {/* 8, 9, 10, 11. SEASONAL TIMELINE (SUMMER -> MONSOON -> POST-MONSOON -> WINTER) */}
        <section
          aria-label="Seasonal climate timeline"
          className={`relative transition-opacity duration-200 ${
            isUpdating ? "opacity-75" : "opacity-100"
          }`}
        >
          {/* Thin vertical sage-green timeline */}
          <div
            className="absolute left-[7px] top-[28px] bottom-[28px] w-[2px] bg-[#86965F] rounded-full"
            aria-hidden="true"
          />

          <div className="space-y-3">
            {loading && !payload
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="flex items-start gap-2.5">
                    <span className="mt-6 h-4 w-4 rounded-full border-[2.5px] border-[#86965F] bg-[#F4F1E5] shrink-0 z-10" />
                    <div className="flex-1 h-[176px] rounded-2xl border border-[#E1DFD3] bg-[#FCFAF3] p-3 animate-pulse" />
                  </div>
                ))
              : seasonList.map((season) => (
                  <div key={season.id} className="flex items-start gap-2.5">
                    {/* Circular timeline marker */}
                    <span
                      className="mt-6 h-4 w-4 rounded-full border-[2.5px] border-[#86965F] bg-[#F4F1E5] shrink-0 z-10 shadow-2xs"
                      aria-hidden="true"
                    />

                    {/* Seasonal Card */}
                    <article
                      onClick={() => onSelectSeason(season)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          onSelectSeason(season)
                        }
                      }}
                      className="flex-1 min-w-0 rounded-2xl border border-[#E1DFD3] bg-[#FCFAF3] p-3 shadow-[0_3px_12px_-6px_rgba(37,41,54,0.08)] active:scale-[0.995] transition-all cursor-pointer"
                    >
                      <div className="flex flex-col sm:grid sm:grid-cols-[120px_1fr_185px] gap-2.5 sm:items-center">
                        {/* Upper part on mobile: Photo + Season Information side-by-side */}
                        <div className="flex items-start gap-2.5 sm:contents">
                          <div className="relative overflow-hidden rounded-xl border border-[#E1DFD3] h-[82px] w-[96px] sm:h-[98px] sm:w-full shrink-0 bg-[#ECEAE0]">
                            <img
                              src={season.imageSrc}
                              alt={season.imageAlt}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <SeasonIcon id={season.id} />
                              <h2 className="font-serif text-[16px] font-bold text-[#252936] leading-tight truncate">
                                {season.title}
                              </h2>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-medium text-[#656C63]">
                              <span>{season.periodLabel}</span>
                              {season.isPartialOrNonConsecutive && (
                                <span className="rounded bg-[#EFEAF9] px-1.5 py-0.2 text-[9px] font-semibold text-[#7563CC]">
                                  Non-consecutive
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[11px] leading-[1.4] text-[#424841] line-clamp-3">
                              {season.summary}
                            </p>
                          </div>
                        </div>

                        {/* Lower part on mobile (Right column on sm+): Compact Seasonal Chart */}
                        <div
                          className="min-w-0 border-t sm:border-t-0 sm:border-l border-[#E1DFD3]/80 pt-2 sm:pt-0 sm:pl-2.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="mb-1 flex items-center justify-between gap-1.5">
                            <span className="text-[10.5px] font-semibold text-[#252936] truncate">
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
        </section>

        {/* 12 & 13. COMPARE WITH PREVIOUS YEAR + NOTABLE EVENTS */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* 12. Compare with Previous Year */}
          <div className="rounded-2xl border border-[#E1DFD3] bg-[#FCFAF3] p-3.5 shadow-[0_3px_12px_-6px_rgba(37,41,54,0.07)]">
            <div className="flex items-center gap-2">
              <RefreshCw size={15} className="text-[#46664F] shrink-0" />
              <h2 className="font-serif text-[15.5px] font-bold text-[#252936]">
                Compare with Previous Year
              </h2>
            </div>
            <p className="mt-0.5 text-[11px] font-medium text-[#656C63]">
              {payload
                ? payload.previousYear
                  ? `${payload.selectedYear} vs ${payload.previousYear} (Annual)`
                  : `${payload.selectedYear} Baseline Year (2020 unavailable)`
                : "Annual comparison"}
            </p>

            <div className="mt-2.5 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="text-[10.5px] font-semibold text-[#656C63]">
                    <th className="pb-1.5 pr-1 font-medium" />
                    <th className="pb-1.5 px-1.5 text-center">
                      <span className="inline-block rounded-md bg-[#EFECE1] px-2 py-0.5 text-[10.5px] font-semibold text-[#424841]">
                        {payload?.previousYear ?? "—"}
                      </span>
                    </th>
                    <th className="pb-1.5 px-1.5 text-center bg-[#E3EAD9]/75 rounded-t-lg">
                      <span className="inline-block rounded-md bg-[#E3EAD9] px-2 py-0.5 text-[10.5px] font-bold text-[#46664F]">
                        {payload?.selectedYear ?? selectedYear}
                      </span>
                    </th>
                    <th className="pb-1.5 pl-1 text-right font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1DFD3]/70 text-[11.5px]">
                  {loading && !payload
                    ? Array.from({ length: 5 }).map((_, i) => (
                        <tr key={i}>
                          <td colSpan={4} className="py-2">
                            <div className="h-3.5 w-full rounded bg-[#EAE7DC] animate-pulse" />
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
                          <tr key={row.key}>
                            <td className="py-2 pr-1.5">
                              <div className="flex items-center gap-1.5 font-medium text-[#252936]">
                                <ComparisonRowIcon rowKey={row.key} />
                                <span className="truncate max-w-[115px]">{row.label}</span>
                              </div>
                            </td>
                            <td className="py-2 px-1.5 text-center font-mono text-[11px] text-[#656C63] tabular-nums">
                              {row.previousFormatted}
                            </td>
                            <td
                              className={`py-2 px-1.5 text-center font-mono text-[11px] font-bold text-[#252936] bg-[#E3EAD9]/75 tabular-nums ${
                                isLast ? "rounded-b-lg" : ""
                              }`}
                            >
                              {row.selectedFormatted}
                            </td>
                            <td className="py-2 pl-1.5 text-right">
                              <MobileDeltaPill delta={row.change} tone={tone} />
                            </td>
                          </tr>
                        )
                      })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 13. Notable Events ([Selected Year]) */}
          <div className="rounded-2xl border border-[#E1DFD3] bg-[#FCFAF3] p-3.5 shadow-[0_3px_12px_-6px_rgba(37,41,54,0.07)]">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E1DFD3]/80">
              <div className="flex items-center gap-2 min-w-0">
                <Calendar size={15} className="text-[#46664F] shrink-0" />
                <h2 className="font-serif text-[15.5px] font-bold text-[#252936] truncate">
                  Notable Events ({selectedYear})
                </h2>
              </div>
              {payload && (
                <span className="rounded-full bg-[#EFECE1] px-2 py-0.5 text-[9.5px] font-semibold text-[#656C63] shrink-0">
                  {payload.provenance.shortLabel}
                </span>
              )}
            </div>

            <div className="divide-y divide-[#E1DFD3]/70">
              {loading && !payload ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="py-2.5 flex items-center gap-2.5 animate-pulse">
                    <div className="h-5 w-16 rounded bg-[#EAE7DC]" />
                    <div className="flex-1 space-y-1">
                      <div className="h-3 w-24 rounded bg-[#EAE7DC]" />
                      <div className="h-2.5 w-36 rounded bg-[#F0EEE5]" />
                    </div>
                  </div>
                ))
              ) : payload && payload.notableEvents.length > 0 ? (
                payload.notableEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSelectEvent(ev)}
                    className="w-full py-2.5 flex items-center gap-2.5 text-left hover:bg-[#F4F1E5]/70 -mx-1.5 px-1.5 rounded-xl transition-colors cursor-pointer"
                  >
                    <EventCategoryBadge event={ev} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[12px] font-bold text-[#252936] truncate">
                        {ev.title}
                      </div>
                      <div className="text-[10.5px] text-[#424841] leading-snug line-clamp-2">
                        {ev.description}
                      </div>
                    </div>
                    <EventCategoryIcon category={ev.category} />
                  </button>
                ))
              ) : (
                <div className="py-4 text-center text-xs text-[#656C63]">
                  No qualifying extremes detected in this period.
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 14. CITY SELECTION SHORTCUTS */}
        <section className="space-y-2.5 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenLocationModal}
              className="inline-flex items-center gap-1 rounded-full px-1.5 py-1 text-[11.5px] font-semibold text-[#424841] cursor-pointer"
            >
              <MapPin size={13} className="text-[#656C63]" />
              <span>City:</span>
            </button>

            {quickCities.map((city) => {
              const isSelected =
                (city.cityId &&
                  selectedLocation.cityId &&
                  city.cityId === selectedLocation.cityId) ||
                city.name.toLowerCase() === selectedLocation.name.toLowerCase()
              return (
                <button
                  key={city.name}
                  type="button"
                  onClick={() => onSelectLocation(city)}
                  aria-pressed={isSelected}
                  className={`rounded-full px-3 py-1.5 text-[11.5px] transition-all cursor-pointer ${
                    isSelected
                      ? "bg-[#CA8042] text-white font-semibold shadow-xs"
                      : "bg-[#EAE7DC] text-[#252936] font-medium hover:bg-[#E1DFD3]"
                  }`}
                >
                  {city.name}
                </button>
              )
            })}

            {isCustomCity && (
              <button
                type="button"
                onClick={onOpenLocationModal}
                className="rounded-full bg-[#CA8042] text-white font-semibold px-3 py-1.5 text-[11.5px] shadow-xs cursor-pointer"
              >
                {selectedLocation.name}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenLocationModal}
              className="inline-flex items-center gap-1 rounded-full border border-[#E1DFD3] bg-[#FCFAF3] px-3 py-1.5 text-[11px] font-medium text-[#424841] hover:bg-[#EFECE1] cursor-pointer"
            >
              <Search size={11} className="text-[#46664F]" />
              <span>More India Cities</span>
            </button>
          </div>

          {/* 15. MONTHLY BREAKDOWN ACCESS */}
          <button
            type="button"
            disabled={!payload}
            onClick={() => onOpenBreakdown("table")}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#46664F] hover:bg-[#3A5642] disabled:opacity-50 text-white px-4 py-3 text-[13px] font-semibold shadow-sm transition-all cursor-pointer"
          >
            <BarChart3 size={15} />
            <span>View Monthly Breakdown</span>
            <ArrowRight size={15} />
          </button>
        </section>

        {/* Compact Provenance Footnote */}
        {payload && (
          <p className="text-[10px] leading-relaxed text-[#656C63] px-0.5">
            *{" "}
            {payload.provenance.isSynthetic
              ? `Particulate AQI (Est.) computed from daily PM2.5/PM10 (24-hr NAQI breakpoints; not official CPCB AQI). High-Heat Days use ≥${HIGH_HEAT_THRESHOLD_C}°C threshold. Synthetic 2021–2025 development archive (${payload.archiveStats.totalArchiveMonthlyRecords.toLocaleString("en-IN")} monthly · ${payload.archiveStats.totalArchiveDailyRecords.toLocaleString("en-IN")} daily rows across ${payload.supportedArchiveCities.length} cities).`
              : `Open-Meteo ECMWF ERA5 gridded reanalysis (2021–2025, CC BY 4.0). High-Heat Days use ≥${HIGH_HEAT_THRESHOLD_C}°C threshold. Satellite proxies & PM2.5 are unavailable in ERA5.`}
          </p>
        )}
      </div>

      {/* 16. FIXED MOBILE BOTTOM NAVIGATION */}
      <nav
        aria-label="Climate Echo mobile navigation"
        className="fixed bottom-0 inset-x-0 z-[9960] border-t border-[#E1DFD3] bg-[#FCFAF3]/95 backdrop-blur-md px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(37,41,54,0.06)]"
      >
        <div className="grid grid-cols-5 items-center gap-1 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => onNavigateTab?.("analytics")}
            className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[#656C63] hover:text-[#252936] active:scale-95 transition-all cursor-pointer"
          >
            <Home size={19} strokeWidth={1.8} />
            <span className="text-[10px] font-medium">Home</span>
          </button>

          <button
            type="button"
            disabled={!payload}
            onClick={() => onOpenBreakdown("matrix")}
            className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[#656C63] hover:text-[#252936] disabled:opacity-45 active:scale-95 transition-all cursor-pointer"
          >
            <BarChart3 size={19} strokeWidth={1.8} />
            <span className="text-[10px] font-medium">Analysis</span>
          </button>

          <button
            type="button"
            onClick={scrollToTop}
            aria-current="page"
            className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl bg-[#E3EAD9] text-[#46664F] active:scale-95 transition-all cursor-pointer"
          >
            <History size={19} strokeWidth={2.2} />
            <span className="text-[10px] font-bold">Climate Echo</span>
          </button>

          <button
            type="button"
            disabled={!payload}
            onClick={() => onOpenBreakdown("table")}
            className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[#656C63] hover:text-[#252936] disabled:opacity-45 active:scale-95 transition-all cursor-pointer"
          >
            <Layers size={19} strokeWidth={1.8} />
            <span className="text-[10px] font-medium">Data</span>
          </button>

          <button
            type="button"
            onClick={() => setMoreSheetOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[#656C63] hover:text-[#252936] active:scale-95 transition-all cursor-pointer"
          >
            <MoreHorizontal size={19} strokeWidth={1.8} />
            <span className="text-[10px] font-medium">More</span>
          </button>
        </div>
      </nav>

      {/* SHEET: KPI METRIC DETAIL */}
      {activeKpiDetail && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setActiveKpiDetail(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeKpiDetail.title}
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl bg-[#FCFAF3] border-t border-[#E1DFD3] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#656C63]">
                  {selectedLocation.name} · {selectedYear}
                </div>
                <h3 className="mt-0.5 font-serif text-lg font-bold text-[#252936]">
                  {activeKpiDetail.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveKpiDetail(null)}
                className="rounded-full p-1.5 text-[#656C63] hover:bg-[#EFECE1] cursor-pointer"
                aria-label="Close metric details"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[#E1DFD3] bg-[#F4F1E5] px-3.5 py-2.5">
              <span className="text-2xl font-bold text-[#252936] tabular-nums">
                {activeKpiDetail.value}
              </span>
              <span className="text-xs font-semibold text-[#46664F]">
                {activeKpiDetail.delta.formatted} ({activeKpiDetail.delta.comparisonLabel})
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#424841]">{activeKpiDetail.methodology}</p>
            <div className="text-[10.5px] text-[#656C63]">
              Source: {activeKpiDetail.provenanceLabel}
            </div>
          </div>
        </div>
      )}

      {/* SHEET: ARCHIVE NOTIFICATIONS & PROVENANCE */}
      {notificationsOpen && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setNotificationsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Archive status and provenance"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[82vh] overflow-y-auto rounded-t-3xl bg-[#FCFAF3] border-t border-[#E1DFD3] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell size={17} className="text-[#46664F]" />
                <h3 className="font-serif text-lg font-bold text-[#252936]">
                  Archive Status & Provenance
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                className="rounded-full p-1.5 text-[#656C63] hover:bg-[#EFECE1] cursor-pointer"
                aria-label="Close notifications"
              >
                <X size={18} />
              </button>
            </div>

            {payload ? (
              <div className="space-y-2.5 text-xs text-[#424841]">
                <div className="rounded-xl border border-[#E1DFD3] bg-[#F4F1E5] p-3 space-y-1">
                  <div className="font-bold text-[#252936]">{payload.provenance.badgeLabel}</div>
                  <p className="leading-relaxed">{provenanceSummaryText}</p>
                </div>
                <div className="rounded-xl border border-[#E1DFD3] bg-white p-3 space-y-1">
                  <div className="font-semibold text-[#252936]">Coverage & Limitations</div>
                  <ul className="list-disc pl-4 space-y-1 text-[11px] text-[#424841]">
                    {payload.provenance.limitations.map((lim, i) => (
                      <li key={i}>{lim}</li>
                    ))}
                  </ul>
                </div>
                {!showProvenanceBanner && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowProvenanceBanner(true)
                      setNotificationsOpen(false)
                    }}
                    className="w-full rounded-xl bg-[#46664F] py-2.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    Restore Provenance Banner
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#656C63]">Loading archive metadata...</p>
            )}
          </div>
        </div>
      )}

      {/* SHEET: MORE CLIMORA NAVIGATION */}
      {moreSheetOpen && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setMoreSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More Climora sections"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[82vh] overflow-y-auto rounded-t-3xl bg-[#FCFAF3] border-t border-[#E1DFD3] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Compass size={17} className="text-[#46664F]" />
                <h3 className="font-serif text-lg font-bold text-[#252936]">
                  Explore Climora
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                className="rounded-full p-1.5 text-[#656C63] hover:bg-[#EFECE1] cursor-pointer"
                aria-label="Close more menu"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { id: "analytics" as const, label: "Heat Pulse", icon: <LineChart size={15} /> },
                { id: "forecast" as const, label: "Safe Hours", icon: <Sun size={15} /> },
                { id: "map" as const, label: "Heat Map", icon: <MapIcon size={15} /> },
                { id: "air_quality" as const, label: "PureAir", icon: <Wind size={15} /> },
                { id: "rainfall" as const, label: "Rainfall", icon: <CloudRain size={15} /> },
                { id: "waterlogging" as const, label: "DrainSafe", icon: <Waves size={15} /> },
                { id: "hotspots" as const, label: "Risk Horizon", icon: <Flame size={15} /> },
                { id: "plan" as const, label: "Intervention Plan", icon: <Info size={15} /> },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false)
                    onNavigateTab?.(item.id)
                  }}
                  className="flex items-center gap-2 rounded-xl border border-[#E1DFD3] bg-[#F4F1E5] px-3 py-2.5 font-semibold text-[#252936] hover:bg-[#E3EAD9]/60 cursor-pointer text-left"
                >
                  <span className="text-[#46664F]">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>

            {onOpenIntro && (
              <button
                type="button"
                onClick={() => {
                  setMoreSheetOpen(false)
                  onOpenIntro()
                }}
                className="w-full rounded-xl border border-[#E1DFD3] bg-white py-2.5 text-xs font-semibold text-[#46664F] cursor-pointer"
              >
                Replay Climora Cinematic Intro
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
