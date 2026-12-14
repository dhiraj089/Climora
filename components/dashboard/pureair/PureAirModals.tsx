"use client"

import React from "react"
import {
  AlertCircle,
  AlertTriangle,
  Clock,
  CloudRain,
  GitCompareArrows,
  History,
  Info,
  Layers,
  LineChart as LineChartIcon,
  ListChecks,
  Map as MapIcon,
  Sparkles,
  Waves,
  Wind,
  X,
  Zap,
} from "lucide-react"
import type { AirQualityMetrics } from "@/lib/environment/types"
import {
  formatIstTimeLabel,
  getUsAqiVisuals,
  type DailyForecastSummary,
  type HealthGuidanceItem,
  type PollutantDefinition,
} from "@/lib/environment/pureair-utils"
import type { TabId } from "../dashboard"

export function PureAirSheet({
  isOpen,
  title,
  subtitle,
  onClose,
  children,
}: {
  isOpen: boolean
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
}) {
  if (!isOpen) return null
  return (
    <div
      className="fixed inset-0 z-[10030] flex items-end md:items-center justify-center bg-[#30343D]/45 backdrop-blur-xs p-0 md:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full md:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl md:rounded-2xl border border-[#E2DDD0] bg-[#FAF8F1] p-5 shadow-2xl animate-in slide-in-from-bottom-4 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#D8D2C3] md:hidden" />
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E6E1D5]">
          <div className="min-w-0">
            <h3 className="font-serif text-lg font-bold text-[#30343D] leading-snug">{title}</h3>
            {subtitle && <p className="text-xs text-[#6C757D] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-full bg-[#EFECE2] text-[#30343D] hover:bg-[#E2DDD0] cursor-pointer"
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>
        <div className="pt-4">{children}</div>
      </div>
    </div>
  )
}

export function AqiInfoContent({
  usAqi,
  locationName,
  modelTimestamp,
  spatialResolution,
  limitations,
}: {
  usAqi: number | null
  locationName: string
  modelTimestamp: string | null
  spatialResolution: string
  limitations: string[]
}) {
  const visuals = getUsAqiVisuals(usAqi)
  return (
    <div className="space-y-4 text-xs text-[#30343D]">
      <div className="rounded-xl border border-[#E2DDD0] bg-[#F5F2E9] p-3.5 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-[#30343D]">Standard: US EPA AQI (0–500)</span>
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
            style={{ backgroundColor: visuals.badgeBg, color: visuals.badgeText }}
          >
            {usAqi !== null ? `${usAqi} · ${visuals.shortLevel}` : "Unavailable"}
          </span>
        </div>
        <p className="text-[#4A4E5A] leading-relaxed">
          PureAir reports the US EPA Air Quality Index (`us_aqi`) provided by Open-Meteo. It is distinct from India&apos;s official CPCB National Air Quality Index (NAQI) and uses US EPA breakpoints.
        </p>
      </div>

      <div className="space-y-2">
        <div className="font-bold text-[#30343D]">Data Provenance & Resolution</div>
        <div className="rounded-xl border border-[#E6E1D5] bg-white/60 p-3 space-y-1.5 text-[11px]">
          <div><strong>Location:</strong> {locationName}</div>
          <div><strong>Provider:</strong> Open-Meteo Air Quality API (Copernicus CAMS)</div>
          <div><strong>Classification:</strong> MODEL_ESTIMATED (atmospheric model, not a local ground station)</div>
          <div><strong>Spatial Resolution:</strong> {spatialResolution}</div>
          <div>
            <strong>Timestamp:</strong>{" "}
            {modelTimestamp ? `${formatIstTimeLabel(modelTimestamp)} IST (${modelTimestamp})` : "Unavailable"}
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="font-bold text-[#30343D]">Important Limitations</div>
        <ul className="list-disc pl-4 space-y-1 text-[11px] text-[#4A4E5A]">
          {limitations.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export function PollutantDetailContent({
  pollutant,
  current,
  hourlyHistory,
  hourlyForecast,
  locationName,
}: {
  pollutant: PollutantDefinition
  current: AirQualityMetrics | null
  hourlyHistory: AirQualityMetrics[]
  hourlyForecast: AirQualityMetrics[]
  locationName: string
}) {
  const value = current ? current[pollutant.key] : null
  const subIndexMap = {
    pm25: current?.subIndices?.pm25 ?? null,
    pm10: current?.subIndices?.pm10 ?? null,
    nitrogenDioxide: current?.subIndices?.nitrogenDioxide ?? null,
    ozone: current?.subIndices?.ozone ?? null,
    sulphurDioxide: current?.subIndices?.sulphurDioxide ?? null,
    carbonMonoxide: current?.subIndices?.carbonMonoxide ?? null,
  }
  const subIndex = subIndexMap[pollutant.key]

  const recentVals = hourlyHistory
    .slice(-12)
    .map((p) => p[pollutant.key])
    .filter((v): v is number => typeof v === "number")
  const forecastVals = hourlyForecast
    .slice(0, 48)
    .map((p) => p[pollutant.key])
    .filter((v): v is number => typeof v === "number")

  const fcMin = forecastVals.length ? Math.min(...forecastVals) : null
  const fcMax = forecastVals.length ? Math.max(...forecastVals) : null
  const recentAvg = recentVals.length
    ? Number((recentVals.reduce((s, v) => s + v, 0) / recentVals.length).toFixed(1))
    : null

  return (
    <div className="space-y-4 text-xs text-[#30343D]">
      <div className="rounded-xl border border-[#E2DDD0] bg-[#F5F2E9] p-4 flex items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold text-[#6C757D] uppercase tracking-wider">
            Current Concentration · {locationName}
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-3xl font-bold font-mono tabular-nums text-[#30343D]">
              {value !== null && value !== undefined ? value : "Unavailable"}
            </span>
            {value !== null && value !== undefined && (
              <span className="text-xs font-semibold text-[#6C757D]">{pollutant.unit}</span>
            )}
          </div>
        </div>
        {subIndex !== null && (
          <div className="text-right">
            <div className="text-[10px] text-[#6C757D]">US AQI Sub-Index</div>
            <div
              className="mt-0.5 inline-block rounded-lg px-2.5 py-1 font-mono text-sm font-bold text-white"
              style={{ backgroundColor: getUsAqiVisuals(subIndex).color }}
            >
              {subIndex}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-[#E6E1D5] bg-white/70 p-3">
          <div className="text-[10px] text-[#6C757D]">Recent 12h Avg</div>
          <div className="text-sm font-bold font-mono text-[#30343D] mt-0.5">
            {recentAvg !== null ? `${recentAvg} ${pollutant.unit}` : "Unavailable"}
          </div>
        </div>
        <div className="rounded-xl border border-[#E6E1D5] bg-white/70 p-3">
          <div className="text-[10px] text-[#6C757D]">Next 48h Range</div>
          <div className="text-sm font-bold font-mono text-[#30343D] mt-0.5">
            {fcMin !== null && fcMax !== null ? `${fcMin}–${fcMax} ${pollutant.unit}` : "Unavailable"}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div>
          <div className="font-bold text-[#30343D] mb-0.5">What it is</div>
          <p className="text-[#4A4E5A] leading-relaxed">{pollutant.explanation}</p>
        </div>
        <div>
          <div className="font-bold text-[#30343D] mb-0.5">Environmental Context</div>
          <p className="text-[#4A4E5A] leading-relaxed">{pollutant.environmentalContext}</p>
        </div>
        <div>
          <div className="font-bold text-[#30343D] mb-0.5">General Health Information</div>
          <p className="text-[#4A4E5A] leading-relaxed">{pollutant.healthContext}</p>
        </div>
      </div>

      <div className="rounded-xl border border-[#E6E1D5] bg-[#F5F2E9] p-2.5 text-[10px] text-[#6C757D]">
        Source: Open-Meteo Air Quality API (Copernicus CAMS ~40 km grid · MODEL_ESTIMATED). Instantaneous concentrations are not compared directly against 24-hour regulatory averaging standards.
      </div>
    </div>
  )
}

export function HealthGuidanceDetailContent({ item }: { item: HealthGuidanceItem }) {
  return (
    <div className="space-y-3 text-xs text-[#30343D]">
      <div className="rounded-xl border border-[#E2DDD0] bg-[#F5F2E9] p-3.5 font-medium text-[#30343D]">
        {item.shortAdvice}
      </div>
      <div className="space-y-2">
        <div className="font-bold text-[#30343D]">Recommended Precautions</div>
        <ul className="space-y-2">
          {item.detailedPrecautions.map((p, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2 rounded-xl border border-[#EAE5D7] bg-white/70 p-2.5 text-[#4A4E5A]"
            >
              <span className="mt-1 h-1.5 w-1.5 rounded-full bg-[#788B70] shrink-0" />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-[11px] text-[#6C757D] leading-relaxed border-t border-[#E6E1D5] pt-2.5">
        {item.disclaimer}
      </p>
    </div>
  )
}

export function DayForecastDetailContent({ day }: { day: DailyForecastSummary }) {
  const v = getUsAqiVisuals(day.avgAqi)
  return (
    <div className="space-y-3 text-xs">
      <div className="rounded-xl border border-[#E2DDD0] bg-[#F5F2E9] p-3 flex items-center justify-between">
        <div>
          <div className="font-bold text-[#30343D]">
            {day.dayLabel} · {day.dateLabel}
          </div>
          <div className="text-[11px] text-[#6C757D]">
            Range: {day.minAqi ?? "—"}–{day.peakAqi ?? "—"} US AQI · Avg PM2.5: {day.avgPm25 ?? "—"} μg/m³
          </div>
        </div>
        <span
          className="rounded-full px-2.5 py-1 text-[11px] font-bold"
          style={{ backgroundColor: v.badgeBg, color: v.badgeText }}
        >
          Avg {day.avgAqi ?? "—"}
        </span>
      </div>

      <div className="space-y-1.5 max-h-[52vh] overflow-y-auto pr-1">
        {day.points.map((pt) => {
          const pv = getUsAqiVisuals(pt.usAqi)
          return (
            <div
              key={pt.time}
              className="flex items-center justify-between rounded-xl border border-[#EAE5D7] bg-white/80 px-3 py-2"
            >
              <span className="font-mono font-semibold text-[#30343D] w-20">
                {formatIstTimeLabel(pt.time)}
              </span>
              <span className="text-[11px] text-[#6C757D]">
                PM2.5: <strong className="text-[#30343D]">{pt.pm25 ?? "—"}</strong> · PM10:{" "}
                <strong className="text-[#30343D]">{pt.pm10 ?? "—"}</strong>
              </span>
              <span
                className="rounded-full px-2 py-0.5 font-mono text-[11px] font-bold"
                style={{ backgroundColor: pv.bgTint, color: pv.color }}
              >
                {pt.usAqi ?? "—"}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const MOBILE_NAV_SECTIONS: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
  { id: "analytics", label: "Heat Pulse", icon: <LineChartIcon size={16} /> },
  { id: "forecast", label: "Safe Hours", icon: <Clock size={16} /> },
  { id: "historical", label: "Climate Echo", icon: <History size={16} /> },
  { id: "map", label: "Heat Map", icon: <MapIcon size={16} /> },
  { id: "air_quality", label: "PureAir", icon: <Wind size={16} /> },
  { id: "rainfall", label: "Rainfall", icon: <CloudRain size={16} /> },
  { id: "waterlogging", label: "DrainSafe", icon: <Waves size={16} /> },
  { id: "hotspots", label: "Risk Horizon", icon: <AlertCircle size={16} /> },
  { id: "plan", label: "Intervention Plan", icon: <ListChecks size={16} /> },
]

export function MobileMoreMenuContent({
  onSelectTab,
  onOpenSidebar,
}: {
  onSelectTab?: (tab: TabId) => void
  onOpenSidebar?: () => void
}) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {MOBILE_NAV_SECTIONS.map((sec) => {
          const isCurrent = sec.id === "air_quality"
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => onSelectTab?.(sec.id)}
              className={`min-h-[44px] flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                isCurrent
                  ? "border-[#788B70] bg-[#788B70] text-white"
                  : "border-[#E2DDD0] bg-[#F5F2E9] text-[#30343D] hover:bg-[#EAE5D7]"
              }`}
            >
              <span className={isCurrent ? "text-white" : "text-[#788B70]"}>{sec.icon}</span>
              <span className="truncate">{sec.label}</span>
            </button>
          )
        })}
      </div>

      {onOpenSidebar && (
        <button
          type="button"
          onClick={onOpenSidebar}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-[#D8D2C3] bg-white/80 text-xs font-semibold text-[#30343D] hover:bg-[#EFECE2] cursor-pointer"
        >
          <Zap size={14} className="text-[#E07A5F]" />
          <span>Open Full Climora Drawer</span>
        </button>
      )}
    </div>
  )
}

export function AdvisoryModalContent({
  locationName,
  usAqi,
  isOffline,
  lastUpdatedLabel,
}: {
  locationName: string
  usAqi: number | null
  isOffline: boolean
  lastUpdatedLabel: string | null
}) {
  const visuals = getUsAqiVisuals(usAqi)
  return (
    <div className="space-y-3 text-xs text-[#30343D]">
      <div className="rounded-xl border border-[#D6A695] bg-[#F8ECE7] p-3.5 flex items-start gap-2.5">
        <AlertTriangle size={16} className="text-[#B77963] shrink-0 mt-0.5" />
        <div>
          <div className="font-bold text-[#7F3E2A] uppercase tracking-wide text-[11px]">
            Application-Generated Advisory · {locationName}
          </div>
          <p className="mt-1 text-[#4A4E5A] leading-relaxed">
            {usAqi !== null
              ? `Current model-estimated US AQI is ${usAqi} (${visuals.level}). ${visuals.summary}`
              : "Live air quality advisory is currently unavailable."}
          </p>
        </div>
      </div>
      {isOffline && (
        <div className="rounded-xl border border-[#E6CFA3] bg-[#FBF2DC] p-3 text-[#8E6319]">
          Offline mode detected — showing last cached data ({lastUpdatedLabel ?? "timestamp unavailable"}).
        </div>
      )}
      <p className="text-[11px] text-[#6C757D] leading-relaxed">
        This advisory is generated by Climora from Open-Meteo Copernicus CAMS model estimates and is NOT an official CPCB, SAFAR, or IMD government warning. Official emergency warnings always take priority.
      </p>
    </div>
  )
}
