"use client"

import React from "react"
import { CLIMORA_ASSETS, CLIMORA_BRAND } from "@/lib/branding"

export type ClimoraLogoVariant = "full" | "wordmark" | "horizontal" | "emblem" | "emblem-ivory"
export type ClimoraLogoSurface = "light" | "dark"

interface ClimoraLogoProps {
  variant?: ClimoraLogoVariant
  surface?: ClimoraLogoSurface
  className?: string
  alt?: string
  draggable?: boolean
}

const ASSET_MAP: Record<ClimoraLogoVariant, Record<ClimoraLogoSurface, string>> = {
  full: {
    light: CLIMORA_ASSETS.full.light,
    dark: CLIMORA_ASSETS.full.dark,
  },
  wordmark: {
    light: CLIMORA_ASSETS.wordmark.light,
    dark: CLIMORA_ASSETS.wordmark.dark,
  },
  horizontal: {
    light: CLIMORA_ASSETS.horizontal.light,
    dark: CLIMORA_ASSETS.horizontal.dark,
  },
  emblem: {
    light: CLIMORA_ASSETS.emblem.transparent,
    dark: CLIMORA_ASSETS.emblem.transparent,
  },
  "emblem-ivory": {
    light: CLIMORA_ASSETS.emblem.ivory,
    dark: CLIMORA_ASSETS.emblem.ivory,
  },
}

const DEFAULT_ALT: Record<ClimoraLogoVariant, string> = {
  full: CLIMORA_BRAND.fullTitle,
  wordmark: CLIMORA_BRAND.name,
  horizontal: CLIMORA_BRAND.name,
  emblem: `${CLIMORA_BRAND.name} emblem`,
  "emblem-ivory": `${CLIMORA_BRAND.name} emblem`,
}

export function ClimoraLogo({
  variant = "horizontal",
  surface = "light",
  className = "h-9 w-auto",
  alt,
  draggable = false,
}: ClimoraLogoProps) {
  const src = ASSET_MAP[variant][surface]

  return (
    <img
      src={src}
      alt={alt ?? DEFAULT_ALT[variant]}
      draggable={draggable}
      decoding="async"
      className={`object-contain select-none shrink-0 ${className}`}
    />
  )
}
