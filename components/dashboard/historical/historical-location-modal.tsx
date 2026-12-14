"use client"

import React, { useEffect, useState } from "react"
import { Database, Globe2, MapPin, Search, X } from "lucide-react"
import {
  ALL_36_INDIA_REGIONS,
  getLocationsForState,
} from "@/lib/environment/india-registry"
import type { EnvironmentalLocation } from "@/lib/environment/types"
import type { SupportedArchiveCity } from "@/lib/environment/historical-timeline-types"

export interface HistoricalLocationSelection {
  cityId?: string | null
  lat?: number | null
  lon?: number | null
  name: string
  state?: string | null
}

interface HistoricalLocationModalProps {
  isOpen: boolean
  currentLocationName: string
  supportedArchiveCities: SupportedArchiveCity[]
  onClose: () => void
  onSelect: (loc: HistoricalLocationSelection) => void
}

export function HistoricalLocationModal({
  isOpen,
  currentLocationName,
  supportedArchiveCities,
  onClose,
  onSelect,
}: HistoricalLocationModalProps) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<EnvironmentalLocation[]>([])
  const [searching, setSearching] = useState(false)
  const [selectedState, setSelectedState] = useState("")

  useEffect(() => {
    if (!isOpen) return
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      return
    }
    const timer = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await fetch(
          `/api/environment/locations?q=${encodeURIComponent(q)}&count=8`
        )
        const json = await res.json()
        if (json?.ok && Array.isArray(json.data?.results)) {
          setResults(json.data.results)
        } else {
          setResults([])
        }
      } catch {
        setResults([])
      } finally {
        setSearching(false)
      }
    }, 260)
    return () => clearTimeout(timer)
  }, [query, isOpen])

  if (!isOpen) return null

  const archiveIds = new Set(supportedArchiveCities.map((c) => c.cityId.toLowerCase()))
  const stateCities = selectedState ? getLocationsForState(selectedState) : []

  return (
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center bg-[#28293D]/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Select Climate Echo Location"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-[#DCDAD0] bg-[#FAF9F3] p-5 sm:p-6 text-[#28293D] shadow-xl max-h-[88vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E3D9] pb-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6E7282]">
              Climate Echo · India-Wide Location Selector
            </div>
            <h3 className="mt-1 font-serif text-2xl font-bold text-[#28293D]">
              Choose a monitored city or Indian location
            </h3>
            <p className="mt-1 text-xs text-[#646879]">
              Currently viewing:{" "}
              <span className="font-semibold text-[#28293D]">{currentLocationName}</span> · 20
              cities have local 2021–2025 synthetic archive + satellite proxies; any other Indian
              city loads 2021–2025 Open-Meteo ERA5 reanalysis.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#727686] hover:bg-[#ECEAE0] hover:text-[#28293D] transition-colors cursor-pointer"
            aria-label="Close location selector"
          >
            <X size={18} />
          </button>
        </div>

        {/* Search any Indian city */}
        <div className="mt-4 space-y-2">
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7A7D8B]"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any Indian city, town, or district (e.g. Nashik, Leh, Shimla, Kochi)..."
              className="w-full rounded-full border border-[#DCDAD0] bg-white pl-10 pr-4 py-2 text-sm text-[#28293D] placeholder:text-[#8E919F] focus:border-[#4D6B5C] focus:outline-none"
              autoFocus
            />
          </div>
          {searching && (
            <div className="px-2 text-xs text-[#6E7282]">Searching India locations...</div>
          )}
          {results.length > 0 && (
            <div className="rounded-xl border border-[#E2DFD4] bg-white divide-y divide-[#ECEAE0]">
              {results.map((loc) => {
                const isArchive = Boolean(loc.historicalCityId)
                return (
                  <button
                    key={loc.locationId}
                    type="button"
                    onClick={() => {
                      onSelect({
                        cityId: loc.historicalCityId ?? undefined,
                        lat: loc.latitude,
                        lon: loc.longitude,
                        name: loc.cityName,
                        state: loc.stateName,
                      })
                      onClose()
                    }}
                    className="w-full flex items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-[#F3F1E7] transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="font-semibold text-[#28293D]">{loc.displayName}</div>
                      <div className="text-[11px] text-[#727686]">
                        {loc.latitude.toFixed(2)}°N, {loc.longitude.toFixed(2)}°E
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        isArchive
                          ? "bg-[#EFECE1] text-[#55596B]"
                          : "bg-[#E6EFF8] text-[#2F6299]"
                      }`}
                    >
                      {isArchive ? (
                        <>
                          <Database size={10} />
                          Synthetic Archive
                        </>
                      ) : (
                        <>
                          <Globe2 size={10} />
                          ERA5 Reanalysis
                        </>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* 20 Original Historical Archive Cities */}
        <div className="mt-5 border-t border-[#E5E3D9] pt-4">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7282]">
              20 Archive Cities (2021–2025 Synthetic Weather + Satellite Proxies)
            </span>
            <span className="rounded-full bg-[#EFECE1] px-2 py-0.5 text-[10px] font-semibold text-[#5A5E6F]">
              1,200 Monthly · 36,520 Daily
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {supportedArchiveCities.map((c) => {
              const isSelected = c.city.toLowerCase() === currentLocationName.toLowerCase()
              return (
                <button
                  key={c.cityId}
                  type="button"
                  onClick={() => {
                    onSelect({
                      cityId: c.cityId,
                      lat: c.latitude,
                      lon: c.longitude,
                      name: c.city,
                      state: c.state,
                    })
                    onClose()
                  }}
                  className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                    isSelected
                      ? "border-[#DE7935] bg-[#DE7935] text-white shadow-xs"
                      : "border-[#E3E0D4] bg-white/80 text-[#28293D] hover:bg-[#F3F1E7]"
                  }`}
                >
                  <span className="text-xs font-semibold truncate w-full">{c.city}</span>
                  <span
                    className={`text-[10px] truncate w-full ${
                      isSelected ? "text-white/85" : "text-[#7A7D8B]"
                    }`}
                  >
                    {c.state}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Browse all 36 States & UTs */}
        <div className="mt-5 border-t border-[#E5E3D9] pt-4 space-y-2.5">
          <label
            htmlFor="hist-state-select"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E7282]"
          >
            Browse Any Indian State or Union Territory (36 Regions · Open-Meteo ERA5)
          </label>
          <select
            id="hist-state-select"
            value={selectedState}
            onChange={(e) => setSelectedState(e.target.value)}
            className="w-full rounded-xl border border-[#DCDAD0] bg-white px-3.5 py-2 text-sm text-[#28293D] focus:border-[#4D6B5C] focus:outline-none"
          >
            <option value="">Select a state or union territory...</option>
            {ALL_36_INDIA_REGIONS.map((region) => (
              <option key={region} value={region}>
                {region}
              </option>
            ))}
          </select>

          {stateCities.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {stateCities.map((loc) => {
                const inArchive =
                  Boolean(loc.historicalCityId) ||
                  archiveIds.has(loc.locationId.toLowerCase())
                return (
                  <button
                    key={loc.locationId}
                    type="button"
                    onClick={() => {
                      onSelect({
                        cityId: loc.historicalCityId ?? undefined,
                        lat: loc.latitude,
                        lon: loc.longitude,
                        name: loc.cityName,
                        state: loc.stateName,
                      })
                      onClose()
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#DCDAD0] bg-white px-3 py-1.5 text-xs font-medium text-[#28293D] hover:bg-[#F3F1E7] transition-colors cursor-pointer"
                  >
                    <MapPin size={11} className="text-[#4D6B5C]" />
                    <span>{loc.cityName}</span>
                    <span className="text-[10px] text-[#7A7D8B]">
                      {inArchive ? "· Archive" : "· ERA5"}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
