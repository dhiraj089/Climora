"use client"

import React, { useRef, useState } from "react"
import {
  Bell,
  MapPin,
  ChevronDown,
  Leaf,
  X,
  Globe,
  RefreshCw,
  Zap,
  ChevronRight,
  ChevronLeft,
  Trees,
  ArrowRight,
  Thermometer,
  Info,
  Snowflake,
  Sun,
  ShieldCheck,
  Home,
  BarChart2,
  Layers,
  User,
  CheckCircle2,
  Phone,
  ListChecks,
} from "lucide-react"
import { ClimoraLogo } from "@/components/branding/ClimoraLogo"
import { CLIMORA_BRAND } from "@/lib/branding"
import type {
  InterventionPlanPayload,
  InterventionSeason,
} from "@/lib/environment/intervention-plan-types"
import type { TabId } from "../dashboard"
import {
  ActionNowIcon,
  CurrentPlanBannerBackground,
  CurrentWeatherGlyph,
  EmergencyChecklistIcon,
  HeaderLandscapeIllustration,
  InterventionPlanHeadingIcon,
  PrepCategoryIllustration,
} from "./InterventionPlanIllustrations"
import type {
  InterventionModalState,
  ReminderSettingsState,
} from "./InterventionPlanModals"

export type MobileMode = "live" | "seasonal"

interface InterventionPlanMobileProps {
  payload: InterventionPlanPayload
  mobileMode: MobileMode
  selectedSeason: InterventionSeason
  selectedMonth: number
  reminders: ReminderSettingsState
  refreshing: boolean
  lastUpdatedFormatted: string
  onMobileModeChange: (mode: MobileMode) => void
  onSelectSeason: (season: InterventionSeason) => void
  onSelectMonth: (month: number) => void
  onRefresh: () => void
  onOpenModal: (modal: InterventionModalState) => void
  onNavigateTab?: (tab: TabId) => void
  onOpenMobileMenu?: () => void
}

export function InterventionPlanMobile({
  payload,
  mobileMode,
  selectedSeason,
  selectedMonth,
  reminders,
  refreshing,
  lastUpdatedFormatted,
  onMobileModeChange,
  onSelectSeason,
  onSelectMonth,
  onRefresh,
  onOpenModal,
  onNavigateTab,
  onOpenMobileMenu,
}: InterventionPlanMobileProps) {
  const [showAdvisory, setShowAdvisory] = useState(true)
  const [seasonDot, setSeasonDot] = useState(0)
  const [tempDot, setTempDot] = useState(
    payload.tempClassification.rangeId === "below_20"
      ? 0
      : payload.tempClassification.rangeId === "20_to_30"
      ? 1
      : 2
  )

  const prepRowRef = useRef<HTMLDivElement | null>(null)
  const seasonCarouselRef = useRef<HTMLDivElement | null>(null)
  const tempCarouselRef = useRef<HTMLDivElement | null>(null)

  const snap = payload.snapshot
  const isRainy = payload.mood === "rainy"
  const activeSeasonPlan =
    payload.seasonalPlans.find((s) => s.id === selectedSeason) ?? payload.seasonalPlans[0]
  const activeMonthPlan =
    payload.monthlyPlans.find((m) => m.month === selectedMonth) ?? payload.monthlyPlans[0]

  const hasActiveReminder =
    reminders.masterEnabled &&
    Object.values(reminders.items).some((item) => item.enabled)

  const scrollHorizontal = (
    ref: React.RefObject<HTMLDivElement | null>,
    delta: number
  ) => {
    if (!ref.current) return
    ref.current.scrollBy({ left: delta, behavior: "smooth" })
  }

  const handleCarouselScroll = (
    el: HTMLDivElement,
    count: number,
    setter: (idx: number) => void
  ) => {
    const maxScroll = el.scrollWidth - el.clientWidth
    if (maxScroll <= 0) {
      setter(0)
      return
    }
    const ratio = el.scrollLeft / maxScroll
    const idx = Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1))))
    setter(idx)
  }

  const scrollToDot = (
    ref: React.RefObject<HTMLDivElement | null>,
    idx: number,
    count: number,
    setter: (i: number) => void
  ) => {
    setter(idx)
    if (!ref.current) return
    const maxScroll = ref.current.scrollWidth - ref.current.clientWidth
    if (maxScroll <= 0) return
    ref.current.scrollTo({
      left: (idx / Math.max(1, count - 1)) * maxScroll,
      behavior: "smooth",
    })
  }

  const advisoryStyle =
    payload.advisoryBanner.severity === "high"
      ? "border-[#E6B8AE] bg-[#FBE9E5] text-[#7D2618]"
      : payload.advisoryBanner.severity === "elevated"
      ? "border-[#E8D2A4] bg-[#FDF4E1] text-[#784F11]"
      : "border-[#CFE0C8] bg-[#E8F2E4] text-[#244A2F]"

  return (
    <div className="min-h-screen bg-[#F5F2E6] text-[#23273A] pb-24 overflow-x-hidden">
      {/* 1. Official Climora Mobile Header */}
      <header className="sticky top-0 z-40 flex items-center justify-between gap-2 bg-[#F5F2E6]/95 backdrop-blur-md px-3.5 py-2.5 border-b border-[#E3E5DB]">
        <button
          type="button"
          onClick={() => onOpenMobileMenu?.()}
          className="flex items-center gap-2 min-w-0 cursor-pointer"
          aria-label="Open Climora navigation"
        >
          <ClimoraLogo variant="emblem" surface="light" className="h-8 w-8 shrink-0" />
          <span className="font-serif text-[17px] font-bold tracking-[0.14em] uppercase text-[#2A3046]">
            {CLIMORA_BRAND.name}
          </span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenModal({ type: "reminder_settings" })}
            aria-label="Open Smart Alerts and Reminders"
            className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#DDE2D7] bg-[#FAF9F4] text-[#2E344B] shadow-2xs cursor-pointer"
          >
            <Bell size={17} />
            {hasActiveReminder && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#D9534F]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenModal({ type: "location_picker" })}
            aria-label="Change location"
            className="flex items-center gap-1.5 rounded-full border border-[#D8DFD4] bg-[#FAF9F4] px-3 py-1.5 text-xs font-semibold text-[#23273A] shadow-2xs max-w-[165px] cursor-pointer"
          >
            <MapPin size={14} className="text-[#3F7046] shrink-0" />
            <span className="truncate">{payload.location.displayName}</span>
            <ChevronDown size={13} className="text-[#5E6579] shrink-0" />
          </button>
        </div>
      </header>

      <div className="px-3.5 pt-3 space-y-3">
        {/* 2. Dynamic Environmental Advisory Banner */}
        {showAdvisory && (
          <div
            className={`flex items-start justify-between gap-2 rounded-2xl border px-3 py-2.5 text-[11.5px] leading-snug shadow-2xs ${advisoryStyle}`}
          >
            <div className="flex items-start gap-2 min-w-0">
              <Leaf size={15} className="mt-0.5 shrink-0 text-[#3F7046]" />
              <p>
                <strong className="font-bold">{payload.advisoryBanner.heading}</strong>{" "}
                {payload.advisoryBanner.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAdvisory(false)}
              aria-label="Dismiss advisory"
              className="p-1 rounded-full hover:bg-black/5 shrink-0 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* 3. Intervention Plan Heading Card with Landscape Illustration */}
        <section className="relative overflow-hidden rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] shadow-2xs">
          <HeaderLandscapeIllustration className="absolute right-0 top-0 h-full w-[55%] opacity-95" />
          <div className="relative z-10 flex items-center gap-3 px-3.5 py-3.5 max-w-[72%]">
            <InterventionPlanHeadingIcon className="h-11 w-11" />
            <div className="min-w-0">
              <h1 className="font-serif text-[20px] font-bold text-[#1F2437] leading-tight">
                Intervention Plan
              </h1>
              <p className="mt-0.5 text-[11px] text-[#4C5368] leading-snug">
                Practical, location-aware action plans to stay safe, healthy and prepared for any
                season or temperature.
              </p>
            </div>
          </div>
        </section>

        {/* 4. Two-Mode Segmented Control */}
        <div
          role="tablist"
          aria-label="Intervention Plan Mode"
          className="grid grid-cols-2 rounded-full border border-[#DDE2D7] bg-[#FAF9F4] p-1 shadow-2xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileMode === "live"}
            onClick={() => onMobileModeChange("live")}
            className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-bold transition-all cursor-pointer ${
              mobileMode === "live"
                ? "bg-[#3F7046] text-white shadow-xs"
                : "text-[#373E54]"
            }`}
          >
            <Globe size={14} />
            <span>Live Location Plan</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileMode === "seasonal"}
            onClick={() => onMobileModeChange("seasonal")}
            className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-bold transition-all cursor-pointer ${
              mobileMode === "seasonal"
                ? "bg-[#3F7046] text-white shadow-xs"
                : "text-[#373E54]"
            }`}
          >
            <Leaf size={14} />
            <span>Seasonal Guide</span>
          </button>
        </div>

        {/* ============================================================ */}
        {/* MODE 1: LIVE LOCATION PLAN                                   */}
        {/* ============================================================ */}
        {mobileMode === "live" && (
          <div className="space-y-3">
            {/* 5. Your Current Plan Card */}
            <section className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-3.5 shadow-2xs space-y-3">
              {/* Top location + timestamp + refresh */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8F1E6] text-[#2F6A43]">
                    <MapPin size={15} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-serif text-[16px] font-bold text-[#1F2437] leading-tight">
                      Your Current Plan
                    </h2>
                    <button
                      type="button"
                      onClick={() => onOpenModal({ type: "location_picker" })}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4D556A] max-w-full cursor-pointer"
                    >
                      <MapPin size={11} className="text-[#3F7046] shrink-0" />
                      <span className="truncate">{payload.location.displayName}</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] text-[#636A7D] text-right leading-tight">
                    Last updated: {lastUpdatedFormatted}
                  </span>
                  <button
                    type="button"
                    onClick={onRefresh}
                    disabled={refreshing}
                    aria-label="Refresh weather data"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[#D8DFD4] bg-white text-[#3F7046] cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />
                  </button>
                </div>
              </div>

              {/* Current Temperature & Feels-Like Banner */}
              <div className="relative overflow-hidden rounded-2xl border border-[#D5E1CE] px-3.5 py-3">
                <CurrentPlanBannerBackground
                  mood={payload.mood}
                  className="absolute inset-0 h-full w-full"
                />
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <CurrentWeatherGlyph
                      mood={payload.mood}
                      isNight={snap.isDay === false}
                      className="h-11 w-11 shrink-0"
                    />
                    <div>
                      <div className="text-[26px] font-extrabold tracking-tight text-[#1E2334] tabular-nums leading-none">
                        {snap.temperatureC !== null ? `${snap.temperatureC.toFixed(1)}°C` : "—"}
                      </div>
                      <div className="mt-0.5 text-[11px] font-semibold text-[#3C4558]">
                        {snap.apparentTemperatureC !== null
                          ? `Feels Like ${snap.apparentTemperatureC.toFixed(1)}°C`
                          : snap.weatherLabel}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div
                      className={`inline-flex items-center rounded-xl px-2.5 py-1 text-[11px] font-bold ${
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
                    <div className="mt-0.5 text-[10px] font-medium text-[#3F485C]">
                      {payload.tempClassification.subLabel}
                    </div>
                  </div>
                </div>
              </div>

              {/* What to Do Right Now — Horizontal Scroll-Snap Carousel */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#24283B]">
                  <Zap size={13} className="text-[#D99118] fill-[#FBBF24]" />
                  <span>What to Do Right Now</span>
                </div>
                <div className="flex gap-2 overflow-x-auto snap-x snap-mandatory pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {payload.whatToDoNow.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => onOpenModal({ type: "action_detail", action: act })}
                      className="snap-start shrink-0 w-[86px] flex flex-col items-center gap-1 rounded-xl border border-[#E2E6DC] bg-[#F4F3EC] px-1.5 py-2.5 text-center active:scale-95 transition-transform cursor-pointer"
                    >
                      <ActionNowIcon iconKey={act.iconKey} className="h-7 w-7" />
                      <span className="text-[10px] font-semibold leading-tight text-[#24283B]">
                        {act.shortLabel}
                      </span>
                      {act.subtitle && (
                        <span className="text-[8.5px] text-[#636A7D] leading-tight">
                          {act.subtitle}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* 6. Six Horizontally Interactive Preparation Category Cards */}
            <section className="relative rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-2.5 shadow-2xs">
              <div className="flex items-center gap-1">
                <div
                  ref={prepRowRef}
                  className="flex gap-2 overflow-x-auto snap-x snap-mandatory flex-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {payload.prepCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => onOpenModal({ type: "prep_detail", category: cat })}
                      className="snap-start shrink-0 w-[78px] flex flex-col items-center gap-1 rounded-xl border border-[#E4E7DE] bg-[#F4F3EC] px-1.5 py-2 text-center active:scale-95 transition-transform cursor-pointer"
                    >
                      <PrepCategoryIllustration
                        categoryId={cat.id}
                        rainy={isRainy}
                        className="h-9 w-12"
                      />
                      <span className="text-[10px] font-semibold leading-tight text-[#24283B]">
                        {cat.title}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => scrollHorizontal(prepRowRef, 160)}
                  aria-label="Scroll preparation categories right"
                  className="flex h-8 w-6 shrink-0 items-center justify-center rounded-lg text-[#4C5368] hover:bg-[#ECEEE6] cursor-pointer"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </section>

            {/* 7. Seasonal Intervention Plans Carousel */}
            <section className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E8F1E6] text-[#2F6A43]">
                    <Trees size={15} />
                  </span>
                  <h2 className="font-serif text-[16px] font-bold text-[#1F2437]">
                    Seasonal Intervention Plans
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onMobileModeChange("seasonal")}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#2F6A43] cursor-pointer"
                >
                  <span>View All</span>
                  <ArrowRight size={13} />
                </button>
              </div>

              <div
                ref={seasonCarouselRef}
                onScroll={(e) =>
                  handleCarouselScroll(
                    e.currentTarget,
                    payload.seasonalPlans.length,
                    setSeasonDot
                  )
                }
                className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {payload.seasonalPlans.map((season) => (
                  <button
                    key={season.id}
                    type="button"
                    onClick={() => onOpenModal({ type: "season_detail", season: season.id })}
                    className={`snap-start shrink-0 w-[148px] flex flex-col overflow-hidden rounded-2xl border bg-[#FAF9F4] text-left shadow-2xs cursor-pointer ${
                      season.isCurrentSeason ? "border-[#3F7046]" : "border-[#DFE4D8]"
                    }`}
                  >
                    <div className="h-20 w-full overflow-hidden bg-[#E5ECE4]">
                      <img
                        src={season.imagePath}
                        alt={`${season.name} illustration`}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
                      <div>
                        <div className="font-serif text-xs font-bold text-[#1F2437]">
                          {season.name}
                        </div>
                        <div className="text-[10px] text-[#5B6275]">{season.period}</div>
                        <p className="mt-1 text-[10px] text-[#434B60] leading-snug">
                          {season.shortDescription}
                        </p>
                      </div>
                      <div className="flex justify-end">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#D4DCD1] bg-white text-[#2F6A43]">
                          <ArrowRight size={11} />
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {/* Synchronized Pagination Dots */}
              <div className="flex items-center justify-center gap-1.5">
                {payload.seasonalPlans.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`View ${s.name} card`}
                    onClick={() =>
                      scrollToDot(
                        seasonCarouselRef,
                        idx,
                        payload.seasonalPlans.length,
                        setSeasonDot
                      )
                    }
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      seasonDot === idx ? "w-4 bg-[#3F7046]" : "w-2 bg-[#C8D1C6]"
                    }`}
                  />
                ))}
              </div>
            </section>

            {/* 8. Intervention by Temperature Carousel */}
            <section className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-3.5 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FBE9E5] text-[#C8533E]">
                    <Thermometer size={15} />
                  </span>
                  <h2 className="font-serif text-[16px] font-bold text-[#1F2437]">
                    Intervention by Temperature
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenModal({ type: "temp_info" })}
                  aria-label="Temperature preparation band info"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[#D8DFD4] bg-white text-[#4E566B] cursor-pointer"
                >
                  <Info size={14} />
                </button>
              </div>

              <div className="relative flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => scrollHorizontal(tempCarouselRef, -210)}
                  aria-label="Previous temperature card"
                  className="flex h-7 w-6 shrink-0 items-center justify-center rounded-full text-[#4C5368] hover:bg-[#ECEEE6] cursor-pointer"
                >
                  <ChevronLeft size={16} />
                </button>

                <div
                  ref={tempCarouselRef}
                  onScroll={(e) =>
                    handleCarouselScroll(
                      e.currentTarget,
                      payload.temperatureCards.length,
                      setTempDot
                    )
                  }
                  className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory flex-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {payload.temperatureCards.map((card) => {
                    const style =
                      card.id === "below_20"
                        ? {
                            bg: "bg-[#EBF4FA]",
                            border: card.isActive ? "border-[#3B82B6]" : "border-[#D2E3F0]",
                            title: "text-[#1E4E79]",
                            icon: <Snowflake size={16} className="text-[#2B74B8]" />,
                          }
                        : card.id === "20_to_30"
                        ? {
                            bg: "bg-[#ECF4EA]",
                            border: card.isActive ? "border-[#3F7046]" : "border-[#CFE1CC]",
                            title: "text-[#245A34]",
                            icon: <Trees size={16} className="text-[#357A45]" />,
                          }
                        : {
                            bg: "bg-[#FDF0E4]",
                            border: card.isActive ? "border-[#D9772B]" : "border-[#F0D5BC]",
                            title: "text-[#9A4216]",
                            icon: <Sun size={16} className="text-[#E07A2F]" />,
                          }

                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => onOpenModal({ type: "temp_detail", card })}
                        className={`snap-start shrink-0 w-[188px] rounded-2xl border p-3 text-left space-y-1.5 cursor-pointer ${style.bg} ${style.border}`}
                      >
                        <div className="flex items-center gap-1.5">
                          {style.icon}
                          <div>
                            <div className={`text-sm font-extrabold leading-tight ${style.title}`}>
                              {card.heading}
                            </div>
                            <div className="text-[10px] font-semibold text-[#475064]">
                              {card.subheading}
                            </div>
                          </div>
                        </div>
                        <ul className="space-y-1 text-[10.5px] leading-snug text-[#2B3146]">
                          {card.bullets.slice(0, 2).map((b, idx) => (
                            <li key={idx}>• {b}</li>
                          ))}
                        </ul>
                      </button>
                    )
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => scrollHorizontal(tempCarouselRef, 210)}
                  aria-label="Next temperature card"
                  className="flex h-7 w-6 shrink-0 items-center justify-center rounded-full text-[#4C5368] hover:bg-[#ECEEE6] cursor-pointer"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {/* Synchronized Pagination Dots */}
              <div className="flex items-center justify-center gap-1.5">
                {payload.temperatureCards.map((c, idx) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={`View ${c.heading} card`}
                    onClick={() =>
                      scrollToDot(
                        tempCarouselRef,
                        idx,
                        payload.temperatureCards.length,
                        setTempDot
                      )
                    }
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      tempDot === idx ? "w-4 bg-[#3F7046]" : "w-2 bg-[#C8D1C6]"
                    }`}
                  />
                ))}
              </div>
            </section>

            {/* 9. Emergency & Prevention Checklist */}
            <section className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-3.5 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8F1E6] text-[#2F6A43]">
                    <ShieldCheck size={15} />
                  </span>
                  <h2 className="font-serif text-[15px] font-bold text-[#1F2437] truncate">
                    Emergency & Prevention Checklist
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenModal({ type: "checklist" })}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2F6A43] shrink-0 cursor-pointer"
                >
                  <span>View Checklist</span>
                  <ArrowRight size={12} />
                </button>
              </div>

              <div className="flex gap-2 overflow-x-auto snap-x snap-mandatory pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {payload.emergencyChecklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenModal({ type: "emergency_item", item })}
                    className="snap-start shrink-0 w-[82px] flex flex-col items-center gap-1 rounded-xl border border-[#E2E6DC] bg-[#F4F3EC] px-1.5 py-2.5 text-center active:scale-95 transition-transform cursor-pointer"
                  >
                    <EmergencyChecklistIcon iconKey={item.iconKey} className="h-7 w-7" />
                    <span className="text-[9.5px] font-semibold leading-tight text-[#24283B]">
                      {item.title}
                    </span>
                    {item.subtitle && (
                      <span className="text-[8px] text-[#636A7D] leading-tight">
                        {item.subtitle}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ============================================================ */}
        {/* MODE 2: SEASONAL GUIDE (Seasons + Compact 12-Month + Safety) */}
        {/* ============================================================ */}
        {mobileMode === "seasonal" && (
          <div className="space-y-3">
            {/* Regional header */}
            <div className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-3.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#3F7046]">
                  India-Wide Seasonal Guide
                </div>
                <div className="font-serif text-sm font-bold text-[#1F2437] truncate">
                  {payload.location.city}, {payload.location.state}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenModal({ type: "location_picker" })}
                className="shrink-0 rounded-xl border border-[#3F7046] bg-[#EDF5EE] px-3 py-1.5 text-[11px] font-bold text-[#255430] cursor-pointer"
              >
                Switch City
              </button>
            </div>

            {/* 4 Season selector chips */}
            <div className="grid grid-cols-2 gap-2">
              {payload.seasonalPlans.map((s) => {
                const active = s.id === selectedSeason
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelectSeason(s.id)}
                    className={`overflow-hidden rounded-2xl border text-left cursor-pointer ${
                      active
                        ? "border-[#3F7046] bg-white ring-2 ring-[#3F7046]/25"
                        : "border-[#DFE4D8] bg-[#FAF9F4]"
                    }`}
                  >
                    <div className="h-16 w-full overflow-hidden">
                      <img src={s.imagePath} alt={s.name} className="h-full w-full object-cover" />
                    </div>
                    <div className="p-2">
                      <div className="font-serif text-xs font-bold text-[#1F2437]">{s.name}</div>
                      <div className="text-[10px] text-[#5B6275]">{s.period}</div>
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Active Season Summary */}
            <div className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-4 space-y-3">
              <div>
                <h2 className="font-serif text-base font-bold text-[#1F2437]">
                  {activeSeasonPlan.name} Plan {activeSeasonPlan.period}
                </h2>
                <p className="mt-1 text-xs text-[#353C52] leading-relaxed">
                  {activeSeasonPlan.overview}
                </p>
                <p className="mt-1 text-[11px] font-medium text-[#2C5A37]">
                  {activeSeasonPlan.regionalContext}
                </p>
              </div>

              <div className="rounded-xl border border-[#D8E3D5] bg-[#EFF6EE] p-2.5 text-[11px] text-[#244E31]">
                {activeSeasonPlan.historicalNote}
              </div>

              <button
                type="button"
                onClick={() => onOpenModal({ type: "season_detail", season: selectedSeason })}
                className="w-full rounded-xl bg-[#3F7046] py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                Open Full {activeSeasonPlan.name} Guide
              </button>
            </div>

            {/* Compact 12-Month Selector */}
            <div className="rounded-2xl border border-[#DFE4D8] bg-[#FAF9F4] p-3.5 space-y-2.5">
              <div className="font-serif text-sm font-bold text-[#1F2437]">
                Monthly Plan (All 12 Months)
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {payload.monthlyPlans.map((m) => (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() => onSelectMonth(m.month)}
                    className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      m.month === selectedMonth
                        ? "border-[#3F7046] bg-[#3F7046] text-white"
                        : "border-[#DFE4D8] bg-white text-[#353C52]"
                    }`}
                  >
                    {m.shortName}
                  </button>
                ))}
              </div>
              <div className="rounded-xl border border-[#E2E6DC] bg-white p-3 space-y-1.5 text-xs">
                <div className="font-bold text-[#1F2437]">
                  {activeMonthPlan.name} — {payload.location.city}
                </div>
                <p className="text-[#434B60]">{activeMonthPlan.typicalConditions}</p>
                <ul className="space-y-1 pt-1 text-[11px] text-[#2E354A]">
                  {activeMonthPlan.whatToWear.slice(0, 1).map((w, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-[#3F7046]" />
                      <span>Wear: {w}</span>
                    </li>
                  ))}
                  {activeMonthPlan.whatToCarry.slice(0, 1).map((c, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-[#3F7046]" />
                      <span>Carry: {c}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Quick Access to Checklist, Risk Guidance & Emergency Numbers */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onOpenModal({ type: "checklist" })}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#DFE4D8] bg-[#FAF9F4] py-3 text-xs font-bold text-[#24283B] cursor-pointer"
              >
                <ListChecks size={15} className="text-[#3F7046]" />
                <span>My Checklist</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenModal({ type: "risk_detail" })}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#DFE4D8] bg-[#FAF9F4] py-3 text-xs font-bold text-[#24283B] cursor-pointer"
              >
                <ShieldCheck size={15} className="text-[#3F7046]" />
                <span>Risk Guidance</span>
              </button>
            </div>

            {/* Emergency quick bar */}
            <div className="rounded-2xl border border-[#E8D2CA] bg-[#FDF5F3] p-3.5 space-y-2">
              <div className="text-xs font-bold text-[#9A2E1B]">
                India Emergency Helplines (Tap to Call)
              </div>
              <div className="flex flex-wrap gap-2">
                {payload.emergencyContacts.slice(0, 4).map((c) => (
                  <a
                    key={c.number}
                    href={`tel:${c.number}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E4C9C0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#B93822]"
                  >
                    <Phone size={12} />
                    <span>{c.number}</span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 10. Fixed Mobile Bottom Navigation (Exact 5 Approved Items) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-50 border-t border-[#DCE1D6] bg-[#FAF9F4]/95 backdrop-blur-md px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-6px_20px_-10px_rgba(35,39,58,0.12)]"
      >
        <div className="grid grid-cols-5 items-center gap-1 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => onNavigateTab?.("analytics")}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 text-[#4C5368] hover:text-[#1F2437] cursor-pointer"
          >
            <Home size={19} />
            <span className="text-[10px] font-medium">Home</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.("forecast")}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 text-[#4C5368] hover:text-[#1F2437] cursor-pointer"
          >
            <BarChart2 size={19} />
            <span className="text-[10px] font-medium">Analysis</span>
          </button>

          <button
            type="button"
            onClick={() => onMobileModeChange("live")}
            aria-current="page"
            className="flex flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#E3EFE1] px-2 py-1.5 text-[#255931] font-bold cursor-pointer"
          >
            <Leaf size={19} className="text-[#2F6A43]" />
            <span className="text-[9.5px] leading-tight whitespace-nowrap">
              Intervention Plan
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.("map")}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 text-[#4C5368] hover:text-[#1F2437] cursor-pointer"
          >
            <Layers size={19} />
            <span className="text-[10px] font-medium">Maps</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal({ type: "profile_sheet" })}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 text-[#4C5368] hover:text-[#1F2437] cursor-pointer"
          >
            <User size={19} />
            <span className="text-[10px] font-medium">Profile</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
