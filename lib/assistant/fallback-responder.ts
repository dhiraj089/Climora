/**
 * Climora Assistant — Verified Non-AI Fallback Responder ("Climora Data Summary").
 *
 * Used whenever Gemini is unavailable (missing API key, quota exceeded, rate limit,
 * timeout, or network outage). Generates honest, grounded environmental summaries
 * strictly from verified Climora API/archive data in English, Hindi, or Marathi.
 *
 * Never pretends to be an AI-generated response.
 */

import type { GroundingBundle } from "./data-grounding"
import type { AssistantLanguage } from "./types"

function formatSourceLine(grounding: GroundingBundle, lang: AssistantLanguage): string {
  const uniqueNames = Array.from(new Set(grounding.sources.map((s) => s.name))).join(", ")
  if (lang === "hi") {
    return `\n\n**स्रोत:** ${uniqueNames}\n**अपडेट समय (IST):** ${grounding.fetchedAtIst}`
  }
  if (lang === "mr") {
    return `\n\n**स्रोत:** ${uniqueNames}\n**अपडेट वेळ (IST):** ${grounding.fetchedAtIst}`
  }
  return `\n\n**Source:** ${uniqueNames}\n**Updated (IST):** ${grounding.fetchedAtIst}`
}

export function buildVerifiedDataSummaryFallback(params: {
  grounding: GroundingBundle
  language: AssistantLanguage
  isPromptInjection?: boolean
}): string {
  const { grounding, language, isPromptInjection } = params
  const loc = grounding.location.displayName

  if (isPromptInjection) {
    if (language === "hi") {
      return "मैं केवल मौसम, वायु गुणवत्ता, वर्षा, जलवायु इतिहास और दैनिक तैयारी से जुड़े प्रश्नों में सहायता कर सकता हूँ। कृपया किसी स्थान के मौसम या पर्यावरण के बारे में पूछें।"
    }
    if (language === "mr") {
      return "मी फक्त हवामान, हवेची गुणवत्ता, पाऊस, हवामान इतिहास आणि दैनंदिन तयारीबद्दल मदत करू शकतो. कृपया एखाद्या ठिकाणच्या हवामानाबद्दल विचारा."
    }
    return "I can only assist with weather, air quality, rainfall, historical climate patterns, and environmental preparation. Please ask about local weather or environmental conditions."
  }

  const lines: string[] = []
  const header =
    language === "hi"
      ? `**Climora Data Summary — ${loc}**`
      : language === "mr"
      ? `**Climora Data Summary — ${loc}**`
      : `**Climora Data Summary — ${loc}**`
  lines.push(header)

  const note =
    language === "hi"
      ? "_AI सहायक अस्थायी रूप से उपलब्ध नहीं है, इसलिए यह सत्यापित Climora डेटा सारांश दिखाया जा रहा है।_"
      : language === "mr"
      ? "_AI सहाय्यक तात्पुरता उपलब्ध नाही, म्हणून हा सत्यापित Climora डेटा सारांश दाखवला जात आहे._"
      : "_AI assistance is temporarily unavailable; here is your verified Climora environmental summary._"
  lines.push(note)
  lines.push("")

  let hasAnyMetric = false

  for (const card of grounding.cards) {
    if (card.type === "weather") {
      hasAnyMetric = true
      if (language === "hi") {
        lines.push(`• **वर्तमान तापमान (मॉडल अनुमान):** ${card.temperatureC ?? "उपलब्ध नहीं"}°C (महसूस: ${card.feelsLikeC ?? "—"}°C)`)
        lines.push(`• **नमी और हवा:** ${card.humidityPct ?? "—"}% नमी · हवा ${card.windKmh ?? "—"} km/h · स्थिति: ${card.condition ?? "—"}`)
      } else if (language === "mr") {
        lines.push(`• **सध्याचे तापमान (मॉडेल अंदाज):** ${card.temperatureC ?? "उपलब्ध नाही"}°C (जाणवणारे: ${card.feelsLikeC ?? "—"}°C)`)
        lines.push(`• **आर्द्रता आणि वारा:** ${card.humidityPct ?? "—"}% आर्द्रता · वारा ${card.windKmh ?? "—"} km/h · स्थिती: ${card.condition ?? "—"}`)
      } else {
        lines.push(`• **Current Weather (Model Estimate):** ${card.temperatureC ?? "N/A"}°C (Feels like ${card.feelsLikeC ?? "—"}°C), ${card.condition ?? "—"}`)
        lines.push(`• **Humidity & Wind:** ${card.humidityPct ?? "—"}% humidity · Wind ${card.windKmh ?? "—"} km/h${card.uvIndex !== null ? ` · UV ${card.uvIndex}` : ""}`)
      }
    } else if (card.type === "aqi") {
      hasAnyMetric = true
      if (language === "hi") {
        lines.push(`• **वायु गुणवत्ता (US AQI):** ${card.usAqi ?? "उपलब्ध नहीं"} (${card.category})${card.dominantPollutant ? ` · प्रमुख प्रदूषक: ${card.dominantPollutant}` : ""}`)
        lines.push(`• **कण स्तर:** PM2.5: ${card.pm25 ?? "—"} µg/m³ · PM10: ${card.pm10 ?? "—"} µg/m³`)
      } else if (language === "mr") {
        lines.push(`• **हवेची गुणवत्ता (US AQI):** ${card.usAqi ?? "उपलब्ध नाही"} (${card.category})${card.dominantPollutant ? ` · प्रमुख प्रदूषक: ${card.dominantPollutant}` : ""}`)
        lines.push(`• **कण पातळी:** PM2.5: ${card.pm25 ?? "—"} µg/m³ · PM10: ${card.pm10 ?? "—"} µg/m³`)
      } else {
        lines.push(`• **Air Quality (US AQI):** ${card.usAqi ?? "N/A"} (${card.category})${card.dominantPollutant ? ` · Dominant: ${card.dominantPollutant}` : ""}`)
        lines.push(`• **Particulates:** PM2.5 ${card.pm25 ?? "—"} µg/m³ · PM10 ${card.pm10 ?? "—"} µg/m³`)
      }
    } else if (card.type === "rainfall") {
      hasAnyMetric = true
      if (language === "hi") {
        lines.push(`• **वर्षा पूर्वानुमान:** ${card.outlookSummary}`)
      } else if (language === "mr") {
        lines.push(`• **पावसाचा अंदाज:** ${card.outlookSummary}`)
      } else {
        lines.push(`• **Rainfall Outlook:** ${card.outlookSummary}`)
      }
    } else if (card.type === "safe_hours") {
      hasAnyMetric = true
      const best = card.bestWindows[0]
      if (best) {
        if (language === "hi") {
          lines.push(`• **अपेक्षाकृत बेहतर समय:** ${best.label} (${best.suitability}) — ${best.reason}`)
        } else if (language === "mr") {
          lines.push(`• **तुलनेने योग्य वेळ:** ${best.label} (${best.suitability}) — ${best.reason}`)
        } else {
          lines.push(`• **Lower-Risk Window:** ${best.label} (${best.suitability}) — ${best.reason}`)
        }
      }
    } else if (card.type === "waterlogging") {
      hasAnyMetric = true
      lines.push(`• **DrainSafe Susceptibility:** ${card.riskLevel} (Elevation: ${card.elevationM ?? "—"} m) — ${card.summary}`)
    } else if (card.type === "historical") {
      hasAnyMetric = true
      lines.push(`• **Historical Archive (${card.dataTypeLabel}):**`)
      for (const h of card.highlights) {
        lines.push(`  - ${h.label}: ${h.value}`)
      }
    } else if (card.type === "intervention") {
      hasAnyMetric = true
      if (card.wear.length > 0) {
        lines.push(`• **What to Wear:** ${card.wear.join("; ")}`)
      }
      if (card.carry.length > 0) {
        lines.push(`• **What to Carry:** ${card.carry.join("; ")}`)
      }
      if (card.eatDrink.length > 0) {
        lines.push(`• **Hydration & Nutrition:** ${card.eatDrink.join("; ")}`)
      }
    } else if (card.type === "risk_horizon") {
      hasAnyMetric = true
      const riskStr = card.topRisks.map((r) => `${r.name}: ${r.level}`).join(" · ")
      lines.push(`• **Seasonal Risk Horizon (${card.season}):** ${riskStr}`)
    }
  }

  // Include 7-day forecast snippet if requested and present in grounding context
  const forecastCtx = grounding.context.forecast as
    | { next7Days?: Array<{ date: string; tempMinC: number | null; tempMaxC: number | null; precipitationProbabilityMaxPct: number | null; weatherDescription: string | null }> }
    | undefined
  if (forecastCtx?.next7Days && forecastCtx.next7Days.length > 0) {
    hasAnyMetric = true
    lines.push("")
    lines.push(
      language === "hi"
        ? "**आगामी पूर्वानुमान:**"
        : language === "mr"
        ? "**पुढील हवामान अंदाज:**"
        : "**Upcoming Forecast:**"
    )
    for (const day of forecastCtx.next7Days.slice(0, 7)) {
      lines.push(
        `• ${day.date}: ${day.tempMinC ?? "—"}°C–${day.tempMaxC ?? "—"}°C, ${day.weatherDescription ?? "—"} (Rain chance: ${day.precipitationProbabilityMaxPct ?? 0}%)`
      )
    }
  }

  if (!hasAnyMetric) {
    lines.push(
      language === "hi"
        ? "इस समय इस प्रश्न के लिए डेटा उपलब्ध नहीं हो सका। आप ऊपर दिए गए Climora सेक्शन में विवरण देख सकते हैं।"
        : language === "mr"
        ? "सध्या या प्रश्नासाठी डेटा उपलब्ध झाला नाही. तुम्ही संबंधित Climora विभागात तपशील पाहू शकता."
        : "Environmental data for this request is temporarily unavailable. You can still explore the Climora dashboard sections directly."
    )
  }

  return lines.join("\n") + formatSourceLine(grounding, language)
}
