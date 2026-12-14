"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import { useIsDesktop } from "@/hooks/useIsDesktop"
import {
  requestCurrentDeviceLocation,
  startAuthorizedLocationWatcher,
  type DeviceLocationFix,
} from "@/lib/environment/geolocation-client"
import type { DrainSafeMode, DrainSafePayload, DrainSafeYear } from "@/lib/environment/drainsafe"
import type { HeatPulseHeaderSyncMeta } from "../analytics-tab-content"
import type { TabId } from "../dashboard"
import { DrainSafeDesktop } from "./DrainSafeDesktop"
import { DrainSafeMobile } from "./DrainSafeMobile"
import { DrainSafeModals, type DrainSafeModalKind } from "./DrainSafeModals"

interface DrainSafeTabContentProps {
  onHeaderMetaChange?: (meta: HeatPulseHeaderSyncMeta) => void
  onNavigateTab?: (tab: TabId) => void
  onOpenMobileMenu?: () => void
  openLocationPickerSignal?: number
}

const POLL_INTERVAL_MS = 300_000 // 5 minutes
const DEFAULT_COORDS = {
  latitude: 19.2183,
  longitude: 72.9781,
  displayName: "Thane, Maharashtra",
  city: "Thane",
  state: "Maharashtra",
}

export function DrainSafeTabContent({
  onHeaderMetaChange,
  onNavigateTab,
  onOpenMobileMenu,
  openLocationPickerSignal,
}: DrainSafeTabContentProps) {
  const isDesktop = useIsDesktop()

  // Independent Device GPS Location vs Explored Location
  const [deviceLocation, setDeviceLocation] = useState<DeviceLocationFix | null>(null)
  const [isTracking, setIsTracking] = useState(false)
  const [exploredLocation, setExploredLocation] = useState<{
    latitude: number
    longitude: number
    displayName: string
    city: string | null
    state: string | null
  }>(DEFAULT_COORDS)
  const [isExploringCustom, setIsExploringCustom] = useState(false)

  // Modes & Year
  const [mode, setMode] = useState<DrainSafeMode>("live")
  const [selectedYear, setSelectedYear] = useState<DrainSafeYear>(2025)
  const [archiveTab, setArchiveTab] = useState<"by_year" | "five_year_merge">("by_year")

  // Data state
  const [payload, setPayload] = useState<DrainSafePayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [modal, setModal] = useState<DrainSafeModalKind>(null)
  const [favorites, setFavorites] = useState<string[]>([])

  const abortRef = useRef<AbortController | null>(null)
  const seqRef = useRef(0)
  const watcherStopRef = useRef<(() => void) | null>(null)
  const isExploringRef = useRef(isExploringCustom)
  isExploringRef.current = isExploringCustom

  // Open India-wide location picker when top-right header pill is clicked
  useEffect(() => {
    if (openLocationPickerSignal && openLocationPickerSignal > 0) {
      setModal({ type: "location" })
    }
  }, [openLocationPickerSignal])

  const syncHeader = useCallback(
    (data: DrainSafePayload, label: string) => {
      if (!onHeaderMetaChange) return
      onHeaderMetaChange({
        ecoShieldLabel: label,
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
              : data.live.susceptibility.level === "High" || data.live.susceptibility.level === "Severe"
              ? "application_advisory"
              : "neutral_status",
          heading: `DRAINSAFE (${data.live.susceptibility.level.toUpperCase()}):`,
          message: data.live.advisory.text,
          sourceNote: data.live.rainfall.source,
        },
      })
    },
    [onHeaderMetaChange]
  )

  const fetchDrainSafe = useCallback(
    async (
      loc: typeof exploredLocation,
      isRefresh = false
    ) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      const seq = ++seqRef.current

      if (isRefresh) setRefreshing(true)
      else setLoading(true)
      setError(null)

      try {
        const sp = new URLSearchParams({
          lat: String(loc.latitude),
          lon: String(loc.longitude),
          name: loc.displayName,
        })
        if (loc.city) sp.set("city", loc.city)
        if (loc.state) sp.set("state", loc.state)

        const res = await fetch(`/api/environment/drainsafe?${sp.toString()}`, {
          signal: controller.signal,
        })
        const json = await res.json()
        if (seq !== seqRef.current) return

        if (!res.ok || !json?.ok || !json?.data) {
          throw new Error(json?.error?.message || "Unable to fetch DrainSafe data.")
        }

        setPayload(json.data)
        syncHeader(json.data, loc.city || loc.displayName)
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return
        if (seq !== seqRef.current) return
        setError(err instanceof Error ? err.message : "Failed to load DrainSafe intelligence.")
      } finally {
        if (seq === seqRef.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [syncHeader]
  )

  // Fetch on location change + 5-min polling
  useEffect(() => {
    void fetchDrainSafe(exploredLocation)
    const timer = setInterval(() => {
      void fetchDrainSafe(exploredLocation, true)
    }, POLL_INTERVAL_MS)
    return () => {
      clearInterval(timer)
      abortRef.current?.abort()
    }
  }, [exploredLocation, fetchDrainSafe])

  // Attempt silent geolocation on mount if permission is already granted
  useEffect(() => {
    let active = true
    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((perm) => {
          if (active && perm.state === "granted") {
            requestCurrentDeviceLocation()
              .then((fix) => {
                if (!active) return
                setDeviceLocation(fix)
                setIsTracking(true)
                if (!isExploringRef.current) {
                  setExploredLocation({
                    latitude: fix.latitude,
                    longitude: fix.longitude,
                    displayName: fix.displayName,
                    city: fix.city,
                    state: fix.state,
                  })
                }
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

  const handleUseMyLocation = useCallback(async () => {
    if (isTracking && watcherStopRef.current) {
      watcherStopRef.current()
      watcherStopRef.current = null
      setIsTracking(false)
      return
    }

    try {
      const fix = await requestCurrentDeviceLocation()
      setDeviceLocation(fix)
      setIsTracking(true)
      setIsExploringCustom(false)
      setExploredLocation({
        latitude: fix.latitude,
        longitude: fix.longitude,
        displayName: fix.displayName,
        city: fix.city,
        state: fix.state,
      })

      watcherStopRef.current?.()
      watcherStopRef.current = startAuthorizedLocationWatcher(
        (movedFix) => {
          setDeviceLocation(movedFix)
          // Never overwrite an intentionally explored custom location
          if (!isExploringRef.current) {
            setExploredLocation({
              latitude: movedFix.latitude,
              longitude: movedFix.longitude,
              displayName: movedFix.displayName,
              city: movedFix.city,
              state: movedFix.state,
            })
          }
        },
        () => {
          setIsTracking(false)
        }
      )
    } catch (err: any) {
      setError(err?.message || "Could not access device location.")
    }
  }, [isTracking])

  const handleReturnToMyLocation = useCallback(() => {
    if (!deviceLocation) {
      void handleUseMyLocation()
      return
    }
    setIsExploringCustom(false)
    setExploredLocation({
      latitude: deviceLocation.latitude,
      longitude: deviceLocation.longitude,
      displayName: deviceLocation.displayName,
      city: deviceLocation.city,
      state: deviceLocation.state,
    })
  }, [deviceLocation, handleUseMyLocation])

  const handleMapClick = useCallback(async (lat: number, lon: number) => {
    setIsExploringCustom(true)
    setExploredLocation({
      latitude: lat,
      longitude: lon,
      displayName: `Selected (${lat.toFixed(3)}, ${lon.toFixed(3)})`,
      city: null,
      state: null,
    })

    try {
      const res = await fetch(
        `/api/environment/reverse-geocode?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
      )
      if (res.ok) {
        const json = await res.json()
        if (json?.ok && json?.data) {
          setExploredLocation({
            latitude: lat,
            longitude: lon,
            displayName: json.data.displayName || "Selected Location",
            city: json.data.city ?? null,
            state: json.data.state ?? null,
          })
        }
      }
    } catch {
      // Keep coordinates-based Selected Location
    }
  }, [])

  const handleSelectLocationFromModal = useCallback(
    (loc: {
      latitude: number
      longitude: number
      displayName: string
      city: string | null
      state: string | null
    }) => {
      setIsExploringCustom(true)
      setExploredLocation(loc)
    },
    []
  )

  const handleSelectPocket = useCallback(
    (pocket: { name: string; lat: number; lon: number }) => {
      setIsExploringCustom(true)
      setExploredLocation((prev) => ({
        latitude: pocket.lat,
        longitude: pocket.lon,
        displayName: prev.city ? `${pocket.name}, ${prev.city}` : pocket.name,
        city: prev.city,
        state: prev.state,
      }))
    },
    []
  )

  const handleYearChange = useCallback((yr: DrainSafeYear) => {
    setSelectedYear(yr)
    setMode("by_year")
    setArchiveTab("by_year")
  }, [])

  const handleArchiveTabChange = useCallback((t: "by_year" | "five_year_merge") => {
    setArchiveTab(t)
    setMode(t === "five_year_merge" ? "five_year_merge" : "by_year")
  }, [])

  const isFavorite = favorites.includes(exploredLocation.displayName)
  const toggleFavorite = useCallback(() => {
    setFavorites((prev) =>
      prev.includes(exploredLocation.displayName)
        ? prev.filter((x) => x !== exploredLocation.displayName)
        : [...prev, exploredLocation.displayName]
    )
  }, [exploredLocation.displayName])

  return (
    <>
      {isDesktop ? (
        <DrainSafeDesktop
          payload={payload}
          loading={loading}
          refreshing={refreshing}
          error={error}
          mode={mode}
          selectedYear={selectedYear}
          archiveTab={archiveTab}
          latitude={exploredLocation.latitude}
          longitude={exploredLocation.longitude}
          locationName={exploredLocation.displayName}
          deviceLocation={deviceLocation}
          isTracking={isTracking}
          isFavorite={isFavorite}
          isExploringDifferentLocation={isExploringCustom}
          onModeChange={setMode}
          onYearChange={handleYearChange}
          onArchiveTabChange={handleArchiveTabChange}
          onMapClick={handleMapClick}
          onUseMyLocation={handleUseMyLocation}
          onReturnToMyLocation={handleReturnToMyLocation}
          onRecenter={handleReturnToMyLocation}
          onRefresh={() => void fetchDrainSafe(exploredLocation, true)}
          onToggleFavorite={toggleFavorite}
          onOpenModal={setModal}
          onSelectPocket={handleSelectPocket}
        />
      ) : (
        <DrainSafeMobile
          payload={payload}
          loading={loading}
          mode={mode}
          selectedYear={selectedYear}
          latitude={exploredLocation.latitude}
          longitude={exploredLocation.longitude}
          locationName={exploredLocation.displayName}
          deviceLocation={deviceLocation}
          isTracking={isTracking}
          isFavorite={isFavorite}
          isExploringDifferentLocation={isExploringCustom}
          onModeChange={setMode}
          onYearChange={handleYearChange}
          onMapClick={handleMapClick}
          onUseMyLocation={handleUseMyLocation}
          onReturnToMyLocation={handleReturnToMyLocation}
          onRecenter={handleReturnToMyLocation}
          onToggleFavorite={toggleFavorite}
          onOpenModal={setModal}
          onOpenMobileMenu={onOpenMobileMenu}
          onNavigateTab={onNavigateTab}
          onSelectPocket={handleSelectPocket}
        />
      )}

      <DrainSafeModals
        modal={modal}
        onClose={() => setModal(null)}
        payload={payload}
        currentLocationName={exploredLocation.displayName}
        hasDeviceLocation={deviceLocation !== null}
        onSelectLocation={handleSelectLocationFromModal}
        onUseMyLocation={handleUseMyLocation}
      />
    </>
  )
}
