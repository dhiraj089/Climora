"use client"

import React, { useEffect, useState, useMemo } from "react"
import type { HeatPulseCityReading } from "@/lib/environment/heat-pulse"

interface IndiaStatePath {
  id: string
  name: string
  path: string
}

interface IndiaMapDataset {
  label: string
  viewBox: string
  locations: IndiaStatePath[]
}

interface Props {
  cities: HeatPulseCityReading[]
  selectedCityId: string | null
  selectedState: string | null
  coverageCaption?: string
  legendLabel?: string
  compact?: boolean
  onSelectCity: (city: HeatPulseCityReading) => void
  onSelectState: (stateName: string) => void
}

/** Maps @svg-maps/india path names to canonical 36-region Indian State/UT names. */
function canonicalizeSvgStateName(svgName: string): string {
  const lower = svgName.trim().toLowerCase()
  if (lower === "dadra and nagar haveli" || lower === "daman and diu") {
    return "Dadra and Nagar Haveli and Daman and Diu"
  }
  return svgName
}

function isSvgPathMatchingSelectedState(svgName: string, selectedState: string | null): boolean {
  if (!selectedState) return false
  const sel = selectedState.trim().toLowerCase()
  const canon = canonicalizeSvgStateName(svgName).toLowerCase()
  if (canon === sel) return true
  // @svg-maps/india predates the 2019 J&K / Ladakh split, so jk path covers both
  if (svgName.trim().toLowerCase() === "jammu and kashmir" && sel === "ladakh") return true
  return false
}

/**
 * Projects India lat/lon onto the @svg-maps/india 612x696 viewBox.
 */
function projectIndiaCoords(lat: number, lon: number): { x: number; y: number } {
  const x = ((lon - 68.1) / 29.3) * 612
  const y = ((37.6 - lat) / 30.85) * 696
  return {
    x: Math.max(12, Math.min(600, x)),
    y: Math.max(12, Math.min(684, y)),
  }
}

/**
 * Maps live 2m air temperature (°C) to the reference green -> yellow -> orange -> red ramp.
 */
function getTempColor(tempC: number | null): string {
  if (tempC === null) return "#83A99A"
  if (tempC >= 40) return "#B91C1C"
  if (tempC >= 36) return "#DC4A2D"
  if (tempC >= 32) return "#E77C32"
  if (tempC >= 28) return "#F2B644"
  if (tempC >= 24) return "#9CC25B"
  return "#4D9468"
}

export function HeatPulseIndiaMap({
  cities,
  selectedCityId,
  selectedState,
  coverageCaption,
  legendLabel = "Air Temp (°C)",
  compact = false,
  onSelectCity,
  onSelectState,
}: Props) {
  const [mapData, setMapData] = useState<IndiaMapDataset | null>(null)
  const [hoveredCity, setHoveredCity] = useState<HeatPulseCityReading | null>(null)
  const [hoveredState, setHoveredState] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    fetch("/assets/intro/maps/india-map-data.json")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: IndiaMapDataset | null) => {
        if (active && json) setMapData(json)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  // Compute state-level monitored city averages ONLY for subtle hover context (never fabricated nationwide)
  const stateCityMap = useMemo(() => {
    const map = new Map<string, HeatPulseCityReading[]>()
    for (const c of cities) {
      const key = c.state.toLowerCase()
      const list = map.get(key) ?? []
      list.push(c)
      map.set(key, list)
    }
    return map
  }, [cities])

  const projectedCities = useMemo(() => {
    return cities.map((c) => ({
      city: c,
      pos: projectIndiaCoords(c.latitude, c.longitude),
      color: getTempColor(c.temperatureC),
    }))
  }, [cities])

  if (!mapData) {
    return (
      <div className={`flex ${compact ? "h-[162px]" : "h-[240px]"} w-full items-center justify-center rounded-xl bg-[#F3F1E7]/60 text-[11px] text-[#6B707B]`}>
        Loading India vector map...
      </div>
    )
  }

  return (
    <div className={`relative flex flex-col items-center justify-between w-full h-full ${compact ? "min-h-[162px]" : "min-h-[245px]"}`}>
      <div className={`relative flex w-full flex-1 items-center ${compact ? "justify-start pl-0.5 pr-9" : "justify-center"}`}>
        <svg
          viewBox={mapData.viewBox}
          className={`${compact ? "h-[154px] w-full max-w-[140px]" : "h-[228px] w-full max-w-[240px]"} select-none overflow-visible`}
          role="img"
          aria-label="Interactive vector map of India displaying live monitored city air temperatures"
        >
          <defs>
            <filter id="hpCityGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Indian state boundaries */}
          <g>
            {mapData.locations.map((loc) => {
              const canonicalName = canonicalizeSvgStateName(loc.name)
              const isSelectedState = isSvgPathMatchingSelectedState(loc.name, selectedState)
              const isHovered = hoveredState === canonicalName
              const stateCities = stateCityMap.get(canonicalName.toLowerCase()) ?? []
              const hasMonitored = stateCities.length > 0

              let fill = "#E6EBE0"
              if (isSelectedState) fill = "#D4E4D7"
              else if (isHovered) fill = "#DCE6D9"
              else if (hasMonitored) fill = "#EDF0E3"

              return (
                <path
                  key={loc.id}
                  d={loc.path}
                  fill={fill}
                  stroke={isSelectedState ? "#376653" : "#C9D0C2"}
                  strokeWidth={isSelectedState ? 1.8 : 0.85}
                  strokeLinejoin="round"
                  className="cursor-pointer transition-colors duration-200"
                  onMouseEnter={() => setHoveredState(canonicalName)}
                  onMouseLeave={() => setHoveredState(null)}
                  onClick={() => onSelectState(canonicalName)}
                />
              )
            })}
          </g>

          {/* Live monitored city markers (honest point measurements, not interpolated nationwide LST) */}
          <g>
            {projectedCities.map(({ city, pos, color }) => {
              const isSelected = selectedCityId === city.cityId
              const isHovered = hoveredCity?.cityId === city.cityId
              return (
                <g
                  key={city.cityId}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredCity(city)}
                  onMouseLeave={() => setHoveredCity(null)}
                  onClick={(e) => {
                    e.stopPropagation()
                    onSelectCity(city)
                  }}
                >
                  {/* Soft thermal halo */}
                  <circle
                    r={isSelected || isHovered ? 20 : 14}
                    fill={color}
                    fillOpacity={isSelected || isHovered ? 0.36 : 0.22}
                    className="transition-all duration-200"
                  />
                  {/* Core marker */}
                  <circle
                    r={isSelected || isHovered ? 9.5 : 6.8}
                    fill={color}
                    stroke="#FAF9F3"
                    strokeWidth={isSelected ? 2.8 : 1.8}
                    filter="url(#hpCityGlow)"
                    className="transition-all duration-200"
                  />
                </g>
              )
            })}
          </g>
        </svg>

        {/* Vertical Temperature Legend (matching reference bottom-right bar) */}
        <div className={`absolute right-0 bottom-1 flex flex-col items-end ${compact ? "gap-0.5" : "gap-1"} select-none`}>
          <span className={`${compact ? "text-[7.5px]" : "text-[9px]"} font-bold text-[#242536] tracking-tight`}>
            {legendLabel}
          </span>
          <div className="flex items-stretch gap-1">
            <div
              className={`${compact ? "w-2" : "w-2.5"} rounded-full border border-[#E0E1D7]`}
              style={{
                height: compact ? "64px" : "88px",
                background:
                  "linear-gradient(to bottom, #B91C1C 0%, #DC4A2D 22%, #E77C32 45%, #F2B644 68%, #9CC25B 85%, #4D9468 100%)",
              }}
            />
            <div className={`flex flex-col justify-between ${compact ? "text-[7px]" : "text-[8.5px]"} font-medium text-[#5A5F6B] leading-none py-0.5 tabular-nums`}>
              <span>{compact ? "> 40" : "≥ 40"}</span>
              <span>36–40</span>
              <span>32–36</span>
              <span>28–32</span>
              <span>24–28</span>
              <span>&lt; 24</span>
            </div>
          </div>
        </div>

        {/* Floating Tooltip */}
        {(hoveredCity || hoveredState) && (
          <div className="pointer-events-none absolute left-1 top-1 z-20 max-w-[175px] rounded-lg border border-[#E0E1D7] bg-[#FAF9F3]/95 px-2.5 py-1.5 shadow-md backdrop-blur-sm transition-opacity duration-150">
            {hoveredCity ? (
              <div className="space-y-0.5">
                <div className="text-[11px] font-bold text-[#242536] leading-tight">
                  {hoveredCity.city}
                </div>
                <div className="text-[9.5px] text-[#6B707B]">{hoveredCity.state}</div>
                <div className="flex items-center gap-1.5 pt-0.5">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: getTempColor(hoveredCity.temperatureC) }}
                  />
                  <span className="text-[11px] font-bold text-[#242536] tabular-nums">
                    {hoveredCity.temperatureC !== null ? `${hoveredCity.temperatureC}°C` : "N/A"}
                  </span>
                  <span className="text-[9px] text-[#6B707B]">Air Temp</span>
                </div>
                <div className="text-[8.5px] text-[#6B707B]">
                  Stress: {hoveredCity.heatStressLevel} · Open-Meteo NWP
                </div>
                {hoveredCity.currentTime && (
                  <div className="text-[8px] text-[#7A7F8A]">
                    Updated: {hoveredCity.currentTime.replace("T", " ")} IST · Click to focus
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-0.5">
                <div className="text-[11px] font-bold text-[#242536] leading-tight">
                  {hoveredState}
                </div>
                <div className="text-[9px] text-[#6B707B]">
                  {(stateCityMap.get((hoveredState ?? "").toLowerCase())?.length ?? 0) > 0
                    ? `${stateCityMap.get((hoveredState ?? "").toLowerCase())!.length} sampled location(s) · Click to view state`
                    : "Click to load state monitoring"}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Honest coverage & attribution caption */}
      {!compact && (
        <div className="mt-1.5 flex w-full items-center justify-between text-[9.5px] text-[#6B707B] border-t border-[#E0E1D7]/70 pt-1.5">
          <span className="truncate" title="Spatial satellite LST rasters are not yet configured; displaying authentic live 2m air temperatures at sampled monitoring locations.">
            {coverageCaption ?? `${cities.length} monitored locations · Spatial LST N/A`}
          </span>
          <span className="shrink-0 text-[8.5px] opacity-75">Vector: @svg-maps/india</span>
        </div>
      )}
    </div>
  )
}
