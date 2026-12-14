"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import { useIsDesktop } from "@/hooks/useIsDesktop"
import {
  requestCurrentDeviceLocation,
  startAuthorizedLocationWatcher,
  type DeviceLocationFix,
} from "@/lib/environment/geolocation-client"
import type {
  HistoricalSourceMode,
  RiskHazardFilter,
  RiskHorizonPayload,
  RiskHorizonScope,
  RiskHotspotPoint,
  RiskSeason,
} from "@/lib/environment/risk-horizon-types"
import type { HeatPulseHeaderSyncMeta } from "../analytics-tab-content"
import type { TabId } from "../dashboard"
import { RiskHorizonDesktop } from "./RiskHorizonDesktop"
import { RiskHorizonMobile } from "./RiskHorizonMobile"
import { RiskHorizonModals, type RiskHorizonModalState } from "./RiskHorizonModals"

interface RiskHorizonTabContentProps {
  onHeaderMetaChange?: (meta: HeatPulseHeaderSyncMeta) => void
  onNavigateTab?: (tab: TabId) => void
  onOpenMobileMenu?: () => void
  openLocationPickerSignal?: number
}

const POLL_INTERVAL_MS = 300_000 // 5 minutes

function getClientIstMonth(): number {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      month: "numeric",
    }).formatToParts(new Date())
    const m = Number(parts.find((p) => p.type === "month")?.value)
    if (Number.isInteger(m) && m >= 1 && m <= 12) return m
  } catch {
    // fallback
  }
  return new Date().getMonth() + 1
}

function seasonForMonth(month: number): RiskSeason {
  if (month === 12 || month === 1 || month === 2) return "winter"
  if (month >= 3 && month <= 5) return "summer"
  if (month >= 6 && month <= 9) return "monsoon"
  return "post_monsoon"
}

export function RiskHorizonTabContent({
  onHeaderMetaChange,
  onNavigateTab,
  onOpenMobileMenu,
  openLocationPickerSignal,
}: RiskHorizonTabContentProps) {
  const isDesktop = useIsDesktop(768)

  const initialMonth = getClientIstMonth()
  const [scope, setScope] = useState<RiskHorizonScope>("india")
  const [selectedMonth, setSelectedMonth] = useState<number>(initialMonth)
  const [selectedSeason, setSelectedSeason] = useState<RiskSeason>(() => seasonForMonth(initialMonth))
  const [riskFilter, setRiskFilter] = useState<RiskHazardFilter>("all")
  const [historicalSource, setHistoricalSource] = useState<HistoricalSourceMode>("synthetic_archive")

  // Independent personal device location vs explored/searched location
  const [deviceLocation, setDeviceLocation] = useState<DeviceLocationFix | null>(null)
  const [exploredLocation, setExploredLocation] = useState<{
    latitude: number
    longitude: number
    displayName: string
    city: string
    state: string
  } | null>(null)

  const [payload, setPayload] = useState<RiskHorizonPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [geoNotice, setGeoNotice] = useState<string | null>(null)

  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null)
  const [focusTarget, setFocusTarget] = useState<{
    latitude: number
    longitude: number
    zoom?: number
    seq: number
  } | null>(null)
  const [isMapExpanded, setIsMapExpanded] = useState(false)
  const [modal, setModal] = useState<RiskHorizonModalState>(null)
  const [elapsedSec, setElapsedSec] = useState(0)

  const abortRef = useRef<AbortController | null>(null)
  const seqRef = useRef(0)
  const focusSeqRef = useRef(0)
  const watcherStopRef = useRef<(() => void) | null>(null)
  const lastFetchedMsRef = useRef<number>(Date.now())

  // Open location picker if top-right header pill is clicked
  useEffect(() => {
    if (openLocationPickerSignal && openLocationPickerSignal > 0) {
      setModal({ type: "location_search" })
    }
  }, [openLocationPickerSignal])

  // Local 1-second elapsed-time counter (never calls API)
  useEffect(() => {
    const id = setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - lastFetchedMsRef.current) / 1000)))
    }, 1000)
    return () => clearInterval(id)
  }, [])

  const syncHeader = useCallback(
    (data: RiskHorizonPayload) => {
      if (!onHeaderMetaChange) return
      onHeaderMetaChange({
        ecoShieldLabel: data.scope === "live" ? data.myLocation.cityName : "India",
        serviceState:
          data.serviceState === "UNAVAILABLE"
            ? "UNAVAILABLE"
            : data.serviceState === "PARTIAL"
            ? "PARTIAL"
            : data.serviceState === "CACHED"
            ? "STALE"
            : "LIVE",
        serviceLabel: data.serviceLabel,
        lastUpdatedAt: data.lastUpdatedIso,
        banner: {
          kind:
            data.serviceState === "UNAVAILABLE"
              ? "unavailable_status"
              : data.advisoryBanner.severity === "high" || data.advisoryBanner.severity === "critical"
              ? "application_advisory"
              : "neutral_status",
          heading: data.advisoryBanner.heading,
          message: data.advisoryBanner.message,
          sourceNote: data.advisoryBanner.source,
        },
      })
    },
    [onHeaderMetaChange]
  )

  const fetchRiskHorizon = useCallback(
    async (isRefresh = false) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      const seq = ++seqRef.current

      if (isRefresh) setRefreshing(true)
      else if (!payload) setLoading(true)
      setError(null)

      try {
        const sp = new URLSearchParams({
          scope,
          month: String(selectedMonth),
          season: selectedSeason,
          historicalSource,
        })
        if (isRefresh) sp.set("refresh", "1")
        if (deviceLocation) {
          sp.set("userLat", String(deviceLocation.latitude))
          sp.set("userLon", String(deviceLocation.longitude))
          sp.set("userName", deviceLocation.displayName)
          if (deviceLocation.city) sp.set("userCity", deviceLocation.city)
          if (deviceLocation.state) sp.set("userState", deviceLocation.state)
          if (deviceLocation.accuracyMeters !== null) {
            sp.set("userAccuracy", String(deviceLocation.accuracyMeters))
          }
          sp.set("isDeviceLocation", "1")
        }
        if (exploredLocation) {
          sp.set("exploreLat", String(exploredLocation.latitude))
          sp.set("exploreLon", String(exploredLocation.longitude))
          sp.set("exploreName", exploredLocation.displayName)
          sp.set("exploreCity", exploredLocation.city)
          sp.set("exploreState", exploredLocation.state)
        }

        const res = await fetch(`/api/environment/risk-horizon?${sp.toString()}`, {
          signal: controller.signal,
        })
        const json = await res.json()
        if (seq !== seqRef.current) return

        if (!res.ok || !json?.ok || !json?.data) {
          throw new Error(json?.error?.message || "Unable to fetch Risk Horizon intelligence.")
        }

        setPayload(json.data)
        lastFetchedMsRef.current = Date.now()
        setElapsedSec(0)
        syncHeader(json.data)
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return
        if (seq !== seqRef.current) return
        setError(err instanceof Error ? err.message : "Failed to load Risk Horizon data.")
      } finally {
        if (seq === seqRef.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scope, selectedMonth, selectedSeason, historicalSource, deviceLocation, exploredLocation, syncHeader]
  )

  useEffect(() => {
    void fetchRiskHorizon(false)
    const timer = setInterval(() => {
      void fetchRiskHorizon(true)
    }, POLL_INTERVAL_MS)
    return () => {
      clearInterval(timer)
      abortRef.current?.abort()
    }
  }, [fetchRiskHorizon])

  // Silent geolocation if permission is already granted
  useEffect(() => {
    let active = true
    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((perm) => {
          if (active && perm.state === "granted") {
            requestCurrentDeviceLocation()
              .then((fix) => {
                if (active) setDeviceLocation(fix)
              })
              .catch(() => {})
          }
        })
        .catch(() => {})
    }
    return () => {
      active = false
      watcherStopRef.current?.()
      watcherStopRef.current = null
    }
  }, [])

  const handleRequestDeviceLocation = useCallback(async () => {
    setGeoNotice(null)
    try {
      const fix = await requestCurrentDeviceLocation()
      setDeviceLocation(fix)
      setFocusTarget({
        latitude: fix.latitude,
        longitude: fix.longitude,
        zoom: 8.2,
        seq: ++focusSeqRef.current,
      })
      watcherStopRef.current?.()
      watcherStopRef.current = startAuthorizedLocationWatcher(
        (movedFix) => setDeviceLocation(movedFix),
        () => {}
      )
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message || "Unable to access device location."
      setGeoNotice(msg)
    }
  }, [])

  const handleScopeChange = useCallback(
    (nextScope: RiskHorizonScope) => {
      setScope(nextScope)
      if (nextScope === "live" && !deviceLocation) {
        void handleRequestDeviceLocation()
      }
    },
    [deviceLocation, handleRequestDeviceLocation]
  )

  const handleSeasonChange = useCallback((nextSeason: RiskSeason) => {
    setSelectedSeason(nextSeason)
    // Switch to a representative month if current selected month isn't in that season
    const seasonMonths: Record<RiskSeason, number[]> = {
      winter: [12, 1, 2],
      summer: [3, 4, 5],
      monsoon: [6, 7, 8, 9],
      post_monsoon: [10, 11],
    }
    setSelectedMonth((curr) => {
      if (seasonMonths[nextSeason].includes(curr)) return curr
      const curIst = getClientIstMonth()
      if (seasonMonths[nextSeason].includes(curIst)) return curIst
      return seasonMonths[nextSeason][0]
    })
  }, [])

  const handleMonthChange = useCallback((month: number) => {
    setSelectedMonth(month)
    setSelectedSeason(seasonForMonth(month))
  }, [])

  const handleSelectHotspot = useCallback((hotspot: RiskHotspotPoint) => {
    setSelectedHotspotId(hotspot.locationId)
    setFocusTarget({
      latitude: hotspot.latitude,
      longitude: hotspot.longitude,
      zoom: 6.8,
      seq: ++focusSeqRef.current,
    })
    setModal({ type: "hotspot", hotspot })
  }, [])

  const handleFocusHotspotOnly = useCallback((hotspot: RiskHotspotPoint) => {
    setSelectedHotspotId(hotspot.locationId)
    setFocusTarget({
      latitude: hotspot.latitude,
      longitude: hotspot.longitude,
      zoom: 7.2,
      seq: ++focusSeqRef.current,
    })
  }, [])

  const handleSelectRegionSearch = useCallback(
    (loc: { latitude: number; longitude: number; displayName: string; city: string; state: string }) => {
      // Never overwrites personal deviceLocation!
      setExploredLocation(loc)
      setFocusTarget({
        latitude: loc.latitude,
        longitude: loc.longitude,
        zoom: 7.5,
        seq: ++focusSeqRef.current,
      })
    },
    []
  )

  const handleRecenterMap = useCallback(() => {
    setSelectedHotspotId(null)
  }, [])

  if (isDesktop === null || (loading && !payload)) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#3D6B4F] border-t-transparent" />
        <p className="font-serif text-base font-bold text-[#25283C]">Loading Risk Horizon…</p>
        <p className="text-xs text-[#5C627A]">
          Scanning live weather, air quality, and seasonal hazard signals across India.
        </p>
      </div>
    )
  }

  if (error && !payload) {
    return (
      <div className="mx-auto my-8 max-w-lg rounded-2xl border border-[#E5BFB8] bg-[#FAF9F3] p-6 text-center shadow-xs">
        <h2 className="font-serif text-lg font-bold text-[#9A2E25]">Unable to Load Risk Horizon</h2>
        <p className="mt-2 text-xs text-[#5C627A]">{error}</p>
        <button
          type="button"
          onClick={() => void fetchRiskHorizon(true)}
          className="mt-4 rounded-full bg-[#3D6B4F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#315840] cursor-pointer"
        >
          Retry Scan
        </button>
      </div>
    )
  }

  if (!payload) return null

  return (
    <>
      {geoNotice && (
        <div className="mx-3.5 md:mx-0 mb-2 flex items-center justify-between gap-2 rounded-xl border border-[#E6CFA3] bg-[#FBF2DC] px-3 py-2 text-xs text-[#7A5912]">
          <span>{geoNotice}</span>
          <button
            type="button"
            onClick={() => setGeoNotice(null)}
            className="font-bold underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {isDesktop ? (
        <RiskHorizonDesktop
          payload={payload}
          scope={scope}
          selectedSeason={selectedSeason}
          selectedMonth={selectedMonth}
          riskFilter={riskFilter}
          selectedHotspotId={selectedHotspotId}
          focusTarget={focusTarget}
          refreshing={refreshing}
          elapsedSec={elapsedSec}
          isMapExpanded={isMapExpanded}
          onToggleMapExpand={() => setIsMapExpanded((v) => !v)}
          onRefresh={() => void fetchRiskHorizon(true)}
          onScopeChange={handleScopeChange}
          onSeasonChange={handleSeasonChange}
          onMonthChange={handleMonthChange}
          onRiskFilterChange={setRiskFilter}
          onSelectHotspot={handleSelectHotspot}
          onSelectRegionSearch={handleSelectRegionSearch}
          onRequestDeviceLocation={() => void handleRequestDeviceLocation()}
          onRecenterMap={handleRecenterMap}
          onOpenModal={setModal}
        />
      ) : (
        <RiskHorizonMobile
          payload={payload}
          scope={scope}
          selectedMonth={selectedMonth}
          riskFilter={riskFilter}
          selectedHotspotId={selectedHotspotId}
          focusTarget={focusTarget}
          refreshing={refreshing}
          isMapExpanded={isMapExpanded}
          onToggleMapExpand={() => setIsMapExpanded((v) => !v)}
          onRefresh={() => void fetchRiskHorizon(true)}
          onScopeChange={handleScopeChange}
          onMonthChange={handleMonthChange}
          onRiskFilterChange={setRiskFilter}
          onSelectHotspot={handleSelectHotspot}
          onRecenterMap={handleRecenterMap}
          onOpenModal={setModal}
          onNavigateTab={onNavigateTab}
          onOpenMobileMenu={onOpenMobileMenu}
        />
      )}

      <RiskHorizonModals
        modal={modal}
        payload={payload}
        selectedSeason={selectedSeason}
        selectedMonth={selectedMonth}
        historicalSource={historicalSource}
        onClose={() => setModal(null)}
        onFocusHotspot={handleFocusHotspotOnly}
        onSelectLocation={handleSelectRegionSearch}
        onRequestDeviceLocation={() => void handleRequestDeviceLocation()}
        onChangeSeason={handleSeasonChange}
        onChangeMonth={handleMonthChange}
        onChangeHistoricalSource={setHistoricalSource}
      />
    </>
  )
}
