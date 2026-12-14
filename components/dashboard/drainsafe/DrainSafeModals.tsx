"use client"

import React, { useMemo, useState } from "react"
import { X, MapPin, Navigation, AlertTriangle, Info, Droplets, Calendar, Waves } from "lucide-react"
import {
  getAllStatesAndUTs,
  getCitiesForScope,
  getVerifiedLocalitiesForCity,
} from "@/lib/environment/rainfall-locations"
import type {
  AnnualDrainSafeSummary,
  DrainSafePayload,
  DrainSafeYear,
  MonthlyTimelineBar,
} from "@/lib/environment/drainsafe"

export type DrainSafeModalKind =
  | null
  | { type: "location" }
  | { type: "kpi"; kpi: "susceptibility" | "rainfall" | "pockets" | "flood_watch" | "runoff" | "drainage" | "area_details" | "five_year" }
  | { type: "report"; year: DrainSafeYear | "merge" }
  | { type: "events"; year: DrainSafeYear }
  | { type: "month"; month: MonthlyTimelineBar; year: DrainSafeYear }

interface DrainSafeModalsProps {
  modal: DrainSafeModalKind
  onClose: () => void
  payload: DrainSafePayload | null
  currentLocationName: string
  hasDeviceLocation: boolean
  onSelectLocation: (loc: {
    latitude: number
    longitude: number
    displayName: string
    city: string | null
    state: string | null
  }) => void
  onUseMyLocation: () => void
}

export function DrainSafeModals({
  modal,
  onClose,
  payload,
  currentLocationName,
  hasDeviceLocation,
  onSelectLocation,
  onUseMyLocation,
}: DrainSafeModalsProps) {
  const states = useMemo(() => getAllStatesAndUTs(), [])
  const [selectedState, setSelectedState] = useState<string>("Maharashtra")
  const cities = useMemo(() => getCitiesForScope(selectedState), [selectedState])
  const [selectedCityName, setSelectedCityName] = useState<string>(cities[0]?.name ?? "")
  const localities = useMemo(
    () => (selectedCityName ? getVerifiedLocalitiesForCity(selectedCityName, selectedState) : []),
    [selectedCityName, selectedState]
  )
  const [selectedLocalityId, setSelectedLocalityId] = useState<string>("")

  if (!modal) return null

  const handleStateChange = (nextState: string) => {
    setSelectedState(nextState)
    const nextCities = getCitiesForScope(nextState)
    const firstCity = nextCities[0]?.name ?? ""
    setSelectedCityName(firstCity)
    setSelectedLocalityId("")
  }

  const handleCityChange = (nextCityName: string) => {
    setSelectedCityName(nextCityName)
    setSelectedLocalityId("")
  }

  const handleApplyLocation = () => {
    if (selectedLocalityId) {
      const loc = localities.find((l) => l.id === selectedLocalityId)
      if (loc) {
        onSelectLocation({
          latitude: loc.lat,
          longitude: loc.lon,
          displayName: `${loc.name}, ${loc.cityName}`,
          city: loc.cityName,
          state: loc.stateName,
        })
        onClose()
        return
      }
    }
    const cityObj = cities.find((c) => c.name === selectedCityName) ?? cities[0]
    if (cityObj) {
      onSelectLocation({
        latitude: cityObj.lat,
        longitude: cityObj.lon,
        displayName: `${cityObj.name}, ${cityObj.state}`,
        city: cityObj.name,
        state: cityObj.state,
      })
      onClose()
    }
  }

  return (
    <div
      className="fixed inset-0 z-[10050] bg-[#252A40]/55 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-2xl max-h-[88vh] overflow-y-auto rounded-t-2xl md:rounded-2xl bg-[#FCFAF4] border border-[#E2DFD3] shadow-2xl p-5 text-[#252A40]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E2DFD3]">
          <div className="flex items-center gap-2">
            <MapPin size={18} className="text-[#4D7546]" />
            <h3 className="font-serif font-bold text-lg">
              {modal.type === "location" && "Explore Location Across India"}
              {modal.type === "kpi" && modal.kpi === "susceptibility" && "Waterlogging Susceptibility & Forecast"}
              {modal.type === "kpi" && modal.kpi === "rainfall" && "Live Rainfall & Forecast Breakdown"}
              {modal.type === "kpi" && modal.kpi === "pockets" && "High-Risk Pockets Coverage"}
              {modal.type === "kpi" && modal.kpi === "flood_watch" && "Flood Watch & River Discharge"}
              {modal.type === "kpi" && modal.kpi === "runoff" && "Estimated Surface Runoff (SCS-CN)"}
              {modal.type === "kpi" && modal.kpi === "drainage" && "Drainage Efficiency Availability"}
              {modal.type === "kpi" && modal.kpi === "area_details" && `Selected Area: ${currentLocationName}`}
              {modal.type === "kpi" && modal.kpi === "five_year" && "5-Year Merge Recurrence (2021–2025)"}
              {modal.type === "report" &&
                (modal.year === "merge"
                  ? `5-Year Merged Report (2021–2025) · ${currentLocationName}`
                  : `Historical Report (${modal.year}) · ${currentLocationName}`)}
              {modal.type === "events" && `Historical Heavy-Rain Episodes (${modal.year})`}
              {modal.type === "month" && `${modal.month.monthShort} ${modal.year} · Monthly Breakdown`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#E5EEDB] text-[#5C627A] cursor-pointer"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="pt-4 space-y-4 text-sm">
          {modal.type === "location" && (
            <>
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#E5EEDB]/70 border border-[#4D7546]/20">
                <div className="text-xs">
                  <div className="font-semibold text-[#252A40]">Use Device GPS Location</div>
                  <div className="text-[#5C627A]">
                    {hasDeviceLocation ? "Return to your live GPS coordinates" : "Authorize browser geolocation"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onUseMyLocation()
                    onClose()
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#4D7546] text-white px-3 py-1.5 text-xs font-semibold hover:bg-[#3f6139] cursor-pointer"
                >
                  <Navigation size={13} />
                  <span>{hasDeviceLocation ? "Return to My Location" : "Use My Location"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5C627A] mb-1">
                    State / Union Territory (36)
                  </label>
                  <select
                    value={selectedState}
                    onChange={(e) => handleStateChange(e.target.value)}
                    className="w-full rounded-lg border border-[#E2DFD3] bg-white px-2.5 py-2 text-xs font-medium"
                  >
                    {states.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C627A] mb-1">
                    City / District Center ({cities.length})
                  </label>
                  <select
                    value={selectedCityName}
                    onChange={(e) => handleCityChange(e.target.value)}
                    className="w-full rounded-lg border border-[#E2DFD3] bg-white px-2.5 py-2 text-xs font-medium"
                  >
                    {cities.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} {c.district && c.district !== c.name ? `(${c.district})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C627A] mb-1">
                    Locality ({localities.length > 0 ? localities.length : "City center"})
                  </label>
                  <select
                    value={selectedLocalityId}
                    onChange={(e) => setSelectedLocalityId(e.target.value)}
                    disabled={localities.length === 0}
                    className="w-full rounded-lg border border-[#E2DFD3] bg-white px-2.5 py-2 text-xs font-medium disabled:opacity-60"
                  >
                    <option value="">All / City Center</option>
                    {localities.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-[#E2DFD3] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyLocation}
                  className="px-4 py-2 rounded-lg bg-[#4D7546] text-white text-xs font-semibold hover:bg-[#3f6139] cursor-pointer"
                >
                  Explore Selected Location
                </button>
              </div>
            </>
          )}

          {modal.type === "kpi" && payload && (
            <KpiModalContent kpi={modal.kpi} payload={payload} />
          )}

          {modal.type === "report" && payload && (
            <ReportModalContent
              year={modal.year}
              payload={payload}
              locationName={currentLocationName}
            />
          )}

          {modal.type === "events" && payload && (
            <EventsModalContent summary={payload.historical.years[modal.year]} />
          )}

          {modal.type === "month" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <StatBox label="Total Rainfall" value={modal.month.rainfallMm !== null ? `${modal.month.rainfallMm} mm` : "Unavailable"} />
                <StatBox label="Rainy Days (>=2.5mm)" value={modal.month.rainyDays !== null ? String(modal.month.rainyDays) : "Unavailable"} />
                <StatBox label="Heavy-Rain Days (>=64.5mm)" value={modal.month.heavyRainDays !== null ? String(modal.month.heavyRainDays) : "Unavailable"} />
                <StatBox label="Peak Day Rainfall" value={modal.month.peakDayMm !== null ? `${modal.month.peakDayMm} mm` : "Unavailable"} />
                <StatBox label="Peak Date" value={modal.month.peakDate ?? "Unavailable"} />
                <StatBox label="Modeled Susceptibility" value={modal.month.susceptibilityScore !== null ? `${modal.month.susceptibilityScore}/100` : "Not Assessed"} />
              </div>
              <div className="p-3 rounded-xl bg-[#F4F1E7] border border-[#E2DFD3] text-xs text-[#5C627A]">
                <div><strong>Observed Incident Records:</strong> Not Connected (no municipal flood-incident feed).</div>
                <div className="mt-1"><strong>Source:</strong> {modal.month.source}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 rounded-xl bg-[#F4F1E7] border border-[#E2DFD3]">
      <div className="text-[11px] text-[#5C627A] font-medium">{label}</div>
      <div className="text-sm font-bold text-[#252A40] mt-0.5">{value}</div>
    </div>
  )
}

function KpiModalContent({
  kpi,
  payload,
}: {
  kpi: "susceptibility" | "rainfall" | "pockets" | "flood_watch" | "runoff" | "drainage" | "area_details" | "five_year"
  payload: DrainSafePayload
}) {
  const { live, historical } = payload

  if (kpi === "susceptibility" || kpi === "area_details") {
    return (
      <div className="space-y-3">
        <div className="p-3 rounded-xl bg-[#E5EEDB]/70 border border-[#4D7546]/20 text-xs">
          <div className="font-bold text-[#252A40]">{live.susceptibility.label}: {live.susceptibility.level}</div>
          <div className="text-[#5C627A] mt-0.5">{live.susceptibility.basis}</div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <StatBox label="Elevation" value={live.terrain.elevationM !== null ? `${live.terrain.elevationM} m` : "Unavailable"} />
          <StatBox label="Terrain Slope" value={live.terrain.slopePct !== null ? `${live.terrain.slopePct}% (${live.terrain.slopeDeg}°)` : "Unavailable"} />
          <StatBox label="Recent 24h Rain" value={live.rainfall.prev24hMm !== null ? `${live.rainfall.prev24hMm} mm` : "Unavailable"} />
          <StatBox label="Next 6h Forecast" value={live.forecast.next6hMm !== null ? `${live.forecast.next6hMm} mm` : "Unavailable"} />
          <StatBox label="Next 24h Forecast" value={live.forecast.next24hMm !== null ? `${live.forecast.next24hMm} mm` : "Unavailable"} />
          <StatBox label="Next 48h Forecast" value={live.forecast.next48hMm !== null ? `${live.forecast.next48hMm} mm` : "Unavailable"} />
          <StatBox label="Next 5d Forecast" value={live.forecast.next5dMm !== null ? `${live.forecast.next5dMm} mm` : "Unavailable"} />
          <StatBox label="Water Depth" value={live.waterDepth.status} />
          <StatBox label="Drainage Data" value={live.drainageEfficiency.status} />
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-[#252A40]">5-Day Rainfall & Susceptibility Outlook</div>
          <div className="grid grid-cols-5 gap-2">
            {live.forecast.daily.map((d) => (
              <div key={d.date} className="p-2 rounded-lg bg-[#F4F1E7] border border-[#E2DFD3] text-center text-xs">
                <div className="font-bold">{d.dayLabel}</div>
                <div className="text-[#439BD5] font-semibold mt-0.5">{d.rainMm !== null ? `${d.rainMm} mm` : "N/A"}</div>
                <div className="text-[10px] text-[#5C627A]">{d.susceptibility}</div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#5C627A]">{live.forecast.limitations}</p>
        </div>
      </div>
    )
  }

  if (kpi === "rainfall") {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <StatBox label="Current Intensity" value={live.rainfall.currentIntensityMmH !== null ? `${live.rainfall.currentIntensityMmH} mm/h` : "Unavailable"} />
          <StatBox label="Last 1 Hour" value={live.rainfall.prev1hMm !== null ? `${live.rainfall.prev1hMm} mm` : "Unavailable"} />
          <StatBox label="Previous 3 Hours" value={live.rainfall.prev3hMm !== null ? `${live.rainfall.prev3hMm} mm` : "Unavailable"} />
          <StatBox label="Previous 24 Hours" value={live.rainfall.prev24hMm !== null ? `${live.rainfall.prev24hMm} mm` : "Unavailable"} />
          <StatBox label="Previous 7 Days" value={live.rainfall.prev7dMm !== null ? `${live.rainfall.prev7dMm} mm` : "Unavailable"} />
          <StatBox label="Upcoming 24h" value={live.rainfall.next24hMm !== null ? `${live.rainfall.next24hMm} mm` : "Unavailable"} />
          <StatBox label="Precip. Probability" value={live.rainfall.precipitationProbabilityPct !== null ? `${live.rainfall.precipitationProbabilityPct}%` : "Unavailable"} />
          <StatBox label="Humidity" value={live.rainfall.humidityPct !== null ? `${live.rainfall.humidityPct}%` : "Unavailable"} />
        </div>
        <div className="text-xs text-[#5C627A]">
          <strong>Source:</strong> {live.rainfall.source} · <strong>Timestamp:</strong> {live.rainfall.timestampIso ?? "N/A"}
        </div>
      </div>
    )
  }

  if (kpi === "pockets") {
    return (
      <div className="space-y-3">
        <p className="text-xs text-[#5C627A]">{live.highRiskPockets.coverageNote}</p>
        {live.highRiskPockets.pockets.length > 0 ? (
          <div className="space-y-2">
            {live.highRiskPockets.pockets.map((p) => (
              <div key={p.id} className="flex items-center justify-between p-2.5 rounded-xl bg-[#F4F1E7] border border-[#E2DFD3] text-xs">
                <div>
                  <div className="font-bold">{p.name}</div>
                  <div className="text-[#5C627A]">{p.reason}</div>
                </div>
                <span className="px-2.5 py-1 rounded-full font-bold bg-white border border-[#E2DFD3]">
                  {p.riskLevel}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-[#F4F1E7] border border-[#E2DFD3] text-xs text-[#5C627A]">
            No verified sub-locality pocket grid is available for this coordinate. Ordinary map points are never fabricated as flooded zones.
          </div>
        )}
      </div>
    )
  }

  if (kpi === "flood_watch") {
    return (
      <div className="space-y-3">
        <div className="p-3 rounded-xl bg-[#FBF2DC] border border-[#E6CFA3] text-xs">
          <div className="font-bold">Official Flood Watch: {live.floodWatch.officialStatus}</div>
          <div className="text-[#5C627A] mt-0.5">{live.floodWatch.officialNote}</div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <StatBox label="Rainfall Caution Indicator" value={live.floodWatch.rainfallCautionLevel} />
          <StatBox
            label="River Discharge (Latest)"
            value={
              live.floodWatch.riverDischarge.latestM3s !== null
                ? `${live.floodWatch.riverDischarge.latestM3s} ${live.floodWatch.riverDischarge.unit}`
                : "Unavailable"
            }
          />
          <StatBox
            label="7-Day Max River Discharge"
            value={
              live.floodWatch.riverDischarge.maxForecast7dM3s !== null
                ? `${live.floodWatch.riverDischarge.maxForecast7dM3s} ${live.floodWatch.riverDischarge.unit}`
                : "Unavailable"
            }
          />
          <StatBox label="Discharge Source" value={live.floodWatch.riverDischarge.source} />
        </div>
        <p className="text-xs text-[#5C627A]">{live.floodWatch.riverDischarge.note}</p>
      </div>
    )
  }

  if (kpi === "runoff") {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <StatBox
            label="Estimated 24h Runoff"
            value={live.surfaceRunoff.estimatedMm !== null ? `${live.surfaceRunoff.estimatedMm} mm` : "Not Assessed"}
          />
          <StatBox
            label="Curve Number (CN)"
            value={live.surfaceRunoff.curveNumberUsed !== null ? String(live.surfaceRunoff.curveNumberUsed) : "N/A"}
          />
          <StatBox
            label="Soil Moisture (0–1 cm)"
            value={live.surfaceRunoff.soilMoisture0To1 !== null ? `${live.surfaceRunoff.soilMoisture0To1} m³/m³` : "Unavailable"}
          />
          <StatBox
            label="Soil Moisture (1–3 cm)"
            value={live.surfaceRunoff.soilMoisture1To3 !== null ? `${live.surfaceRunoff.soilMoisture1To3} m³/m³` : "Unavailable"}
          />
        </div>
        <p className="text-xs text-[#5C627A]">{live.surfaceRunoff.methodology}</p>
      </div>
    )
  }

  if (kpi === "drainage") {
    return (
      <div className="space-y-3">
        <div className="p-4 rounded-xl bg-[#F4F1E7] border border-[#E2DFD3] text-xs space-y-2">
          <div className="font-bold text-sm">{live.drainageEfficiency.status}</div>
          <p className="text-[#5C627A]">{live.drainageEfficiency.explanation}</p>
          <p className="text-[#5C627A]">
            DrainSafe never invents a drainage efficiency percentage from rainfall or elevation alone.
          </p>
        </div>
      </div>
    )
  }

  // five_year
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <StatBox label="Merged Risk Level" value={historical.fiveYearMerge.mergedRiskLevel} />
        <StatBox label="Recurrence" value={historical.fiveYearMerge.recurrenceLabel} />
        <StatBox label="High-Risk Months" value={historical.fiveYearMerge.highRiskMonthsRange ?? "Not Available"} />
        <StatBox label="Peak Rainfall Month" value={historical.fiveYearMerge.worstMonth ?? "Not Available"} />
        <StatBox label="Avg. Standing Water Duration" value={historical.fiveYearMerge.averageDurationLabel} />
        <StatBox label="Covered Years" value={`${historical.fiveYearMerge.coveredYears.length} / 5`} />
      </div>
      <p className="text-xs text-[#5C627A]">{historical.fiveYearMerge.methodology}</p>
    </div>
  )
}

function ReportModalContent({
  year,
  payload,
  locationName,
}: {
  year: DrainSafeYear | "merge"
  payload: DrainSafePayload
  locationName: string
}) {
  if (year === "merge") {
    const m = payload.historical.fiveYearMerge
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <StatBox label="Period" value={m.period} />
          <StatBox label="Merged Risk Level" value={m.mergedRiskLevel} />
          <StatBox label="Recurrence" value={m.recurrenceLabel} />
          <StatBox label="High-Risk Months" value={m.highRiskMonthsRange ?? "Unavailable"} />
          <StatBox label="Avg. Duration" value={m.averageDurationLabel} />
          <StatBox label="Years Covered" value={m.coveredYears.join(", ") || "None"} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E2DFD3] text-left text-[#5C627A]">
                <th className="py-2 pr-2">Month</th>
                <th className="py-2 pr-2">Avg Rainfall</th>
                <th className="py-2 pr-2">Heavy-Rain Years</th>
                <th className="py-2">Modeled Severity</th>
              </tr>
            </thead>
            <tbody>
              {m.monthlyRecurrence.map((row) => (
                <tr key={row.monthIndex} className="border-b border-[#E2DFD3]/60">
                  <td className="py-1.5 pr-2 font-semibold">{row.monthShort}</td>
                  <td className="py-1.5 pr-2">{row.avgRainfallMm !== null ? `${row.avgRainfallMm} mm` : "N/A"}</td>
                  <td className="py-1.5 pr-2">{row.yearsWithHeavyRain} / {row.coveredYearsCount}</td>
                  <td className="py-1.5 capitalize">{row.severity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-[#5C627A]">{payload.historical.provenanceNote}</p>
      </div>
    )
  }

  const yr: AnnualDrainSafeSummary = payload.historical.years[year]
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <StatBox label="Selected Area" value={locationName} />
        <StatBox label="Annual Rainfall" value={yr.annualRainfallMm !== null ? `${yr.annualRainfallMm} mm` : "Unavailable"} />
        <StatBox label="Monsoon (Jun–Sep)" value={yr.monsoonRainfallMm !== null ? `${yr.monsoonRainfallMm} mm` : "Unavailable"} />
        <StatBox label="Peak Month" value={yr.worstMonth ? `${yr.worstMonth} (${yr.worstMonthRainfallMm} mm)` : "Unavailable"} />
        <StatBox label="Rainy Days / Heavy Days" value={`${yr.rainyDays ?? "N/A"} / ${yr.heavyRainDays ?? "N/A"}`} />
        <StatBox label="Observed Incidents" value="Not Connected" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-[#E2DFD3] text-left text-[#5C627A]">
              <th className="py-2 pr-2">Month</th>
              <th className="py-2 pr-2">Rainfall</th>
              <th className="py-2 pr-2">Rainy Days</th>
              <th className="py-2 pr-2">Heavy Days</th>
              <th className="py-2">Susceptibility</th>
            </tr>
          </thead>
          <tbody>
            {yr.monthlyTimeline.map((m) => (
              <tr key={m.monthIndex} className="border-b border-[#E2DFD3]/60">
                <td className="py-1.5 pr-2 font-semibold">{m.monthShort}</td>
                <td className="py-1.5 pr-2">{m.rainfallMm !== null ? `${m.rainfallMm} mm` : "N/A"}</td>
                <td className="py-1.5 pr-2">{m.rainyDays ?? "N/A"}</td>
                <td className="py-1.5 pr-2">{m.heavyRainDays ?? "N/A"}</td>
                <td className="py-1.5 capitalize">{m.severity}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="text-[11px] text-[#5C627A] space-y-1">
        <div><strong>Provenance:</strong> {yr.provenance}</div>
        <div><strong>Coverage:</strong> {yr.coverageDays} / {yr.totalDaysInYear} days</div>
      </div>
    </div>
  )
}

function EventsModalContent({ summary }: { summary: AnnualDrainSafeSummary }) {
  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl bg-[#F4F1E7] border border-[#E2DFD3] text-xs text-[#5C627A]">
        Showing top heavy-rain episodes from Open-Meteo ERA5 Reanalysis for {summary.year}. Verified municipal flood-depth records are not connected, so Max Depth is honestly reported as Not Available.
      </div>
      {summary.episodes.length === 0 ? (
        <div className="text-xs text-[#5C627A] py-4 text-center">No episodes &gt;= 35 mm/day recorded in {summary.year}.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E2DFD3] text-left text-[#5C627A]">
                <th className="py-2 pr-2">Date</th>
                <th className="py-2 pr-2">Episode</th>
                <th className="py-2 pr-2">Rainfall</th>
                <th className="py-2 pr-2">Max Depth</th>
                <th className="py-2">Area / Notes</th>
              </tr>
            </thead>
            <tbody>
              {summary.episodes.map((ep) => (
                <tr key={ep.date} className="border-b border-[#E2DFD3]/60">
                  <td className="py-2 pr-2 font-medium whitespace-nowrap">{ep.date}</td>
                  <td className="py-2 pr-2">{ep.event}</td>
                  <td className="py-2 pr-2 font-semibold">{ep.rainfallMm} mm</td>
                  <td className="py-2 pr-2 text-[#5C627A]">Not Available</td>
                  <td className="py-2 text-[#5C627A]">{ep.areaNotes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
