"use client"

import React, { useEffect, useState } from "react"
import { Search, MapPin, X, Globe2, Database } from "lucide-react"
import {
  ALL_36_INDIA_REGIONS,
  getLocationsForState,
} from "@/lib/environment/india-registry"
import type { EnvironmentalLocation } from "@/lib/environment/types"

export interface MapLocationPick {
  cityId?: string | null
  state?: string | null
  lat?: number | null
  lon?: number | null
  name: string
}

interface MapLocationModalProps {
  isOpen: boolean
  currentLabel: string
  onClose: () => void
  onPick: (pick: MapLocationPick) => void
}

const FEATURED_CITIES: MapLocationPick[] = [
  { cityId: "delhi", state: "Delhi", name: "Delhi" },
  { cityId: "mumbai", state: "Maharashtra", name: "Mumbai" },
  { cityId: "thane", state: "Maharashtra", name: "Thane" },
  { cityId: "jaipur", state: "Rajasthan", name: "Jaipur" },
  { cityId: "bengaluru", state: "Karnataka", name: "Bengaluru" },
  { cityId: "chennai", state: "Tamil Nadu", name: "Chennai" },
  { cityId: "kolkata", state: "West Bengal", name: "Kolkata" },
  { cityId: "hyderabad", state: "Telangana", name: "Hyderabad" },
  { cityId: "itanagar", state: "Arunachal Pradesh", name: "Itanagar" },
  { cityId: "leh", state: "Ladakh", name: "Leh" },
  { cityId: "port-blair", state: "Andaman and Nicobar Islands", name: "Port Blair" },
  { cityId: "thiruvananthapuram", state: "Kerala", name: "Thiruvananthapuram" },
]

export function MapLocationModal({
  isOpen,
  currentLabel,
  onClose,
  onPick,
}: MapLocationModalProps) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<EnvironmentalLocation[]>([])
  const [searching, setSearching] = useState(false)
  const [browseState, setBrowseState] = useState("")

  useEffect(() => {
    if (!isOpen) return
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setResults([])
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await fetch(
          `/api/environment/locations?q=${encodeURIComponent(trimmed)}&count=10`,
          { signal: controller.signal }
        )
        const json = await res.json()
        if (json?.ok && Array.isArray(json.data?.results)) {
          setResults(json.data.results)
        } else {
          setResults([])
        }
      } catch {
        if (!controller.signal.aborted) setResults([])
      } finally {
        if (!controller.signal.aborted) setSearching(false)
      }
    }, 250)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, isOpen])

  if (!isOpen) return null

  const stateCities = browseState ? getLocationsForState(browseState) : []

  return (
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center bg-[#262739]/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Change Map Location"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-[#DCD7C9] bg-[#FAF9F3] p-5 text-[#262739] shadow-2xl max-h-[86vh] overflow-y-auto space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E1D5] pb-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#52745D]">
              India-Wide Geospatial Location Search (28 States &amp; 8 UTs)
            </div>
            <h3 className="mt-0.5 font-serif text-xl font-bold">
              Select City, Town, District or Locality
            </h3>
            <p className="text-xs text-[#646879] mt-0.5">
              Current selection: <span className="font-semibold text-[#262739]">{currentLabel}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DCD8CB] p-1.5 text-[#5C6070] hover:bg-[#EFECE1] cursor-pointer"
            aria-label="Close location modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Live Open-Meteo Geocoding Search */}
        <div className="relative">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#75798A]"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any Indian city, town, district, or locality (e.g. Nashik, Leh, Kochi, Itanagar)..."
            autoFocus
            className="w-full rounded-xl border border-[#D7D2C4] bg-white pl-9 pr-3 py-2.5 text-xs text-[#262739] placeholder:text-[#8A8E9E] focus:outline-none focus:border-[#52745D]"
          />
        </div>

        {/* Live Search Results */}
        {query.trim().length >= 2 && (
          <div className="rounded-xl border border-[#E4E0D3] bg-white p-2.5 space-y-1.5">
            <div className="flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-wider text-[#6A6E7E]">
              <span>Geocoding Search Results</span>
              {searching && <span className="text-[#E47734]">Searching…</span>}
            </div>
            {results.length > 0 ? (
              <div className="divide-y divide-[#F0ECE0] max-h-52 overflow-y-auto">
                {results.map((loc) => (
                  <button
                    key={`${loc.locationId}-${loc.latitude}-${loc.longitude}`}
                    type="button"
                    onClick={() => {
                      onPick({
                        cityId: loc.historicalCityId ?? null,
                        state: loc.stateName,
                        lat: loc.latitude,
                        lon: loc.longitude,
                        name: loc.cityName,
                      })
                      onClose()
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2 py-2 text-left hover:bg-[#F3F1E7] rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin size={14} className="text-[#E47734] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#262739] truncate">
                          {loc.cityName}
                          {loc.stateName ? `, ${loc.stateName}` : ""}
                        </div>
                        <div className="text-[10px] text-[#6A6E7E] font-mono">
                          {loc.latitude.toFixed(4)}°N, {loc.longitude.toFixed(4)}°E
                          {loc.elevationMeters !== null ? ` · Elev ${loc.elevationMeters}m` : ""}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFECE1] px-2 py-0.5 text-[9.5px] font-semibold text-[#4B4F62] shrink-0">
                      {loc.historicalCityId ? (
                        <>
                          <Database size={10} /> Archive + Live
                        </>
                      ) : (
                        <>
                          <Globe2 size={10} /> Live + ERA5
                        </>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              !searching && (
                <div className="py-3 text-center text-xs text-[#6B6F80]">
                  No Indian locations found for &ldquo;{query}&rdquo;.
                </div>
              )
            )}
          </div>
        )}

        {/* Quick Featured Locations (covering all corners of India) */}
        <div className="space-y-2">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#6A6E7E]">
            Quick Jump Across India
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FEATURED_CITIES.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => {
                  onPick(c)
                  onClose()
                }}
                className="rounded-full border border-[#DCD7C9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3D405B] hover:border-[#52745D] hover:bg-[#EFF5F1] transition-colors cursor-pointer"
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        {/* Browse by State / Union Territory */}
        <div className="space-y-2 border-t border-[#E5E1D5] pt-3">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6A6E7E]">
            Browse by State or Union Territory (36 Regions)
          </label>
          <select
            value={browseState}
            onChange={(e) => setBrowseState(e.target.value)}
            className="w-full rounded-lg border border-[#D7D2C4] bg-white px-3 py-2 text-xs text-[#262739] focus:outline-none focus:border-[#52745D]"
          >
            <option value="">Select a State / UT…</option>
            {ALL_36_INDIA_REGIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          {stateCities.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {stateCities.map((loc) => (
                <button
                  key={loc.locationId}
                  type="button"
                  onClick={() => {
                    onPick({
                      cityId: loc.locationId,
                      state: loc.stateName,
                      lat: loc.latitude,
                      lon: loc.longitude,
                      name: loc.cityName,
                    })
                    onClose()
                  }}
                  className="rounded-lg border border-[#DCD7C9] bg-[#F3F1E7] px-2.5 py-1 text-[11px] font-semibold text-[#262739] hover:border-[#52745D] hover:bg-[#E7F0EA] transition-colors cursor-pointer"
                >
                  {loc.cityName}
                  {loc.isCapital ? " ★" : ""}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
