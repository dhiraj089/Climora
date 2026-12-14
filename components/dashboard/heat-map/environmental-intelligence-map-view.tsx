"use client"

import React, { useState, useEffect, useCallback, useRef } from "react"
import dynamic from "next/dynamic"
import {
  Thermometer,
  Flame,
  Users,
  Leaf,
  Building2,
  CloudRain,
  Wind,
  Droplets,
  Filter,
  Calendar,
  MapPin,
  ArrowLeftRight,
  AlertTriangle,
  Snowflake,
  Target,
  Trees,
  Home,
  CloudDrizzle,
  ChevronRight,
  Info,
  X,
  CheckCircle2,
} from "lucide-react"
import type { HeatPulseHeaderSyncMeta } from "../analytics-tab-content"
import type {
  EnvironmentalMapLayer,
  HeatMapPayload,
  HeatMapPoint,
  HeatMapTimeMode,
  HeatSubVariable,
  MapSeverityTier,
} from "@/lib/environment/heat-map-types"
import { EarthIntelligenceMapClient } from "./earth-map-client"
import { RegionLandmarkArtwork } from "./region-landmark-artwork"
import { FiveYearPatternCard } from "./five-year-pattern-card"
import { MapLocationModal, type MapLocationPick } from "./map-location-modal"

const CitizenReportForm = dynamic(
  () => import("@/components/citizen/CitizenReportForm").then((m) => m.default),
  { ssr: false }
)

interface EnvironmentalIntelligenceMapViewProps {
  openLocationPickerSignal?: number
  onHeaderMetaChange?: (meta: HeatPulseHeaderSyncMeta) => void
  onNavigateTab?: (tab: "historical" | "plan") => void
}

const LAYER_BUTTONS: Array<{
  id: EnvironmentalMapLayer
  label: string
  activeBg: string
  icon: (active: boolean) => React.ReactNode
}> = [
  {
    id: "heat",
    label: "Heat",
    activeBg: "bg-[#DF6E35] border-[#C95C26] text-white shadow-[0_2px_8px_rgba(223,110,53,0.38)]",
    icon: (a) => <Flame size={13} className={a ? "text-white" : "text-[#DF6E35]"} />,
  },
  {
    id: "vegetation",
    label: "Vegetation",
    activeBg: "bg-[#52745D] border-[#42604C] text-white shadow-[0_2px_8px_rgba(82,116,93,0.36)]",
    icon: (a) => <Leaf size={13} className={a ? "text-white" : "text-[#52745D]"} />,
  },
  {
    id: "built_up",
    label: "Built-up",
    activeBg: "bg-[#9A6338] border-[#82512B] text-white shadow-[0_2px_8px_rgba(154,99,56,0.34)]",
    icon: (a) => <Building2 size={13} className={a ? "text-white" : "text-[#7A6A58]"} />,
  },
  {
    id: "rainfall",
    label: "Rainfall",
    activeBg: "bg-[#3C83A8] border-[#2E6B8B] text-white shadow-[0_2px_8px_rgba(60,131,168,0.34)]",
    icon: (a) => <CloudRain size={13} className={a ? "text-white" : "text-[#4D9DB9]"} />,
  },
  {
    id: "aqi",
    label: "AQI",
    activeBg: "bg-[#6C5496] border-[#57427D] text-white shadow-[0_2px_8px_rgba(108,84,150,0.34)]",
    icon: (a) => <Wind size={13} className={a ? "text-white" : "text-[#4D9DB9]"} />,
  },
  {
    id: "waterlogging",
    label: "Waterlogging",
    activeBg: "bg-[#2C7A96] border-[#216178] text-white shadow-[0_2px_8px_rgba(44,122,150,0.34)]",
    icon: (a) => <Droplets size={13} className={a ? "text-white" : "text-[#4D9DB9]"} />,
  },
]

const SEVERITY_LEGEND_ITEMS: Array<{
  tier: Exclude<MapSeverityTier, "unavailable">
  label: string
  color: string
}> = [
  { tier: "low", label: "Low", color: "#61AF50" },
  { tier: "moderate", label: "Moderate", color: "#F4CF43" },
  { tier: "high", label: "High", color: "#F28A24" },
  { tier: "severe", label: "Severe", color: "#E43B45" },
  { tier: "extreme", label: "Extreme", color: "#8A36B2" },
]

const MONTH_OPTIONS = [
  { value: 0, label: "All Months" },
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
]

function severityBadgeStyle(tier: MapSeverityTier): string {
  switch (tier) {
    case "low":
      return "bg-[#61AF50] text-white"
    case "moderate":
      return "bg-[#E9BD2C] text-[#262739]"
    case "high":
      return "bg-[#F28A24] text-white"
    case "severe":
      return "bg-[#D94048] text-white"
    case "extreme":
      return "bg-[#8A36B2] text-white"
    default:
      return "bg-[#94A3B8] text-white"
  }
}

function priorityPillStyle(
  priority: "High Priority" | "Medium Priority" | "Low Priority" | "Not Assessed"
): string {
  switch (priority) {
    case "High Priority":
      return "bg-[#FCE6E3] text-[#C43C35] border border-[#F5C5BE]"
    case "Medium Priority":
      return "bg-[#FCF1DF] text-[#B8681E] border border-[#F0D5AD]"
    case "Low Priority":
      return "bg-[#E8F3EB] text-[#356847] border border-[#C6DFCD]"
    default:
      return "bg-[#EFECE1] text-[#666A7A] border border-[#DCD8CB]"
  }
}

function formatCoordinate(val: number, pos: string, neg: string): string {
  return `${Math.abs(val).toFixed(4)}° ${val >= 0 ? pos : neg}`
}

export function EnvironmentalIntelligenceMapView({
  openLocationPickerSignal = 0,
  onHeaderMetaChange,
  onNavigateTab,
}: EnvironmentalIntelligenceMapViewProps) {
  // Filter & Layer State (single shared location state!)
  const [activeLayer, setActiveLayer] = useState<EnvironmentalMapLayer>("heat")
  const [heatSubVariable, setHeatSubVariable] = useState<HeatSubVariable>("air_temp")
  const [selectedState, setSelectedState] = useState<string>("")
  const [selectedCityId, setSelectedCityId] = useState<string>("")
  const [selectedLocality, setSelectedLocality] = useState<string>("")
  const [customCoords, setCustomCoords] = useState<{
    lat: number
    lon: number
    name: string
  } | null>(null)
  const [timeMode, setTimeMode] = useState<HeatMapTimeMode>("live")
  const [historicalYear, setHistoricalYear] = useState<number>(2025)
  const [historicalMonth, setHistoricalMonth] = useState<number>(5)
  const [fiveYearTrend, setFiveYearTrend] = useState<boolean>(true)
  const [syntheticDemoMode, setSyntheticDemoMode] = useState<boolean>(false)

  // Data & UI State
  const [payload, setPayload] = useState<HeatMapPayload | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [locationModalOpen, setLocationModalOpen] = useState<boolean>(false)
  const [legendInfoOpen, setLegendInfoOpen] = useState<boolean>(false)
  const [coolingInfoOpen, setCoolingInfoOpen] = useState<boolean>(false)
  const [severityInfoOpen, setSeverityInfoOpen] = useState<boolean>(false)
  const [citizenReportCoords, setCitizenReportCoords] = useState<{
    lat: number
    lon: number
  } | null>(null)
  const [greenPlannerOpen, setGreenPlannerOpen] = useState<boolean>(false)

  const abortRef = useRef<AbortController | null>(null)

  // Respond to header Eco-Shield click signal
  useEffect(() => {
    if (openLocationPickerSignal > 0) {
      setLocationModalOpen(true)
    }
  }, [openLocationPickerSignal])

  // Fetch map payload whenever filters, layer, or time changes
  const fetchMapData = useCallback(async () => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setLoading(true)
    setErrorMsg(null)

    try {
      const qs = new URLSearchParams()
      qs.set("layer", activeLayer)
      qs.set("heatSub", heatSubVariable)
      qs.set("timeMode", timeMode)
      qs.set("trend", String(fiveYearTrend))
      qs.set("demo", String(syntheticDemoMode || timeMode === "historical"))
      if (timeMode === "historical") {
        qs.set("year", String(historicalYear))
        qs.set("month", String(historicalMonth))
      }
      if (selectedState) qs.set("state", selectedState)
      if (selectedCityId) qs.set("cityId", selectedCityId)
      if (selectedLocality) qs.set("locality", selectedLocality)
      if (customCoords) {
        qs.set("lat", String(customCoords.lat))
        qs.set("lon", String(customCoords.lon))
        qs.set("name", customCoords.name)
      }

      const res = await fetch(`/api/environment/heat-map?${qs.toString()}`, {
        signal: controller.signal,
      })
      const json = await res.json()
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error?.message ?? "Unable to retrieve Environmental Intelligence Map data.")
      }
      const data = json as HeatMapPayload
      setPayload(data)

      if (onHeaderMetaChange) {
        onHeaderMetaChange(data.headerSync)
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return
      setErrorMsg(err instanceof Error ? err.message : "Failed to load map data.")
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [
    activeLayer,
    heatSubVariable,
    selectedState,
    selectedCityId,
    selectedLocality,
    customCoords,
    timeMode,
    historicalYear,
    historicalMonth,
    fiveYearTrend,
    syntheticDemoMode,
    onHeaderMetaChange,
  ])

  useEffect(() => {
    fetchMapData()
    return () => abortRef.current?.abort()
  }, [fetchMapData])

  // Handlers
  const handleSelectPoint = useCallback((pt: HeatMapPoint) => {
    setCustomCoords(null)
    setSelectedLocality("")
    setSelectedCityId(pt.locationId)
  }, [])

  const handleResetNational = useCallback(() => {
    setSelectedState("")
    setSelectedCityId("")
    setSelectedLocality("")
    setCustomCoords(null)
  }, [])

  const handleStateChange = useCallback((nextState: string) => {
    setSelectedState(nextState)
    setSelectedCityId("")
    setSelectedLocality("")
    setCustomCoords(null)
  }, [])

  const handleCityChange = useCallback((nextCityId: string) => {
    setSelectedCityId(nextCityId)
    setSelectedLocality("")
    setCustomCoords(null)
  }, [])

  const handleLocationModalPick = useCallback((pick: MapLocationPick) => {
    setSelectedLocality("")
    if (pick.state) setSelectedState(pick.state)
    else setSelectedState("")

    if (pick.cityId) {
      setSelectedCityId(pick.cityId)
      setCustomCoords(null)
    } else if (pick.lat != null && pick.lon != null) {
      setSelectedCityId("")
      setCustomCoords({ lat: pick.lat, lon: pick.lon, name: pick.name })
    }
  }, [])

  const handleLocateUser = useCallback((lat: number, lon: number) => {
    setSelectedState("")
    setSelectedCityId("")
    setSelectedLocality("")
    setCustomCoords({ lat, lon, name: "Current Location" })
  }, [])

  const summary = payload?.summaryCards
  const sel = payload?.selectedLocation

  return (
    <div className="space-y-2.5 text-[#262739]">
      {/* ══════════════════════════════════════════════════════════════════
          ROW 1: MAIN HEADER (LEFT) + EXACTLY FOUR SUMMARY CARDS (RIGHT)
         ══════════════════════════════════════════════════════════════════ */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
        <div className="min-w-0 shrink-0">
          <h1 className="font-serif text-[23px] sm:text-[26px] font-bold tracking-[-0.018em] text-[#262739] leading-tight">
            Environmental Intelligence Map
          </h1>
          <p className="mt-0.5 text-[12px] text-[#5C6070]">
            Live heat, environmental layers &amp; five-year trends across India.
          </p>
        </div>

        {/* Exactly 4 Compact Environmental Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 xl:flex-1 xl:max-w-[680px]">
          {/* CARD 1: CURRENT TEMPERATURE */}
          <div
            className="rounded-[12px] border border-[#E3DFD3] bg-[#FAF9F3] px-2.5 py-2 shadow-[0_2px_8px_-4px_rgba(38,39,57,0.08)]"
            title={summary?.currentTemperature.samplingMethod}
          >
            <div className="flex items-start gap-2">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FCECE6] text-[#DF6E35]">
                <Thermometer size={13} />
              </span>
              <div className="min-w-0">
                <div className="text-[10.5px] font-medium text-[#5C6070] truncate">
                  {summary?.currentTemperature.title ?? "India (Live)"}
                </div>
                <div className="text-[18px] font-bold text-[#262739] leading-tight tabular-nums mt-0.5">
                  {summary?.currentTemperature.valueFormatted ?? "—"}
                </div>
                <div
                  className={`text-[9.5px] font-semibold mt-0.5 truncate ${
                    summary?.currentTemperature.deltaFormatted
                      ? summary.currentTemperature.deltaPositiveIsWarm
                        ? "text-[#C43C35]"
                        : "text-[#3B7A57]"
                      : "text-[#6A6E7E]"
                  }`}
                >
                  {summary?.currentTemperature.sublabel ?? "Loading NWP feed…"}
                </div>
              </div>
            </div>
          </div>

          {/* CARD 2: ACTIVE HOTSPOTS / HIGH-HEAT MONITORING LOCATIONS */}
          <div
            className="rounded-[12px] border border-[#E3DFD3] bg-[#FAF9F3] px-2.5 py-2 shadow-[0_2px_8px_-4px_rgba(38,39,57,0.08)]"
            title={summary?.activeHotspots.thresholdDescription}
          >
            <div className="flex items-start gap-2">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FCE9E4] text-[#E47734]">
                <Flame size={13} />
              </span>
              <div className="min-w-0">
                <div className="text-[10.5px] font-medium text-[#5C6070] truncate">
                  {summary?.activeHotspots.title ?? "Active Hotspots"}
                </div>
                <div className="text-[18px] font-bold text-[#262739] leading-tight tabular-nums mt-0.5">
                  {summary?.activeHotspots.countFormatted ?? "—"}
                </div>
                <div className="text-[9.5px] font-semibold text-[#C45D28] mt-0.5 truncate">
                  {summary?.activeHotspots.sublabel ?? "Evaluating thresholds…"}
                </div>
              </div>
            </div>
          </div>

          {/* CARD 3: POPULATION AT HIGH RISK (Honest Not Assessed) */}
          <div
            className="rounded-[12px] border border-[#E3DFD3] bg-[#FAF9F3] px-2.5 py-2 shadow-[0_2px_8px_-4px_rgba(38,39,57,0.08)]"
            title={summary?.populationAtRisk.methodologyNote}
          >
            <div className="flex items-start gap-2">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFEBF7] text-[#6D5A99]">
                <Users size={13} />
              </span>
              <div className="min-w-0">
                <div className="text-[10.5px] font-medium text-[#5C6070] truncate">
                  {summary?.populationAtRisk.title ?? "Population at High Risk"}
                </div>
                <div className="text-[14px] font-bold text-[#262739] leading-tight mt-1 whitespace-nowrap">
                  {summary?.populationAtRisk.valueFormatted ?? "Not Assessed"}
                </div>
                <div className="text-[9.5px] text-[#6A6E7E] mt-0.5 truncate">
                  {summary?.populationAtRisk.sublabel ?? "Exposure layer unavailable"}
                </div>
              </div>
            </div>
          </div>

          {/* CARD 4: MEAN VEGETATION (NDVI) */}
          <div
            className="rounded-[12px] border border-[#E3DFD3] bg-[#FAF9F3] px-2.5 py-2 shadow-[0_2px_8px_-4px_rgba(38,39,57,0.08)]"
            title={summary?.meanVegetationNdvi.source}
          >
            <div className="flex items-start gap-2">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F3EB] text-[#52745D]">
                <Leaf size={13} />
              </span>
              <div className="min-w-0">
                <div className="text-[10.5px] font-medium text-[#5C6070] truncate">
                  {summary?.meanVegetationNdvi.title ?? "Mean Vegetation (NDVI)"}
                </div>
                <div className="text-[14px] sm:text-[15px] font-bold text-[#262739] leading-tight tabular-nums mt-1 whitespace-nowrap">
                  {summary?.meanVegetationNdvi.valueFormatted ?? "Not Assessed"}
                </div>
                <div className="text-[9.5px] font-medium text-[#52745D] mt-0.5 truncate">
                  {summary?.meanVegetationNdvi.sublabel ?? "GEE satellite pending"}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          ROW 2: SIX ENVIRONMENTAL LAYERS (LEFT) + FIVE SEVERITY LEVELS (RIGHT)
         ══════════════════════════════════════════════════════════════════ */}
      <div className="rounded-[13px] border border-[#E3DFD3] bg-[#FAF9F3] px-3.5 py-2.5 shadow-[0_2px_8px_-4px_rgba(38,39,57,0.06)]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Left: 6 Environmental Layer Buttons */}
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#262739]">
              <span>Layers</span>
              <span className="font-normal text-[#6B6F80]">(Environmental View)</span>
              <button
                type="button"
                onClick={() => setLegendInfoOpen((v) => !v)}
                className="text-[#787C8E] hover:text-[#262739] cursor-pointer"
                title="Inspect layer methodology, source & classification"
                aria-label="Layer methodology info"
              >
                <Info size={12} />
              </button>
              {activeLayer === "heat" && (
                <span className="ml-1 inline-flex items-center rounded-md border border-[#E3DFD3] bg-[#F3F1E7] p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setHeatSubVariable("air_temp")}
                    className={`rounded px-1.5 py-0.5 font-semibold transition-colors cursor-pointer ${
                      heatSubVariable === "air_temp"
                        ? "bg-[#E47734] text-white"
                        : "text-[#5C6070] hover:text-[#262739]"
                    }`}
                  >
                    Air Temp
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeatSubVariable("lst")}
                    className={`rounded px-1.5 py-0.5 font-semibold transition-colors cursor-pointer ${
                      heatSubVariable === "lst"
                        ? "bg-[#E47734] text-white"
                        : "text-[#5C6070] hover:text-[#262739]"
                    }`}
                  >
                    LST
                  </button>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 custom-scrollbar">
              {LAYER_BUTTONS.map((btn) => {
                const isActive = activeLayer === btn.id
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setActiveLayer(btn.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
                      isActive
                        ? btn.activeBg
                        : "border-[#E1DDD0] bg-[#FFFFFF] text-[#3D405B] hover:bg-[#F3F1E7] hover:border-[#CFCAB9]"
                    }`}
                    aria-pressed={isActive}
                  >
                    {btn.icon(isActive)}
                    <span>{btn.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Right: 5 Severity Levels Legend */}
          <div className="space-y-1.5 lg:border-l lg:border-[#E6E2D6] lg:pl-4 shrink-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#262739]">
              <span>Severity</span>
              <span className="font-normal text-[#6B6F80]">(Live + 5-Year Trend)</span>
              <button
                type="button"
                onClick={() => setLegendInfoOpen((v) => !v)}
                className="text-[#787C8E] hover:text-[#262739] cursor-pointer"
                title="View exact per-layer scientific severity thresholds"
                aria-label="Severity thresholds info"
              >
                <Info size={12} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3.5 text-[12px] font-medium text-[#3D405B]">
              {SEVERITY_LEGEND_ITEMS.map((item) => {
                const rule = payload?.legend.thresholds.find((t) => t.tier === item.tier)
                return (
                  <span
                    key={item.tier}
                    className="inline-flex items-center gap-1.5"
                    title={rule ? `${item.label}: ${rule.criteria}` : item.label}
                  >
                    <span
                      className="h-3 w-3 rounded-full shrink-0 shadow-xs"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{item.label}</span>
                  </span>
                )
              })}
            </div>
          </div>
        </div>

        {/* Expandable Layer & Threshold Criteria Disclosure */}
        {legendInfoOpen && payload && (
          <div className="mt-2.5 rounded-xl border border-[#E5E0D3] bg-[#F3F1E7] p-3 text-[11px] text-[#4A4E60] space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-bold text-[#262739]">{payload.legend.title}</span>{" "}
                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#52745D] border border-[#D8D4C7] ml-1">
                  {payload.legend.classification}
                </span>
                <div className="text-[10.5px] text-[#646879] mt-0.5">
                  Source: {payload.legend.source}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLegendInfoOpen(false)}
                className="text-[#6B6F80] hover:text-[#262739] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
            <p className="leading-relaxed">{payload.legend.methodologyNote}</p>
            <div className="flex flex-wrap gap-2 pt-0.5">
              {payload.legend.thresholds.map((t) => (
                <span
                  key={t.tier}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#DFDBD0] bg-white px-2 py-0.5 text-[10.5px]"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: t.color }}
                  />
                  <strong>{t.label}:</strong> {t.criteria}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DFDBD0] bg-white px-2 py-0.5 text-[10.5px]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#94A3B8]" />
                <strong>Missing/Unavailable:</strong> Neutral (never shown as Low)
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          ROW 3: INDIA-WIDE GEOGRAPHICAL FILTERS + TIME + 5-YEAR TREND TOGGLE
         ══════════════════════════════════════════════════════════════════ */}
      <div className="rounded-[12px] border border-[#E3DFD3] bg-[#FAF9F3] px-3 py-1.5 shadow-[0_2px_8px_-4px_rgba(38,39,57,0.06)]">
        <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-1.5">
          {/* Left: Geographical Filters */}
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#262739] mr-0.5 shrink-0">
              <Filter size={12} className="text-[#52745D]" />
              <span>Filters</span>
            </span>

            {/* National: India */}
            <button
              type="button"
              onClick={handleResetNational}
              className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                !selectedState && !selectedCityId && !customCoords
                  ? "border-[#52745D]/50 bg-[#EEF4F0] text-[#262739] font-semibold"
                  : "border-[#DCD8CB] bg-white text-[#3D405B] hover:bg-[#F3F1E7]"
              }`}
              title="Reset to National India view"
            >
              <span className="text-[#6E7282] mr-1">National:</span>
              <span className="font-semibold">India</span>
            </button>

            {/* State: All States (All 28 States + 8 UTs) */}
            <label className="inline-flex items-center rounded-lg border border-[#DCD8CB] bg-white px-2 py-1 text-[11px] text-[#262739] focus-within:border-[#52745D]">
              <span className="text-[#6E7282] mr-1 shrink-0">State:</span>
              <select
                value={selectedState}
                onChange={(e) => handleStateChange(e.target.value)}
                aria-label="Filter by Indian State or Union Territory"
                className="bg-transparent font-semibold text-[#262739] focus:outline-none max-w-[104px] cursor-pointer"
              >
                <option value="">All States</option>
                {(payload?.availableStates ?? []).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>

            {/* City: All Cities */}
            <label className="inline-flex items-center rounded-lg border border-[#DCD8CB] bg-white px-2 py-1 text-[11px] text-[#262739] focus-within:border-[#52745D]">
              <span className="text-[#6E7282] mr-1 shrink-0">City:</span>
              <select
                value={selectedCityId}
                onChange={(e) => handleCityChange(e.target.value)}
                aria-label="Filter by City"
                className="bg-transparent font-semibold text-[#262739] focus:outline-none max-w-[100px] cursor-pointer"
              >
                <option value="">All Cities</option>
                {(payload?.availableCitiesInScope ?? []).map((c) => (
                  <option key={c.locationId} value={c.locationId}>
                    {c.city}
                  </option>
                ))}
              </select>
            </label>

            {/* Locality: All Localities */}
            <label className="inline-flex items-center rounded-lg border border-[#DCD8CB] bg-white px-2 py-1 text-[11px] text-[#262739] focus-within:border-[#52745D]">
              <span className="text-[#6E7282] mr-1 shrink-0">Locality:</span>
              <select
                value={selectedLocality}
                onChange={(e) => setSelectedLocality(e.target.value)}
                aria-label="Filter by Locality"
                disabled={(payload?.availableLocalities.length ?? 0) === 0}
                className="bg-transparent font-semibold text-[#262739] focus:outline-none max-w-[96px] disabled:text-[#8E92A2] cursor-pointer"
              >
                <option value="">All Localities</option>
                {(payload?.availableLocalities ?? []).map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Right: Time Selector + Historical Year/Month + 5-Year Trend Toggle */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <label className="inline-flex items-center gap-1 rounded-lg border border-[#DCD8CB] bg-white px-2 py-1 text-[11px] text-[#262739] focus-within:border-[#52745D]">
              <Calendar size={11} className="text-[#52745D] shrink-0" />
              <span className="text-[#6E7282]">Time:</span>
              {timeMode === "live" && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#46A065] shrink-0" />
              )}
              <select
                value={timeMode}
                onChange={(e) => {
                  const next = e.target.value as HeatMapTimeMode
                  setTimeMode(next)
                  if (next === "historical") setSyntheticDemoMode(true)
                }}
                aria-label="Select Time Period"
                className="bg-transparent font-semibold text-[#262739] focus:outline-none cursor-pointer"
              >
                <option value="live">Live (Now)</option>
                <option value="yesterday">Previous Day</option>
                <option value="last7d">Last 7 Days</option>
                <option value="last30d">Last 30 Days</option>
                <option value="historical">Historical (2021–2025)</option>
              </select>
            </label>

            {timeMode === "historical" && (
              <>
                <select
                  value={historicalYear}
                  onChange={(e) => setHistoricalYear(Number(e.target.value))}
                  aria-label="Historical Year"
                  className="rounded-lg border border-[#E4B898] bg-[#FFF8F2] px-1.5 py-1 text-[11px] font-semibold text-[#9A4219] focus:outline-none cursor-pointer"
                >
                  {[2021, 2022, 2023, 2024, 2025].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                <select
                  value={historicalMonth}
                  onChange={(e) => setHistoricalMonth(Number(e.target.value))}
                  aria-label="Historical Month"
                  className="rounded-lg border border-[#E4B898] bg-[#FFF8F2] px-1.5 py-1 text-[11px] font-semibold text-[#9A4219] focus:outline-none cursor-pointer"
                >
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </>
            )}

            {/* 5-Year Trend Green Toggle Switch (Exact Reference Style) */}
            <button
              type="button"
              role="switch"
              aria-checked={fiveYearTrend}
              onClick={() => setFiveYearTrend((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD8CB] bg-white px-2 py-1 text-[11px] font-semibold text-[#262739] hover:bg-[#F3F1E7] transition-colors cursor-pointer shrink-0"
            >
              <span>5-Year Trend</span>
              <span
                className={`relative inline-flex h-[16px] w-[30px] items-center rounded-full transition-colors ${
                  fiveYearTrend ? "bg-[#46A065]" : "bg-[#C7C4B8]"
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${
                    fiveYearTrend ? "translate-x-[15px]" : "translate-x-[2px]"
                  }`}
                />
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Error State Banner if API temporarily unavailable */}
      {errorMsg && (
        <div className="rounded-xl border border-[#E8B7B0] bg-[#FDF1EF] px-4 py-2.5 text-xs text-[#9E2F29] flex items-center justify-between gap-2">
          <span className="font-medium">{errorMsg}</span>
          <button
            type="button"
            onClick={fetchMapData}
            className="rounded-md bg-[#C43C35] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#a9322c] cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          MAIN 2-COLUMN WORKSPACE: LEFT EARTH MAP (~62%) + RIGHT 5 PANELS (~38%)
         ══════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.62fr)_minmax(345px,1fr)] gap-3.5 items-start">
        {/* LEFT COLUMN: REAL INTERACTIVE WEBGL EARTH MAP */}
        <div className="min-w-0">
          {payload ? (
            <EarthIntelligenceMapClient
              payload={payload}
              activeLayer={activeLayer}
              heatSubVariable={heatSubVariable}
              fiveYearTrend={fiveYearTrend}
              syntheticDemoMode={syntheticDemoMode || timeMode === "historical"}
              isLoading={loading}
              onSelectPoint={handleSelectPoint}
              onChangeHeatSubVariable={setHeatSubVariable}
              onToggleSyntheticDemo={setSyntheticDemoMode}
              onLocateUser={handleLocateUser}
              onOpenCitizenReport={(coords) => setCitizenReportCoords(coords)}
              onOpenGreenPlanner={() => setGreenPlannerOpen(true)}
              onRecenterScope={handleResetNational}
            />
          ) : (
            <div className="w-full h-[540px] sm:h-[620px] lg:h-[750px] rounded-[16px] border border-[#D7D2C3] bg-[#0F2438] flex flex-col items-center justify-center gap-3 text-[#FAF9F3]">
              <div className="h-9 w-9 rounded-full border-3 border-[#E47734] border-t-transparent animate-spin" />
              <div className="text-xs font-medium text-[#FAF9F3]/85">
                Loading India-wide live environmental telemetry…
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: FIVE STACKED REFERENCE PANELS */}
        <div className="space-y-2.5 min-w-0">
          {/* ── PANEL 1: SELECTED LOCATION ── */}
          <section className="rounded-[14px] border border-[#E3DFD3] bg-[#FAF9F3] p-3 shadow-[0_2px_10px_-4px_rgba(38,39,57,0.08)]">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1.5">
                <MapPin size={15} className="text-[#52745D]" />
                <h2 className="font-serif text-[14px] font-bold text-[#262739]">
                  Selected Location
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLocationModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-[#DCD8CB] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#3D405B] hover:bg-[#F3F1E7] transition-colors cursor-pointer"
              >
                <ArrowLeftRight size={11} />
                <span>Change</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[17px] font-bold text-[#262739] leading-snug truncate">
                  {sel
                    ? `${sel.location.localityName ? `${sel.location.localityName}, ` : ""}${sel.location.cityName}${
                        sel.location.stateName ? `, ${sel.location.stateName}` : ""
                      }`
                    : "Loading…"}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] font-mono text-[#626678]">
                  <span>
                    Lat: {sel ? formatCoordinate(sel.location.latitude, "N", "S") : "—"}
                  </span>
                  <span>
                    Long: {sel ? formatCoordinate(sel.location.longitude, "E", "W") : "—"}
                  </span>
                  <span>
                    Elev:{" "}
                    {sel?.elevationMeters !== null && sel?.elevationMeters !== undefined
                      ? `${Math.round(sel.elevationMeters)} m`
                      : "N/A"}
                  </span>
                </div>
              </div>
              <RegionLandmarkArtwork regionKey={sel?.regionArtworkKey ?? "generic"} />
            </div>
          </section>

          {/* ── PANEL 2: SEVERITY LEVEL ── */}
          <section className="rounded-[14px] border border-[#E3DFD3] bg-[#FAF9F3] p-3 shadow-[0_2px_10px_-4px_rgba(38,39,57,0.08)]">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-1.5">
                <AlertTriangle size={15} className="text-[#E47734]" />
                <h2 className="font-serif text-[14px] font-bold text-[#262739]">
                  Severity Level
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSeverityInfoOpen((v) => !v)}
                className="text-[#787C8E] hover:text-[#262739] cursor-pointer"
                title="Scientific heat stress & severity disclaimer"
                aria-label="Severity Level info"
              >
                <Info size={13} />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 items-center">
              <div>
                <span
                  className={`inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-[13px] font-bold shadow-xs w-full text-center ${severityBadgeStyle(
                    sel?.severityCard.tier ?? "unavailable"
                  )}`}
                >
                  {sel?.severityCard.badgeLabel ?? "Loading"}
                </span>
              </div>

              <div className="px-1 border-l border-[#E7E3D7]">
                <div className="text-[10px] text-[#666A7A] leading-tight truncate">
                  {sel?.severityCard.metricTitle ?? "Thermal Stress"}
                </div>
                <div className="text-[17px] font-bold text-[#C43C35] tabular-nums leading-tight mt-0.5">
                  {sel?.severityCard.metricValueFormatted ?? "—"}
                </div>
              </div>

              <div className="px-1 border-l border-[#E7E3D7]">
                <div className="text-[10px] text-[#666A7A] leading-tight">
                  Risk to population
                </div>
                <div
                  className="text-[13px] font-bold text-[#4C5063] leading-tight mt-0.5"
                  title={sel?.severityCard.populationRiskNote}
                >
                  {sel?.severityCard.populationRiskLabel ?? "Not Assessed"}
                </div>
              </div>
            </div>

            <div className="mt-2.5 rounded-lg border border-[#F1D5CC] bg-[#FDF1EC] px-2.5 py-1.5 text-[10.5px] font-semibold text-[#9A3A2B] flex items-center justify-between gap-2">
              <span className="truncate">
                {sel?.severityCard.comparisonStripText ?? "Evaluating historical baseline…"}
              </span>
              <span className="text-[9.5px] font-mono uppercase text-[#7D4A3F] shrink-0">
                {sel?.severityCard.classification ?? ""}
              </span>
            </div>

            {severityInfoOpen && sel && (
              <div className="mt-2 rounded-lg bg-[#F3F1E7] border border-[#E4E0D3] p-2 text-[10px] leading-relaxed text-[#525668] space-y-1">
                <div>{sel.severityCard.disclaimer}</div>
                <div>{sel.severityCard.secondaryMetricNote}</div>
                <div>{sel.severityCard.populationRiskNote}</div>
              </div>
            )}
          </section>

          {/* ── PANEL 3: 5-YEAR PATTERN (2021–2025) ── */}
          {sel ? (
            <FiveYearPatternCard
              pattern={sel.fiveYearPattern}
              locationName={sel.location.displayName}
              onOpenClimateEcho={() => onNavigateTab?.("historical")}
            />
          ) : (
            <div className="h-[210px] rounded-[14px] border border-[#E3DFD3] bg-[#FAF9F3] animate-pulse" />
          )}

          {/* ── PANEL 4: COOLING POTENTIAL (EXACT 4 COMPACT SUBCARDS) ── */}
          <section className="rounded-[14px] border border-[#E3DFD3] bg-[#FAF9F3] p-3 shadow-[0_2px_10px_-4px_rgba(38,39,57,0.08)]">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5">
                <Snowflake size={15} className="text-[#4D9DB9]" />
                <h2 className="font-serif text-[14px] font-bold text-[#262739]">
                  Cooling Potential
                </h2>
                <button
                  type="button"
                  onClick={() => setCoolingInfoOpen((v) => !v)}
                  className="text-[#787C8E] hover:text-[#262739] cursor-pointer"
                  title="Cooling potential methodology & non-additive caveat"
                  aria-label="Cooling Potential info"
                >
                  <Info size={12} />
                </button>
              </div>
              <span className="rounded-full bg-[#EFECE1] px-2 py-0.5 text-[9.5px] font-semibold text-[#5B5F70]">
                {sel?.coolingPotential.classification === "EXPERIMENTAL_SCENARIO"
                  ? "Experimental Scenario"
                  : "Qualitative"}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(sel?.coolingPotential.cards ?? []).map((card) => {
                const isTotal = card.id === "total_potential"
                const icon =
                  card.id === "tree_canopy" ? (
                    <Trees size={12} className="text-[#52745D]" />
                  ) : card.id === "cool_roof" ? (
                    <Home size={12} className="text-[#4D9DB9]" />
                  ) : card.id === "blue_green" ? (
                    <Droplets size={12} className="text-[#4D9DB9]" />
                  ) : null

                return (
                  <div
                    key={card.id}
                    title={card.experimentalSensitivityNote ?? card.subtitle}
                    className={`rounded-lg border px-2 py-2 text-center flex flex-col justify-between ${
                      isTotal
                        ? "border-[#C5DEC9] bg-[#E8F3EB]"
                        : "border-[#E6E2D6] bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1 text-[9.5px] font-bold text-[#3D405B] leading-tight">
                      {icon}
                      <span className="truncate">{card.title}</span>
                    </div>
                    <div
                      className={`mt-1 text-[11.5px] font-bold leading-tight ${
                        card.statusLabel === "Not Assessed"
                          ? "text-[#5C6070]"
                          : "text-[#2F6A47]"
                      }`}
                    >
                      {card.statusLabel}
                    </div>
                    <div className="mt-1 text-[9px] text-[#6A6E7E] leading-tight line-clamp-2">
                      {card.experimentalSensitivityNote ?? card.subtitle}
                    </div>
                  </div>
                )
              })}
            </div>

            {coolingInfoOpen && sel && (
              <div className="mt-2 rounded-lg border border-[#E5E1D5] bg-[#F3F1E7] p-2 text-[10px] text-[#525668] space-y-1">
                <p>{sel.coolingPotential.methodologyNote}</p>
                <p className="font-semibold text-[#3D405B]">
                  {sel.coolingPotential.nonAdditiveDisclaimer}
                </p>
              </div>
            )}
          </section>

          {/* ── PANEL 5: RECOMMENDED INTERVENTION (3 ROWS + VIEW PLAN) ── */}
          <section className="rounded-[14px] border border-[#E3DFD3] bg-[#FAF9F3] p-3 shadow-[0_2px_10px_-4px_rgba(38,39,57,0.08)]">
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Target size={15} className="text-[#52745D] shrink-0" />
                  <h2 className="font-serif text-[14px] font-bold text-[#262739]">
                    Recommended Intervention
                  </h2>
                </div>
                <p className="text-[10.5px] text-[#666A7A] mt-0.5 leading-snug">
                  {sel?.recommendedInterventions.subtitle ??
                    "Based on available environmental conditions and historical risk analysis."}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigateTab?.("plan")}
                className="inline-flex items-center gap-0.5 rounded-md border border-[#DCD8CB] bg-[#F3F1E7] px-2 py-0.5 text-[11px] font-semibold text-[#3D405B] hover:bg-[#E9E6D9] transition-colors shrink-0 cursor-pointer"
              >
                <span>View Plan</span>
                <ChevronRight size={12} />
              </button>
            </div>

            <div className="divide-y divide-[#ECE8DC]">
              {(sel?.recommendedInterventions.rows ?? []).map((row) => {
                const iconEl =
                  row.id === "urban_greening" ? (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E7F3EA] text-[#3F7A52]">
                      <Trees size={16} />
                    </span>
                  ) : row.id === "cool_roofs" ? (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF1F8] text-[#3D72A6]">
                      <Home size={16} />
                    </span>
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E6F4F7] text-[#2F85A3]">
                      <CloudDrizzle size={16} />
                    </span>
                  )

                return (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-2.5 py-2 first:pt-1 last:pb-0"
                    title={row.basis}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {iconEl}
                      <div className="min-w-0">
                        <div className="text-[12px] font-bold text-[#262739] leading-snug truncate">
                          {row.title}
                        </div>
                        <div className="text-[10.5px] text-[#646879] leading-snug line-clamp-2">
                          {row.description}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold whitespace-nowrap shrink-0 ${priorityPillStyle(
                        row.priority
                      )}`}
                    >
                      {row.priority}
                    </span>
                  </div>
                )
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Waterlogging Readiness Honest Caveat Strip (visible when Waterlogging layer active) */}
      {activeLayer === "waterlogging" && sel && (
        <div className="rounded-xl border border-[#C6DCE6] bg-[#EFF7FA] px-4 py-3 text-[11.5px] text-[#294959] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <span className="font-bold">Waterlogging Readiness ({sel.location.displayName}): </span>
            <span>{sel.waterloggingReadiness.rainfallIndicatorCategory}</span>
            <span className="text-[#4B6B7A]">
              {" "}
              · {sel.waterloggingReadiness.observedIncidentsStatus}{" "}
              {sel.waterloggingReadiness.susceptibilityModelStatus}
            </span>
          </div>
        </div>
      )}

      {/* Compact Data Provenance Footer Line */}
      {payload && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E1D5] bg-[#FAF9F3]/80 px-3.5 py-2 text-[10.5px] text-[#646879]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              <strong>Active Source:</strong> {payload.legend.source} ({payload.legend.classification})
            </span>
            <span>·</span>
            <span>
              <strong>Coverage:</strong> {payload.serviceStatus.successfulCount}/
              {payload.serviceStatus.monitoredCount} monitored points across{" "}
              {payload.serviceStatus.representedStatesCount} states/UTs
            </span>
            <span>·</span>
            <span>
              <strong>Satellite GEE:</strong>{" "}
              {payload.serviceStatus.satelliteConfigured ? "Configured" : "Not Configured (Honest Mode)"}
            </span>
          </div>
          <span className="font-mono text-[10px] text-[#7A7E8F]">
            Synced{" "}
            {new Date(payload.serviceStatus.lastUpdatedAt).toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
              hour12: true,
            })}
          </span>
        </div>
      )}

      {/* ── INDIA-WIDE LOCATION SEARCH MODAL ── */}
      <MapLocationModal
        isOpen={locationModalOpen}
        currentLabel={sel?.location.displayName ?? "India"}
        onClose={() => setLocationModalOpen(false)}
        onPick={handleLocationModalPick}
      />

      {/* ── PRESERVED CITIZEN HOTSPOT REPORT MODAL (Unverified Citizen Report) ── */}
      {citizenReportCoords && (
        <div
          className="fixed inset-0 z-[9998] flex items-center justify-center bg-[#262739]/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Report Hotspot Issue"
          onClick={() => setCitizenReportCoords(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#DCD7C9] bg-[#FAF9F3] p-5 shadow-2xl max-h-[88vh] overflow-y-auto space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E1D5] pb-2.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#C45D28]">
                  Unverified Citizen Field Report
                </div>
                <h3 className="font-serif text-lg font-bold text-[#262739]">
                  Report Local Heat or Hazard Condition
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCitizenReportCoords(null)}
                className="rounded-lg border border-[#DCD8CB] p-1.5 text-[#5C6070] hover:bg-[#EFECE1] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
            <p className="text-[11px] text-[#5C6070]">
              Citizen reports are displayed separately as unverified observations and are never treated as confirmed satellite thermal hotspots or official emergency alerts.
            </p>
            <CitizenReportForm
              lat={citizenReportCoords.lat}
              lon={citizenReportCoords.lon}
              onClose={() => setCitizenReportCoords(null)}
            />
          </div>
        </div>
      )}

      {/* ── PRESERVED GREEN INFRASTRUCTURE PLANNER DRAWER MODAL ── */}
      {greenPlannerOpen && (
        <div
          className="fixed inset-0 z-[9998] flex items-center justify-center bg-[#262739]/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Green Infrastructure Planner"
          onClick={() => setGreenPlannerOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#DCD7C9] bg-[#FAF9F3] p-5 shadow-2xl space-y-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E1D5] pb-2.5">
              <div className="flex items-center gap-2">
                <Trees size={17} className="text-[#52745D]" />
                <h3 className="font-serif text-lg font-bold text-[#262739]">
                  Green Infrastructure Planner
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGreenPlannerOpen(false)}
                className="rounded-lg border border-[#DCD8CB] p-1.5 text-[#5C6070] hover:bg-[#EFECE1] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <p className="text-xs text-[#4C5063] leading-relaxed">
              The interactive parcel-level Green Infrastructure Planner &amp; budget optimization workflow is preserved in the <strong>Intervention Plan</strong> module with full ward-level placement, cooling simulation, and PDF export.
            </p>

            <div className="rounded-xl border border-[#C6DEC9] bg-[#EEF6F0] p-3 space-y-1.5 text-[11px] text-[#2F5940]">
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 size={13} />
                <span>Selected Context: {sel?.location.displayName ?? "India"}</span>
              </div>
              <div className="text-[#456D54]">
                Available interventions: Street Tree Canopy, Cool Roofs, Permeable &amp; Blue-Green Corridors.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setGreenPlannerOpen(false)}
                className="rounded-lg border border-[#DCD8CB] bg-white px-3 py-1.5 text-xs font-semibold text-[#3D405B] hover:bg-[#F3F1E7] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setGreenPlannerOpen(false)
                  onNavigateTab?.("plan")
                }}
                className="rounded-lg bg-[#52745D] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#42604C] cursor-pointer"
              >
                Open Intervention Plan →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
