"use client"

import React from "react"
import { Calendar, CloudRain, Flame, Info, Leaf, Snowflake, Sun, X } from "lucide-react"
import type {
  HistoricalProvenance,
  NotableHistoricalEvent,
  SeasonalTimelineSection,
} from "@/lib/environment/historical-timeline-types"

interface EventDetailModalProps {
  event: NotableHistoricalEvent | null
  cityName: string
  provenance: HistoricalProvenance
  onClose: () => void
}

export function EventDetailModal({
  event,
  cityName,
  provenance,
  onClose,
}: EventDetailModalProps) {
  if (!event) return null

  const icon =
    event.category === "heat" ? (
      <Flame size={18} className="text-[#DE7935]" />
    ) : event.category === "rainfall" || event.category === "monsoon_peak" ? (
      <CloudRain size={18} className="text-[#518FD8]" />
    ) : event.category === "cool" ? (
      <Snowflake size={18} className="text-[#9470D9]" />
    ) : (
      <Leaf size={18} className="text-[#648B48]" />
    )

  return (
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center bg-[#28293D]/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={event.title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-[#DCDAD0] bg-[#FAF9F3] p-5 sm:p-6 text-[#28293D] shadow-xl max-h-[86vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E3D9] pb-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F1E7] border border-[#E2DFD3]">
              {icon}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-[#EFECE1] px-2 py-0.5 text-[11px] font-semibold text-[#5A5D6E]">
                  <Calendar size={11} />
                  {event.dateBadge}
                </span>
                <span className="inline-flex items-center rounded-full border border-[#D8D7CA] bg-[#F3F1E7] px-2.5 py-0.5 text-[10px] font-semibold text-[#55596B]">
                  {provenance.badgeLabel}
                </span>
              </div>
              <h3 className="mt-1.5 font-serif text-xl font-bold text-[#28293D]">
                {event.title} · {cityName}
              </h3>
              <p className="mt-1 text-xs text-[#5E6272] leading-relaxed">
                {event.supportingSummary}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#727686] hover:bg-[#ECEAE0] hover:text-[#28293D] transition-colors cursor-pointer"
            aria-label="Close event details"
          >
            <X size={18} />
          </button>
        </div>

        {/* Supporting Daily Records Table */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#28293D]">
              Supporting Daily Records ({event.supportingDays.length} days)
            </span>
            <span className="text-[11px] text-[#6E7282]">
              Highlight: <strong className="text-[#28293D]">{event.metricHighlight}</strong>
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E2DFD4] bg-white/75">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E3D9] bg-[#F3F1E7]/80 text-[11px] font-semibold text-[#5F6374]">
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2 text-right">Max (°C)</th>
                  <th className="px-3 py-2 text-right">Mean (°C)</th>
                  <th className="px-3 py-2 text-right">Min (°C)</th>
                  <th className="px-3 py-2 text-right">Rain (mm)</th>
                  <th className="px-3 py-2 text-right">RH (%)</th>
                  <th className="px-3 py-2 text-right">PM2.5</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE0]">
                {event.supportingDays.map((d) => (
                  <tr key={d.date} className="hover:bg-[#F5F3EA]/70">
                    <td className="px-3 py-2 font-mono text-[11px] font-medium text-[#28293D]">
                      {d.date}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-[#DE7935]">
                      {d.airTempMaxC !== null ? d.airTempMaxC.toFixed(1) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#3D405B]">
                      {d.airTempMeanC !== null ? d.airTempMeanC.toFixed(1) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#5E6272]">
                      {d.airTempMinC !== null ? d.airTempMinC.toFixed(1) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-[#518FD8]">
                      {d.rainfallMm !== null ? d.rainfallMm.toFixed(1) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#5E6272]">
                      {d.humidityPct !== null ? Math.round(d.humidityPct) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#4D6B5C]">
                      {d.pm25UgM3 !== null ? `${d.pm25UgM3.toFixed(1)} µg/m³` : "N/A"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#E4E1D5] bg-[#F3F1E7] px-3.5 py-2.5 text-[11px] text-[#5C6070]">
          <Info size={14} className="mt-0.5 shrink-0 text-[#4D6B5C]" />
          <div>
            {provenance.isSynthetic
              ? "Detected automatically from the 2021–2025 synthetic development weather dataset. Not a verified historical weather, flood, waterlogging, or official IMD/CPCB incident."
              : "Detected automatically from Open-Meteo ECMWF ERA5 gridded reanalysis records. Reanalysis output is not a direct station observation or verified local incident record."}
          </div>
        </div>
      </div>
    </div>
  )
}

interface SeasonDetailModalProps {
  season: SeasonalTimelineSection | null
  cityName: string
  provenance: HistoricalProvenance
  onOpenMonthlyBreakdown: () => void
  onClose: () => void
}

export function SeasonDetailModal({
  season,
  cityName,
  provenance,
  onOpenMonthlyBreakdown,
  onClose,
}: SeasonDetailModalProps) {
  if (!season) return null

  return (
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center bg-[#28293D]/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${season.title} seasonal breakdown`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-[#DCDAD0] bg-[#FAF9F3] p-5 sm:p-6 text-[#28293D] shadow-xl max-h-[86vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E3D9] pb-4">
          <div className="flex items-center gap-3">
            <img
              src={season.imageSrc}
              alt={season.imageAlt}
              className="h-14 w-20 rounded-xl object-cover border border-[#DFDDD2]"
            />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7282]">
                {season.periodLabel} · {cityName}
              </div>
              <h3 className="font-serif text-xl font-bold text-[#28293D] flex items-center gap-2">
                {season.id === "summer" && <Sun size={18} className="text-[#DE7935]" />}
                {season.id === "monsoon" && <CloudRain size={18} className="text-[#518FD8]" />}
                {season.id === "winter" && <Snowflake size={18} className="text-[#9470D9]" />}
                {season.title} Season Summary
              </h3>
              <span className="mt-1 inline-block rounded-full border border-[#D8D7CA] bg-[#F3F1E7] px-2 py-0.5 text-[10px] font-semibold text-[#55596B]">
                {provenance.badgeLabel}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#727686] hover:bg-[#ECEAE0] hover:text-[#28293D] transition-colors cursor-pointer"
            aria-label="Close season summary"
          >
            <X size={18} />
          </button>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-[#4E5263]">{season.summary}</p>
        {season.coverageNote && (
          <div className="mt-2.5 rounded-lg border border-[#DCD6EC] bg-[#F5F2FB] px-3 py-2 text-[11px] text-[#5B478A]">
            {season.coverageNote}
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {season.details.map((d) => (
            <div
              key={d.label}
              className="rounded-xl border border-[#E4E1D5] bg-white/75 px-3.5 py-2.5"
            >
              <div className="text-[11px] text-[#6E7282]">{d.label}</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-[#28293D]">{d.value}</div>
            </div>
          ))}
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-[#E4E1D5] bg-white/75">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E3D9] bg-[#F3F1E7]/80 text-[11px] font-semibold text-[#5F6374]">
                <th className="px-3 py-2">Month</th>
                <th className="px-3 py-2 text-right">{season.chartTitle}</th>
                <th className="px-3 py-2 text-right">Secondary Context</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEAE0]">
              {season.points
                .filter((p) => !p.isGap)
                .map((p) => (
                  <tr key={p.monthKey}>
                    <td className="px-3 py-2 font-medium text-[#28293D]">{p.label}</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-[#28293D]">
                      {p.value !== null ? `${p.value} ${season.chartUnit}` : "—"}
                    </td>
                    <td className="px-3 py-2 text-right text-[#5E6272]">
                      {p.secondaryValue !== null && p.secondaryValue !== undefined
                        ? `${p.secondaryLabel}: ${p.secondaryValue}`
                        : "—"}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <span className="text-[10px] text-[#7A7D8B]">
            Seasonal imagery is decorative illustration, not a photograph of the selected date.
          </span>
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenMonthlyBreakdown()
            }}
            className="shrink-0 rounded-full bg-[#4D6B5C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3F594C] transition-colors cursor-pointer"
          >
            Open Full Monthly Breakdown
          </button>
        </div>
      </div>
    </div>
  )
}
