"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useIsDesktop } from "@/hooks/useIsDesktop"
import {
  classifyLocationAccuracy,
  requestCurrentDeviceLocation,
  startAuthorizedLocationWatcher,
  type DeviceLocationFix,
  type GeolocationFailure,
  type LiveLocationStatus,
} from "@/lib/environment/geolocation-client"
import type { RainfallOverviewPayload } from "@/lib/environment/rainfall"
import { getAllStatesAndUTs, getCitiesForScope } from "@/lib/environment/rainfall-locations"
import type { HeatPulseHeaderSyncMeta } from "./analytics-tab-content"
import type { TabId } from "./dashboard"
import { RainFlowDesktop } from "./rainflow/RainFlowDesktop"
import { MonsoonWatchMobile } from "./rainflow/MonsoonWatchMobile"

interface RainfallTabContentProps {
  onHeaderMetaChange?: (meta: HeatPulseHeaderSyncMeta) => void
  onNavigateTab?: (tab: TabId) => void
  onOpenMobileMenu?: () => void
}

export interface HistoricalArchiveState {
  states: string[]
  selectedState: string | null
  selectedCityId: string | null
  selectedCityName: string | null
  cities: Array<{ id: string; name: string; state: string; lat: number; lon: number }>
  archive: RainfallOverviewPayload["archive5Year"] | null
  loading: boolean
}

const POLL_INTERVAL_MS = 300_000 // 5 minutes

export function RainfallTabContent({
  onHeaderMetaChange,
  onNavigateTab,
  onOpenMobileMenu,
}: RainfallTabContentProps) {
  const isDesktop = useIsDesktop()

  // 1. LIVE LOCATION STATE (completely independent from Historical Location State)
  const [liveLocation, setLiveLocation] = useState<DeviceLocationFix | null>(null)
  const [locationStatus, setLocationStatus] = useState<LiveLocationStatus>("idle")
  const [locationError, setLocationError] = useState<string | null>(null)
  const [isTracking, setIsTracking] = useState(false)

  // Live weather payload (for user's current coordinates only)
  const [payload, setPayload] = useState<RainfallOverviewPayload | null>(null)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [weatherError, setWeatherError] = useState<string | null>(null)

  const liveAbortRef = useRef<AbortController | null>(null)
  const liveSeqRef = useRef(0)
  const watcherStopRef = useRef<(() => void) | null>(null)

  // 2. HISTORICAL LOCATION STATE (completely independent from Live Location State)
  const allStates = useMemo(() => getAllStatesAndUTs(), [])
  const [histState, setHistState] = useState<string | null>("Maharashtra")
  const [histCityId, setHistCityId] = useState<string | null>(null)
  const [histCityName, setHistCityName] = useState<string | null>(null)
  const [histCities, setHistCities] = useState<
    Array<{ id: string; name: string; state: string; lat: number; lon: number }>
  >(() => getCitiesForScope("Maharashtra"))
  const [histArchive, setHistArchive] = useState<RainfallOverviewPayload["archive5Year"] | null>(null)
  const [histLoading, setHistLoading] = useState(true)

  const histManuallyChangedRef = useRef(false)
  const histAbortRef = useRef<AbortController | null>(null)
  const histSeqRef = useRef(0)

  const syncHeaderMeta = useCallback(
    (data: RainfallOverviewPayload, locName?: string) => {
      if (!onHeaderMetaChange) return
      const label = locName || data.scopeLabel || "My Location"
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
              : data.advisory.active
              ? "application_advisory"
              : "neutral_status",
          heading: data.advisory.heading,
          message: data.advisory.message,
          sourceNote: "Open-Meteo NWP · Official IMD warnings take priority",
        },
      })
    },
    [onHeaderMetaChange]
  )

  // Fetch live weather strictly for the device's actual coordinates (never national/Thane fallback)
  const fetchLiveWeather = useCallback(
    async (fix: DeviceLocationFix, bypassCache = false) => {
      liveAbortRef.current?.abort()
      const controller = new AbortController()
      liveAbortRef.current = controller
      const seq = ++liveSeqRef.current

      if (bypassCache) setRefreshing(true)
      else setLoading(true)

      try {
        const qs = new URLSearchParams({
          scope: "locality",
          lat: String(fix.latitude),
          lon: String(fix.longitude),
          name: fix.city || fix.displayName || "Current Location",
          locality: fix.suburb || fix.locality || fix.displayName || "Current Location",
          includeArchive: "false",
        })
        if (fix.state) qs.set("state", fix.state)
        if (bypassCache) qs.set("refresh", "true")

        const res = await fetch(`/api/environment/rainfall?${qs.toString()}`, {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error(`Weather API failed: HTTP ${res.status}`)
        const json = await res.json()

        // Stale-response rejection
        if (seq !== liveSeqRef.current) return

        if (json?.ok && json?.data) {
          const nextData = json.data as RainfallOverviewPayload
          setPayload(nextData)
          setWeatherError(null)
          syncHeaderMeta(nextData, fix.displayName)
        } else {
          throw new Error(json?.error?.message || "Failed to load live rainfall data.")
        }
      } catch (err: unknown) {
        if ((err as Error)?.name === "AbortError") return
        if (seq !== liveSeqRef.current) return
        setWeatherError((err as Error)?.message || "Unable to reach RainFlow live weather API.")
      } finally {
        if (seq === liveSeqRef.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [syncHeaderMeta]
  )

  // Fetch independent 5-year historical archive
  const fetchHistoricalArchive = useCallback(
    async (stateName: string | null, cityId: string | null, cityNameHint?: string | null) => {
      histAbortRef.current?.abort()
      const controller = new AbortController()
      histAbortRef.current = controller
      const seq = ++histSeqRef.current
      setHistLoading(true)

      try {
        const qs = new URLSearchParams({ mode: "archive" })
        if (stateName) qs.set("state", stateName)
        if (cityId) qs.set("cityId", cityId)
        if (cityNameHint) qs.set("name", cityNameHint)

        const res = await fetch(`/api/environment/rainfall?${qs.toString()}`, {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error(`Archive API failed: HTTP ${res.status}`)
        const json = await res.json()
        if (seq !== histSeqRef.current) return

        if (json?.ok && json?.data) {
          const d = json.data as {
            archive5Year: RainfallOverviewPayload["archive5Year"]
            selectedState: string | null
            selectedCityId: string | null
            selectedCityName: string | null
            cities: Array<{ id: string; name: string; state: string; lat: number; lon: number }>
          }
          setHistState(d.selectedState)
          setHistCityId(d.selectedCityId)
          setHistCityName(d.selectedCityName)
          setHistCities(d.cities)
          setHistArchive(d.archive5Year)
        }
      } catch (err: unknown) {
        if ((err as Error)?.name === "AbortError") return
      } finally {
        if (seq === histSeqRef.current) {
          setHistLoading(false)
        }
      }
    },
    []
  )

  // Initial historical archive load (independent of GPS permission)
  useEffect(() => {
    fetchHistoricalArchive("Maharashtra", null)
    return () => {
      histAbortRef.current?.abort()
    }
  }, [fetchHistoricalArchive])

  // Stop active location watcher cleanly
  const stopLocationTracking = useCallback(() => {
    if (watcherStopRef.current) {
      watcherStopRef.current()
      watcherStopRef.current = null
    }
    setIsTracking(false)
  }, [])

  // Start single authorized location watcher
  const startLocationTracking = useCallback(() => {
    if (watcherStopRef.current) return // Never create duplicate watchers
    if (typeof document !== "undefined" && document.hidden) return

    const stop = startAuthorizedLocationWatcher(
      (fix) => {
        setLiveLocation(fix)
        setLocationStatus(classifyLocationAccuracy(fix.accuracyMeters))
        setLocationError(null)
        fetchLiveWeather(fix, false)
      },
      (err) => {
        if (err.code === "PERMISSION_DENIED") {
          setLocationStatus("permission_denied")
          setLocationError(err.message)
          stopLocationTracking()
        } else if (err.code === "TIMEOUT") {
          setLocationStatus("refresh_required")
          setLocationError(err.message)
        }
      },
      1.5
    )
    watcherStopRef.current = stop
    setIsTracking(true)
  }, [fetchLiveWeather, stopLocationTracking])

  // Request current device location (user-initiated or already-granted on mount)
  const handleEnableOrRefreshLocation = useCallback(async () => {
    setLocationStatus("locating")
    setLocationError(null)

    try {
      const fix = await requestCurrentDeviceLocation()
      setLiveLocation(fix)
      setLocationStatus(classifyLocationAccuracy(fix.accuracyMeters))
      setLocationError(null)
      fetchLiveWeather(fix, true)
      startLocationTracking()

      // On initial visit only, align default historical city if user hasn't manually chosen one
      if (!histManuallyChangedRef.current && (fix.state || fix.city)) {
        fetchHistoricalArchive(fix.state, null, fix.city)
      }
    } catch (err: unknown) {
      const failure = err as Partial<GeolocationFailure>
      if (failure?.code === "PERMISSION_DENIED") {
        setLocationStatus("permission_denied")
        stopLocationTracking()
      } else if (failure?.code === "TIMEOUT") {
        setLocationStatus("refresh_required")
      } else {
        setLocationStatus("unavailable")
      }
      setLocationError(
        failure?.message || "Enable location access to view your local rainfall forecast."
      )
    }
  }, [fetchHistoricalArchive, fetchLiveWeather, startLocationTracking, stopLocationTracking])

  // Check existing permission on mount (never silently prompt if prompt/denied)
  useEffect(() => {
    let active = true

    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setLocationStatus("unavailable")
      setLocationError("Location access requires HTTPS or localhost.")
      return
    }

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationStatus("unavailable")
      setLocationError("Browser geolocation is not supported on this device.")
      return
    }

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((status) => {
          if (!active) return
          if (status.state === "granted") {
            handleEnableOrRefreshLocation()
          } else if (status.state === "denied") {
            setLocationStatus("permission_denied")
            setLocationError("Enable location access to view your local rainfall forecast.")
          } else {
            setLocationStatus("idle")
          }
        })
        .catch(() => {
          if (active) setLocationStatus("idle")
        })
    } else {
      setLocationStatus("idle")
    }

    return () => {
      active = false
      stopLocationTracking()
      liveAbortRef.current?.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Visibility-aware 5-minute auto-refresh & pause tracking when tab hidden
  useEffect(() => {
    if (!liveLocation) return

    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return
      fetchLiveWeather(liveLocation, true)
    }, POLL_INTERVAL_MS)

    const handleVisibility = () => {
      if (typeof document === "undefined") return
      if (document.hidden) {
        if (watcherStopRef.current) {
          watcherStopRef.current()
          watcherStopRef.current = null
        }
      } else {
        if (isTracking && !watcherStopRef.current) {
          startLocationTracking()
        }
        if (payload) {
          const ageMs = Date.now() - new Date(payload.lastUpdatedIso).getTime()
          if (ageMs >= POLL_INTERVAL_MS) {
            fetchLiveWeather(liveLocation, true)
          }
        }
      }
    }

    document.addEventListener("visibilitychange", handleVisibility)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", handleVisibility)
    }
  }, [liveLocation, isTracking, payload, fetchLiveWeather, startLocationTracking])

  // Historical State & City Handlers (completely isolated from live location)
  const handleSelectHistState = useCallback(
    (nextState: string) => {
      histManuallyChangedRef.current = true
      setHistState(nextState)
      setHistCityId(null)
      setHistCities(getCitiesForScope(nextState))
      fetchHistoricalArchive(nextState, null)
    },
    [fetchHistoricalArchive]
  )

  const handleSelectHistCity = useCallback(
    (nextCityId: string) => {
      histManuallyChangedRef.current = true
      setHistCityId(nextCityId)
      fetchHistoricalArchive(histState, nextCityId)
    },
    [fetchHistoricalArchive, histState]
  )

  const historicalState: HistoricalArchiveState = {
    states: allStates,
    selectedState: histState,
    selectedCityId: histCityId,
    selectedCityName: histCityName,
    cities: histCities,
    archive: histArchive,
    loading: histLoading,
  }

  if (isDesktop === false) {
    return (
      <MonsoonWatchMobile
        payload={payload}
        loading={loading}
        refreshing={refreshing}
        weatherError={weatherError}
        liveLocation={liveLocation}
        locationStatus={locationStatus}
        locationError={locationError}
        isTracking={isTracking}
        onEnableLocation={handleEnableOrRefreshLocation}
        onRefreshLocation={handleEnableOrRefreshLocation}
        onStopTracking={stopLocationTracking}
        historical={historicalState}
        onSelectHistState={handleSelectHistState}
        onSelectHistCity={handleSelectHistCity}
        onNavigateTab={onNavigateTab}
        onOpenMobileMenu={onOpenMobileMenu}
      />
    )
  }

  return (
    <RainFlowDesktop
      payload={payload}
      loading={loading}
      refreshing={refreshing}
      weatherError={weatherError}
      liveLocation={liveLocation}
      locationStatus={locationStatus}
      locationError={locationError}
      isTracking={isTracking}
      onEnableLocation={handleEnableOrRefreshLocation}
      onRefreshLocation={handleEnableOrRefreshLocation}
      onStopTracking={stopLocationTracking}
      onRefreshWeather={() => {
        if (liveLocation) fetchLiveWeather(liveLocation, true)
        else handleEnableOrRefreshLocation()
      }}
      historical={historicalState}
      onSelectHistState={handleSelectHistState}
      onSelectHistCity={handleSelectHistCity}
    />
  )
}
