"use client"

import React, { useState } from "react"
import {
  Globe,
  Leaf,
  Calendar,
  BookOpen,
  ShieldCheck,
  MapPin,
  RefreshCw,
  Thermometer,
  Info,
  Snowflake,
  Trees,
  Sun,
  ArrowRight,
  ChevronRight,
  Shirt,
  Utensils,
  ShoppingBag,
  Target,
  User,
  Briefcase,
  Users,
  HeartHandshake,
  Bell,
  Check,
  CheckCircle2,
  Circle,
  Plus,
  RotateCcw,
  Phone,
  AlertTriangle,
  Zap,
  Crosshair,
  ExternalLink,
} from "lucide-react"
import type {
  InterventionPlanPayload,
  InterventionSeason,
  UserProfileId,
} from "@/lib/environment/intervention-plan-types"
import type { TabId } from "../dashboard"
import {
  ActionNowIcon,
  CurrentPlanBannerBackground,
  CurrentWeatherGlyph,
  HeaderLandscapeIllustration,
  InterventionPlanHeadingIcon,
  PrepCategoryIllustration,
  ReminderCardIcon,
  TemperatureCardScenery,
} from "./InterventionPlanIllustrations"
import type {
  ChecklistItemState,
  InterventionModalState,
  ReminderSettingsState,
} from "./InterventionPlanModals"

export type DesktopSubTab = "live" | "seasonal" | "monthly" | "guide" | "emergency"

interface InterventionPlanDesktopProps {
  payload: InterventionPlanPayload
  activeSubTab: DesktopSubTab
  selectedSeason: InterventionSeason
  selectedMonth: number
  profile: UserProfileId
  checklist: ChecklistItemState[]
  reminders: ReminderSettingsState
  refreshing: boolean
  lastUpdatedFormatted: string
  onSubTabChange: (tab: DesktopSubTab) => void
  onSelectSeason: (season: InterventionSeason) => void
  onSelectMonth: (month: number) => void
  onChangeProfile: (profile: UserProfileId) => void
  onRefresh: () => void
  onOpenModal: (modal: InterventionModalState) => void
  onToggleMasterReminders: () => void
  onToggleChecklistItem: (id: string) => void
  onAddChecklistItem: (label: string) => void
  onResetChecklist: () => void
  onNavigateTab?: (tab: TabId) => void
}

const DESKTOP_TABS: Array<{ id: DesktopSubTab; label: string; icon: React.ReactNode }> = [
  { id: "live", label: "Live Location Plan", icon: <Globe size={15} /> },
  { id: "seasonal", label: "Seasonal Plan", icon: <Leaf size={15} /> },
  { id: "monthly", label: "Monthly Plan", icon: <Calendar size={15} /> },
  { id: "guide", label: "Preparedness Guide", icon: <BookOpen size={15} /> },
  { id: "emergency", label: "Emergency Actions", icon: <ShieldCheck size={15} /> },
]

export function InterventionPlanDesktop({
  payload,
  activeSubTab,
  selectedSeason,
  selectedMonth,
  profile,
  checklist,
  reminders,
  refreshing,
  lastUpdatedFormatted,
  onSubTabChange,
  onSelectSeason,
  onSelectMonth,
  onChangeProfile,
  onRefresh,
  onOpenModal,
  onToggleMasterReminders,
  onToggleChecklistItem,
  onAddChecklistItem,
  onResetChecklist,
  onNavigateTab,
}: InterventionPlanDesktopProps) {
  const [newTaskText, setNewTaskText] = useState("")
  const [activeGuideCategory, setActiveGuideCategory] = useState<string>("daily_essentials")

  const snap = payload.snapshot
  const isRainy = payload.mood === "rainy"
  const activeSeasonPlan =
    payload.seasonalPlans.find((s) => s.id === selectedSeason) ?? payload.seasonalPlans[0]
  const activeMonthPlan =
    payload.monthlyPlans.find((m) => m.month === selectedMonth) ?? payload.monthlyPlans[0]

  const wearRec = payload.prepCategories.find((c) => c.id === "wear")!
  const eatRec = payload.prepCategories.find((c) => c.id === "eat_drink")!
  const carryRec = payload.prepCategories.find((c) => c.id === "carry")!

  const completedCount = checklist.filter((c) => c.completed).length

  return (
    <div className="space-y-4 text-[#23273A]">
      {/* 1. Heading Card with Environmental Landscape Illustration */}
      <section className="relative overflow-hidden rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] shadow-[0_6px_22px_-12px_rgba(35,39,58,0.12)]">
        <HeaderLandscapeIllustration className="absolute right-0 top-0 h-full w-[52%] min-w-[300px] opacity-95" />
        <div className="relative z-10 flex items-center gap-4 px-5 py-4 sm:px-6 sm:py-5 max-w-[66%]">
          <InterventionPlanHeadingIcon className="h-12 w-12" />
          <div className="min-w-0">
            <h1 className="font-serif text-2xl lg:text-[28px] font-bold tracking-tight text-[#1F2437] leading-tight">
              Intervention Plan
            </h1>
            <p className="mt-1 text-xs lg:text-[13px] text-[#4C5368] leading-snug max-w-xl">
              Practical, location-aware action plans to stay safe, healthy and prepared for any
              season or current temperature.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Five Main Navigation Tabs */}
      <nav
        aria-label="Intervention Plan sections"
        className="flex flex-wrap items-center justify-between gap-1.5 rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-1.5 shadow-[0_4px_14px_-10px_rgba(35,39,58,0.1)]"
      >
        {DESKTOP_TABS.map((t) => {
          const active = activeSubTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSubTabChange(t.id)}
              className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs lg:text-[13px] font-semibold transition-all cursor-pointer ${
                active
                  ? "bg-[#3F7046] text-white shadow-sm"
                  : "text-[#3B4256] hover:bg-[#EFECE1] hover:text-[#1F2437]"
              }`}
            >
              <span className={active ? "text-white" : "text-[#4D7753]"}>{t.icon}</span>
              <span>{t.label}</span>
            </button>
          )
        })}
      </nav>

      {/* ================================================================ */}
      {/* TAB 1: LIVE LOCATION PLAN (Exact Approved Desktop Layout)        */}
      {/* ================================================================ */}
      {activeSubTab === "live" && (
        <div className="space-y-4">
          {/* TOP ROW: Your Current Plan (~45%) + Intervention by Temperature (~55%) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* LEFT (~45% -> 5 cols): Your Current Plan */}
            <section className="lg:col-span-5 rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-4 sm:p-5 shadow-[0_6px_22px_-12px_rgba(35,39,58,0.12)] flex flex-col justify-between gap-3.5">
              {/* Header row */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8F1E6] text-[#2F6A43]">
                    <MapPin size={17} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-serif text-lg font-bold text-[#1F2437] leading-tight">
                      Your Current Plan
                    </h2>
                    <button
                      type="button"
                      onClick={() => onOpenModal({ type: "location_picker" })}
                      className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-[#4D556A] hover:text-[#2F6A43] cursor-pointer max-w-full"
                      title="Change location or use live GPS"
                    >
                      <MapPin size={12} className="text-[#3F7046] shrink-0" />
                      <span className="truncate">{payload.location.displayName}</span>
                      <span className="text-[10px] text-[#6B7280] shrink-0">
                        ({payload.location.mode === "device_gps" ? "Live GPS" : "Selected"})
                      </span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-[#636A7D] whitespace-nowrap">
                    Last updated: {lastUpdatedFormatted}
                  </span>
                  <button
                    type="button"
                    onClick={onRefresh}
                    disabled={refreshing}
                    aria-label="Refresh weather and recommendations"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[#D8DFD4] bg-white text-[#3F7046] hover:bg-[#EDF4EC] cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />
                  </button>
                </div>
              </div>

              {/* Illustrated Current Temperature Banner */}
              <div className="relative overflow-hidden rounded-2xl border border-[#D5E1CE] px-4 py-3.5">
                <CurrentPlanBannerBackground
                  mood={payload.mood}
                  className="absolute inset-0 h-full w-full"
                />
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CurrentWeatherGlyph
                      mood={payload.mood}
                      isNight={snap.isDay === false}
                      className="h-12 w-12 shrink-0"
                    />
                    <div>
                      <div className="text-3xl font-extrabold tracking-tight text-[#1E2334] tabular-nums leading-none">
                        {snap.temperatureC !== null ? `${snap.temperatureC.toFixed(1)}°C` : "—"}
                      </div>
                      <div className="mt-1 text-xs font-semibold text-[#3C4558]">
                        {snap.apparentTemperatureC !== null
                          ? `Feels Like ${snap.apparentTemperatureC.toFixed(1)}°C`
                          : snap.weatherLabel}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div
                      className={`inline-flex items-center rounded-xl px-3 py-1 text-xs font-bold shadow-2xs ${
                        payload.mood === "rainy"
                          ? "bg-[#D9ECF6] text-[#1E567B]"
                          : payload.mood === "cold"
                          ? "bg-[#DCEAF8] text-[#1F4E7A]"
                          : payload.mood === "polluted"
                          ? "bg-[#F3E4CE] text-[#7D4A16]"
                          : "bg-[#F6DFB0] text-[#7C4A12]"
                      }`}
                    >
                      {payload.tempClassification.shortBadge}
                    </div>
                    <div className="mt-1 text-[11px] font-medium text-[#3F485C]">
                      {payload.tempClassification.subLabel}
                    </div>
                  </div>
                </div>
              </div>

              {/* What to Do Right Now — 5 Action Cards */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#24283B]">
                  <Zap size={14} className="text-[#D99118] fill-[#FBBF24]" />
                  <span>What to Do Right Now</span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {payload.whatToDoNow.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => onOpenModal({ type: "action_detail", action: act })}
                      className="group flex flex-col items-center justify-start gap-1.5 rounded-xl border border-[#E2E6DC] bg-[#F4F3EC] px-1.5 py-2.5 text-center transition-all hover:border-[#3F7046] hover:bg-white hover:shadow-xs cursor-pointer"
                    >
                      <ActionNowIcon
                        iconKey={act.iconKey}
                        className="h-8 w-8 transition-transform group-hover:scale-105"
                      />
                      <span className="text-[10.5px] font-semibold leading-tight text-[#24283B]">
                        {act.shortLabel}
                      </span>
                      {act.subtitle && (
                        <span className="text-[9px] text-[#636A7D] leading-tight">
                          {act.subtitle}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* RIGHT (~55% -> 7 cols): Intervention by Temperature */}
            <section className="lg:col-span-7 rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-4 sm:p-5 shadow-[0_6px_22px_-12px_rgba(35,39,58,0.12)] flex flex-col justify-between gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FBE9E5] text-[#C8533E]">
                    <Thermometer size={17} />
                  </span>
                  <h2 className="font-serif text-lg font-bold text-[#1F2437]">
                    Intervention by Temperature
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenModal({ type: "temp_info" })}
                  aria-label="Temperature preparation band information"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[#D8DFD4] bg-white text-[#4E566B] hover:bg-[#EFECE2] cursor-pointer"
                >
                  <Info size={14} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                {payload.temperatureCards.map((card) => {
                  const style =
                    card.id === "below_20"
                      ? {
                          bg: "bg-gradient-to-b from-[#EDF5FC] to-[#E3F0FA]",
                          border: card.isActive
                            ? "border-[#3B82B6] ring-2 ring-[#3B82B6]/25"
                            : "border-[#D2E3F0]",
                          title: "text-[#1E4E79]",
                          iconBg: "text-[#2B74B8]",
                          icon: <Snowflake size={20} />,
                        }
                      : card.id === "20_to_30"
                      ? {
                          bg: "bg-gradient-to-b from-[#EEF6EC] to-[#E4F0E1]",
                          border: card.isActive
                            ? "border-[#3F7046] ring-2 ring-[#3F7046]/25"
                            : "border-[#CFE1CC]",
                          title: "text-[#245A34]",
                          iconBg: "text-[#357A45]",
                          icon: <Trees size={20} />,
                        }
                      : {
                          bg: "bg-gradient-to-b from-[#FDF2E7] to-[#FCE6D3]",
                          border: card.isActive
                            ? "border-[#D9772B] ring-2 ring-[#D9772B]/25"
                            : "border-[#F0D5BC]",
                          title: "text-[#9A4216]",
                          iconBg: "text-[#E07A2F]",
                          icon: <Sun size={20} />,
                        }

                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => onOpenModal({ type: "temp_detail", card })}
                      className={`relative overflow-hidden rounded-2xl border ${style.bg} ${style.border} text-left flex flex-col justify-between transition-all hover:shadow-md cursor-pointer`}
                    >
                      <div className="p-3.5 pb-1 space-y-2.5">
                        <div className="flex items-start gap-2">
                          <span className={`mt-0.5 shrink-0 ${style.iconBg}`}>{style.icon}</span>
                          <div>
                            <div className={`text-base font-extrabold leading-tight ${style.title}`}>
                              {card.heading}
                            </div>
                            <div className="text-[11px] font-semibold text-[#475064]">
                              {card.subheading}
                            </div>
                          </div>
                        </div>

                        <ul className="space-y-1.5 text-[11.5px] leading-snug text-[#2B3146]">
                          {card.bullets.map((b, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="mt-1.5 h-1 w-1 rounded-full bg-current opacity-70 shrink-0" />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <TemperatureCardScenery rangeId={card.id} className="w-full h-14 mt-1" />
                    </button>
                  )
                })}
              </div>
            </section>
          </div>

          {/* MIDDLE ROW: Seasonal Intervention Plans (Left 7 cols) + Daily Recommendations (Right 5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* LEFT: Seasonal Intervention Plans */}
            <section className="lg:col-span-7 rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-4 sm:p-5 shadow-[0_6px_22px_-12px_rgba(35,39,58,0.12)] flex flex-col justify-between gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E8F1E6] text-[#2F6A43]">
                    <Trees size={16} />
                  </span>
                  <h2 className="font-serif text-lg font-bold text-[#1F2437]">
                    Seasonal Intervention Plans
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSubTabChange("seasonal")}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#2F6A43] hover:text-[#204B2F] cursor-pointer"
                >
                  <span>View All</span>
                  <ArrowRight size={14} />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {payload.seasonalPlans.map((season) => (
                  <button
                    key={season.id}
                    type="button"
                    onClick={() => {
                      onSelectSeason(season.id)
                      onSubTabChange("seasonal")
                    }}
                    className={`group relative flex flex-col overflow-hidden rounded-2xl border text-left bg-[#F4F3EC] transition-all hover:shadow-md cursor-pointer ${
                      season.isCurrentSeason
                        ? "border-[#3F7046] ring-1 ring-[#3F7046]/25"
                        : "border-[#E1E5DB] hover:border-[#9EB5A2]"
                    }`}
                  >
                    <div className="h-24 w-full overflow-hidden bg-[#E5ECE4]">
                      <img
                        src={season.imagePath}
                        alt={`${season.name} seasonal illustration`}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <div className="font-serif text-sm font-bold text-[#1F2437] leading-tight">
                          {season.name}
                        </div>
                        <div className="text-[11px] font-medium text-[#5B6275]">{season.period}</div>
                        <p className="mt-1 text-[11px] text-[#434B60] leading-snug">
                          {season.shortDescription}
                        </p>
                      </div>
                      <div className="flex justify-end">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#D4DCD1] bg-white text-[#2F6A43] group-hover:bg-[#3F7046] group-hover:text-white transition-colors">
                          <ArrowRight size={12} />
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* RIGHT: Daily Recommendations */}
            <section className="lg:col-span-5 rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-4 sm:p-5 shadow-[0_6px_22px_-12px_rgba(35,39,58,0.12)] flex flex-col justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E8F1E6] text-[#2F6A43]">
                  <BookOpen size={16} />
                </span>
                <h2 className="font-serif text-lg font-bold text-[#1F2437]">
                  Daily Recommendations
                </h2>
              </div>

              <div className="space-y-2.5 flex-1 flex flex-col justify-between">
                {[
                  { rec: wearRec, icon: <Shirt size={18} className="text-[#3F7046]" /> },
                  { rec: eatRec, icon: <Utensils size={18} className="text-[#3F7046]" /> },
                  { rec: carryRec, icon: <ShoppingBag size={18} className="text-[#3F7046]" /> },
                ].map(({ rec, icon }) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => onOpenModal({ type: "prep_detail", category: rec })}
                    className="group w-full flex items-center justify-between gap-3 rounded-2xl border border-[#E2E6DC] bg-[#F4F3EC] px-3.5 py-2.5 text-left transition-all hover:border-[#3F7046] hover:bg-white hover:shadow-xs cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F1E6]">
                        {icon}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#1F2437]">{rec.desktopTitle}</div>
                        <p className="text-[11.5px] text-[#4C5368] leading-snug line-clamp-2">
                          {rec.shortSummary}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <PrepCategoryIllustration
                        categoryId={rec.id}
                        rainy={isRainy}
                        className="h-11 w-14"
                      />
                      <ChevronRight
                        size={16}
                        className="text-[#6B7280] group-hover:text-[#3F7046] transition-transform group-hover:translate-x-0.5"
                      />
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* BOTTOM ROW: Personalized Action Plan + Risk & Health Guidance + Smart Alerts & Reminders */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
            {/* 1. Personalized Action Plan */}
            <section className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-4 sm:p-5 shadow-[0_6px_22px_-12px_rgba(35,39,58,0.12)] flex flex-col justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FBE9E5] text-[#C8533E]">
                  <Target size={16} />
                </span>
                <div>
                  <h2 className="font-serif text-base font-bold text-[#1F2437]">
                    Personalized Action Plan
                  </h2>
                  <p className="text-[11.5px] text-[#5B6275]">
                    Get a custom plan based on your location, health and activity.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { id: "individuals", label: "For Individuals", icon: User },
                    { id: "commuters", label: "For Commuters", icon: Briefcase },
                    { id: "families", label: "For Families", icon: Users },
                    { id: "seniors", label: "For Senior Citizens", icon: HeartHandshake },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon
                  const active = profile === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChangeProfile(item.id)}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-1.5 py-3 text-center transition-all cursor-pointer ${
                        active
                          ? "border-[#3F7046] bg-[#E8F3E8] text-[#1F4A28] shadow-2xs"
                          : "border-[#E1E5DB] bg-[#F4F3EC] text-[#3B4256] hover:bg-white hover:border-[#9EB5A2]"
                      }`}
                    >
                      <Icon size={20} className={active ? "text-[#2F6A43]" : "text-[#4D7753]"} />
                      <span className="text-[10.5px] font-semibold leading-tight">
                        {item.label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>

            {/* 2. Risk & Health Guidance */}
            <section
              onClick={() => onOpenModal({ type: "risk_detail" })}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  onOpenModal({ type: "risk_detail" })
                }
              }}
              className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-4 sm:p-5 shadow-[0_6px_22px_-12px_rgba(35,39,58,0.12)] flex flex-col justify-between gap-3 text-left transition-all hover:border-[#3F7046] cursor-pointer"
            >
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8F1E6] text-[#2F6A43]">
                  <ShieldCheck size={16} />
                </span>
                <div>
                  <h2 className="font-serif text-base font-bold text-[#1F2437]">
                    Risk & Health Guidance
                  </h2>
                  <p className="text-[11.5px] text-[#5B6275]">
                    Area-specific risks and how to stay protected.
                  </p>
                </div>
              </div>

              <ul className="space-y-1.5 text-xs text-[#2B3146]">
                {payload.riskGuidance.slice(0, 4).map((row) => (
                  <li key={row.id} className="flex items-start gap-2 leading-snug">
                    <Check
                      size={14}
                      className={`mt-0.5 shrink-0 ${
                        row.level === "severe" || row.level === "high"
                          ? "text-[#C8533E]"
                          : row.level === "moderate"
                          ? "text-[#B47819]"
                          : "text-[#3F7046]"
                      }`}
                    />
                    <span className="line-clamp-1">
                      <span className="font-semibold">{row.label}: </span>
                      <span className="font-bold text-[#1F2437]">{row.levelLabel}</span>
                      {row.level !== "low" && row.level !== "unavailable"
                        ? ` — ${row.summary}`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {/* 3. Smart Alerts & Reminders */}
            <section className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-4 sm:p-5 shadow-[0_6px_22px_-12px_rgba(35,39,58,0.12)] flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FBE9E5] text-[#C8533E]">
                    <Bell size={16} />
                  </span>
                  <div>
                    <h2 className="font-serif text-base font-bold text-[#1F2437]">
                      Smart Alerts & Reminders
                    </h2>
                    <p className="text-[11.5px] text-[#5B6275]">
                      Get timely nudges to stay prepared.
                    </p>
                  </div>
                </div>

                {/* Master toggle switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={reminders.masterEnabled}
                  aria-label="Toggle Smart Alerts and Reminders"
                  onClick={onToggleMasterReminders}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    reminders.masterEnabled ? "bg-[#3F7046]" : "bg-[#CBD3CA]"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      reminders.masterEnabled ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {payload.reminderRecommendations.map((rec) => {
                  const isActive = reminders.masterEnabled && reminders.items[rec.id]?.enabled
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() =>
                        onOpenModal({ type: "reminder_settings", focusId: rec.id })
                      }
                      className={`relative flex flex-col items-center justify-center gap-1.5 rounded-xl border px-1.5 py-2.5 text-center transition-all cursor-pointer ${
                        isActive
                          ? "border-[#3F7046] bg-[#EAF4EC]"
                          : "border-[#E1E5DB] bg-[#F4F3EC] hover:bg-white"
                      }`}
                    >
                      {isActive && (
                        <span
                          className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#3F7046]"
                          title="Active in-app reminder"
                        />
                      )}
                      <ReminderCardIcon type={rec.id} className="h-7 w-7" />
                      <span className="text-[10px] font-semibold leading-tight text-[#24283B]">
                        {rec.shortTitle}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 2: SEASONAL PLAN (All 4 Seasons + India-wide Location)       */}
      {/* ================================================================ */}
      {activeSubTab === "seasonal" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] px-5 py-3.5">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#3F7046]">
                India-Wide Seasonal Guide
              </div>
              <div className="font-serif text-lg font-bold text-[#1F2437]">
                {payload.location.city}, {payload.location.state}
              </div>
              <p className="text-xs text-[#5B6275]">{payload.historicalNotice}</p>
            </div>
            <button
              type="button"
              onClick={() => onOpenModal({ type: "location_picker" })}
              className="inline-flex items-center gap-2 rounded-xl border border-[#3F7046] bg-[#EDF5EE] px-4 py-2 text-xs font-bold text-[#255430] hover:bg-[#DFECE0] cursor-pointer"
            >
              <Crosshair size={14} />
              <span>Change State / City</span>
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {payload.seasonalPlans.map((s) => {
              const active = s.id === selectedSeason
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectSeason(s.id)}
                  className={`overflow-hidden rounded-2xl border text-left transition-all cursor-pointer ${
                    active
                      ? "border-[#3F7046] bg-white ring-2 ring-[#3F7046]/25 shadow-sm"
                      : "border-[#DFE4D8] bg-[#FAF9F4] hover:bg-white"
                  }`}
                >
                  <div className="h-24 w-full overflow-hidden">
                    <img src={s.imagePath} alt={s.name} className="h-full w-full object-cover" />
                  </div>
                  <div className="p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-serif text-sm font-bold text-[#1F2437]">{s.name}</span>
                      <span className="text-[11px] text-[#5B6275]">{s.period}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#4C5368]">{s.shortDescription}</p>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Selected Season Full Guide */}
          <div className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E8E0] pb-4">
              <div className="max-w-2xl space-y-1.5">
                <h2 className="font-serif text-xl font-bold text-[#1F2437]">
                  {activeSeasonPlan.name} Intervention Plan {activeSeasonPlan.period} —{" "}
                  {payload.location.city}, {payload.location.state}
                </h2>
                <p className="text-sm text-[#353C52]">{activeSeasonPlan.overview}</p>
                <p className="text-xs font-medium text-[#2C5A37]">
                  {activeSeasonPlan.regionalContext}
                </p>
              </div>
              <div className="rounded-xl border border-[#D8E3D5] bg-[#EFF6EE] p-3 text-xs min-w-[230px]">
                <div className="font-bold text-[#244E31]">
                  2021–2025 Historical Reference ({activeSeasonPlan.historicalStats.sourceLabel})
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2 text-[11px] text-[#35453C]">
                  <div>
                    Mean Temp:{" "}
                    <strong>
                      {activeSeasonPlan.historicalStats.avgTempC !== null
                        ? `${activeSeasonPlan.historicalStats.avgTempC}°C`
                        : "Unavailable"}
                    </strong>
                  </div>
                  <div>
                    Avg Rain/mo:{" "}
                    <strong>
                      {activeSeasonPlan.historicalStats.avgRainfallMm !== null
                        ? `${activeSeasonPlan.historicalStats.avgRainfallMm} mm`
                        : "Unavailable"}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {[
                { title: "What to Wear", items: activeSeasonPlan.whatToWear },
                { title: "What to Eat & Drink", items: activeSeasonPlan.whatToEatDrink },
                { title: "What to Carry", items: activeSeasonPlan.whatToCarry },
                { title: "Outdoor Preparation", items: activeSeasonPlan.outdoorPrep },
                { title: "Home Preparation", items: activeSeasonPlan.homePrep },
                { title: "Commute & Travel", items: activeSeasonPlan.commutePrep },
              ].map((block) => (
                <div
                  key={block.title}
                  className="rounded-xl border border-[#E3E7DF] bg-white p-4 space-y-2"
                >
                  <div className="font-serif text-sm font-bold text-[#1F2437]">{block.title}</div>
                  <ul className="space-y-1.5 text-xs text-[#373E54]">
                    {block.items.map((it, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#3F7046]" />
                        <span>{it}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-[#ECD6CF] bg-[#FDF5F3] p-4 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#9A3412]">
                Seasonal Emergency Precautions
              </div>
              <ul className="space-y-1 text-xs text-[#5E3227]">
                {activeSeasonPlan.emergencyPrecautions.map((e, i) => (
                  <li key={i}>• {e}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 3: MONTHLY PLAN (All 12 Months)                              */}
      {/* ================================================================ */}
      {activeSubTab === "monthly" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#1F2437]">
                  12-Month Preparation Planner — {payload.location.city}, {payload.location.state}
                </h2>
                <p className="text-xs text-[#5B6275]">{payload.historicalNotice}</p>
              </div>
              <button
                type="button"
                onClick={() => onOpenModal({ type: "location_picker" })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#3F7046] bg-[#EDF5EE] px-3.5 py-2 text-xs font-bold text-[#255430] hover:bg-[#DFECE0] cursor-pointer"
              >
                <MapPin size={14} />
                <span>Switch Location</span>
              </button>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
              {payload.monthlyPlans.map((m) => {
                const active = m.month === selectedMonth
                return (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() => onSelectMonth(m.month)}
                    className={`rounded-xl border px-2 py-2 text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? "border-[#3F7046] bg-[#3F7046] text-white shadow-xs"
                        : "border-[#E1E5DB] bg-white text-[#353C52] hover:bg-[#EDF4EC]"
                    }`}
                  >
                    {m.shortName}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E8E0] pb-4">
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2">
                  <h3 className="font-serif text-xl font-bold text-[#1F2437]">
                    {activeMonthPlan.name} Plan
                  </h3>
                  <span className="rounded-full bg-[#E8F1E6] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#2D613C]">
                    {activeMonthPlan.season.replace("_", "-")}
                  </span>
                </div>
                <p className="text-sm text-[#353C52]">{activeMonthPlan.typicalConditions}</p>
                <p className="text-xs text-[#2C5A37] font-medium">{activeMonthPlan.regionalNote}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {activeMonthPlan.hazards.map((h) => (
                    <span
                      key={h}
                      className="rounded-full border border-[#E7D4C0] bg-[#FDF4EA] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A4D18]"
                    >
                      {h}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#D8E3D5] bg-white p-3.5 text-xs min-w-[240px] space-y-1">
                <div className="font-bold text-[#244E31]">
                  Historical Monthly Profile ({activeMonthPlan.historicalStats.sourceLabel})
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-[#35453C]">
                  <div>
                    Mean Temp:{" "}
                    <strong>
                      {activeMonthPlan.historicalStats.meanTempC !== null
                        ? `${activeMonthPlan.historicalStats.meanTempC}°C`
                        : "N/A"}
                    </strong>
                  </div>
                  <div>
                    Max / Min:{" "}
                    <strong>
                      {activeMonthPlan.historicalStats.maxTempC !== null
                        ? `${activeMonthPlan.historicalStats.maxTempC}° / ${activeMonthPlan.historicalStats.minTempC ?? "—"}°`
                        : "N/A"}
                    </strong>
                  </div>
                  <div>
                    Rainfall:{" "}
                    <strong>
                      {activeMonthPlan.historicalStats.rainfallMm !== null
                        ? `${activeMonthPlan.historicalStats.rainfallMm} mm`
                        : "N/A"}
                    </strong>
                  </div>
                  <div>
                    Humidity:{" "}
                    <strong>
                      {activeMonthPlan.historicalStats.humidityPct !== null
                        ? `${activeMonthPlan.historicalStats.humidityPct}%`
                        : "N/A"}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {[
                { title: "What to Wear", items: activeMonthPlan.whatToWear },
                { title: "What to Carry", items: activeMonthPlan.whatToCarry },
                { title: "Food & Hydration", items: activeMonthPlan.eatDrink },
                { title: "Outdoor Precautions", items: activeMonthPlan.outdoorPrecautions },
                { title: "Home Preparation", items: activeMonthPlan.homePrep },
                { title: "Travel Preparation", items: activeMonthPlan.travelPrep },
              ].map((block) => (
                <div
                  key={block.title}
                  className="rounded-xl border border-[#E3E7DF] bg-white p-4 space-y-2"
                >
                  <div className="font-serif text-sm font-bold text-[#1F2437]">{block.title}</div>
                  <ul className="space-y-1.5 text-xs text-[#373E54]">
                    {block.items.map((it, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#3F7046]" />
                        <span>{it}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 4: PREPAREDNESS GUIDE + INTERACTIVE CHECKLIST                */}
      {/* ================================================================ */}
      {activeSubTab === "guide" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: 8 Categories */}
          <div className="lg:col-span-7 rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-5 space-y-4">
            <div>
              <h2 className="font-serif text-lg font-bold text-[#1F2437]">
                Everyday Preparedness Guide
              </h2>
              <p className="text-xs text-[#5B6275]">
                Practical guidance organized by daily life category for {payload.location.displayName}.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "daily_essentials", label: "Daily Essentials" },
                { id: "wear", label: "Clothing" },
                { id: "eat_drink", label: "Food & Hydration" },
                { id: "home_care", label: "Home Prep" },
                { id: "outdoor_safety", label: "Outdoor Prep" },
                { id: "commute_travel", label: "Commute Prep" },
                { id: "seasonal", label: "Seasonal Prep" },
                { id: "emergency", label: "Emergency Readiness" },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveGuideCategory(cat.id)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    activeGuideCategory === cat.id
                      ? "border-[#3F7046] bg-[#3F7046] text-white"
                      : "border-[#DCE2D7] bg-white text-[#373E54] hover:bg-[#EDF4EC]"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {(() => {
              const matchedPrep = payload.prepCategories.find(
                (p) =>
                  p.id === activeGuideCategory ||
                  (activeGuideCategory === "daily_essentials" && p.id === "carry")
              )
              if (matchedPrep) {
                return (
                  <div className="rounded-xl border border-[#E2E6DC] bg-white p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-base font-bold text-[#1F2437]">
                          {activeGuideCategory === "daily_essentials"
                            ? "Daily Essentials"
                            : matchedPrep.title}
                        </h3>
                        <p className="text-xs text-[#2C5A37]">{matchedPrep.reason}</p>
                      </div>
                      {matchedPrep.relatedTab && onNavigateTab && (
                        <button
                          type="button"
                          onClick={() => onNavigateTab(matchedPrep.relatedTab!)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#3F7046] bg-[#EDF5EE] px-2.5 py-1.5 text-[11px] font-bold text-[#255430] hover:bg-[#DFECE0] cursor-pointer"
                        >
                          <span>{matchedPrep.relatedTabLabel}</span>
                          <ExternalLink size={12} />
                        </button>
                      )}
                    </div>
                    <ul className="space-y-2 text-xs text-[#2E354A]">
                      {matchedPrep.bullets.map((b, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#3F7046]" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                    {matchedPrep.cautionNote && (
                      <p className="rounded-lg bg-[#FCF7EC] p-2.5 text-[11px] text-[#75561C]">
                        {matchedPrep.cautionNote}
                      </p>
                    )}
                  </div>
                )
              }
              if (activeGuideCategory === "seasonal") {
                return (
                  <div className="rounded-xl border border-[#E2E6DC] bg-white p-4 space-y-2 text-xs text-[#2E354A]">
                    <h3 className="font-serif text-base font-bold text-[#1F2437]">
                      Current Seasonal Readiness ({activeSeasonPlan.name})
                    </h3>
                    <p>{activeSeasonPlan.overview}</p>
                    <p className="text-[#2C5A37] font-medium">{activeSeasonPlan.regionalContext}</p>
                  </div>
                )
              }
              return (
                <div className="rounded-xl border border-[#E2E6DC] bg-white p-4 space-y-2 text-xs text-[#2E354A]">
                  <h3 className="font-serif text-base font-bold text-[#1F2437]">
                    Emergency Readiness Essentials
                  </h3>
                  <ul className="space-y-1.5">
                    {payload.emergencyChecklist.map((ec) => (
                      <li key={ec.id} className="flex items-start gap-2">
                        <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#3F7046]" />
                        <span>
                          <strong>{ec.title}:</strong> {ec.reason}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })()}
          </div>

          {/* Right: Interactive Personal Checklist */}
          <div className="lg:col-span-5 rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-5 space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#1F2437]">
                  Interactive Daily Checklist
                </h2>
                <p className="text-xs text-[#5B6275]">
                  {completedCount} of {checklist.length} completed · Saved locally
                </p>
              </div>
              <button
                type="button"
                onClick={onResetChecklist}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D8DFD4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#4B5268] hover:bg-[#EFECE2] cursor-pointer"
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
                placeholder="Add your own preparation item…"
                className="flex-1 rounded-xl border border-[#D4DCD1] bg-white px-3 py-2 text-xs text-[#24283B] focus:outline-none focus:ring-2 focus:ring-[#3F7046]/40"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-[#3F7046] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#315937] cursor-pointer"
              >
                <Plus size={14} />
                <span>Add</span>
              </button>
            </form>

            <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
              {checklist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleChecklistItem(item.id)}
                  className="w-full flex items-center gap-2.5 rounded-xl border border-[#E2E6DC] bg-white px-3 py-2.5 text-left text-xs font-medium text-[#24283B] hover:bg-[#F1F6EF] cursor-pointer"
                >
                  {item.completed ? (
                    <CheckCircle2 size={16} className="text-[#3F7046] shrink-0" />
                  ) : (
                    <Circle size={16} className="text-[#94A3B8] shrink-0" />
                  )}
                  <span className={item.completed ? "line-through text-[#6B7280]" : ""}>
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 5: EMERGENCY ACTIONS                                         */}
      {/* ================================================================ */}
      {activeSubTab === "emergency" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E8D2CA] bg-[#FDF5F3] p-4 flex items-start gap-3">
            <AlertTriangle size={20} className="text-[#B93822] shrink-0 mt-0.5" />
            <div className="text-xs text-[#5E2A1E] space-y-1">
              <div className="font-bold text-sm text-[#9A2E1B]">
                Immediate Danger or Serious Symptoms? Seek Official Emergency Help
              </div>
              <p>
                Climora provides general environmental preparedness guidance only and does not
                provide medical diagnosis or treatment. Official IMD, NDMA, CPCB, and local
                emergency directives always take priority.
              </p>
            </div>
          </div>

          {/* Verified India Emergency Helplines */}
          <div className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-5 space-y-3">
            <h2 className="font-serif text-lg font-bold text-[#1F2437]">
              Verified India Emergency Contacts
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {payload.emergencyContacts.map((c) => (
                <a
                  key={c.number}
                  href={`tel:${c.number}`}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-[#E5D5CE] bg-white p-3.5 hover:border-[#C8533E] hover:bg-[#FDF6F4] transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xl font-extrabold text-[#B93822]">{c.number}</span>
                      <Phone size={15} className="text-[#C8533E]" />
                    </div>
                    <div className="mt-1 text-xs font-bold text-[#1F2437]">{c.label}</div>
                    <p className="mt-0.5 text-[11px] text-[#5B6275] leading-snug">
                      {c.description}
                    </p>
                  </div>
                  <div className="text-[10px] text-[#7A8194]">{c.source}</div>
                </a>
              ))}
            </div>
          </div>

          {/* 7 Emergency Scenarios */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {payload.emergencyScenarios.map((sc) => (
              <div
                key={sc.id}
                className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-4 space-y-2.5"
              >
                <div>
                  <h3 className="font-serif text-base font-bold text-[#1F2437]">{sc.title}</h3>
                  <p className="text-xs text-[#5B6275] mt-0.5">{sc.whenToAct}</p>
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#2F6A43]">
                    Immediate Steps
                  </div>
                  <ul className="space-y-1 text-xs text-[#2B3146]">
                    {sc.immediateSteps.map((s, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-[#3F7046]" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#B93822]">
                    Avoid
                  </div>
                  <ul className="space-y-1 text-xs text-[#4C3A36]">
                    {sc.avoidActions.map((a, idx) => (
                      <li key={idx}>• {a}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg bg-[#F5F1E6] px-3 py-2 text-[11px] font-medium text-[#543E22]">
                  {sc.whenToSeekHelp}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
