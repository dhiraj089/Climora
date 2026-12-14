"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { AlertCircle, Calendar, ChevronDown, ChevronUp, History } from "lucide-react"
import type { EnvironmentalLocation } from "@/lib/environment/types"

interface MonthlyRecord {
  year: number
  month: number
  pm25_mean_ug_m3?: number | null
  pm10_mean_ug_m3?: number | null
  air_temp_mean_c?: number | null
  humidity_mean_pct?: number | null
  rainfall_total_mm?: number | null
  wind_speed_mean_kmh?: number | null
}

const YEARS = [2021, 2022, 2023, 2024, 2025] as const
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

interface Props {
  location: EnvironmentalLocation
  mode: "compact" | "full"
  onOpenFullHistory?: () => void
}

export function PureAirHistoryPanel({ location, mode, onOpenFullHistory }: Props) {
  const [selectedYear, setSelectedYear] = useState<number>(2025)
  const [metric, setMetric] = useState<"pm25_mean_ug_m3" | "pm10_mean_ug_m3">("pm25_mean_ug_m3")
  const [records, setRecords] = useState<MonthlyRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [unavailableMsg, setUnavailableMsg] = useState<string | null>(null)
  const [expandedMonth, setExpandedMonth] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      setLoading(true)
      setUnavailableMsg(null)
      try {
        const params = new URLSearchParams({ granularity: "monthly", limit: "120" })
        if (location.historicalCityId) {
          params.set("cityId", location.historicalCityId)
        } else {
          params.set("name", location.cityName)
          params.set("lat", String(location.latitude))
          params.set("lon", String(location.longitude))
        }
        const res = await fetch(`/api/environment/historical?${params.toString()}`, {
          signal: controller.signal,
        })
        const json = await res.json()
        if (!res.ok || !json?.ok || !Array.isArray(json.data?.records)) {
          setRecords([])
          setUnavailableMsg(
            json?.error?.message ??
              `No 2021–2025 synthetic archive records exist for ${location.displayName}.`
          )
        } else {
          setRecords(json.data.records as MonthlyRecord[])
        }
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          setRecords([])
          setUnavailableMsg("Unable to load historical archive records right now.")
        }
      } finally {
        setLoading(false)
      }
    }
    load()
    return () => controller.abort()
  }, [location.historicalCityId, location.cityName, location.latitude, location.longitude, location.displayName])

  const yearRecords = useMemo(() => {
    const byMonth = new Map<number, MonthlyRecord>()
    for (const r of records) {
      if (r.year === selectedYear) byMonth.set(r.month, r)
    }
    return Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1
      const rec = byMonth.get(m)
      const val = rec ? rec[metric] ?? null : null
      return {
        month: m,
        monthLabel: MONTH_NAMES[idx],
        value: typeof val === "number" ? Number(val.toFixed(1)) : null,
        pm25: rec?.pm25_mean_ug_m3 ?? null,
        pm10: rec?.pm10_mean_ug_m3 ?? null,
        temp: rec?.air_temp_mean_c ?? null,
        humidity: rec?.humidity_mean_pct ?? null,
        rain: rec?.rainfall_total_mm ?? null,
        wind: rec?.wind_speed_mean_kmh ?? null,
      }
    })
  }, [records, selectedYear, metric])

  const prevYearAvg = useMemo(() => {
    const prev = records.filter((r) => r.year === selectedYear - 1)
    const vals = prev.map((r) => r[metric]).filter((v): v is number => typeof v === "number")
    if (!vals.length) return null
    return Number((vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(1))
  }, [records, selectedYear, metric])

  const stats = useMemo(() => {
    const vals = yearRecords.map((r) => r.value).filter((v): v is number => v !== null)
    if (!vals.length) return null
    const avg = Number((vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(1))
    const max = Math.max(...vals)
    const min = Math.min(...vals)
    const deltaPrev = prevYearAvg !== null ? Number((avg - prevYearAvg).toFixed(1)) : null
    return { avg, max, min, deltaPrev }
  }, [yearRecords, prevYearAvg])

  const metricLabel = metric === "pm25_mean_ug_m3" ? "PM2.5" : "PM10"

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#E2DDD0] bg-[#FAF8F1] p-6 text-center text-xs text-[#6C757D]">
        Loading 2021–2025 archive for {location.cityName}…
      </div>
    )
  }

  if (unavailableMsg) {
    return (
      <div className="rounded-2xl border border-[#E2DDD0] bg-[#FAF8F1] p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold text-[#8E6319]">
          <AlertCircle size={15} />
          <span>Historical Archive Unavailable for {location.cityName}</span>
        </div>
        <p className="text-xs text-[#6C757D] leading-relaxed">{unavailableMsg}</p>
        <p className="text-[11px] text-[#6C757D]">
          The 2021–2025 synthetic archive covers 20 Indian cities (including Thane, Mumbai, Delhi, Bengaluru, Chennai, Kolkata, Pune, Ahmedabad). Live Open-Meteo air quality remains active for all Indian locations.
        </p>
      </div>
    )
  }

  if (mode === "compact") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6CFA3] bg-[#FBF2DC] px-2.5 py-0.5 text-[10px] font-bold text-[#8E6319]">
            SYNTHETIC ARCHIVE · 2021–2025
          </span>
          <div className="flex items-center gap-1">
            {YEARS.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(yr)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold cursor-pointer ${
                  selectedYear === yr ? "bg-[#788B70] text-white" : "bg-[#EFECE2] text-[#4A4E5A]"
                }`}
              >
                {yr}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-[#F5F2E9] p-2.5 border border-[#E6E1D5]">
            <div className="text-[10px] text-[#6C757D]">{selectedYear} Avg {metricLabel}</div>
            <div className="text-sm font-bold font-mono text-[#30343D]">
              {stats ? `${stats.avg} μg/m³` : "—"}
            </div>
          </div>
          <div className="rounded-xl bg-[#F5F2E9] p-2.5 border border-[#E6E1D5]">
            <div className="text-[10px] text-[#6C757D]">Peak Month</div>
            <div className="text-sm font-bold font-mono text-[#C75045]">
              {stats ? `${stats.max} μg/m³` : "—"}
            </div>
          </div>
          <div className="rounded-xl bg-[#F5F2E9] p-2.5 border border-[#E6E1D5]">
            <div className="text-[10px] text-[#6C757D]">Lowest Month</div>
            <div className="text-sm font-bold font-mono text-[#5C8357]">
              {stats ? `${stats.min} μg/m³` : "—"}
            </div>
          </div>
        </div>

        {onOpenFullHistory && (
          <button
            type="button"
            onClick={onOpenFullHistory}
            className="w-full rounded-xl border border-[#D8D2C3] bg-[#F5F2E9] py-2 text-xs font-semibold text-[#30343D] hover:bg-[#EAE5D7] transition-colors cursor-pointer"
          >
            Explore 12-Month Breakdown & 5-Year Comparison →
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Synthetic Archive Disclaimer Banner */}
      <div className="rounded-2xl border border-[#E6CFA3] bg-[#FBF2DC] p-3.5 text-xs text-[#6B4B12]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold">
            <History size={15} />
            <span>Synthetic Pollution Archive — 2021–2025</span>
          </div>
          <span className="rounded-full bg-[#8E6319] px-2 py-0.5 text-[10px] font-bold text-white">
            SYNTHETIC
          </span>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed">
          Development archive from <code>Weather Data</code> (2021–2025). These values are synthetic regional seasonal patterns, NOT verified historical CPCB monitoring records, and are never combined with live Open-Meteo observations.
        </p>
      </div>

      {/* Controls: Year & Metric */}
      <div className="rounded-2xl border border-[#E2DDD0] bg-[#FAF8F1] p-4 space-y-3 shadow-[0_2px_10px_rgba(48,52,61,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Calendar size={14} className="text-[#788B70] mr-1" />
            {YEARS.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(yr)}
                className={`min-h-[36px] rounded-xl px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  selectedYear === yr
                    ? "bg-[#788B70] text-white"
                    : "bg-[#F0ECE0] text-[#4A4E5A] hover:bg-[#E5E0D0]"
                }`}
              >
                {yr}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "pm25_mean_ug_m3", label: "PM2.5" },
                { id: "pm10_mean_ug_m3", label: "PM10" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                className={`min-h-[36px] rounded-xl px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  metric === m.id
                    ? "bg-[#35394D] text-white"
                    : "bg-[#F0ECE0] text-[#4A4E5A] hover:bg-[#E5E0D0]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Summary KPIs */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            <div className="rounded-xl bg-[#F5F2E9] p-3 border border-[#E6E1D5]">
              <div className="text-[11px] text-[#6C757D]">Annual Avg ({selectedYear})</div>
              <div className="text-base font-bold font-mono text-[#30343D] mt-0.5">
                {stats.avg} <span className="text-[11px] font-normal">μg/m³</span>
              </div>
            </div>
            <div className="rounded-xl bg-[#F5F2E9] p-3 border border-[#E6E1D5]">
              <div className="text-[11px] text-[#6C757D]">Highest Month</div>
              <div className="text-base font-bold font-mono text-[#C75045] mt-0.5">
                {stats.max} <span className="text-[11px] font-normal">μg/m³</span>
              </div>
            </div>
            <div className="rounded-xl bg-[#F5F2E9] p-3 border border-[#E6E1D5]">
              <div className="text-[11px] text-[#6C757D]">Lowest Month</div>
              <div className="text-base font-bold font-mono text-[#5C8357] mt-0.5">
                {stats.min} <span className="text-[11px] font-normal">μg/m³</span>
              </div>
            </div>
            <div className="rounded-xl bg-[#F5F2E9] p-3 border border-[#E6E1D5]">
              <div className="text-[11px] text-[#6C757D]">vs {selectedYear - 1}</div>
              <div className="text-base font-bold font-mono text-[#30343D] mt-0.5">
                {stats.deltaPrev !== null
                  ? `${stats.deltaPrev > 0 ? "+" : ""}${stats.deltaPrev} μg/m³`
                  : "Baseline"}
              </div>
            </div>
          </div>
        )}

        {/* 12-Month Bar Chart */}
        <div className="h-[190px] w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={yearRecords} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E4DFD2" />
              <XAxis dataKey="monthLabel" tick={{ fontSize: 10, fill: "#6C757D" }} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "#6C757D" }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#FAF8F1",
                  border: "1px solid #D8D2C3",
                  borderRadius: "10px",
                  fontSize: "12px",
                }}
                formatter={(val) => [`${val ?? "—"} μg/m³`, `${metricLabel} (Synthetic)`]}
              />
              <Bar dataKey="value" fill="#788B70" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Expandable 12-Month Breakdown */}
      <div className="rounded-2xl border border-[#E2DDD0] bg-[#FAF8F1] p-4 space-y-2 shadow-[0_2px_10px_rgba(48,52,61,0.04)]">
        <h3 className="font-serif text-sm font-bold text-[#30343D]">
          Monthly Breakdown · {selectedYear} ({location.cityName})
        </h3>
        <div className="space-y-1.5">
          {yearRecords.map((m) => {
            const isOpen = expandedMonth === m.month
            return (
              <div key={m.month} className="rounded-xl border border-[#EAE5D7] bg-[#F5F2E9]/70 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedMonth(isOpen ? null : m.month)}
                  className="w-full px-3 py-2.5 flex items-center justify-between text-xs cursor-pointer hover:bg-[#EFECE2]/70"
                >
                  <span className="font-semibold text-[#30343D]">
                    {m.monthLabel} {selectedYear}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-[#30343D]">
                      {m.value !== null ? `${m.value} μg/m³` : "Unavailable"}
                    </span>
                    {isOpen ? <ChevronUp size={14} className="text-[#6C757D]" /> : <ChevronDown size={14} className="text-[#6C757D]" />}
                  </div>
                </button>
                {isOpen && (
                  <div className="border-t border-[#EAE5D7] bg-[#FAF8F1] px-3 py-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div>
                      <span className="text-[#6C757D]">PM2.5:</span>{" "}
                      <strong className="font-mono">{m.pm25 !== null ? `${m.pm25.toFixed(1)} μg/m³` : "—"}</strong>
                    </div>
                    <div>
                      <span className="text-[#6C757D]">PM10:</span>{" "}
                      <strong className="font-mono">{m.pm10 !== null ? `${m.pm10.toFixed(1)} μg/m³` : "—"}</strong>
                    </div>
                    <div>
                      <span className="text-[#6C757D]">Temp:</span>{" "}
                      <strong className="font-mono">{m.temp !== null ? `${m.temp.toFixed(1)} °C` : "—"}</strong>
                    </div>
                    <div>
                      <span className="text-[#6C757D]">Rain:</span>{" "}
                      <strong className="font-mono">{m.rain !== null ? `${m.rain.toFixed(1)} mm` : "—"}</strong>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
