"use client"

import React, { useMemo, useState } from "react"
import {
  X,
  MapPin,
  Crosshair,
  Search,
  Bell,
  AlertTriangle,
  Calendar,
  TrendingUp,
  ShieldCheck,
  Info,
} from "lucide-react"
import { getAllIndiaLocations } from "@/lib/environment/india-registry"
import { formatLocationAccuracy } from "@/lib/environment/geolocation-client"
import type {
  HistoricalSourceMode,
  RecommendedActionGroup,
  RiskHorizonPayload,
  RiskHotspotPoint,
  RiskSeason,
  SevenDayOutlookItem,
} from "@/lib/environment/risk-horizon-types"
import {
  HazardIcon,
  MONTHS_LIST,
  SeasonIcon,
  formatIstTimestamp,
  severityBadgeClass,
  severityLabel,
} from "./RiskHorizonShared"

export type RiskHorizonModalState =
  | null
  | { type: "hotspot"; hotspot: RiskHotspotPoint }
  | { type: "all_risks" }
  | { type: "my_location" }
  | { type: "day_outlook"; day: SevenDayOutlookItem }
  | { type: "historical"; initialTab?: "trend" | "merged" | "months" }
  | { type: "alerts"; window: "48h" | "7d" | "notifications" }
  | { type: "actions"; groupId?: RecommendedActionGroup["id"] }
  | { type: "kpi_detail"; kpiId: string }
  | { type: "mobile_filters" }
  | { type: "location_search" }

interface RiskHorizonModalsProps {
  modal: RiskHorizonModalState
  payload: RiskHorizonPayload
  selectedSeason: RiskSeason
  selectedMonth: number
  historicalSource: HistoricalSourceMode
  onClose: () => void
  onFocusHotspot: (hotspot: RiskHotspotPoint) => void
  onSelectLocation: (loc: {
    latitude: number
    longitude: number
    displayName: string
    city: string
    state: string
  }) => void
  onRequestDeviceLocation: () => void
  onChangeSeason: (s: RiskSeason) => void
  onChangeMonth: (m: number) => void
  onChangeHistoricalSource: (src: HistoricalSourceMode) => void
}

export function RiskHorizonModals({
  modal,
  payload,
  selectedSeason,
  selectedMonth,
  historicalSource,
  onClose,
  onFocusHotspot,
  onSelectLocation,
  onRequestDeviceLocation,
  onChangeSeason,
  onChangeMonth,
  onChangeHistoricalSource,
}: RiskHorizonModalsProps) {
  const [searchTerm, setSearchTerm] = useState("")
  const [histTab, setHistTab] = useState<"trend" | "merged" | "months">("trend")
  const [notifPermissionMsg, setNotifPermissionMsg] = useState<string | null>(null)

  const allIndiaLocations = useMemo(() => getAllIndiaLocations(), [])
  const filteredLocations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return allIndiaLocations.slice(0, 20)
    return allIndiaLocations
      .filter(
        (l) =>
          l.cityName.toLowerCase().includes(q) ||
          (l.stateName ?? "").toLowerCase().includes(q) ||
          (l.districtName ?? "").toLowerCase().includes(q)
      )
      .slice(0, 24)
  }, [allIndiaLocations, searchTerm])

  if (!modal) return null

  const handleRequestBrowserNotif = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifPermissionMsg("Browser notifications are not supported on this device.")
      return
    }
    try {
      const perm = await Notification.requestPermission()
      if (perm === "granted") {
        setNotifPermissionMsg(
          "In-session browser notification permission granted. Background push delivery requires an active service worker."
        )
      } else {
        setNotifPermissionMsg("Notification permission was not granted.")
      }
    } catch {
      setNotifPermissionMsg("Unable to request notification permission.")
    }
  }

  return (
    <div
      className="fixed inset-0 z-[10020] flex items-end sm:items-center justify-center bg-[#232638]/60 p-0 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-2xl max-h-[86vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#D8D6C8] bg-[#FAF9F3] p-5 text-[#2F3349] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Selected Hotspot Detail */}
        {modal.type === "hotspot" && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFECE1] border border-[#DCD9CA]">
                  <HazardIcon hazard={modal.hotspot.dominantHazard} size={20} />
                </div>
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#24273A]">
                    {modal.hotspot.cityName}, {modal.hotspot.stateName}
                  </h3>
                  <p className="text-xs text-[#5C627A]">
                    {modal.hotspot.hazardTitle} · {modal.hotspot.expectedPeriod}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-[#5C627A] hover:bg-[#EAE7DB] cursor-pointer"
                aria-label="Close details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-md px-2.5 py-0.5 text-xs font-bold uppercase ${severityBadgeClass(modal.hotspot.severity)}`}>
                {severityLabel(modal.hotspot.severity)} Risk
              </span>
              <span className="rounded-md border border-[#D8D6C8] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#3D405B]">
                {modal.hotspot.primaryMetricLabel}: {modal.hotspot.primaryDisplayValue}
              </span>
              <span className="rounded-md border border-[#D8D6C8] bg-[#F2EFE4] px-2.5 py-0.5 text-[11px] font-medium text-[#5C627A]">
                {modal.hotspot.provenance}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-3">
                <div className="text-[11px] text-[#5C627A]">Air Temp (Min / Max)</div>
                <div className="mt-1 font-bold text-[#24273A]">
                  {modal.hotspot.airTempC !== null ? `${modal.hotspot.airTempC} °C` : "Unavailable"}
                  {modal.hotspot.minTempC !== null && modal.hotspot.maxTempC !== null && (
                    <span className="block text-[10px] font-normal text-[#5C627A]">
                      {modal.hotspot.minTempC}° / {modal.hotspot.maxTempC}°C
                    </span>
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-3">
                <div className="text-[11px] text-[#5C627A]">US EPA AQI (CAMS)</div>
                <div className="mt-1 font-bold text-[#24273A]">
                  {modal.hotspot.usAqi !== null ? `${modal.hotspot.usAqi} AQI` : "Not Assessed"}
                  {modal.hotspot.usAqiCategory && (
                    <span className="block text-[10px] font-normal text-[#5C627A]">
                      {modal.hotspot.usAqiCategory}
                    </span>
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-3">
                <div className="text-[11px] text-[#5C627A]">Rainfall (24h / 3-Day)</div>
                <div className="mt-1 font-bold text-[#24273A]">
                  {modal.hotspot.rainfall24hMm !== null ? `${modal.hotspot.rainfall24hMm} mm` : "Unavailable"}
                  {modal.hotspot.rainfall3DayMm !== null && (
                    <span className="block text-[10px] font-normal text-[#5C627A]">
                      3-day: {modal.hotspot.rainfall3DayMm} mm
                    </span>
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-3">
                <div className="text-[11px] text-[#5C627A]">Flood Susceptibility</div>
                <div className="mt-1 font-bold capitalize text-[#24273A]">
                  {severityLabel(modal.hotspot.floodSusceptibility)}
                </div>
              </div>
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-3">
                <div className="text-[11px] text-[#5C627A]">Satellite LST</div>
                <div className="mt-1 font-bold text-[#24273A]">
                  {modal.hotspot.lstDayC !== null ? `${modal.hotspot.lstDayC} °C` : "Unavailable"}
                </div>
              </div>
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-3">
                <div className="text-[11px] text-[#5C627A]">Coordinates</div>
                <div className="mt-1 font-mono text-[11px] font-semibold text-[#24273A]">
                  {modal.hotspot.latitude.toFixed(3)}°N, {modal.hotspot.longitude.toFixed(3)}°E
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#D4E3D8] bg-[#EFF6F1] p-3.5 text-xs">
              <div className="font-bold text-[#2B583E] mb-1">Recommended Precaution</div>
              <p className="text-[#2F3349] leading-relaxed">{modal.hotspot.precaution}</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5C627A] border-t border-[#E4E1D5] pt-3">
              <span>Source: {modal.hotspot.dataSource}</span>
              <span>Updated: {formatIstTimestamp(modal.hotspot.updatedAtIso)}</span>
            </div>
          </div>
        )}

        {/* 2. View All Detected Seasonal Risks */}
        {modal.type === "all_risks" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-serif text-lg font-bold text-[#24273A]">
                  Detected Seasonal Risks ({payload.detectedRisks.length})
                </h3>
                <p className="text-xs text-[#5C627A]">
                  Unique monitored locations currently exceeding documented Moderate+ hazard thresholds.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-[#5C627A] hover:bg-[#EAE7DB] cursor-pointer"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            {payload.detectedRisks.length === 0 ? (
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-6 text-center text-sm text-[#5C627A]">
                No elevated seasonal hazard exceedances are currently detected across the monitored locations.
              </div>
            ) : (
              <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-1">
                {payload.detectedRisks.map((risk) => (
                  <button
                    key={risk.locationId}
                    type="button"
                    onClick={() => {
                      onFocusHotspot(risk)
                      onClose()
                    }}
                    className="w-full flex items-center justify-between gap-3 rounded-xl border border-[#E4E1D5] bg-white px-3.5 py-2.5 text-left hover:border-[#84A59D] hover:bg-[#F7F9F7] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <HazardIcon hazard={risk.dominantHazard} size={18} className="shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#24273A] truncate">
                          {risk.cityName}, {risk.stateName}
                        </div>
                        <div className="text-[11px] text-[#5C627A] truncate">
                          {risk.hazardTitle}
                          {risk.isCombined ? ` · +${risk.activeHazards.length - 1} more` : ""}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-xs font-bold text-[#24273A] tabular-nums">
                        {risk.primaryDisplayValue}
                      </span>
                      <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${severityBadgeClass(risk.severity)}`}>
                        {severityLabel(risk.severity)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 3. My Location Detailed Local Outlook */}
        {modal.type === "my_location" && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-serif text-lg font-bold text-[#24273A]">
                  My Location — {payload.myLocation.displayName}
                </h3>
                <p className="text-xs text-[#5C627A]">
                  {payload.myLocation.isDeviceLocation
                    ? `Live GPS coordinates (${payload.myLocation.latitude.toFixed(4)}°N, ${payload.myLocation.longitude.toFixed(4)}°E · ${formatLocationAccuracy(payload.myLocation.accuracyMeters)})`
                    : "Default reference location — tap below to authorize live device GPS"}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-[#5C627A] hover:bg-[#EAE7DB] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onRequestDeviceLocation}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#3D6B4F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#315840] transition-colors cursor-pointer"
              >
                <Crosshair size={13} />
                <span>{payload.myLocation.isDeviceLocation ? "Refresh Device GPS" : "Use My Live GPS Location"}</span>
              </button>
              <span className={`rounded-md px-2.5 py-1 text-xs font-bold ${severityBadgeClass(payload.myLocation.currentRisk)}`}>
                Current Risk: {severityLabel(payload.myLocation.currentRisk)}
              </span>
            </div>

            <div className="rounded-xl border border-[#E4E1D5] bg-white p-3 text-[11px] text-[#5C627A] flex items-start gap-2">
              <Info size={14} className="shrink-0 mt-0.5 text-[#3D6B4F]" />
              <span>
                GPS coordinates pinpoint your device position, while weather (Open-Meteo NWP ~9–11 km) and air quality (Copernicus CAMS ~10–40 km) represent gridded regional model estimates rather than street-level sensors.
              </span>
            </div>

            <div>
              <div className="text-xs font-bold text-[#24273A] mb-2">Local 7-Day Risk Outlook</div>
              <div className="grid grid-cols-7 gap-1.5">
                {payload.myLocation.sevenDayOutlook.map((d) => (
                  <div
                    key={d.dateIso}
                    className="rounded-xl border border-[#E4E1D5] bg-white p-2 text-center"
                  >
                    <div className="text-[10px] font-bold text-[#24273A]">{d.dayShort}</div>
                    <div className="text-[9px] text-[#5C627A]">{d.dateLabel}</div>
                    <div className="my-1.5 flex justify-center">
                      <HazardIcon hazard={d.dominantHazard} size={14} />
                    </div>
                    <div className={`rounded px-1 py-0.5 text-[9px] font-bold ${severityBadgeClass(d.severity)}`}>
                      {severityLabel(d.severity, true)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#D4E3D8] bg-[#EFF6F1] p-3 text-xs">
              <div className="font-bold text-[#2B583E] mb-1">Local Guidance</div>
              <p>{payload.myLocation.precaution}</p>
            </div>
          </div>
        )}

        {/* 4. 7-Day Selected Day Detail */}
        {modal.type === "day_outlook" && (
          <div className="space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <Calendar size={18} className="text-[#3D6B4F]" />
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#24273A]">
                    {modal.day.dayShort}, {modal.day.dateLabel}
                  </h3>
                  <p className="text-xs text-[#5C627A]">{modal.day.summary}</p>
                </div>
              </div>
              <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[#5C627A] hover:bg-[#EAE7DB] cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-3">
                <div className="text-[11px] text-[#5C627A]">Max Temperature</div>
                <div className="mt-1 font-bold">{modal.day.maxTempC !== null ? `${modal.day.maxTempC} °C` : "Unavailable"}</div>
              </div>
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-3">
                <div className="text-[11px] text-[#5C627A]">Min Temperature</div>
                <div className="mt-1 font-bold">{modal.day.minTempC !== null ? `${modal.day.minTempC} °C` : "Unavailable"}</div>
              </div>
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-3">
                <div className="text-[11px] text-[#5C627A]">Rainfall / Prob.</div>
                <div className="mt-1 font-bold">
                  {modal.day.rainfallMm !== null ? `${modal.day.rainfallMm} mm` : "Unavailable"}
                  {modal.day.rainProbabilityPct !== null ? ` (${modal.day.rainProbabilityPct}%)` : ""}
                </div>
              </div>
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-3">
                <div className="text-[11px] text-[#5C627A]">Snowfall</div>
                <div className="mt-1 font-bold">{modal.day.snowfallCm !== null ? `${modal.day.snowfallCm} cm` : "0.0 cm"}</div>
              </div>
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-3">
                <div className="text-[11px] text-[#5C627A]">Max Wind Gusts</div>
                <div className="mt-1 font-bold">{modal.day.maxWindGustKmh !== null ? `${modal.day.maxWindGustKmh} km/h` : "Unavailable"}</div>
              </div>
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-3">
                <div className="text-[11px] text-[#5C627A]">Assessed Severity</div>
                <div className="mt-1">
                  <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${severityBadgeClass(modal.day.severity)}`}>
                    {severityLabel(modal.day.severity)}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-[#5C627A] border-t border-[#E4E1D5] pt-2.5">
              {modal.day.uncertaintyNote}
            </p>
          </div>
        )}

        {/* 5. 5-Year Historical, Merged Recurrence & Most Affected Months */}
        {modal.type === "historical" && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-bold text-[#24273A] flex items-center gap-2">
                  <TrendingUp size={18} className="text-[#3D6B4F]" />
                  <span>5-Year Seasonal & Merged Analysis (2021–2025)</span>
                </h3>
                <p className="text-xs text-[#5C627A] mt-0.5">
                  {payload.historical.sourceLabel} · {payload.historical.scopeLabel}
                </p>
              </div>
              <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[#5C627A] hover:bg-[#EAE7DB] cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {/* Historical Source Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E1D5] bg-white p-2.5 text-xs">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeHistoricalSource("synthetic_archive")}
                  className={`rounded-full px-3 py-1 font-semibold transition-colors cursor-pointer ${
                    historicalSource === "synthetic_archive"
                      ? "bg-[#3D6B4F] text-white"
                      : "bg-[#F2EFE4] text-[#3D405B] hover:bg-[#E6E2D5]"
                  }`}
                >
                  20-City Archive (Synthetic)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeHistoricalSource("era5_reanalysis")}
                  className={`rounded-full px-3 py-1 font-semibold transition-colors cursor-pointer ${
                    historicalSource === "era5_reanalysis"
                      ? "bg-[#3D6B4F] text-white"
                      : "bg-[#F2EFE4] text-[#3D405B] hover:bg-[#E6E2D5]"
                  }`}
                >
                  ERA5 Reanalysis (Authentic)
                </button>
              </div>
              <span className="rounded bg-[#F4EFE0] px-2 py-0.5 text-[10px] font-bold text-[#7A5E18]">
                {payload.historical.provenance}
              </span>
            </div>

            {/* Sub-tabs */}
            <div className="flex gap-2 border-b border-[#E4E1D5] pb-2 text-xs font-semibold">
              {(
                [
                  { id: "trend", label: "By Year (2021–2025)" },
                  { id: "merged", label: "5-Year Merged Recurrence" },
                  { id: "months", label: "Most Affected Months" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setHistTab(t.id)}
                  className={`rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                    histTab === t.id ? "bg-[#3D6B4F] text-white" : "text-[#5C627A] hover:bg-[#EAE7DB]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {histTab === "trend" && (
              <div className="overflow-x-auto rounded-xl border border-[#E4E1D5] bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F2EFE4] text-[11px] font-bold text-[#3D405B]">
                    <tr>
                      <th className="px-3 py-2">Year</th>
                      <th className="px-3 py-2">Heat Days</th>
                      <th className="px-3 py-2">Cold Days</th>
                      <th className="px-3 py-2">Heavy Rain</th>
                      <th className="px-3 py-2">Elevated AQI</th>
                      <th className="px-3 py-2">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE0]">
                    {payload.historical.fiveYearPattern.map((r) => (
                      <tr key={r.year}>
                        <td className="px-3 py-2 font-bold">{r.year}</td>
                        <td className="px-3 py-2 tabular-nums">{r.heatDays ?? "N/A"}</td>
                        <td className="px-3 py-2 tabular-nums">{r.coldDays ?? "N/A"}</td>
                        <td className="px-3 py-2 tabular-nums">{r.rainFloodDays ?? "N/A"}</td>
                        <td className="px-3 py-2 tabular-nums">{r.airQualityDays ?? "N/A"}</td>
                        <td className="px-3 py-2 font-semibold tabular-nums">{r.totalHazardDays ?? "N/A"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {histTab === "merged" && (
              <div className="space-y-2.5">
                {payload.historical.mergedRecurrence.map((m) => (
                  <div key={m.hazard} className="rounded-xl border border-[#E4E1D5] bg-white p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-[#24273A]">
                        <HazardIcon hazard={m.hazard} size={15} />
                        <span>{m.label}</span>
                      </div>
                      <span className="font-semibold text-[#3D6B4F]">
                        {m.yearsAffected}/{m.yearsCovered} years affected
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#5C627A]">
                      <span>Avg qualifying days/yr: <strong>{m.avgQualifyingDaysPerYear ?? "N/A"}</strong></span>
                      <span>Peak months: <strong>{m.peakMonths.length > 0 ? m.peakMonths.join(", ") : "None"}</strong></span>
                      <span>Threshold: {m.thresholdUsed}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {histTab === "months" && (
              <div className="space-y-2.5">
                {payload.historical.mostAffectedMonths.map((p) => (
                  <div key={p.id} className="rounded-xl border border-[#E4E1D5] bg-white p-3 text-xs">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-[#24273A]">
                        {p.label} — {p.hazardSummary}
                      </span>
                      <span className="font-bold tabular-nums">{p.sharePct}%</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#ECEAE0] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(4, p.sharePct)}%`, backgroundColor: p.colorHex }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[11px] text-[#5C627A] leading-relaxed">
              {payload.historical.methodologyNote}
            </p>
          </div>
        )}

        {/* 6. Alerts & Notifications Sheet */}
        {modal.type === "alerts" && (
          <div className="space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Bell size={18} className="text-[#BE755D]" />
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#24273A]">
                    {modal.window === "48h"
                      ? `Next 48-Hour Alerts (${payload.next48hAlerts.length})`
                      : modal.window === "7d"
                      ? `Alerts Next 7 Days (${payload.next7DaysAlerts.length})`
                      : "Environmental Advisories & Notifications"}
                  </h3>
                  <p className="text-xs text-[#5C627A]">
                    Forecast-based application advisories. Official IMD / CWC / CPCB warnings always take priority.
                  </p>
                </div>
              </div>
              <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[#5C627A] hover:bg-[#EAE7DB] cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {modal.window === "notifications" && (
              <div className="rounded-xl border border-[#E4E1D5] bg-white p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#5C627A]">Enable optional in-session browser alerts?</span>
                <button
                  type="button"
                  onClick={handleRequestBrowserNotif}
                  className="rounded-full border border-[#3D6B4F] px-3 py-1 font-semibold text-[#3D6B4F] hover:bg-[#EFF6F1] cursor-pointer"
                >
                  Enable Browser Alerts
                </button>
                {notifPermissionMsg && (
                  <p className="w-full text-[11px] text-[#3D6B4F]">{notifPermissionMsg}</p>
                )}
              </div>
            )}

            <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
              {(modal.window === "48h" ? payload.next48hAlerts : payload.next7DaysAlerts).length === 0 ? (
                <div className="rounded-xl border border-[#E4E1D5] bg-white p-6 text-center text-xs text-[#5C627A]">
                  No elevated hazard advisories forecast for this window.
                </div>
              ) : (
                (modal.window === "48h" ? payload.next48hAlerts : payload.next7DaysAlerts).map((al) => (
                  <div key={al.id} className="rounded-xl border border-[#E4E1D5] bg-white p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-[#24273A]">
                        <AlertTriangle size={14} className="text-[#BE755D]" />
                        <span>{al.locationName}, {al.stateName}</span>
                      </div>
                      <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${severityBadgeClass(al.severity)}`}>
                        {severityLabel(al.severity)}
                      </span>
                    </div>
                    <div className="font-semibold text-[#3D405B]">
                      {al.title} · Peak: {al.peakValueDisplay}
                    </div>
                    <div className="text-[11px] text-[#5C627A]">
                      {al.windowLabel} · {al.isOfficialWarning ? "Official Warning" : "App Advisory"} ({al.source})
                    </div>
                    <p className="text-[11px] text-[#2F3349] pt-1">{al.precaution}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 7. Recommended Actions Expanded Guidance */}
        {modal.type === "actions" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-[#24273A] flex items-center gap-2">
                <ShieldCheck size={18} className="text-[#3D6B4F]" />
                <span>Recommended Seasonal Precautions</span>
              </h3>
              <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[#5C627A] hover:bg-[#EAE7DB] cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3">
              {payload.recommendations
                .filter((g) => !modal.groupId || g.id === modal.groupId)
                .map((g) => (
                  <div key={g.id} className="rounded-xl border border-[#E4E1D5] bg-white p-4 space-y-2">
                    <div className="font-bold text-sm text-[#24273A]">{g.desktopTitle}</div>
                    <p className="text-xs text-[#5C627A]">{g.shortSummary}</p>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-[#2F3349]">
                      {g.bulletPoints.map((bp, idx) => (
                        <li key={idx}>{bp}</li>
                      ))}
                    </ul>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* 8. KPI Detail Sheet */}
        {modal.type === "kpi_detail" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-[#24273A]">
                Risk Horizon Metric Details
              </h3>
              <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[#5C627A] hover:bg-[#EAE7DB] cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="rounded-xl border border-[#E4E1D5] bg-white p-4 text-xs space-y-2.5">
              <div className="font-bold text-sm text-[#24273A]">
                {modal.kpiId === "coverage"
                  ? `India Coverage — ${payload.coverage.coverageLabel}`
                  : modal.kpiId === "active_zones"
                  ? `Active Risk Zones (${payload.kpis.activeRiskZones.count} of ${payload.kpis.activeRiskZones.totalAssessed})`
                  : modal.kpiId === "dominant"
                  ? `Dominant Seasonal Risk — ${payload.kpis.dominantSeasonalRisk.title}`
                  : "Risk Category Breakdown"}
              </div>
              <p className="text-[#5C627A] leading-relaxed">{payload.coverage.note}</p>
              <div className="border-t border-[#ECEAE0] pt-2.5 space-y-1.5">
                {payload.limitations.map((lim, i) => (
                  <div key={i} className="flex items-start gap-2 text-[11px] text-[#5C627A]">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-[#84A59D] shrink-0" />
                    <span>{lim}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 9. Mobile Compact Season & 12-Month Filter Sheet */}
        {modal.type === "mobile_filters" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-[#24273A]">
                Season & Month Filter
              </h3>
              <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[#5C627A] hover:bg-[#EAE7DB] cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div>
              <div className="text-xs font-bold text-[#3D405B] mb-2">Season</div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "winter", label: "Winter" },
                    { id: "summer", label: "Summer" },
                    { id: "monsoon", label: "Monsoon" },
                    { id: "post_monsoon", label: "Post-Monsoon" },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onChangeSeason(s.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      selectedSeason === s.id
                        ? "border-[#3D6B4F] bg-[#3D6B4F] text-white"
                        : "border-[#DCD9CA] bg-white text-[#3D405B]"
                    }`}
                  >
                    <SeasonIcon season={s.id} size={14} />
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-[#3D405B] mb-1">
                Month (Current: {MONTHS_LIST[payload.currentIstMonth - 1]?.full})
              </div>
              <p className="text-[11px] text-[#5C627A] mb-2">
                Selecting a non-current month shows 2021–2025 historical seasonal patterns.
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {MONTHS_LIST.map((m) => (
                  <button
                    key={m.num}
                    type="button"
                    onClick={() => {
                      onChangeMonth(m.num)
                      onClose()
                    }}
                    className={`rounded-lg border py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      selectedMonth === m.num
                        ? "border-[#3D6B4F] bg-[#3D6B4F] text-white"
                        : "border-[#DCD9CA] bg-white text-[#3D405B]"
                    }`}
                  >
                    {m.short}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 10. Region / Location Search Sheet */}
        {modal.type === "location_search" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-[#24273A]">
                Select Indian Location
              </h3>
              <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[#5C627A] hover:bg-[#EAE7DB] cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onRequestDeviceLocation()
                onClose()
              }}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#3D6B4F] py-2.5 text-xs font-semibold text-white hover:bg-[#315840] cursor-pointer"
            >
              <Crosshair size={14} />
              <span>Use My Live Device Location (GPS)</span>
            </button>

            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5C627A]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search state, district or city (e.g., Delhi, Kerala, Thane)"
                className="w-full rounded-xl border border-[#D8D6C8] bg-white py-2.5 pl-9 pr-3 text-xs text-[#24273A] focus:border-[#3D6B4F] focus:outline-none"
              />
            </div>

            <div className="max-h-[45vh] overflow-y-auto space-y-1.5 pr-1">
              {filteredLocations.map((loc) => (
                <button
                  key={loc.locationId}
                  type="button"
                  onClick={() => {
                    onSelectLocation({
                      latitude: loc.latitude,
                      longitude: loc.longitude,
                      displayName: loc.displayName,
                      city: loc.cityName,
                      state: loc.stateName ?? "India",
                    })
                    onClose()
                  }}
                  className="w-full flex items-center justify-between rounded-xl border border-[#E4E1D5] bg-white px-3 py-2 text-left hover:border-[#3D6B4F] hover:bg-[#EFF6F1] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <MapPin size={13} className="text-[#3D6B4F] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#24273A] truncate">{loc.cityName}</div>
                      <div className="text-[10px] text-[#5C627A] truncate">
                        {loc.districtName ? `${loc.districtName}, ` : ""}
                        {loc.stateName}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-[#5C627A] shrink-0">
                    {loc.latitude.toFixed(2)}°N
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
