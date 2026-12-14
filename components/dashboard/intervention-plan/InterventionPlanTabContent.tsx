"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import { Loader2, RefreshCw, MapPin, Crosshair } from "lucide-react"
import { useIsDesktop } from "@/hooks/useIsDesktop"
import {
  requestCurrentDeviceLocation,
  type DeviceLocationFix,
} from "@/lib/environment/geolocation-client"
import { getSeasonForMonth } from "@/lib/environment/intervention-plan-engine"
import type {
  InterventionPlanPayload,
  InterventionSeason,
  UserProfileId,
} from "@/lib/environment/intervention-plan-types"
import type { HeatPulseHeaderSyncMeta } from "../analytics-tab-content"
import type { TabId } from "../dashboard"
import {
  InterventionPlanDesktop,
  type DesktopSubTab,
} from "./InterventionPlanDesktop"
import {
  InterventionPlanMobile,
  type MobileMode,
} from "./InterventionPlanMobile"
import {
  InterventionPlanModals,
  type ChecklistItemState,
  type InterventionModalState,
  type ReminderSettingsState,
} from "./InterventionPlanModals"

interface InterventionPlanTabContentProps {
  onHeaderMetaChange?: (meta: HeatPulseHeaderSyncMeta) => void
  onNavigateTab?: (tab: TabId) => void
  onOpenMobileMenu?: () => void
  openLocationPickerSignal?: number
}

const POLL_INTERVAL_MS = 300_000 // 5 minutes
const CHECKLIST_STORAGE_KEY = "climora_intervention_checklist_v1"
const REMINDERS_STORAGE_KEY = "climora_intervention_reminders_v1"
const PROFILE_STORAGE_KEY = "climora_intervention_profile_v1"

const DEFAULT_REMINDERS: ReminderSettingsState = {
  masterEnabled: false,
  browserPermission: "default",
  items: {
    hydration: { enabled: true, time: "11:00" },
    heat_exposure: { enabled: true, time: "12:30" },
    rain_readiness: { enabled: false, time: "08:00" },
    cold_advice: { enabled: false, time: "07:00" },
  },
}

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

function formatIstTimestamp(iso: string | null): string {
  if (!iso) return "—"
  try {
    const d = new Date(iso)
    const datePart = d.toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      month: "short",
      day: "numeric",
    })
    const timePart = d.toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
    return `${datePart}, ${timePart} IST`
  } catch {
    return "Just now"
  }
}

export function InterventionPlanTabContent({
  onHeaderMetaChange,
  onNavigateTab,
  onOpenMobileMenu,
  openLocationPickerSignal,
}: InterventionPlanTabContentProps) {
  const isDesktop = useIsDesktop(768)

  const initialMonth = getClientIstMonth()
  const [desktopTab, setDesktopTab] = useState<DesktopSubTab>("live")
  const [mobileMode, setMobileMode] = useState<MobileMode>("live")
  const [selectedSeason, setSelectedSeason] = useState<InterventionSeason>(() =>
    getSeasonForMonth(initialMonth)
  )
  const [selectedMonth, setSelectedMonth] = useState<number>(initialMonth)
  const [profile, setProfile] = useState<UserProfileId>("individuals")

  // Separate GPS location vs manually selected location
  const [activeLoc, setActiveLoc] = useState<{
    latitude: number
    longitude: number
    displayName: string
    city: string
    state: string
    cityId?: string
    mode: "device_gps" | "selected_location"
  } | null>(null)

  const [payload, setPayload] = useState<InterventionPlanPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [geoLocating, setGeoLocating] = useState(false)
  const [geoNotice, setGeoNotice] = useState<string | null>(null)
  const [modal, setModal] = useState<InterventionModalState>(null)

  const [checklist, setChecklist] = useState<ChecklistItemState[]>([])
  const [reminders, setReminders] = useState<ReminderSettingsState>(DEFAULT_REMINDERS)

  const abortRef = useRef<AbortController | null>(null)
  const seqRef = useRef(0)
  const gpsAttemptedRef = useRef(false)

  // Hydrate persisted preferences & checklist on client mount
  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const savedProfile = window.localStorage.getItem(PROFILE_STORAGE_KEY) as UserProfileId | null
      if (
        savedProfile === "individuals" ||
        savedProfile === "commuters" ||
        savedProfile === "families" ||
        savedProfile === "seniors"
      ) {
        setProfile(savedProfile)
      }
      const savedChecklist = window.localStorage.getItem(CHECKLIST_STORAGE_KEY)
      if (savedChecklist) {
        const parsed = JSON.parse(savedChecklist)
        if (Array.isArray(parsed)) setChecklist(parsed)
      }
      const savedReminders = window.localStorage.getItem(REMINDERS_STORAGE_KEY)
      const perm: ReminderSettingsState["browserPermission"] =
        typeof Notification === "undefined"
          ? "unsupported"
          : (Notification.permission as "default" | "granted" | "denied")
      if (savedReminders) {
        const parsed = JSON.parse(savedReminders)
        setReminders({ ...DEFAULT_REMINDERS, ...parsed, browserPermission: perm })
      } else {
        setReminders({ ...DEFAULT_REMINDERS, browserPermission: perm })
      }
    } catch {
      // Ignore storage restrictions
    }
  }, [])

  // Persist checklist
  useEffect(() => {
    if (typeof window === "undefined" || checklist.length === 0) return
    try {
      window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checklist))
    } catch {
      // ignore
    }
  }, [checklist])

  // Persist profile
  const handleChangeProfile = useCallback((next: UserProfileId) => {
    setProfile(next)
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, next)
    } catch {
      // ignore
    }
  }, [])

  // Persist reminders
  const handleUpdateReminders = useCallback((next: ReminderSettingsState) => {
    setReminders(next)
    try {
      window.localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
  }, [])

  const handleRequestNotificationPermission = useCallback(async () => {
    if (typeof window === "undefined" || typeof Notification === "undefined") {
      handleUpdateReminders({ ...reminders, browserPermission: "unsupported" })
      return
    }
    try {
      const res = await Notification.requestPermission()
      handleUpdateReminders({
        ...reminders,
        browserPermission: res,
        masterEnabled: res === "granted" ? true : reminders.masterEnabled,
      })
    } catch {
      // ignore
    }
  }, [reminders, handleUpdateReminders])

  // Open location picker if top-right desktop header pill is clicked
  useEffect(() => {
    if (openLocationPickerSignal && openLocationPickerSignal > 0) {
      setModal({ type: "location_picker" })
    }
  }, [openLocationPickerSignal])

  // Merge new condition-driven checklist items WITHOUT deleting user progress
  const mergeRecommendedChecklist = useCallback((data: InterventionPlanPayload) => {
    const recommended = data.prepCategories.flatMap((c) => c.checklistItems)
    setChecklist((prev) => {
      const byId = new Map(prev.map((item) => [item.id, item]))
      const next: ChecklistItemState[] = [...prev]
      for (const rec of recommended) {
        if (!byId.has(rec.id)) {
          next.push({
            id: rec.id,
            label: rec.label,
            completed: false,
            category: rec.category,
          })
        }
      }
      return next
    })
  }, [])

  const syncHeader = useCallback(
    (data: InterventionPlanPayload) => {
      if (!onHeaderMetaChange) return
      onHeaderMetaChange({
        ecoShieldLabel: data.location.city || data.location.displayName,
        serviceState:
          data.serviceState === "UNAVAILABLE"
            ? "UNAVAILABLE"
            : data.serviceState === "PARTIAL"
            ? "PARTIAL"
            : data.serviceState === "CACHED"
            ? "STALE"
            : "LIVE",
        serviceLabel: data.serviceLabel,
        lastUpdatedAt: data.generatedAtIso,
        banner: {
          kind:
            data.serviceState === "UNAVAILABLE"
              ? "unavailable_status"
              : data.advisoryBanner.severity === "high" ||
                data.advisoryBanner.severity === "elevated"
              ? "application_advisory"
              : "neutral_status",
          heading: data.advisoryBanner.heading,
          message: data.advisoryBanner.message,
          sourceNote: data.advisoryBanner.sourceNote,
        },
      })
    },
    [onHeaderMetaChange]
  )

  const fetchPlan = useCallback(
    async (
      loc: typeof activeLoc,
      prof: UserProfileId,
      isRefresh = false
    ) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      const seq = ++seqRef.current

      if (isRefresh) setRefreshing(true)
      else if (!payload) setLoading(true)
      setError(null)

      try {
        const sp = new URLSearchParams({
          profile: prof,
          historical: "1",
        })
        if (loc) {
          sp.set("lat", String(loc.latitude))
          sp.set("lon", String(loc.longitude))
          sp.set("name", loc.displayName)
          sp.set("state", loc.state)
          sp.set("mode", loc.mode)
          if (loc.cityId) sp.set("cityId", loc.cityId)
        } else {
          // Neutral initial India reference city when GPS has not been granted yet
          sp.set("cityId", "thane")
          sp.set("mode", "selected_location")
        }
        if (isRefresh) sp.set("refresh", "1")

        const res = await fetch(`/api/environment/intervention-plan?${sp.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        })
        const json = await res.json()
        if (controller.signal.aborted || seq !== seqRef.current) return

        if (!res.ok || !json?.ok || !json?.data) {
          throw new Error(json?.error?.message || `HTTP ${res.status}`)
        }

        const data: InterventionPlanPayload = json.data
        setPayload(data)
        mergeRecommendedChecklist(data)
        syncHeader(data)
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return
        if (seq !== seqRef.current) return
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load live Intervention Plan right now."
        )
      } finally {
        if (seq === seqRef.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [mergeRecommendedChecklist, payload, syncHeader]
  )

  const handleUseDeviceLocation = useCallback(async () => {
    setGeoLocating(true)
    setGeoNotice(null)
    try {
      const fix: DeviceLocationFix = await requestCurrentDeviceLocation()
      const nextLoc = {
        latitude: fix.latitude,
        longitude: fix.longitude,
        displayName: fix.displayName || "Current Location",
        city: fix.city || fix.locality || "Current Location",
        state: fix.state || "India",
        mode: "device_gps" as const,
      }
      setActiveLoc(nextLoc)
      setGeoNotice(null)
    } catch (err: any) {
      const msg =
        err?.code === "PERMISSION_DENIED"
          ? "Location permission denied. You can retry GPS anytime or select any Indian city manually."
          : err?.message || "Unable to detect device GPS. Please select a city manually."
      setGeoNotice(msg)
    } finally {
      setGeoLocating(false)
    }
  }, [])

  // On first mount, try reading browser GPS if already granted (non-intrusive), else fetch immediately
  useEffect(() => {
    if (gpsAttemptedRef.current) return
    gpsAttemptedRef.current = true
    if (typeof navigator !== "undefined" && "permissions" in navigator) {
      navigator.permissions
        .query({ name: "geolocation" as PermissionName })
        .then((status) => {
          if (status.state === "granted") {
            handleUseDeviceLocation()
          }
        })
        .catch(() => {
          // Permissions API not supported — user can click Use My Location
        })
    }
  }, [handleUseDeviceLocation])

  // Fetch when location or profile changes
  useEffect(() => {
    fetchPlan(activeLoc, profile, false)
    return () => {
      abortRef.current?.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLoc, profile])

  // Controlled 5-minute background refresh while tab is mounted
  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return
      fetchPlan(activeLoc, profile, true)
    }, POLL_INTERVAL_MS)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLoc, profile])

  const handleToggleChecklistItem = useCallback((id: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, completed: !item.completed } : item))
    )
  }, [])

  const handleAddChecklistItem = useCallback((label: string) => {
    const id = `custom_${Date.now()}`
    setChecklist((prev) => [{ id, label, completed: false, isCustom: true }, ...prev])
  }, [])

  const handleResetChecklist = useCallback(() => {
    setChecklist((prev) => prev.map((item) => ({ ...item, completed: false })))
  }, [])

  const handleToggleMasterReminders = useCallback(() => {
    const nextEnabled = !reminders.masterEnabled
    handleUpdateReminders({ ...reminders, masterEnabled: nextEnabled })
  }, [reminders, handleUpdateReminders])

  if (isDesktop === null || (loading && !payload)) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 p-6 text-center text-[#3D405B]">
        <Loader2 size={28} className="animate-spin text-[#3F7046]" />
        <div className="font-serif text-base font-bold">
          Preparing your location-aware Intervention Plan…
        </div>
        <p className="text-xs text-[#5B6275] max-w-sm">
          Fetching live weather, 48-hour forecast, air quality, and seasonal preparation guidance.
        </p>
      </div>
    )
  }

  if (!payload) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="font-serif text-lg font-bold text-[#1F2437]">
          Unable to load Intervention Plan
        </div>
        <p className="text-xs text-[#5B6275] max-w-md">
          {error ?? "Environmental weather feeds could not be reached."}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => fetchPlan(activeLoc, profile, true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#3F7046] px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <RefreshCw size={14} />
            <span>Retry</span>
          </button>
          <button
            type="button"
            onClick={handleUseDeviceLocation}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#3F7046] bg-[#EDF5EE] px-4 py-2 text-xs font-bold text-[#255430] cursor-pointer"
          >
            <Crosshair size={14} />
            <span>Use My Location</span>
          </button>
          <button
            type="button"
            onClick={() => setModal({ type: "location_picker" })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DCD1] bg-white px-4 py-2 text-xs font-bold text-[#24283B] cursor-pointer"
          >
            <MapPin size={14} />
            <span>Select City</span>
          </button>
        </div>
      </div>
    )
  }

  const lastUpdatedFormatted = formatIstTimestamp(payload.generatedAtIso)

  return (
    <>
      {isDesktop ? (
        <InterventionPlanDesktop
          payload={payload}
          activeSubTab={desktopTab}
          selectedSeason={selectedSeason}
          selectedMonth={selectedMonth}
          profile={profile}
          checklist={checklist}
          reminders={reminders}
          refreshing={refreshing}
          lastUpdatedFormatted={lastUpdatedFormatted}
          onSubTabChange={setDesktopTab}
          onSelectSeason={setSelectedSeason}
          onSelectMonth={setSelectedMonth}
          onChangeProfile={handleChangeProfile}
          onRefresh={() => fetchPlan(activeLoc, profile, true)}
          onOpenModal={setModal}
          onToggleMasterReminders={handleToggleMasterReminders}
          onToggleChecklistItem={handleToggleChecklistItem}
          onAddChecklistItem={handleAddChecklistItem}
          onResetChecklist={handleResetChecklist}
          onNavigateTab={onNavigateTab}
        />
      ) : (
        <InterventionPlanMobile
          payload={payload}
          mobileMode={mobileMode}
          selectedSeason={selectedSeason}
          selectedMonth={selectedMonth}
          reminders={reminders}
          refreshing={refreshing}
          lastUpdatedFormatted={lastUpdatedFormatted}
          onMobileModeChange={setMobileMode}
          onSelectSeason={setSelectedSeason}
          onSelectMonth={setSelectedMonth}
          onRefresh={() => fetchPlan(activeLoc, profile, true)}
          onOpenModal={setModal}
          onNavigateTab={onNavigateTab}
          onOpenMobileMenu={onOpenMobileMenu}
        />
      )}

      <InterventionPlanModals
        modal={modal}
        payload={payload}
        profile={profile}
        checklist={checklist}
        reminders={reminders}
        geoLocating={geoLocating}
        geoNotice={geoNotice}
        onClose={() => setModal(null)}
        onUseDeviceLocation={handleUseDeviceLocation}
        onSelectLocation={(loc) => {
          setActiveLoc({
            latitude: loc.latitude,
            longitude: loc.longitude,
            displayName: loc.displayName,
            city: loc.city,
            state: loc.state,
            cityId: loc.cityId,
            mode: "selected_location",
          })
          setGeoNotice(null)
        }}
        onChangeProfile={handleChangeProfile}
        onToggleChecklistItem={handleToggleChecklistItem}
        onAddChecklistItem={handleAddChecklistItem}
        onResetChecklist={handleResetChecklist}
        onUpdateReminders={handleUpdateReminders}
        onRequestNotificationPermission={handleRequestNotificationPermission}
        onNavigateTab={onNavigateTab}
      />
    </>
  )
}
