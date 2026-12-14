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

function getRainColor(rain: number | null): string {
  if (rain === null) return "#64748b"
  if (rain <= 0)    return "#334155"
  if (rain < 2.5)   return "#38bdf8"
  if (rain < 7.6)   return "#3b82f6"
  if (rain < 50)    return "#1d4ed8"
  return "#7c3aed"
}

function getRainLabel(rain: number | null): string {
  if (rain === null) return "No data"
  if (rain <= 0)    return "No Rain"
  if (rain < 2.5)   return "Light Rain"
  if (rain < 7.6)   return "Moderate Rain"
  if (rain < 50)    return "Heavy Rain"
  return "Violent Rain"
}

// Label for weather condition shown in corner badge
const CONDITION_LABEL: Record<string, string> = {
  "sunny":      "☀️ Sunny",
  "cloudy":     "☁️ Cloudy",
  "rain":       "🌧️ Light Rain",
  "heavy-rain": "🌧️ Heavy Rain",
  "storm":      "⛈️ Thunderstorm",
  "windy":      "💨 Windy",
  "none":       "",
}

export function ThaneRainfallMapImpl({ areas, loading, selectedArea, onSelectArea }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef       = useRef<L.Map | null>(null)
  const layerRef     = useRef<L.LayerGroup | null>(null)

  // Current selected area data for the weather overlay
  const selArea    = areas.find((a) => a.name === selectedArea) || areas[0]
  const condition  = getConditionFromCode(
    selArea?.weathercode ?? null,
    selArea?.currentRain ?? null,
    selArea?.windspeed   ?? null,
  )
  const windspeed  = selArea?.windspeed ?? 0

  // ── Init map once ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [19.215, 72.978],
      zoom: 12,
      zoomControl: true,
      attributionControl: true,
    })

    // Esri satellite basemap
    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Tiles © Esri", maxZoom: 19 }
    ).addTo(map)

    // Esri reference boundaries & place labels (no unauthorized CARTO key)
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

  // ── Render markers whenever data / selection changes ───────────────────────
  useEffect(() => {
    const map   = mapRef.current
    const layer = layerRef.current
    if (!map || !layer || loading) return

    layer.clearLayers()

    areas.forEach((area) => {
      const rain       = area.currentRain ?? 0
      const color      = getRainColor(area.currentRain)
      const label      = getRainLabel(area.currentRain)
      const isSelected = area.name === selectedArea
      const radius     = isSelected ? 1200 : 900

      // Soft fill circle
      L.circle([area.lat, area.lon], {
        radius,
        color,
        fillColor: color,
        fillOpacity: isSelected ? 0.55 : 0.38,
        weight: isSelected ? 2.5 : 1.2,
        opacity: isSelected ? 1 : 0.7,
      }).addTo(layer)

      // Badge icon
      const size   = isSelected ? 48 : 40
      const anchor = size / 2
      const badgeHtml = rain > 0
        ? `${rain.toFixed(1)}<br/><span style="font-size:8px">mm/h</span>`
        : `0<br/><span style="font-size:8px">dry</span>`

      const icon = L.divIcon({
        className: "",
        html: `<div style="
          background:${color};color:white;border-radius:50%;
          width:${size}px;height:${size}px;
          display:flex;flex-direction:column;align-items:center;justify-content:center;
          font-size:11px;font-weight:700;font-family:monospace;line-height:1.1;text-align:center;
          border:${isSelected ? "3px solid white" : "1.5px solid rgba(255,255,255,0.4)"};
          box-shadow:0 2px 8px rgba(0,0,0,0.5);">${badgeHtml}</div>`,
        iconSize:   [size, size],
        iconAnchor: [anchor, anchor],
      })

      const popup = `
        <div style="font-family:sans-serif;min-width:210px;padding:4px">
          <div style="font-weight:700;font-size:13px;margin-bottom:6px;color:#1e293b">${area.name}</div>
          <table style="width:100%;border-collapse:collapse;font-size:11px">
            <tr><td style="padding:2px 0;color:#64748b">Intensity</td>
                <td style="text-align:right;font-weight:700;color:${color}">${label}</td></tr>
            <tr><td style="padding:2px 0;color:#64748b">Current Rain</td>
                <td style="text-align:right;font-weight:700">${area.currentRain !== null ? area.currentRain.toFixed(2) + " mm/h" : "—"}</td></tr>
            <tr><td style="padding:2px 0;color:#64748b">Precip 1h</td>
                <td style="text-align:right">${area.precipitation1h !== null ? area.precipitation1h.toFixed(2) + " mm" : "—"}</td></tr>
            <tr><td style="padding:2px 0;color:#64748b">Today Total</td>
                <td style="text-align:right">${area.dailyRain !== null ? area.dailyRain.toFixed(1) + " mm" : "—"}</td></tr>
            <tr><td style="padding:2px 0;color:#64748b">Weekly Total</td>
                <td style="text-align:right">${area.weeklyRain !== null ? area.weeklyRain.toFixed(1) + " mm" : "—"}</td></tr>
            <tr><td style="padding:2px 0;color:#64748b">Wind Speed</td>
                <td style="text-align:right">${area.windspeed !== null ? area.windspeed.toFixed(1) + " km/h" : "—"}</td></tr>
          </table>
        </div>`

      L.marker([area.lat, area.lon], { icon })
        .addTo(layer)
        .bindPopup(popup, { maxWidth: 260 })
        .on("click", () => {
          onSelectArea(area.name)
          map.flyTo([area.lat, area.lon], 15, { animate: true, duration: 1.1 })
        })
    })
  }, [areas, loading, selectedArea, onSelectArea])

  // ── Fly to selected area ───────────────────────────────────────────────────
  useEffect(() => {
    if (!mapRef.current || !selectedArea) return
    const area = areas.find((a) => a.name === selectedArea)
    if (area) {
      mapRef.current.flyTo([area.lat, area.lon], 15, { animate: true, duration: 1.1 })
    }
  }, [selectedArea, areas])

  return (
    <div className="relative w-full h-[520px] rounded-xl overflow-hidden border border-border shadow-sm">
      {/* Leaflet map */}
      <div ref={containerRef} className="w-full h-full" />

      {/* ── Live weather animation canvas overlay ── */}
      {!loading && (
        <WeatherCanvasOverlay
          condition={condition}
          windspeed={windspeed}
          intensity={selArea?.intensity}
        />
      )}

      {/* Live weather condition badge */}
      {!loading && condition !== "none" && (
        <div className="absolute top-3 right-3 z-[1000] flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-900/85 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm shadow-lg animate-in fade-in duration-500">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" />
          {CONDITION_LABEL[condition] || condition}
          {windspeed > 0 && (
            <span className="ml-1 text-slate-400 font-normal">· {windspeed.toFixed(0)} km/h</span>
          )}
        </div>
      )}

      {/* Rainfall legend */}
      <div className="absolute bottom-4 left-4 z-[1000] rounded-xl border border-white/20 bg-slate-900/90 px-3 py-2.5 text-xs backdrop-blur-sm shadow-lg">
        <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Rainfall Intensity
        </div>
        {[
          { label: "No Rain",             color: "#334155" },
          { label: "Light  (<2.5 mm/h)",  color: "#38bdf8" },
          { label: "Moderate  (2.5–7.6)", color: "#3b82f6" },
          { label: "Heavy  (7.6–50)",     color: "#1d4ed8" },
          { label: "Violent  (>50)",      color: "#7c3aed" },
        ].map((e) => (
          <div key={e.label} className="flex items-center gap-2 py-0.5">
            <span className="h-2.5 w-5 rounded-sm flex-shrink-0" style={{ backgroundColor: e.color }} />
            <span className="text-slate-200 text-[10px]">{e.label}</span>
          </div>
        ))}
      </div>

      {/* Loading overlay */}
      {loading && (
        <div className="absolute inset-0 z-[2000] flex items-center justify-center bg-slate-900/70 backdrop-blur-sm rounded-xl">
          <div className="flex flex-col items-center gap-3">
            <div className="h-10 w-10 rounded-full border-4 border-blue-400 border-t-transparent animate-spin" />
            <div className="text-sm text-white font-medium">Loading Rainfall Data…</div>
          </div>
        </div>
      )}
    </div>
  )
}
