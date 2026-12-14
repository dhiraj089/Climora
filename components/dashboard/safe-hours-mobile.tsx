"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import {
  AlertTriangle,
  Bell,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  CloudRain,
  CloudSun,
  Compass,
  Droplets,
  Flame,
  GitCompareArrows,
  History,
  Home,
  Info,
  Layers,
  LineChart,
  ListChecks,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Menu,
  Moon,
  MoreHorizontal,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  Thermometer,
  Waves,
  Wind,
  X,
  Zap,
} from "lucide-react"
import { ClimoraLogo } from "@/components/branding/ClimoraLogo"
import { requestCurrentDeviceLocation } from "@/lib/environment/geolocation-client"
import {
  ALL_36_INDIA_REGIONS,
  getLocationsForState,
} from "@/lib/environment/india-registry"
import {
  SAFE_HOURS_ACTIVITIES,
  evaluateHourSuitability,
  findBestActivityWindows,
  parseDateKey,
  round1,
  suitabilityBadgeLabel,
  suitabilityRank,
  type DayPeriodKey,
  type SafeHoursActivityId,
  type SafeHoursHourlyRecord,
  type SafeHoursPayload,
  type SuitabilityLevel,
} from "@/lib/environment/safe-hours-core"
import type { EnvironmentalLocation } from "@/lib/environment/types"
import type { SafeHoursSelectedLocation } from "./safe-hours-location-modal"

export type SafeHoursMobileNavTabId =
  | "analytics"
  | "forecast"
  | "historical"
  | "map"
  | "air_quality"
  | "rainfall"
  | "waterlogging"
  | "hotspots"
  | "plan"

interface SafeHoursMobileProps {
  payload: SafeHoursPayload | null
  selectedLoc: SafeHoursSelectedLocation | null
  loading: boolean
  refreshing: boolean
  errorMsg: string | null
  onSelectLocation: (loc: SafeHoursSelectedLocation) => void
  onRefresh: () => void
  onNavigateTab?: (tab: SafeHoursMobileNavTabId) => void
  onOpenMobileMenu?: () => void
  onOpenIntro?: () => void
}

interface MobilePeriodCardData {
  id: string
  periodKey: DayPeriodKey
  label: string
  defaultRange: string
  timeRangeLabel: string
  dateNote: string | null
  isPartial: boolean
  isElapsed: boolean
  minTempC: number | null
  maxTempC: number | null
  peakApparentTempC: number | null
  maxUsAqi: number | null
  totalRainMm: number | null
  maxRainProbPct: number | null
  maxHumidityPct: number | null
  maxWindKmh: number | null
  maxGustKmh: number | null
  maxUvIndex: number | null
  suitability: SuitabilityLevel
  badgeLabel: string
  summary: string
  hours: SafeHoursHourlyRecord[]
}

interface MobileDayTab {
  id: string
  label: string
  dateKey: string
  shortDate: string
  rows: MobilePeriodCardData[]
}

const RECENT_LOCATIONS_KEY = "climora_safe_hours_recent_locations_v1"

const PERIOD_META: Record<DayPeriodKey, { label: string; defaultRange: string; expectedHours: number }> = {
  morning: { label: "Morning", defaultRange: "6 AM – 12 PM", expectedHours: 6 },
  afternoon: { label: "Afternoon", defaultRange: "12 – 5 PM", expectedHours: 5 },
  evening: { label: "Evening", defaultRange: "5 – 10 PM", expectedHours: 5 },
  night: { label: "Night", defaultRange: "10 PM – 6 AM", expectedHours: 8 },
}

const PERIOD_ORDER: DayPeriodKey[] = ["morning", "afternoon", "evening", "night"]

function getMobileBadgeStyle(level: SuitabilityLevel, isElapsed = false): string {
  if (isElapsed) return "bg-[#EBE9DF] text-[#6B6F73]"
  switch (level) {
    case "best_time":
    case "fine":
      return "bg-[#D5E9D6] text-[#2B5A34]"
    case "caution":
      return "bg-[#F7E4A1] text-[#6B5416]"
    case "avoid":
      return "bg-[#F2C8C5] text-[#8B2D26]"
    case "unavailable":
    default:
      return "bg-[#E5E5DC] text-[#5F6169]"
  }
}

function getMobileBadgeLabel(level: SuitabilityLevel, isElapsed = false): string {
  if (isElapsed) return "Passed"
  switch (level) {
    case "best_time":
    case "fine":
      return "Lower Risk"
    case "caution":
      return "Caution"
    case "avoid":
      return "Avoid"
    case "unavailable":
    default:
      return "Not Assessed"
  }
}

function formatMobileTempRange(row: MobilePeriodCardData): string {
  if (row.isElapsed) return "Passed"
  if (row.minTempC === null && row.maxTempC === null) return "—"
  const minR = row.minTempC !== null ? Math.round(row.minTempC) : null
  const maxR = row.maxTempC !== null ? Math.round(row.maxTempC) : null
  if (minR !== null && maxR !== null && minR !== maxR) {
    return `${minR}° – ${maxR}°`
  }
  const single = maxR ?? minR
  return single !== null ? `${single}°` : "—"
}

function formatHour12Compact(hour: number): string {
  const h = ((hour % 24) + 24) % 24
  if (h === 0) return "12 AM"
  if (h < 12) return `${h} AM`
  if (h === 12) return "12 PM"
  return `${h - 12} PM`
}

function buildMobilePeriodCard(
  dayId: string,
  periodKey: DayPeriodKey,
  hours: SafeHoursHourlyRecord[],
  primaryDateKey: string,
  isElapsed: boolean
): MobilePeriodCardData {
  const meta = PERIOD_META[periodKey]
  if (hours.length === 0) {
    return {
      id: `${dayId}-${periodKey}`,
      periodKey,
      label: meta.label,
      defaultRange: meta.defaultRange,
      timeRangeLabel: meta.defaultRange,
      dateNote: null,
      isPartial: true,
      isElapsed,
      minTempC: null,
      maxTempC: null,
      peakApparentTempC: null,
      maxUsAqi: null,
      totalRainMm: null,
      maxRainProbPct: null,
      maxHumidityPct: null,
      maxWindKmh: null,
      maxGustKmh: null,
      maxUvIndex: null,
      suitability: "unavailable",
      badgeLabel: getMobileBadgeLabel("unavailable", isElapsed),
      summary: isElapsed
        ? "This period has already passed today. View Tomorrow for upcoming hours."
        : "Outside the current 48-hour forecast horizon.",
      hours: [],
    }
  }

  const first = hours[0]
  const last = hours[hours.length - 1]
  const isPartial = hours.length < meta.expectedHours
  const timeRangeLabel = isPartial
    ? `${formatHour12Compact(first.hour)} – ${formatHour12Compact((last.hour + 1) % 24)}`
    : meta.defaultRange

  let dateNote: string | null = null
  if (first.dateKey !== last.dateKey) {
    const f = parseDateKey(first.dateKey)
    const l = parseDateKey(last.dateKey)
    dateNote = `${f.short} – ${l.short}`
  } else if (first.dateKey !== primaryDateKey) {
    dateNote = parseDateKey(first.dateKey).short
  }

  const temps = hours.map((h) => h.temperature2m).filter((v): v is number => v !== null)
  const appTemps = hours.map((h) => h.apparentTemperature).filter((v): v is number => v !== null)
  const aqis = hours.map((h) => h.usAqi).filter((v): v is number => v !== null)
  const rainAmts = hours.map((h) => h.rain ?? h.precipitation).filter((v): v is number => v !== null)
  const rainProbs = hours.map((h) => h.precipitationProbability).filter((v): v is number => v !== null)
  const humidities = hours.map((h) => h.relativeHumidity2m).filter((v): v is number => v !== null)
  const winds = hours.map((h) => h.windSpeed10m).filter((v): v is number => v !== null)
  const gusts = hours.map((h) => h.windGusts10m).filter((v): v is number => v !== null)
  const uvs = hours.map((h) => h.uvIndex).filter((v): v is number => v !== null)

  let suitability: SuitabilityLevel = "best_time"
  for (const h of hours) {
    if (suitabilityRank(h.suitability) > suitabilityRank(suitability)) {
      suitability = h.suitability
    }
  }
  if (periodKey === "night" && suitability === "best_time") {
    suitability = "fine"
  }

  const minTempC = temps.length ? round1(Math.min(...temps)) : null
  const maxTempC = temps.length ? round1(Math.max(...temps)) : null
  const peakApparentTempC = appTemps.length ? round1(Math.max(...appTemps)) : null
  const maxUsAqi = aqis.length ? Math.round(Math.max(...aqis)) : null
  const totalRainMm = rainAmts.length ? round1(rainAmts.reduce((a, b) => a + b, 0)) : null
  const maxRainProbPct = rainProbs.length ? Math.round(Math.max(...rainProbs)) : null
  const maxHumidityPct = humidities.length ? Math.round(Math.max(...humidities)) : null
  const maxWindKmh = winds.length ? round1(Math.max(...winds)) : null
  const maxGustKmh = gusts.length ? round1(Math.max(...gusts)) : null
  const maxUvIndex = uvs.length ? round1(Math.max(...uvs)) : null

  const reasons: string[] = []
  if (maxUsAqi !== null && maxUsAqi >= 151) {
    reasons.push(`elevated air pollution (US AQI up to ${maxUsAqi})`)
  } else if (maxUsAqi !== null && maxUsAqi >= 101) {
    reasons.push(`moderate-to-elevated air pollution (US AQI ${maxUsAqi})`)
  }
  if (peakApparentTempC !== null && peakApparentTempC >= 37) {
    reasons.push(`high heat (feels like ${Math.round(peakApparentTempC)}°C)`)
  } else if (peakApparentTempC !== null && peakApparentTempC >= 33) {
    reasons.push(`warm conditions (feels like ${Math.round(peakApparentTempC)}°C)`)
  }
  if (totalRainMm !== null && totalRainMm >= 1.5) {
    reasons.push(`rainfall forecast (${totalRainMm} mm)`)
  } else if (maxRainProbPct !== null && maxRainProbPct >= 55) {
    reasons.push(`high rain probability (${maxRainProbPct}%)`)
  }
  if (maxWindKmh !== null && maxWindKmh >= 30) {
    reasons.push(`gusty winds (${Math.round(maxWindKmh)} km/h)`)
  }
  if (hours.every((h) => h.usAqi === null)) {
    reasons.push("CAMS air quality forecast unavailable")
  }

  const summary =
    reasons.length > 0
      ? `Classified as ${getMobileBadgeLabel(suitability)} due to ${reasons.join(" and ")}.`
      : suitability === "unavailable"
      ? "Insufficient weather or air quality data to assess this period."
      : "Relatively lower heat, dry conditions, and manageable air quality for this period."

  return {
    id: `${dayId}-${periodKey}`,
    periodKey,
    label: meta.label,
    defaultRange: meta.defaultRange,
    timeRangeLabel,
    dateNote,
    isPartial,
    isElapsed,
    minTempC,
    maxTempC,
    peakApparentTempC,
    maxUsAqi,
    totalRainMm,
    maxRainProbPct,
    maxHumidityPct,
    maxWindKmh,
    maxGustKmh,
    maxUvIndex,
    suitability,
    badgeLabel: getMobileBadgeLabel(suitability, false),
    summary,
    hours,
  }
}

function buildMobileDayTabs(hourly: SafeHoursHourlyRecord[]): MobileDayTab[] {
  if (hourly.length === 0) return []

  const dateKeys = Array.from(new Set(hourly.map((h) => h.dateKey))).sort()
  const d0 = dateKeys[0]
  const d1 = dateKeys[1] ?? null
  const d2 = dateKeys[2] ?? null

  const currentIstHour = hourly[0]?.hour ?? 0

  const buildTabForDate = (
    id: string,
    label: string,
    dateKey: string,
    nextDateKey: string | null,
    isToday: boolean
  ): MobileDayTab => {
    const morningHours = hourly.filter(
      (h) => h.dateKey === dateKey && h.hour >= 6 && h.hour < 12
    )
    const afternoonHours = hourly.filter(
      (h) => h.dateKey === dateKey && h.hour >= 12 && h.hour < 17
    )
    const eveningHours = hourly.filter(
      (h) => h.dateKey === dateKey && h.hour >= 17 && h.hour < 22
    )
    // Night spans 10 PM of dateKey to 6 AM of nextDateKey; if it's currently 12 AM–5 AM on Today,
    // include tonight's remaining early-morning hours if late-night hours aren't reached yet.
    let nightHours = hourly.filter(
      (h) =>
        (h.dateKey === dateKey && h.hour >= 22) ||
        (nextDateKey !== null && h.dateKey === nextDateKey && h.hour < 6)
    )
    if (isToday && currentIstHour < 6 && nightHours.length === 0) {
      nightHours = hourly.filter((h) => h.dateKey === dateKey && h.hour < 6)
    }

    const periodMap: Record<DayPeriodKey, SafeHoursHourlyRecord[]> = {
      morning: morningHours,
      afternoon: afternoonHours,
      evening: eveningHours,
      night: nightHours,
    }

    const periodEndHour: Record<DayPeriodKey, number> = {
      morning: 12,
      afternoon: 17,
      evening: 22,
      night: 24,
    }

    const rows = PERIOD_ORDER.map((pk) => {
      const hrs = periodMap[pk]
      const isElapsed = isToday && hrs.length === 0 && currentIstHour >= periodEndHour[pk]
      return buildMobilePeriodCard(id, pk, hrs, dateKey, isElapsed)
    })

    return {
      id,
      label,
      dateKey,
      shortDate: parseDateKey(dateKey).short,
      rows,
    }
  }

  const tabs: MobileDayTab[] = []
  tabs.push(buildTabForDate("today", "Today", d0, d1, true))
  if (d1) {
    tabs.push(buildTabForDate("tomorrow", "Tomorrow", d1, d2, false))
  }
  // Only expose a 3rd day pill if the rolling 48h horizon includes daytime hours (>= 6 AM) on Day 3
  if (d2 && hourly.some((h) => h.dateKey === d2 && h.hour >= 6)) {
    const parsedD2 = parseDateKey(d2)
    tabs.push(buildTabForDate("day3", parsedD2.short, d2, null, false))
  }

  return tabs
}

function PeriodIconBlock({ periodKey }: { periodKey: DayPeriodKey }) {
  switch (periodKey) {
    case "morning":
      return (
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EEF1DF] text-[#526E4D]">
          <Sunrise size={21} strokeWidth={1.75} />
        </div>
      )
    case "afternoon":
      return (
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FCEDD3] text-[#D9822B]">
          <Sun size={21} strokeWidth={1.75} />
        </div>
      )
    case "evening":
      return (
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E5EFF4] text-[#4B7A96]">
          <CloudSun size={21} strokeWidth={1.75} />
        </div>
      )
    case "night":
      return (
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EBE9F6] text-[#6B659E]">
          <Moon size={20} strokeWidth={1.75} />
        </div>
      )
  }
}

function CityscapeSunIllustration() {
  return (
    <svg
      viewBox="0 0 180 110"
      className="h-[92px] w-[154px] pointer-events-none select-none opacity-90"
      aria-hidden="true"
    >
      {/* Soft warm sun glow */}
      <circle cx="90" cy="36" r="24" fill="#FDF3D0" opacity="0.7" />
      <circle cx="90" cy="36" r="15" fill="#F7DC88" opacity="0.85" />
      <circle cx="90" cy="36" r="10.5" fill="#F2C85B" />
      {/* Subtle rays */}
      <g stroke="#F2C85B" strokeWidth="1.5" strokeLinecap="round" opacity="0.65">
        <line x1="90" y1="15" x2="90" y2="19" />
        <line x1="90" y1="53" x2="90" y2="57" />
        <line x1="69" y1="36" x2="73" y2="36" />
        <line x1="107" y1="36" x2="111" y2="36" />
        <line x1="75" y1="21" x2="78" y2="24" />
        <line x1="102" y1="48" x2="105" y2="51" />
        <line x1="105" y1="21" x2="102" y2="24" />
        <line x1="78" y1="48" x2="75" y2="51" />
      </g>

      {/* Distant buildings */}
      <rect x="38" y="64" width="16" height="42" rx="2" fill="#E5EBDF" />
      <rect x="57" y="54" width="18" height="52" rx="2" fill="#DCE4D4" />
      <rect x="108" y="42" width="19" height="64" rx="2" fill="#DCE4D4" />
      <rect x="131" y="34" width="22" height="72" rx="2" fill="#D1DCC8" />
      <rect x="156" y="56" width="16" height="50" rx="2" fill="#E3E9DC" />

      {/* Subtle windows on tallest towers */}
      <g fill="#F7F4EB" opacity="0.7">
        <rect x="136" y="42" width="3" height="4" rx="0.5" />
        <rect x="142" y="42" width="3" height="4" rx="0.5" />
        <rect x="136" y="51" width="3" height="4" rx="0.5" />
        <rect x="142" y="51" width="3" height="4" rx="0.5" />
        <rect x="136" y="60" width="3" height="4" rx="0.5" />
        <rect x="142" y="60" width="3" height="4" rx="0.5" />
        <rect x="113" y="50" width="3" height="4" rx="0.5" />
        <rect x="119" y="50" width="3" height="4" rx="0.5" />
        <rect x="113" y="59" width="3" height="4" rx="0.5" />
        <rect x="119" y="59" width="3" height="4" rx="0.5" />
      </g>

      {/* Foreground trees */}
      <circle cx="28" cy="96" r="10" fill="#B8C8B0" opacity="0.8" />
      <circle cx="48" cy="94" r="12" fill="#A8BC9F" opacity="0.85" />
      <circle cx="68" cy="98" r="9" fill="#C4D2BC" opacity="0.8" />
      <circle cx="96" cy="97" r="10" fill="#B2C4AA" opacity="0.8" />
      <circle cx="118" cy="95" r="11" fill="#A6BA9D" opacity="0.85" />
      <circle cx="144" cy="96" r="12" fill="#9BB192" opacity="0.85" />
      <circle cx="166" cy="98" r="9" fill="#BACAB3" opacity="0.8" />
      <rect x="14" y="103" width="162" height="7" rx="3.5" fill="#E6ECDF" />
    </svg>
  )
}

const QUICK_INDIA_CITIES: SafeHoursSelectedLocation[] = [
  { cityId: "thane", name: "Thane", state: "Maharashtra" },
  { cityId: "mumbai", name: "Mumbai", state: "Maharashtra" },
  { cityId: "delhi", name: "Delhi", state: "Delhi" },
  { cityId: "bengaluru", name: "Bengaluru", state: "Karnataka" },
  { cityId: "chennai", name: "Chennai", state: "Tamil Nadu" },
  { cityId: "hyderabad", name: "Hyderabad", state: "Telangana" },
  { cityId: "kolkata", name: "Kolkata", state: "West Bengal" },
  { cityId: "pune", name: "Pune", state: "Maharashtra" },
  { cityId: "ahmedabad", name: "Ahmedabad", state: "Gujarat" },
  { cityId: "jaipur", name: "Jaipur", state: "Rajasthan" },
  { cityId: "itanagar", name: "Itanagar", state: "Arunachal Pradesh" },
  { cityId: "leh", name: "Leh", state: "Ladakh" },
  { cityId: "shillong", name: "Shillong", state: "Meghalaya" },
  { cityId: "kavaratti", name: "Kavaratti", state: "Lakshadweep" },
]

export function SafeHoursMobile({
  payload,
  selectedLoc,
  loading,
  refreshing,
  errorMsg,
  onSelectLocation,
  onRefresh,
  onNavigateTab,
  onOpenMobileMenu,
  onOpenIntro,
}: SafeHoursMobileProps) {
  const topRef = useRef<HTMLDivElement | null>(null)
  const [advisoryDismissed, setAdvisoryDismissed] = useState(false)
  const [selectedDayId, setSelectedDayId] = useState<string>("today")

  // Bottom Sheets
  const [locationSheetOpen, setLocationSheetOpen] = useState(false)
  const [detailRow, setDetailRow] = useState<MobilePeriodCardData | null>(null)
  const [detailActivityId, setDetailActivityId] = useState<SafeHoursActivityId>("general_outdoor")
  const [plannerSheetOpen, setPlannerSheetOpen] = useState(false)
  const [infoSheetOpen, setInfoSheetOpen] = useState(false)
  const [advisorySheetOpen, setAdvisorySheetOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [moreSheetOpen, setMoreSheetOpen] = useState(false)

  // Location Search State
  const [locQuery, setLocQuery] = useState("")
  const [locResults, setLocResults] = useState<EnvironmentalLocation[]>([])
  const [locSearching, setLocSearching] = useState(false)
  const [selectedStateFilter, setSelectedStateFilter] = useState<string>("")
  const [geoStatus, setGeoStatus] = useState<string | null>(null)
  const [geoLoading, setGeoLoading] = useState(false)
  const [recentLocations, setRecentLocations] = useState<SafeHoursSelectedLocation[]>([])

  // Planner State
  const [plannerActivity, setPlannerActivity] = useState<SafeHoursActivityId>("walking")
  const [plannerDuration, setPlannerDuration] = useState<number>(2)
  const [plannerPeriod, setPlannerPeriod] = useState<DayPeriodKey | "any">("any")

  // Load recent locations from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECENT_LOCATIONS_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          setRecentLocations(parsed.slice(0, 5))
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [])

  // Reset advisory banner when location changes
  useEffect(() => {
    setAdvisoryDismissed(false)
  }, [payload?.location.cityName])

  // Debounced India-wide location search via /api/environment/locations (Open-Meteo Geocoding + registry)
  useEffect(() => {
    if (!locationSheetOpen) return
    const q = locQuery.trim()
    if (q.length < 2) {
      setLocResults([])
      setLocSearching(false)
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLocSearching(true)
      try {
        const res = await fetch(
          `/api/environment/locations?q=${encodeURIComponent(q)}&count=12`,
          { signal: controller.signal }
        )
        if (!res.ok) {
          setLocResults([])
          return
        }
        const json = await res.json()
        if (json?.ok && Array.isArray(json.data?.results)) {
          setLocResults(json.data.results)
        } else {
          setLocResults([])
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          setLocResults([])
        }
      } finally {
        setLocSearching(false)
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [locQuery, locationSheetOpen])

  const dayTabs = useMemo(() => buildMobileDayTabs(payload?.hourly ?? []), [payload?.hourly])

  useEffect(() => {
    if (dayTabs.length > 0 && !dayTabs.some((t) => t.id === selectedDayId)) {
      setSelectedDayId(dayTabs[0].id)
    }
  }, [dayTabs, selectedDayId])

  const activeDayTab = useMemo(() => {
    return dayTabs.find((t) => t.id === selectedDayId) ?? dayTabs[0] ?? null
  }, [dayTabs, selectedDayId])

  const plannerResult = useMemo(() => {
    if (!payload || payload.hourly.length === 0) return null
    return findBestActivityWindows(payload.hourly, {
      activityId: plannerActivity,
      durationHours: plannerDuration,
      preferredPeriod: plannerPeriod,
      flexibleTiming: true,
    })
  }, [payload, plannerActivity, plannerDuration, plannerPeriod])

  // Re-evaluate detailRow hours when user switches activity profile inside detail sheet
  const detailReevaluated = useMemo(() => {
    if (!detailRow) return null
    const profile =
      SAFE_HOURS_ACTIVITIES.find((a) => a.id === detailActivityId) ?? SAFE_HOURS_ACTIVITIES[0]
    const hours = detailRow.hours.map((h) => ({
      ...h,
      ...evaluateHourSuitability(h, profile),
    }))
    let worst: SuitabilityLevel = "best_time"
    for (const h of hours) {
      if (suitabilityRank(h.suitability) > suitabilityRank(worst)) {
        worst = h.suitability
      }
    }
    if (detailRow.periodKey === "night" && worst === "best_time") {
      worst = "fine"
    }
    return {
      profile,
      hours,
      suitability: hours.length > 0 ? worst : detailRow.suitability,
      badgeLabel: getMobileBadgeLabel(hours.length > 0 ? worst : detailRow.suitability, detailRow.isElapsed),
    }
  }, [detailRow, detailActivityId])

  const saveAndSelectLocation = (loc: SafeHoursSelectedLocation) => {
    try {
      const next = [
        loc,
        ...recentLocations.filter((r) => r.name.toLowerCase() !== loc.name.toLowerCase()),
      ].slice(0, 5)
      setRecentLocations(next)
      localStorage.setItem(RECENT_LOCATIONS_KEY, JSON.stringify(next))
    } catch {
      // ignore storage errors
    }
    onSelectLocation(loc)
    setLocationSheetOpen(false)
    setLocQuery("")
  }

  const handleUseMyLocation = async () => {
    setGeoLoading(true)
    setGeoStatus("Requesting location permission…")
    try {
      const fix = await requestCurrentDeviceLocation()
      setGeoLoading(false)
      setGeoStatus(null)
      saveAndSelectLocation({
        lat: fix.latitude,
        lon: fix.longitude,
        name: fix.city ?? fix.suburb ?? fix.locality ?? fix.displayName,
        state: fix.state ?? "India",
      })
    } catch (err) {
      setGeoLoading(false)
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Unable to determine your GPS location. Please search manually below."
      setGeoStatus(msg)
    }
  }

  const locationDisplayName =
    payload?.location.cityName ?? selectedLoc?.name ?? "Thane"

  const updatedLabel = payload?.updatedTimeLabel
    ? `Updated ${payload.updatedTimeLabel}`
    : loading
    ? "Updating…"
    : "Tap to refresh"

  const unreadCount =
    payload && payload.advisory.severity !== "info" ? 1 : 0

  // Short concise advisory line matching the reference banner
  const shortAdvisoryText = useMemo(() => {
    if (!payload) {
      return `Loading environmental outlook for ${locationDisplayName}…`
    }
    if (payload.summary.worstUsAqi !== null && payload.summary.worstUsAqi >= 101) {
      return `Elevated Air Pollution (US AQI ${payload.summary.worstUsAqi}) – ${locationDisplayName}.`
    }
    if (payload.summary.peakTempC !== null && payload.summary.peakTempC >= 38) {
      return `High Heat Forecast (${payload.summary.peakTempC}°C peak) – ${locationDisplayName}.`
    }
    if (payload.summary.totalRain48hMm !== null && payload.summary.totalRain48hMm >= 25) {
      return `Heavy Rainfall Forecast (${payload.summary.totalRain48hMm} mm) – ${locationDisplayName}.`
    }
    return `48-hour forecast active for ${locationDisplayName}.`
  }, [payload, locationDisplayName])

  const stateCities = useMemo(
    () => (selectedStateFilter ? getLocationsForState(selectedStateFilter) : []),
    [selectedStateFilter]
  )

  const scrollToTop = () => {
    topRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  return (
    <div
      ref={topRef}
      className="min-h-screen w-full overflow-x-hidden bg-[#F7F4EB] text-[#18212B] pb-24"
    >
      {/* 1. CLIMORA MOBILE HEADER */}
      <header className="sticky top-0 z-[9940] bg-[#FCFAF4]/95 backdrop-blur-md border-b border-[#E4E2D8] px-3 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => (onOpenMobileMenu ? onOpenMobileMenu() : setMoreSheetOpen(true))}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#18212B] hover:bg-[#EFECE2] active:scale-95 transition-all cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu size={21} strokeWidth={1.9} />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <ClimoraLogo variant="emblem" surface="light" className="h-8 w-8 shrink-0" />
            <span className="font-serif text-[17px] font-bold tracking-[0.18em] uppercase text-[#18212B] truncate">
              CLIMORA
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#18212B] hover:bg-[#EFECE2] active:scale-95 transition-all cursor-pointer"
            aria-label={`Notifications (${unreadCount} unread)`}
          >
            <Bell size={19} strokeWidth={1.9} />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-[#AF684C] text-[9.5px] font-bold text-white leading-none shadow-xs">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setLocationSheetOpen(true)}
            className="flex h-9 items-center gap-1.5 rounded-full border border-[#E4E2D8] bg-[#F7F4EB] px-3 text-[12.5px] font-semibold text-[#18212B] hover:bg-[#EAE7DB] active:scale-95 transition-all max-w-[136px] cursor-pointer"
            aria-label={`Change location, currently ${locationDisplayName}`}
          >
            <MapPin size={14} className="text-[#526E4D] shrink-0" />
            <span className="truncate">{locationDisplayName}</span>
            <ChevronDown size={13} className="text-[#46504F] shrink-0" />
          </button>
        </div>
      </header>

      {/* 2. ENVIRONMENTAL ADVISORY BANNER */}
      {!advisoryDismissed && (
        <div className="bg-[#AF684C] text-[#FAF9F3] px-3.5 py-2 flex items-center justify-between gap-2 border-b border-[#98573E]">
          <button
            type="button"
            onClick={() => setAdvisorySheetOpen(true)}
            className="flex items-center gap-2 min-w-0 text-left flex-1 cursor-pointer"
          >
            <AlertTriangle size={15} className="shrink-0 text-[#FAF9F3]" />
            <div className="text-[11.5px] leading-[1.3] truncate">
              <span className="font-bold uppercase tracking-wide mr-1">
                {payload?.advisory.heading ?? "APP ADVISORY:"}
              </span>
              <span className="font-normal text-[#FAF9F3]/95">{shortAdvisoryText}</span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setAdvisoryDismissed(true)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#FAF9F3]/90 hover:bg-black/15 active:scale-95 transition-all cursor-pointer"
            aria-label="Close advisory banner"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* MAIN CONTENT CONTAINER */}
      <div className="px-4 pt-3.5 space-y-3.5 max-w-lg mx-auto">
        {/* 3, 4, 5, 6. HERO SECTION */}
        <section aria-label="Best time to go out summary" className="relative">
          {/* Row 3: Location & Updated time */}
          <div className="flex items-center justify-between gap-2 text-[12px] text-[#46504F]">
            <span className="font-medium truncate">
              Safe Hours · {locationDisplayName}
            </span>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1 text-[11.5px] text-[#46504F] hover:text-[#18212B] active:scale-95 transition-all shrink-0 cursor-pointer disabled:opacity-60"
              aria-label="Refresh Safe Hours forecast"
            >
              {refreshing ? (
                <RefreshCw size={12} className="animate-spin text-[#526E4D]" />
              ) : (
                <Clock size={12} className="text-[#46504F]" />
              )}
              <span>{refreshing ? "Refreshing…" : updatedLabel}</span>
            </button>
          </div>

          {/* Row 4: Main Heading */}
          <h1 className="mt-1 font-serif font-bold text-[28px] leading-[1.15] tracking-[-0.015em] text-[#18212B]">
            Best time to go out
          </h1>

          {/* Row 5 & 6: Recommendation + Subtle Cityscape Illustration */}
          <div className="relative mt-1.5 min-h-[68px] flex items-start justify-between">
            <div className="relative z-10 pr-28 space-y-1">
              {loading && !payload ? (
                <p className="text-[13px] leading-[1.45] text-[#46504F]">
                  Loading 48-hour weather and air quality forecast…
                </p>
              ) : errorMsg && !payload ? (
                <div className="space-y-1.5">
                  <p className="text-[13px] leading-[1.4] text-[#8B2D26]">
                    {errorMsg}
                  </p>
                  <button
                    type="button"
                    onClick={onRefresh}
                    className="rounded-full bg-[#526E4D] px-3 py-1 text-[11.5px] font-semibold text-white cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : payload?.hero.headlineStatus === "RECOMMENDED" &&
                payload.hero.recommendedWindow ? (
                <>
                  <div className="text-[13.5px] font-semibold text-[#526E4D]">
                    {payload.hero.recommendedWindow.headlineLabel}
                  </div>
                  <p className="text-[12.5px] leading-[1.45] text-[#46504F]">
                    {payload.hero.outlookSentence}
                  </p>
                </>
              ) : (
                <p className="text-[13px] leading-[1.45] text-[#46504F]">
                  {payload?.hero.outlookSentence ??
                    "No clearly lower-risk window identified for the upcoming 48 hours."}
                </p>
              )}
            </div>

            {/* Subtle Cityscape & Sun Illustration */}
            <div className="absolute -right-2 -bottom-2 z-0">
              <CityscapeSunIllustration />
            </div>
          </div>
        </section>

        {/* 7. TODAY / TOMORROW SEGMENTED SELECTOR */}
        <div
          role="tablist"
          aria-label="Forecast day selector"
          className={`grid gap-1 rounded-full border border-[#E4E2D8] bg-[#FCFAF4] p-1 shadow-2xs ${
            dayTabs.length >= 3 ? "grid-cols-3" : "grid-cols-2"
          }`}
        >
          {(dayTabs.length > 0
            ? dayTabs
            : [
                { id: "today", label: "Today", dateKey: "", shortDate: "", rows: [] },
                { id: "tomorrow", label: "Tomorrow", dateKey: "", shortDate: "", rows: [] },
              ]
          ).map((tab) => {
            const isSelected = (activeDayTab?.id ?? "today") === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedDayId(tab.id)}
                className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[13.5px] font-semibold transition-all cursor-pointer ${
                  isSelected
                    ? "bg-[#526E4D] text-white shadow-xs"
                    : "bg-transparent text-[#18212B] hover:bg-[#EFECE2]/70"
                }`}
              >
                <Calendar size={15} strokeWidth={1.9} />
                <span className="truncate">{tab.label}</span>
              </button>
            )
          })}
        </div>

        {/* 8–11. FOUR FORECAST CARDS */}
        <section aria-label="Period forecast cards" className="space-y-2.5">
          {loading && !payload ? (
            [0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-[#E4E2D8] bg-[#FCFAF4] px-3.5 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-xl bg-[#EAE7DB] animate-pulse" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-20 rounded bg-[#EAE7DB] animate-pulse" />
                    <div className="h-3 w-24 rounded bg-[#EFECE2] animate-pulse" />
                  </div>
                </div>
                <div className="h-6 w-16 rounded bg-[#EAE7DB] animate-pulse" />
                <div className="h-6 w-16 rounded-full bg-[#EFECE2] animate-pulse" />
              </div>
            ))
          ) : (
            (activeDayTab?.rows ?? []).map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => setDetailRow(row)}
                className="w-full rounded-2xl border border-[#E4E2D8] bg-[#FCFAF4] px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#F5F2E8] active:scale-[0.99] transition-all shadow-[0_1px_2px_rgba(24,33,43,0.03)] cursor-pointer"
              >
                {/* Left: Icon + Period & Time */}
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <PeriodIconBlock periodKey={row.periodKey} />
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-semibold text-[#18212B] leading-tight truncate">
                      {row.label}
                    </div>
                    <div className="text-[11.5px] text-[#46504F] leading-tight mt-0.5 truncate">
                      {row.timeRangeLabel}
                    </div>
                  </div>
                </div>

                {/* Center-Right: Temperature */}
                <div className="text-[18px] font-semibold text-[#18212B] tabular-nums whitespace-nowrap px-1">
                  {formatMobileTempRange(row)}
                </div>

                {/* Right: Suitability Badge + Chevron */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`inline-flex items-center justify-center rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none whitespace-nowrap ${getMobileBadgeStyle(
                      row.suitability,
                      row.isElapsed
                    )}`}
                  >
                    {row.badgeLabel}
                  </span>
                  <ChevronRight size={16} className="text-[#46504F] shrink-0" />
                </div>
              </button>
            ))
          )}
        </section>

        {/* 12. FOUR-METRIC SUMMARY PANEL */}
        <section
          aria-label="48-hour forecast summary metrics"
          className="rounded-2xl border border-[#E4E2D8] bg-[#FCFAF4] py-3 px-1 grid grid-cols-4 divide-x divide-[#E4E2D8] shadow-[0_1px_2px_rgba(24,33,43,0.03)]"
        >
          <div className="flex flex-col items-center justify-center px-1 text-center">
            <Thermometer size={16} className="text-[#C47A3C] mb-1" strokeWidth={1.9} />
            <span className="text-[10.5px] text-[#46504F] leading-tight">Peak</span>
            <span className="mt-0.5 text-[13.5px] font-bold text-[#18212B] tabular-nums">
              {payload?.summary.peakTempC !== null && payload?.summary.peakTempC !== undefined
                ? `${payload.summary.peakTempC}°C`
                : "—"}
            </span>
          </div>

          <div className="flex flex-col items-center justify-center px-1 text-center">
            <Wind size={16} className="text-[#526E4D] mb-1" strokeWidth={1.9} />
            <span className="text-[10.5px] text-[#46504F] leading-tight">Worst AQI</span>
            <span className="mt-0.5 text-[13.5px] font-bold text-[#18212B] tabular-nums">
              {payload?.summary.worstUsAqi !== null && payload?.summary.worstUsAqi !== undefined
                ? payload.summary.worstUsAqi
                : "—"}
            </span>
          </div>

          <div className="flex flex-col items-center justify-center px-1 text-center">
            <CloudRain size={16} className="text-[#5C7E96] mb-1" strokeWidth={1.9} />
            <span className="text-[10.5px] text-[#46504F] leading-tight">Rain</span>
            <span className="mt-0.5 text-[13.5px] font-bold text-[#18212B] tabular-nums">
              {payload?.summary.totalRain48hMm !== null &&
              payload?.summary.totalRain48hMm !== undefined
                ? `${payload.summary.totalRain48hMm} mm`
                : "—"}
            </span>
          </div>

          <div className="flex flex-col items-center justify-center px-1 text-center">
            <Waves size={16} className="text-[#526E4D] mb-1" strokeWidth={1.9} />
            <span className="text-[10.5px] text-[#46504F] leading-tight">Flood Risk</span>
            <span className="mt-0.5 text-[12px] font-bold text-[#18212B] leading-tight">
              {payload?.summary.floodRiskStatus ?? "Not assessed"}
            </span>
          </div>
        </section>

        {/* 13. GREEN INFORMATION BANNER */}
        <button
          type="button"
          onClick={() => setInfoSheetOpen(true)}
          className="w-full rounded-2xl border border-[#D4DEC8] bg-[#E8EDDF] px-3.5 py-3 flex items-center gap-3 text-left hover:bg-[#DFEAD2] active:scale-[0.99] transition-all cursor-pointer"
        >
          <Info size={18} className="text-[#526E4D] shrink-0" />
          <p className="text-[12px] leading-[1.45] text-[#2F3B2E]">
            Plan the next 48 hours by heat, rain and air quality. Conditions may change, check for updates.
          </p>
        </button>
      </div>

      {/* 14. FIXED FIVE-ITEM BOTTOM NAVIGATION */}
      <nav
        aria-label="Climora mobile navigation"
        className="fixed bottom-0 inset-x-0 z-[9960] border-t border-[#E4E2D8] bg-[#FCFAF4]/95 backdrop-blur-md px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(24,33,43,0.05)]"
      >
        <div className="grid grid-cols-5 items-center gap-1 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => onNavigateTab?.("analytics")}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[#46504F] hover:text-[#18212B] active:scale-95 transition-all cursor-pointer"
          >
            <Home size={19} strokeWidth={1.8} />
            <span className="text-[10px] font-medium">Home</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.("analytics")}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[#46504F] hover:text-[#18212B] active:scale-95 transition-all cursor-pointer"
          >
            <LineChart size={19} strokeWidth={1.8} />
            <span className="text-[10px] font-medium">Heat Pulse</span>
          </button>

          <button
            type="button"
            onClick={scrollToTop}
            aria-current="page"
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl bg-[#E6EDDF] text-[#526E4D] active:scale-95 transition-all cursor-pointer"
          >
            <ShieldCheck size={19} strokeWidth={2.1} />
            <span className="text-[10px] font-bold">Safe Hours</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.("map")}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[#46504F] hover:text-[#18212B] active:scale-95 transition-all cursor-pointer"
          >
            <MapIcon size={19} strokeWidth={1.8} />
            <span className="text-[10px] font-medium">Map</span>
          </button>

          <button
            type="button"
            onClick={() => setMoreSheetOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[#46504F] hover:text-[#18212B] active:scale-95 transition-all cursor-pointer"
          >
            <MoreHorizontal size={19} strokeWidth={1.8} />
            <span className="text-[10px] font-medium">More</span>
          </button>
        </div>
      </nav>

      {/* ── BOTTOM SHEET: LOCATION SELECTION (INDIA-WIDE + GPS) ── */}
      {locationSheetOpen && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setLocationSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Select Indian location"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[86vh] rounded-t-3xl bg-[#FCFAF4] border-t border-[#E4E2D8] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#18212B]">
                  Select Indian Location
                </h2>
                <p className="text-[11.5px] text-[#46504F]">
                  Live 48-hour weather &amp; air quality across all 28 states &amp; 8 UTs
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLocationSheetOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EFECE2] text-[#18212B] cursor-pointer"
                aria-label="Close location selector"
              >
                <X size={18} />
              </button>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#46504F]"
              />
              <input
                type="text"
                value={locQuery}
                onChange={(e) => setLocQuery(e.target.value)}
                placeholder="Search city, town or locality in India…"
                className="w-full rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] pl-9 pr-9 py-2.5 text-sm text-[#18212B] placeholder:text-[#777982] focus:border-[#526E4D] focus:outline-none"
              />
              {locQuery && (
                <button
                  type="button"
                  onClick={() => setLocQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#46504F] p-1 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Use My Location */}
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={geoLoading}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#526E4D]/35 bg-[#E6EDDF] px-4 py-2.5 text-[13px] font-semibold text-[#526E4D] hover:bg-[#DBE5D1] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
            >
              <LocateFixed size={16} />
              <span>{geoLoading ? "Detecting GPS Location…" : "Use My Location (GPS)"}</span>
            </button>

            {geoStatus && (
              <div className="rounded-xl bg-[#F7E4A1]/45 border border-[#E4D18C] px-3 py-2 text-[11.5px] text-[#6B5416]">
                {geoStatus}
              </div>
            )}

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto space-y-4 pr-0.5">
              {/* Search Results */}
              {locQuery.trim().length >= 2 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#46504F]">
                    {locSearching ? "Searching India…" : `Search Results (${locResults.length})`}
                  </div>
                  {!locSearching && locResults.length === 0 && (
                    <p className="text-xs text-[#46504F] py-2">
                      No matching Indian locations found for &ldquo;{locQuery}&rdquo;.
                    </p>
                  )}
                  {locResults.map((r) => (
                    <button
                      key={`${r.locationId}-${r.latitude}-${r.longitude}`}
                      type="button"
                      onClick={() =>
                        saveAndSelectLocation({
                          cityId: r.locationId,
                          lat: r.latitude,
                          lon: r.longitude,
                          name: r.cityName,
                          state: r.stateName,
                        })
                      }
                      className="w-full flex items-center justify-between rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] px-3 py-2.5 text-left hover:bg-[#E6EDDF]/50 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold text-[#18212B] truncate">
                          {r.cityName}
                        </div>
                        <div className="text-[11px] text-[#46504F] truncate">
                          {[r.districtName, r.stateName, "India"].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                      <ChevronRight size={15} className="text-[#46504F] shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {/* Recent Locations */}
              {recentLocations.length > 0 && locQuery.trim().length < 2 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#46504F]">
                    Recently Selected
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentLocations.map((r) => (
                      <button
                        key={r.name}
                        type="button"
                        onClick={() => saveAndSelectLocation(r)}
                        className="rounded-full border border-[#E4E2D8] bg-[#F7F4EB] px-3 py-1.5 text-xs font-medium text-[#18212B] hover:border-[#526E4D] cursor-pointer"
                      >
                        {r.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* State / Union Territory Selector */}
              {locQuery.trim().length < 2 && (
                <div className="space-y-2">
                  <label
                    htmlFor="mobile-state-select"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#46504F]"
                  >
                    Select State / Union Territory
                  </label>
                  <select
                    id="mobile-state-select"
                    value={selectedStateFilter}
                    onChange={(e) => setSelectedStateFilter(e.target.value)}
                    className="w-full rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] px-3 py-2.5 text-[13px] text-[#18212B] focus:border-[#526E4D] focus:outline-none"
                  >
                    <option value="">All 28 States &amp; 8 Union Territories…</option>
                    {ALL_36_INDIA_REGIONS.map((reg) => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>

                  {selectedStateFilter && stateCities.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {stateCities.map((c) => (
                        <button
                          key={c.locationId}
                          type="button"
                          onClick={() =>
                            saveAndSelectLocation({
                              cityId: c.locationId,
                              lat: c.latitude,
                              lon: c.longitude,
                              name: c.cityName,
                              state: c.stateName,
                            })
                          }
                          className="rounded-full border border-[#E4E2D8] bg-[#E6EDDF]/60 px-3 py-1.5 text-xs font-medium text-[#18212B] hover:bg-[#526E4D] hover:text-white transition-colors cursor-pointer"
                        >
                          {c.cityName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Quick Indian Cities */}
              {locQuery.trim().length < 2 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#46504F]">
                    Major Cities Across India
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_INDIA_CITIES.map((c) => (
                      <button
                        key={c.cityId ?? c.name}
                        type="button"
                        onClick={() => saveAndSelectLocation(c)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          locationDisplayName.toLowerCase() === c.name.toLowerCase()
                            ? "border-[#526E4D] bg-[#526E4D] text-white"
                            : "border-[#E4E2D8] bg-[#F7F4EB] text-[#18212B] hover:bg-[#E6EDDF]"
                        }`}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── BOTTOM SHEET: FORECAST PERIOD DETAILS + HOURLY BREAKDOWN ── */}
      {detailRow && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setDetailRow(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${detailRow.label} forecast details`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[86vh] rounded-t-3xl bg-[#FCFAF4] border-t border-[#E4E2D8] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3.5 shadow-2xl"
          >
            {/* Sheet Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <PeriodIconBlock periodKey={detailRow.periodKey} />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-serif text-xl font-bold text-[#18212B]">
                      {detailRow.label}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getMobileBadgeStyle(
                        detailReevaluated?.suitability ?? detailRow.suitability,
                        detailRow.isElapsed
                      )}`}
                    >
                      {detailReevaluated?.badgeLabel ?? detailRow.badgeLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#46504F]">
                    {detailRow.timeRangeLabel}
                    {detailRow.dateNote ? ` · ${detailRow.dateNote}` : ""} · {locationDisplayName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFECE2] text-[#18212B] cursor-pointer"
                aria-label="Close period details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-0.5">
              {/* Explanation */}
              <div className="rounded-xl bg-[#F7F4EB] border border-[#E4E2D8] p-3 text-xs leading-relaxed text-[#46504F]">
                {detailRow.summary}
              </div>

              {!detailRow.isElapsed && detailRow.hours.length > 0 && (
                <>
                  {/* Activity Profile Switcher */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#46504F]">
                      Activity Profile
                    </div>
                    <div className="flex gap-1.5 overflow-x-auto pb-1">
                      {SAFE_HOURS_ACTIVITIES.slice(0, 6).map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => setDetailActivityId(act.id)}
                          className={`shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-medium border transition-colors cursor-pointer ${
                            detailActivityId === act.id
                              ? "border-[#526E4D] bg-[#526E4D] text-white"
                              : "border-[#E4E2D8] bg-[#F7F4EB] text-[#18212B]"
                          }`}
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Period Metrics Grid */}
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] p-2.5">
                      <div className="text-[10.5px] text-[#46504F]">Temp Range</div>
                      <div className="mt-0.5 font-bold text-[#18212B] tabular-nums">
                        {formatMobileTempRange(detailRow)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] p-2.5">
                      <div className="text-[10.5px] text-[#46504F]">Feels Like</div>
                      <div className="mt-0.5 font-bold text-[#18212B] tabular-nums">
                        {detailRow.peakApparentTempC !== null
                          ? `${Math.round(detailRow.peakApparentTempC)}°C`
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] p-2.5">
                      <div className="text-[10.5px] text-[#46504F]">US AQI (CAMS)</div>
                      <div className="mt-0.5 font-bold text-[#18212B] tabular-nums">
                        {detailRow.maxUsAqi !== null ? detailRow.maxUsAqi : "—"}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] p-2.5">
                      <div className="text-[10.5px] text-[#46504F]">Rain / Prob</div>
                      <div className="mt-0.5 font-bold text-[#18212B] tabular-nums">
                        {detailRow.totalRainMm !== null ? `${detailRow.totalRainMm} mm` : "—"}
                        {detailRow.maxRainProbPct !== null ? ` (${detailRow.maxRainProbPct}%)` : ""}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] p-2.5">
                      <div className="text-[10.5px] text-[#46504F]">Humidity / UV</div>
                      <div className="mt-0.5 font-bold text-[#18212B] tabular-nums">
                        {detailRow.maxHumidityPct !== null ? `${detailRow.maxHumidityPct}%` : "—"} · UV{" "}
                        {detailRow.maxUvIndex !== null ? detailRow.maxUvIndex : "—"}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] p-2.5">
                      <div className="text-[10.5px] text-[#46504F]">Wind / Gusts</div>
                      <div className="mt-0.5 font-bold text-[#18212B] tabular-nums">
                        {detailRow.maxWindKmh !== null ? `${Math.round(detailRow.maxWindKmh)}` : "—"}
                        {detailRow.maxGustKmh !== null ? ` / ${Math.round(detailRow.maxGustKmh)}` : ""}{" "}
                        km/h
                      </div>
                    </div>
                  </div>

                  {/* Hourly Breakdown */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#46504F]">
                      <span>Hourly Breakdown</span>
                      <span>Flood Risk: {payload?.summary.floodRiskStatus ?? "Not assessed"}</span>
                    </div>
                    <div className="rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] divide-y divide-[#E4E2D8]">
                      {(detailReevaluated?.hours ?? detailRow.hours).map((h) => (
                        <div
                          key={h.time}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs tabular-nums"
                        >
                          <span className="font-semibold text-[#18212B] w-14 shrink-0">
                            {h.hourLabel}
                          </span>
                          <span className="text-[#18212B] font-medium">
                            {h.temperature2m !== null ? `${Math.round(h.temperature2m)}°C` : "—"}
                          </span>
                          <span className="text-[#46504F]">
                            AQI {h.usAqi !== null ? h.usAqi : "—"}
                          </span>
                          <span className="text-[#46504F]">
                            {h.precipitationProbability !== null ? `${h.precipitationProbability}%` : "0%"} rain
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${getMobileBadgeStyle(
                              h.suitability
                            )}`}
                          >
                            {getMobileBadgeLabel(h.suitability)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* Source & Update Timestamp */}
              <div className="text-[11px] text-[#6B6F73]">
                Source: Open-Meteo NWP &amp; Copernicus CAMS (model-estimated) ·{" "}
                {payload?.updatedTimeLabel ? `Updated ${payload.updatedTimeLabel}` : "Live"}
              </div>
            </div>

            {/* Footer CTA */}
            <button
              type="button"
              onClick={() => {
                setDetailRow(null)
                setPlannerSheetOpen(true)
              }}
              className="w-full rounded-xl bg-[#526E4D] py-3 text-[13.5px] font-semibold text-white hover:bg-[#445D40] active:scale-[0.99] transition-all cursor-pointer"
            >
              View Safe Hours Planner
            </button>
          </div>
        </div>
      )}

      {/* ── BOTTOM SHEET: SAFE HOURS PLANNER ── */}
      {plannerSheetOpen && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setPlannerSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Safe Hours Activity Planner"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[86vh] rounded-t-3xl bg-[#FCFAF4] border-t border-[#E4E2D8] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#18212B]">
                  Safe Hours Planner
                </h2>
                <p className="text-xs text-[#46504F]">
                  Find lower-risk windows in the next 48 hours for {locationDisplayName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlannerSheetOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EFECE2] text-[#18212B] cursor-pointer"
                aria-label="Close planner"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-0.5">
              {/* Activity Selection */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#46504F]">
                  Activity
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SAFE_HOURS_ACTIVITIES.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => setPlannerActivity(act.id)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                        plannerActivity === act.id
                          ? "border-[#526E4D] bg-[#526E4D] text-white"
                          : "border-[#E4E2D8] bg-[#F7F4EB] text-[#18212B]"
                      }`}
                    >
                      {act.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Duration & Preferred Period */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="mobile-planner-duration"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#46504F] mb-1"
                  >
                    Duration
                  </label>
                  <select
                    id="mobile-planner-duration"
                    value={plannerDuration}
                    onChange={(e) => setPlannerDuration(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] px-3 py-2 text-xs text-[#18212B]"
                  >
                    <option value={1}>1 hour</option>
                    <option value={2}>2 hours</option>
                    <option value={3}>3 hours</option>
                    <option value={4}>4 hours</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="mobile-planner-period"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#46504F] mb-1"
                  >
                    Preferred Time
                  </label>
                  <select
                    id="mobile-planner-period"
                    value={plannerPeriod}
                    onChange={(e) => setPlannerPeriod(e.target.value as DayPeriodKey | "any")}
                    className="w-full rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] px-3 py-2 text-xs text-[#18212B]"
                  >
                    <option value="any">Any time (48h)</option>
                    <option value="morning">Morning (6 AM – 12 PM)</option>
                    <option value="afternoon">Afternoon (12 – 5 PM)</option>
                    <option value="evening">Evening (5 – 10 PM)</option>
                    <option value="night">Night (10 PM – 6 AM)</option>
                  </select>
                </div>
              </div>

              {/* Result Card */}
              <div className="rounded-2xl border border-[#E4E2D8] bg-[#F7F4EB] p-3.5 space-y-2.5">
                {plannerResult?.recommended ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#46504F]">
                        Suggested Lower-Risk Window
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getMobileBadgeStyle(
                          plannerResult.recommended.suitability
                        )}`}
                      >
                        {getMobileBadgeLabel(plannerResult.recommended.suitability)}
                      </span>
                    </div>
                    <div className="font-serif text-xl font-bold text-[#526E4D]">
                      {plannerResult.recommended.headlineLabel}
                    </div>
                    <p className="text-xs text-[#46504F] leading-relaxed">
                      {plannerResult.recommended.explanation}
                    </p>
                    <ul className="space-y-1 text-[11.5px] text-[#46504F] list-disc pl-4">
                      {plannerResult.recommended.precautions.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#AF684C]">
                      No Clearly Lower-Risk Window Identified
                    </div>
                    <p className="text-xs text-[#46504F] leading-relaxed">
                      {plannerResult?.reasonIfNone ??
                        "Forecast hazards exceed lower-risk thresholds for this activity."}
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── BOTTOM SHEET: INFORMATION & METHODOLOGY ── */}
      {infoSheetOpen && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => setInfoSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Safe Hours Data Providers and Methodology"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[82vh] rounded-t-3xl bg-[#FCFAF4] border-t border-[#E4E2D8] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-bold text-[#18212B]">
                Data Sources &amp; Methodology
              </h2>
              <button
                type="button"
                onClick={() => setInfoSheetOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EFECE2] text-[#18212B] cursor-pointer"
                aria-label="Close information sheet"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 text-xs text-[#46504F] leading-relaxed">
              <div className="rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] p-3 space-y-1">
                <div className="font-semibold text-[#18212B]">Weather Forecast Provider</div>
                <p>
                  Open-Meteo NWP Forecasts ({payload?.provenance.weatherFreshness ?? "LIVE"}).
                  Rolling 48-hour horizon in Asia/Kolkata (IST).
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] p-3 space-y-1">
                <div className="font-semibold text-[#18212B]">Air Quality Estimates</div>
                <p>
                  Copernicus CAMS via Open-Meteo Air Quality API ({payload?.provenance.airQualityFreshness ?? "LIVE"}).
                  Reported on the US EPA AQI scale. These are model-estimated (~40 km grid) values, not direct CPCB monitoring-station measurements.
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] p-3 space-y-1">
                <div className="font-semibold text-[#18212B]">Suitability &amp; Limitations</div>
                <p>
                  Badges indicate relative activity suitability only and never guarantee personal safety. Flood Risk is marked &ldquo;Not assessed&rdquo; when validated local drainage/DEM flood models are unavailable. Official IMD, NDMA, and CPCB/SAFAR bulletins always take priority.
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] p-3 space-y-1">
                <div className="font-semibold text-[#18212B]">Historical Archive Context</div>
                <p>
                  The 2021–2025 Weather Data archive in Climora is synthetic development data used for Climate Echo historical context and is never used as live forecast values.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── BOTTOM SHEET: ADVISORY DETAILS & NOTIFICATIONS ── */}
      {(advisorySheetOpen || notificationsOpen) && (
        <div
          className="fixed inset-0 z-[9995] bg-black/40 backdrop-blur-xs flex items-end"
          onClick={() => {
            setAdvisorySheetOpen(false)
            setNotificationsOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Environmental Advisories"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[75vh] rounded-t-3xl bg-[#FCFAF4] border-t border-[#E4E2D8] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell size={18} className="text-[#AF684C]" />
                <h2 className="font-serif text-lg font-bold text-[#18212B]">
                  Environmental Advisory
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAdvisorySheetOpen(false)
                  setNotificationsOpen(false)
                }}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EFECE2] text-[#18212B] cursor-pointer"
                aria-label="Close advisory details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rounded-2xl border border-[#AF684C]/30 bg-[#AF684C]/10 p-3.5 space-y-2 text-xs text-[#18212B]">
              <div className="font-bold uppercase tracking-wide text-[#AF684C]">
                {payload?.advisory.heading ?? "APP ADVISORY"} · {locationDisplayName}
              </div>
              <p className="leading-relaxed text-[#46504F]">
                {payload?.advisory.message ??
                  "Application-generated guidance based on Open-Meteo NWP & CAMS forecasts."}
              </p>
              <div className="text-[11px] text-[#6B6F73] pt-1 border-t border-[#AF684C]/20">
                Application-generated advisory — not an official IMD or CPCB government alert.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── BOTTOM SHEET: MORE MENU ── */}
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
            className="w-full max-h-[82vh] rounded-t-3xl bg-[#FCFAF4] border-t border-[#E4E2D8] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClimoraLogo variant="emblem" surface="light" className="h-6 w-6" />
                <h2 className="font-serif text-lg font-bold text-[#18212B]">
                  Climora Sections &amp; Tools
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EFECE2] text-[#18212B] cursor-pointer"
                aria-label="Close more menu"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMoreSheetOpen(false)
                  setPlannerSheetOpen(true)
                }}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-[#526E4D] py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Clock size={14} />
                <span>Safe Hours Planner</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreSheetOpen(false)
                  onRefresh()
                }}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] py-2.5 text-xs font-semibold text-[#18212B] cursor-pointer"
              >
                <RefreshCw size={14} />
                <span>Refresh Forecast</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 overflow-y-auto pr-0.5">
              {[
                { id: "historical" as const, label: "Climate Echo", icon: History },
                { id: "air_quality" as const, label: "PureAir", icon: Wind },
                { id: "rainfall" as const, label: "Rainfall", icon: CloudRain },
                { id: "waterlogging" as const, label: "DrainSafe", icon: Droplets },
                { id: "hotspots" as const, label: "Risk Horizon", icon: Flame },
                { id: "plan" as const, label: "Intervention Plan", icon: ListChecks },
              ].map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMoreSheetOpen(false)
                      onNavigateTab?.(item.id)
                    }}
                    className="flex items-center gap-2.5 rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] px-3 py-2.5 text-left text-xs font-semibold text-[#18212B] hover:bg-[#E6EDDF] cursor-pointer"
                  >
                    <Icon size={15} className="text-[#526E4D] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                )
              })}
              {onOpenIntro && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false)
                    onOpenIntro()
                  }}
                  className="flex items-center gap-2.5 rounded-xl border border-[#E4E2D8] bg-[#F7F4EB] px-3 py-2.5 text-left text-xs font-semibold text-[#18212B] hover:bg-[#E6EDDF] cursor-pointer"
                >
                  <Zap size={15} className="text-[#AF684C] shrink-0" />
                  <span className="truncate">Introduction</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
