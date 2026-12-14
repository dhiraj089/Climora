"use client"

import React, { useEffect, useRef, useState, useMemo } from "react"
import * as maplibregl from "maplibre-gl"
import "maplibre-gl/dist/maplibre-gl.css"
import {
  Plus,
  Minus,
  Crosshair,
  Maximize2,
  Minimize2,
  Flame,
  Snowflake,
  CloudRain,
  Waves,
  Wind,
  Layers,
  ChevronDown,
  ChevronUp,
  Map as MapIcon,
} from "lucide-react"
import type {
  RiskHazardFilter,
  RiskHorizonScope,
  RiskHotspotPoint,
  RiskSeverity,
  RiskSingleHazard,
} from "@/lib/environment/risk-horizon-types"

export interface RiskHorizonMapProps {
  hotspots: RiskHotspotPoint[]
  scope: RiskHorizonScope
  riskFilter: RiskHazardFilter
  selectedHotspotId: string | null
  focusTarget: { latitude: number; longitude: number; zoom?: number; seq: number } | null
  userLocation: { latitude: number; longitude: number; label: string } | null
  isMobile?: boolean
  isExpanded?: boolean
  onToggleExpand?: () => void
  onScopeChange: (scope: RiskHorizonScope) => void
  onSelectHotspot: (hotspot: RiskHotspotPoint) => void
  onRecenter: () => void
}

const INDIA_CENTER: [number, number] = [79.4, 22.3]

const SEVERITY_HEX: Record<RiskSeverity, string> = {
  critical: "#E53935",
  high: "#F57C00",
  moderate: "#FBC02D",
  low: "#66BB6A",
  not_assessed: "#94A3B8",
}

const HAZARD_GLOW_HEX: Record<RiskSingleHazard | "combined", string> = {
  heat: "#FF6B1A",
  cold: "#38BDF8",
  rain: "#2563EB",
  flood: "#06B6D4",
  air_quality: "#8B5CF6",
  combined: "#EAB308",
}

function buildSatelliteStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      "esri-satellite": {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        maxzoom: 18,
        attribution: "Esri, Maxar, Earthstar Geographics",
      },
      "esri-boundaries": {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        maxzoom: 18,
        attribution: "Esri Reference",
      },
    },
    layers: [
      {
        id: "base-satellite",
        type: "raster",
        source: "esri-satellite",
        paint: {
          "raster-saturation": 0.14,
          "raster-contrast": 0.08,
          "raster-brightness-min": 0.04,
        },
      },
      {
        id: "base-boundaries",
        type: "raster",
        source: "esri-boundaries",
        paint: {
          "raster-opacity": 0.92,
        },
      },
    ],
  }
}

function getMarkerSvg(hazard: RiskSingleHazard | "combined"): string {
  switch (hazard) {
    case "heat":
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`
    case "cold":
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="2" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="22"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/><path d="m16 4-4 4-4-4"/><path d="m8 20 4-4 4 4"/></svg>`
    case "rain":
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/></svg>`
    case "flood":
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/></svg>`
    case "air_quality":
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/></svg>`
    default:
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`
  }
}

export function RiskHorizonMapImpl({
  hotspots,
  scope,
  riskFilter,
  selectedHotspotId,
  focusTarget,
  userLocation,
  isMobile = false,
  isExpanded = false,
  onToggleExpand,
  onScopeChange,
  onSelectHotspot,
  onRecenter,
}: RiskHorizonMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markersRef = useRef<maplibregl.Marker[]>([])
  const userMarkerRef = useRef<maplibregl.Marker | null>(null)
  const [mapReady, setMapReady] = useState(false)
  const [legendOpen, setLegendOpen] = useState(!isMobile)
  const lastScopeRef = useRef<RiskHorizonScope>(scope)
  const lastFocusSeqRef = useRef<number>(0)

  // Filter hotspots by riskFilter
  const visibleHotspots = useMemo(() => {
    if (riskFilter === "all") return hotspots
    if (riskFilter === "combined") {
      return hotspots.filter((h) => h.isCombined)
    }
    return hotspots.filter(
      (h) =>
        h.activeHazards.includes(riskFilter) ||
        h.dominantHazard === riskFilter ||
        h.isLiveUserLocation
    )
  }, [hotspots, riskFilter])

  // Build GeoJSON for glowing risk zones layer
  const glowGeoJson = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(() => {
    return {
      type: "FeatureCollection",
      features: visibleHotspots.map((h) => {
        const displayHazard: RiskSingleHazard | "combined" =
          riskFilter !== "all" && riskFilter !== "combined"
            ? riskFilter
            : h.isCombined
            ? "combined"
            : h.dominantHazard

        const sevForFilter: RiskSeverity =
          riskFilter !== "all" && riskFilter !== "combined"
            ? h.assessments[riskFilter]?.severity ?? h.severity
            : h.severity

        const weight =
          sevForFilter === "critical"
            ? 1.0
            : sevForFilter === "high"
            ? 0.78
            : sevForFilter === "moderate"
            ? 0.55
            : 0.25

        return {
          type: "Feature",
          geometry: {
            type: "Point",
            coordinates: [h.longitude, h.latitude],
          },
          properties: {
            locationId: h.locationId,
            cityName: h.cityName,
            glowColor: HAZARD_GLOW_HEX[displayHazard],
            severityColor: SEVERITY_HEX[sevForFilter],
            weight,
            isSelected: h.locationId === selectedHotspotId ? 1 : 0,
          },
        }
      }),
    }
  }, [visibleHotspots, riskFilter, selectedHotspotId])

  // Initialize MapLibre once (never recreate on data refresh!)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildSatelliteStyle(),
      center: INDIA_CENTER,
      zoom: isMobile ? 3.55 : 4.15,
      minZoom: 3,
      maxZoom: 15,
      attributionControl: false,
    })

    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-right"
    )
    map.addControl(
      new maplibregl.ScaleControl({ maxWidth: 96, unit: "metric" }),
      "bottom-right"
    )

    map.on("load", () => {
      map.addSource("risk-zones", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      })

      // Outer atmospheric radial glow layer
      map.addLayer({
        id: "risk-zones-outer-glow",
        type: "circle",
        source: "risk-zones",
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3.5, ["*", ["get", "weight"], 46],
            6, ["*", ["get", "weight"], 62],
            10, ["*", ["get", "weight"], 88],
          ],
          "circle-color": ["get", "glowColor"],
          "circle-opacity": [
            "interpolate",
            ["linear"],
            ["get", "weight"],
            0.2, 0.22,
            0.55, 0.45,
            0.8, 0.62,
            1.0, 0.74,
          ],
          "circle-blur": 1.0,
        },
      })

      // Inner luminous core layer
      map.addLayer({
        id: "risk-zones-inner-glow",
        type: "circle",
        source: "risk-zones",
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3.5, ["*", ["get", "weight"], 18],
            6, ["*", ["get", "weight"], 26],
            10, ["*", ["get", "weight"], 36],
          ],
          "circle-color": ["get", "severityColor"],
          "circle-opacity": 0.65,
          "circle-blur": 0.65,
        },
      })

      // Interactive dot for lower-severity monitored stations
      map.addLayer({
        id: "risk-zones-dots",
        type: "circle",
        source: "risk-zones",
        paint: {
          "circle-radius": [
            "case",
            ["==", ["get", "isSelected"], 1],
            7,
            4.5,
          ],
          "circle-color": ["get", "severityColor"],
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 1.5,
        },
      })

      map.on("click", "risk-zones-dots", (e) => {
        const feat = e.features?.[0]
        const locId = feat?.properties?.locationId
        if (!locId) return
        const found = visibleHotspots.find((h) => h.locationId === locId)
        if (found) onSelectHotspot(found)
      })
      map.on("mouseenter", "risk-zones-dots", () => {
        map.getCanvas().style.cursor = "pointer"
      })
      map.on("mouseleave", "risk-zones-dots", () => {
        map.getCanvas().style.cursor = ""
      })

      setMapReady(true)
    })

    mapRef.current = map
    return () => {
      markersRef.current.forEach((m) => m.remove())
      markersRef.current = []
      userMarkerRef.current?.remove()
      userMarkerRef.current = null
      map.remove()
      mapRef.current = null
      setMapReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Resize map when container expands/collapses
  useEffect(() => {
    if (!mapRef.current) return
    const t = setTimeout(() => mapRef.current?.resize(), 120)
    return () => clearTimeout(t)
  }, [isExpanded, isMobile])

  // Update GeoJSON source & glowing icon markers whenever data/filter changes
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const src = map.getSource("risk-zones") as maplibregl.GeoJSONSource | undefined
    if (src) {
      src.setData(glowGeoJson)
    }

    // Clear old icon markers
    markersRef.current.forEach((m) => m.remove())
    markersRef.current = []

    // Render crisp glowing icon badges for the top elevated hotspots (capped to 14 to stay fast on mobile)
    const iconCandidates = visibleHotspots
      .filter((h) => h.severity === "critical" || h.severity === "high" || h.severity === "moderate" || h.locationId === selectedHotspotId)
      .slice(0, isMobile ? 10 : 14)

    for (const h of iconCandidates) {
      const displayHazard: RiskSingleHazard | "combined" =
        riskFilter !== "all" && riskFilter !== "combined"
          ? riskFilter
          : h.isCombined
          ? "combined"
          : h.dominantHazard

      const bgHex = HAZARD_GLOW_HEX[displayHazard]
      const isSelected = h.locationId === selectedHotspotId

      const el = document.createElement("button")
      el.type = "button"
      el.setAttribute("aria-label", `${h.cityName}, ${h.stateName}: ${h.hazardTitle} (${h.primaryDisplayValue})`)
      el.style.cssText = `
        width: ${isSelected ? "32px" : "26px"};
        height: ${isSelected ? "32px" : "26px"};
        border-radius: 9999px;
        background: ${bgHex};
        border: 2px solid #FFFFFF;
        box-shadow: 0 0 ${isSelected ? "18px" : "12px"} ${bgHex}, 0 2px 6px rgba(0,0,0,0.45);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: transform 0.15s ease;
      `
      el.innerHTML = getMarkerSvg(displayHazard)
      el.addEventListener("click", (ev) => {
        ev.stopPropagation()
        onSelectHotspot(h)
      })

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([h.longitude, h.latitude])
        .addTo(map)
      markersRef.current.push(marker)
    }
  }, [glowGeoJson, visibleHotspots, riskFilter, selectedHotspotId, mapReady, isMobile, onSelectHotspot])

  // Render live user location pin
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    userMarkerRef.current?.remove()
    userMarkerRef.current = null
    if (!userLocation) return

    const el = document.createElement("div")
    el.title = `My Location: ${userLocation.label}`
    el.style.cssText = `
      width: 16px;
      height: 16px;
      border-radius: 9999px;
      background: #2E6F4E;
      border: 2.5px solid #FFFFFF;
      box-shadow: 0 0 0 5px rgba(46, 111, 78, 0.35), 0 2px 6px rgba(0,0,0,0.4);
    `
    userMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat([userLocation.longitude, userLocation.latitude])
      .addTo(map)
  }, [userLocation, mapReady])

  // Smooth camera transition ONLY when scope actually changes
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    if (lastScopeRef.current === scope) return
    lastScopeRef.current = scope

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

    if (scope === "live" && userLocation) {
      map.flyTo({
        center: [userLocation.longitude, userLocation.latitude],
        zoom: 8.2,
        duration: prefersReduced ? 0 : 900,
      })
    } else {
      map.flyTo({
        center: INDIA_CENTER,
        zoom: isMobile ? 3.55 : 4.15,
        duration: prefersReduced ? 0 : 900,
      })
    }
  }, [scope, userLocation, mapReady, isMobile])

  // Smooth camera transition on explicit focusTarget (search or hotspot click)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !focusTarget) return
    if (focusTarget.seq === lastFocusSeqRef.current) return
    lastFocusSeqRef.current = focusTarget.seq

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

    map.flyTo({
      center: [focusTarget.longitude, focusTarget.latitude],
      zoom: focusTarget.zoom ?? 7.2,
      duration: prefersReduced ? 0 : 850,
    })
  }, [focusTarget, mapReady])

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-[#D8D6C8] bg-[#0F2438] shadow-sm ${
        isExpanded
          ? "h-[78vh] min-h-[480px]"
          : isMobile
          ? "h-[275px]"
          : "h-[430px] lg:h-[465px]"
      }`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-Left Zoom & Recenter Controls */}
      <div className="absolute left-3 top-3 z-10 flex flex-col gap-1.5">
        <div className="flex flex-col overflow-hidden rounded-lg border border-[#D8D6C8] bg-[#FAF9F3]/95 shadow-md backdrop-blur-xs">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
            aria-label="Zoom in"
            title="Zoom in"
            className="flex h-7 w-7 items-center justify-center text-[#3D405B] hover:bg-[#EAE7DB] transition-colors cursor-pointer"
          >
            <Plus size={14} />
          </button>
          <div className="h-px bg-[#D8D6C8]" />
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
            aria-label="Zoom out"
            title="Zoom out"
            className="flex h-7 w-7 items-center justify-center text-[#3D405B] hover:bg-[#EAE7DB] transition-colors cursor-pointer"
          >
            <Minus size={14} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onRecenter()
            if (scope === "live" && userLocation) {
              mapRef.current?.flyTo({
                center: [userLocation.longitude, userLocation.latitude],
                zoom: 8.2,
                duration: 600,
              })
            } else {
              mapRef.current?.flyTo({
                center: INDIA_CENTER,
                zoom: isMobile ? 3.55 : 4.15,
                duration: 600,
              })
            }
          }}
          aria-label="Recenter map"
          title="Recenter map"
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D8D6C8] bg-[#FAF9F3]/95 text-[#3D405B] shadow-md hover:bg-[#EAE7DB] transition-colors cursor-pointer"
        >
          <Crosshair size={13} />
        </button>

        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={isExpanded ? "Collapse map" : "Expand map"}
            title={isExpanded ? "Collapse map" : "Expand map"}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D8D6C8] bg-[#FAF9F3]/95 text-[#3D405B] shadow-md hover:bg-[#EAE7DB] transition-colors cursor-pointer"
          >
            {isExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
        )}
      </div>

      {/* Top-Right Scope Pill Toggle (All India | Live Location) */}
      <div className="absolute right-3 top-3 z-10 flex items-center rounded-full border border-[#D8D6C8] bg-[#FAF9F3]/95 p-0.5 shadow-md backdrop-blur-xs">
        <button
          type="button"
          onClick={() => onScopeChange("india")}
          className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
            scope === "india"
              ? "bg-[#3D6B4F] text-white shadow-xs"
              : "text-[#3D405B] hover:bg-[#EAE7DB]"
          }`}
        >
          <MapIcon size={11} />
          <span>All India</span>
        </button>
        <button
          type="button"
          onClick={() => onScopeChange("live")}
          className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
            scope === "live"
              ? "bg-[#3D6B4F] text-white shadow-xs"
              : "text-[#3D405B] hover:bg-[#EAE7DB]"
          }`}
        >
          <Crosshair size={11} />
          <span>Live Location</span>
        </button>
      </div>

      {/* Bottom-Left Compact Legend Card (Collapsible on Mobile) */}
      <div className="absolute bottom-3 left-3 z-10 max-w-[175px] sm:max-w-[195px] rounded-xl border border-[#D8D6C8] bg-[#FAF9F3]/94 px-2.5 py-2 text-[#2F3349] shadow-md backdrop-blur-xs">
        <button
          type="button"
          onClick={() => setLegendOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-[11px] font-bold text-[#2F3349] cursor-pointer"
          aria-expanded={legendOpen}
        >
          <span>Legend</span>
          {legendOpen ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
        </button>

        {legendOpen && (
          <div className="mt-1.5 space-y-2 border-t border-[#E4E1D5] pt-1.5 text-[10px] leading-tight">
            <div>
              <div className="font-bold text-[#3D405B] mb-1">Risk Severity (Hotspot)</div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#E53935] shrink-0" />
                  <span>Critical</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#F57C00] shrink-0" />
                  <span>High</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#FBC02D] shrink-0" />
                  <span>Moderate</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#66BB6A] shrink-0" />
                  <span>Low</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#94A3B8] shrink-0" />
                  <span>Not Assessed</span>
                </div>
              </div>
            </div>

            <div className="border-t border-[#E4E1D5] pt-1.5">
              <div className="font-bold text-[#3D405B] mb-1">Risk Type (Icon)</div>
              <div className="space-y-0.5 text-[9.5px]">
                <div className="flex items-center gap-1.5">
                  <Flame size={10} className="text-[#E97B3A] shrink-0" />
                  <span className="truncate">Heat (Air Temp / LST)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Snowflake size={10} className="text-[#4A90D9] shrink-0" />
                  <span className="truncate">Cold-Wave (Min Temp)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CloudRain size={10} className="text-[#2E7DD1] shrink-0" />
                  <span className="truncate">Rain (Heavy Rainfall)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Waves size={10} className="text-[#0E94B8] shrink-0" />
                  <span className="truncate">Flood (Susceptibility)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Wind size={10} className="text-[#8B5CF6] shrink-0" />
                  <span className="truncate">Air Quality (PM₂.₅/AQI)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Layers size={10} className="text-[#4F775A] shrink-0" />
                  <span className="truncate">Combined (Multi-Risk)</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
