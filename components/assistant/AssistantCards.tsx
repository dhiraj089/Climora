"use client"

import React from "react"
import {
  Thermometer,
  Wind,
  CloudRain,
  Clock,
  ShieldCheck,
  History,
  Waves,
  Compass,
  ArrowUpRight,
  ExternalLink,
  Info,
} from "lucide-react"
import type {
  AssistantCard,
  AssistantSectionLink,
  AssistantSectionTab,
  AssistantSourceAttribution,
} from "@/lib/assistant/types"

/**
 * Safe React inline markdown renderer (bold & italic only — zero dangerouslySetInnerHTML).
 */
function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = []
  const tokenRegex = /(\*\*[^*]+\*\*|_[^_]+_)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    const token = match[0]
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={match.index} className="font-semibold text-[#2A3B34]">
          {token.slice(2, -2)}
        </strong>
      )
    } else if (token.startsWith("_") && token.endsWith("_")) {
      parts.push(
        <em key={match.index} className="italic text-[#5C627A]">
          {token.slice(1, -1)}
        </em>
      )
    }
    lastIndex = match.index + token.length
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }
  return parts
}

export function SafeMarkdownMessage({ content }: { content: string }) {
  const lines = content.split("\n")
  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed text-[#3D405B] break-words">
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={idx} className="h-1" />

        const isBullet =
          trimmed.startsWith("• ") ||
          trimmed.startsWith("- ") ||
          trimmed.startsWith("* ")

        if (isBullet) {
          const body = trimmed.replace(/^([•\-*])\s+/, "")
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#6B8E85]" />
              <span className="flex-1">{renderInlineFormatting(body)}</span>
            </div>
          )
        }

        return <p key={idx}>{renderInlineFormatting(line)}</p>
      })}
    </div>
  )
}

function getAqiTone(aqi: number | null): string {
  if (aqi === null) return "bg-[#F2E9E4] text-[#5C627A]"
  if (aqi <= 50) return "bg-[#E3F1E8] text-[#265B43]"
  if (aqi <= 100) return "bg-[#F6F1D6] text-[#7A6118]"
  if (aqi <= 150) return "bg-[#FCE8DC] text-[#A84A24]"
  return "bg-[#FADBD8] text-[#922B21]"
}

export function AssistantCardList({ cards }: { cards: AssistantCard[] }) {
  if (!cards || cards.length === 0) return null

  return (
    <div className="mt-2.5 space-y-2">
      {cards.slice(0, 3).map((card, i) => {
        if (card.type === "weather") {
          return (
            <div
              key={i}
              className="rounded-xl border border-[#84A59D]/30 bg-[#FAF8F0] p-3 text-xs shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#2F5D50]">
                  <Thermometer size={14} /> Weather · {card.location}
                </span>
                {card.condition && (
                  <span className="rounded-full bg-[#E8EFEA] px-2 py-0.5 text-[10.5px] font-medium text-[#2F5D50]">
                    {card.condition}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-white/80 px-2.5 py-1.5 border border-[#84A59D]/15">
                  <div className="text-[10px] text-[#5C627A]">Temp</div>
                  <div className="font-mono text-sm font-semibold text-[#3D405B]">
                    {card.temperatureC !== null ? `${card.temperatureC}°C` : "—"}
                  </div>
                </div>
                <div className="rounded-lg bg-white/80 px-2.5 py-1.5 border border-[#84A59D]/15">
                  <div className="text-[10px] text-[#5C627A]">Feels like</div>
                  <div className="font-mono text-sm font-semibold text-[#3D405B]">
                    {card.feelsLikeC !== null ? `${card.feelsLikeC}°C` : "—"}
                  </div>
                </div>
                <div className="rounded-lg bg-white/80 px-2.5 py-1.5 border border-[#84A59D]/15">
                  <div className="text-[10px] text-[#5C627A]">Humidity</div>
                  <div className="font-mono text-sm font-semibold text-[#3D405B]">
                    {card.humidityPct !== null ? `${card.humidityPct}%` : "—"}
                  </div>
                </div>
              </div>
            </div>
          )
        }

        if (card.type === "aqi") {
          return (
            <div
              key={i}
              className="rounded-xl border border-[#84A59D]/30 bg-[#FAF8F0] p-3 text-xs shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#2F5D50]">
                  <Wind size={14} /> Air Quality (US AQI)
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${getAqiTone(
                    card.usAqi
                  )}`}
                >
                  {card.usAqi ?? "—"} · {card.category}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#5C627A]">
                {card.dominantPollutant && (
                  <span>
                    Dominant: <strong className="text-[#3D405B]">{card.dominantPollutant}</strong>
                  </span>
                )}
                {card.pm25 !== null && <span>PM2.5: {card.pm25} µg/m³</span>}
                {card.pm10 !== null && <span>PM10: {card.pm10} µg/m³</span>}
              </div>
            </div>
          )
        }

        if (card.type === "rainfall") {
          return (
            <div
              key={i}
              className="rounded-xl border border-[#84A59D]/30 bg-[#FAF8F0] p-3 text-xs shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#2F5D50]">
                  <CloudRain size={14} /> Rainfall Outlook
                </span>
                {card.rainProbabilityPct !== null && (
                  <span className="rounded-full bg-[#E3EFEA] px-2 py-0.5 text-[10.5px] font-medium text-[#2F5D50]">
                    {card.rainProbabilityPct}% rain chance
                  </span>
                )}
              </div>
              <p className="text-[11.5px] text-[#3D405B]">{card.outlookSummary}</p>
            </div>
          )
        }

        if (card.type === "safe_hours") {
          return (
            <div
              key={i}
              className="rounded-xl border border-[#84A59D]/30 bg-[#FAF8F0] p-3 text-xs shadow-xs"
            >
              <div className="flex items-center gap-1.5 font-semibold text-[#2F5D50] mb-1.5">
                <Clock size={14} /> Lower-Risk Outdoor Windows
              </div>
              {card.bestWindows.length > 0 ? (
                <div className="space-y-1">
                  {card.bestWindows.slice(0, 2).map((w, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-lg bg-white/80 px-2.5 py-1.5 border border-[#84A59D]/15"
                    >
                      <span className="font-medium text-[#3D405B]">{w.label}</span>
                      <span className="text-[10.5px] font-semibold text-[#2F5D50]">
                        {w.suitability}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[#5C627A]">Check Safe Hours for hourly breakdown.</p>
              )}
            </div>
          )
        }

        if (card.type === "intervention") {
          return (
            <div
              key={i}
              className="rounded-xl border border-[#84A59D]/30 bg-[#FAF8F0] p-3 text-xs shadow-xs space-y-1.5"
            >
              <div className="flex items-center gap-1.5 font-semibold text-[#2F5D50]">
                <ShieldCheck size={14} /> Preparation Snapshot
              </div>
              {card.wear.length > 0 && (
                <div className="text-[11.5px]">
                  <span className="font-semibold text-[#3D405B]">Wear: </span>
                  <span className="text-[#5C627A]">{card.wear.slice(0, 2).join(" · ")}</span>
                </div>
              )}
              {card.carry.length > 0 && (
                <div className="text-[11.5px]">
                  <span className="font-semibold text-[#3D405B]">Carry: </span>
                  <span className="text-[#5C627A]">{card.carry.slice(0, 2).join(" · ")}</span>
                </div>
              )}
            </div>
          )
        }

        if (card.type === "historical") {
          return (
            <div
              key={i}
              className="rounded-xl border border-[#84A59D]/30 bg-[#FAF8F0] p-3 text-xs shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#2F5D50]">
                  <History size={14} /> {card.periodLabel}
                </span>
                <span className="text-[10px] text-[#5C627A]">{card.dataTypeLabel}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {card.highlights.map((h, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-white/80 px-2 py-1.5 border border-[#84A59D]/15"
                  >
                    <div className="text-[10px] text-[#5C627A]">{h.label}</div>
                    <div className="font-medium text-[#3D405B]">{h.value}</div>
                  </div>
                ))}
              </div>
            </div>
          )
        }

        if (card.type === "waterlogging") {
          return (
            <div
              key={i}
              className="rounded-xl border border-[#84A59D]/30 bg-[#FAF8F0] p-3 text-xs shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#2F5D50]">
                  <Waves size={14} /> DrainSafe Susceptibility
                </span>
                <span className="rounded-full bg-[#E8EFEA] px-2 py-0.5 text-[10.5px] font-semibold text-[#2F5D50]">
                  {card.riskLevel}
                </span>
              </div>
              <p className="text-[11.5px] text-[#5C627A]">
                {card.elevationM !== null ? `Elevation ~${card.elevationM} m · ` : ""}
                {card.summary}
              </p>
            </div>
          )
        }

        if (card.type === "risk_horizon") {
          return (
            <div
              key={i}
              className="rounded-xl border border-[#84A59D]/30 bg-[#FAF8F0] p-3 text-xs shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#2F5D50]">
                  <Compass size={14} /> Risk Horizon ({card.season})
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {card.topRisks.map((r, idx) => (
                  <span
                    key={idx}
                    className="rounded-full border border-[#84A59D]/30 bg-white px-2 py-0.5 text-[10.5px] text-[#3D405B]"
                  >
                    {r.name}: <strong>{r.level}</strong>
                  </span>
                ))}
              </div>
            </div>
          )
        }

        return null
      })}
    </div>
  )
}

export function AssistantSectionLinks({
  links,
  onNavigate,
}: {
  links: AssistantSectionLink[]
  onNavigate: (tab: AssistantSectionTab) => void
}) {
  if (!links || links.length === 0) return null

  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {links.slice(0, 3).map((link) => (
        <button
          key={link.tab}
          type="button"
          onClick={() => onNavigate(link.tab)}
          className="inline-flex items-center gap-1 rounded-full border border-[#84A59D]/40 bg-[#EEF3EE] px-2.5 py-1 text-[11px] font-medium text-[#2F5D50] hover:bg-[#DFECE4] transition-colors"
          title={link.description}
        >
          <span>Open {link.label}</span>
          <ArrowUpRight size={12} />
        </button>
      ))}
    </div>
  )
}

export function AssistantSourceFooter({
  sources,
}: {
  sources: AssistantSourceAttribution[]
}) {
  if (!sources || sources.length === 0) return null
  const primary = sources[0]
  const formattedTime = (() => {
    try {
      return new Date(primary.updatedAt).toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
      })
    } catch {
      return ""
    }
  })()

  return (
    <div className="mt-2 pt-2 border-t border-[#84A59D]/20 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] text-[#5C627A]">
      <span className="inline-flex items-center gap-1">
        <Info size={11} className="text-[#84A59D]" />
        {primary.url ? (
          <a
            href={primary.url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-[#84A59D]/50 hover:text-[#2F5D50] inline-flex items-center gap-0.5"
          >
            {primary.name}
            <ExternalLink size={9} />
          </a>
        ) : (
          <span>{primary.name}</span>
        )}
      </span>
      {formattedTime && <span>· Updated {formattedTime} IST</span>}
    </div>
  )
}
