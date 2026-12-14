"use client"

import React from "react"

/**
 * Subtle decorative regional architectural/landscape silhouette for the
 * Selected Location card. Adapts to the selected region so Delhi's archway
 * is never reused as if it represents every Indian city.
 */
export function RegionLandmarkArtwork({ regionKey }: { regionKey: string }) {
  if (regionKey === "delhi") {
    return (
      <svg viewBox="0 0 96 68" className="h-[62px] w-[88px] shrink-0" aria-hidden="true">
        <defs>
          <linearGradient id="dlSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F5ECD8" />
            <stop offset="100%" stopColor="#EFE3C8" />
          </linearGradient>
        </defs>
        <rect width="96" height="68" rx="8" fill="url(#dlSky)" opacity="0.55" />
        <rect x="0" y="57" width="96" height="11" rx="2" fill="#84A59D" opacity="0.32" />
        {/* India Gate Arch Silhouette */}
        <rect x="26" y="14" width="44" height="6" rx="1" fill="#C9A27A" />
        <rect x="29" y="20" width="38" height="37" fill="#D5B18B" />
        <path d="M40 57 V36 a8 8 0 0 1 16 0 V57 Z" fill="#FAF9F3" />
        <rect x="24" y="12" width="48" height="3" rx="1" fill="#B88E65" />
        <circle cx="14" cy="49" r="7" fill="#7FA085" opacity="0.55" />
        <circle cx="82" cy="49" r="7" fill="#7FA085" opacity="0.55" />
      </svg>
    )
  }

  if (regionKey === "mumbai") {
    return (
      <svg viewBox="0 0 96 68" className="h-[62px] w-[88px] shrink-0" aria-hidden="true">
        <rect width="96" height="68" rx="8" fill="#EFE8D8" opacity="0.55" />
        {/* Coastal Sea Link & Gateway Silhouette */}
        <rect x="0" y="54" width="96" height="14" rx="2" fill="#4D9DB9" opacity="0.28" />
        <path d="M8 54 L30 22 L52 54" stroke="#B88E65" strokeWidth="1.6" fill="none" />
        <line x1="30" y1="22" x2="30" y2="54" stroke="#A67C52" strokeWidth="2.4" />
        <path d="M60 54 V33 Q72 24 84 33 V54 Z" fill="#CFA982" />
        <path d="M67 54 V41 a5 5 0 0 1 10 0 V54 Z" fill="#FAF9F3" />
      </svg>
    )
  }

  if (regionKey === "himalaya") {
    return (
      <svg viewBox="0 0 96 68" className="h-[62px] w-[88px] shrink-0" aria-hidden="true">
        <rect width="96" height="68" rx="8" fill="#E8EFF2" opacity="0.7" />
        <polygon points="6,58 34,18 62,58" fill="#8A9AA8" opacity="0.7" />
        <polygon points="34,18 25,31 32,29 36,33 43,31" fill="#FFFFFF" opacity="0.92" />
        <polygon points="38,58 66,24 92,58" fill="#6D8090" opacity="0.78" />
        <polygon points="66,24 58,34 65,33 70,36 74,34" fill="#FFFFFF" opacity="0.9" />
        <rect x="0" y="55" width="96" height="13" rx="2" fill="#6F9A7E" opacity="0.35" />
      </svg>
    )
  }

  if (regionKey === "coastal") {
    return (
      <svg viewBox="0 0 96 68" className="h-[62px] w-[88px] shrink-0" aria-hidden="true">
        <rect width="96" height="68" rx="8" fill="#EBF3F4" opacity="0.7" />
        <circle cx="72" cy="20" r="8" fill="#E8B872" opacity="0.55" />
        <path d="M0 48 Q24 42 48 48 T96 48 V68 H0 Z" fill="#4D9DB9" opacity="0.34" />
        <path d="M22 52 Q26 34 30 22" stroke="#8C6D4F" strokeWidth="2.4" fill="none" />
        <path d="M30 22 Q18 18 14 26 M30 22 Q24 12 36 14 M30 22 Q42 18 44 27" stroke="#52745D" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </svg>
    )
  }

  if (regionKey === "rajasthan") {
    return (
      <svg viewBox="0 0 96 68" className="h-[62px] w-[88px] shrink-0" aria-hidden="true">
        <rect width="96" height="68" rx="8" fill="#F7E8D8" opacity="0.65" />
        <path d="M0 56 Q30 44 60 54 T96 52 V68 H0 Z" fill="#D9A06B" opacity="0.4" />
        {/* Palace Facade */}
        <rect x="24" y="24" width="48" height="32" rx="2" fill="#D58A6A" opacity="0.82" />
        <path d="M34 24 Q48 10 62 24 Z" fill="#C97657" />
        <rect x="31" y="32" width="7" height="9" rx="3.5" fill="#FAF9F3" />
        <rect x="44.5" y="32" width="7" height="9" rx="3.5" fill="#FAF9F3" />
        <rect x="58" y="32" width="7" height="9" rx="3.5" fill="#FAF9F3" />
      </svg>
    )
  }

  if (regionKey === "bengaluru" || regionKey === "hyderabad" || regionKey === "kolkata") {
    return (
      <svg viewBox="0 0 96 68" className="h-[62px] w-[88px] shrink-0" aria-hidden="true">
        <rect width="96" height="68" rx="8" fill="#EEF2EA" opacity="0.7" />
        <rect x="0" y="55" width="96" height="13" rx="2" fill="#52745D" opacity="0.3" />
        <rect x="20" y="34" width="56" height="22" rx="2" fill="#C6A684" opacity="0.85" />
        <path d="M34 34 Q48 12 62 34 Z" fill="#B59370" />
        <line x1="48" y1="14" x2="48" y2="20" stroke="#9B7A57" strokeWidth="2" />
        <circle cx="14" cy="48" r="7" fill="#6E997B" opacity="0.6" />
        <circle cx="82" cy="48" r="7" fill="#6E997B" opacity="0.6" />
      </svg>
    )
  }

  // Generic Indian urban skyline & green belt
  return (
    <svg viewBox="0 0 96 68" className="h-[62px] w-[88px] shrink-0" aria-hidden="true">
      <rect width="96" height="68" rx="8" fill="#F1EDE1" opacity="0.65" />
      <rect x="14" y="30" width="14" height="26" rx="1.5" fill="#B4B8C5" opacity="0.7" />
      <rect x="32" y="20" width="18" height="36" rx="1.5" fill="#9CA3B5" opacity="0.75" />
      <rect x="54" y="26" width="15" height="30" rx="1.5" fill="#B4B8C5" opacity="0.72" />
      <rect x="72" y="36" width="12" height="20" rx="1.5" fill="#C5C8D2" opacity="0.7" />
      <rect x="0" y="55" width="96" height="13" rx="2" fill="#7EA089" opacity="0.35" />
    </svg>
  )
}
