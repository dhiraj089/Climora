"use client"

import React, { useMemo, useState } from "react"
import {
  CloudDrizzle,
  CloudRain,
  CloudSun,
  X,
  Zap,
} from "lucide-react"
import type {
  RainfallForecastDay,
  RainfallIntensity,
  RainfallMapPoint,
  RainfallOverviewPayload,
  RainfallRecommendation,
} from "@/lib/environment/rainfall"
import { RainFlowMap } from "./RainFlowMap"
import type { RainFlowUserLocation } from "./RainFlowMapImpl"

export function WeatherGlyph({
  intensity,
  size = 20,
}: {
  intensity: RainfallIntensity
  size?: number
}) {
  switch (intensity) {
    case "Extreme":
    case "Very Heavy":
      return <Zap size={size} className="text-[#4249BA]" />
    case "Heavy":
      return <CloudRain size={size} className="text-[#3269D4]" />
    case "Moderate":
      return <CloudRain size={size} className="text-[#4CA6E5]" />
    case "Light":
      return <CloudDrizzle size={size} className="text-[#38BDF8]" />
    default:
      return <CloudSun size={size} className="text-[#D97706]" />
  }
}

export function IntensityBadge({ intensity }: { intensity: RainfallIntensity }) {
  const styles: Record<RainfallIntensity, string> = {
    "No Rain": "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]",
    Light: "bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]",
    Moderate: "bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]",
    Heavy: "bg-[#C7D2FE] text-[#3730A3] border-[#A5B4FC]",
    "Very Heavy": "bg-[#EDE9FE] text-[#6D28D9] border-[#DDD6FE]",
    Extreme: "bg-[#FAE8FF] text-[#86198F] border-[#F5D0FE]",
    Unavailable: "bg-[#F1F5F9] text-[#64748B] border-[#CBD5E1]",
  }
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${styles[intensity]}`}
    >
      {intensity}
    </span>
  )
}

export function ModalShell({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = "max-w-2xl",
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  maxWidth?: string
  children: React.ReactNode
}) {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-[10020] flex items-center justify-center bg-[#1E2235]/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className={`relative w-full ${maxWidth} max-h-[88vh] overflow-y-auto rounded-2xl border border-[#84A59D]/30 bg-[#FAF9F3] p-5 shadow-2xl text-[#3D405B]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#84A59D]/20 pb-3 mb-4">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#3D405B]">{title}</h3>
            {subtitle && <p className="text-xs text-[#5C627A] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#84A59D]/25 bg-white text-[#5C627A] hover:bg-[#F2E9E4] cursor-pointer"
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function CompareLocationsModal({
  open,
  onClose,
  livePayload = null,
  archive = null,
  locationName = "My Current Location",
}: {
  open: boolean
  onClose: () => void
  points?: RainfallMapPoint[]
  livePayload?: RainfallOverviewPayload | null
  archive?: RainfallOverviewPayload["archive5Year"] | null
  locationName?: string
}) {
  const years = archive?.years ?? []
  const [yearA, setYearA] = useState<number>(years[0]?.year ?? 2021)
  const [yearB, setYearB] = useState<number>(years[years.length - 1]?.year ?? 2025)

  const recA = useMemo(
    () => years.find((y) => y.year === yearA) ?? years[0],
    [years, yearA]
  )
  const recB = useMemo(
    () => years.find((y) => y.year === yearB) ?? years[years.length - 1] ?? years[0],
    [years, yearB]
  )

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Compare Rainfall Periods & Monsoon Years"
      subtitle="Compare your current location's recent periods or inspect 5-year monsoon archive years"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Live Location Period Comparison */}
        <div className="rounded-xl border border-[#84A59D]/25 bg-white p-4">
          <div className="text-xs font-bold text-[#3D405B] mb-2">
            Current Location · {locationName} (Recent Periods)
          </div>
          {!livePayload ? (
            <p className="text-xs text-[#5C627A]">
              Enable My Location to compare current and preceding 7-day rainfall at your coordinates.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-lg bg-[#F4F1DE]/60 p-2.5">
                <div className="text-[#5C627A]">Today So Far</div>
                <div className="font-mono text-base font-bold text-[#1D4ED8] mt-0.5">
                  {livePayload.kpis.todayAccumMm !== null
                    ? `${livePayload.kpis.todayAccumMm} mm`
                    : "N/A"}
                </div>
              </div>
              <div className="rounded-lg bg-[#F4F1DE]/60 p-2.5">
                <div className="text-[#5C627A]">Preceding 7 Days</div>
                <div className="font-mono text-base font-bold text-[#2F5B48] mt-0.5">
                  {livePayload.kpis.weeklyAvgMm !== null
                    ? `${livePayload.kpis.weeklyAvgMm} mm`
                    : "N/A"}
                </div>
              </div>
              <div className="rounded-lg bg-[#F4F1DE]/60 p-2.5">
                <div className="text-[#5C627A]">Previous 7 Days</div>
                <div className="font-mono text-base font-bold text-[#3D405B] mt-0.5">
                  {livePayload.kpis.prevWeeklyAvgMm !== null
                    ? `${livePayload.kpis.prevWeeklyAvgMm} mm`
                    : "N/A"}
                </div>
              </div>
              <div className="rounded-lg bg-[#F4F1DE]/60 p-2.5">
                <div className="text-[#5C627A]">5-Day Forecast Total</div>
                <div className="font-mono text-base font-bold text-[#1D4ED8] mt-0.5">
                  {livePayload.forecast5d.length > 0
                    ? `${Math.round(
                        livePayload.forecast5d.reduce((s, d) => s + (d.totalMm ?? 0), 0) * 10
                      ) / 10} mm`
                    : "N/A"}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Historical Monsoon Year Comparison */}
        <div className="rounded-xl border border-[#84A59D]/25 bg-white p-4 space-y-3">
          <div className="text-xs font-bold text-[#3D405B]">
            5-Year Monsoon Archive Comparison · {archive?.matchedScopeLabel ?? "Archive"}
          </div>
          {years.length === 0 ? (
            <p className="text-xs text-[#5C627A]">
              No historical archive years available for comparison.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5C627A] mb-1">
                    Year A
                  </label>
                  <select
                    value={recA?.year ?? 2021}
                    onChange={(e) => setYearA(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#84A59D]/30 bg-[#FAF9F3] px-3 py-2 text-xs font-semibold text-[#3D405B]"
                  >
                    {years.map((y) => (
                      <option key={y.year} value={y.year}>
                        {y.year}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5C627A] mb-1">
                    Year B
                  </label>
                  <select
                    value={recB?.year ?? 2025}
                    onChange={(e) => setYearB(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#84A59D]/30 bg-[#FAF9F3] px-3 py-2 text-xs font-semibold text-[#3D405B]"
                  >
                    {years.map((y) => (
                      <option key={y.year} value={y.year}>
                        {y.year}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {recA && recB && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[recA, recB].map((yr, idx) => (
                    <div
                      key={`${yr.year}-${idx}`}
                      className="rounded-xl border border-[#84A59D]/20 bg-[#FAF9F3] p-3 space-y-2 text-xs"
                    >
                      <div className="font-serif font-bold text-sm text-[#3D405B]">
                        Monsoon {yr.year}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <div className="text-[#5C627A]">Jun–Sep Total</div>
                          <div className="font-mono font-bold text-[#2F5B48]">
                            {yr.monsoonMm !== null ? `${yr.monsoonMm} mm` : "N/A"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#5C627A]">Annual Total</div>
                          <div className="font-mono font-bold text-[#3D405B]">
                            {yr.annualMm !== null ? `${yr.annualMm} mm` : "N/A"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#5C627A]">Wettest Month</div>
                          <div className="font-mono font-bold text-[#1D4ED8]">
                            {yr.peakMonth} ({yr.peakMonthMm ?? "N/A"} mm)
                          </div>
                        </div>
                        <div>
                          <div className="text-[#5C627A]">Rainy Days</div>
                          <div className="font-mono font-bold text-[#3D405B]">
                            {yr.rainyDaysCount ?? "N/A"}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </ModalShell>
  )
}

export function ForecastDetailModal({
  open,
  onClose,
  forecast7d,
  scopeLabel,
}: {
  open: boolean
  onClose: () => void
  forecast7d: RainfallForecastDay[]
  scopeLabel: string
}) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="7-Day Rainfall Forecast Details"
      subtitle={`${scopeLabel} · Open-Meteo daily precipitation forecast, probability & temperature`}
    >
      {forecast7d.length === 0 ? (
        <p className="text-sm text-[#5C627A]">Forecast data unavailable for this location.</p>
      ) : (
        <div className="space-y-2.5">
          {forecast7d.map((day) => (
            <div
              key={day.date}
              className="flex items-center justify-between rounded-xl border border-[#84A59D]/20 bg-white px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EBF3FC]">
                  <WeatherGlyph intensity={day.intensity} size={20} />
                </div>
                <div>
                  <div className="font-semibold text-sm text-[#3D405B]">
                    {day.dayLabel} · {day.dateLabel}
                  </div>
                  <div className="text-xs text-[#5C627A]">
                    Prob: {day.maxProbPct !== null ? `${day.maxProbPct}%` : "N/A"}
                    {day.tempMinC !== null && day.tempMaxC !== null
                      ? ` · ${day.tempMinC}°–${day.tempMaxC}°C`
                      : ""}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-sm font-bold text-[#1D4ED8]">
                  {day.totalMm !== null ? `${day.totalMm} mm` : "N/A"}
                </span>
                <IntensityBadge intensity={day.intensity} />
              </div>
            </div>
          ))}
        </div>
      )}
    </ModalShell>
  )
}

export function FloodWatchModal({
  open,
  onClose,
  payload,
  onSelectCityName,
}: {
  open: boolean
  onClose: () => void
  payload: RainfallOverviewPayload | null
  onSelectCityName?: (name: string) => void
}) {
  const floodWatch = payload?.kpis.floodWatch ?? {
    level: "Not Assessed" as const,
    isOfficialWarning: false as const,
    label: "Not assessed · No river-gauge feed",
    districtsUnderWatch: 0,
    affectedRegions: [],
  }
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={`Flood Watch · ${floodWatch.level}`}
      subtitle={floodWatch.label}
    >
      <div className="space-y-3">
        <div className="rounded-xl border border-[#E07A5F]/30 bg-[#BE755D]/10 p-3.5 text-xs text-[#3D405B]">
          <strong className="text-[#A83B2A]">Important Attribution:</strong> Climora&apos;s
          caution status reflects Open-Meteo rainfall estimates only (today &ge; 15 mm or rate &ge;
          5 mm/h). Official IMD &amp; Central Water Commission (CWC) flood warnings always take
          priority.
        </div>
        {floodWatch.affectedRegions.length === 0 ? (
          <div className="rounded-xl border border-[#84A59D]/25 bg-white p-6 text-center text-sm text-[#5C627A]">
            {payload
              ? `No heavy-rain caution thresholds breached at ${payload.scopeLabel}. River-gauge flood feed is not connected.`
              : "Enable My Location to assess local rainfall caution thresholds."}
          </div>
        ) : (
          <div className="space-y-2">
            {floodWatch.affectedRegions.map((r) => (
              <div
                key={`${r.name}-${r.state}`}
                className="flex items-center justify-between rounded-xl border border-[#84A59D]/25 bg-white px-4 py-3"
              >
                <div>
                  <div className="font-semibold text-sm text-[#3D405B]">{r.name}</div>
                  <div className="text-xs text-[#5C627A]">{r.state}</div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="font-mono text-xs font-bold text-[#1D4ED8]">
                      {r.todayAccumMm} mm today
                    </div>
                    <div className="text-[11px] text-[#5C627A]">{r.currentMmH} mm/h live</div>
                  </div>
                  {onSelectCityName && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCityName(r.name)
                        onClose()
                      }}
                      className="rounded-lg bg-[#5B7A67] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                    >
                      Inspect
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  )
}

export function ArchiveDetailModal({
  open,
  onClose,
  archive,
  focusedYear = null,
}: {
  open: boolean
  onClose: () => void
  archive: RainfallOverviewPayload["archive5Year"] | null
  focusedYear?: number | null
}) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="5-Year Monsoon Archive (2021–2025)"
      subtitle={archive?.matchedScopeLabel ?? "Select State & City in the Archive card"}
      maxWidth="max-w-4xl"
    >
      {!archive || archive.years.length === 0 ? (
        <p className="text-sm text-[#5C627A]">
          No historical archive records available for this selection.
        </p>
      ) : (
        <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-[#84A59D]/25 bg-white p-3.5">
            <div className="text-xs text-[#5C627A]">5-Year Monsoon Avg (Jun–Sep)</div>
            <div className="font-mono text-xl font-bold text-[#2F5B48] mt-1">
              {archive.fiveYearAvgMonsoonMm !== null
                ? `${archive.fiveYearAvgMonsoonMm.toLocaleString("en-IN")} mm`
                : "N/A"}
            </div>
          </div>
          <div className="rounded-xl border border-[#84A59D]/25 bg-white p-3.5">
            <div className="text-xs text-[#5C627A]">5-Year Annual Avg</div>
            <div className="font-mono text-xl font-bold text-[#1D4ED8] mt-1">
              {archive.fiveYearAvgAnnualMm !== null
                ? `${archive.fiveYearAvgAnnualMm.toLocaleString("en-IN")} mm`
                : "N/A"}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#84A59D]/25 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#84A59D]/20 bg-[#F4F1DE]/60 text-[#5C627A]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Year</th>
                <th className="px-3 py-2.5 font-semibold">Jun</th>
                <th className="px-3 py-2.5 font-semibold">Jul</th>
                <th className="px-3 py-2.5 font-semibold">Aug</th>
                <th className="px-3 py-2.5 font-semibold">Sep</th>
                <th className="px-3 py-2.5 font-semibold">Monsoon</th>
                <th className="px-3 py-2.5 font-semibold">Annual</th>
                <th className="px-3 py-2.5 font-semibold">Rainy Days</th>
                <th className="px-3 py-2.5 font-semibold">Peak Day</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#84A59D]/15">
              {archive.years.map((y) => {
                const isFocused = focusedYear === y.year
                return (
                  <tr
                    key={y.year}
                    className={isFocused ? "bg-[#E5EFE7]/50" : "hover:bg-[#FAF9F3]"}
                  >
                    <td className="px-3 py-2.5 font-bold text-[#3D405B]">{y.year}</td>
                    <td className="px-3 py-2.5 font-mono">{y.junMm ?? "N/A"}</td>
                    <td className="px-3 py-2.5 font-mono">{y.julMm ?? "N/A"}</td>
                    <td className="px-3 py-2.5 font-mono">{y.augMm ?? "N/A"}</td>
                    <td className="px-3 py-2.5 font-mono">{y.sepMm ?? "N/A"}</td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-[#2F5B48]">
                      {y.monsoonMm !== null ? `${y.monsoonMm.toLocaleString("en-IN")} mm` : "N/A"}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[#3D405B]">
                      {y.annualMm !== null ? `${y.annualMm.toLocaleString("en-IN")} mm` : "N/A"}
                    </td>
                    <td className="px-3 py-2.5 font-mono">
                      {y.rainyDaysCount !== null ? y.rainyDaysCount : "N/A"}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-[#5C627A]">
                      {y.heaviestDayDate ? `${y.heaviestDayDate} (${y.heaviestDayMm} mm)` : "N/A"}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <p className="text-[11px] text-[#5C627A] bg-[#F2E9E4]/70 rounded-lg px-3 py-2">
          <strong>Source Provenance ({archive.isSynthetic ? "Synthetic Archive" : "Reanalysis"}):</strong>{" "}
          {archive.note}
        </p>
      </div>
      )}
    </ModalShell>
  )
}

export function RecommendationDetailModal({
  item,
  onClose,
}: {
  item: RainfallRecommendation | null
  onClose: () => void
}) {
  if (!item) return null
  return (
    <ModalShell
      open={Boolean(item)}
      onClose={onClose}
      title={item.title}
      subtitle="Live rainfall & forecast guidance"
    >
      <div className="space-y-4">
        <p className="text-sm text-[#3D405B] leading-relaxed">{item.summary}</p>
        <div className="rounded-xl border border-[#84A59D]/25 bg-white p-4 space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[#5C627A]">
            Recommended Actions
          </div>
          <ul className="space-y-2 text-xs text-[#3D405B]">
            {item.actionSteps.map((step, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-[#5B7A67] shrink-0" />
                <span>{step}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </ModalShell>
  )
}

export function FullscreenMapModal({
  open,
  onClose,
  payload,
  selectedPointId,
  userLocation = null,
  onSelectPoint,
}: {
  open: boolean
  onClose: () => void
  payload: RainfallOverviewPayload | null
  selectedPointId: string | null
  userLocation?: RainFlowUserLocation | null
  onSelectPoint?: (pt: RainfallMapPoint) => void
}) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={`Live Rainfall Map · ${userLocation?.label ?? payload?.scopeLabel ?? "My Location"}`}
      subtitle={payload ? `Updated ${payload.lastUpdatedIst} · Open-Meteo` : "Local rainfall map"}
      maxWidth="max-w-5xl"
    >
      <RainFlowMap
        points={payload?.mapPoints ?? []}
        scope="locality"
        selectedLocationId={selectedPointId}
        userLocation={userLocation}
        onSelectPoint={(pt) => {
          onSelectPoint?.(pt)
          onClose()
        }}
        heightClass="h-[70vh]"
      />
    </ModalShell>
  )
}
