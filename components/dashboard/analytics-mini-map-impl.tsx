"use client"

import { useEffect, useRef } from "react"
import L from "leaflet"
import "leaflet/dist/leaflet.css"
import { THANE_AREAS } from "@/lib/thane-areas"

interface Props {
  onSelectLocality: (name: string) => void
}

export function AnalyticsMiniMapImpl({ onSelectLocality }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const onSelectRef = useRef(onSelectLocality)

  useEffect(() => {
    onSelectRef.current = onSelectLocality
  }, [onSelectLocality])

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    // Center on Thane
    const map = L.map(containerRef.current, {
      center: [19.215, 72.978],
      zoom: 11,
      zoomControl: false,
      attributionControl: true,
    })

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map)

    mapRef.current = map

    // Render hotspot dots
    THANE_AREAS.forEach((area) => {
      const isCritical = area.name === "Kopri" || area.name === "Majiwada" || area.name === "Thane Station"
      const color = isCritical ? "#ef4444" : "#f97316"

      const marker = L.circleMarker([area.lat, area.lon], {
        radius: isCritical ? 7 : 5,
        fillColor: color,
        color: "#ffffff",
        weight: 1.5,
        opacity: 0.9,
        fillOpacity: 0.85,
      })

      marker.bindTooltip(`<b>${area.name}</b><br/>Click to inspect`, {
        direction: "top",
        className: "custom-leaflet-tooltip",
      })

      marker.on("click", () => {
        if (onSelectRef.current) {
          onSelectRef.current(area.name)
        }
      })

      marker.addTo(map)
    })

    return () => {
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
      }
    }
  }, [])

  return (
    <div className="w-full h-full rounded-xl overflow-hidden relative">
      <div ref={containerRef} className="w-full h-full min-h-[160px]" />
    </div>
  )
}
