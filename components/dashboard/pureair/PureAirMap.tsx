"use client"

import React, { useState } from "react"
import dynamic from "next/dynamic"
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  Search,
  X,
} from "lucide-react"
import type { PureAirMapPoint } from "./PureAirMapImpl"
import {
  US_AQI_LEGEND,
  formatIstTimeLabel,
  getUsAqiVisuals,
} from "@/lib/environment/pureair-utils"

const DynamicPureAirMap = dynamic(
  () => import("./PureAirMapImpl").then((m) => m.PureAirMapImpl),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center bg-[#F4F1E8] text-xs text-[#62685F]">
        Loading interactive map…
      </div>
    ),
  }
)

interface Props {
  title: string
  subtitle?: string
  points: PureAirMapPoint[]
  centerLat: number
  centerLon: number
  selectedId: string | null
  onSelectPoint: (point: PureAirMapPoint) => void
  onOpenLocationSearch?: () => void
  heightClass?: string
  showLegendOverlay?: boolean
  isFullscreen?: boolean
  onToggleFullscreen?: (open: boolean) => void
  onRecenter?: () => void
  fillHeight?: boolean
}

export function PureAirMap({
  title,
  subtitle,
  points,
  centerLat,
  centerLon,
  selectedId,
  onSelectPoint,
  onOpenLocationSearch,
  heightClass = "h-[210px] md:h-[340px]",
  showLegendOverlay = true,
  isFullscreen: controlledFullscreen,
  onToggleFullscreen,
  onRecenter,
  fillHeight = false,
}: Props) {
  const [internalFullscreen, setInternalFullscreen] = useState(false)
  const fullscreen = controlledFullscreen ?? internalFullscreen
  const setFullscreen = (val: boolean) => {
    setInternalFullscreen(val)
    onToggleFullscreen?.(val)
  }

  const [inspectedPoint, setInspectedPoint] = useState<PureAirMapPoint | null>(null)
  const [recenterSignal, setRecenterSignal] = useState(0)
  const [zoomDelta, setZoomDelta] = useState<{ seq: number; delta: number } | null>(null)
  const [mobileLegendOpen, setMobileLegendOpen] = useState(false)

  const handleMarkerClick = (pt: PureAirMapPoint) => {
    setInspectedPoint(pt)
    onSelectPoint(pt)
  }

  const handleRecenter = () => {
    onRecenter?.()
    setRecenterSignal((n) => n + 1)
  }

  const renderPointDetail = (pt: PureAirMapPoint) => {
    const visuals = getUsAqiVisuals(pt.usAqi)
    return (
      <div className="rounded-2xl border border-[#DDDCD1] bg-[#FCFAF4] p-4 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#62685F]">
              <MapPin size={13} className="text-[#718365] shrink-0" />
              <span className="truncate">{pt.state ? `${pt.name}, ${pt.state}` : pt.name}</span>
            </div>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="text-2xl font-bold font-mono tabular-nums" style={{ color: visuals.color }}>
                {pt.usAqi !== null ? pt.usAqi : "—"}
              </span>
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                style={{ backgroundColor: visuals.badgeBg, color: visuals.badgeText }}
                title={visuals.level}
              >
                {visuals.shortLevel}
              </span>
              <span className="text-[11px] text-[#62685F]">US EPA AQI</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setInspectedPoint(null)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-full bg-[#F4F1E8] text-[#292D36] hover:bg-[#E7E3D7] cursor-pointer"
            aria-label="Close marker details"
          >
            <X size={15} />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
          {[
            { label: "PM2.5", val: pt.pm25 },
            { label: "PM10", val: pt.pm10 },
            { label: "NO₂", val: pt.no2 },
            { label: "O₃", val: pt.o3 },
            { label: "CO", val: pt.co },
            { label: "SO₂", val: pt.so2 },
          ].map((item) => (
            <div key={item.label} className="rounded-lg bg-[#F4F1E8] px-2 py-1.5 border border-[#E6E3D7]">
              <div className="text-[10px] font-semibold text-[#62685F]">{item.label}</div>
              <div className="text-xs font-bold font-mono text-[#292D36]">
                {item.val !== null ? item.val : "—"}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#62685F] border-t border-[#D8DACF] pt-2">
          <span>Open-Meteo Air Quality · Copernicus CAMS (~40 km grid · Model Estimate)</span>
          <span>
            {pt.timestamp ? `${formatIstTimeLabel(pt.timestamp)} IST` : "MODEL_ESTIMATED"}
          </span>
        </div>
      </div>
    )
  }

  return (
    <>
      <div
        className={`rounded-2xl border border-[#DDDCD1] bg-[#FCFAF4] p-4 shadow-[0_2px_10px_rgba(41,45,54,0.05)] flex flex-col ${
          fillHeight ? "h-full" : ""
        }`}
      >
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#3F9561] shrink-0" />
              <h3 className="font-serif text-[15px] sm:text-base font-bold text-[#292D36] truncate">
                {title}
              </h3>
            </div>
            {subtitle && (
              <p className="text-[11px] text-[#62685F] mt-0.5 truncate">{subtitle}</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFullscreen(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DDDCD1] bg-[#F4F1E8] text-[#292D36] hover:bg-[#EAE5D7] transition-colors shrink-0 cursor-pointer"
            title="Expand interactive map"
            aria-label="Expand interactive map"
          >
            <Maximize2 size={14} />
          </button>
        </div>

        <div
          className={`relative w-full ${
            fillHeight ? "flex-1 min-h-[320px]" : heightClass
          } rounded-xl overflow-hidden border border-[#DDDCD1]`}
        >
          <DynamicPureAirMap
            points={points}
            centerLat={centerLat}
            centerLon={centerLon}
            selectedId={selectedId}
            onSelectPoint={handleMarkerClick}
            zoom={points.length > 1 ? 12 : 11}
            interactiveScroll={false}
            recenterSignal={recenterSignal}
            zoomDeltaSignal={zoomDelta}
          />

          {/* Zoom & Recenter Controls */}
          <div className="absolute bottom-3 right-3 z-[400] flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setZoomDelta((prev) => ({ seq: (prev?.seq ?? 0) + 1, delta: 1 }))}
              className="h-8 w-8 rounded-lg bg-[#FCFAF4]/95 border border-[#D8DACF] text-[#292D36] shadow-sm flex items-center justify-center hover:bg-white cursor-pointer"
              aria-label="Zoom in"
            >
              <Plus size={14} />
            </button>
            <button
              type="button"
              onClick={() => setZoomDelta((prev) => ({ seq: (prev?.seq ?? 0) + 1, delta: -1 }))}
              className="h-8 w-8 rounded-lg bg-[#FCFAF4]/95 border border-[#D8DACF] text-[#292D36] shadow-sm flex items-center justify-center hover:bg-white cursor-pointer"
              aria-label="Zoom out"
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              onClick={handleRecenter}
              className="h-8 w-8 rounded-lg bg-[#FCFAF4]/95 border border-[#D8DACF] text-[#292D36] shadow-sm flex items-center justify-center hover:bg-white cursor-pointer"
              aria-label="Recenter map"
              title="Recenter"
            >
              <Crosshair size={14} />
            </button>
          </div>

          {/* Compact Severity Legend (Desktop/Tablet) */}
          {showLegendOverlay && (
            <div className="hidden sm:block absolute bottom-3 left-3 z-[400] rounded-xl bg-[#FCFAF4]/95 border border-[#D8DACF] px-3 py-2 shadow-sm">
              <div className="text-[10px] font-bold text-[#292D36] mb-1">US AQI Level</div>
              <div className="space-y-0.5">
                {US_AQI_LEGEND.map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-3 text-[10px]">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="text-[#414640] font-medium">{item.shortLabel}</span>
                    </div>
                    <span className="font-mono text-[#62685F]">{item.range}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Expandable Compact Legend on Mobile */}
          <div className="sm:hidden absolute bottom-3 left-3 z-[400]">
            {mobileLegendOpen ? (
              <div className="rounded-xl bg-[#FCFAF4]/95 border border-[#D8DACF] px-2.5 py-2 shadow-md">
                <button
                  type="button"
                  onClick={() => setMobileLegendOpen(false)}
                  className="flex w-full items-center justify-between gap-3 text-[10px] font-bold text-[#292D36] mb-1 cursor-pointer"
                >
                  <span>US AQI Level</span>
                  <ChevronDown size={12} />
                </button>
                <div className="space-y-0.5">
                  {US_AQI_LEGEND.map((item) => (
                    <div key={item.label} className="flex items-center justify-between gap-2.5 text-[10px]">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                        <span className="text-[#414640]">{item.shortLabel}</span>
                      </div>
                      <span className="font-mono text-[#62685F]">{item.range}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setMobileLegendOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FCFAF4]/95 border border-[#D8DACF] px-2.5 py-1.5 text-[10px] font-bold text-[#292D36] shadow-sm cursor-pointer"
              >
                <span>AQI Legend</span>
                <ChevronUp size={12} />
              </button>
            )}
          </div>
        </div>

        {inspectedPoint && !fullscreen && (
          <div className="mt-3">{renderPointDetail(inspectedPoint)}</div>
        )}
      </div>

      {/* Fullscreen Interactive Map Modal */}
      {fullscreen && (
        <div className="fixed inset-0 z-[10020] bg-[#F5F2E9] flex flex-col">
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#E2DDD0] bg-[#FAF8F1]">
            <div className="min-w-0">
              <h2 className="font-serif text-base font-bold text-[#30343D] truncate">{title}</h2>
              <p className="text-[11px] text-[#6C757D] truncate">
                Tap any marker for pollutant details · Copernicus CAMS (~40 km grid)
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onOpenLocationSearch && (
                <button
                  type="button"
                  onClick={onOpenLocationSearch}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D8D2C3] bg-[#F5F2E9] px-3 text-xs font-semibold text-[#30343D] hover:bg-[#EAE5D7] cursor-pointer"
                >
                  <Search size={14} />
                  <span>Location</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#788B70] text-white hover:opacity-90 cursor-pointer"
                aria-label="Close full-screen map"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="relative flex-1 min-h-0">
            <DynamicPureAirMap
              points={points}
              centerLat={centerLat}
              centerLon={centerLon}
              selectedId={selectedId}
              onSelectPoint={handleMarkerClick}
              zoom={points.length > 1 ? 12 : 11}
              interactiveScroll={true}
              recenterSignal={recenterSignal}
              zoomDeltaSignal={zoomDelta}
            />

            {/* Fullscreen Zoom & Recenter */}
            <div className="absolute top-4 right-4 z-[400] flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setZoomDelta((prev) => ({ seq: (prev?.seq ?? 0) + 1, delta: 1 }))}
                className="h-11 w-11 rounded-xl bg-[#FCFAF4]/95 border border-[#D8DACF] text-[#292D36] shadow-md flex items-center justify-center cursor-pointer"
                aria-label="Zoom in"
              >
                <Plus size={18} />
              </button>
              <button
                type="button"
                onClick={() => setZoomDelta((prev) => ({ seq: (prev?.seq ?? 0) + 1, delta: -1 }))}
                className="h-11 w-11 rounded-xl bg-[#FCFAF4]/95 border border-[#D8DACF] text-[#292D36] shadow-md flex items-center justify-center cursor-pointer"
                aria-label="Zoom out"
              >
                <Minus size={18} />
              </button>
              <button
                type="button"
                onClick={handleRecenter}
                className="h-11 w-11 rounded-xl bg-[#FCFAF4]/95 border border-[#D8DACF] text-[#292D36] shadow-md flex items-center justify-center cursor-pointer"
                aria-label="Recenter map"
              >
                <Crosshair size={18} />
              </button>
            </div>

            {inspectedPoint && (
              <div className="absolute bottom-4 left-4 right-4 z-[450] max-w-xl mx-auto">
                {renderPointDetail(inspectedPoint)}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
