"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronDown, ChevronUp, Info, MapPin, RefreshCw } from "lucide-react"
import { useIsDesktop } from "@/hooks/useIsDesktop"
import type { HeatPulseHeaderSyncMeta } from "./analytics-tab-content"
import {
  SafeHoursLocationModal,
  type SafeHoursSelectedLocation,
} from "./safe-hours-location-modal"
import {
  SafeHoursMobile,
  type SafeHoursMobileNavTabId,
} from "./safe-hours-mobile"
import {
  ALL_36_INDIA_REGIONS,
  getAllIndiaLocations,
  getLocationsForState,
  normalizeIndianRegionName,
} from "@/lib/environment/india-registry"
import {
  SAFE_HOURS_ACTIVITIES,
  findBestActivityWindows,
  suitabilityBadgeLabel,
  type DayPeriodKey,
  type SafeHoursActivityId,
  type SafeHoursPayload,
  type SafeHoursPeriodRow,
  type SuitabilityLevel,
} from "@/lib/environment/safe-hours-core"

interface Props {
  heatPulseEcoShieldLabel?: string | null
  openLocationPickerSignal?: number
  onHeaderMetaChange?: (meta: HeatPulseHeaderSyncMeta) => void
  onNavigateTab?: (tab: SafeHoursMobileNavTabId) => void
  onOpenMobileMenu?: () => void
  onOpenIntro?: () => void
}

function getBadgeStyle(level: SuitabilityLevel): string {
  switch (level) {
    case "best_time":
    case "fine":
      return "bg-[#D5E9D6] text-[#2B5A34]"
    case "caution":
      return "bg-[#F5E7AF] text-[#6B5416]"
    case "avoid":
      return "bg-[#F2C8C5] text-[#8B2D26]"
    case "unavailable":
    default:
      return "bg-[#E5E5DC] text-[#5F6169]"
  }
}

function formatPeriodTempDisplay(row: SafeHoursPeriodRow): string {
  if (row.startTempC === null && row.maxTempC === null) return "—"
  if (
    row.startTempC !== null &&
    row.endTempC !== null &&
    Math.abs(Math.round(row.endTempC) - Math.round(row.startTempC)) >= 2
  ) {
    return `${Math.round(row.startTempC)}° → ${Math.round(row.endTempC)}°`
  }
  const rep = row.maxTempC ?? row.startTempC ?? row.endTempC
  return rep !== null ? `${Math.round(rep)}°` : "—"
}

/**
 * Resolves initial location synchronization from Heat Pulse's ecoShieldLabel
 * without modifying Heat Pulse or using state/national averages for personal guidance.
 */
function deriveInitialLocationFromHeatPulse(label?: string | null): {
  location: SafeHoursSelectedLocation | null
  pendingStatePrompt: string | null
} {
  if (!label) {
    return {
      location: { cityId: "thane", name: "Thane", state: "Maharashtra" },
      pendingStatePrompt: null,
    }
  }
  const clean = label.replace(/\s*Eco-Shield$/i, "").trim()
  if (!clean || clean.toLowerCase() === "india") {
    return {
      location: { cityId: "thane", name: "Thane", state: "Maharashtra" },
      pendingStatePrompt: null,
    }
  }

  // Check if Heat Pulse was in State / UT mode
  const matchedRegion = normalizeIndianRegionName(clean)
  if (matchedRegion && clean.toLowerCase() !== "delhi") {
    return {
      location: null,
      pendingStatePrompt: matchedRegion,
    }
  }

  // Try matching a city from the nationwide India registry
  const allCities = getAllIndiaLocations()
  const matchedCity = allCities.find(
    (c) => c.cityName.toLowerCase() === clean.toLowerCase()
  )
  if (matchedCity) {
    return {
      location: {
        cityId: matchedCity.locationId,
        lat: matchedCity.latitude,
        lon: matchedCity.longitude,
        name: matchedCity.cityName,
        state: matchedCity.stateName,
      },
      pendingStatePrompt: null,
    }
  }

  return {
    location: { cityId: "thane", name: "Thane", state: "Maharashtra" },
    pendingStatePrompt: null,
  }
}

export function ForecastTabContent({
  heatPulseEcoShieldLabel,
  openLocationPickerSignal = 0,
  onHeaderMetaChange,
  onNavigateTab,
  onOpenMobileMenu,
  onOpenIntro,
}: Props) {
  const isDesktop = useIsDesktop()
  const initialSync = useMemo(
    () => deriveInitialLocationFromHeatPulse(heatPulseEcoShieldLabel),
    // Run only once on mount so user selections inside Safe Hours persist cleanly
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  const [selectedLoc, setSelectedLoc] = useState<SafeHoursSelectedLocation | null>(
    initialSync.location
  )
  const [pendingStatePrompt, setPendingStatePrompt] = useState<string | null>(
    initialSync.pendingStatePrompt
  )
  const [locationModalOpen, setLocationModalOpen] = useState(false)

  const [viewMode, setViewMode] = useState<"timeline" | "planner">("timeline")
  const [showHorizonInfo, setShowHorizonInfo] = useState(false)
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null)

  const [payload, setPayload] = useState<SafeHoursPayload | null>(null)
  const [loading, setLoading] = useState<boolean>(Boolean(initialSync.location))
  const [refreshing, setRefreshing] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Planner Mode state
  const [plannerActivity, setPlannerActivity] =
    useState<SafeHoursActivityId>("walking")
  const [plannerDate, setPlannerDate] = useState<string>("any")
  const [plannerPeriod, setPlannerPeriod] = useState<DayPeriodKey | "any">("any")
  const [plannerDuration, setPlannerDuration] = useState<number>(2)
  const [plannerFlexible, setPlannerFlexible] = useState<boolean>(true)
  const [plannerSubmitted, setPlannerSubmitted] = useState<boolean>(true)

  const abortRef = useRef<AbortController | null>(null)
  const reqSeqRef = useRef<number>(0)
  const lastSignalRef = useRef<number>(openLocationPickerSignal)
  const lastGeneratedAtRef = useRef<string | null>(null)

  // Open location picker when user clicks the header's "[Location] Eco-Shield" pill
  useEffect(() => {
    if (openLocationPickerSignal !== lastSignalRef.current) {
      lastSignalRef.current = openLocationPickerSignal
      setLocationModalOpen(true)
    }
  }, [openLocationPickerSignal])

  const fetchSafeHours = useCallback(
    async (loc: SafeHoursSelectedLocation, opts?: { refresh?: boolean }) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      const seq = ++reqSeqRef.current

      if (opts?.refresh) {
        setRefreshing(true)
      } else if (!payload) {
        setLoading(true)
      } else {
        setRefreshing(true)
      }
      setErrorMsg(null)

      try {
        const sp = new URLSearchParams()
        if (loc.lat != null && loc.lon != null) {
          sp.set("lat", String(loc.lat))
          sp.set("lon", String(loc.lon))
          sp.set("name", loc.name)
          if (loc.state) sp.set("state", loc.state)
        } else if (loc.cityId) {
          sp.set("cityId", loc.cityId)
        } else {
          sp.set("cityId", "thane")
        }
        if (opts?.refresh) {
          sp.set("refresh", "true")
        }

        const res = await fetch(`/api/environment/safe-hours?${sp.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        })
        const json = await res.json()
        if (seq !== reqSeqRef.current) return

        if (json?.data) {
          const next = json.data as SafeHoursPayload
          lastGeneratedAtRef.current = next.generatedAt
          setPayload(next)
          setExpandedRowId(null)

          const serviceState =
            next.horizon.returnedHours === 0
              ? "UNAVAILABLE"
              : next.provenance.weatherFreshness === "STALE" ||
                next.provenance.airQualityFreshness === "STALE"
              ? "STALE"
              : next.horizon.airQualityCoverageCount === 0
              ? "PARTIAL"
              : "LIVE"

          onHeaderMetaChange?.({
            ecoShieldLabel: `${next.location.cityName} Eco-Shield`,
            serviceState,
            serviceLabel:
              serviceState === "UNAVAILABLE"
                ? "Forecast Unavailable"
                : serviceState === "STALE"
                ? "Cached Forecast"
                : "Live Earth Pulse",
            lastUpdatedAt: next.generatedAt,
            banner: {
              kind:
                next.horizon.returnedHours === 0
                  ? "unavailable_status"
                  : next.advisory.severity === "info"
                  ? "neutral_status"
                  : "application_advisory",
              heading: next.advisory.heading,
              message: next.advisory.message,
              sourceNote:
                "Open-Meteo NWP & Copernicus CAMS (model-estimated). Official IMD/CPCB advisories always take priority.",
            },
          })
        } else {
          setErrorMsg(
            json?.error?.message ?? "Safe Hours forecast is temporarily unavailable."
          )
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return
        if (seq !== reqSeqRef.current) return
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Network error loading Safe Hours forecast."
        )
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onHeaderMetaChange]
  )

  useEffect(() => {
    if (selectedLoc) {
      fetchSafeHours(selectedLoc)
    }
    return () => {
      abortRef.current?.abort()
    }
  }, [selectedLoc, fetchSafeHours])

  // Auto-refresh every 15 minutes and when tab becomes visible if data is >15m old
  useEffect(() => {
    if (!selectedLoc) return
    const FIFTEEN_MIN_MS = 15 * 60 * 1000
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return
      fetchSafeHours(selectedLoc)
    }, FIFTEEN_MIN_MS)

    const onVisibility = () => {
      if (document.visibilityState === "visible" && lastGeneratedAtRef.current) {
        const ageMs = Date.now() - new Date(lastGeneratedAtRef.current).getTime()
        if (ageMs >= FIFTEEN_MIN_MS) {
          fetchSafeHours(selectedLoc)
        }
      }
    }
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      clearInterval(interval)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [selectedLoc, fetchSafeHours])

  const handleSelectLocation = useCallback((loc: SafeHoursSelectedLocation) => {
    setPendingStatePrompt(null)
    setSelectedLoc(loc)
  }, [])

  // Available dates in the 48h horizon for Planner dropdown
  const availableDates = useMemo(() => {
    if (!payload) return []
    const seen = new Map<string, string>()
    for (const h of payload.hourly) {
      if (!seen.has(h.dateKey)) {
        const d = new Date(`${h.dateKey}T12:00:00+05:30`)
        seen.set(
          h.dateKey,
          d.toLocaleDateString("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "short",
          })
        )
      }
    }
    return Array.from(seen.entries()).map(([key, label]) => ({ key, label }))
  }, [payload])

  // Compute Planner recommendation from actual 48h forecast data
  const plannerResult = useMemo(() => {
    if (!payload || !plannerSubmitted) return null
    return findBestActivityWindows(payload.hourly, {
      activityId: plannerActivity,
      durationHours: plannerDuration,
      preferredDate: plannerDate === "any" ? null : plannerDate,
      preferredPeriod: plannerPeriod,
      flexibleTiming: plannerFlexible,
    })
  }, [
    payload,
    plannerSubmitted,
    plannerActivity,
    plannerDuration,
    plannerDate,
    plannerPeriod,
    plannerFlexible,
  ])

  const statePromptCities = useMemo(() => {
    if (!pendingStatePrompt) return []
    return getLocationsForState(pendingStatePrompt)
  }, [pendingStatePrompt])

  // If Heat Pulse was in State mode, require/offer selecting a specific city first
  if (pendingStatePrompt && !selectedLoc) {
    return (
      <section className="mx-auto w-full max-w-[1160px] px-2 sm:px-6 lg:px-10 pt-6 pb-10 transition-opacity duration-300">
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#777982]">
          SAFE HOURS · {pendingStatePrompt.toUpperCase()}
        </div>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-normal text-[#30313F] leading-tight">
          Choose a specific city for personal outdoor guidance
        </h1>
        <p className="mt-3 text-sm text-[#5B5D66] max-w-2xl leading-relaxed">
          Heat Pulse is currently in <strong className="text-[#30313F]">{pendingStatePrompt}</strong> state view. Safe Hours never uses state-wide averages for personal activity timing — select a city or locality below to load its 48-hour forecast.
        </p>

        <div className="mt-6 border-t border-[#DCDDD0] pt-5 flex flex-wrap gap-2.5">
          {statePromptCities.map((c) => (
            <button
              key={c.locationId}
              type="button"
              onClick={() =>
                handleSelectLocation({
                  cityId: c.locationId,
                  lat: c.latitude,
                  lon: c.longitude,
                  name: c.cityName,
                  state: c.stateName,
                })
              }
              className="rounded-full border border-[#DCDDD0] bg-[#FAF9F1] px-4 py-2 text-sm font-medium text-[#30313F] hover:border-[#60765B] hover:bg-[#D5E9D6]/50 transition-colors cursor-pointer"
            >
              {c.cityName}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setLocationModalOpen(true)}
            className="rounded-full bg-[#60765B] px-4 py-2 text-sm font-medium text-white hover:bg-[#51654D] transition-colors cursor-pointer"
          >
            Search any Indian city…
          </button>
        </div>

        <SafeHoursLocationModal
          isOpen={locationModalOpen}
          currentLocationName={pendingStatePrompt}
          initialStateFilter={pendingStatePrompt}
          onClose={() => setLocationModalOpen(false)}
          onSelect={handleSelectLocation}
        />
      </section>
    )
  }

  const locationDisplayUpper = (
    payload?.location.cityName ??
    selectedLoc?.name ??
    "Thane"
  ).toUpperCase()
  const updatedTimeUpper = payload?.updatedTimeLabel
    ? payload.updatedTimeLabel.toUpperCase()
    : "LOADING"

  const heroHeadlineValue =
    loading && !payload
      ? "Calculating window…"
      : !payload || payload.hero.headlineStatus === "UNAVAILABLE"
      ? "Activity guidance temporarily unavailable."
      : payload.hero.headlineStatus === "NO_CLEAR_WINDOW"
      ? "No clearly lower-risk window identified."
      : payload.hero.recommendedWindow?.headlineLabel ??
        "No clearly lower-risk window identified."

  if (isDesktop === false) {
    return (
      <SafeHoursMobile
        payload={payload}
        selectedLoc={selectedLoc}
        loading={loading}
        refreshing={refreshing}
        errorMsg={errorMsg}
        onSelectLocation={handleSelectLocation}
        onRefresh={() => selectedLoc && fetchSafeHours(selectedLoc, { refresh: true })}
        onNavigateTab={onNavigateTab}
        onOpenMobileMenu={onOpenMobileMenu}
        onOpenIntro={onOpenIntro}
      />
    )
  }

  return (
      <section
        aria-label="Safe Hours 48-Hour Outdoor Planning"
        className="mx-auto w-full max-w-[1160px] px-2 sm:px-6 lg:px-10 pt-3 sm:pt-5 pb-8 text-[#30313F] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300"
      >
      {/* ── Top Editorial Hero + Right Controls ── */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
        <div className="min-w-0 max-w-[680px]">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.13em] text-[#777982]">
            <span>SAFE HOURS</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setLocationModalOpen(true)}
              className="inline-flex items-center gap-1 hover:text-[#30313F] hover:underline underline-offset-2 transition-colors cursor-pointer"
              title="Switch location across India"
            >
              <span>{locationDisplayUpper}</span>
            </button>
            <span aria-hidden="true">·</span>
            <span>UPDATED {updatedTimeUpper}</span>
          </div>

          <h1 className="mt-2 font-serif font-normal text-[34px] sm:text-[44px] lg:text-[48px] leading-[1.13] tracking-[-0.015em] text-[#30313F]">
            <span className="block">Best time to go out:</span>
            <span
              className={`block transition-opacity duration-200 ${
                refreshing ? "opacity-65" : "opacity-100"
              } ${
                payload?.hero.headlineStatus === "RECOMMENDED" || (loading && !payload)
                  ? "text-[#62785C]"
                  : "text-[#777982] text-[28px] sm:text-[34px] lg:text-[38px] mt-1"
              }`}
            >
              {heroHeadlineValue}
            </span>
          </h1>

          <p className="mt-3 text-[14px] sm:text-[15px] leading-[1.55] text-[#5B5D66]">
            Plan the next 48 hours by heat, rain and air quality.{" "}
            {payload ? payload.hero.outlookSentence : "Loading upcoming forecast conditions…"}
          </p>
        </div>

        {/* Top-Right Compact Pill Controls */}
        <div className="flex flex-wrap items-center gap-2.5 lg:pt-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowHorizonInfo((v) => !v)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              showHorizonInfo
                ? "border-[#60765B] bg-[#ECEAD9] text-[#30313F]"
                : "border-[#DCDDD0] bg-[#FAF9F1] text-[#30313F] hover:bg-[#EFECE0]"
            }`}
            aria-expanded={showHorizonInfo}
            title="Inspect 48-hour forecast horizon and data sources"
          >
            Next 48 Hours
          </button>

          <div
            className="inline-flex items-center rounded-full bg-[#EAE8DA] p-0.5 border border-[#DCDDD0]/80"
            role="tablist"
            aria-label="Safe Hours View Mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "timeline"}
              onClick={() => setViewMode("timeline")}
              className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                viewMode === "timeline"
                  ? "bg-[#60765B] text-white"
                  : "text-[#5A5C66] hover:text-[#30313F]"
              }`}
            >
              Timeline
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "planner"}
              onClick={() => setViewMode("planner")}
              className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                viewMode === "planner"
                  ? "bg-[#60765B] text-white"
                  : "text-[#5A5C66] hover:text-[#30313F]"
              }`}
            >
              Planner
            </button>
          </div>

          <button
            type="button"
            onClick={() => selectedLoc && fetchSafeHours(selectedLoc, { refresh: true })}
            disabled={refreshing || !selectedLoc}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCDDD0] bg-[#FAF9F1] px-3.5 py-1.5 text-xs font-medium text-[#30313F] hover:bg-[#EFECE0] disabled:opacity-50 transition-colors cursor-pointer"
            aria-label="Refresh 48-hour forecast"
          >
            {refreshing && <RefreshCw size={12} className="animate-spin text-[#60765B]" />}
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Collapsible Horizon & Provenance Drawer (hidden by default to preserve reference simplicity) */}
      {showHorizonInfo && payload && (
        <div className="mt-5 border-y border-[#DCDDD0] py-3.5 text-xs text-[#5B5D66] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="font-semibold text-[#30313F] flex items-center gap-1.5">
              <Info size={13} className="text-[#60765B]" />
              <span>
                {payload.location.displayName} ({payload.location.latitude.toFixed(2)}°N,{" "}
                {payload.location.longitude.toFixed(2)}°E) · {payload.horizon.returnedHours}h IST forecast
              </span>
            </div>
            <div>
              Weather: {payload.provenance.weatherProvider} ({payload.provenance.weatherFreshness}) · Air Quality:{" "}
              {payload.provenance.airQualityProvider} ({payload.provenance.airQualityFreshness}, US EPA AQI, model-estimated)
            </div>
            <div className="text-[#777982]">
              &ldquo;Best time&rdquo; and &ldquo;Fine&rdquo; indicate relative environmental suitability, not guaranteed personal safety. Official IMD &amp; CPCB warnings always take priority.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLocationModalOpen(true)}
            className="inline-flex items-center gap-1.5 self-start sm:self-center shrink-0 rounded-full border border-[#DCDDD0] bg-[#FAF9F1] px-3 py-1.5 text-xs font-medium text-[#30313F] hover:bg-[#EFECE0] transition-colors cursor-pointer"
          >
            <MapPin size={12} className="text-[#60765B]" />
            Change Location
          </button>
        </div>
      )}

      {/* Unavailable / Error Banner (preserves editorial structure with Retry) */}
      {errorMsg && (
        <div className="mt-6 border-y border-[#DCDDD0] py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm text-[#8B2D26]">
          <div>
            <span className="font-semibold">Forecast unavailable:</span> {errorMsg}
          </div>
          <button
            type="button"
            onClick={() => selectedLoc && fetchSafeHours(selectedLoc, { refresh: true })}
            className="self-start rounded-full border border-[#DCDDD0] bg-[#FAF9F1] px-4 py-1.5 text-xs font-semibold text-[#30313F] hover:bg-[#EFECE0] cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* ── TIMELINE MODE (DEFAULT — EXACT REFERENCE LAYOUT) ── */}
      {viewMode === "timeline" && (
        <div className="mt-9 sm:mt-10">
          {loading && !payload ? (
            /* Subtle Editorial Skeleton */
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-14 gap-y-10">
              {[0, 1].map((col) => (
                <div key={col}>
                  <div className="pb-3.5 border-b border-[#DCDDD0] flex items-baseline gap-3">
                    <div className="h-7 w-36 rounded bg-[#E5E4D6] animate-pulse" />
                    <div className="h-4 w-12 rounded bg-[#E5E4D6] animate-pulse" />
                  </div>
                  {[0, 1, 2, 3].map((row) => (
                    <div
                      key={row}
                      className="py-5 border-b border-[#DCDDD0]/80 grid grid-cols-4 gap-4 items-center"
                    >
                      <div className="space-y-1.5">
                        <div className="h-4 w-16 rounded bg-[#E5E4D6] animate-pulse" />
                        <div className="h-3 w-20 rounded bg-[#ECEAD9] animate-pulse" />
                      </div>
                      <div className="h-6 w-16 rounded bg-[#E5E4D6] animate-pulse" />
                      <div className="h-6 w-16 rounded-full bg-[#ECEAD9] animate-pulse" />
                      <div className="h-4 w-full rounded bg-[#ECEAD9] animate-pulse" />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : payload && payload.columns.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-14 gap-y-10">
              {payload.columns.map((col) => (
                <div key={col.id} className="min-w-0">
                  {/* Column Day Heading */}
                  <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[#DCDDD0]">
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <h2 className="font-serif font-normal text-[25px] sm:text-[27px] leading-tight text-[#30313F] truncate">
                        {col.dayName}
                      </h2>
                      <span className="text-[13px] font-normal text-[#777982] shrink-0">
                        {col.dateShort}
                      </span>
                    </div>
                    {col.spanNote && (
                      <span className="text-[11px] text-[#8E9099] shrink-0 hidden sm:inline">
                        {col.spanNote}
                      </span>
                    )}
                  </div>

                  {/* Day-Period Rows */}
                  <div>
                    {col.rows.map((row) => {
                      const isExpanded = expandedRowId === row.id
                      const tempText = formatPeriodTempDisplay(row)
                      return (
                        <div key={row.id} className="border-b border-[#DCDDD0]/80">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRowId(isExpanded ? null : row.id)
                            }
                            aria-expanded={isExpanded}
                            className="w-full text-left py-4 sm:py-[18px] transition-colors hover:bg-[#EAE8DA]/40 cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#60765B]"
                          >
                            <div className="grid grid-cols-[minmax(82px,0.92fr)_minmax(76px,0.9fr)_minmax(76px,0.82fr)_1.65fr] items-center gap-x-2.5 sm:gap-x-3 gap-y-1.5">
                              {/* Group 1: Period & Time */}
                              <div className="min-w-0">
                                <div className="text-[13.5px] sm:text-[14px] font-semibold text-[#30313F] leading-snug">
                                  {row.label}
                                </div>
                                <div className="text-[11.5px] text-[#777982] leading-snug mt-0.5">
                                  {row.timeRangeLabel}
                                  {row.dateNote ? ` · ${row.dateNote}` : ""}
                                </div>
                              </div>

                              {/* Group 2: Forecast Temperature */}
                              <div className="font-serif font-normal text-[19px] sm:text-[22px] leading-none text-[#30313F] tabular-nums whitespace-nowrap">
                                {tempText}
                              </div>

                              {/* Group 3: Suitability Badge */}
                              <div className="flex items-center">
                                <span
                                  className={`inline-flex items-center justify-center rounded-full px-2.5 sm:px-3 py-1 text-[11px] sm:text-[11.5px] font-semibold leading-none whitespace-nowrap transition-colors ${getBadgeStyle(
                                    row.suitability
                                  )}`}
                                  title="Relative environmental suitability based on heat, US AQI (CAMS), rain, wind, and UV — not a guarantee of personal safety."
                                >
                                  {row.badgeLabel}
                                </span>
                              </div>

                              {/* Group 4: Short Natural-Language Summary */}
                              <div className="col-span-4 sm:col-span-1 text-[12.5px] sm:text-[13px] leading-[1.45] text-[#5B5D66] flex items-start justify-between gap-2 pt-1 sm:pt-0">
                                <span>{row.summary}</span>
                                <span className="text-[#9A9C9E] shrink-0 mt-0.5 hidden sm:inline">
                                  {isExpanded ? (
                                    <ChevronUp size={13} />
                                  ) : (
                                    <ChevronDown size={13} />
                                  )}
                                </span>
                              </div>
                            </div>
                          </button>

                          {/* Expandable Hourly Breakdown (Collapsed by Default) */}
                          {isExpanded && row.hours.length > 0 && (
                            <div className="pb-4 pt-1 px-2 sm:px-3 bg-[#ECEAD9]/45">
                              <div className="overflow-x-auto">
                                <table className="w-full text-[11.5px] text-[#5B5D66] border-collapse">
                                  <thead>
                                    <tr className="border-b border-[#DCDDD0] text-[#777982] text-left">
                                      <th className="py-1.5 pr-3 font-medium">Time</th>
                                      <th className="py-1.5 px-2 font-medium">Temp</th>
                                      <th className="py-1.5 px-2 font-medium">Feels</th>
                                      <th className="py-1.5 px-2 font-medium">RH</th>
                                      <th className="py-1.5 px-2 font-medium">US AQI</th>
                                      <th className="py-1.5 px-2 font-medium">Rain</th>
                                      <th className="py-1.5 px-2 font-medium">Wind</th>
                                      <th className="py-1.5 pl-2 font-medium">UV</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[#DCDDD0]/50 tabular-nums">
                                    {row.hours.map((h) => (
                                      <tr key={h.time}>
                                        <td className="py-1.5 pr-3 font-medium text-[#30313F] whitespace-nowrap">
                                          {h.hourLabel}
                                        </td>
                                        <td className="py-1.5 px-2 whitespace-nowrap">
                                          {h.temperature2m !== null ? `${h.temperature2m}°C` : "—"}
                                        </td>
                                        <td className="py-1.5 px-2 whitespace-nowrap">
                                          {h.apparentTemperature !== null
                                            ? `${h.apparentTemperature}°C`
                                            : "—"}
                                        </td>
                                        <td className="py-1.5 px-2 whitespace-nowrap">
                                          {h.relativeHumidity2m !== null
                                            ? `${h.relativeHumidity2m}%`
                                            : "—"}
                                        </td>
                                        <td className="py-1.5 px-2 whitespace-nowrap">
                                          {h.usAqi !== null ? h.usAqi : "—"}
                                        </td>
                                        <td className="py-1.5 px-2 whitespace-nowrap">
                                          {h.rain !== null || h.precipitation !== null
                                            ? `${(h.rain ?? h.precipitation ?? 0).toFixed(1)} mm`
                                            : "—"}
                                          {h.precipitationProbability !== null
                                            ? ` (${h.precipitationProbability}%)`
                                            : ""}
                                        </td>
                                        <td className="py-1.5 px-2 whitespace-nowrap">
                                          {h.windSpeed10m !== null ? `${h.windSpeed10m} km/h` : "—"}
                                        </td>
                                        <td className="py-1.5 pl-2 whitespace-nowrap">
                                          {h.uvIndex !== null ? h.uvIndex.toFixed(1) : "—"}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* ── Compact Single-Line Bottom Forecast Summary ── */}
          {payload && (
            <div className="mt-8 pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-[13px] text-[#5B5D66]">
              <div className="flex flex-wrap items-center gap-x-7 gap-y-1.5">
                <span>
                  Peak{" "}
                  <strong className="font-semibold text-[#30313F] tabular-nums">
                    {payload.summary.peakTempC !== null
                      ? `${payload.summary.peakTempC}°C`
                      : "Unavailable"}
                  </strong>
                </span>
                <span
                  title={
                    payload.summary.worstUsAqiCategory
                      ? `${payload.summary.worstUsAqiCategory} — Copernicus CAMS model estimate`
                      : "Copernicus CAMS US EPA AQI"
                  }
                >
                  Worst AQI{" "}
                  <strong className="font-semibold text-[#30313F] tabular-nums">
                    {payload.summary.worstUsAqi !== null
                      ? `${payload.summary.worstUsAqi}`
                      : "Unavailable"}
                  </strong>
                  {payload.summary.worstUsAqi !== null && (
                    <span className="text-[11.5px] text-[#777982] ml-1">(US AQI)</span>
                  )}
                </span>
                <span>
                  Rain{" "}
                  <strong className="font-semibold text-[#30313F] tabular-nums">
                    {payload.summary.totalRain48hMm !== null
                      ? `${payload.summary.totalRain48hMm} mm`
                      : "Unavailable"}
                  </strong>
                </span>
                <span title={payload.summary.floodRiskNote}>
                  Flood risk{" "}
                  <strong className="font-semibold text-[#30313F]">
                    {payload.summary.floodRiskStatus}
                  </strong>
                </span>
              </div>

              <div className="text-[11px] text-[#8E9099]">
                Open-Meteo NWP &amp; CAMS (model-estimated) · Relative suitability only
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── PLANNER MODE (MINIMAL EDITORIAL ACTIVITY PLANNER) ── */}
      {viewMode === "planner" && (
        <div className="mt-9 sm:mt-10 border-t border-[#DCDDD0] pt-7 space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
            {/* Left: Activity & Preferences */}
            <div className="lg:col-span-6 space-y-6">
              <div>
                <h2 className="font-serif font-normal text-2xl text-[#30313F]">
                  Plan an outdoor activity
                </h2>
                <p className="mt-1 text-xs text-[#777982]">
                  Evaluates the upcoming 48-hour forecast for{" "}
                  <span className="font-medium text-[#30313F]">
                    {payload?.location.displayName ?? selectedLoc?.name ?? "selected location"}
                  </span>{" "}
                  using activity-specific heat, air quality, rain, wind, and UV thresholds.
                </p>
              </div>

              {/* Activity Selection */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#777982]">
                  Activity
                </div>
                <div className="flex flex-wrap gap-2">
                  {SAFE_HOURS_ACTIVITIES.map((act) => {
                    const active = plannerActivity === act.id
                    return (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => {
                          setPlannerActivity(act.id)
                          setPlannerSubmitted(true)
                        }}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer border ${
                          active
                            ? "border-[#60765B] bg-[#60765B] text-white"
                            : "border-[#DCDDD0] bg-[#FAF9F1] text-[#30313F] hover:bg-[#EFECE0]"
                        }`}
                      >
                        {act.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Optional Preferences */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 border-t border-[#DCDDD0]/80">
                <div>
                  <label
                    htmlFor="planner-date"
                    className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#777982] mb-1.5"
                  >
                    Preferred date
                  </label>
                  <select
                    id="planner-date"
                    value={plannerDate}
                    onChange={(e) => setPlannerDate(e.target.value)}
                    className="w-full rounded-lg border border-[#DCDDD0] bg-[#FAF9F1] px-3 py-2 text-xs text-[#30313F] focus:border-[#60765B] focus:outline-none"
                  >
                    <option value="any">Any date (48h)</option>
                    {availableDates.map((d) => (
                      <option key={d.key} value={d.key}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="planner-period"
                    className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#777982] mb-1.5"
                  >
                    Preferred time
                  </label>
                  <select
                    id="planner-period"
                    value={plannerPeriod}
                    onChange={(e) =>
                      setPlannerPeriod(e.target.value as DayPeriodKey | "any")
                    }
                    className="w-full rounded-lg border border-[#DCDDD0] bg-[#FAF9F1] px-3 py-2 text-xs text-[#30313F] focus:border-[#60765B] focus:outline-none"
                  >
                    <option value="any">Any time</option>
                    <option value="morning">Morning (6 AM – 12 PM)</option>
                    <option value="afternoon">Afternoon (12 – 5 PM)</option>
                    <option value="evening">Evening (5 – 10 PM)</option>
                    <option value="night">Night (10 PM – 6 AM)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="planner-duration"
                    className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#777982] mb-1.5"
                  >
                    Duration
                  </label>
                  <select
                    id="planner-duration"
                    value={plannerDuration}
                    onChange={(e) => setPlannerDuration(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#DCDDD0] bg-[#FAF9F1] px-3 py-2 text-xs text-[#30313F] focus:border-[#60765B] focus:outline-none"
                  >
                    <option value={1}>1 hour</option>
                    <option value={2}>2 hours</option>
                    <option value={3}>3 hours</option>
                    <option value={4}>4 hours</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[#5B5D66] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={plannerFlexible}
                    onChange={(e) => setPlannerFlexible(e.target.checked)}
                    className="rounded border-[#DCDDD0] accent-[#60765B]"
                  />
                  <span>Flexible timing (suggest best nearby window if preferred slot has hazards)</span>
                </label>

                <button
                  type="button"
                  onClick={() => setPlannerSubmitted(true)}
                  className="rounded-full bg-[#60765B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#51654D] transition-colors cursor-pointer"
                >
                  Find Suitable Hours
                </button>
              </div>
            </div>

            {/* Right: Calculated Activity Recommendation */}
            <div className="lg:col-span-6 lg:border-l lg:border-[#DCDDD0] lg:pl-10 space-y-6">
              {!payload || payload.hourly.length === 0 ? (
                <div className="text-sm text-[#777982]">
                  Forecast data is currently unavailable for planning.
                </div>
              ) : plannerResult?.recommended ? (
                <>
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#777982]">
                        Suggested Lower-Risk Window
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getBadgeStyle(
                          plannerResult.recommended.suitability
                        )}`}
                      >
                        {suitabilityBadgeLabel(plannerResult.recommended.suitability)}
                      </span>
                    </div>
                    <div className="mt-2 font-serif text-3xl font-normal text-[#62785C]">
                      {plannerResult.recommended.headlineLabel}
                    </div>
                    <p className="mt-2 text-sm text-[#5B5D66] leading-relaxed">
                      {plannerResult.recommended.explanation}
                    </p>
                  </div>

                  {/* Expected Conditions Summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-[#DCDDD0] py-4 text-xs">
                    <div>
                      <div className="text-[#777982]">Temperature</div>
                      <div className="mt-1 font-serif text-lg text-[#30313F] tabular-nums">
                        {plannerResult.recommended.minTempC !== null &&
                        plannerResult.recommended.maxTempC !== null
                          ? `${Math.round(plannerResult.recommended.minTempC)}° – ${Math.round(
                              plannerResult.recommended.maxTempC
                            )}°`
                          : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#777982]">Feels like</div>
                      <div className="mt-1 font-serif text-lg text-[#30313F] tabular-nums">
                        {plannerResult.recommended.peakApparentTempC !== null
                          ? `${Math.round(plannerResult.recommended.peakApparentTempC)}°C`
                          : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#777982]">US AQI (CAMS)</div>
                      <div className="mt-1 font-serif text-lg text-[#30313F] tabular-nums">
                        {plannerResult.recommended.maxUsAqi !== null
                          ? `≤ ${plannerResult.recommended.maxUsAqi}`
                          : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#777982]">Rain chance</div>
                      <div className="mt-1 font-serif text-lg text-[#30313F] tabular-nums">
                        {plannerResult.recommended.maxRainProbabilityPct !== null
                          ? `${plannerResult.recommended.maxRainProbabilityPct}%`
                          : "—"}
                      </div>
                    </div>
                  </div>

                  {/* Precautions */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#777982]">
                      Precautions &amp; Guidance
                    </div>
                    <ul className="space-y-1 text-xs text-[#5B5D66] list-disc pl-4">
                      {plannerResult.recommended.precautions.map((p, idx) => (
                        <li key={idx}>{p}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Alternative Window */}
                  {plannerResult.alternative && (
                    <div className="border-t border-[#DCDDD0] pt-4">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#777982]">
                        Alternative Window
                      </div>
                      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-serif text-xl text-[#30313F]">
                          {plannerResult.alternative.headlineLabel}
                        </span>
                        <span className="text-xs text-[#5B5D66]">
                          {plannerResult.alternative.minTempC !== null
                            ? `${Math.round(plannerResult.alternative.minTempC)}°–${Math.round(
                                plannerResult.alternative.maxTempC ?? plannerResult.alternative.minTempC
                              )}°C`
                            : ""}
                          {plannerResult.alternative.maxUsAqi !== null
                            ? ` · US AQI ≤ ${plannerResult.alternative.maxUsAqi}`
                            : ""}
                        </span>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-3">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#777982]">
                    No Suitable Lower-Risk Window Identified
                  </div>
                  <div className="font-serif text-2xl font-normal text-[#30313F]">
                    Consider rescheduling or moving indoors
                  </div>
                  <p className="text-sm text-[#5B5D66] leading-relaxed">
                    {plannerResult?.reasonIfNone ??
                      "Current 48-hour forecast hazards exceed the lower-risk thresholds for this activity."}
                  </p>
                  <p className="text-xs text-[#777982]">
                    Safe Hours does not average severe heat or elevated air quality away. Check official IMD and CPCB/SAFAR advisories before planning strenuous outdoor activity.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* India-Wide Location Picker Modal */}
      <SafeHoursLocationModal
        isOpen={locationModalOpen}
        currentLocationName={
          payload?.location.displayName ?? selectedLoc?.name ?? "Thane, Maharashtra"
        }
        initialStateFilter={payload?.location.stateName ?? selectedLoc?.state ?? null}
        onClose={() => setLocationModalOpen(false)}
        onSelect={handleSelectLocation}
      />
    </section>
  )
}
