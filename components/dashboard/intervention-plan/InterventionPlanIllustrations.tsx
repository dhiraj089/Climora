"use client"

import React from "react"
import type {
  ActionNowCard,
  EmergencyChecklistItem,
  PrepCategoryId,
  ReminderTypeId,
  TemperatureRangeId,
  WeatherMood,
} from "@/lib/environment/intervention-plan-types"

/**
 * Green checklist badge beside "Intervention Plan" heading (matches Desktop & Mobile refs).
 */
export function InterventionPlanHeadingIcon({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center rounded-2xl border border-[#C6DBC7] bg-[#E8F1E6] shadow-2xs ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" className="h-7 w-7" fill="none">
        <rect x="6" y="6" width="24" height="24" rx="4.5" stroke="#2F6A43" strokeWidth="2.2" fill="#F4F9F2" />
        <path d="M11 13.5L13 15.5L16.5 11.5" stroke="#2F6A43" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="19.5" y1="13.5" x2="25" y2="13.5" stroke="#2F6A43" strokeWidth="2" strokeLinecap="round" />
        <path d="M11 19.5L13 21.5L16.5 17.5" stroke="#2F6A43" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="19.5" y1="19.5" x2="25" y2="19.5" stroke="#2F6A43" strokeWidth="2" strokeLinecap="round" />
        <line x1="11.5" y1="25" x2="25" y2="25" stroke="#5A8B6A" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </div>
  )
}

/**
 * Panoramic environmental landscape illustration for the Intervention Plan header card:
 * Golden sun, soft blue mountains, subtle city skyline, green rolling hills, and leafy tree.
 */
export function HeaderLandscapeIllustration({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 420 120"
      preserveAspectRatio="xMaxYMid slice"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ipHeroSky" x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0%" stopColor="#FAF9F4" stopOpacity="0" />
          <stop offset="28%" stopColor="#E6F2F4" stopOpacity="0.65" />
          <stop offset="65%" stopColor="#D7ECF0" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#CBE4EA" stopOpacity="1" />
        </linearGradient>
        <radialGradient id="ipHeroSunGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FCD34D" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#FDE68A" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#FEF3C7" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ipHillFront" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8BC34A" />
          <stop offset="100%" stopColor="#4F8A47" />
        </linearGradient>
        <linearGradient id="ipHillMid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9DC88D" />
          <stop offset="100%" stopColor="#6AA16B" />
        </linearGradient>
      </defs>

      <rect width="420" height="120" fill="url(#ipHeroSky)" />

      {/* Sun glow & sun disc */}
      <circle cx="215" cy="34" r="36" fill="url(#ipHeroSunGlow)" />
      <circle cx="215" cy="34" r="12" fill="#FBBF24" />

      {/* Soft clouds */}
      <g fill="#FFFFFF" fillOpacity="0.72">
        <ellipse cx="145" cy="38" rx="28" ry="8" />
        <ellipse cx="160" cy="33" rx="18" ry="7" />
        <ellipse cx="300" cy="28" rx="34" ry="9" />
        <ellipse cx="322" cy="24" rx="20" ry="7" />
      </g>

      {/* Distant blue-green mountains */}
      <path
        d="M80 120 L145 64 L198 92 L255 58 L320 88 L375 56 L420 80 L420 120 Z"
        fill="#A4C9D3"
        fillOpacity="0.65"
      />
      <path
        d="M125 120 L180 78 L230 96 L282 70 L350 96 L420 74 L420 120 Z"
        fill="#89B4B8"
        fillOpacity="0.55"
      />

      {/* Subtle city skyline */}
      <g fill="#8BB0A6" fillOpacity="0.82">
        <rect x="262" y="69" width="7" height="32" rx="1" />
        <rect x="272" y="58" width="9" height="43" rx="1" />
        <rect x="284" y="65" width="8" height="36" rx="1" />
        <rect x="295" y="52" width="10" height="49" rx="1" />
        <rect x="308" y="62" width="8" height="39" rx="1" />
        <rect x="319" y="71" width="7" height="30" rx="1" />
        <rect x="329" y="59" width="9" height="42" rx="1" />
      </g>

      {/* Rolling green hills */}
      <path
        d="M55 120 Q150 86 240 100 T420 86 L420 120 Z"
        fill="url(#ipHillMid)"
      />
      <path
        d="M110 120 Q215 95 310 104 T420 96 L420 120 Z"
        fill="url(#ipHillFront)"
      />

      {/* Lush leafy tree on right edge */}
      <g transform="translate(352, 26)">
        <path d="M35 88 L35 55 M35 66 L22 54 M35 62 L49 52" stroke="#5A4634" strokeWidth="4" strokeLinecap="round" />
        <circle cx="36" cy="36" r="24" fill="#4E8E3E" />
        <circle cx="20" cy="40" r="16" fill="#63A548" />
        <circle cx="52" cy="40" r="17" fill="#3F7C34" />
        <circle cx="34" cy="24" r="15" fill="#77B855" />
      </g>

      {/* Soft left fade so text remains crisp */}
      <rect width="110" height="120" fill="url(#ipHeroSky)" opacity="0.2" />
    </svg>
  )
}

/**
 * Weather-adaptive landscape banner inside "Your Current Plan" card.
 * Keeps the approved green landscape composition while adapting subtly to
 * hot, moderate, rainy, cold, or polluted weather moods.
 */
export function CurrentPlanBannerBackground({
  mood,
  className = "",
}: {
  mood: WeatherMood
  className?: string
}) {
  const palette =
    mood === "rainy"
      ? { sky1: "#E4F0F6", sky2: "#CFE3EE", hill1: "#7CA99B", hill2: "#548276", tree1: "#4C7D68", tree2: "#396754" }
      : mood === "cold"
      ? { sky1: "#E8EFF8", sky2: "#D8E5F5", hill1: "#A7C4DC", hill2: "#7BA1C2", tree1: "#5E859E", tree2: "#476C85" }
      : mood === "hot"
      ? { sky1: "#F7EFE0", sky2: "#F2E2C4", hill1: "#A3C27A", hill2: "#6F9B51", tree1: "#649646", tree2: "#4D7B36" }
      : mood === "polluted"
      ? { sky1: "#F1ECE3", sky2: "#E4DDD0", hill1: "#9CB289", hill2: "#738B63", tree1: "#6C885B", tree2: "#546D46" }
      : { sky1: "#EDF4E6", sky2: "#DDECD4", hill1: "#9BC47E", hill2: "#689F54", tree1: "#5B9446", tree2: "#457B35" }

  return (
    <svg
      viewBox="0 0 560 110"
      preserveAspectRatio="xMidYMid slice"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`cpBg-${mood}`} x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0%" stopColor={palette.sky1} />
          <stop offset="100%" stopColor={palette.sky2} />
        </linearGradient>
      </defs>
      <rect width="560" height="110" fill={`url(#cpBg-${mood})`} />

      {/* Subtle rain streaks if rainy */}
      {mood === "rainy" && (
        <g stroke="#5C94B8" strokeWidth="1.5" strokeOpacity="0.35" strokeLinecap="round">
          <line x1="420" y1="18" x2="412" y2="38" />
          <line x1="445" y1="12" x2="437" y2="32" />
          <line x1="470" y1="20" x2="462" y2="40" />
          <line x1="495" y1="14" x2="487" y2="34" />
        </g>
      )}

      {/* Rolling hills */}
      <path d="M0 95 Q110 72 230 92 T560 76 L560 110 L0 110 Z" fill={palette.hill1} fillOpacity="0.45" />
      <path d="M0 105 Q160 88 320 100 T560 86 L560 110 L0 110 Z" fill={palette.hill2} fillOpacity="0.52" />

      {/* Left corner bush */}
      <circle cx="16" cy="100" r="22" fill={palette.tree1} fillOpacity="0.48" />
      <circle cx="42" cy="104" r="15" fill={palette.tree2} fillOpacity="0.4" />

      {/* Right side trees */}
      <g transform="translate(492, 34)" opacity="0.88">
        <rect x="27" y="42" width="5" height="32" rx="2" fill="#6D5844" />
        <circle cx="30" cy="30" r="21" fill={palette.tree1} />
        <circle cx="16" cy="36" r="14" fill={palette.tree2} />
        <circle cx="44" cy="35" r="15" fill={palette.tree1} />
      </g>
    </svg>
  )
}

/**
 * Current weather icon inside "Your Current Plan" (adapts to actual weather condition).
 */
export function CurrentWeatherGlyph({
  mood,
  isNight = false,
  className = "h-12 w-12",
}: {
  mood: WeatherMood
  isNight?: boolean
  className?: string
}) {
  if (mood === "rainy") {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
        <path
          d="M14 29h21a7 7 0 0 0 1.4-13.86A10 10 0 0 0 17 13.5a7.5 7.5 0 0 0-3 15.5Z"
          fill="#6FA5C7"
        />
        <path d="M18 33l-2 6M25 33l-2 7M32 33l-2 6" stroke="#3B82B6" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    )
  }
  if (mood === "cold") {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
        <circle cx="24" cy="24" r="16" fill="#DCEBF8" />
        <path
          d="M24 11v26M12.7 17.5l22.6 13M35.3 17.5l-22.6 13"
          stroke="#2E75B6"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="24" cy="24" r="3.5" fill="#2E75B6" />
      </svg>
    )
  }
  if (mood === "polluted") {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
        <circle cx="22" cy="18" r="8" fill="#E6A94F" opacity="0.85" />
        <path d="M10 29h28M13 35h22M16 40h16" stroke="#8C7E6A" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
      {/* Sun / Moon + soft cloud matching reference */}
      {isNight ? (
        <path
          d="M28 11a10 10 0 1 0 9 14.5A8.5 8.5 0 0 1 28 11Z"
          fill="#E5B94C"
        />
      ) : (
        <g>
          <circle cx="26" cy="18" r="8.5" fill="#F6B83B" />
          <g stroke="#F6B83B" strokeWidth="2.2" strokeLinecap="round">
            <line x1="26" y1="5" x2="26" y2="7.5" />
            <line x1="36" y1="9" x2="34.2" y2="10.8" />
            <line x1="39.5" y1="18" x2="37" y2="18" />
            <line x1="16" y1="9" x2="17.8" y2="10.8" />
          </g>
        </g>
      )}
      <path
        d="M12 34h21.5a6.5 6.5 0 0 0 1-12.92 8.5 8.5 0 0 0-16.3-1.6A6 6 0 0 0 12 34Z"
        fill="#FFFFFF"
        stroke="#D8E2DC"
        strokeWidth="1.2"
      />
    </svg>
  )
}

/**
 * Bottom scenery illustration for the 3 "Intervention by Temperature" cards.
 */
export function TemperatureCardScenery({
  rangeId,
  className = "w-full h-16",
}: {
  rangeId: TemperatureRangeId
  className?: string
}) {
  if (rangeId === "below_20") {
    return (
      <svg viewBox="0 0 180 64" preserveAspectRatio="none" className={className} aria-hidden="true">
        <path d="M0 44 Q45 28 95 42 T180 34 L180 64 L0 64 Z" fill="#C4DFEE" />
        <path d="M0 52 Q60 38 125 50 T180 44 L180 64 L0 64 Z" fill="#EBF5FB" />
        {/* Pine trees */}
        <g fill="#457B9D">
          <polygon points="150,48 158,24 166,48" />
          <polygon points="162,50 169,30 176,50" fill="#2E6184" />
          <polygon points="16,52 22,36 28,52" fill="#5B8FA8" />
        </g>
      </svg>
    )
  }
  if (rangeId === "20_to_30") {
    return (
      <svg viewBox="0 0 180 64" preserveAspectRatio="none" className={className} aria-hidden="true">
        <path d="M0 42 Q55 26 110 40 T180 32 L180 64 L0 64 Z" fill="#A9D28E" />
        <path d="M0 50 Q70 36 130 48 T180 42 L180 64 L0 64 Z" fill="#77B15A" />
        <circle cx="152" cy="36" r="12" fill="#528E3F" />
        <circle cx="24" cy="42" r="9" fill="#649E4D" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 180 64" preserveAspectRatio="none" className={className} aria-hidden="true">
      <circle cx="148" cy="24" r="18" fill="#FBBF24" fillOpacity="0.45" />
      <circle cx="148" cy="24" r="10" fill="#F59E0B" fillOpacity="0.85" />
      <path d="M0 44 Q55 30 110 44 T180 36 L180 64 L0 64 Z" fill="#F4C08A" />
      <path d="M0 52 Q65 40 125 52 T180 46 L180 64 L0 64 Z" fill="#E69B5C" />
    </svg>
  )
}

/**
 * Illustrated icons for "What to Do Right Now" action cards.
 */
export function ActionNowIcon({
  iconKey,
  className = "h-8 w-8",
}: {
  iconKey: ActionNowCard["iconKey"]
  className?: string
}) {
  switch (iconKey) {
    case "water_bottle":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <rect x="14" y="4" width="8" height="4" rx="1.2" fill="#2B74B8" />
          <path d="M13 9h10l1.5 3.5V29a3 3 0 0 1-3 3h-7a3 3 0 0 1-3-3V12.5L13 9Z" fill="#64B5F6" stroke="#1E65A7" strokeWidth="1.5" />
          <rect x="12.5" y="16" width="11" height="8" fill="#E3F2FD" />
          <path d="M18 18c1.5 1.7 2.2 2.7 2.2 3.6a2.2 2.2 0 0 1-4.4 0c0-.9.7-1.9 2.2-3.6Z" fill="#1E88E5" />
        </svg>
      )
    case "sun_hat":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <ellipse cx="18" cy="25" rx="14" ry="4.5" fill="#F5B841" stroke="#C88A1E" strokeWidth="1.4" />
          <path d="M10 24c0-6 3.5-11 8-11s8 5 8 11" fill="#FBD36B" stroke="#C88A1E" strokeWidth="1.4" />
          <path d="M10.5 22.5h15" stroke="#D97706" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      )
    case "shirt":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path
            d="M12 8l-6 4 3 5 3-1.5V29h12V15.5L27 17l3-5-6-4a4.5 4.5 0 0 1-12 0Z"
            fill="#C8E6C9"
            stroke="#2E7D32"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      )
    case "home_cool":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M6 17L18 7l12 10" stroke="#2E6F40" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9.5 15.5V29h17V15.5" fill="#E8F5E9" stroke="#2E6F40" strokeWidth="1.8" strokeLinejoin="round" />
          <rect x="15" y="21" width="6" height="8" rx="1" fill="#81C784" />
        </svg>
      )
    case "avoid_activity":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r="13" fill="#FDE8E4" stroke="#C8533E" strokeWidth="1.6" />
          <circle cx="19.5" cy="11.5" r="2.2" fill="#C8533E" />
          <path
            d="M15 16l4-1 3.5 3.5M18 15l-2 6 4.5 3.5M14.5 23.5l-2.5 3.5"
            stroke="#C8533E"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="10" y1="10" x2="26" y2="26" stroke="#C8533E" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case "umbrella":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M6 19a12 12 0 0 1 24 0H6Z" fill="#5EA3D0" stroke="#256794" strokeWidth="1.6" />
          <path d="M18 19v9.5a2.5 2.5 0 0 1-5 0" stroke="#256794" strokeWidth="2" strokeLinecap="round" />
          <line x1="18" y1="5" x2="18" y2="7" stroke="#256794" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case "raincoat":
    case "layers":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path
            d="M13 8l-6 5 2.5 4.5 2.5-1.5V29h12V16l2.5 1.5L29 13l-6-5h-10Z"
            fill="#B7D9F2"
            stroke="#2B6794"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <line x1="18" y1="8" x2="18" y2="29" stroke="#2B6794" strokeWidth="1.5" />
        </svg>
      )
    case "electronics":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <rect x="11" y="6" width="14" height="24" rx="3" fill="#E3ECFA" stroke="#365B96" strokeWidth="1.8" />
          <circle cx="18" cy="26" r="1.2" fill="#365B96" />
          <path d="M15 15l3 3 5-5" stroke="#2E7D32" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case "flood_avoid":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M5 22c3-2.5 6-2.5 9 0s6 2.5 9 0 6-2.5 8 0" stroke="#2B74B8" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M5 28c3-2.5 6-2.5 9 0s6 2.5 9 0 6-2.5 8 0" stroke="#1E5A94" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M18 7l6 10H12l6-10Z" fill="#FDE68A" stroke="#C27803" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      )
    case "mask":
    case "aqi_check":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <rect x="9" y="12" width="18" height="12" rx="4" fill="#CBE7F5" stroke="#2A6D91" strokeWidth="1.6" />
          <path d="M9 15c-3 0-4 2-4 3s1 3 4 3M27 15c3 0 4 2 4 3s-1 3-4 3" stroke="#2A6D91" strokeWidth="1.5" />
          <line x1="13" y1="17" x2="23" y2="17" stroke="#2A6D91" strokeWidth="1.3" strokeLinecap="round" />
          <line x1="13" y1="20.5" x2="23" y2="20.5" stroke="#2A6D91" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      )
    case "thermometer_cold":
    case "keep_dry":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M18 6v24M9.5 11l17 14M26.5 11l-17 14" stroke="#2F74B5" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="18" cy="18" r="3" fill="#90CAF9" stroke="#2F74B5" strokeWidth="1.5" />
        </svg>
      )
    case "wind_shield":
    case "fog_eye":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M6 14h18a3.5 3.5 0 1 0-3.5-3.5" stroke="#3A7CA5" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M6 20h22a3.5 3.5 0 1 1-3.5 3.5" stroke="#5393B8" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M8 26h12" stroke="#7EB0CC" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    default:
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M18 7a7 7 0 0 0-7 7v5l-2 3h18l-2-3v-5a7 7 0 0 0-7-7Z" fill="#FDE68A" stroke="#B45309" strokeWidth="1.7" />
          <path d="M15.5 25a2.5 2.5 0 0 0 5 0" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )
  }
}

/**
 * Illustrated art for Daily Recommendations (Desktop right panel) & 6 Mobile Prep Categories.
 */
export function PrepCategoryIllustration({
  categoryId,
  rainy = false,
  className = "h-12 w-16",
}: {
  categoryId: PrepCategoryId
  rainy?: boolean
  className?: string
}) {
  switch (categoryId) {
    case "wear":
      return (
        <svg viewBox="0 0 64 48" className={className} fill="none" aria-hidden="true">
          {/* Light blue folded shirt + hanging breathable shirt matching reference */}
          <path
            d="M14 10l-8 5 3.5 6.5 4.5-2V40h18V19.5l4.5 2L40 15l-8-5c-2.5 3-15.5 3-18 0Z"
            fill="#DCEAF7"
            stroke="#5C8BB5"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M34 11l-7 4.5 3 6 4-1.5V41h18V20l4 1.5 3-6-7-4.5c-2 2.8-16 2.8-18 0Z"
            fill="#8DBAE2"
            stroke="#3B6E9C"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <line x1="43" y1="14" x2="43" y2="41" stroke="#3B6E9C" strokeWidth="1.2" />
        </svg>
      )
    case "eat_drink":
      return (
        <svg viewBox="0 0 64 48" className={className} fill="none" aria-hidden="true">
          {/* Watermelon slice + citrus + leafy salad matching reference */}
          <ellipse cx="42" cy="24" rx="14" ry="12" fill="#81C784" />
          <circle cx="42" cy="24" r="10" fill="#F4A261" />
          <path d="M10 34a18 18 0 0 0 28 0Z" fill="#4CAF50" />
          <path d="M13 34a15 15 0 0 0 22 0Z" fill="#E76F51" />
          <circle cx="20" cy="37" r="1" fill="#2A2A2A" />
          <circle cx="24" cy="39" r="1" fill="#2A2A2A" />
          <circle cx="28" cy="37" r="1" fill="#2A2A2A" />
          <circle cx="48" cy="34" r="7" fill="#F6BD60" stroke="#D9822B" strokeWidth="1.2" />
        </svg>
      )
    case "carry":
      return (
        <svg viewBox="0 0 64 48" className={className} fill="none" aria-hidden="true">
          {/* Water bottle + sunglasses + yellow cap (or umbrella if rainy) */}
          <rect x="11" y="6" width="7" height="4" rx="1" fill="#2B74B8" />
          <rect x="9" y="10" width="11" height="31" rx="3" fill="#64B5F6" stroke="#1E65A7" strokeWidth="1.4" />
          <rect x="9" y="18" width="11" height="10" fill="#E3F2FD" />
          {rainy ? (
            <g>
              <path d="M27 25a15 15 0 0 1 30 0H27Z" fill="#5EA3D0" stroke="#256794" strokeWidth="1.5" />
              <path d="M42 25v12a3 3 0 0 1-6 0" stroke="#256794" strokeWidth="2" strokeLinecap="round" />
            </g>
          ) : (
            <g>
              {/* Yellow sun cap */}
              <path d="M32 34c0-8 5-14 12-14s12 6 12 14H32Z" fill="#F6C343" stroke="#C58B16" strokeWidth="1.4" />
              <path d="M28 34h31c0 3-5 4.5-15.5 4.5S28 37 28 34Z" fill="#E5A92A" />
              {/* Sunglasses */}
              <rect x="23" y="34" width="9" height="6" rx="2.5" fill="#2D3748" />
              <rect x="34" y="34" width="9" height="6" rx="2.5" fill="#2D3748" />
              <line x1="32" y1="36.5" x2="34" y2="36.5" stroke="#2D3748" strokeWidth="1.8" />
            </g>
          )}
        </svg>
      )
    case "outdoor_safety":
      return (
        <svg viewBox="0 0 64 48" className={className} fill="none" aria-hidden="true">
          <rect x="4" y="4" width="56" height="40" rx="10" fill="#DDF0F5" />
          <circle cx="44" cy="15" r="5" fill="#FBBF24" />
          <path d="M4 36l16-16 12 12 10-9 18 13v8H4v-8Z" fill="#7FB895" />
          <polygon points="18,38 23,24 28,38" fill="#3C7D53" />
          <polygon points="36,38 41,26 46,38" fill="#2F6A43" />
        </svg>
      )
    case "home_care":
      return (
        <svg viewBox="0 0 64 48" className={className} fill="none" aria-hidden="true">
          <path d="M14 23L32 9l18 14" stroke="#2E7D32" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M19 21v18h26V21" fill="#E8F5E9" stroke="#2E7D32" strokeWidth="2" strokeLinejoin="round" />
          <rect x="28" y="28" width="8" height="11" rx="1.2" fill="#81C784" />
        </svg>
      )
    case "commute_travel":
      return (
        <svg viewBox="0 0 64 48" className={className} fill="none" aria-hidden="true">
          <rect x="16" y="10" width="32" height="26" rx="5" fill="#E3F2E5" stroke="#2F6A43" strokeWidth="2" />
          <rect x="20" y="14" width="24" height="11" rx="2" fill="#9ED1A9" />
          <circle cx="23" cy="31" r="2.2" fill="#2F6A43" />
          <circle cx="41" cy="31" r="2.2" fill="#2F6A43" />
          <line x1="21" y1="36" x2="21" y2="40" stroke="#2F6A43" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="43" y1="36" x2="43" y2="40" stroke="#2F6A43" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      )
  }
}

/**
 * Illustrated icons for Mobile "Emergency & Prevention Checklist".
 */
export function EmergencyChecklistIcon({
  iconKey,
  className = "h-7 w-7",
}: {
  iconKey: EmergencyChecklistItem["iconKey"]
  className?: string
}) {
  switch (iconKey) {
    case "first_aid":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <rect x="5" y="9" width="22" height="17" rx="3" fill="#FDE8E4" stroke="#C84B31" strokeWidth="1.8" />
          <path d="M12 9V7a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" stroke="#C84B31" strokeWidth="1.8" />
          <path d="M16 13v9M11.5 17.5h9" stroke="#C84B31" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      )
    case "hydrate":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <path d="M16 5C16 5 8 14 8 19.5a8 8 0 0 0 16 0C24 14 16 5 16 5Z" fill="#64B5F6" stroke="#1E65A7" strokeWidth="1.8" />
        </svg>
      )
    case "sun_limit":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="6" fill="#F6B83B" stroke="#D97706" strokeWidth="1.5" />
          <g stroke="#D97706" strokeWidth="2" strokeLinecap="round">
            <line x1="16" y1="4" x2="16" y2="7" />
            <line x1="16" y1="25" x2="16" y2="28" />
            <line x1="4" y1="16" x2="7" y2="16" />
            <line x1="25" y1="16" x2="28" y2="16" />
            <line x1="7.5" y1="7.5" x2="9.7" y2="9.7" />
            <line x1="22.3" y1="22.3" x2="24.5" y2="24.5" />
            <line x1="24.5" y1="7.5" x2="22.3" y2="9.7" />
            <line x1="9.7" y1="22.3" x2="7.5" y2="24.5" />
          </g>
        </svg>
      )
    case "mask":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <rect x="8" y="10" width="16" height="12" rx="3.5" fill="#BFE2F5" stroke="#266D94" strokeWidth="1.7" />
          <path d="M8 13c-2.5 0-3.5 1.5-3.5 3s1 3 3.5 3M24 13c2.5 0 3.5 1.5 3.5 3s-1 3-3.5 3" stroke="#266D94" strokeWidth="1.5" />
          <line x1="11.5" y1="15" x2="20.5" y2="15" stroke="#266D94" strokeWidth="1.2" />
          <line x1="11.5" y1="18.5" x2="20.5" y2="18.5" stroke="#266D94" strokeWidth="1.2" />
        </svg>
      )
    case "alerts":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <path d="M9 19h14a4.5 4.5 0 0 0 .8-8.9A6.5 6.5 0 0 0 11 9.5 4.8 4.8 0 0 0 9 19Z" fill="#7D9CB5" />
          <path d="M17 16l-3 6h3.5l-2 6 5.5-8h-3.5l1.5-4Z" fill="#F59E0B" />
        </svg>
      )
    case "umbrella":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <path d="M5 17a11 11 0 0 1 22 0H5Z" fill="#5EA3D0" stroke="#256794" strokeWidth="1.6" />
          <path d="M16 17v8.5a2 2 0 0 1-4 0" stroke="#256794" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )
    case "warmth":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <path d="M16 6v20M8 11l16 10M24 11L8 21" stroke="#2B6CB0" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    default:
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <path
            d="M11 7l3 4-2.5 2.5a12 12 0 0 0 7 7L21 18l4 3-1.5 3.5a2.5 2.5 0 0 1-2.8 1.4A19 19 0 0 1 6.1 11.3 2.5 2.5 0 0 1 7.5 8.5L11 7Z"
            fill="#FDE8E4"
            stroke="#C84B31"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      )
  }
}

/**
 * Illustrated icons for Desktop "Smart Alerts & Reminders" cards.
 */
export function ReminderCardIcon({
  type,
  className = "h-8 w-8",
}: {
  type: ReminderTypeId
  className?: string
}) {
  switch (type) {
    case "hydration":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M11 9h14l-1.8 19a2.5 2.5 0 0 1-2.5 2.2h-5.4a2.5 2.5 0 0 1-2.5-2.2L11 9Z" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.7" />
          <path d="M12.2 17h11.6" stroke="#0284C7" strokeWidth="1.5" />
          <path d="M18 19.5c1.3 1.4 2 2.3 2 3.1a2 2 0 0 1-4 0c0-.8.7-1.7 2-3.1Z" fill="#0284C7" />
        </svg>
      )
    case "heat_exposure":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r="6.5" fill="#FBBF24" stroke="#D97706" strokeWidth="1.6" />
          <g stroke="#D97706" strokeWidth="2" strokeLinecap="round">
            <line x1="18" y1="5" x2="18" y2="8" />
            <line x1="18" y1="28" x2="18" y2="31" />
            <line x1="5" y1="18" x2="8" y2="18" />
            <line x1="28" y1="18" x2="31" y2="18" />
            <line x1="8.8" y1="8.8" x2="11" y2="11" />
            <line x1="25" y1="25" x2="27.2" y2="27.2" />
            <line x1="27.2" y1="8.8" x2="25" y2="11" />
            <line x1="11" y1="25" x2="8.8" y2="27.2" />
          </g>
        </svg>
      )
    case "rain_readiness":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M10 22h16a5 5 0 0 0 .9-9.9A7 7 0 0 0 13 11.2 5.2 5.2 0 0 0 10 22Z" fill="#7BB4DC" stroke="#2B6CB0" strokeWidth="1.4" />
          <path d="M14 25l-1.5 4M19 25l-1.5 4.5M24 25l-1.5 4" stroke="#2B6CB0" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case "cold_advice":
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M18 6v24M8.5 12l19 12M27.5 12l-19 12" stroke="#2B6CB0" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="18" cy="18" r="3" fill="#BFDBFE" stroke="#2B6CB0" strokeWidth="1.5" />
        </svg>
      )
  }
}
