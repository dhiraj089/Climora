"use client"

import React from "react"

/**
 * Subtle editorial watercolor-style Indian waterfront cityscape illustration
 * for the right side of the Historical Climate Timeline header.
 *
 * Visual elements inspired by the approved reference:
 *  - Gateway of India sandstone monument along the waterfront promenade
 *  - Distant low-contrast Mumbai skyline fading gently into #F3F1E7 on the left
 *  - Soft Arabian Sea pale-blue water & quiet reflections
 *  - Restrained coastal greenery / trees framing the far right
 */
export function HistoricalWaterfrontSkyline({ className = "" }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none select-none overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 460 128"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full object-contain object-right-bottom"
        preserveAspectRatio="xMaxYMax meet"
      >
        <defs>
          {/* Seamless left fade into #F3F1E7 warm cream background */}
          <linearGradient id="histSkylineFadeLeft" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#F3F1E7" stopOpacity="1" />
            <stop offset="22%" stopColor="#F3F1E7" stopOpacity="0.65" />
            <stop offset="48%" stopColor="#F3F1E7" stopOpacity="0" />
            <stop offset="100%" stopColor="#F3F1E7" stopOpacity="0" />
          </linearGradient>

          {/* Soft sky atmospheric wash */}
          <linearGradient id="histSkyWash" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F3F1E7" stopOpacity="0" />
            <stop offset="68%" stopColor="#EBE8DC" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#E4E7E4" stopOpacity="0.65" />
          </linearGradient>

          {/* Waterfront calm pale blue water */}
          <linearGradient id="histWaterGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#C8D9E2" stopOpacity="0.72" />
            <stop offset="55%" stopColor="#D7E4EA" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#F3F1E7" stopOpacity="0.95" />
          </linearGradient>

          {/* Sandstone Gateway of India fill */}
          <linearGradient id="histGatewayStone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D7BE94" />
            <stop offset="60%" stopColor="#CAAE81" />
            <stop offset="100%" stopColor="#BC9E6F" />
          </linearGradient>

          {/* Sandstone deeper shadow */}
          <linearGradient id="histGatewayShadow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#B89B6E" />
            <stop offset="100%" stopColor="#9E8258" />
          </linearGradient>

          {/* Soft foliage */}
          <linearGradient id="histFoliage" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#99AE7F" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#7C9467" stopOpacity="0.88" />
          </linearGradient>
        </defs>

        {/* Soft atmospheric backdrop wash */}
        <rect x="0" y="0" width="460" height="106" fill="url(#histSkyWash)" />

        {/* Far distant Mumbai skyline towers (very soft warm gray-blue) */}
        <g fill="#D0D3D2" fillOpacity="0.62">
          <rect x="44" y="64" width="10" height="42" rx="1" />
          <rect x="57" y="54" width="12" height="52" rx="1" />
          <rect x="72" y="68" width="9" height="38" rx="1" />
          <rect x="84" y="48" width="14" height="58" rx="1" />
          <rect x="101" y="58" width="11" height="48" rx="1" />
          <rect x="115" y="42" width="13" height="64" rx="1" />
          <rect x="131" y="62" width="10" height="44" rx="1" />
          <rect x="144" y="34" width="15" height="72" rx="1" />
          <rect x="162" y="52" width="12" height="54" rx="1" />
          <rect x="177" y="44" width="14" height="62" rx="1" />
          <rect x="194" y="28" width="13" height="78" rx="1" />
          <rect x="210" y="50" width="11" height="56" rx="1" />
          <rect x="224" y="38" width="16" height="68" rx="1" />
          <rect x="243" y="56" width="11" height="50" rx="1" />
          <rect x="257" y="46" width="12" height="60" rx="1" />
          {/* Right distant heritage facade silhouette */}
          <rect x="378" y="62" width="18" height="44" rx="1" />
          <rect x="399" y="50" width="14" height="56" rx="1" />
          <rect x="416" y="66" width="16" height="40" rx="1" />
        </g>

        {/* Mid-ground architectural towers with subtle window lines */}
        <g fill="#C2C7C8" fillOpacity="0.68">
          <rect x="128" y="60" width="15" height="46" rx="1" />
          <rect x="152" y="46" width="17" height="60" rx="1" />
          <rect x="184" y="52" width="14" height="54" rx="1" />
          <rect x="206" y="40" width="18" height="66" rx="1" />
          <rect x="234" y="58" width="15" height="48" rx="1" />
          <rect x="262" y="54" width="16" height="52" rx="1" />
        </g>

        {/* Subtle window bands on skyline */}
        <g fill="#F3F1E7" fillOpacity="0.45">
          <rect x="155" y="52" width="11" height="2" />
          <rect x="155" y="58" width="11" height="2" />
          <rect x="155" y="64" width="11" height="2" />
          <rect x="209" y="46" width="12" height="2" />
          <rect x="209" y="52" width="12" height="2" />
          <rect x="209" y="58" width="12" height="2" />
          <rect x="209" y="64" width="12" height="2" />
        </g>

        {/* Soft distant hill / headland behind right waterfront */}
        <path
          d="M220 106 Q300 84 375 94 T460 88 L460 106 Z"
          fill="#C5D1C2"
          fillOpacity="0.55"
        />

        {/* Soft trees flanking Gateway of India (left & right) */}
        <g fill="url(#histFoliage)">
          <circle cx="272" cy="96" r="10" fillOpacity="0.65" />
          <circle cx="283" cy="99" r="8" fillOpacity="0.6" />
          <circle cx="389" cy="95" r="12" />
          <circle cx="404" cy="90" r="15" />
          <circle cx="422" cy="94" r="14" />
          <circle cx="439" cy="87" r="18" />
          <circle cx="454" cy="95" r="14" />
        </g>

        {/* Iconic Gateway of India — warm sandstone focal landmark */}
        <g opacity="0.92">
          {/* Four corner turrets & domed chhatris */}
          {/* Outer left turret */}
          <rect x="287" y="40" width="9" height="66" fill="url(#histGatewayShadow)" />
          <path d="M286 40 Q291.5 31 297 40 Z" fill="#C9AB7E" />
          <rect x="291" y="29" width="1.2" height="5" fill="#B19366" />
          {/* Inner left turret */}
          <rect x="307" y="32" width="10" height="74" fill="url(#histGatewayStone)" />
          <path d="M306 32 Q312 22 318 32 Z" fill="#D5BA8D" />
          <rect x="311.4" y="20" width="1.2" height="5" fill="#B19366" />
          {/* Inner right turret */}
          <rect x="357" y="32" width="10" height="74" fill="url(#histGatewayStone)" />
          <path d="M356 32 Q362 22 368 32 Z" fill="#D5BA8D" />
          <rect x="361.4" y="20" width="1.2" height="5" fill="#B19366" />
          {/* Outer right turret */}
          <rect x="378" y="40" width="9" height="66" fill="url(#histGatewayShadow)" />
          <path d="M377 40 Q382.5 31 388 40 Z" fill="#C9AB7E" />
          <rect x="382" y="29" width="1.2" height="5" fill="#B19366" />

          {/* Main upper sandstone attic & cornice */}
          <rect x="294" y="45" width="86" height="61" fill="url(#histGatewayStone)" />
          <rect x="312" y="38" width="50" height="9" fill="#D5BB8F" />
          <rect x="285" y="44" width="104" height="3.5" rx="1" fill="#B79A6D" />
          <rect x="294" y="54" width="86" height="2.5" fill="#B79A6D" fillOpacity="0.65" />

          {/* Decorative stone jali / upper relief arches */}
          <g fill="#A88A5E" fillOpacity="0.55">
            <rect x="322" y="47" width="6" height="6" rx="3" />
            <rect x="334" y="47" width="6" height="6" rx="3" />
            <rect x="346" y="47" width="6" height="6" rx="3" />
            <rect x="299" y="60" width="7" height="12" rx="3.5" />
            <rect x="368" y="60" width="7" height="12" rx="3.5" />
          </g>

          {/* Grand Central Indo-Saracenic Pointed Archway */}
          <path
            d="M321 106 L321 76 Q321 63 337 59 Q353 63 353 76 L353 106 Z"
            fill="#F1EFE6"
          />
          {/* Inner depth shadow of the grand arch */}
          <path
            d="M324 106 L324 77 Q324 66 337 62.5 Q350 66 350 77 L350 106 Z"
            fill="#E3E6E3"
            fillOpacity="0.7"
          />

          {/* Side smaller arches */}
          <path
            d="M298 106 L298 85 Q298 79 303.5 78 Q309 79 309 85 L309 106 Z"
            fill="#E6E4DA"
            fillOpacity="0.88"
          />
          <path
            d="M365 106 L365 85 Q365 79 370.5 78 Q376 79 376 85 L376 106 Z"
            fill="#E6E4DA"
            fillOpacity="0.88"
          />

          {/* Promenade seawall base */}
          <rect x="258" y="103" width="202" height="4" fill="#BFA883" fillOpacity="0.7" />
        </g>

        {/* Calm Arabian Sea waterfront & subtle reflections */}
        <rect x="20" y="106" width="440" height="22" fill="url(#histWaterGrad)" />
        {/* Soft horizontal water ripples */}
        <g stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1" strokeLinecap="round">
          <line x1="150" y1="112" x2="220" y2="112" />
          <line x1="286" y1="111" x2="385" y2="111" />
          <line x1="305" y1="116" x2="365" y2="116" />
          <line x1="210" y1="119" x2="275" y2="119" />
          <line x1="395" y1="114" x2="445" y2="114" />
        </g>
        {/* Very subtle sandstone reflection shimmer on water */}
        <rect x="294" y="107" width="84" height="10" fill="#C9AE80" fillOpacity="0.18" />

        {/* Left-edge seamless cream vignette */}
        <rect x="0" y="0" width="210" height="128" fill="url(#histSkylineFadeLeft)" />
      </svg>
    </div>
  )
}
