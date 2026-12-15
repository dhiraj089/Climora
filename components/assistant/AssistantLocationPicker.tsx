"use client"

import React, { useState, useEffect, useRef } from "react"
import { MapPin, Navigation, Search, Loader2, Globe, X, Check } from "lucide-react"
import {
  requestCurrentDeviceLocation,
  type GeolocationFailure,
} from "@/lib/environment/geolocation-client"
import type { AssistantLocationInput } from "@/lib/assistant/types"

const QUICK_INDIA_CITIES: AssistantLocationInput[] = [
  { mode: "selected", locationId: "mumbai", cityName: "Mumbai", stateName: "Maharashtra", displayName: "Mumbai, Maharashtra", latitude: 19.076, longitude: 72.8777 },
  { mode: "selected", locationId: "new-delhi", cityName: "New Delhi", stateName: "Delhi", displayName: "New Delhi, Delhi", latitude: 28.6139, longitude: 77.209 },
  { mode: "selected", locationId: "bengaluru", cityName: "Bengaluru", stateName: "Karnataka", displayName: "Bengaluru, Karnataka", latitude: 12.9716, longitude: 77.5946 },
  { mode: "selected", locationId: "chennai", cityName: "Chennai", stateName: "Tamil Nadu", displayName: "Chennai, Tamil Nadu", latitude: 13.0827, longitude: 80.2707 },
  { mode: "selected", locationId: "kolkata", cityName: "Kolkata", stateName: "West Bengal", displayName: "Kolkata, West Bengal", latitude: 22.5726, longitude: 88.3639 },
  { mode: "selected", locationId: "ahmedabad", cityName: "Ahmedabad", stateName: "Gujarat", displayName: "Ahmedabad, Gujarat", latitude: 23.0225, longitude: 72.5714 },
  { mode: "selected", locationId: "srinagar", cityName: "Srinagar", stateName: "Jammu and Kashmir", displayName: "Srinagar, Jammu and Kashmir", latitude: 34.0837, longitude: 74.7973 },
  { mode: "selected", locationId: "leh", cityName: "Leh", stateName: "Ladakh", displayName: "Leh, Ladakh", latitude: 34.1526, longitude: 77.5771 },
  { mode: "selected", locationId: "kochi", cityName: "Kochi", stateName: "Kerala", displayName: "Kochi, Kerala", latitude: 9.9312, longitude: 76.2673 },
  { mode: "selected", locationId: "guwahati", cityName: "Guwahati", stateName: "Assam", displayName: "Guwahati, Assam", latitude: 26.1445, longitude: 91.7362 },
  { mode: "selected", locationId: "thane", cityName: "Thane", stateName: "Maharashtra", displayName: "Thane, Maharashtra", latitude: 19.2183, longitude: 72.9781 },
]

interface SearchResultItem {
  locationId: string
  cityName: string
  stateName: string | null
  displayName: string
  latitude: number
  longitude: number
}

interface AssistantLocationPickerProps {
  currentLocation: AssistantLocationInput
  onSelectLocation: (loc: AssistantLocationInput) => void
  onClose: () => void
}

export function AssistantLocationPicker({
  currentLocation,
  onSelectLocation,
  onClose,
}: AssistantLocationPickerProps) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchResultItem[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [geoError, setGeoError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setResults([])
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setIsSearching(true)
      try {
        const res = await fetch(
          `/api/environment/locations?q=${encodeURIComponent(trimmed)}&limit=8`,
          { signal: controller.signal }
        )
        if (!res.ok) return
        const json = await res.json()
        const list = Array.isArray(json?.data) ? json.data : []
        setResults(
          list.map((item: SearchResultItem) => ({
            locationId: item.locationId,
            cityName: item.cityName,
            stateName: item.stateName ?? null,
            displayName: item.displayName,
            latitude: item.latitude,
            longitude: item.longitude,
          }))
        )
      } catch {
        // Ignore abort/network errors during typing
      } finally {
        setIsSearching(false)
      }
    }, 280)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  const handleUseGps = async () => {
    setGeoError(null)
    setIsLocating(true)
    try {
      const fix = await requestCurrentDeviceLocation()
      onSelectLocation({
        mode: "gps",
        locationId: `gps-${fix.latitude.toFixed(3)}-${fix.longitude.toFixed(3)}`,
        cityName: fix.city ?? fix.locality ?? "Current Location",
        stateName: fix.state,
        displayName: fix.displayName,
        latitude: fix.latitude,
        longitude: fix.longitude,
      })
      onClose()
    } catch (err) {
      const failure = err as GeolocationFailure
      setGeoError(
        failure?.code === "PERMISSION_DENIED"
          ? "Location permission was denied. Please search or pick a city below."
          : failure?.message || "Unable to detect GPS location. Choose a city manually below."
      )
    } finally {
      setIsLocating(false)
    }
  }

  return (
    <div className="border-b border-[#84A59D]/25 bg-[#FBF9F2] px-3.5 py-3 space-y-2.5 shadow-inner">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[#2F5D50] flex items-center gap-1.5">
          <MapPin size={13} /> Select Assistant Location
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-[#5C627A] hover:bg-[#E8EFEA] hover:text-[#2F5D50]"
          aria-label="Close location picker"
        >
          <X size={14} />
        </button>
      </div>

      {/* GPS + National buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleUseGps}
          disabled={isLocating}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-[#84A59D]/40 bg-[#EEF3EE] px-2.5 py-2 text-xs font-medium text-[#2F5D50] hover:bg-[#DFECE4] disabled:opacity-60 transition-colors"
        >
          {isLocating ? <Loader2 size={13} className="animate-spin" /> : <Navigation size={13} />}
          <span>{isLocating ? "Locating..." : "Use My GPS"}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onSelectLocation({
              mode: "national",
              locationId: "national-india",
              cityName: "India",
              stateName: null,
              displayName: "India (National Overview)",
            })
            onClose()
          }}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-[#84A59D]/35 bg-white px-2.5 py-2 text-xs font-medium text-[#3D405B] hover:bg-[#F4F1DE] transition-colors"
        >
          <Globe size={13} className="text-[#84A59D]" />
          <span>India Overview</span>
        </button>
      </div>

      {geoError && (
        <p className="rounded-lg bg-[#FCE8DC] px-2.5 py-1.5 text-[11px] text-[#9A4020]">
          {geoError}
        </p>
      )}

      {/* Search any Indian city */}
      <div className="flex items-center gap-2 rounded-xl border border-[#84A59D]/35 bg-white px-2.5 py-1.5 focus-within:border-[#2F5D50]">
        <Search size={13} className="text-[#84A59D] shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search any Indian city, town or district..."
          className="flex-1 bg-transparent text-xs text-[#3D405B] placeholder-[#8A8F9E] outline-none"
        />
        {isSearching && <Loader2 size={12} className="animate-spin text-[#84A59D]" />}
      </div>

      {/* Search results or quick cities */}
      {results.length > 0 ? (
        <div className="max-h-36 overflow-y-auto space-y-1 custom-scrollbar">
          {results.map((item) => (
            <button
              key={item.locationId}
              type="button"
              onClick={() => {
                onSelectLocation({
                  mode: "selected",
                  locationId: item.locationId,
                  cityName: item.cityName,
                  stateName: item.stateName,
                  displayName: item.displayName,
                  latitude: item.latitude,
                  longitude: item.longitude,
                })
                onClose()
              }}
              className="w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-[#3D405B] hover:bg-[#EEF3EE] transition-colors"
            >
              <span>{item.displayName}</span>
              {currentLocation.locationId === item.locationId && (
                <Check size={13} className="text-[#2F5D50]" />
              )}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto custom-scrollbar">
          {QUICK_INDIA_CITIES.map((city) => {
            const active = currentLocation.locationId === city.locationId
            return (
              <button
                key={city.locationId}
                type="button"
                onClick={() => {
                  onSelectLocation(city)
                  onClose()
                }}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "bg-[#2F5D50] text-white"
                    : "border border-[#84A59D]/30 bg-white text-[#3D405B] hover:bg-[#EEF3EE]"
                }`}
              >
                {city.cityName}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
