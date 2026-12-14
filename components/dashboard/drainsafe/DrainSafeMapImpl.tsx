"use client"

import React, { useEffect, useRef, useState } from "react"
import * as maplibregl from "maplibre-gl"
import "maplibre-gl/dist/maplibre-gl.css"
import {
  Plus,
  Minus,
  Crosshair,
  Layers as LayersIcon,
  Mountain,
  Maximize2,
  Minimize2,
  Navigation,
  X,
} from "lucide-react"
import type { DrainSafeMode, DrainSafePayload, DrainSafeYear, RiskTier } from "@/lib/environment/drainsafe"
import type { DeviceLocationFix } from "@/lib/environment/geolocation-client"

export interface DrainSafeMapProps {
  latitude: number
  longitude: number
  locationName: string
  mode: DrainSafeMode
  selectedYear: DrainSafeYear
  payload: DrainSafePayload | null
  deviceLocation: DeviceLocationFix | null
  isTracking: boolean
  compact?: boolean
  expanded?: boolean
  onToggleExpand?: () => void
  onMapClick: (lat: number, lon: number) => void
  onUseMyLocation: () => void
  onRecenter: () => void
  onSelectPocket?: (pocket: { name: string; lat: number; lon: number }) => void
}

const RISK_HEX: Record<RiskTier, string> = {
  Low: "#4D7546",
  Moderate: "#E8A439",
  High: "#D95A4A",
  Severe: "#8545AC",
  "Not Assessed": "#94A3B8",
}

function buildDrainSafeMapStyle(): maplibregl.StyleSpecification {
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
      "esri-terrain": {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        maxzoom: 18,
        attribution: "Esri, USGS, NOAA",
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
      "aws-terrarium-dem": {
        type: "raster-dem",
        tiles: [
          "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
        ],
        encoding: "terrarium",
        tileSize: 256,
        maxzoom: 14,
        attribution: "AWS Terrain Tiles (Mapzen)",
      },
    },
    layers: [
      {
        id: "base-satellite",
        type: "raster",
        source: "esri-satellite",
        layout: { visibility: "visible" },
        paint: {
          "raster-saturation": 0.1,
          "raster-contrast": 0.08,
        },
      },
      {
        id: "base-terrain",
        type: "raster",
        source: "esri-terrain",
        layout: { visibility: "none" },
        paint: { "raster-opacity": 0.95 },
      },
      {
        id: "base-hillshade",
        type: "hillshade",
        source: "aws-terrarium-dem",
        layout: { visibility: "visible" },
        paint: {
          "hillshade-exaggeration": 0.35,
          "hillshade-shadow-color": "#1E293B",
          "hillshade-highlight-color": "#FEF9C3",
        },
      },
      {
        id: "base-boundaries",
        type: "raster",
        source: "esri-boundaries",
        layout: { visibility: "visible" },
        paint: { "raster-opacity": 0.72 },
      },
    ],
  }
}

function isWebGLAvailable(): boolean {
  if (typeof window === "undefined") return true
  try {
    const canvas = document.createElement("canvas")
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl") || canvas.getContext("experimental-webgl") || canvas.getContext("webgl2"))
    )
  } catch {
    return false
  }
}

export function DrainSafeMapImpl({
  latitude,
  longitude,
  locationName,
  mode,
  selectedYear,
  payload,
  deviceLocation,
  isTracking,
  compact = false,
  expanded = false,
  onToggleExpand,
  onMapClick,
  onUseMyLocation,
  onRecenter,
  onSelectPocket,
}: DrainSafeMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const selectedMarkerRef = useRef<maplibregl.Marker | null>(null)
  const deviceMarkerRef = useRef<maplibregl.Marker | null>(null)
  const pocketMarkersRef = useRef<maplibregl.Marker[]>([])

  const [is3D, setIs3D] = useState(true)
  const [basemap, setBasemap] = useState<"satellite" | "terrain">("satellite")
  const [showLayers, setShowLayers] = useState(false)
  const [showOverlay, setShowOverlay] = useState(true)
  const [showPockets, setShowPockets] = useState(true)
  const [showRoads, setShowRoads] = useState(true)
  const [webglSupported, setWebglSupported] = useState(true)
  const [mapReady, setMapReady] = useState(false)

  const onMapClickRef = useRef(onMapClick)
  onMapClickRef.current = onMapClick

  // Compute active risk tier for map visual state based on mode
  const activeRiskTier: RiskTier = React.useMemo(() => {
    if (!payload) return "Not Assessed"
    if (mode === "live") return payload.live.susceptibility.level
    if (mode === "five_year_merge") return payload.historical.fiveYearMerge.mergedRiskLevel
    const yr = payload.historical.years[selectedYear]
    if (!yr || !yr.hasAdequateCoverage) return "Not Assessed"
    const hasSevere = yr.monthlyTimeline.some((m) => m.severity === "severe")
    const hasHigh = yr.monthlyTimeline.some((m) => m.severity === "high")
    return hasSevere ? "Severe" : hasHigh ? "High" : "Moderate"
  }, [payload, mode, selectedYear])

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current) return
    if (!isWebGLAvailable()) {
      setWebglSupported(false)
      return
    }

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildDrainSafeMapStyle(),
      center: [longitude, latitude],
      zoom: compact ? 12.6 : 13.4,
      pitch: 55,
      bearing: 20,
      maxPitch: 75,
      attributionControl: false,
    })

    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right")

    map.on("load", () => {
      try {
        map.setTerrain({ source: "aws-terrarium-dem", exaggeration: 1.25 })
      } catch {
        // Fallback silently if terrain DEM fails
      }

      // Add susceptibility halo GeoJSON source
      map.addSource("drainsafe-halo", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [],
        },
      })

      map.addLayer({
        id: "drainsafe-halo-fill",
        type: "circle",
        source: "drainsafe-halo",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, 22, 13, 64, 16, 110],
          "circle-color": ["get", "color"],
          "circle-opacity": ["get", "opacity"],
          "circle-blur": 0.65,
        },
      })

      setMapReady(true)
    })

    map.on("click", (e) => {
      onMapClickRef.current(
        Number(e.lngLat.lat.toFixed(5)),
        Number(e.lngLat.lng.toFixed(5))
      )
    })

    mapRef.current = map

    return () => {
      pocketMarkersRef.current.forEach((m) => m.remove())
      pocketMarkersRef.current = []
      selectedMarkerRef.current?.remove()
      selectedMarkerRef.current = null
      deviceMarkerRef.current?.remove()
      deviceMarkerRef.current = null
      map.remove()
      mapRef.current = null
      setMapReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Smoothly fly/ease to new coordinates without recreating map
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.easeTo({
      center: [longitude, latitude],
      zoom: compact ? 12.6 : 13.4,
      pitch: is3D ? 55 : 0,
      bearing: is3D ? 20 : 0,
      duration: 900,
    })
  }, [latitude, longitude, is3D, compact])

  // Resize map when expanded changes
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const t = setTimeout(() => map.resize(), 120)
    return () => clearTimeout(t)
  }, [expanded])

  // Update basemap & layers visibility
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    if (map.getLayer("base-satellite")) {
      map.setLayoutProperty("base-satellite", "visibility", basemap === "satellite" ? "visible" : "none")
    }
    if (map.getLayer("base-terrain")) {
      map.setLayoutProperty("base-terrain", "visibility", basemap === "terrain" ? "visible" : "none")
    }
    if (map.getLayer("base-boundaries")) {
      map.setLayoutProperty("base-boundaries", "visibility", showRoads ? "visible" : "none")
    }
    if (map.getLayer("drainsafe-halo-fill")) {
      map.setLayoutProperty("drainsafe-halo-fill", "visibility", showOverlay ? "visible" : "none")
    }

    try {
      if (is3D) {
        map.setTerrain({ source: "aws-terrarium-dem", exaggeration: 1.25 })
      } else {
        map.setTerrain(null)
      }
    } catch {
      // ignore
    }
  }, [basemap, showRoads, showOverlay, is3D, mapReady])

  // Update susceptibility halo & markers
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const riskColor = RISK_HEX[activeRiskTier]
    const isDryLow = mode === "live" && activeRiskTier === "Low" && (payload?.live.rainfall.currentIntensityMmH ?? 0) === 0
    const haloOpacity = activeRiskTier === "Not Assessed" ? 0.08 : isDryLow ? 0.14 : 0.34

    const src = map.getSource("drainsafe-halo") as maplibregl.GeoJSONSource | undefined
    if (src) {
      src.setData({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: [longitude, latitude] },
            properties: {
              color: mode === "live" && activeRiskTier !== "Low" && activeRiskTier !== "Not Assessed" ? "#439BD5" : riskColor,
              opacity: haloOpacity,
            },
          },
        ],
      })
    }

    // Selected Area Marker
    selectedMarkerRef.current?.remove()
    const el = document.createElement("div")
    el.className = "flex flex-col items-center pointer-events-none select-none"
    el.innerHTML = `
      <div style="background:#FFFFFF;color:#252A40;border:1.5px solid #E2DFD3;box-shadow:0 6px 18px rgba(0,0,0,0.22);" class="px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap mb-1">
        ${locationName.replace(/</g, "&lt;")}
      </div>
      <div style="background:#4D7546;border:2.5px solid #FFFFFF;box-shadow:0 0 0 6px rgba(67,155,213,0.28);" class="w-4 h-4 rounded-full"></div>
    `
    selectedMarkerRef.current = new maplibregl.Marker({ element: el, anchor: "bottom" })
      .setLngLat([longitude, latitude])
      .addTo(map)

    // Device GPS Marker (if available & distinct)
    deviceMarkerRef.current?.remove()
    if (deviceLocation) {
      const gpsEl = document.createElement("div")
      gpsEl.title = `Your GPS Location (${deviceLocation.displayName})`
      gpsEl.innerHTML = `<div style="background:#22C55E;border:2px solid #FFFFFF;box-shadow:0 0 0 5px rgba(34,197,94,0.3);" class="w-3.5 h-3.5 rounded-full"></div>`
      deviceMarkerRef.current = new maplibregl.Marker({ element: gpsEl })
        .setLngLat([deviceLocation.longitude, deviceLocation.latitude])
        .addTo(map)
    }

    // High-Risk Pocket Markers
    pocketMarkersRef.current.forEach((m) => m.remove())
    pocketMarkersRef.current = []
    if (showPockets && payload?.live.highRiskPockets.pockets.length) {
      for (const pocket of payload.live.highRiskPockets.pockets) {
        const pEl = document.createElement("button")
        pEl.type = "button"
        pEl.title = `${pocket.name}: ${pocket.riskLevel}`
        const col = RISK_HEX[pocket.riskLevel]
        pEl.innerHTML = `<div style="background:${col};border:2px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.35);" class="w-3 h-3 rounded-full cursor-pointer hover:scale-125 transition-transform"></div>`
        pEl.addEventListener("click", (ev) => {
          ev.stopPropagation()
          onSelectPocket?.(pocket)
        })
        const marker = new maplibregl.Marker({ element: pEl })
          .setLngLat([pocket.lon, pocket.lat])
          .addTo(map)
        pocketMarkersRef.current.push(marker)
      }
    }
  }, [latitude, longitude, locationName, activeRiskTier, mode, payload, deviceLocation, showPockets, mapReady, onSelectPocket])

  if (!webglSupported) {
    return (
      <div className={`relative w-full ${compact ? "h-[210px]" : "h-[460px]"} rounded-2xl border border-[#E2DFD3] bg-[#E5EEDB]/40 flex flex-col items-center justify-center p-6 text-center`}>
        <p className="font-serif font-bold text-[#252A40] text-base">2D Fallback Mode (WebGL Unavailable)</p>
        <p className="text-xs text-[#5C627A] mt-1 max-w-md">
          3D terrain rendering requires WebGL. Coordinates: {latitude.toFixed(4)}, {longitude.toFixed(4)} ({locationName}) — Susceptibility: {activeRiskTier}.
        </p>
      </div>
    )
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-[#E2DFD3] bg-[#1E293B] shadow-sm ${
        expanded ? "h-full" : compact ? "h-[210px]" : "h-[460px] lg:h-[490px]"
      }`}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Top-Left Floating Map Controls */}
      {!compact && (
        <div className="absolute top-3 left-3 z-10 flex flex-col gap-1.5">
          <div className="flex flex-col rounded-xl bg-[#FCFAF4]/95 border border-[#E2DFD3] shadow-md overflow-hidden backdrop-blur-sm">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              className="p-2 text-[#252A40] hover:bg-[#E5EEDB] transition-colors cursor-pointer"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <Plus size={15} />
            </button>
            <div className="h-px bg-[#E2DFD3]" />
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              className="p-2 text-[#252A40] hover:bg-[#E5EEDB] transition-colors cursor-pointer"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <Minus size={15} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIs3D((v) => !v)}
            className={`px-2 py-1.5 rounded-xl border text-[11px] font-bold shadow-md transition-colors cursor-pointer ${
              is3D
                ? "bg-[#4D7546] text-white border-[#4D7546]"
                : "bg-[#FCFAF4]/95 text-[#252A40] border-[#E2DFD3] hover:bg-[#E5EEDB]"
            }`}
            title="Toggle 3D Terrain / 2D Map"
          >
            {is3D ? "3D" : "2D"}
          </button>

          <button
            type="button"
            onClick={() => setBasemap((b) => (b === "satellite" ? "terrain" : "satellite"))}
            className="p-2 rounded-xl bg-[#FCFAF4]/95 border border-[#E2DFD3] text-[#252A40] hover:bg-[#E5EEDB] shadow-md transition-colors cursor-pointer"
            title={basemap === "satellite" ? "Switch to Terrain Basemap" : "Switch to Satellite Imagery"}
            aria-label="Toggle basemap"
          >
            <Mountain size={15} />
          </button>

          <button
            type="button"
            onClick={() => setShowLayers((s) => !s)}
            className={`p-2 rounded-xl border shadow-md transition-colors cursor-pointer ${
              showLayers
                ? "bg-[#252A40] text-white border-[#252A40]"
                : "bg-[#FCFAF4]/95 text-[#252A40] border-[#E2DFD3] hover:bg-[#E5EEDB]"
            }`}
            title="Map Layers"
            aria-label="Toggle map layers"
          >
            <LayersIcon size={15} />
          </button>
        </div>
      )}

      {/* Layer Popover */}
      {showLayers && !compact && (
        <div className="absolute top-3 left-14 z-20 w-64 rounded-xl bg-[#FCFAF4]/98 border border-[#E2DFD3] shadow-xl p-3 text-xs text-[#252A40] backdrop-blur-md">
          <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-[#E2DFD3]">
            <span className="font-bold">Map Layers</span>
            <button type="button" onClick={() => setShowLayers(false)} className="text-[#5C627A] hover:text-[#252A40] cursor-pointer">
              <X size={14} />
            </button>
          </div>
          <div className="space-y-2">
            <label className="flex items-center justify-between cursor-pointer">
              <span>3D Terrain (DEM)</span>
              <input type="checkbox" checked={is3D} onChange={(e) => setIs3D(e.target.checked)} className="accent-[#4D7546]" />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>{mode === "five_year_merge" ? "5-Year Recurrence" : "Susceptibility Overlay"}</span>
              <input type="checkbox" checked={showOverlay} onChange={(e) => setShowOverlay(e.target.checked)} className="accent-[#4D7546]" />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>High-Risk Pockets</span>
              <input type="checkbox" checked={showPockets} onChange={(e) => setShowPockets(e.target.checked)} className="accent-[#4D7546]" />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Roads & Boundaries</span>
              <input type="checkbox" checked={showRoads} onChange={(e) => setShowRoads(e.target.checked)} className="accent-[#4D7546]" />
            </label>
            <div className="pt-1.5 border-t border-[#E2DFD3] opacity-65">
              <div className="flex items-center justify-between">
                <span>Drainage Network</span>
                <span className="text-[10px] font-semibold text-[#D95A4A]">Unavailable</span>
              </div>
              <p className="text-[10px] text-[#5C627A] mt-0.5">Municipal stormwater GIS feed not connected.</p>
            </div>
          </div>
        </div>
      )}

      {/* Top-Right Controls */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
        {!compact && (
          <>
            <button
              type="button"
              onClick={onUseMyLocation}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold shadow-md transition-colors cursor-pointer ${
                isTracking
                  ? "bg-[#4D7546] text-white"
                  : "bg-[#FCFAF4]/95 text-[#252A40] border border-[#E2DFD3] hover:bg-[#E5EEDB]"
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${isTracking ? "bg-[#86EFAC] animate-pulse" : "bg-[#94A3B8]"}`} />
              {isTracking ? "Live Location: ON" : "Use My Location"}
            </button>
            <button
              type="button"
              onClick={onRecenter}
              className="p-1.5 rounded-full bg-[#FCFAF4]/95 border border-[#E2DFD3] text-[#252A40] hover:bg-[#E5EEDB] shadow-md cursor-pointer"
              title="Recenter map"
              aria-label="Recenter map"
            >
              <Crosshair size={15} />
            </button>
          </>
        )}

        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            className="p-1.5 rounded-xl bg-[#FCFAF4]/95 border border-[#E2DFD3] text-[#252A40] hover:bg-[#E5EEDB] shadow-md cursor-pointer"
            title={expanded ? "Close expanded map" : "Expand map"}
            aria-label={expanded ? "Close expanded map" : "Expand map"}
          >
            {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        )}
      </div>

      {/* Bottom-Left Dark Legend (Desktop or Expanded) */}
      {(!compact || expanded) && (
        <div className="absolute bottom-3 left-3 z-10 rounded-xl bg-[#252A40]/90 text-[#FCFAF4] px-3.5 py-2.5 text-[11px] shadow-lg backdrop-blur-md border border-white/10">
          <div className="font-semibold mb-1.5 text-[11px]">
            {mode === "five_year_merge"
              ? "5-Year Recurrence (2021–2025)"
              : mode === "by_year"
              ? `Susceptibility (${selectedYear})`
              : "Waterlogging Susceptibility"}
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-2 rounded-xs bg-[#4D7546]" />
              <span>Low Susceptibility</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-2 rounded-xs bg-[#E8A439]" />
              <span>Moderate</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-2 rounded-xs bg-[#D95A4A]" />
              <span>High</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-2 rounded-xs bg-[#8545AC]" />
              <span>Severe</span>
            </div>
            <div className="flex items-center gap-2 pt-1 border-t border-white/10">
              <span className="w-3.5 h-2 rounded-xs border border-[#D95A4A] bg-[#D95A4A]/25" />
              <span>Risk Pockets</span>
            </div>
          </div>
        </div>
      )}

      {/* Compact Mobile Hint */}
      {compact && !expanded && (
        <div className="absolute bottom-2 left-2 z-10 inline-flex items-center gap-1 rounded-full bg-[#252A40]/85 text-[#FCFAF4] px-2.5 py-0.5 text-[10px] font-medium backdrop-blur-sm">
          <Navigation size={10} />
          <span>3D Terrain · Tap map</span>
        </div>
      )}
    </div>
  )
}
