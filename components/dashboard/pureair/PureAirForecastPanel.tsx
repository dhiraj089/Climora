"use client"

import React, { useMemo, useState } from "react"
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  CloudSun,
  Moon,
  Sun,
  Sunrise,
  Sunset,
  Wind,
} from "lucide-react"
import type { AirQualityMetrics } from "@/lib/environment/types"
import {
  findLowestPollutionWindow,
  formatIstTimeLabel,
  getUsAqiVisuals,
  groupForecastByDay,
  type DailyForecastSummary,
} from "@/lib/environment/pureair-utils"
import { PureAirTrendChart } from "./PureAirTrendChart"

interface Props {
  hourlyHistory: AirQualityMetrics[]
  hourlyForecast: AirQualityMetrics[]
  current: AirQualityMetrics | null
  locationName: string
  mode: "compact-cards" | "full"
  onOpenSafeHours?: () => void
  onSelectDayDetail?: (day: DailyForecastSummary) => void
}

function getTimeOfDaySegments(points: AirQualityMetrics[]) {
  const first24 = points.slice(0, 24)
  const buckets = [
    { label: "Morning", icon: <Sunrise size={15} className="text-[#DF8D39]" />, hours: [6, 7, 8, 9, 10, 11] },
    { label: "Afternoon", icon: <Sun size={15} className="text-[#D1AC43]" />, hours: [12, 13, 14, 15, 16] },
    { label: "Evening", icon: <Sunset size={15} className="text-[#C75045]" />, hours: [17, 18, 19, 20] },
    { label: "Night", icon: <Moon size={15} className="text-[#35394D]" />, hours: [21, 22, 23, 0, 1, 2, 3, 4, 5] },
  ]

  return buckets.map((b) => {
    const matched = first24.filter((p) => {
      const hr = Number(p.time.slice(11, 13))
      return b.hours.includes(hr) && p.usAqi !== null
    })
    const avg = matched.length
      ? Math.round(matched.reduce((s, p) => s + (p.usAqi ?? 0), 0) / matched.length)
      : null
    return {
      label: b.label,
      icon: b.icon,
      avgAqi: avg,
      visuals: getUsAqiVisuals(avg),
    }
  })
}

function DayWeatherIcon({ avgAqi }: { avgAqi: number | null }) {
  if (avgAqi === null) return <Cloud size={20} className="text-[#62685F]" />
  if (avgAqi <= 50) return <Sun size={20} className="text-[#D4AA36]" />
  if (avgAqi <= 100) return <CloudSun size={20} className="text-[#D4AA36]" />
  return <Cloud size={20} className="text-[#73786F]" />
}

export function PureAirForecastPanel({
  hourlyHistory,
  hourlyForecast,
  current,
  locationName,
  mode,
  onOpenSafeHours,
  onSelectDayDetail,
}: Props) {
  const dailySummaries = useMemo(() => groupForecastByDay(hourlyForecast), [hourlyForecast])
  const [expandedDayKey, setExpandedDayKey] = useState<string | null>(null)

  const next48 = useMemo(() => hourlyForecast.slice(0, 48), [hourlyForecast])
  const lowestWindow = useMemo(() => findLowestPollutionWindow(next48, 3), [next48])
  const peakPoint = useMemo(() => {
    let best: AirQualityMetrics | null = null
    for (const p of next48) {
      if (p.usAqi !== null && (!best || p.usAqi > (best.usAqi ?? -1))) {
        best = p
      }
    }
    return best
  }, [next48])

  const segments = useMemo(() => getTimeOfDaySegments(next48), [next48])

  if (mode === "compact-cards") {
    if (dailySummaries.length === 0) {
      return (
        <div className="py-6 text-center text-xs text-[#6C757D]">
          Forecast data is currently unavailable for {locationName}.
        </div>
      )
    }

    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
        {dailySummaries.slice(0, 5).map((day) => {
          const displayAqi = day.dayLabel === "Today" && current?.usAqi !== null && current?.usAqi !== undefined
            ? current.usAqi
            : day.avgAqi
          const v = getUsAqiVisuals(displayAqi)
          return (
            <button
              key={day.dateKey}
              type="button"
              onClick={() => onSelectDayDetail?.(day)}
              title={`${day.dayLabel} (${day.dateLabel}): ${displayAqi ?? "—"} US AQI · ${v.level}`}
              className="rounded-xl border border-[#DDDCD1] bg-[#F4F1E8] hover:bg-[#EAE6D9] px-2 py-2.5 text-center transition-colors cursor-pointer flex flex-col items-center justify-between gap-1"
            >
              <div className="flex flex-col items-center">
                <span className="text-xs font-bold text-[#292D36]">{day.dayLabel}</span>
                <span className="text-[10px] text-[#62685F]">{day.dateLabel}</span>
              </div>
              <div className="my-0.5">
                <DayWeatherIcon avgAqi={displayAqi} />
              </div>
              <span className="text-base font-bold font-mono tabular-nums leading-none" style={{ color: v.color }}>
                {displayAqi !== null ? displayAqi : "—"}
              </span>
              <span
                className="text-[10px] font-semibold leading-tight text-center min-h-[24px] flex items-center justify-center"
                style={{ color: v.color }}
              >
                {v.shortLevel}
              </span>
            </button>
          )
        })}
      </div>
    )
  }

  // Full 48-Hour Planning View (Mobile Forecast Tab & Full Forecast Drawer/Modal)
  return (
    <div className="space-y-4">
      {/* Header & Outlook */}
      <div className="rounded-2xl border border-[#E2DDD0] bg-[#FAF8F1] p-4 shadow-[0_2px_10px_rgba(48,52,61,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Wind size={16} className="text-[#788B70]" />
              <h2 className="font-serif text-lg font-bold text-[#30343D]">Next 48 Hours</h2>
            </div>
            <p className="text-xs text-[#6C757D] mt-0.5">
              Model-based US EPA AQI outlook for {locationName} (Copernicus CAMS · FORECAST)
            </p>
          </div>
          {onOpenSafeHours && (
            <button
              type="button"
              onClick={onOpenSafeHours}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#788B70] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Clock size={14} />
              <span>View Safe Hours</span>
              <ArrowRight size={13} />
            </button>
          )}
        </div>

        {/* Lower-Pollution vs Peak Pollution Summary */}
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-[#C8D6C3] bg-[#EEF3EC] p-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#4D6B48]">
              Relatively Lower-Pollution Window
            </div>
            {lowestWindow ? (
              <>
                <div className="mt-1 text-sm font-bold text-[#30343D]">
                  {lowestWindow.startLabel} – {lowestWindow.endLabel}
                </div>
                <div className="text-xs text-[#4D6B48] mt-0.5">
                  Forecast avg ~{lowestWindow.avgAqi} US AQI ({getUsAqiVisuals(lowestWindow.avgAqi).shortLevel})
                </div>
              </>
            ) : (
              <div className="mt-1 text-xs text-[#6C757D]">Forecast window unavailable.</div>
            )}
          </div>

          <div className="rounded-xl border border-[#E8C5C1] bg-[#FBECEB] p-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#A93F35]">
              Peak Forecast Pollution (48h)
            </div>
            {peakPoint ? (
              <>
                <div className="mt-1 text-sm font-bold text-[#30343D]">
                  {peakPoint.usAqi} US AQI · {getUsAqiVisuals(peakPoint.usAqi).shortLevel}
                </div>
                <div className="text-xs text-[#A93F35] mt-0.5">
                  Expected around {formatIstTimeLabel(peakPoint.time)} IST ({peakPoint.time.slice(0, 10)})
                </div>
              </>
            ) : (
              <div className="mt-1 text-xs text-[#6C757D]">Peak forecast unavailable.</div>
            )}
          </div>
        </div>

        <p className="mt-2.5 text-[11px] text-[#6C757D]">
          Note: Lower-pollution periods do not guarantee complete outdoor safety; heat, rainfall, and wind hazards are evaluated in Safe Hours.
        </p>
      </div>

      {/* Combined History + 48h Forecast Chart */}
      <PureAirTrendChart
        title="Current & Upcoming 48-Hour AQI Trend"
        historyPoints={hourlyHistory}
        forecastPoints={next48}
        current={current}
        includeForecastSegment={true}
        showMetricSelector={true}
        height={190}
      />

      {/* Morning / Afternoon / Evening / Night Summary */}
      <div className="rounded-2xl border border-[#E2DDD0] bg-[#FAF8F1] p-4 shadow-[0_2px_10px_rgba(48,52,61,0.04)]">
        <h3 className="font-serif text-sm font-bold text-[#30343D] mb-2.5">
          24-Hour Time-of-Day Outlook
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {segments.map((seg) => (
            <div
              key={seg.label}
              className="rounded-xl border border-[#E6E1D5] bg-[#F5F2E9] p-3 flex flex-col gap-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#30343D]">{seg.label}</span>
                {seg.icon}
              </div>
              <div className="text-lg font-bold font-mono tabular-nums" style={{ color: seg.visuals.color }}>
                {seg.avgAqi !== null ? seg.avgAqi : "—"}
              </div>
              <div className="text-[11px] font-medium" style={{ color: seg.visuals.color }}>
                {seg.visuals.shortLevel}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Daily Forecast Cards with Expandable Hourly Records */}
      <div className="space-y-2.5">
        <h3 className="font-serif text-sm font-bold text-[#30343D] px-1">
          Daily Forecast & Hourly Breakdown
        </h3>
        {dailySummaries.map((day) => {
          const isExpanded = expandedDayKey === day.dateKey
          const v = getUsAqiVisuals(day.avgAqi)
          return (
            <div
              key={day.dateKey}
              className="rounded-2xl border border-[#E2DDD0] bg-[#FAF8F1] overflow-hidden shadow-[0_2px_8px_rgba(48,52,61,0.03)]"
            >
              <button
                type="button"
                onClick={() => setExpandedDayKey(isExpanded ? null : day.dateKey)}
                className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F5F2E9]/70 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <DayWeatherIcon avgAqi={day.avgAqi} />
                  <div>
                    <div className="text-sm font-bold text-[#30343D]">
                      {day.dayLabel} <span className="font-normal text-[#6C757D]">· {day.dateLabel}</span>
                    </div>
                    <div className="text-[11px] text-[#6C757D]">
                      Range: {day.minAqi ?? "—"}–{day.peakAqi ?? "—"} US AQI · Avg PM2.5: {day.avgPm25 ?? "—"} μg/m³
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="text-right">
                    <div className="text-sm font-bold font-mono" style={{ color: v.color }}>
                      {day.avgAqi ?? "—"}
                    </div>
                    <div className="text-[10px] font-semibold" style={{ color: v.color }}>
                      {v.shortLevel}
                    </div>
                  </div>
                  {isExpanded ? <ChevronUp size={16} className="text-[#6C757D]" /> : <ChevronDown size={16} className="text-[#6C757D]" />}
                </div>
              </button>

              {isExpanded && (
                <div className="border-t border-[#E6E1D5] bg-[#F5F2E9]/60 p-3 space-y-1.5 max-h-72 overflow-y-auto">
                  {day.points.map((pt) => {
                    const pv = getUsAqiVisuals(pt.usAqi)
                    return (
                      <div
                        key={pt.time}
                        className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-lg bg-[#FAF8F1] border border-[#EAE5D7]"
                      >
                        <span className="font-mono font-semibold text-[#30343D] w-20">
                          {formatIstTimeLabel(pt.time)}
                        </span>
                        <span className="text-[#6C757D] text-[11px]">
                          PM2.5: <strong className="text-[#30343D]">{pt.pm25 ?? "—"}</strong> · PM10:{" "}
                          <strong className="text-[#30343D]">{pt.pm10 ?? "—"}</strong>
                        </span>
                        <span
                          className="font-mono font-bold px-2 py-0.5 rounded-full text-[11px]"
                          style={{ backgroundColor: pv.bgTint, color: pv.color }}
                        >
                          {pt.usAqi ?? "—"} AQI
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
