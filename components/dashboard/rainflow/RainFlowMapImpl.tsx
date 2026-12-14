"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import L from "leaflet"
import "leaflet/dist/leaflet.css"
import { ChevronDown, Layers, LocateFixed, Maximize2, Minus, Plus, Satellite, Map as MapIcon } from "lucide-react"
import { getPureAirBasemapConfig } from "@/lib/environment/map-providers"
import type { RainfallIntensity, RainfallMapPoint, RainfallScope } from "@/lib/environment/rainfall"

export interface RainFlowUserLocation {
  lat: number
  lon: number
  accuracyMeters: number | null
  label: string
}

export interface RainFlowMapProps {
  points: RainfallMapPoint[]
  scope: RainfallScope
  selectedLocationId: string | null
  userLocation?: RainFlowUserLocation | null
  onSelectPoint?: (point: RainfallMapPoint) => void
  onOpenFullscreen?: () => void
  compact?: boolean
  heightClass?: string
}

export function getIntensityColor(intensity: RainfallIntensity): string {
  switch (intensity) {
    case "Light":
      return "#8ED1F0"
    case "Moderate":
      return "#4CA6E5"
    case "Heavy":
      return "#3269D4"
    case "Very Heavy":
      return "#4249BA"
    case "Extreme":
      return "#7845B8"
    case "Unavailable":
      return "#64748B"
    default:
      return "#9CA8AC"
  }
}

const MAJOR_RIVERS: Array<{ name: string; coords: Array<[number, number]> }> = [
  {
    name: "Ganga",
    coords: [
      [30.1, 78.3],
      [28.5, 78.1],
      [26.4, 80.3],
      [25.4, 81.8],
      [25.6, 85.1],
      [24.8, 87.9],
      [22.5, 88.3],
    ],
  },
  {
    name: "Yamuna",
    coords: [
      [30.9, 78.4],
      [28.6, 77.2],
      [27.2, 78.0],
      [25.4, 81.8],
    ],
  },
  {
    name: "Brahmaputra",
    coords: [
      [28.1, 95.3],
      [27.5, 94.9],
      [26.7, 92.8],
      [26.2, 91.7],
      [26.0, 90.0],
    ],
  },
  {
    name: "Narmada",
    coords: [
      [22.7, 81.7],
      [23.1, 79.9],
      [22.7, 77.7],
      [22.1, 75.6],
      [21.7, 72.9],
    ],
  },
  {
    name: "Godavari",
    coords: [
      [19.9, 73.5],
      [19.1, 76.8],
      [18.7, 79.5],
      [17.0, 81.8],
      [16.7, 82.3],
    ],
  },
  {
    name: "Krishna",
    coords: [
      [17.9, 73.7],
      [16.8, 75.7],
      [16.2, 77.4],
      [16.5, 80.6],
      [15.8, 80.9],
    ],
  },
  {
    name: "Mahanadi",
    coords: [
      [20.3, 81.6],
      [21.5, 83.9],
      [20.5, 85.9],
      [20.3, 86.7],
    ],
  },
  {
    name: "Kaveri",
    coords: [
      [12.4, 75.5],
      [12.4, 76.7],
      [11.4, 77.7],
      [10.8, 78.7],
      [11.1, 79.8],
    ],
  },
]

const INDIA_OUTLINE: Array<[number, number]> = [
  [35.5, 74.0],
  [34.5, 77.5],
  [32.5, 78.8],
  [30.5, 80.5],
  [28.5, 81.2],
  [27.5, 84.5],
  [27.8, 88.2],
  [27.2, 92.0],
  [28.2, 96.0],
  [26.0, 95.5],
  [23.5, 93.2],
  [22.0, 92.8],
  [24.0, 91.5],
  [25.2, 89.8],
  [22.0, 88.8],
  [21.5, 87.0],
  [19.8, 85.8],
  [17.7, 83.3],
  [15.8, 80.5],
  [13.1, 80.3],
  [10.2, 79.8],
  [8.1, 77.5],
  [10.0, 76.2],
  [12.9, 74.8],
  [15.4, 73.8],
  [19.0, 72.8],
  [21.6, 72.5],
  [20.8, 70.4],
  [22.5, 69.0],
  [23.8, 68.5],
  [24.5, 71.0],
  [27.0, 70.0],
  [29.8, 73.8],
  [32.5, 74.5],
  [35.5, 74.0],
]

export function RainFlowMapImpl({
  points,
  scope,
  selectedLocationId,
  userLocation = null,
  onSelectPoint,
  onOpenFullscreen,
  compact = false,
  heightClass = "h-[480px]",
}: RainFlowMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const baseTileRef = useRef<L.TileLayer | null>(null)
  const refLabelTileRef = useRef<L.TileLayer | null>(null)
  const rainLayerRef = useRef<L.LayerGroup | null>(null)
  const borderLayerRef = useRef<L.LayerGroup | null>(null)
  const riverLayerRef = useRef<L.LayerGroup | null>(null)
  const labelLayerRef = useRef<L.LayerGroup | null>(null)
  const userLayerRef = useRef<L.LayerGroup | null>(null)
  const lastCenteredUserRef = useRef<{ lat: number; lon: number } | null>(null)

  const [basemapMode, setBasemapMode] = useState<"satellite" | "street">("satellite")
  const [showRainfall, setShowRainfall] = useState(true)
  const [showBorders, setShowBorders] = useState(true)
  const [showRivers, setShowRivers] = useState(false)
  const [layerMenuOpen, setLayerMenuOpen] = useState(false)

  const streetBasemap = useMemo(() => getPureAirBasemapConfig(), [])

  const defaultView = useMemo(() => {
    if (userLocation) {
      return {
        center: [userLocation.lat, userLocation.lon] as [number, number],
        zoom: 12,
      }
    }
    if (points.length === 1) {
      return {
        center: [points[0].lat, points[0].lon] as [number, number],
        zoom: scope === "locality" ? 12 : 10,
      }
    }
    if (points.length > 1 && scope !== "national") {
      const avgLat = points.reduce((s, p) => s + p.lat, 0) / points.length
      const avgLon = points.reduce((s, p) => s + p.lon, 0) / points.length
      return {
        center: [avgLat, avgLon] as [number, number],
        zoom: scope === "city" ? 11 : 6.5,
      }
    }
    return { center: [22.4, 79.5] as [number, number], zoom: compact ? 4 : 4.5 }
  }, [scope, points, compact, userLocation])

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current
    if (!el || mapRef.current) return

    const map = L.map(el, {
      zoomControl: false,
      scrollWheelZoom: false,
      attributionControl: true,
    }).setView(defaultView.center, defaultView.zoom)

    // Dynamic Leaflet scale control (updates automatically with zoom/latitude)
    L.control.scale({ metric: true, imperial: false, position: "bottomright" }).addTo(map)

    mapRef.current = map
    borderLayerRef.current = L.layerGroup().addTo(map)
    riverLayerRef.current = L.layerGroup().addTo(map)
    rainLayerRef.current = L.layerGroup().addTo(map)
    labelLayerRef.current = L.layerGroup().addTo(map)
    userLayerRef.current = L.layerGroup().addTo(map)

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize()
    })
    resizeObserver.observe(el)

    return () => {
      resizeObserver.disconnect()
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Manage basemap tile layers (Esri Satellite + Labels, or Street OSM / keyed CARTO)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    if (baseTileRef.current) {
      map.removeLayer(baseTileRef.current)
      baseTileRef.current = null
    }
    if (refLabelTileRef.current) {
      map.removeLayer(refLabelTileRef.current)
      refLabelTileRef.current = null
    }

    if (basemapMode === "satellite") {
      const esriSat = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
          maxZoom: 18,
        }
      )
      esriSat.on("tileerror", () => {
        // Fallback to OSM street tiles if Esri is unreachable
        if (basemapMode === "satellite") setBasemapMode("street")
      })
      esriSat.addTo(map)
      baseTileRef.current = esriSat

      const esriLabels = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 18,
          pane: "overlayPane",
        }
      )
      esriLabels.addTo(map)
      refLabelTileRef.current = esriLabels
    } else {
      const provider = streetBasemap.hasCartoKey
        ? streetBasemap.primary
        : streetBasemap.fallback
      const streetTile = L.tileLayer(provider.url, {
        attribution: provider.attribution,
        maxZoom: provider.maxZoom,
      })
      streetTile.addTo(map)
      baseTileRef.current = streetTile
    }
  }, [basemapMode, streetBasemap])

  // Center on userLocation when first obtained or moved meaningfully (~500m), without resetting manual pan/zoom
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.invalidateSize()
    if (userLocation) {
      const prev = lastCenteredUserRef.current
      const movedSignificantly =
        !prev ||
        Math.abs(prev.lat - userLocation.lat) > 0.005 ||
        Math.abs(prev.lon - userLocation.lon) > 0.005
      if (movedSignificantly) {
        lastCenteredUserRef.current = { lat: userLocation.lat, lon: userLocation.lon }
        map.setView([userLocation.lat, userLocation.lon], 12, { animate: true })
      }
    } else if (scope === "national") {
      map.setView([22.4, 79.5], compact ? 4 : 4.5, { animate: true })
    }
  }, [userLocation, scope, compact])

  // Render user GPS location marker and distinguishable GPS accuracy circle
  useEffect(() => {
    const uLayer = userLayerRef.current
    if (!uLayer) return
    uLayer.clearLayers()
    if (!userLocation) return

    if (
      userLocation.accuracyMeters !== null &&
      Number.isFinite(userLocation.accuracyMeters) &&
      userLocation.accuracyMeters > 0
    ) {
      L.circle([userLocation.lat, userLocation.lon], {
        radius: userLocation.accuracyMeters,
        color: "#5B7A67",
        weight: 1.5,
        dashArray: "5 4",
        fillColor: "#84A59D",
        fillOpacity: 0.12,
        interactive: false,
      }).addTo(uLayer)
    }

    L.circleMarker([userLocation.lat, userLocation.lon], {
      radius: 8,
      color: "#FFFFFF",
      weight: 2.5,
      fillColor: "#2563EB",
      fillOpacity: 1,
    })
      .bindTooltip(
        `<div style="font-family:sans-serif;font-size:11px;line-height:1.35;">
          <strong>My Current Location</strong><br/>
          ${userLocation.label}<br/>
          <span style="color:#64748b;">GPS accuracy: ${
            userLocation.accuracyMeters !== null ? `±${userLocation.accuracyMeters} m` : "Not reported"
          }</span>
        </div>`,
        { direction: "top", offset: [0, -8] }
      )
      .addTo(uLayer)
  }, [userLocation])

  // Borders & Rivers layers
  useEffect(() => {
    const bLayer = borderLayerRef.current
    const rLayer = riverLayerRef.current
    if (!bLayer || !rLayer) return

    bLayer.clearLayers()
    if (showBorders) {
      L.polyline(INDIA_OUTLINE, {
        color: basemapMode === "satellite" ? "#FFFFFF" : "#3D405B",
        weight: 1.5,
        opacity: 0.75,
        dashArray: "4 3",
      }).addTo(bLayer)
    }

    rLayer.clearLayers()
    if (showRivers) {
      MAJOR_RIVERS.forEach((river) => {
        L.polyline(river.coords, {
          color: "#38BDF8",
          weight: 2.5,
          opacity: 0.8,
        })
          .bindTooltip(`${river.name} Basin`, { sticky: true })
          .addTo(rLayer)
      })
    }
  }, [showBorders, showRivers, basemapMode])

  // Render Rainfall markers & collision-aware labels
  useEffect(() => {
    const rainLayer = rainLayerRef.current
    const lblLayer = labelLayerRef.current
    if (!rainLayer || !lblLayer) return

    rainLayer.clearLayers()
    lblLayer.clearLayers()

    const radiusMeters =
      scope === "locality" ? 1100 : scope === "city" ? 3500 : scope === "state" ? 45000 : 120000

    // Track placed label coordinates to prevent overlapping pills
    const placedLabels: Array<{ lat: number; lon: number }> = []
    const minSepDeg = scope === "national" ? 3.2 : scope === "state" ? 1.1 : 0.04

    points.forEach((pt, idx) => {
      const color = getIntensityColor(pt.intensity)
      const isSelected = pt.id === selectedLocationId || idx === 0 && scope !== "national"
      const hasRain = pt.currentMmH !== null && pt.currentMmH > 0

      // Only draw translucent rainfall zone circle when genuine rainfall > 0 is present
      if (showRainfall && hasRain) {
        L.circle([pt.lat, pt.lon], {
          radius: radiusMeters * ((pt.currentMmH ?? 0) > 7.5 ? 1.25 : 0.9),
          color: "transparent",
          fillColor: color,
          fillOpacity: 0.35,
          interactive: false,
        }).addTo(rainLayer)
      }

      // Interactive point marker for every location
      const rateLabel = pt.currentMmH !== null ? `${pt.currentMmH} mm/h` : "N/A"
      const todayLabel = pt.todayAccumMm !== null ? `${pt.todayAccumMm} mm` : "N/A"
      const humLabel = pt.humidityPct !== null ? `${pt.humidityPct}%` : "N/A"

      L.circleMarker([pt.lat, pt.lon], {
        radius: isSelected ? 7 : hasRain ? 6.5 : 5,
        color: isSelected ? "#FFFFFF" : "#1E293B",
        weight: isSelected ? 2 : 1.5,
        fillColor: color,
        fillOpacity: 0.95,
      })
        .on("click", () => onSelectPoint?.(pt))
        .bindTooltip(
          `<div style="font-family:sans-serif;font-size:12px;line-height:1.4;">
            <strong>${pt.name}</strong> (${pt.state})<br/>
            Live rate: <b>${rateLabel}</b> · ${pt.intensity}<br/>
            Today accum: ${todayLabel} · Humidity: ${humLabel}<br/>
            <span style="color:#64748b;font-size:10px;">Source: Open-Meteo</span>
          </div>`,
          { direction: "top", offset: [0, -6] }
        )
        .addTo(rainLayer)

      // Collision-aware label placement
      const tooClose = placedLabels.some(
        (p) => Math.abs(p.lat - pt.lat) < minSepDeg && Math.abs(p.lon - pt.lon) < minSepDeg
      )

      const shouldShowLabel =
        isSelected ||
        (!tooClose &&
          (scope === "national"
            ? Boolean(pt.isMajorCity) || hasRain
            : scope === "state"
            ? idx < 10
            : idx === 0))

      if (shouldShowLabel) {
        placedLabels.push({ lat: pt.lat, lon: pt.lon })
        const html = compact
          ? `<div style="display:inline-flex;align-items:center;gap:4px;background:rgba(15,23,42,0.86);color:#fff;padding:2px 7px;border-radius:999px;font-size:10px;font-weight:600;white-space:nowrap;border:1px solid rgba(255,255,255,0.28);box-shadow:0 2px 6px rgba(0,0,0,0.3);">
              <span style="width:6px;height:6px;border-radius:999px;background:${color};display:inline-block;"></span>
              <span>${pt.name}</span>
            </div>`
          : `<div style="display:inline-flex;flex-direction:column;background:rgba(15,23,42,0.88);color:#fff;padding:3px 8px;border-radius:8px;font-size:10px;line-height:1.2;white-space:nowrap;border:1px solid ${
              isSelected ? "#93C5FD" : "rgba(255,255,255,0.24)"
            };box-shadow:0 2px 8px rgba(0,0,0,0.32);">
              <span style="font-weight:700;display:flex;align-items:center;gap:4px;">
                <span style="width:6px;height:6px;border-radius:999px;background:${color};display:inline-block;"></span>
                ${pt.name}
              </span>
              <span style="font-size:9px;color:#BAE6FD;font-weight:600;">${rateLabel}</span>
            </div>`

        const icon = L.divIcon({
          className: "rainflow-city-tag",
          html,
          iconSize: [0, 0],
          iconAnchor: [-8, 12],
        })

        L.marker([pt.lat, pt.lon], { icon })
          .on("click", () => onSelectPoint?.(pt))
          .addTo(lblLayer)
      }
    })
  }, [points, scope, selectedLocationId, showRainfall, compact, onSelectPoint])

  const handleZoomIn = () => mapRef.current?.zoomIn()
  const handleZoomOut = () => mapRef.current?.zoomOut()
  const handleRecenter = () => {
    const map = mapRef.current
    if (!map) return
    if (userLocation) {
      map.setView([userLocation.lat, userLocation.lon], 12, { animate: true })
    } else if (scope === "national") {
      map.setView([22.4, 79.5], compact ? 4 : 4.5, { animate: true })
    } else if (points.length === 1) {
      map.setView([points[0].lat, points[0].lon], 12, { animate: true })
    }
  }

  return (
    <div className={`relative w-full ${heightClass} overflow-hidden rounded-xl border border-[#84A59D]/25 bg-[#1B2B2E]`}>
      <div ref={containerRef} className="h-full w-full z-0" />

      {/* Left Zoom / Recenter Controls */}
      <div className="absolute left-3 top-3 z-[400] flex flex-col gap-1.5">
        <div className="flex flex-col overflow-hidden rounded-lg border border-[#3D405B]/15 bg-white/95 shadow-md backdrop-blur-sm">
          <button
            type="button"
            onClick={handleZoomIn}
            className="flex h-8 w-8 items-center justify-center text-[#3D405B] hover:bg-[#F4F1DE] transition-colors cursor-pointer border-b border-[#84A59D]/20"
            title="Zoom in"
            aria-label="Zoom in"
          >
            <Plus size={15} />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            className="flex h-8 w-8 items-center justify-center text-[#3D405B] hover:bg-[#F4F1DE] transition-colors cursor-pointer"
            title="Zoom out"
            aria-label="Zoom out"
          >
            <Minus size={15} />
          </button>
        </div>
        <button
          type="button"
          onClick={handleRecenter}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#3D405B]/15 bg-white/95 text-[#3D405B] shadow-md backdrop-blur-sm hover:bg-[#F4F1DE] transition-colors cursor-pointer"
          title="Recenter map"
          aria-label="Recenter map"
        >
          <LocateFixed size={15} />
        </button>
      </div>

      {/* Top-Right Basemap & Layer Control */}
      {!compact && (
        <div className="absolute right-3 top-3 z-[400] flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-lg border border-[#3D405B]/15 bg-white/95 p-0.5 shadow-md backdrop-blur-sm text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setBasemapMode("satellite")}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 cursor-pointer transition-colors ${
                  basemapMode === "satellite"
                    ? "bg-[#3D405B] text-white"
                    : "text-[#5C627A] hover:text-[#3D405B]"
                }`}
              >
                <Satellite size={12} />
                <span>Satellite</span>
              </button>
              <button
                type="button"
                onClick={() => setBasemapMode("street")}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 cursor-pointer transition-colors ${
                  basemapMode === "street"
                    ? "bg-[#3D405B] text-white"
                    : "text-[#5C627A] hover:text-[#3D405B]"
                }`}
              >
                <MapIcon size={12} />
                <span>Street</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setLayerMenuOpen((o) => !o)}
              className="flex items-center gap-1.5 rounded-lg border border-[#3D405B]/15 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-[#3D405B] shadow-md backdrop-blur-sm hover:bg-[#FAF9F3] cursor-pointer"
            >
              <Layers size={13} className="text-[#3B82F6]" />
              <span>Layers</span>
              <ChevronDown size={12} className="text-[#5C627A]" />
            </button>
          </div>

          {layerMenuOpen && (
            <div className="w-44 rounded-xl border border-[#84A59D]/30 bg-white/95 p-2.5 shadow-lg backdrop-blur-md space-y-1.5 text-xs text-[#3D405B]">
              <label className="flex items-center gap-2 cursor-pointer py-0.5">
                <input
                  type="checkbox"
                  checked={showRainfall}
                  onChange={(e) => setShowRainfall(e.target.checked)}
                  className="accent-[#3B82F6] rounded"
                />
                <span className="font-medium">Rainfall Markers</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer py-0.5">
                <input
                  type="checkbox"
                  checked={showBorders}
                  onChange={(e) => setShowBorders(e.target.checked)}
                  className="accent-[#3B82F6] rounded"
                />
                <span className="font-medium">India Outline</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer py-0.5">
                <input
                  type="checkbox"
                  checked={showRivers}
                  onChange={(e) => setShowRivers(e.target.checked)}
                  className="accent-[#3B82F6] rounded"
                />
                <span className="font-medium">Major Rivers</span>
              </label>
            </div>
          )}
        </div>
      )}

      {/* Legend */}
      {compact ? (
        <div className="absolute right-2.5 bottom-7 z-[400] rounded-xl bg-[#141926]/85 px-2.5 py-2 text-[10px] text-white shadow-lg backdrop-blur-sm border border-white/15">
          <div className="font-semibold mb-1 text-[10px]">Rainfall (mm/h)</div>
          <div className="space-y-0.5">
            {[
              { label: "No Rain", color: "#9CA8AC" },
              { label: "Light (0.1–2.5)", color: "#8ED1F0" },
              { label: "Moderate (2.6–7.5)", color: "#4CA6E5" },
              { label: "Heavy (7.6–25)", color: "#3269D4" },
              { label: "Very Heavy (>25)", color: "#4249BA" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-1.5">
                <span className="h-2 w-3 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                <span className="text-white/90">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="absolute left-3 bottom-3 z-[400] rounded-xl border border-[#3D405B]/15 bg-white/95 px-3 py-2.5 text-[11px] text-[#3D405B] shadow-md backdrop-blur-sm">
            <div className="font-bold text-[#3D405B] leading-tight mb-1.5">
              Rainfall Intensity
              <span className="block text-[10px] font-medium text-[#5C627A]">(mm/h · Model Estimate)</span>
            </div>
            <div className="space-y-1">
              {[
                { label: "No Rain (0)", color: "#9CA8AC" },
                { label: "Light (0.1 – 2.5)", color: "#8ED1F0" },
                { label: "Moderate (2.6 – 7.5)", color: "#4CA6E5" },
                { label: "Heavy (7.6 – 25)", color: "#3269D4" },
                { label: "Very Heavy (25 – 50)", color: "#4249BA" },
                { label: "Extreme (> 50)", color: "#7845B8" },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-2">
                  <span className="h-2.5 w-4 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                  <span className="text-[10px] font-medium text-[#3D405B]">{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          {onOpenFullscreen && (
            <button
              type="button"
              onClick={onOpenFullscreen}
              className="absolute right-3 bottom-8 z-[400] flex h-7 w-7 items-center justify-center rounded-md border border-[#3D405B]/15 bg-white/90 text-[#3D405B] shadow-sm hover:bg-white cursor-pointer"
              title="Expand map"
            >
              <Maximize2 size={13} />
            </button>
          )}
        </>
      )}
    </div>
  )
}
