"use client"

import { useEffect, useRef } from "react"
import L from "leaflet"
import "leaflet/dist/leaflet.css"
import type { AreaRainfall } from "@/lib/thane-areas"
import { WeatherCanvasOverlay, getConditionFromCode } from "./weather-canvas-overlay"

interface Props {
  areas: AreaRainfall[]
  loading: boolean
  selectedArea: string | null
  onSelectArea: (name: string) => void
}

const RISK_COLORS = {
  Low: "#22c55e",
  Medium: "#f59e0b",
  High: "#ef4444",
  None: "#64748b",
}

export function ThaneWaterloggingMapImpl({ areas, loading, selectedArea, onSelectArea }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef       = useRef<L.Map | null>(null)
  const layerRef     = useRef<L.LayerGroup | null>(null)

  const selArea    = areas.find((a) => a.name === selectedArea) || areas[0]
  const condition  = getConditionFromCode(
    selArea?.weathercode ?? null,
    selArea?.currentRain ?? null,
    selArea?.windspeed   ?? null,
  )
  const windspeed  = selArea?.windspeed ?? 0

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [19.215, 72.978],
      zoom: 12,
      zoomControl: true,
      attributionControl: true,
    })

    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Tiles © Esri", maxZoom: 19 }
    ).addTo(map)

    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Labels © Esri", maxZoom: 19, opacity: 0.8 }
    ).addTo(map)

    mapRef.current   = map
    layerRef.current = L.layerGroup().addTo(map)

    return () => {
      map.remove()
      mapRef.current   = null
      layerRef.current = null
    }
  }, [])

  useEffect(() => {
    const map   = mapRef.current
    const layer = layerRef.current
    if (!map || !layer || loading) return

    layer.clearLayers()

    areas.forEach((area) => {
      const risk       = area.waterloggingRisk || "Low"
      const color      = RISK_COLORS[risk]
      const isSelected = area.name === selectedArea
      const radius     = isSelected ? 1000 : 700

      L.circle([area.lat, area.lon], {
        radius,
        color,
        fillColor: color,
        fillOpacity: isSelected ? 0.6 : 0.4,
        weight: isSelected ? 3 : 1.5,
        opacity: 1,
      }).addTo(layer)

      const size   = isSelected ? 48 : 40
      const anchor = size / 2
      const badgeHtml = `<div style="font-size:12px">${risk}</div>`

      const icon = L.divIcon({
        className: "",
        html: `<div style="
          background:${color};color:white;border-radius:50%;
          width:${size}px;height:${size}px;
          display:flex;flex-direction:column;align-items:center;justify-content:center;
          font-weight:700;font-family:sans-serif;line-height:1;text-align:center;
          border:${isSelected ? "3px solid white" : "2px solid rgba(255,255,255,0.7)"};
          box-shadow:0 3px 10px rgba(0,0,0,0.5);">${badgeHtml}</div>`,
        iconSize:   [size, size],
        iconAnchor: [anchor, anchor],
      })

      L.marker([area.lat, area.lon], { icon })
        .addTo(layer)
        .on("click", () => {
          onSelectArea(area.name)
          map.flyTo([area.lat, area.lon], 15, { animate: true, duration: 1.1 })
        })
    })
  }, [areas, loading, selectedArea, onSelectArea])

  useEffect(() => {
    if (!mapRef.current || !selectedArea) return
    const area = areas.find((a) => a.name === selectedArea)
    if (area) {
      mapRef.current.flyTo([area.lat, area.lon], 15, { animate: true, duration: 1.1 })
    }
  }, [selectedArea, areas])

  return (
    <div className="relative w-full h-[520px] rounded-xl overflow-hidden border border-border shadow-sm">
      <div ref={containerRef} className="w-full h-full" />

      {!loading && (
        <WeatherCanvasOverlay
          condition={condition}
          windspeed={windspeed}
        />
      )}

      <div className="absolute bottom-4 left-4 z-[1000] rounded-xl border border-white/20 bg-slate-900/90 px-3 py-2.5 text-xs backdrop-blur-sm shadow-lg">
        <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Waterlogging Risk
        </div>
        {[
          { label: "Low Risk",    color: RISK_COLORS.Low },
          { label: "Medium Risk", color: RISK_COLORS.Medium },
          { label: "High Risk",   color: RISK_COLORS.High },
        ].map((e) => (
          <div key={e.label} className="flex items-center gap-2 py-0.5">
            <span className="h-2.5 w-5 rounded-sm flex-shrink-0" style={{ backgroundColor: e.color }} />
            <span className="text-slate-200 text-[10px] font-medium">{e.label}</span>
          </div>
        ))}
      </div>

      {loading && (
        <div className="absolute inset-0 z-[2000] flex items-center justify-center bg-slate-900/70 backdrop-blur-sm rounded-xl">
          <div className="flex flex-col items-center gap-3">
            <div className="h-10 w-10 rounded-full border-4 border-amber-500 border-t-transparent animate-spin" />
            <div className="text-sm text-white font-medium">Analyzing GIS Data…</div>
          </div>
        </div>
      )}
    </div>
  )
}
