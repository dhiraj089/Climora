"use client"

import React from "react"

/**
 * Subtle Indian skyline & eco-landscape SVG illustration for the right side
 * of the Live India Overview header card.
 * Inspired by India Gate, Indian domes/urban skyline, and soft layered hills
 * in muted sage-green tones matching the approved Heat Pulse reference.
 */
export function HeatPulseSkyline({ className = "" }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none select-none overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 420 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full object-contain object-right-bottom heat-pulse-skyline-drift"
        preserveAspectRatio="xMaxYMax meet"
      >
        {/* Distant soft hills */}
        <path
          d="M10 120 Q85 78 165 96 T325 84 T420 98 L420 120 Z"
          fill="#DCE6DA"
          fillOpacity="0.45"
        />
        <path
          d="M60 120 Q155 86 245 102 T420 90 L420 120 Z"
          fill="#CEDCD0"
          fillOpacity="0.45"
        />

        {/* Subtle city buildings background */}
        <g fill="#C6D5C8" fillOpacity="0.58">
          <rect x="208" y="64" width="12" height="56" rx="1" />
          <rect x="223" y="54" width="14" height="66" rx="1" />
          <rect x="240" y="72" width="10" height="48" rx="1" />
          <rect x="336" y="58" width="15" height="62" rx="1" />
          <rect x="354" y="48" width="16" height="72" rx="1" />
          <rect x="373" y="66" width="13" height="54" rx="1" />
          <rect x="390" y="74" width="18" height="46" rx="1" />
        </g>

        {/* Qutub-inspired slender tower / spire */}
        <g fill="#B7CBBF" fillOpacity="0.72">
          <path d="M312 120 L316 34 L320 34 L324 120 Z" />
          <rect x="314" y="54" width="8" height="2" />
          <rect x="313.5" y="74" width="9" height="2" />
          <rect x="313" y="94" width="10" height="2" />
        </g>

        {/* Indian domed monument silhouette */}
        <g fill="#B9CCC0" fillOpacity="0.72">
          {/* Central dome */}
          <path d="M266 76 C266 58 294 58 294 76 Z" />
          <rect x="279" y="50" width="2" height="9" />
          {/* Side domes */}
          <path d="M255 84 C255 75 267 75 267 84 Z" />
          <path d="M293 84 C293 75 305 75 305 84 Z" />
          {/* Main facade */}
          <rect x="252" y="84" width="56" height="36" rx="1" />
          {/* Minarets */}
          <rect x="246" y="68" width="3.5" height="52" />
          <rect x="310.5" y="68" width="3.5" height="52" />
          {/* Arched entrance cutout */}
          <path d="M273 120 L273 98 C273 91 287 91 287 98 L287 120 Z" fill="#FAF9F3" fillOpacity="0.6" />
        </g>

        {/* Prominent India Gate silhouette (matching reference placement) */}
        <g fill="#A8BFB2" fillOpacity="0.78">
          {/* Stepped crown */}
          <rect x="130" y="34" width="36" height="5" rx="0.5" />
          <rect x="124" y="39" width="48" height="6" rx="0.5" />
          <rect x="120" y="45" width="56" height="9" rx="0.5" />
          {/* Main monument body */}
          <rect x="122" y="54" width="52" height="66" />
          {/* Central iconic arch cutout */}
          <path
            d="M137 120 L137 82 C137 68 159 68 159 82 L159 120 Z"
            fill="#FAF9F3"
            fillOpacity="0.88"
          />
          {/* Side relief panels */}
          <rect x="127" y="68" width="5" height="18" rx="1" fill="#FAF9F3" fillOpacity="0.4" />
          <rect x="164" y="68" width="5" height="18" rx="1" fill="#FAF9F3" fillOpacity="0.4" />
        </g>

        {/* Foreground soft green foliage / trees */}
        <g fill="#B9CEBF" fillOpacity="0.72">
          <circle cx="104" cy="112" r="11" />
          <circle cx="116" cy="115" r="9" />
          <circle cx="184" cy="113" r="10" />
          <circle cx="196" cy="116" r="8" />
          <circle cx="236" cy="114" r="9" />
          <circle cx="332" cy="114" r="10" />
          <circle cx="382" cy="113" r="11" />
        </g>

        {/* Subtle ground line */}
        <path
          d="M30 119 L420 119"
          stroke="#B7CBBF"
          strokeWidth="1.5"
          strokeOpacity="0.5"
        />
      </svg>
    </div>
  )
}
