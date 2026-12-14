"use client"

import React, { useEffect, useRef, useState, useCallback, useMemo } from "react"
import * as maplibregl from "maplibre-gl"
import "maplibre-gl/dist/maplibre-gl.css"
import {
  Plus,
  Minus,
  Crosshair,
  Layers as LayersIcon,
  Maximize2,
  Minimize2,
  BarChart2,
  Info,
  AlertTriangle,
  Trees,
  X,
  RotateCcw,
  Eye,
  Compass,
  Sparkles,
} from "lucide-react"
import type {
  EnvironmentalMapLayer,
  HeatMapPayload,
  HeatMapPoint,
  HeatSubVariable,
  MapSeverityTier,
} from "@/lib/environment/heat-map-types"

export type BasemapMode = "satellite" | "terrain" | "hybrid"

interface EarthIntelligenceMapProps {
  payload: HeatMapPayload
  activeLayer: EnvironmentalMapLayer
  heatSubVariable: HeatSubVariable
  fiveYearTrend: boolean
  syntheticDemoMode: boolean
  isLoading: boolean
  onSelectPoint: (point: HeatMapPoint) => void
  onChangeHeatSubVariable: (sub: HeatSubVariable) => void
  onToggleSyntheticDemo: (next: boolean) => void
  onLocateUser: (lat: number, lon: number) => void
  onOpenCitizenReport: (coords: { lat: number; lon: number }) => void
  onOpenGreenPlanner: () => void
  onRecenterScope: () => void
}

const INDIA_DEFAULT_CENTER: [number, number] = [79.5, 22.2]
const INDIA_DEFAULT_ZOOM = 4.15

const SEVERITY_HEX: Record<MapSeverityTier, string> = {
  low: "#61AF50",
  moderate: "#F4CF43",
  high: "#F28A24",
  severe: "#E43B45",
  extreme: "#8A36B2",
  unavailable: "#94A3B8",
}

function buildLayerHeatmapColorExpression(layer: EnvironmentalMapLayer): maplibregl.ExpressionSpecification {
  if (layer === "rainfall" || layer === "waterlogging") {
    return [
      "interpolate",
      ["linear"],
      ["heatmap-density"],
      0, "rgba(0,0,0,0)",
      0.15, "rgba(56, 189, 248, 0.35)",
      0.38, "rgba(14, 165, 233, 0.62)",
      0.62, "rgba(37, 99, 235, 0.80)",
      0.82, "rgba(79, 70, 229, 0.90)",
      1.0, "rgba(124, 58, 237, 0.96)",
    ]
  }
  if (layer === "vegetation") {
    return [
      "interpolate",
      ["linear"],
      ["heatmap-density"],
      0, "rgba(0,0,0,0)",
      0.16, "rgba(180, 140, 72, 0.42)",
      0.40, "rgba(163, 196, 86, 0.65)",
      0.65, "rgba(97, 175, 80, 0.80)",
      0.85, "rgba(45, 134, 68, 0.88)",
      1.0, "rgba(22, 101, 52, 0.95)",
    ]
  }
  if (layer === "built_up") {
    return [
      "interpolate",
      ["linear"],
      ["heatmap-density"],
      0, "rgba(0,0,0,0)",
      0.18, "rgba(214, 184, 132, 0.40)",
      0.42, "rgba(226, 149, 78, 0.68)",
      0.68, "rgba(217, 107, 48, 0.84)",
      0.86, "rgba(180, 65, 42, 0.90)",
      1.0, "rgba(138, 43, 56, 0.96)",
    ]
  }
  if (layer === "aqi") {
    return [
      "interpolate",
      ["linear"],
      ["heatmap-density"],
      0, "rgba(0,0,0,0)",
      0.16, "rgba(97, 175, 80, 0.40)",
      0.36, "rgba(244, 207, 67, 0.68)",
      0.58, "rgba(242, 138, 36, 0.82)",
      0.80, "rgba(228, 59, 69, 0.90)",
      1.0, "rgba(138, 54, 178, 0.96)",
    ]
  }
  // Heat (Air Temp / LST): Luminous atmospheric thermal gradient
  return [
    "interpolate",
    ["linear"],
    ["heatmap-density"],
    0, "rgba(0,0,0,0)",
    0.08, "rgba(97, 175, 80, 0.34)",
    0.22, "rgba(244, 207, 67, 0.68)",
    0.42, "rgba(242, 138, 36, 0.85)",
    0.66, "rgba(228, 59, 69, 0.93)",
    0.85, "rgba(196, 28, 44, 0.96)",
    1.0, "rgba(138, 54, 178, 0.98)",
  ]
}

function buildBasemapStyle(): maplibregl.StyleSpecification {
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
        attribution: "Esri, Maxar, Earthstar Geographics, GIS User Community",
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
      "esri-shaded-relief": {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        maxzoom: 13,
        attribution: "Esri World Shaded Relief",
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
          "raster-saturation": 0.12,
          "raster-contrast": 0.08,
          "raster-brightness-min": 0.03,
        },
      },
      {
        id: "base-shaded-relief",
        type: "raster",
        source: "esri-shaded-relief",
        layout: { visibility: "none" },
        paint: { "raster-opacity": 1 },
      },
      {
        id: "base-terrain",
        type: "raster",
        source: "esri-terrain",
        layout: { visibility: "none" },
        paint: { "raster-opacity": 0.72 },
      },
      {
        id: "base-hillshade",
        type: "hillshade",
        source: "aws-terrarium-dem",
        layout: { visibility: "none" },
        paint: {
          "hillshade-exaggeration": 0.55,
          "hillshade-shadow-color": "#1E293B",
          "hillshade-highlight-color": "#FEF9C3",
        },
      },
      {
        id: "base-boundaries",
        type: "raster",
        source: "esri-boundaries",
        layout: { visibility: "visible" },
        paint: { "raster-opacity": 0.58 },
      },
    ],
  }
}

function pointsToGeoJson(points: HeatMapPoint[], selectedId: string): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: points.map((p) => {
      // Vegetation glow uses actual NDVI greenness when vegetation layer active; other layers use severity glowWeight
      const weight = p.activeValue === null ? 0 : Math.max(0.08, p.glowWeight)
      return {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [p.longitude, p.latitude],
        },
        properties: {
          locationId: p.locationId,
          city: p.city,
          state: p.state,
          activeFormattedValue: p.activeFormattedValue,
          severity: p.severity,
          severityLabel: p.severityLabel,
          color: SEVERITY_HEX[p.severity] ?? "#94A3B8",
          glowWeight: weight,
          hasData: p.activeValue !== null ? 1 : 0,
          isSelected: p.locationId === selectedId ? 1 : 0,
        },
      }
    }),
  }
}

interface ProjectedLabel {
  point: HeatMapPoint
  x: number
  y: number
  isSelected: boolean
}

function computeNiceScaleKm(metersPerPixel: number, maxBarPx = 155): {
  totalKm: number
  barWidthPx: number
  ticks: [number, number, number, number]
} {
  const rawKm = (metersPerPixel * maxBarPx) / 1000
  const candidates = [2, 5, 10, 20, 40, 80, 100, 200, 400, 800, 1000, 2000, 4000]
  let chosen = candidates[candidates.length - 1]
  for (const c of candidates) {
    if (c >= rawKm * 0.65) {
      chosen = c
      break
    }
  }
  const barWidthPx = Math.max(78, Math.min(185, Math.round((chosen * 1000) / Math.max(metersPerPixel, 1))))
  return {
    totalKm: chosen,
    barWidthPx,
    ticks: [0, Math.round(chosen * 0.25), Math.round(chosen * 0.5), chosen],
  }
}

export function EarthIntelligenceMap({
  payload,
  activeLayer,
  heatSubVariable,
  fiveYearTrend,
  syntheticDemoMode,
  isLoading,
  onSelectPoint,
  onChangeHeatSubVariable,
  onToggleSyntheticDemo,
  onLocateUser,
  onOpenCitizenReport,
  onOpenGreenPlanner,
  onRecenterScope,
}: EarthIntelligenceMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapHostRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const mapLoadedRef = useRef(false)
  const pointsRef = useRef<HeatMapPoint[]>(payload.points)
  const onSelectPointRef = useRef(onSelectPoint)

  const [basemap, setBasemap] = useState<BasemapMode>("satellite")
  const [is3D, setIs3D] = useState(false)
  const [is3DSupported, setIs3DSupported] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [layersDrawerOpen, setLayersDrawerOpen] = useState(false)
  const [showGlowField, setShowGlowField] = useState(true)
  const [glowOpacity, setGlowOpacity] = useState(0.82)
  const [showBoundaries, setShowBoundaries] = useState(true)
  const [showFloatingLabels, setShowFloatingLabels] = useState(true)
  const [showComparisonInfo, setShowComparisonInfo] = useState(false)
  const [tileError, setTileError] = useState<string | null>(null)
  const [geoNotice, setGeoNotice] = useState<string | null>(null)
  const [hoveredPoint, setHoveredPoint] = useState<{
    point: HeatMapPoint
    x: number
    y: number
  } | null>(null)
  const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([])
  const [scaleInfo, setScaleInfo] = useState<{
    totalKm: number
    barWidthPx: number
    ticks: [number, number, number, number]
  }>({
    totalKm: 2000,
    barWidthPx: 148,
    ticks: [0, 500, 1000, 2000],
  })

  pointsRef.current = payload.points
  onSelectPointRef.current = onSelectPoint

  const selectedId = payload.selectedLocation.point.locationId

  // Recompute projected floating city labels with collision avoidance & dynamic geodesic scale
  const updateProjectedOverlays = useCallback(() => {
    const map = mapRef.current
    if (!map || !mapLoadedRef.current) return

    // 1. Dynamic geodesic scale bar based on center latitude and zoom
    const center = map.getCenter()
    const zoom = map.getZoom()
    const metersPerPixel =
      (156543.03392 * Math.cos((center.lat * Math.PI) / 180)) / Math.pow(2, zoom)
    setScaleInfo(computeNiceScaleKm(metersPerPixel))

    // 2. Collision-free floating labels
    const canvas = map.getCanvas()
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (width < 120 || height < 120) return

    const pts = pointsRef.current
    const sorted = [...pts].sort((a, b) => {
      const aSel = a.locationId === selectedId ? 2000 : 0
      const bSel = b.locationId === selectedId ? 2000 : 0
      const aHas = a.activeValue !== null ? 500 : 0
      const bHas = b.activeValue !== null ? 500 : 0
      const aPri = a.isPriorityLabel ? 120 : a.isCapital ? 40 : 10
      const bPri = b.isPriorityLabel ? 120 : b.isCapital ? 40 : 10
      return bSel + bHas + bPri - (aSel + aHas + aPri)
    })

    const maxLabels = zoom < 4.8 ? 10 : zoom < 6.5 ? 16 : 24
    const labelW = 128
    const labelH = fiveYearTrend ? 52 : 38
    const placedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = []
    const nextLabels: ProjectedLabel[] = []

    // Reserve safe margins for controls and floating Comparison panel
    const avoidZones = [
      { x1: 0, y1: 0, x2: 56, y2: 265 }, // Left vertical controls
      { x1: width - 295, y1: 0, x2: width, y2: 56 }, // Top-right view modes
      { x1: 0, y1: height - 135, x2: Math.min(395, width * 0.65), y2: height }, // Bottom-left Comparison
      { x1: width - 210, y1: height - 48, x2: width, y2: height }, // Bottom-right scale bar
    ]

    for (const p of sorted) {
      if (nextLabels.length >= maxLabels) break
      const proj = map.project([p.longitude, p.latitude])
      if (proj.x < 32 || proj.x > width - 32 || proj.y < 32 || proj.y > height - 32) continue

      const box = {
        x1: proj.x - labelW / 2,
        y1: proj.y - labelH - 12,
        x2: proj.x + labelW / 2,
        y2: proj.y - 6,
      }

      if (box.x1 < 10 || box.x2 > width - 10 || box.y1 < 10 || box.y2 > height - 10) continue

      const hitsAvoid = avoidZones.some(
        (z) => box.x1 < z.x2 && box.x2 > z.x1 && box.y1 < z.y2 && box.y2 > z.y1
      )
      if (hitsAvoid && p.locationId !== selectedId) continue

      const overlaps = placedBoxes.some(
        (b) =>
          box.x1 < b.x2 + 6 &&
          box.x2 + 6 > b.x1 &&
          box.y1 < b.y2 + 6 &&
          box.y2 + 6 > b.y1
      )
      if (overlaps) continue

      placedBoxes.push(box)
      nextLabels.push({
        point: p,
        x: proj.x,
        y: proj.y,
        isSelected: p.locationId === selectedId,
      })
    }

    setProjectedLabels(nextLabels)
  }, [selectedId, fiveYearTrend])

  // Initialize MapLibre GL JS Map
  useEffect(() => {
    if (!mapHostRef.current || mapRef.current) return

    maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs")

    const map = new maplibregl.Map({
      container: mapHostRef.current,
      style: buildBasemapStyle(),
      center: INDIA_DEFAULT_CENTER,
      zoom: INDIA_DEFAULT_ZOOM,
      minZoom: 3.1,
      maxZoom: 16,
      attributionControl: false,
      pitchWithRotate: true,
      dragRotate: true,
    })

    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right")

    map.on("load", () => {
      mapLoadedRef.current = true

      map.addSource("env-points", {
        type: "geojson",
        data: pointsToGeoJson(pointsRef.current, selectedId),
      })

      // Layer 1: GPU-accelerated luminous atmospheric heatmap glow field
      map.addLayer(
        {
          id: "heat-field-glow",
          type: "heatmap",
          source: "env-points",
          maxzoom: 13,
          paint: {
            "heatmap-weight": ["get", "glowWeight"],
            "heatmap-intensity": [
              "interpolate",
              ["linear"],
              ["zoom"],
              3, 1.35,
              5, 1.65,
              8, 1.95,
              11, 2.1,
            ],
            "heatmap-color": buildLayerHeatmapColorExpression(activeLayer),
            "heatmap-radius": [
              "interpolate",
              ["linear"],
              ["zoom"],
              3, 62,
              4.5, 96,
              6.5, 118,
              10, 74,
            ],
            "heatmap-opacity": 0.84,
          },
        },
        "base-boundaries"
      )

      // Layer 2: Soft radial point glow aura (stays crisp on zoom-in, never hides geography)
      map.addLayer(
        {
          id: "point-outer-halo",
          type: "circle",
          source: "env-points",
          paint: {
            "circle-radius": [
              "interpolate",
              ["linear"],
              ["zoom"],
              3, ["+", 14, ["*", ["get", "glowWeight"], 28]],
              6, ["+", 22, ["*", ["get", "glowWeight"], 38]],
              10, ["+", 26, ["*", ["get", "glowWeight"], 44]],
            ],
            "circle-color": ["get", "color"],
            "circle-blur": 0.92,
            "circle-opacity": [
              "case",
              ["==", ["get", "hasData"], 1],
              ["+", 0.3, ["*", ["get", "glowWeight"], 0.48]],
              0.12,
            ],
          },
        },
        "base-boundaries"
      )

      // Layer 3: Crisp core monitored coordinate dots above borders
      map.addLayer({
        id: "point-core",
        type: "circle",
        source: "env-points",
        paint: {
          "circle-radius": [
            "case",
            ["==", ["get", "isSelected"], 1],
            7.5,
            5.2,
          ],
          "circle-color": ["get", "color"],
          "circle-stroke-color": [
            "case",
            ["==", ["get", "isSelected"], 1],
            "#FFFFFF",
            "rgba(255,255,255,0.88)",
          ],
          "circle-stroke-width": [
            "case",
            ["==", ["get", "isSelected"], 1],
            2.6,
            1.6,
          ],
        },
      })

      map.on("mouseenter", "point-core", (e: maplibregl.MapLayerMouseEvent) => {
        map.getCanvas().style.cursor = "pointer"
        const feat = e.features?.[0]
        const locId = feat?.properties?.locationId as string | undefined
        const matched = pointsRef.current.find((p) => p.locationId === locId)
        if (matched) {
          setHoveredPoint({ point: matched, x: e.point.x, y: e.point.y })
        }
      })

      map.on("mouseleave", "point-core", () => {
        map.getCanvas().style.cursor = ""
        setHoveredPoint(null)
      })

      map.on("click", "point-core", (e: maplibregl.MapLayerMouseEvent) => {
        const feat = e.features?.[0]
        const locId = feat?.properties?.locationId as string | undefined
        const matched = pointsRef.current.find((p) => p.locationId === locId)
        if (matched) {
          onSelectPointRef.current(matched)
        }
      })

      updateProjectedOverlays()
    })

    map.on("move", updateProjectedOverlays)
    map.on("zoom", updateProjectedOverlays)
    map.on("resize", updateProjectedOverlays)
    map.on("error", (ev: maplibregl.ErrorEvent) => {
      if (ev?.error?.message?.toLowerCase().includes("tile")) {
        setTileError("Some basemap tiles failed to load; showing cached/fallback tiles.")
      }
    })

    mapRef.current = map

    return () => {
      mapLoadedRef.current = false
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sync GeoJSON data and layer colors whenever payload or activeLayer updates
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapLoadedRef.current) return

    const src = map.getSource("env-points") as maplibregl.GeoJSONSource | undefined
    if (src) {
      src.setData(pointsToGeoJson(payload.points, selectedId))
    }

    if (map.getLayer("heat-field-glow")) {
      map.setPaintProperty(
        "heat-field-glow",
        "heatmap-color",
        buildLayerHeatmapColorExpression(activeLayer)
      )
      map.setPaintProperty("heat-field-glow", "heatmap-opacity", showGlowField ? glowOpacity : 0)
    }

    if (map.getLayer("point-outer-halo")) {
      map.setPaintProperty(
        "point-outer-halo",
        "circle-opacity",
        showGlowField
          ? ["case", ["==", ["get", "hasData"], 1], ["*", glowOpacity, 0.72], 0.14]
          : 0.25
      )
    }

    updateProjectedOverlays()
  }, [payload, activeLayer, selectedId, showGlowField, glowOpacity, updateProjectedOverlays])

  // Sync Basemap Mode (Satellite | Terrain | Hybrid) & Boundaries
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapLoadedRef.current) return

    const setVis = (id: string, vis: "visible" | "none") => {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", vis)
    }

    if (basemap === "satellite") {
      setVis("base-satellite", "visible")
      setVis("base-shaded-relief", "none")
      setVis("base-terrain", "none")
      setVis("base-hillshade", "none")
      setVis("base-boundaries", showBoundaries ? "visible" : "none")
      if (map.getLayer("base-boundaries")) {
        map.setPaintProperty("base-boundaries", "raster-opacity", 0.56)
      }
    } else if (basemap === "terrain") {
      setVis("base-satellite", "none")
      setVis("base-shaded-relief", "visible")
      setVis("base-terrain", "visible")
      setVis("base-hillshade", "visible")
      setVis("base-boundaries", showBoundaries ? "visible" : "none")
      if (map.getLayer("base-boundaries")) {
        map.setPaintProperty("base-boundaries", "raster-opacity", 0.7)
      }
    } else {
      // Hybrid: Satellite + crisp boundaries & place labels
      setVis("base-satellite", "visible")
      setVis("base-shaded-relief", "none")
      setVis("base-terrain", "none")
      setVis("base-hillshade", "none")
      setVis("base-boundaries", "visible")
      if (map.getLayer("base-boundaries")) {
        map.setPaintProperty("base-boundaries", "raster-opacity", 0.96)
      }
    }
  }, [basemap, showBoundaries])

  // Smooth camera transition when scope/state/city changes
  const prevCameraKeyRef = useRef<string>("national")
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapLoadedRef.current) return

    const cameraKey = `${payload.scope}:${payload.selectedState ?? ""}:${payload.selectedCityId ?? ""}:${payload.selectedLocality ?? ""}`
    if (cameraKey === prevCameraKeyRef.current) return
    prevCameraKeyRef.current = cameraKey

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

    if (payload.scope === "national") {
      map.flyTo({
        center: INDIA_DEFAULT_CENTER,
        zoom: INDIA_DEFAULT_ZOOM,
        pitch: is3D ? 42 : 0,
        bearing: is3D ? -10 : 0,
        duration: prefersReducedMotion ? 0 : 950,
      })
    } else if (payload.scope === "state" && payload.points.length > 0) {
      if (payload.points.length === 1) {
        map.flyTo({
          center: [payload.points[0].longitude, payload.points[0].latitude],
          zoom: 7.4,
          pitch: is3D ? 50 : 0,
          duration: prefersReducedMotion ? 0 : 900,
        })
      } else {
        const bounds = new maplibregl.LngLatBounds()
        payload.points.forEach((p) => bounds.extend([p.longitude, p.latitude]))
        map.fitBounds(bounds, {
          padding: { top: 80, bottom: 135, left: 80, right: 80 },
          maxZoom: 7.8,
          duration: prefersReducedMotion ? 0 : 950,
        })
      }
    } else {
      const sel = payload.selectedLocation.point
      map.flyTo({
        center: [sel.longitude, sel.latitude],
        zoom: payload.scope === "locality" ? 12.2 : 8.6,
        pitch: is3D ? 54 : 0,
        duration: prefersReducedMotion ? 0 : 950,
      })
    }
  }, [payload.scope, payload.selectedState, payload.selectedCityId, payload.selectedLocality, payload.points, payload.selectedLocation.point, is3D])

  // Functional 3D Earth & Terrain Toggle
  const toggle3DMode = useCallback(() => {
    const map = mapRef.current
    if (!map || !mapLoadedRef.current) return

    const next3D = !is3D
    setIs3D(next3D)

    try {
      if (next3D) {
        if (typeof map.setProjection === "function") {
          map.setProjection({ type: "globe" })
        }
        if (typeof map.setTerrain === "function") {
          map.setTerrain({ source: "aws-terrarium-dem", exaggeration: 1.65 })
        }
        map.easeTo({
          pitch: 52,
          bearing: -15,
          duration: 850,
        })
      } else {
        if (typeof map.setTerrain === "function") {
          map.setTerrain(null)
        }
        if (typeof map.setProjection === "function") {
          map.setProjection({ type: "mercator" })
        }
        map.easeTo({
          pitch: 0,
          bearing: 0,
          duration: 700,
        })
      }
    } catch {
      setIs3DSupported(false)
      map.easeTo({
        pitch: next3D ? 48 : 0,
        bearing: next3D ? -12 : 0,
        duration: 700,
      })
    }
  }, [is3D])

  // Fullscreen toggle preserving all filters & state
  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => setIsFullscreen((f) => !f))
    } else {
      document.exitFullscreen?.().catch(() => setIsFullscreen((f) => !f))
    }
  }, [])

  useEffect(() => {
    const handler = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
      setTimeout(() => mapRef.current?.resize(), 120)
    }
    document.addEventListener("fullscreenchange", handler)
    return () => document.removeEventListener("fullscreenchange", handler)
  }, [])

  // Explicit user-triggered Locate Me (never auto-requests permission)
  const handleLocateClick = useCallback(() => {
    setGeoNotice(null)
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoNotice("Browser geolocation unavailable; recentering to selected scope.")
      onRecenterScope()
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords
        if (latitude >= 6 && latitude <= 38 && longitude >= 67 && longitude <= 98) {
          onLocateUser(latitude, longitude)
          mapRef.current?.flyTo({ center: [longitude, latitude], zoom: 9.5, duration: 950 })
        } else {
          setGeoNotice("Device coordinates are outside India; recentered to India view.")
          mapRef.current?.flyTo({ center: INDIA_DEFAULT_CENTER, zoom: INDIA_DEFAULT_ZOOM, duration: 850 })
        }
      },
      () => {
        setGeoNotice("Location permission declined — recentered to current selection. Use filters or Change to search manually.")
        const sel = payload.selectedLocation.point
        mapRef.current?.flyTo({
          center: payload.scope === "national" ? INDIA_DEFAULT_CENTER : [sel.longitude, sel.latitude],
          zoom: payload.scope === "national" ? INDIA_DEFAULT_ZOOM : 8.2,
          duration: 800,
        })
      },
      { enableHighAccuracy: false, timeout: 7000 }
    )
  }, [onLocateUser, onRecenterScope, payload.scope, payload.selectedLocation.point])

  const comp = payload.selectedLocation.comparisonPanel

  const deltaColorClass = useMemo(() => {
    if (comp.deltaFormatted === "N/A") return "text-[#6B7280]"
    const isPos = comp.deltaFormatted.startsWith("+")
    if (comp.deltaIsPositiveBad) {
      return isPos ? "text-[#C43C35]" : "text-[#3B7A57]"
    }
    return isPos ? "text-[#3B7A57]" : "text-[#C43C35]"
  }, [comp.deltaFormatted, comp.deltaIsPositiveBad])

  const noDataOverlayMessage = useMemo(() => {
    const validCount = payload.points.filter((p) => p.activeValue !== null).length
    if (validCount > 0) return null
    if (
      activeLayer === "vegetation" ||
      activeLayer === "built_up" ||
      (activeLayer === "heat" && heatSubVariable === "lst")
    ) {
      return "Authentic Google Earth Engine satellite rasters are not configured yet (GEE_PROJECT_ID unset). Enable Synthetic 2021–2025 Demo Mode below or in Layers to inspect simulated 20-city satellite proxies."
    }
    return "No valid readings available for the current filter and time period."
  }, [payload.points, activeLayer, heatSubVariable])

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden rounded-[16px] border border-[#D7D2C3] bg-[#0D1E2E] shadow-[0_12px_32px_-12px_rgba(38,39,57,0.22)] select-none ${
        isFullscreen ? "h-screen w-screen rounded-none" : "h-[520px] sm:h-[600px] lg:h-[710px]"
      }`}
    >
      {/* WebGL MapLibre Canvas */}
      <div ref={mapHostRef} className="h-full w-full" />

      {/* Subtle Loading Indicator */}
      {isLoading && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-full bg-[#262739]/85 px-3.5 py-1 text-[11px] font-medium text-[#FAF9F3] backdrop-blur-md border border-white/15 shadow-lg">
          <span className="h-2 w-2 rounded-full bg-[#E47734] animate-pulse" />
          <span>Syncing environmental layer…</span>
        </div>
      )}

      {/* Honest Satellite / Data Unavailable Banner (never fakes green/red) */}
      {noDataOverlayMessage && !isLoading && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 max-w-md rounded-xl border border-[#E5C79B]/70 bg-[#232534]/92 px-4 py-3 text-xs text-[#FAF9F3] backdrop-blur-md shadow-xl">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={16} className="text-[#F4CF43] shrink-0 mt-0.5" />
            <div className="space-y-2">
              <div className="font-semibold text-white">Authentic Satellite Layer Unavailable</div>
              <p className="text-[11px] leading-relaxed text-[#E2E0D5]">{noDataOverlayMessage}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onToggleSyntheticDemo(true)}
                  className="rounded-lg bg-[#E47734] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#cf6728] transition-colors cursor-pointer"
                >
                  Enable 2021–2025 Synthetic Demo
                </button>
                {activeLayer === "heat" && heatSubVariable === "lst" && (
                  <button
                    type="button"
                    onClick={() => onChangeHeatSubVariable("air_temp")}
                    className="rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25 transition-colors cursor-pointer"
                  >
                    Switch to Live Air Temp
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tile or Geolocation Notice Toast */}
      {(tileError || geoNotice) && (
        <div className="absolute top-14 left-16 z-30 flex items-center gap-2 rounded-lg bg-[#262739]/90 px-3 py-1.5 text-[11px] text-[#FAF9F3] backdrop-blur-md border border-white/15 shadow-md max-w-xs">
          <span className="leading-snug">{geoNotice ?? tileError}</span>
          <button
            type="button"
            onClick={() => {
              setGeoNotice(null)
              setTileError(null)
            }}
            className="text-white/70 hover:text-white cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* ── TOP-LEFT VERTICAL MAP CONTROLS (Exact Reference Stack) ── */}
      <div className="absolute top-3.5 left-3.5 z-20 flex flex-col gap-1.5">
        {/* Zoom In / Out pill */}
        <div className="flex flex-col overflow-hidden rounded-lg border border-[#DCD7C9] bg-[#FAF9F3]/95 shadow-md backdrop-blur-sm">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 300 })}
            className="flex h-8 w-8 items-center justify-center text-[#262739] hover:bg-[#ECE8DA] transition-colors border-b border-[#E5E1D4] cursor-pointer"
            title="Zoom In"
            aria-label="Zoom In"
          >
            <Plus size={15} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 300 })}
            className="flex h-8 w-8 items-center justify-center text-[#262739] hover:bg-[#ECE8DA] transition-colors cursor-pointer"
            title="Zoom Out"
            aria-label="Zoom Out"
          >
            <Minus size={15} strokeWidth={2.2} />
          </button>
        </div>

        {/* Locate Me / Recenter */}
        <button
          type="button"
          onClick={handleLocateClick}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCD7C9] bg-[#FAF9F3]/95 text-[#262739] shadow-md backdrop-blur-sm hover:bg-[#ECE8DA] transition-colors cursor-pointer"
          title="Locate Me / Recenter"
          aria-label="Locate Me or Recenter"
        >
          <Crosshair size={15} strokeWidth={2.1} />
        </button>

        {/* Functional 3D Earth & Terrain Toggle */}
        <button
          type="button"
          onClick={toggle3DMode}
          className={`flex h-8 w-8 items-center justify-center rounded-lg border text-[11px] font-bold shadow-md backdrop-blur-sm transition-all cursor-pointer ${
            is3D
              ? "border-[#52745D] bg-[#52745D] text-white shadow-[#52745D]/40"
              : "border-[#DCD7C9] bg-[#FAF9F3]/95 text-[#262739] hover:bg-[#ECE8DA]"
          }`}
          title={
            is3DSupported
              ? is3D
                ? "Exit 3D Earth & Terrain Mode"
                : "Enable 3D Earth Globe & DEM Terrain"
              : "Toggle 3D Camera Perspective"
          }
          aria-pressed={is3D}
        >
          3D
        </button>

        {/* Map Layers & Tools Drawer Button */}
        <button
          type="button"
          onClick={() => setLayersDrawerOpen((o) => !o)}
          className={`flex h-8 w-8 items-center justify-center rounded-lg border shadow-md backdrop-blur-sm transition-colors cursor-pointer ${
            layersDrawerOpen
              ? "border-[#E47734] bg-[#E47734] text-white"
              : "border-[#DCD7C9] bg-[#FAF9F3]/95 text-[#262739] hover:bg-[#ECE8DA]"
          }`}
          title="Map Layers, Glow Settings & Field Tools"
          aria-label="Map Layers and Tools"
          aria-expanded={layersDrawerOpen}
        >
          <LayersIcon size={15} strokeWidth={2.1} />
        </button>
      </div>

      {/* ── COMPACT LAYERS & PRESERVED TOOLS POPOVER ── */}
      {layersDrawerOpen && (
        <div className="absolute top-3.5 left-14 z-30 w-72 rounded-xl border border-[#D8D4C5] bg-[#FAF9F3]/98 p-3.5 text-[#262739] shadow-2xl backdrop-blur-md space-y-3">
          <div className="flex items-center justify-between border-b border-[#E7E3D7] pb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <LayersIcon size={14} className="text-[#52745D]" />
              <span>Map Layers &amp; Field Tools</span>
            </div>
            <button
              type="button"
              onClick={() => setLayersDrawerOpen(false)}
              className="rounded p-0.5 text-[#666A7A] hover:bg-[#ECE8DA] cursor-pointer"
              aria-label="Close layers drawer"
            >
              <X size={14} />
            </button>
          </div>

          {/* Heat Sub-variable Switcher: Air Temp vs LST */}
          {activeLayer === "heat" && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#6A6E7E]">
                Thermal Variable
              </div>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#EFECE1] p-1">
                <button
                  type="button"
                  onClick={() => onChangeHeatSubVariable("air_temp")}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    heatSubVariable === "air_temp"
                      ? "bg-[#E47734] text-white shadow-xs"
                      : "text-[#4D5163] hover:text-[#262739]"
                  }`}
                >
                  Air Temp (2m)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeHeatSubVariable("lst")}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    heatSubVariable === "lst"
                      ? "bg-[#E47734] text-white shadow-xs"
                      : "text-[#4D5163] hover:text-[#262739]"
                  }`}
                >
                  Surface LST
                </button>
              </div>
              <p className="text-[10px] leading-snug text-[#6A6E7E]">
                Air temperature (2m NWP) is never substituted for satellite Land Surface Temperature.
              </p>
            </div>
          )}

          {/* Glow Field & Visual Controls */}
          <div className="space-y-2 border-t border-[#E7E3D7] pt-2.5">
            <label className="flex items-center justify-between text-[11px] font-medium cursor-pointer">
              <span className="flex items-center gap-1.5">
                <Sparkles size={12} className="text-[#E47734]" />
                <span>Estimated Glow Field</span>
              </span>
              <input
                type="checkbox"
                checked={showGlowField}
                onChange={(e) => setShowGlowField(e.target.checked)}
                className="accent-[#52745D] cursor-pointer"
              />
            </label>

            {showGlowField && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-[#6A6E7E]">
                  <span>Glow Opacity</span>
                  <span className="font-mono">{Math.round(glowOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={100}
                  value={Math.round(glowOpacity * 100)}
                  onChange={(e) => setGlowOpacity(Number(e.target.value) / 100)}
                  className="w-full accent-[#E47734] h-1.5 cursor-pointer"
                />
              </div>
            )}

            <label className="flex items-center justify-between text-[11px] font-medium cursor-pointer">
              <span className="flex items-center gap-1.5">
                <Eye size={12} className="text-[#52745D]" />
                <span>Floating City Labels</span>
              </span>
              <input
                type="checkbox"
                checked={showFloatingLabels}
                onChange={(e) => setShowFloatingLabels(e.target.checked)}
                className="accent-[#52745D] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between text-[11px] font-medium cursor-pointer">
              <span className="flex items-center gap-1.5">
                <Compass size={12} className="text-[#52745D]" />
                <span>Admin Borders &amp; Place Labels</span>
              </span>
              <input
                type="checkbox"
                checked={showBoundaries}
                onChange={(e) => setShowBoundaries(e.target.checked)}
                className="accent-[#52745D] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between text-[11px] font-medium cursor-pointer">
              <span>2021–2025 Synthetic Satellite Demo</span>
              <input
                type="checkbox"
                checked={syntheticDemoMode}
                onChange={(e) => onToggleSyntheticDemo(e.target.checked)}
                className="accent-[#E47734] cursor-pointer"
              />
            </label>
          </div>

          {/* Preserved Existing Heat Map Features */}
          <div className="space-y-1.5 border-t border-[#E7E3D7] pt-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6A6E7E]">
              Preserved Field Tools
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const sel = payload.selectedLocation.point
                  onOpenCitizenReport({ lat: sel.latitude, lon: sel.longitude })
                  setLayersDrawerOpen(false)
                }}
                className="flex items-center gap-2 rounded-lg border border-[#E5C7B8] bg-[#FDF5F0] px-2.5 py-1.5 text-[11px] font-semibold text-[#A44A24] hover:bg-[#FAE9DF] transition-colors cursor-pointer"
              >
                <AlertTriangle size={13} />
                <span>Report Hotspot Issue (Citizen)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenGreenPlanner()
                  setLayersDrawerOpen(false)
                }}
                className="flex items-center gap-2 rounded-lg border border-[#C6D9CB] bg-[#EFF6F1] px-2.5 py-1.5 text-[11px] font-semibold text-[#355E44] hover:bg-[#E2EFE6] transition-colors cursor-pointer"
              >
                <Trees size={13} />
                <span>Green Infrastructure Planner</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  mapRef.current?.flyTo({
                    center: INDIA_DEFAULT_CENTER,
                    zoom: INDIA_DEFAULT_ZOOM,
                    pitch: 0,
                    bearing: 0,
                    duration: 850,
                  })
                  onRecenterScope()
                  setLayersDrawerOpen(false)
                }}
                className="flex items-center gap-2 rounded-lg border border-[#DCD8CA] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#3B3E52] hover:bg-[#F3F1E7] transition-colors cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Reset National India View</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── TOP-RIGHT MAP VIEW MODES (Satellite | Terrain | Hybrid) + FULLSCREEN ── */}
      <div className="absolute top-3.5 right-3.5 z-20 flex items-center gap-2">
        <div
          className="flex items-center rounded-lg border border-[#DCD7C9] bg-[#FAF9F3]/95 p-0.5 shadow-md backdrop-blur-sm"
          role="group"
          aria-label="Map View Mode"
        >
          {(
            [
              { id: "satellite", label: "Satellite" },
              { id: "terrain", label: "Terrain" },
              { id: "hybrid", label: "Hybrid" },
            ] as const
          ).map((mode) => {
            const active = basemap === mode.id
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setBasemap(mode.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                  active
                    ? "bg-[#52745D] text-white shadow-xs"
                    : "text-[#3D405B] hover:bg-[#ECE8DA]"
                }`}
                aria-pressed={active}
              >
                {mode.label}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={toggleFullscreen}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCD7C9] bg-[#FAF9F3]/95 text-[#262739] shadow-md backdrop-blur-sm hover:bg-[#ECE8DA] transition-colors cursor-pointer"
          title={isFullscreen ? "Exit Fullscreen" : "Fullscreen Map"}
          aria-label={isFullscreen ? "Exit Fullscreen" : "Fullscreen Map"}
        >
          {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
      </div>

      {/* ── FLOATING DARK CITY INFORMATION LABELS (Exact Reference Style) ── */}
      {showFloatingLabels && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {projectedLabels.map(({ point, x, y, isSelected }) => {
            const dotColor = SEVERITY_HEX[point.severity] ?? "#94A3B8"
            const showDelta = fiveYearTrend && point.baseline.available && point.baseline.formattedDelta
            const isPositive = point.baseline.formattedDelta?.startsWith("+")
            return (
              <div
                key={point.locationId}
                style={{
                  transform: `translate3d(${x}px, ${y}px, 0)`,
                }}
                className="absolute top-0 left-0 will-change-transform"
              >
                {/* Selected subtle halo ring */}
                {isSelected && (
                  <span
                    className="absolute -translate-x-1/2 -translate-y-1/2 h-6 w-6 rounded-full border-2 border-white/80 motion-safe:animate-ping opacity-55"
                    style={{ backgroundColor: `${dotColor}33` }}
                  />
                )}

                {/* Dark translucent city callout badge */}
                <button
                  type="button"
                  onClick={() => onSelectPoint(point)}
                  className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-lg px-2.5 py-1.5 text-left transition-all cursor-pointer backdrop-blur-[5px] ${
                    isSelected
                      ? "bg-[#1A1C27]/94 border border-[#F4CF43]/80 shadow-[0_6px_22px_rgba(0,0,0,0.55)] ring-1 ring-[#F4CF43]/35 z-20"
                      : "bg-[#1F212D]/84 border border-white/18 shadow-[0_5px_16px_rgba(0,0,0,0.42)] hover:bg-[#191B26]/95 hover:border-white/35"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full shrink-0 ring-1 ring-white/70"
                      style={{ backgroundColor: dotColor }}
                    />
                    <span className="text-[11px] font-bold text-white leading-tight whitespace-nowrap">
                      {point.city}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1.5 whitespace-nowrap">
                    <span
                      className="text-[11px] font-bold tabular-nums leading-tight"
                      style={{
                        color:
                          point.severity === "unavailable"
                            ? "#CBD5E1"
                            : point.severity === "low"
                            ? "#86EFAC"
                            : point.severity === "moderate"
                            ? "#FDE047"
                            : "#FDBA74",
                      }}
                    >
                      {point.activeFormattedValue}
                    </span>
                    {showDelta && (
                      <span
                        className={`text-[10px] font-semibold tabular-nums leading-tight ${
                          isPositive ? "text-[#FCA5A5]" : "text-[#86EFAC]"
                        }`}
                      >
                        {isPositive ? "↑" : "↓"} {point.baseline.formattedDelta}
                      </span>
                    )}
                  </div>
                  {fiveYearTrend && point.baseline.available && point.baseline.value !== null && (
                    <div className="text-[9px] text-[#CBD5E1]/90 leading-tight whitespace-nowrap">
                      (21–25 {point.baseline.classification === "SYNTHETIC" ? "demo" : "avg"}:{" "}
                      {activeLayer === "vegetation" || activeLayer === "built_up"
                        ? point.baseline.value.toFixed(2)
                        : `${point.baseline.value.toFixed(1)}${point.activeUnit === "°C" ? "°C" : ""}`}
                      )
                    </div>
                  )}
                </button>
              </div>
            )
          })}
        </div>
      )}

      {/* Hover Tooltip on non-labeled points */}
      {hoveredPoint && (
        <div
          style={{ left: Math.min(hoveredPoint.x + 14, 480), top: Math.max(hoveredPoint.y - 12, 16) }}
          className="pointer-events-none absolute z-30 rounded-lg border border-white/20 bg-[#1B1D29]/94 px-3 py-2 text-[11px] text-white shadow-xl backdrop-blur-md"
        >
          <div className="font-bold">
            {hoveredPoint.point.city}, {hoveredPoint.point.state}
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[#E5E7EB]">
            <span>{hoveredPoint.point.activeFormattedValue}</span>
            <span className="text-[10px] text-[#FDBA74]">({hoveredPoint.point.severityLabel})</span>
          </div>
          <div className="mt-0.5 text-[10px] text-[#9CA3AF]">
            Click to inspect · {hoveredPoint.point.activeClassification}
          </div>
        </div>
      )}

      {/* ── BOTTOM-LEFT FLOATING COMPARISON PANEL (Exact Reference Match) ── */}
      <div className="absolute bottom-3.5 left-3.5 z-20 max-w-[calc(100%-28px)] sm:max-w-[395px] rounded-xl border border-[#DFDBD0] bg-[#FAF9F3]/96 px-3.5 py-2.5 text-[#262739] shadow-[0_10px_28px_-6px_rgba(18,22,34,0.45)] backdrop-blur-md">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <BarChart2 size={14} className="text-[#52745D] shrink-0" />
            <span className="text-[12px] font-bold text-[#262739] truncate">
              Comparison{" "}
              <span className="font-normal text-[#5C6070]">
                (Selected Location: {comp.locationLabel})
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowComparisonInfo((v) => !v)}
            className="rounded-full p-0.5 text-[#75798A] hover:text-[#262739] hover:bg-[#ECE8DA] shrink-0 cursor-pointer"
            title="Comparison methodology & baseline provenance"
            aria-label="Comparison info"
          >
            <Info size={13} />
          </button>
        </div>

        {showComparisonInfo && (
          <div className="mb-2 rounded-lg border border-[#E5E1D4] bg-[#F3F1E7] px-2.5 py-1.5 text-[10px] leading-relaxed text-[#4C5063]">
            {comp.explanationNote}
          </div>
        )}

        <div className="grid grid-cols-4 gap-2 items-center">
          {/* Slot 1: Current / Selected Period */}
          <div className="rounded-lg bg-[#FCECE8] border border-[#F2CFC5] px-2 py-1.5 text-center">
            <div className="text-[10px] font-semibold text-[#7A3B2E] truncate">
              {comp.currentLabel}
            </div>
            <div className="mt-0.5 text-[14px] font-bold text-[#C43C35] tabular-nums leading-tight">
              {comp.currentValueFormatted}
            </div>
          </div>

          {/* Slot 2: 5-Year Average (2021-2025) */}
          <div className="text-center px-1">
            <div className="text-[9.5px] leading-tight text-[#636778]">
              5-Year Avg
              <br />
              (2021–2025)
            </div>
            <div className="mt-0.5 text-[13px] font-bold text-[#262739] tabular-nums">
              {comp.fiveYearAvgFormatted}
            </div>
          </div>

          {/* Slot 3: Last Year (2025) */}
          <div className="text-center px-1 border-l border-[#E6E2D6]">
            <div className="text-[9.5px] leading-tight text-[#636778]">
              Last Year
              <br />
              (2025)
            </div>
            <div className="mt-0.5 text-[13px] font-bold text-[#262739] tabular-nums">
              {comp.lastYearFormatted}
            </div>
          </div>

          {/* Slot 4: Difference from 5-Year Average */}
          <div className="text-center px-1 border-l border-[#E6E2D6]">
            <div className={`text-[14px] font-bold tabular-nums leading-tight ${deltaColorClass}`}>
              {comp.deltaFormatted}
            </div>
            <div className="mt-0.5 text-[9.5px] leading-tight text-[#636778]">
              {comp.deltaSublabel}
            </div>
          </div>
        </div>
      </div>

      {/* ── BOTTOM-RIGHT DYNAMIC GEODESIC SCALE BAR (Exact Reference Style) ── */}
      <div className="pointer-events-none hidden sm:flex flex-col items-end absolute bottom-7 right-3.5 z-20 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
        <div
          className="flex justify-between text-[10px] font-medium tabular-nums mb-1"
          style={{ width: `${scaleInfo.barWidthPx + 24}px` }}
        >
          <span>{scaleInfo.ticks[0]}</span>
          <span>{scaleInfo.ticks[1].toLocaleString("en-IN")}</span>
          <span>{scaleInfo.ticks[2].toLocaleString("en-IN")}</span>
          <span>{scaleInfo.ticks[3].toLocaleString("en-IN")} km</span>
        </div>
        <div
          className="relative h-1.5 border-b-2 border-l-2 border-r-2 border-white/90"
          style={{ width: `${scaleInfo.barWidthPx}px` }}
        >
          <span className="absolute left-1/4 bottom-0 h-1 w-0.5 bg-white/85" />
          <span className="absolute left-1/2 bottom-0 h-1.5 w-0.5 bg-white/90" />
        </div>
      </div>
    </div>
  )
}
