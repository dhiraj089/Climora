"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import L from "leaflet"
import "leaflet/dist/leaflet.css"
import { getPureAirBasemapConfig } from "@/lib/environment/map-providers"
import { getUsAqiVisuals } from "@/lib/environment/pureair-utils"

export interface PureAirMapPoint {
  id: string
  name: string
  state?: string | null
  lat: number
  lon: number
  usAqi: number | null
  pm25: number | null
  pm10: number | null
  no2: number | null
  o3: number | null
  co: number | null
  so2: number | null
  timestamp: string | null
  isSelected?: boolean
}

interface Props {
  points: PureAirMapPoint[]
  centerLat: number
  centerLon: number
  selectedId: string | null
  onSelectPoint: (point: PureAirMapPoint) => void
  zoom?: number
  interactiveScroll?: boolean
  recenterSignal?: number
  zoomDeltaSignal?: { seq: number; delta: number } | null
  onBasemapChange?: (providerName: string) => void
}

export function PureAirMapImpl({
  points,
  centerLat,
  centerLon,
  selectedId,
  onSelectPoint,
  zoom = 12,
  interactiveScroll = false,
  recenterSignal = 0,
  zoomDeltaSignal = null,
  onBasemapChange,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const tileLayerRef = useRef<L.TileLayer | null>(null)
  const haloLayerRef = useRef<L.LayerGroup | null>(null)
  const markerLayerRef = useRef<L.LayerGroup | null>(null)

  const basemapConfig = useMemo(() => getPureAirBasemapConfig(), [])
  const [activeProviderId, setActiveProviderId] = useState<"carto" | "osm">(
    basemapConfig.primary.id
  )

  const activeProvider =
    activeProviderId === "carto" && basemapConfig.hasCartoKey
      ? basemapConfig.primary
      : basemapConfig.fallback

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current
    if (!el || mapRef.current) return

    const map = L.map(el, {
      zoomControl: false,
      scrollWheelZoom: interactiveScroll,
      attributionControl: true,
    }).setView([centerLat, centerLon], zoom)

    mapRef.current = map
    haloLayerRef.current = L.layerGroup().addTo(map)
    markerLayerRef.current = L.layerGroup().addTo(map)

    const invalidateTimer = window.setTimeout(() => {
      map.invalidateSize()
    }, 60)

    let resizeObserver: ResizeObserver | null = null
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize()
      })
      resizeObserver.observe(el)
    }

    const handleOrientationOrResize = () => map.invalidateSize()
    window.addEventListener("resize", handleOrientationOrResize)
    window.addEventListener("orientationchange", handleOrientationOrResize)

    return () => {
      window.clearTimeout(invalidateTimer)
      resizeObserver?.disconnect()
      window.removeEventListener("resize", handleOrientationOrResize)
      window.removeEventListener("orientationchange", handleOrientationOrResize)
      map.remove()
      mapRef.current = null
      tileLayerRef.current = null
      haloLayerRef.current = null
      markerLayerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactiveScroll])

  // Manage tile layer & automatic fallback while preserving map state
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current)
      tileLayerRef.current = null
    }

    let tileErrorCount = 0
    const layer = L.tileLayer(activeProvider.url, {
      attribution: activeProvider.attribution,
      maxZoom: activeProvider.maxZoom,
      opacity: 1,
    })

    layer.on("tileerror", () => {
      tileErrorCount += 1
      if (activeProvider.id === "carto" && tileErrorCount >= 2) {
        setActiveProviderId("osm")
      }
    })

    layer.addTo(map)
    tileLayerRef.current = layer
    onBasemapChange?.(activeProvider.name)

    return () => {
      if (tileLayerRef.current === layer && mapRef.current) {
        mapRef.current.removeLayer(layer)
        tileLayerRef.current = null
      }
    }
  }, [activeProvider, onBasemapChange])

  // Pan/zoom when center or recenter signal changes
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.setView([centerLat, centerLon], zoom, { animate: true })
    const t = window.setTimeout(() => map.invalidateSize(), 150)
    return () => window.clearTimeout(t)
  }, [centerLat, centerLon, zoom, recenterSignal])

  // Handle explicit +/- zoom buttons
  useEffect(() => {
    const map = mapRef.current
    if (!map || !zoomDeltaSignal) return
    if (zoomDeltaSignal.delta > 0) map.zoomIn()
    else if (zoomDeltaSignal.delta < 0) map.zoomOut()
  }, [zoomDeltaSignal])

  // Render data-driven AQI indicator halos + circular AQI markers
  useEffect(() => {
    const map = mapRef.current
    const haloLayer = haloLayerRef.current
    const markerLayer = markerLayerRef.current
    if (!map || !haloLayer || !markerLayer) return

    haloLayer.clearLayers()
    markerLayer.clearLayers()

    points.forEach((pt) => {
      const visuals = getUsAqiVisuals(pt.usAqi)
      const isSelected = pt.id === selectedId || pt.isSelected

      // Data-driven visual AQI indicator halo (not a measured street-level boundary)
      if (pt.usAqi !== null && Number.isFinite(pt.usAqi)) {
        const radiusMeters = isSelected ? 1900 : 1250
        const halo = L.circle([pt.lat, pt.lon], {
          radius: radiusMeters,
          color: visuals.color,
          weight: isSelected ? 1.5 : 1,
          opacity: isSelected ? 0.45 : 0.28,
          fillColor: visuals.color,
          fillOpacity: isSelected ? 0.22 : 0.13,
          interactive: false,
        })
        halo.addTo(haloLayer)
      }

      const size = isSelected ? 46 : 38
      const innerSize = isSelected ? 40 : 32
      const icon = L.divIcon({
        className: "",
        html: `
          <div style="
            position: relative;
            width: ${size}px;
            height: ${size}px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
          ">
            ${
              isSelected
                ? `<div style="position:absolute;inset:-4px;border-radius:9999px;border:2.5px solid ${visuals.color};opacity:0.55;background:rgba(255,255,255,0.18);"></div>`
                : ""
            }
            <div style="
              width: ${innerSize}px;
              height: ${innerSize}px;
              border-radius: 9999px;
              background: ${visuals.color};
              border: 2.5px solid #FFFFFF;
              box-shadow: 0 3px 10px rgba(41,45,54,0.32);
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              color: #FFFFFF;
              font-family: ui-monospace, SFMono-Regular, monospace;
            ">
              <span style="font-size:${isSelected ? 13 : 11}px;font-weight:800;line-height:1;">
                ${pt.usAqi !== null ? pt.usAqi : "—"}
              </span>
            </div>
          </div>
        `,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      })

      const marker = L.marker([pt.lat, pt.lon], {
        icon,
        zIndexOffset: isSelected ? 500 : 100,
      })
      marker.bindTooltip(
        `${pt.name}${pt.usAqi !== null ? ` · ${pt.usAqi} US AQI (${visuals.shortLevel})` : ""}`,
        {
          direction: "top",
          offset: [0, -18],
        }
      )
      marker.on("click", () => {
        onSelectPoint(pt)
      })
      marker.addTo(markerLayer)
    })
  }, [points, selectedId, onSelectPoint])

  return <div ref={containerRef} className="w-full h-full z-0" />
}
