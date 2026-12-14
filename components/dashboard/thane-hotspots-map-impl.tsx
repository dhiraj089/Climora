"use client"

import { useEffect, useRef } from "react"
import L from "leaflet"
import "leaflet/dist/leaflet.css"
import type { Hotspot } from "./hotspots-tab-content"
import { getPureAirBasemapConfig } from "@/lib/environment/map-providers"

interface Props {
  hotspots: Hotspot[]
  loading: boolean
}

const TYPE_COLORS = {
  heat: "#f97316", // orange-500
  pollution: "#10b981", // emerald-500
  rain: "#3b82f6", // blue-500
  waterlogging: "#06b6d4" // cyan-500
}

const TYPE_EMOJIS = {
  heat: "🔥",
  pollution: "😷",
  rain: "🌧️",
  waterlogging: "🌊"
}

export function ThaneHotspotsMapImpl({ hotspots, loading }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [19.215, 72.978],
      zoom: 12,
      zoomControl: true,
      attributionControl: false,
    })

    const basemap = getPureAirBasemapConfig()
    L.tileLayer(basemap.primary.url, {
      attribution: basemap.primary.attribution,
      maxZoom: basemap.primary.maxZoom,
    }).addTo(map)

    mapRef.current = map
    layerRef.current = L.layerGroup().addTo(map)

    return () => {
      map.remove()
      mapRef.current = null
      layerRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const layer = layerRef.current
    if (!map || !layer || loading) return

    layer.clearLayers()

    hotspots.forEach((h) => {
      const color = TYPE_COLORS[h.type]
      const emoji = TYPE_EMOJIS[h.type]
      
      const isCritical = h.severity === "critical"
      const size = isCritical ? 50 : 40
      const anchor = size / 2

      // Draw a subtle pulse circle
      L.circle([h.lat, h.lon], {
        radius: isCritical ? 800 : 500,
        color: color,
        fillColor: color,
        fillOpacity: 0.2,
        weight: 1,
      }).addTo(layer)

      const badgeHtml = `
        <div style="font-size:20px; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.5));">
          ${emoji}
        </div>
      `

      const icon = L.divIcon({
        className: "",
        html: `
          <div style="
            background: ${color};
            border-radius: 50%;
            width: ${size}px; height: ${size}px;
            display: flex; align-items: center; justify-content: center;
            border: 2px solid white;
            box-shadow: 0 0 15px ${color};
            ${isCritical ? 'animation: pulse 2s infinite;' : ''}
          ">
            ${badgeHtml}
          </div>
          <style>
            @keyframes pulse {
              0% { box-shadow: 0 0 0 0 ${color}80; }
              70% { box-shadow: 0 0 0 15px ${color}00; }
              100% { box-shadow: 0 0 0 0 ${color}00; }
            }
          </style>
        `,
        iconSize: [size, size],
        iconAnchor: [anchor, anchor],
      })

      L.marker([h.lat, h.lon], { icon })
        .bindTooltip(`
          <div class="text-center font-sans">
            <div class="font-bold text-sm">${h.areaName}</div>
            <div class="text-xs opacity-80 capitalize">${h.type} Risk</div>
            <div class="text-sm font-black mt-1" style="color: ${color}">${h.value}</div>
          </div>
        `, { direction: 'top', offset: [0, -20], className: 'bg-slate-900 text-white border-slate-700' })
        .addTo(layer)
    })
    
    // Fit bounds if we have hotspots
    if (hotspots.length > 0) {
      const group = new L.FeatureGroup(layer.getLayers())
      map.fitBounds(group.getBounds().pad(0.2), { animate: true })
    }

  }, [hotspots, loading])

  return (
    <div className="relative w-full h-[520px] rounded-xl overflow-hidden border border-border shadow-sm">
      <div ref={containerRef} className="w-full h-full" />
      
      {loading && (
        <div className="absolute inset-0 z-[2000] flex items-center justify-center bg-slate-900/70 backdrop-blur-sm rounded-xl">
          <div className="flex flex-col items-center gap-3">
            <div className="h-10 w-10 rounded-full border-4 border-rose-500 border-t-transparent animate-spin" />
            <div className="text-sm text-white font-medium">Scanning for Threats…</div>
          </div>
        </div>
      )}
    </div>
  )
}
