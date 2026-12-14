"use client"

import React, { useEffect, useState } from "react"
import { LocateFixed, MapPin, Search, X } from "lucide-react"
import { requestCurrentDeviceLocation } from "@/lib/environment/geolocation-client"
import {
  ALL_36_INDIA_REGIONS,
  getLocationsForState,
} from "@/lib/environment/india-registry"
import type { EnvironmentalLocation } from "@/lib/environment/types"

export interface SafeHoursSelectedLocation {
  cityId?: string | null
  lat?: number | null
  lon?: number | null
  name: string
  state?: string | null
}

interface Props {
  isOpen: boolean
  currentLocationName: string
  initialStateFilter?: string | null
  onClose: () => void
  onSelect: (loc: SafeHoursSelectedLocation) => void
}

const QUICK_CITIES: SafeHoursSelectedLocation[] = [
  { cityId: "thane", name: "Thane", state: "Maharashtra" },
  { cityId: "mumbai", name: "Mumbai", state: "Maharashtra" },
  { cityId: "delhi", name: "Delhi", state: "Delhi" },
  { cityId: "bengaluru", name: "Bengaluru", state: "Karnataka" },
  { cityId: "chennai", name: "Chennai", state: "Tamil Nadu" },
  { cityId: "hyderabad", name: "Hyderabad", state: "Telangana" },
  { cityId: "kolkata", name: "Kolkata", state: "West Bengal" },
  { cityId: "itanagar", name: "Itanagar", state: "Arunachal Pradesh" },
  { cityId: "leh", name: "Leh", state: "Ladakh" },
  { cityId: "shillong", name: "Shillong", state: "Meghalaya" },
  { cityId: "kavaratti", name: "Kavaratti", state: "Lakshadweep" },
]

export function SafeHoursLocationModal({
  isOpen,
  currentLocationName,
  initialStateFilter,
  onClose,
  onSelect,
}: Props) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<EnvironmentalLocation[]>([])
  const [searching, setSearching] = useState(false)
  const [selectedState, setSelectedState] = useState<string>(initialStateFilter || "")
  const [geoMessage, setGeoMessage] = useState<string | null>(null)
  const [coordInput, setCoordInput] = useState("")
  const [coordError, setCoordError] = useState<string | null>(null)

  useEffect(() => {
    if (initialStateFilter) {
      setSelectedState(initialStateFilter)
    }
  }, [initialStateFilter])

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
    }, 280)
    return () => clearTimeout(timer)
  }, [query, isOpen])

  if (!isOpen) return null

  const stateCities = selectedState ? getLocationsForState(selectedState) : []

  const handleUseGps = async () => {
    setGeoMessage("Requesting location permission...")
    try {
      const fix = await requestCurrentDeviceLocation()
      setGeoMessage(null)
      onSelect({
        lat: fix.latitude,
        lon: fix.longitude,
        name: fix.city ?? fix.suburb ?? fix.locality ?? fix.displayName,
        state: fix.state ?? "India",
      })
      onClose()
    } catch (err) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Location permission was declined or unavailable."
      setGeoMessage(msg)
    }
  }

  const handleCoordinateSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const parts = coordInput.split(/[,\s]+/).filter(Boolean)
    if (parts.length !== 2) {
      setCoordError("Enter latitude, longitude (e.g. 19.2183, 72.9781)")
      return
    }
    const lat = Number(parts[0])
    const lon = Number(parts[1])
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 6 || lat > 38 || lon < 67 || lon > 98) {
      setCoordError("Enter valid Indian coordinates (lat 6–38, lon 67–98).")
      return
    }
    setCoordError(null)
    onSelect({
      lat: Number(lat.toFixed(4)),
      lon: Number(lon.toFixed(4)),
      name: `${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`,
      state: "India",
    })
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center bg-[#30313F]/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Select Safe Hours Location"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-[#DCDDD0] bg-[#F4F1DE] p-6 text-[#30313F] shadow-xl max-h-[88vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#DCDDD0] pb-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#777982]">
              India-Wide Location Selector
            </div>
            <h3 className="mt-1 font-serif text-2xl font-normal text-[#30313F]">
              Choose a city or locality
            </h3>
            <p className="mt-1 text-xs text-[#777982]">
              Currently viewing: <span className="font-semibold text-[#30313F]">{currentLocationName}</span> · Covers all 28 states &amp; 8 union territories.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#777982] hover:bg-[#EAE8DA] hover:text-[#30313F] transition-colors cursor-pointer"
            aria-label="Close location selector"
          >
            <X size={18} />
          </button>
        </div>

        {/* Dynamic Search */}
        <div className="mt-4 space-y-2">
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777982]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any Indian city, town, or locality (e.g. Nashik, Leh, Kochi)..."
              className="w-full rounded-full border border-[#DCDDD0] bg-[#FAF9F1] pl-10 pr-4 py-2 text-sm text-[#30313F] placeholder:text-[#8E9099] focus:border-[#60765B] focus:outline-none"
              autoFocus
            />
          </div>
          {searching && (
            <div className="px-2 text-xs text-[#777982]">Searching India locations...</div>
          )}
          {results.length > 0 && (
            <div className="rounded-xl border border-[#DCDDD0] bg-[#FAF9F1] divide-y divide-[#DCDDD0]/60">
              {results.map((loc) => (
                <button
                  key={loc.locationId}
                  type="button"
                  onClick={() => {
                    onSelect({
                      lat: loc.latitude,
                      lon: loc.longitude,
                      name: loc.cityName,
                      state: loc.stateName,
                    })
                    onClose()
                  }}
                  className="w-full flex items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-[#EAE8DA]/60 transition-colors cursor-pointer"
                >
                  <div>
                    <div className="font-medium text-[#30313F]">{loc.displayName}</div>
                    <div className="text-[11px] text-[#777982]">
                      {loc.latitude.toFixed(2)}°N, {loc.longitude.toFixed(2)}°E
                    </div>
                  </div>
                  <MapPin size={14} className="text-[#60765B] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Browse by State / UT */}
        <div className="mt-5 space-y-2.5 border-t border-[#DCDDD0] pt-4">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="safe-hours-state-select"
              className="text-xs font-semibold uppercase tracking-wider text-[#777982]"
            >
              Browse by State or Union Territory (36)
            </label>
            <button
              type="button"
              onClick={handleUseGps}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCDDD0] bg-[#FAF9F1] px-3 py-1 text-xs font-medium text-[#30313F] hover:bg-[#EAE8DA] transition-colors cursor-pointer"
            >
              <LocateFixed size={13} className="text-[#60765B]" />
              Use my location
            </button>
          </div>
          {geoMessage && <div className="text-xs text-[#777982]">{geoMessage}</div>}
          <select
            id="safe-hours-state-select"
            value={selectedState}
            onChange={(e) => setSelectedState(e.target.value)}
            className="w-full rounded-xl border border-[#DCDDD0] bg-[#FAF9F1] px-3.5 py-2 text-sm text-[#30313F] focus:border-[#60765B] focus:outline-none"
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
              {stateCities.map((c) => (
                <button
                  key={c.locationId}
                  type="button"
                  onClick={() => {
                    onSelect({
                      cityId: c.locationId,
                      lat: c.latitude,
                      lon: c.longitude,
                      name: c.cityName,
                      state: c.stateName,
                    })
                    onClose()
                  }}
                  className="rounded-full border border-[#DCDDD0] bg-[#FAF9F1] px-3 py-1 text-xs font-medium text-[#30313F] hover:border-[#60765B] hover:bg-[#D5E9D6]/50 transition-colors cursor-pointer"
                >
                  {c.cityName}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quick Indian Cities */}
        <div className="mt-5 space-y-2 border-t border-[#DCDDD0] pt-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#777982]">
            Quick Cities Across India
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_CITIES.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => {
                  onSelect(c)
                  onClose()
                }}
                className="rounded-full border border-[#DCDDD0] bg-[#FAF9F1] px-3 py-1 text-xs font-medium text-[#30313F] hover:border-[#60765B] hover:bg-[#D5E9D6]/50 transition-colors cursor-pointer"
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        {/* Direct Coordinates */}
        <form onSubmit={handleCoordinateSubmit} className="mt-5 border-t border-[#DCDDD0] pt-4 space-y-2">
          <label htmlFor="safe-hours-coords" className="block text-xs font-semibold uppercase tracking-wider text-[#777982]">
            Or Enter Coordinates (Latitude, Longitude)
          </label>
          <div className="flex gap-2">
            <input
              id="safe-hours-coords"
              type="text"
              value={coordInput}
              onChange={(e) => {
                setCoordInput(e.target.value)
                if (coordError) setCoordError(null)
              }}
              placeholder="e.g. 19.2183, 72.9781"
              className="flex-1 rounded-full border border-[#DCDDD0] bg-[#FAF9F1] px-3.5 py-1.5 text-xs text-[#30313F] focus:border-[#60765B] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-full bg-[#60765B] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#51654D] transition-colors cursor-pointer"
            >
              Load
            </button>
          </div>
          {coordError && <div className="text-xs text-[#8B2D26]">{coordError}</div>}
        </form>
      </div>
    </div>
  )
}
