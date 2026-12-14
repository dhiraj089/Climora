"use client"

import { useEffect, useRef, useState, useMemo } from "react"
import L from "leaflet"
import "leaflet/dist/leaflet.css"
import dynamic from "next/dynamic"
const CitizenReportForm = dynamic(() => import("@/components/citizen/CitizenReportForm").then(m => m.default), { ssr: false })
import type { Zone } from "@/lib/types"
import { GRID_COLS, GRID_ROWS } from "@/lib/synthetic-data"
import {
  PlacedIntervention,
  PlacedInterventionType,
  INTERVENTION_SPECS,
  findNearestZone,
  recalculateSimulatedZones,
} from "@/lib/green-planner"
import { exportGreenPlanPDF } from "@/lib/pdf-export"
import {
  Trees,
  Building,
  Droplets,
  Sparkles,
  FileDown,
  RotateCcw,
  Trash2,
  Maximize2,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  ArrowDownRight,
  PlusCircle,
  X,
} from "lucide-react"

const LAT_MIN = 19.15
const LAT_MAX = 19.30
const LON_MIN = 72.94
const LON_MAX = 73.04
const dLat = (LAT_MAX - LAT_MIN) / (GRID_ROWS - 1)
const dLon = (LON_MAX - LON_MIN) / (GRID_COLS - 1)

export interface GeographicMapImplProps {
  zones: Zone[]
  selectedId: string | null
  onSelect: (id: string) => void
  mode?: "lst" | "risk"
  planZoneIds?: Set<string>
  initialInterventions?: PlacedIntervention[]
  onInterventionsChange?: (interventions: PlacedIntervention[]) => void
}

function tempToLevelColor(temp: number, mode: "lst" | "risk", riskClass?: string): string {
  if (mode === "risk" && riskClass) {
    if (riskClass === "high") return "#dc2626"
    if (riskClass === "medium") return "#ea580c"
    return "#65a30d"
  }
  if (temp >= 42) return "#dc2626" // Red (Extreme)
  if (temp >= 38) return "#ea580c" // Orange (High)
  if (temp >= 34) return "#65a30d" // Green (Moderate)
  return "#facc15"                 // Yellow (Low)
}

type MapStyle = "municipal" | "satellite" | "dark"

export function GeographicMapImpl({
  zones,
  selectedId,
  onSelect,
  mode = "lst",
  planZoneIds,
  initialInterventions = [],
  onInterventionsChange,
}: GeographicMapImplProps) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const tileLayerRef = useRef<L.TileLayer | null>(null)
  const labelsLayerRef = useRef<L.TileLayer | null>(null)
  const layerGroupRef = useRef<L.LayerGroup | null>(null)
  const interventionLayerRef = useRef<L.LayerGroup | null>(null)
  const reportsLayerRef = useRef<L.LayerGroup | null>(null)

  const [showRaster, setShowRaster] = useState(true)
  const [showPoints, setShowPoints] = useState(false)
  const [mapStyle, setMapStyle] = useState<MapStyle>("municipal")
  const [showReportForm, setShowReportForm] = useState(false)
  const [reportCoords, setReportCoords] = useState<{ lat: number; lon: number } | null>(null)

  // 🌿 Green Infrastructure Planner State
  const [isPlannerOpen, setIsPlannerOpen] = useState(false)
  const [activeTool, setActiveTool] = useState<PlacedInterventionType>("tree")
  const [interventions, setInterventions] = useState<PlacedIntervention[]>(initialInterventions)
  const [showComparisonHUD, setShowComparisonHUD] = useState(true)
  const [isExportingPdf, setIsExportingPdf] = useState(false)

  // Recalculate simulated zones in real-time
  const simulationResult = useMemo(() => {
    return recalculateSimulatedZones(zones, interventions)
  }, [zones, interventions])

  const activeZones = simulationResult.simulatedZones

  const switchBasemap = (style: MapStyle) => {
    const map = mapInstanceRef.current
    if (!map) return

    if (tileLayerRef.current) map.removeLayer(tileLayerRef.current)
    if (labelsLayerRef.current) map.removeLayer(labelsLayerRef.current)

    if (style === "municipal") {
      tileLayerRef.current = L.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19,
        }
      ).addTo(map)
      labelsLayerRef.current = null
    } else if (style === "satellite") {
      tileLayerRef.current = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "&copy; Esri, Maxar, Earthstar Geographics",
          maxZoom: 19,
        }
      ).addTo(map)
      labelsLayerRef.current = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "&copy; Esri Reference",
          maxZoom: 19,
          opacity: 0.9,
        }
      ).addTo(map)
    } else {
      tileLayerRef.current = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "&copy; Esri, HERE, Garmin",
          maxZoom: 16,
        }
      ).addTo(map)
      labelsLayerRef.current = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "",
          maxZoom: 16,
        }
      ).addTo(map)
    }
    setMapStyle(style)
  }

  // Initialize Map
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return

    const map = L.map(mapRef.current, {
      zoomControl: false,
    }).setView([19.2183, 72.9795], 12)

    L.control.zoom({ position: "bottomleft" }).addTo(map)

    tileLayerRef.current = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }
    ).addTo(map)

    labelsLayerRef.current = null

    mapInstanceRef.current = map
    layerGroupRef.current = L.layerGroup().addTo(map)
    interventionLayerRef.current = L.layerGroup().addTo(map)
    reportsLayerRef.current = L.layerGroup().addTo(map)

    return () => {
      map.remove()
      mapInstanceRef.current = null
    }
  }, [])

  // Auto-zoom / flyTo when selectedId changes
  useEffect(() => {
    if (!selectedId || !mapInstanceRef.current) return
    const z = activeZones.find((item) => item.id === selectedId)
    if (z) {
      mapInstanceRef.current.flyTo([z.lat, z.lon], 14, { animate: true, duration: 1.0 })
    }
  }, [selectedId, activeZones])

  // Handle map click in Green Planner mode
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      if (!isPlannerOpen) return

      const nearest = findNearestZone(e.latlng.lat, e.latlng.lng, zones)
      if (!nearest) return

      const spec = INTERVENTION_SPECS[activeTool]
      const newIntervention: PlacedIntervention = {
        id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: activeTool,
        lat: e.latlng.lat,
        lon: e.latlng.lng,
        wardId: nearest.id,
        wardName: nearest.name,
        timestamp: Date.now(),
        coolingRadiusMeters: spec.coolingRadiusMeters,
        costInr: spec.costInr,
      }

      setInterventions((prev) => {
        const next = [...prev, newIntervention]
        if (onInterventionsChange) onInterventionsChange(next)
        return next
      })

      // Select the zone where intervention was placed
      onSelect(nearest.id)
    }

    map.on("click", handleMapClick)
    return () => {
      map.off("click", handleMapClick)
    }
  }, [isPlannerOpen, activeTool, zones, onSelect, onInterventionsChange])

  // Render Ward Polygons and Points with Real-Time Simulated Temperature Colors
  useEffect(() => {
    const map = mapInstanceRef.current
    const layerGroup = layerGroupRef.current
    if (!map || !layerGroup) return

    layerGroup.clearLayers()

    activeZones.forEach((z, index) => {
      const isSelected = z.id === selectedId
      const isWater = z.lulc === "water"
      const hasPin = planZoneIds?.has(z.id)
      const wardNum = index + 1
      const impact = simulationResult.zoneImpactMap.get(z.id)
      const hasIntervention = !!impact && impact.interventionCount > 0

      if (showRaster) {
        const southWest: L.LatLngTuple = [z.lat - dLat / 2, z.lon - dLon / 2]
        const northEast: L.LatLngTuple = [z.lat + dLat / 2, z.lon + dLon / 2]

        let color = "transparent"
        let fillOpacity = 0.82

        if (!isWater) {
          color = tempToLevelColor(z.lst, mode, z.riskClass)
        } else {
          color = "#38bdf8"
          fillOpacity = 0.5
        }

        // Highlight ward with green border if interventions have cooled it
        const strokeColor = isSelected ? "#00f0ff" : hasIntervention ? "#10b981" : "#1e293b"
        const strokeWeight = isSelected ? 4 : hasIntervention ? 2.5 : 1.2

        const rect = L.rectangle([southWest, northEast], {
          stroke: true,
          color: strokeColor,
          weight: strokeWeight,
          fillColor: color,
          fillOpacity,
          interactive: true,
        })

        rect.on("click", (e) => {
          if (!isPlannerOpen) {
            onSelect(z.id)
          }
        })

        const originalZone = zones.find((item) => item.id === z.id) ?? z
        const baselineLst = originalZone.lst
        const isCooled = hasIntervention && impact.lstDelta > 0

        rect.bindTooltip(
          `
          <div class="font-sans text-xs p-1">
            <div class="font-bold mb-1 text-sm text-foreground flex items-center justify-between gap-2">
              <span>Ward ${wardNum}: ${z.name}</span>
              <span class="text-[10px] font-mono px-1.5 py-0.5 rounded text-white font-bold ${
                z.lst >= 42
                  ? "bg-[#dc2626]"
                  : z.lst >= 38
                  ? "bg-[#ea580c]"
                  : z.lst >= 34
                  ? "bg-[#65a30d]"
                  : "bg-[#facc15] text-black"
              }">${
            z.lst >= 42
              ? "Extreme Heat"
              : z.lst >= 38
              ? "High Heat"
              : z.lst >= 34
              ? "Moderate Heat"
              : "Low Heat"
          }</span>
            </div>
            <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full" style="background:${color}"></span> Surface Temp (LST): <b>${z.lst.toFixed(
            1
          )}°C</b> ${
            isCooled
              ? `<span class="text-emerald-400 font-bold font-mono">(-${impact.lstDelta.toFixed(
                  1
                )}°C)</span>`
              : ""
          }</div>
            ${
              isCooled
                ? `<div class="flex items-center gap-1.5 text-muted-foreground text-[10px]">Baseline LST: <s class="font-mono">${baselineLst.toFixed(
                    1
                  )}°C</s></div>`
                : ""
            }
            <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-orange-400"></span> Live Air Temp: <b>${z.airTemp.toFixed(
            1
          )}°C</b></div>
            <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-emerald-400"></span> Vegetation (NDVI): <b>${z.ndvi.toFixed(
            2
          )}</b></div>
            <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-blue-400"></span> UTCI Thermal Stress: <b>${z.utci.toFixed(
            1
          )}°C</b></div>
            ${
              hasIntervention
                ? `<div class="mt-1.5 pt-1 border-t border-emerald-500/40 text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                    🌿 ${impact.interventionCount} Green Interventions Active
                  </div>`
                : ""
            }
            ${
              hasPin
                ? `<div class="mt-1.5 pt-1 border-t border-border/50 text-[11px] font-bold text-cyan-400">🛠️ Mitigation Action Planned</div>`
                : ""
            }
          </div>
        `,
          { sticky: true }
        )

        layerGroup.addLayer(rect)

        // Exact Location Name Label inside Polygon
        if (!isWater) {
          const labelText = z.name
          const textIcon = L.divIcon({
            className: "",
            html: `<div style="
              font-family: system-ui, sans-serif;
              font-size: 10px;
              font-weight: 700;
              color: ${color === "#facc15" ? "#1e293b" : "#ffffff"};
              text-shadow: 0 1px 2px rgba(0,0,0,0.6);
              text-align: center;
              white-space: nowrap;
              pointer-events: none;
            ">${labelText}</div>`,
            iconSize: [60, 20],
            iconAnchor: [30, 10],
          })
          const labelMarker = L.marker([z.lat, z.lon], { icon: textIcon, interactive: false })
          layerGroup.addLayer(labelMarker)
        }
      }

      if (showPoints) {
        const val = mode === "lst" ? z.lst : z.utci
        const circle = L.circleMarker([z.lat, z.lon], {
          radius: isSelected ? 7 : 4,
          fillColor: isWater ? "#38bdf8" : tempToLevelColor(z.lst, mode, z.riskClass),
          color: isSelected ? "#00f0ff" : "#1e293b",
          weight: isSelected ? 3 : 1,
          fillOpacity: 0.95,
          interactive: true,
        })

        circle.on("click", () => {
          onSelect(z.id)
        })

        circle.bindTooltip(`${z.name}: ${val.toFixed(1)}°C`)
        layerGroup.addLayer(circle)
      }
    })
  }, [
    activeZones,
    zones,
    selectedId,
    onSelect,
    mode,
    planZoneIds,
    showRaster,
    showPoints,
    simulationResult,
    isPlannerOpen,
  ])

  // Render Placed Green Infrastructure Interventions on Leaflet Map
  useEffect(() => {
    const map = mapInstanceRef.current
    const interventionLayer = interventionLayerRef.current
    if (!map || !interventionLayer) return

    interventionLayer.clearLayers()

    interventions.forEach((item, index) => {
      const spec = INTERVENTION_SPECS[item.type]
      if (!spec) return

      // Cooling envelope circle around placed intervention
      const radiusCircle = L.circle([item.lat, item.lon], {
        radius: item.coolingRadiusMeters,
        color: spec.color,
        fillColor: spec.color,
        fillOpacity: 0.16,
        weight: 1.5,
        dashArray: "3 3",
        interactive: false,
      })
      interventionLayer.addLayer(radiusCircle)

      // Interactive Marker with Custom DivIcon
      const iconHtml = `
        <div style="
          display: flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          background: ${spec.color};
          color: white;
          border: 2px solid white;
          border-radius: 50%;
          box-shadow: 0 0 10px rgba(0,0,0,0.5), 0 0 12px ${spec.color};
          font-size: 14px;
          cursor: pointer;
          transform: scale(1);
          transition: transform 0.2s;
        ">
          ${spec.icon}
        </div>
      `

      const markerIcon = L.divIcon({
        className: "",
        html: iconHtml,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      })

      const marker = L.marker([item.lat, item.lon], { icon: markerIcon })

      const popupContent = document.createElement("div")
      popupContent.className = "p-2 text-xs font-sans"
      popupContent.innerHTML = `
        <div class="flex items-center gap-1.5 font-bold text-sm text-foreground mb-1">
          <span>${spec.icon}</span>
          <span>${spec.label} #${index + 1}</span>
        </div>
        <div class="text-muted-foreground mb-1">Locality: <b>${item.wardName}</b></div>
        <div class="text-[11px] space-y-0.5 mb-2">
          <div>GPS: <span class="font-mono">${item.lat.toFixed(5)}°N, ${item.lon.toFixed(5)}°E</span></div>
          <div>Cooling Radius: <b>${spec.coolingRadiusMeters} m</b></div>
          <div class="text-emerald-500 font-semibold">${spec.badgeText}</div>
          <div>Unit Cost: <b>₹${spec.costInr.toLocaleString("en-IN")}</b></div>
        </div>
        <button id="del-inv-${item.id}" class="w-full bg-red-500 hover:bg-red-600 text-white font-semibold py-1 px-2 rounded text-[11px] transition-colors">
          🗑️ Remove Asset
        </button>
      `

      popupContent.querySelector(`#del-inv-${item.id}`)?.addEventListener("click", () => {
        setInterventions((prev) => {
          const next = prev.filter((i) => i.id !== item.id)
          if (onInterventionsChange) onInterventionsChange(next)
          return next
        })
        map.closePopup()
      })

      marker.bindPopup(popupContent)
      marker.bindTooltip(`<b>${spec.label}</b> in ${item.wardName}<br/><span class="text-emerald-400 font-mono">${spec.badgeText}</span>`)
      interventionLayer.addLayer(marker)
    })
  }, [interventions, onInterventionsChange])

  // Citizen reports listener
  useEffect(() => {
    let unsub: (() => void) | null = null
    async function setupReportsListener() {
      try {
        const { initFirebase } = await import("@/lib/firebase")
        const { db } = initFirebase()
        if (!db) return
        const { collection, onSnapshot } = await import("firebase/firestore")
        const col = collection(db, "citizen_reports")
        unsub = onSnapshot(col, (snap) => {
          const reportsLayer = reportsLayerRef.current
          if (!reportsLayer) return
          reportsLayer.clearLayers()
          snap.docs.forEach((d) => {
            const data = d.data()
            if (!data.lat || !data.lon) return
            const marker = L.marker([data.lat, data.lon], {
              icon: L.divIcon({ html: `<div class='rounded-full bg-red-500 w-3 h-3'></div>`, className: "" }),
            })
            marker.bindPopup(
              `<div class='p-2 text-xs'><b>Citizen report</b><div>${data.description ?? ""}</div><div class='mt-1'><img src='${
                data.imageUrl
              }' style='max-width:180px'/></div><div class='mt-1 text-[11px] text-muted-foreground'>Status: ${
                data.status ?? "pending"
              }</div></div>`
            )
            reportsLayer.addLayer(marker)
          })
        })
      } catch (e) {
        console.error("Failed to listen to citizen reports:", e)
      }
    }
    setupReportsListener()
    return () => {
      if (typeof unsub === "function") unsub()
    }
  }, [])

  // Auto-Greening Preset: Place interventions in Thane's top 5 hottest zones
  const handleAutoGreenTopHotspots = () => {
    const hotZones = [...zones]
      .filter((z) => z.lulc !== "water")
      .sort((a, b) => b.lst - a.lst)
      .slice(0, 5)

    const newItems: PlacedIntervention[] = []
    hotZones.forEach((z, zIdx) => {
      // 3 trees, 1 green roof, 1 pocket park per hot zone
      const offsets = [
        { dLat: 0.0012, dLon: 0.0014, type: "tree" as const },
        { dLat: -0.0015, dLon: 0.001, type: "tree" as const },
        { dLat: 0.0008, dLon: -0.0016, type: "tree" as const },
        { dLat: -0.001, dLon: -0.0012, type: "green_roof" as const },
        { dLat: 0.0002, dLon: 0.0003, type: "pocket_park" as const },
      ]

      offsets.forEach((off, idx) => {
        const spec = INTERVENTION_SPECS[off.type]
        newItems.push({
          id: `preset-${z.id}-${zIdx}-${idx}-${Date.now()}`,
          type: off.type,
          lat: z.lat + off.dLat,
          lon: z.lon + off.dLon,
          wardId: z.id,
          wardName: z.name,
          timestamp: Date.now(),
          coolingRadiusMeters: spec.coolingRadiusMeters,
          costInr: spec.costInr,
        })
      })
    })

    setInterventions((prev) => {
      const next = [...prev, ...newItems]
      if (onInterventionsChange) onInterventionsChange(next)
      return next
    })
  }

  const handleClearInterventions = () => {
    setInterventions([])
    if (onInterventionsChange) onInterventionsChange([])
  }

  const handleUndoLast = () => {
    setInterventions((prev) => {
      const next = prev.slice(0, -1)
      if (onInterventionsChange) onInterventionsChange(next)
      return next
    })
  }

  const handleExportPDF = () => {
    setIsExportingPdf(true)
    try {
      exportGreenPlanPDF({
        interventions,
        zoneImpactMap: simulationResult.zoneImpactMap,
        baselineZones: zones,
        simulatedZones: activeZones,
        summary: simulationResult.summary,
      })
    } catch (err) {
      console.error("PDF export failed:", err)
    } finally {
      setIsExportingPdf(false)
    }
  }

  const selectedBaselineZone = zones.find((z) => z.id === selectedId)
  const selectedSimulatedZone = activeZones.find((z) => z.id === selectedId)
  const selectedImpact = selectedId ? simulationResult.zoneImpactMap.get(selectedId) : null

  return (
    <div className="relative w-full h-[540px] sm:h-[640px] rounded-xl overflow-hidden border border-border shadow-md">
      <div
        ref={mapRef}
        className={`w-full h-full z-0 ${isPlannerOpen ? "cursor-crosshair" : ""}`}
      />

      {/* Floating Controls Overlay */}
      <div className="absolute inset-0 pointer-events-none z-[1000] p-3 sm:p-4 flex flex-col justify-between">
        {/* Top Bar: Planner Mode Toggle & Basemap Selector */}
        <div className="flex flex-wrap justify-between items-start gap-2">
          {/* Top-Left: Map Layers & Basemap Selector */}
          <div className="bg-card/95 backdrop-blur rounded-lg shadow-lg border border-border p-2.5 pointer-events-auto max-w-[230px]">
            <div className="flex items-center justify-between mb-1.5">
              <h4 className="font-semibold text-foreground text-xs">Thane Ward Map</h4>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-muted text-muted-foreground font-semibold">
                TMC Wards
              </span>
            </div>

            {/* Basemap Style Buttons */}
            <div className="flex gap-1 mb-2 bg-muted/50 p-0.5 rounded-md">
              <button
                type="button"
                onClick={() => switchBasemap("municipal")}
                className={`flex-1 py-0.5 px-1 text-[10px] font-semibold rounded transition-colors ${
                  mapStyle === "municipal"
                    ? "bg-brand text-brand-foreground shadow"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                🏛️ Ward
              </button>
              <button
                type="button"
                onClick={() => switchBasemap("satellite")}
                className={`flex-1 py-0.5 px-1 text-[10px] font-semibold rounded transition-colors ${
                  mapStyle === "satellite"
                    ? "bg-brand text-brand-foreground shadow"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                🛰️ Sat
              </button>
              <button
                type="button"
                onClick={() => switchBasemap("dark")}
                className={`flex-1 py-0.5 px-1 text-[10px] font-semibold rounded transition-colors ${
                  mapStyle === "dark"
                    ? "bg-brand text-brand-foreground shadow"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                🌙 Dark
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] mb-1">
              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-muted-foreground hover:text-foreground">
                <input
                  type="checkbox"
                  checked={showRaster}
                  onChange={(e) => setShowRaster(e.target.checked)}
                  className="rounded border-border accent-brand text-xs"
                />
                Heat Fills
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-muted-foreground hover:text-foreground">
                <input
                  type="checkbox"
                  checked={showPoints}
                  onChange={(e) => setShowPoints(e.target.checked)}
                  className="rounded border-border accent-brand text-xs"
                />
                Grid Points
              </label>
            </div>

            <div className="mt-2 pt-2 border-t border-border/60">
              <button
                type="button"
                onClick={() => {
                  if (navigator.geolocation) {
                    navigator.geolocation.getCurrentPosition(
                      (pos) => {
                        setReportCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude })
                        setShowReportForm(true)
                      },
                      () => {
                        setReportCoords(null)
                        setShowReportForm(true)
                      }
                    )
                  } else {
                    setShowReportForm(true)
                  }
                }}
                className="w-full rounded bg-red-600/90 hover:bg-red-600 px-2 py-1 text-[11px] font-semibold text-white transition-colors"
              >
                📷 Report Hotspot Issue
              </button>
            </div>
          </div>

          {/* Top-Center / Right: 🌿 Green Infrastructure Planner Header & Trigger */}
          <div className="flex flex-col items-end gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={() => setIsPlannerOpen(!isPlannerOpen)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg font-bold text-xs shadow-lg transition-all border ${
                isPlannerOpen
                  ? "bg-emerald-600 text-white border-emerald-400 ring-2 ring-emerald-400/40 shadow-emerald-950/40"
                  : "bg-card/95 hover:bg-emerald-500/10 text-foreground border-border hover:border-emerald-500/50"
              }`}
            >
              <Trees size={16} className={isPlannerOpen ? "animate-bounce text-white" : "text-emerald-500"} />
              <span>{isPlannerOpen ? "🌿 Planner Active (Click to Place)" : "🌿 Green Infrastructure Planner"}</span>
              {interventions.length > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-mono font-bold">
                  {interventions.length}
                </span>
              )}
            </button>

            {/* Quick Export PDF Button when interventions are placed */}
            {interventions.length > 0 && (
              <button
                type="button"
                onClick={handleExportPDF}
                disabled={isExportingPdf}
                className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold shadow border border-blue-400/40 transition-all"
                title="Export Action Plan with GPS coordinates as PDF"
              >
                <FileDown size={14} />
                <span>{isExportingPdf ? "Generating PDF..." : "Export Plan PDF"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Floating Green Planner Tool Palette (When Planner Mode is Active) */}
        {isPlannerOpen && (
          <div className="self-center bg-card/95 backdrop-blur-md rounded-xl shadow-2xl border-2 border-emerald-500/40 p-2.5 sm:p-3 pointer-events-auto max-w-xl w-full animate-in slide-in-from-top-4 duration-200">
            <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-border/60">
              <div className="flex items-center gap-2">
                <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
                <span className="font-bold text-xs text-foreground">Interactive Placement Mode</span>
                <span className="text-[11px] text-muted-foreground hidden sm:inline">
                  — Click anywhere on the map or red zones to drop interventions
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsPlannerOpen(false)}
                className="text-muted-foreground hover:text-foreground p-0.5"
              >
                <X size={14} />
              </button>
            </div>

            {/* Tool Selection Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mb-2.5">
              {(
                [
                  { id: "tree", icon: "🌳", name: "Virtual Tree", sub: "+0.05 NDVI · -0.8°C" },
                  { id: "green_roof", icon: "🏢", name: "Green Roof", sub: "+0.08 Alb · -1.4°C" },
                  { id: "water_body", icon: "💧", name: "Water Pond", sub: "Evaporative · -2.2°C" },
                  { id: "pocket_park", icon: "🌿", name: "Pocket Park", sub: "+0.12 NDVI · -1.8°C" },
                ] as const
              ).map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setActiveTool(tool.id)}
                  className={`flex flex-col items-center text-center p-1.5 rounded-lg border transition-all ${
                    activeTool === tool.id
                      ? "bg-emerald-500/20 border-emerald-500 text-emerald-300 font-bold shadow-sm"
                      : "bg-muted/40 border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <span className="text-base">{tool.icon}</span>
                  <span className="text-[11px] leading-tight">{tool.name}</span>
                  <span className="text-[9px] text-emerald-400 font-mono mt-0.5">{tool.sub}</span>
                </button>
              ))}
            </div>

            {/* Action Bar: Presets, Undo, Clear, PDF */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-border/50 text-[11px]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAutoGreenTopHotspots}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-emerald-700/30 hover:bg-emerald-700/50 text-emerald-300 border border-emerald-500/30 font-medium transition-colors"
                  title="Automatically place optimal green interventions in Thane's top 5 hottest zones"
                >
                  <Sparkles size={12} />
                  <span>Auto-Green Top 5 Hotspots</span>
                </button>
                {interventions.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={handleUndoLast}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground border border-border"
                      title="Undo last placed intervention"
                    >
                      <RotateCcw size={12} />
                      <span>Undo</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClearInterventions}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30"
                      title="Clear all placed interventions"
                    >
                      <Trash2 size={12} />
                      <span>Reset</span>
                    </button>
                  </>
                )}
              </div>

              <div className="text-[10px] text-muted-foreground font-mono">
                {interventions.length} items placed · Est: ₹{simulationResult.summary.totalCostLakh}L
              </div>
            </div>
          </div>
        )}

        {/* Bottom Bar: Side-by-Side Before/After Thermal Comparison HUD & Legend */}
        <div className="flex flex-col sm:flex-row justify-between items-end gap-2 pointer-events-none">
          {/* Bottom-Left: Live Before vs. After Temperature Comparison Deck */}
          <div className="bg-card/95 backdrop-blur-md rounded-xl shadow-2xl border border-emerald-500/40 p-3 pointer-events-auto max-w-md w-full">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <h4 className="font-bold text-xs text-foreground">
                  {selectedBaselineZone ? `${selectedBaselineZone.name} Simulation` : "Citywide Live Cooling"}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowComparisonHUD(!showComparisonHUD)}
                className="text-muted-foreground hover:text-foreground p-0.5"
              >
                {showComparisonHUD ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              </button>
            </div>

            {showComparisonHUD && (
              <div className="space-y-2">
                {/* Side-by-Side Comparison Columns */}
                <div className="grid grid-cols-2 gap-2 bg-muted/40 p-2 rounded-lg border border-border">
                  {/* Before / Baseline */}
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold text-muted-foreground flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                      Baseline State
                    </div>
                    <div className="font-mono text-base font-bold text-red-400">
                      {selectedBaselineZone ? `${selectedBaselineZone.lst.toFixed(1)}°C` : "43.4°C avg"}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      UTCI:{" "}
                      <span className="font-mono font-semibold">
                        {selectedBaselineZone ? `${selectedBaselineZone.utci.toFixed(1)}°C` : "46.2°C"}
                      </span>
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      NDVI:{" "}
                      <span className="font-mono">
                        {selectedBaselineZone ? selectedBaselineZone.ndvi.toFixed(2) : "0.14"}
                      </span>
                    </div>
                  </div>

                  {/* After / Simulated */}
                  <div className="space-y-1 border-l border-border/80 pl-2">
                    <div className="text-[10px] font-semibold text-emerald-400 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      Simulated Cooled
                    </div>
                    <div className="font-mono text-base font-bold text-emerald-400 flex items-center gap-1">
                      <span>
                        {selectedSimulatedZone ? `${selectedSimulatedZone.lst.toFixed(1)}°C` : `${(43.4 - simulationResult.summary.avgLstDrop).toFixed(1)}°C`}
                      </span>
                      {selectedImpact && selectedImpact.lstDelta > 0 && (
                        <span className="text-[11px] font-normal text-emerald-300">
                          (-{selectedImpact.lstDelta.toFixed(1)}°)
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      UTCI:{" "}
                      <span className="font-mono font-semibold text-emerald-400">
                        {selectedSimulatedZone ? `${selectedSimulatedZone.utci.toFixed(1)}°C` : "41.8°C"}
                      </span>
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      NDVI:{" "}
                      <span className="font-mono text-emerald-400 font-bold">
                        {selectedSimulatedZone ? selectedSimulatedZone.ndvi.toFixed(2) : "0.29"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Overall Summary Bar */}
                <div className="flex items-center justify-between text-[10px] px-1 text-muted-foreground">
                  <div>
                    Max Relief:{" "}
                    <b className="text-emerald-400 font-mono">
                      -{simulationResult.summary.maxLstDrop.toFixed(1)}°C
                    </b>
                  </div>
                  <div>
                    Wards Impacted: <b className="text-foreground">{simulationResult.summary.affectedWardsCount}</b>
                  </div>
                  <div>
                    Budget: <b className="text-foreground font-mono">₹{simulationResult.summary.totalCostLakh}L</b>
                  </div>
                </div>
              </div>
            )}
          </div>

            {/* Bottom-Right: Municipal Hotspot Legend */}
          <div className="bg-card/95 backdrop-blur rounded-lg shadow-lg border border-border p-2.5 pointer-events-auto w-[230px]">
            <h4 className="font-bold text-foreground text-xs mb-0.5">Legend</h4>
            <div className="text-[10px] font-semibold text-muted-foreground mb-1.5">Surface Temp (LST)</div>

            <div className="space-y-1 text-[10px]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-[#dc2626] border border-black/30" />
                  <span className="font-medium text-foreground">Extreme Heat</span>
                </div>
                <span className="font-mono text-muted-foreground">&ge; 42°C</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-[#ea580c] border border-black/30" />
                  <span className="font-medium text-foreground">High Heat</span>
                </div>
                <span className="font-mono text-muted-foreground">38–42°C</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-[#65a30d] border border-black/30" />
                  <span className="font-medium text-foreground">Moderate</span>
                </div>
                <span className="font-mono text-muted-foreground">34–38°C</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-[#facc15] border border-black/30" />
                  <span className="font-medium text-foreground">Low Heat</span>
                </div>
                <span className="font-mono text-muted-foreground">&lt; 34°C</span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-border/50 text-[9px]">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-2 rounded-sm border border-emerald-400 bg-emerald-400/20" />
                  <span className="text-emerald-400 font-semibold">Cooled Ward</span>
                </div>
                <span className="font-mono text-emerald-400 font-bold">ΔT Active</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showReportForm && (
        <div className="absolute inset-0 z-[2000] flex items-center justify-center">
          <div className="bg-black/50 absolute inset-0" onClick={() => setShowReportForm(false)} />
          <div className="relative z-[2001]">
            <CitizenReportForm
              lat={reportCoords?.lat}
              lon={reportCoords?.lon}
              onClose={() => setShowReportForm(false)}
            />
          </div>
        </div>
      )}
    </div>
  )
}
