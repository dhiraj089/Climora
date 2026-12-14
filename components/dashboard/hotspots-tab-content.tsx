"use client"

import type { Zone } from "@/lib/types"
import type { HeatPulseHeaderSyncMeta } from "./analytics-tab-content"
import type { TabId } from "./dashboard"
import { RiskHorizonTabContent } from "./risk-horizon/RiskHorizonTabContent"

export type Hotspot = {
  type: "heat" | "pollution" | "rain" | "waterlogging"
  areaName: string
  lat: number
  lon: number
  value: string
  severity: "critical" | "high" | "medium"
}

interface Props {
  zones?: Zone[]
  onHeaderMetaChange?: (meta: HeatPulseHeaderSyncMeta) => void
  onNavigateTab?: (tab: TabId) => void
  onOpenMobileMenu?: () => void
  openLocationPickerSignal?: number
}

/**
 * Backward-compatible entry point for the former Hotspots section,
 * now upgraded to Phase 6.9: Risk Horizon (Seasonal Environmental Risk Intelligence).
 */
export function HotspotsTabContent({
  onHeaderMetaChange,
  onNavigateTab,
  onOpenMobileMenu,
  openLocationPickerSignal,
}: Props) {
  return (
    <RiskHorizonTabContent
      onHeaderMetaChange={onHeaderMetaChange}
      onNavigateTab={onNavigateTab}
      onOpenMobileMenu={onOpenMobileMenu}
      openLocationPickerSignal={openLocationPickerSignal}
    />
  )
}
