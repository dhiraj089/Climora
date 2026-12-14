"use client"

import React from "react"
import {
  Flame,
  Snowflake,
  CloudRain,
  Waves,
  Wind,
  Layers,
  Sun,
  Leaf,
} from "lucide-react"
import type {
  RiskSeason,
  RiskSeverity,
  RiskSingleHazard,
} from "@/lib/environment/risk-horizon-types"

/**
 * Environmental landscape-style circular icon matching the approved Risk Horizon reference.
 */
export function RiskHorizonEmblem({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-[#C6D9CC] bg-[#E5EFE8] shadow-xs ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="h-[82%] w-[82%]" fill="none">
        <circle cx="20" cy="20" r="18" fill="#DCEAE0" />
        <circle cx="26.5" cy="12.5" r="3.2" fill="#84A59D" opacity="0.6" />
        <path
          d="M5 24.5C9.5 18.5 14 16 18.5 19.5C22.5 22.5 26.5 16.5 34.5 21.5V34H5V24.5Z"
          fill="#6FA082"
        />
        <path
          d="M6 27.5C12 24 18 28.5 24 25.5C28.5 23.2 31.5 24.5 35 26.5V35H6V27.5Z"
          fill="#3D6B4F"
        />
        <path
          d="M9 30.5C14 28.5 19 31.8 25 29.8C28.5 28.6 31 29.5 33 30.5"
          stroke="#E5EFE8"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
}

export function HazardIcon({
  hazard,
  size = 15,
  className = "",
}: {
  hazard: RiskSingleHazard | "combined" | "all" | "none"
  size?: number
  className?: string
}) {
  switch (hazard) {
    case "heat":
      return <Flame size={size} className={`text-[#E97B3A] ${className}`} />
    case "cold":
      return <Snowflake size={size} className={`text-[#4A90D9] ${className}`} />
    case "rain":
      return <CloudRain size={size} className={`text-[#2E7DD1] ${className}`} />
    case "flood":
      return <Waves size={size} className={`text-[#0E94B8] ${className}`} />
    case "air_quality":
      return <Wind size={size} className={`text-[#8B5CF6] ${className}`} />
    case "combined":
    case "all":
      return <Layers size={size} className={`text-[#3D6B4F] ${className}`} />
    default:
      return <Leaf size={size} className={`text-[#5E8C6E] ${className}`} />
  }
}

export function SeasonIcon({ season, size = 13 }: { season: RiskSeason; size?: number }) {
  switch (season) {
    case "winter":
      return <Snowflake size={size} />
    case "summer":
      return <Sun size={size} />
    case "monsoon":
      return <CloudRain size={size} />
    case "post_monsoon":
      return <Leaf size={size} />
  }
}

export function severityBadgeClass(severity: RiskSeverity): string {
  switch (severity) {
    case "critical":
      return "bg-[#FBE2DF] text-[#B92D26] border border-[#F2BEB8]"
    case "high":
      return "bg-[#FDEBD6] text-[#C25E12] border border-[#F5CF9F]"
    case "moderate":
      return "bg-[#FBF3D1] text-[#9A7111] border border-[#EFE09A]"
    case "low":
      return "bg-[#E4F2E8] text-[#2D6A45] border border-[#BDE0C8]"
    default:
      return "bg-[#ECEEE9] text-[#5C627A] border border-[#D4D7CE]"
  }
}

export function severityLabel(severity: RiskSeverity, compact = false): string {
  switch (severity) {
    case "critical":
      return compact ? "Crit" : "Critical"
    case "high":
      return "High"
    case "moderate":
      return compact ? "Mod" : "Moderate"
    case "low":
      return "Low"
    default:
      return compact ? "N/A" : "Not Assessed"
  }
}

export function formatIstTimestamp(iso: string | null): string {
  if (!iso) return "Updating…"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "Updating…"
  return (
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d) + " IST"
  )
}

export const MONTHS_LIST = [
  { num: 1, short: "Jan", full: "January" },
  { num: 2, short: "Feb", full: "February" },
  { num: 3, short: "Mar", full: "March" },
  { num: 4, short: "Apr", full: "April" },
  { num: 5, short: "May", full: "May" },
  { num: 6, short: "Jun", full: "June" },
  { num: 7, short: "Jul", full: "July" },
  { num: 8, short: "Aug", full: "August" },
  { num: 9, short: "Sep", full: "September" },
  { num: 10, short: "Oct", full: "October" },
  { num: 11, short: "Nov", full: "November" },
  { num: 12, short: "Dec", full: "December" },
] as const
