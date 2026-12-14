"use client"

import { useEffect, useRef } from "react"
import L from "leaflet"
import "leaflet/dist/leaflet.css"
import type { AreaAirQuality } from "@/lib/thane-areas"
import { getPureAirBasemapConfig } from "@/lib/environment/map-providers"
import { getAqiInfo } from "./air-quality-tab-content"

interface Props {
  areas: AreaAirQuality[]
  loading: boolean
  selectedArea: string | null
  onSelectArea: (name: string) => void
}

export function ThaneAqiMapImpl({ areas, loading, selectedArea, onSelectArea }: Props) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const layerGroupRef = useRef<L.LayerGroup | null>(null)
  const markersRef = useRef<Map<string, L.Marker>>(new Map())

  // Initialize Leaflet map
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return

    const map = L.map(mapRef.current, { zoomControl: false }).setView([19.215, 72.978], 13)
    L.control.zoom({ position: "bottomright" }).addTo(map)

    const basemap = getPureAirBasemapConfig()
    L.tileLayer(basemap.primary.url, {
      attribution: basemap.primary.attribution,
      maxZoom: basemap.primary.maxZoom,
    }).addTo(map)

    mapInstanceRef.current = map
    layerGroupRef.current = L.layerGroup().addTo(map)

    return () => {
      map.remove()
      mapInstanceRef.current = null
    }
  }, [])

  // Render locality AQI markers
  useEffect(() => {
    const map = mapInstanceRef.current
    const layerGroup = layerGroupRef.current
    if (!map || !layerGroup) return

    layerGroup.clearLayers()
    markersRef.current.clear()

    areas.forEach(area => {
      if (area.aqi === null) return

      const info = getAqiInfo(area.aqi)
      const isSelected = area.name === selectedArea

      // AQI soft heat circle
      L.circle([area.lat, area.lon], {
        radius: 800,
        fillColor: info.color,
        fillOpacity: isSelected ? 0.35 : 0.22,
        color: info.color,
        weight: isSelected ? 2 : 0.5,
        interactive: false,
      }).addTo(layerGroup)

      // Temperature / AQI badge marker
      const icon = L.divIcon({
        className: "",
        html: `
          <div style="position:relative;width:56px;height:56px;">
            <div style="
              position:absolute;inset:0;
              background:${info.color};
              border-radius:50%;
              opacity:0.25;
            "></div>
            <div style="
              position:absolute;inset:3px;
              background:${info.color};
              border:2.5px solid ${isSelected ? '#00f0ff' : 'rgba(255,255,255,0.95)'};
              border-radius:50%;
              display:flex;flex-direction:column;
              align-items:center;justify-content:center;
              box-shadow:0 4px 14px rgba(0,0,0,0.4);
              cursor:pointer;
            ">
              <span style="
                color:#fff;font-weight:900;
                font-size:11px;font-family:monospace;
                text-shadow:0 1px 3px rgba(0,0,0,0.8);
                line-height:1;
              ">${area.aqi}</span>
              <span style="
                color:rgba(255,255,255,0.9);
                font-size:7.5px;font-weight:700;
                text-transform:uppercase;
                margin-top:1px;
              ">AQI</span>
            </div>
          </div>`,
        iconSize: [56, 56],
        iconAnchor: [28, 28],
      })

      const marker = L.marker([area.lat, area.lon], { icon })

      marker.bindPopup(`
        <div style="font-family:system-ui,sans-serif;min-width:180px;padding:4px 0">
          <div style="font-weight:700;font-size:14px;margin-bottom:6px;color:#111">${area.name}</div>
          <div style="margin-bottom:6px">
            <span style="background:${info.color};color:#fff;font-weight:800;font-size:16px;font-family:monospace;padding:3px 10px;border-radius:6px">
              ${area.aqi} AQI · ${info.level}
            </span>
          </div>
          <div style="font-size:11px;color:#444;margin-top:6px;line-height:1.4">
            <div>💨 <b>PM2.5:</b> ${area.pm2_5?.toFixed(1) ?? '—'} μg/m³</div>
            <div>🌫️ <b>PM10:</b> ${area.pm10?.toFixed(1) ?? '—'} μg/m³</div>
            <div>🚗 <b>CO:</b> ${area.co?.toFixed(1) ?? '—'} μg/m³</div>
            <div>🏭 <b>NO2:</b> ${area.no2?.toFixed(1) ?? '—'} μg/m³</div>
            <div>☀️ <b>O3:</b> ${area.o3?.toFixed(1) ?? '—'} μg/m³</div>
          </div>
          <div style="font-size:10px;color:#888;margin-top:8px;border-top:1px solid #eee;padding-top:4px">
            📍 ${area.lat.toFixed(4)}°N, ${area.lon.toFixed(4)}°E
          </div>
        </div>
      `, { maxWidth: 240 })

      marker.on("click", () => onSelectArea(area.name))
      layerGroup.addLayer(marker)
      markersRef.current.set(area.name, marker)
    })
  }, [areas, selectedArea, onSelectArea])

  // Fly to selected area
  useEffect(() => {
    if (!selectedArea) return
    const map = mapInstanceRef.current
    const marker = markersRef.current.get(selectedArea)
    const area = areas.find(a => a.name === selectedArea)
    if (!map || !area) return

    map.flyTo([area.lat, area.lon], 15, { animate: true, duration: 1.2 })
    const timeout = setTimeout(() => {
      marker?.openPopup()
    }, 1300)
    return () => clearTimeout(timeout)
  }, [selectedArea, areas])

  return (
    <div className="relative w-full h-[520px] rounded-xl overflow-hidden border border-border shadow-sm">
      {loading && (
        <div className="absolute inset-0 z-[500] flex items-center justify-center bg-background/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand border-t-transparent" />
            <div className="text-sm font-medium text-muted-foreground">Fetching live air quality...</div>
          </div>
        </div>
      )}
      <div ref={mapRef} className="w-full h-full z-0" />

      {/* AQI Scale Legend */}
      <div className="absolute bottom-4 left-4 z-[400] rounded-xl border border-border bg-card/95 backdrop-blur p-3 shadow-md w-56">
        <div className="text-[11px] font-bold text-foreground mb-2 text-center">US Air Quality Index (AQI)</div>
        <div className="space-y-1 text-[10px]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#10b981]" /><span className="text-foreground font-semibold">Good</span></div>
            <span className="font-mono text-muted-foreground">0 – 50</span>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#eab308]" /><span className="text-foreground font-semibold">Moderate</span></div>
            <span className="font-mono text-muted-foreground">51 – 100</span>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#f97316]" /><span className="text-foreground font-semibold">Unhealthy (Sensitive)</span></div>
            <span className="font-mono text-muted-foreground">101 – 150</span>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#ef4444]" /><span className="text-foreground font-semibold">Unhealthy</span></div>
            <span className="font-mono text-muted-foreground">151 – 200</span>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#a855f7]" /><span className="text-foreground font-semibold">Very Unhealthy</span></div>
            <span className="font-mono text-muted-foreground">201 – 300</span>
          </div>
        </div>
      </div>
    </div>
  )
}
