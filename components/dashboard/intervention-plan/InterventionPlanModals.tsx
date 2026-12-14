"use client"

import React, { useEffect, useState } from "react"
import {
  X,
  Search,
  Crosshair,
  MapPin,
  CheckCircle2,
  Circle,
  Plus,
  RotateCcw,
  Bell,
  Phone,
  ShieldAlert,
  ExternalLink,
  AlertTriangle,
  Check,
  Loader2,
  User,
  Briefcase,
  Users,
  HeartHandshake,
} from "lucide-react"
import { ALL_36_INDIA_REGIONS } from "@/lib/environment/india-registry"
import type {
  ActionNowCard,
  EmergencyChecklistItem,
  InterventionPlanPayload,
  InterventionSeason,
  PrepCategoryRecommendation,
  ReminderTypeId,
  TemperatureRangeCard,
  UserProfileId,
} from "@/lib/environment/intervention-plan-types"
import type { TabId } from "../dashboard"
import {
  ActionNowIcon,
  EmergencyChecklistIcon,
  PrepCategoryIllustration,
  ReminderCardIcon,
} from "./InterventionPlanIllustrations"

export interface ChecklistItemState {
  id: string
  label: string
  completed: boolean
  isCustom?: boolean
  category?: string
}

export interface ReminderSettingsState {
  masterEnabled: boolean
  browserPermission: "default" | "granted" | "denied" | "unsupported"
  items: Record<
    ReminderTypeId,
    {
      enabled: boolean
      time: string
    }
  >
}

export type InterventionModalState =
  | null
  | { type: "location_picker" }
  | { type: "action_detail"; action: ActionNowCard }
  | { type: "prep_detail"; category: PrepCategoryRecommendation }
  | { type: "temp_detail"; card: TemperatureRangeCard }
  | { type: "temp_info" }
  | { type: "season_detail"; season: InterventionSeason }
  | { type: "risk_detail" }
  | { type: "reminder_settings"; focusId?: ReminderTypeId }
  | { type: "checklist" }
  | { type: "emergency_item"; item: EmergencyChecklistItem }
  | { type: "profile_sheet" }

interface LocationOption {
  id?: string
  cityId?: string
  name: string
  displayName: string
  city: string
  state: string
  latitude: number
  longitude: number
}

interface InterventionPlanModalsProps {
  modal: InterventionModalState
  payload: InterventionPlanPayload
  profile: UserProfileId
  checklist: ChecklistItemState[]
  reminders: ReminderSettingsState
  geoLocating: boolean
  geoNotice: string | null
  onClose: () => void
  onUseDeviceLocation: () => void
  onSelectLocation: (loc: {
    latitude: number
    longitude: number
    displayName: string
    city: string
    state: string
    cityId?: string
  }) => void
  onChangeProfile: (p: UserProfileId) => void
  onToggleChecklistItem: (id: string) => void
  onAddChecklistItem: (label: string) => void
  onResetChecklist: () => void
  onUpdateReminders: (next: ReminderSettingsState) => void
  onRequestNotificationPermission: () => Promise<void>
  onNavigateTab?: (tab: TabId) => void
}

export function InterventionPlanModals({
  modal,
  payload,
  profile,
  checklist,
  reminders,
  geoLocating,
  geoNotice,
  onClose,
  onUseDeviceLocation,
  onSelectLocation,
  onChangeProfile,
  onToggleChecklistItem,
  onAddChecklistItem,
  onResetChecklist,
  onUpdateReminders,
  onRequestNotificationPermission,
  onNavigateTab,
}: InterventionPlanModalsProps) {
  const [searchQuery, setSearchQuery] = useState("")
  const [searchResults, setSearchResults] = useState<LocationOption[]>([])
  const [searching, setSearching] = useState(false)
  const [selectedState, setSelectedState] = useState(payload.location.state || "Maharashtra")
  const [stateCities, setStateCities] = useState<LocationOption[]>([])
  const [loadingCities, setLoadingCities] = useState(false)
  const [newTaskText, setNewTaskText] = useState("")

  // Close on Escape
  useEffect(() => {
    if (!modal) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [modal, onClose])

  // Load state cities when location_picker is open
  useEffect(() => {
    if (modal?.type !== "location_picker") return
    let active = true
    setLoadingCities(true)
    fetch(`/api/environment/locations?state=${encodeURIComponent(selectedState)}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return
        const list = Array.isArray(json?.data?.locations) ? json.data.locations : []
        setStateCities(
          list.map((l: any) => ({
            id: l.id,
            cityId: l.historicalCityId ?? l.id,
            name: l.city || l.displayName,
            displayName: l.displayName || `${l.city}, ${l.state}`,
            city: l.city || l.displayName,
            state: l.state || selectedState,
            latitude: l.latitude,
            longitude: l.longitude,
          }))
        )
      })
      .catch(() => {
        if (active) setStateCities([])
      })
      .finally(() => {
        if (active) setLoadingCities(false)
      })
    return () => {
      active = false
    }
  }, [modal?.type, selectedState])

  // Debounced live India search
  useEffect(() => {
    if (modal?.type !== "location_picker") return
    const trimmed = searchQuery.trim()
    if (trimmed.length < 2) {
      setSearchResults([])
      return
    }
    const timer = setTimeout(() => {
      setSearching(true)
      fetch(`/api/environment/locations?q=${encodeURIComponent(trimmed)}&count=8`)
        .then((r) => r.json())
        .then((json) => {
          const list = Array.isArray(json?.data?.results)
            ? json.data.results
            : Array.isArray(json?.data?.locations)
            ? json.data.locations
            : []
          setSearchResults(
            list.map((l: any) => ({
              id: l.id,
              cityId: l.historicalCityId ?? l.id,
              name: l.city || l.name || l.displayName,
              displayName: l.displayName || `${l.city || l.name}, ${l.state || "India"}`,
              city: l.city || l.name || l.displayName,
              state: l.state || "India",
              latitude: l.latitude,
              longitude: l.longitude,
            }))
          )
        })
        .catch(() => setSearchResults([]))
        .finally(() => setSearching(false))
    }, 300)
    return () => clearTimeout(timer)
  }, [modal?.type, searchQuery])

  if (!modal) return null

  const completedCount = checklist.filter((i) => i.completed).length
  const remainingCount = checklist.length - completedCount
  const isRainy = payload.mood === "rainy"

  return (
    <div
      className="fixed inset-0 z-[10020] flex items-end sm:items-center justify-center bg-[#23273A]/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="relative w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[#D7DDD2] bg-[#FAF9F4] text-[#24283B] shadow-2xl">
        {/* Top handle for mobile sheets */}
        <div className="sm:hidden flex justify-center pt-2.5">
          <span className="h-1 w-10 rounded-full bg-[#CBD3C8]" />
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="absolute right-3.5 top-3.5 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-[#DCE1D7] bg-white text-[#3D405B] hover:bg-[#EFECE2] cursor-pointer"
        >
          <X size={18} />
        </button>

        {/* 1. LOCATION PICKER */}
        {modal.type === "location_picker" && (
          <div className="p-5 space-y-4">
            <div>
              <h3 className="font-serif text-lg font-bold text-[#24283B]">
                Choose Your Location
              </h3>
              <p className="text-xs text-[#5B6275] mt-0.5">
                Use live device GPS or explore any Indian city, district, state, or UT.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                onUseDeviceLocation()
                onClose()
              }}
              disabled={geoLocating}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#3D7249] px-4 py-3 text-sm font-semibold text-white hover:bg-[#315D3B] disabled:opacity-60 cursor-pointer"
            >
              {geoLocating ? <Loader2 size={16} className="animate-spin" /> : <Crosshair size={16} />}
              <span>{geoLocating ? "Detecting GPS Location…" : "Use My Live Location (GPS)"}</span>
            </button>

            {geoNotice && (
              <div className="rounded-xl border border-[#E5CFA3] bg-[#FDF6E4] px-3 py-2 text-xs text-[#7C5A1A]">
                {geoNotice}
              </div>
            )}

            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B7280]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any city or town in India (e.g. Srinagar, Kochi, Leh)…"
                className="w-full rounded-xl border border-[#D4DCD1] bg-white pl-9 pr-3 py-2.5 text-sm text-[#24283B] placeholder:text-[#8A919E] focus:outline-none focus:ring-2 focus:ring-[#3D7249]/40"
              />
            </div>

            {searching && (
              <div className="flex items-center gap-2 text-xs text-[#5B6275]">
                <Loader2 size={14} className="animate-spin" /> Searching India locations…
              </div>
            )}

            {searchResults.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6275]">
                  Search Results
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1">
                  {searchResults.map((loc, idx) => (
                    <button
                      key={`${loc.displayName}-${idx}`}
                      type="button"
                      onClick={() => {
                        onSelectLocation(loc)
                        onClose()
                      }}
                      className="w-full flex items-center justify-between rounded-xl border border-[#E3E7DF] bg-white px-3 py-2 text-left text-xs hover:bg-[#EDF4EC] cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-semibold text-[#24283B]">
                        <MapPin size={14} className="text-[#3D7249] shrink-0" />
                        <span>{loc.displayName}</span>
                      </span>
                      <span className="text-[10px] text-[#6B7280]">Select</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-[#E4E7DF] pt-3 space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6275]">
                Browse by State / Union Territory (All 36)
              </div>
              <select
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value)}
                aria-label="Select Indian State or Union Territory"
                className="w-full rounded-xl border border-[#D4DCD1] bg-white px-3 py-2.5 text-sm font-medium text-[#24283B]"
              >
                {ALL_36_INDIA_REGIONS.map((region) => (
                  <option key={region} value={region}>
                    {region}
                  </option>
                ))}
              </select>

              {loadingCities ? (
                <div className="text-xs text-[#5B6275] py-2">Loading cities in {selectedState}…</div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto">
                  {stateCities.map((c, idx) => (
                    <button
                      key={`${c.city}-${idx}`}
                      type="button"
                      onClick={() => {
                        onSelectLocation(c)
                        onClose()
                      }}
                      className="rounded-lg border border-[#E1E6DC] bg-white px-2.5 py-2 text-left text-xs font-medium text-[#24283B] hover:border-[#3D7249] hover:bg-[#EDF4EC] truncate cursor-pointer"
                    >
                      {c.city}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. ACTION NOW DETAIL */}
        {modal.type === "action_detail" && (
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-3 pr-8">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF4EC] border border-[#D7E2D3]">
                <ActionNowIcon iconKey={modal.action.iconKey} className="h-8 w-8" />
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold text-[#24283B]">
                  {modal.action.title}
                </h3>
                <p className="text-xs text-[#5B6275]">{modal.action.sourceNote}</p>
              </div>
            </div>

            <div className="rounded-xl border border-[#D9E5D6] bg-[#EFF6EE] p-3.5 text-xs text-[#264A32]">
              <span className="font-bold">Why this is recommended right now: </span>
              {modal.action.reason}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B6275]">
                Practical Steps
              </div>
              <ul className="space-y-2">
                {modal.action.details.map((step, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 rounded-xl border border-[#E6E9E1] bg-white p-3 text-sm text-[#2D3248]"
                  >
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#3D7249]" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* 3. PREP CATEGORY DETAIL (Wear / Carry / Eat / Outdoor / Home / Commute) */}
        {modal.type === "prep_detail" && (
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-3.5 pr-8">
              <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#DDE4D9] bg-white p-1.5">
                <PrepCategoryIllustration
                  categoryId={modal.category.id}
                  rainy={isRainy}
                  className="h-11 w-14"
                />
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold text-[#24283B]">
                  {modal.category.title}
                </h3>
                <p className="text-xs text-[#5B6275]">
                  {payload.location.displayName} · {payload.tempClassification.shortBadge}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#DCE5D8] bg-[#F1F6EF] p-3 text-xs text-[#2B4E35]">
              <span className="font-bold">Reason: </span>
              {modal.category.reason}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B6275]">
                Recommendations
              </div>
              <ul className="space-y-1.5">
                {modal.category.bullets.map((b, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 rounded-xl border border-[#E7EAE2] bg-white px-3 py-2.5 text-sm text-[#2C3147]"
                  >
                    <Check size={15} className="mt-0.5 shrink-0 text-[#3D7249]" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            {modal.category.checklistItems.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#5B6275]">
                  Quick Checklist
                </div>
                <div className="space-y-1.5">
                  {modal.category.checklistItems.map((ci) => {
                    const stateItem = checklist.find((x) => x.id === ci.id)
                    const done = stateItem?.completed ?? false
                    return (
                      <button
                        key={ci.id}
                        type="button"
                        onClick={() => onToggleChecklistItem(ci.id)}
                        className="w-full flex items-center gap-2.5 rounded-xl border border-[#E2E6DE] bg-white px-3 py-2.5 text-left text-xs font-medium text-[#24283B] hover:bg-[#F3F7F1] cursor-pointer"
                      >
                        {done ? (
                          <CheckCircle2 size={16} className="text-[#3D7249] shrink-0" />
                        ) : (
                          <Circle size={16} className="text-[#94A3B8] shrink-0" />
                        )}
                        <span className={done ? "line-through text-[#6B7280]" : ""}>
                          {ci.label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {modal.category.supportingFactors.map((f, i) => (
                <span
                  key={i}
                  className="rounded-full border border-[#DDE3DA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#4B5268]"
                >
                  {f}
                </span>
              ))}
            </div>

            {modal.category.cautionNote && (
              <p className="rounded-xl border border-[#EBDDC2] bg-[#FCF7EC] p-3 text-[11px] text-[#75561C]">
                {modal.category.cautionNote}
              </p>
            )}

            {modal.category.relatedTab && onNavigateTab && (
              <button
                type="button"
                onClick={() => {
                  onNavigateTab(modal.category.relatedTab!)
                  onClose()
                }}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#3D7249] bg-[#EDF5EE] px-4 py-2.5 text-xs font-bold text-[#2B5937] hover:bg-[#E1EFE3] cursor-pointer"
              >
                <span>{modal.category.relatedTabLabel ?? "Open Related Section"}</span>
                <ExternalLink size={14} />
              </button>
            )}
          </div>
        )}

        {/* 4. TEMPERATURE RANGE DETAIL */}
        {modal.type === "temp_detail" && (
          <div className="p-5 space-y-4">
            <div className="pr-8">
              <span className="inline-flex rounded-full bg-[#EAF2EA] px-2.5 py-0.5 text-[11px] font-bold text-[#2F613E]">
                {modal.card.isActive ? "Active for Current Conditions" : "Temperature Range Guide"}
              </span>
              <h3 className="mt-1.5 font-serif text-xl font-bold text-[#24283B]">
                {modal.card.heading} · {modal.card.subheading}
              </h3>
            </div>

            <ul className="space-y-2">
              {modal.card.bullets.map((b, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2.5 rounded-xl border border-[#E5E8E0] bg-white p-3 text-sm text-[#2B3046]"
                >
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#3D7249]" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>

            <div className="rounded-xl border border-[#DCE4D9] bg-[#F2F6F0] p-3.5 text-xs text-[#344055] space-y-1.5">
              <div className="font-bold text-[#24283B]">Detailed Internal Bands</div>
              <p>{modal.card.detailedGuidance}</p>
              <p className="text-[11px] text-[#5E6579]">{modal.card.note}</p>
            </div>
          </div>
        )}

        {/* 5. TEMPERATURE INFO EXPLAINER */}
        {modal.type === "temp_info" && (
          <div className="p-5 space-y-3.5">
            <h3 className="font-serif text-lg font-bold text-[#24283B] pr-8">
              How Temperature Preparation Bands Work
            </h3>
            <p className="text-xs text-[#4C5368] leading-relaxed">
              The three main temperature cards (&lt;20°C, 20°C–30°C, &gt;30°C) provide a quick visual
              overview. Internally, Climora evaluates <strong>7 detailed preparation bands</strong>{" "}
              (&lt;0°C Freezing, 0–&lt;10°C Cold, 10–&lt;20°C Cool, 20–30°C Moderate, &gt;30–35°C Warm,
              &gt;35–40°C Elevated Heat, and &gt;40°C Extreme-Temperature Precautions) combined with
              feels-like temperature, humidity, rainfall, wind, UV, and air quality.
            </p>
            <div className="rounded-xl border border-[#DCE4D9] bg-white p-3.5 text-xs space-y-1">
              <div className="font-bold text-[#24283B]">
                Current Classification: {payload.tempClassification.guidanceTitle}
              </div>
              <p className="text-[#555C70]">{payload.tempClassification.explanation}</p>
            </div>
            <p className="text-[11px] text-[#6B7280]">
              Note: Air temperature alone is never classified as an official heatwave or cold wave.
              Official IMD, NDMA, and CPCB advisories always take priority.
            </p>
          </div>
        )}

        {/* 6. SEASONAL DETAIL SHEET */}
        {modal.type === "season_detail" && (() => {
          const sp = payload.seasonalPlans.find((s) => s.id === modal.season) ?? payload.seasonalPlans[0]
          return (
            <div className="p-5 space-y-4">
              <div className="relative h-32 w-full overflow-hidden rounded-2xl border border-[#DCE2D8]">
                <img
                  src={sp.imagePath}
                  alt={`${sp.name} landscape illustration`}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#1D2434]/80 via-[#1D2434]/20 to-transparent flex items-end p-3.5">
                  <div className="text-white">
                    <div className="font-serif text-lg font-bold">
                      {sp.name} {sp.period}
                    </div>
                    <div className="text-xs text-white/90">
                      {payload.location.city}, {payload.location.state}
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-sm text-[#2C3147] leading-relaxed">{sp.overview}</p>

              <div className="rounded-xl border border-[#D9E5D6] bg-[#EFF6EE] p-3 text-xs text-[#254B33] space-y-1">
                <div className="font-bold">Regional Context ({payload.location.state})</div>
                <p>{sp.regionalContext}</p>
                <p className="text-[11px] opacity-90">{sp.historicalNote}</p>
              </div>

              {[
                { label: "What to Wear", items: sp.whatToWear },
                { label: "What to Eat & Drink", items: sp.whatToEatDrink },
                { label: "What to Carry", items: sp.whatToCarry },
                { label: "Outdoor Preparation", items: sp.outdoorPrep },
                { label: "Home Preparation", items: sp.homePrep },
                { label: "Commute & Travel", items: sp.commutePrep },
                { label: "Emergency Precautions", items: sp.emergencyPrecautions },
              ].map((sec) => (
                <div key={sec.label} className="space-y-1.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#5B6275]">
                    {sec.label}
                  </div>
                  <ul className="space-y-1 rounded-xl border border-[#E6E9E1] bg-white p-3 text-xs text-[#2E344A]">
                    {sec.items.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#3D7249] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )
        })()}

        {/* 7. RISK & HEALTH GUIDANCE DETAIL */}
        {modal.type === "risk_detail" && (
          <div className="p-5 space-y-4">
            <div className="pr-8">
              <h3 className="font-serif text-lg font-bold text-[#24283B]">
                Risk & Health Guidance
              </h3>
              <p className="text-xs text-[#5B6275]">
                Area-specific environmental indicators for {payload.location.displayName}
              </p>
            </div>
            <div className="space-y-2.5">
              {payload.riskGuidance.map((row) => (
                <div
                  key={row.id}
                  className="rounded-xl border border-[#E2E6DE] bg-white p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#24283B]">{row.label}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        row.level === "severe" || row.level === "high"
                          ? "bg-[#FCE6E2] text-[#A83B2A]"
                          : row.level === "moderate"
                          ? "bg-[#FDF2DC] text-[#8E6319]"
                          : row.level === "unavailable"
                          ? "bg-[#ECEEF2] text-[#5B6275]"
                          : "bg-[#E7F2E8] text-[#2D623F]"
                      }`}
                    >
                      {row.levelLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#434A60]">{row.summary}</p>
                  <p className="text-xs font-medium text-[#2F5E3D]">{row.actionNote}</p>
                  <div className="text-[10px] text-[#7A8194]">Status: {row.sourceStatus}</div>
                </div>
              ))}
            </div>
            <p className="rounded-xl border border-[#EBDDC2] bg-[#FCF7EC] p-3 text-[11px] text-[#75561C]">
              General environmental guidance only — not a medical diagnosis. Follow official IMD/CPCB
              alerts and consult a healthcare professional for personal medical advice.
            </p>
          </div>
        )}

        {/* 8. SMART ALERTS & REMINDERS SETTINGS */}
        {modal.type === "reminder_settings" && (
          <div className="p-5 space-y-4">
            <div className="pr-8">
              <h3 className="font-serif text-lg font-bold text-[#24283B]">
                Smart Alerts & Reminders
              </h3>
              <p className="text-xs text-[#5B6275]">
                Configure timely in-app preparation nudges while Climora is open.
              </p>
            </div>

            {/* Browser Notification Permission Status */}
            <div className="rounded-xl border border-[#DDE4D9] bg-white p-3.5 flex items-center justify-between gap-3">
              <div className="text-xs">
                <div className="font-bold text-[#24283B] flex items-center gap-1.5">
                  <Bell size={14} className="text-[#3D7249]" />
                  <span>Browser Notifications: {reminders.browserPermission}</span>
                </div>
                <p className="text-[11px] text-[#5B6275] mt-0.5">
                  {reminders.browserPermission === "granted"
                    ? "Active while this Climora tab is open. Background push when closed is not active."
                    : reminders.browserPermission === "denied"
                    ? "Blocked in browser settings. In-app nudges remain available while the app is open."
                    : "Click Enable to allow browser alerts during active sessions."}
                </p>
              </div>
              {reminders.browserPermission === "default" && (
                <button
                  type="button"
                  onClick={onRequestNotificationPermission}
                  className="shrink-0 rounded-lg bg-[#3D7249] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#315D3B] cursor-pointer"
                >
                  Allow
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {payload.reminderRecommendations.map((rec) => {
                const cfg = reminders.items[rec.id]
                const isFocused = modal.focusId === rec.id
                return (
                  <div
                    key={rec.id}
                    className={`rounded-xl border p-3.5 space-y-2 ${
                      isFocused
                        ? "border-[#3D7249] bg-[#F2F7F1]"
                        : "border-[#E3E7DF] bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <ReminderCardIcon type={rec.id} className="h-7 w-7" />
                        <div>
                          <div className="text-sm font-bold text-[#24283B]">{rec.title}</div>
                          <div className="text-[11px] text-[#5B6275]">{rec.reason}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={reminders.masterEnabled && cfg.enabled}
                        onClick={() =>
                          onUpdateReminders({
                            ...reminders,
                            masterEnabled: !cfg.enabled ? true : reminders.masterEnabled,
                            items: {
                              ...reminders.items,
                              [rec.id]: { ...cfg, enabled: !cfg.enabled },
                            },
                          })
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                          reminders.masterEnabled && cfg.enabled
                            ? "bg-[#3D7249]"
                            : "bg-[#CBD3CA]"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            reminders.masterEnabled && cfg.enabled
                              ? "translate-x-6"
                              : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-[#ECEFE8]">
                      <label htmlFor={`rem-time-${rec.id}`} className="text-[#5B6275]">
                        Preferred time:
                      </label>
                      <input
                        id={`rem-time-${rec.id}`}
                        type="time"
                        value={cfg.time}
                        onChange={(e) =>
                          onUpdateReminders({
                            ...reminders,
                            items: {
                              ...reminders.items,
                              [rec.id]: { ...cfg, time: e.target.value },
                            },
                          })
                        }
                        className="rounded-lg border border-[#D4DCD1] bg-[#FAF9F4] px-2 py-1 text-xs font-medium text-[#24283B]"
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* 9. FULL INTERACTIVE PERSONAL CHECKLIST */}
        {modal.type === "checklist" && (
          <div className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 pr-8">
              <div>
                <h3 className="font-serif text-lg font-bold text-[#24283B]">
                  Personal Preparation Checklist
                </h3>
                <p className="text-xs text-[#5B6275]">
                  {completedCount} completed · {remainingCount} remaining · Saved on this device
                </p>
              </div>
              <button
                type="button"
                onClick={onResetChecklist}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D7DDD3] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#4B5268] hover:bg-[#F0EFE8] cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                const t = newTaskText.trim()
                if (!t) return
                onAddChecklistItem(t)
                setNewTaskText("")
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                placeholder="Add personal checklist item (e.g. Pack sunglasses)…"
                className="flex-1 rounded-xl border border-[#D4DCD1] bg-white px-3 py-2 text-xs text-[#24283B] focus:outline-none focus:ring-2 focus:ring-[#3D7249]/40"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-[#3D7249] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#315D3B] cursor-pointer"
              >
                <Plus size={14} />
                <span>Add</span>
              </button>
            </form>

            <div className="space-y-1.5 max-h-[50vh] overflow-y-auto">
              {checklist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleChecklistItem(item.id)}
                  className="w-full flex items-center gap-2.5 rounded-xl border border-[#E3E7DF] bg-white px-3.5 py-2.5 text-left text-xs font-medium text-[#24283B] hover:bg-[#F2F7F1] cursor-pointer"
                >
                  {item.completed ? (
                    <CheckCircle2 size={17} className="text-[#3D7249] shrink-0" />
                  ) : (
                    <Circle size={17} className="text-[#94A3B8] shrink-0" />
                  )}
                  <span className={item.completed ? "line-through text-[#6B7280]" : ""}>
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 10. EMERGENCY ITEM DETAIL */}
        {modal.type === "emergency_item" && (
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-3 pr-8">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E5DDD5] bg-white">
                <EmergencyChecklistIcon iconKey={modal.item.iconKey} className="h-7 w-7" />
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold text-[#24283B]">
                  {modal.item.title}
                </h3>
                <p className="text-xs text-[#5B6275]">{modal.item.reason}</p>
              </div>
            </div>

            <ul className="space-y-2">
              {modal.item.steps.map((s, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-xl border border-[#E5E8E0] bg-white p-3 text-xs text-[#2D3248]"
                >
                  <ShieldAlert size={15} className="mt-0.5 shrink-0 text-[#3D7249]" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>

            {modal.item.iconKey === "emergency_call" && (
              <div className="space-y-2 pt-1">
                <div className="text-xs font-bold uppercase tracking-wider text-[#5B6275]">
                  Verified India Emergency Numbers (Tap to Call)
                </div>
                {payload.emergencyContacts.map((c) => (
                  <a
                    key={c.number}
                    href={`tel:${c.number}`}
                    className="flex items-center justify-between rounded-xl border border-[#E4D5D0] bg-[#FDF6F4] px-3.5 py-2.5 text-xs hover:bg-[#FCECE8]"
                  >
                    <div>
                      <div className="font-bold text-[#9A3412]">
                        {c.number} · {c.label}
                      </div>
                      <div className="text-[11px] text-[#6B5751]">{c.description}</div>
                    </div>
                    <Phone size={16} className="text-[#B93822] shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 11. MOBILE PROFILE / PREFERENCES SHEET */}
        {modal.type === "profile_sheet" && (
          <div className="p-5 space-y-4">
            <div className="pr-8">
              <h3 className="font-serif text-lg font-bold text-[#24283B]">
                Personalization & Preferences
              </h3>
              <p className="text-xs text-[#5B6275]">
                Tailor daily preparation guidance without storing sensitive medical data.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "individuals", label: "For Individuals", icon: User },
                  { id: "commuters", label: "For Commuters", icon: Briefcase },
                  { id: "families", label: "For Families", icon: Users },
                  { id: "seniors", label: "For Senior Citizens", icon: HeartHandshake },
                ] as const
              ).map((p) => {
                const Icon = p.icon
                const active = profile === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChangeProfile(p.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "border-[#3D7249] bg-[#EAF4EC] text-[#245230]"
                        : "border-[#E1E6DC] bg-white text-[#3D405B] hover:bg-[#F5F7F2]"
                    }`}
                  >
                    <Icon size={18} />
                    <span>{p.label}</span>
                  </button>
                )
              })}
            </div>

            <div className="rounded-xl border border-[#E2E6DE] bg-white p-3.5 text-xs space-y-1">
              <div className="font-bold text-[#24283B]">
                {payload.profileNotes[profile].title}
              </div>
              <p className="text-[#5B6275]">{payload.profileNotes[profile].subtitle}</p>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-[#EBDDC2] bg-[#FCF7EC] p-3 text-[11px] text-[#75561C]">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <span>
                Your checklist and profile preference stay private on this device. No medical
                records are required or collected.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
