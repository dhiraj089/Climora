export const CLIMORA_BRAND = {
  name: "Climora",
  wordmark: "C L I M O R A",
  slogan: "Your climate. Understood.",
  descriptor: "WEATHER · ENVIRONMENT · INTELLIGENCE",
  fullTitle: "Climora — Weather & Environmental Intelligence Platform",
  browserTitle: "Climora | Weather & Environmental Intelligence",
  developer: "Dhiraj Jadhav",
  developerUrl: "https://dhirajjadhavportfolio.vercel.app/",
  assistantName: "Climora Assistant",
  description:
    "Climora helps you understand weather, environmental conditions and historical climate patterns to plan everyday life and make informed environmental decisions.",
  introDescription:
    "Understand your environment and plan your day with weather forecasts, climate insights, air quality monitoring and environmental intelligence across India.",
  introCta: "Explore Climora Platform",
  previouslyKnownAs: "Heat Shield",
} as const

export const CLIMORA_ASSETS = {
  master: "/branding/climora/climora-master.png",
  full: {
    light: "/branding/climora/climora-full-logo.png",
    dark: "/branding/climora/climora-dark-background-logo.png",
  },
  lightBackground: "/branding/climora/climora-light-background-logo.png",
  darkBackground: "/branding/climora/climora-dark-background-logo.png",
  emblem: {
    ivory: "/branding/climora/climora-emblem.png",
    transparent: "/branding/climora/climora-emblem-transparent.png",
  },
  horizontal: {
    light: "/branding/climora/climora-horizontal-logo.png",
    dark: "/branding/climora/climora-horizontal-dark.png",
  },
  wordmark: {
    light: "/branding/climora/climora-wordmark.png",
    dark: "/branding/climora/climora-wordmark-dark.png",
  },
  icons: {
    favicon: "/branding/climora/climora-favicon.ico",
    icon16: "/branding/climora/climora-icon-16.png",
    icon32: "/branding/climora/climora-icon-32.png",
    icon48: "/branding/climora/climora-icon-48.png",
    icon192: "/branding/climora/climora-icon-192.png",
    icon512: "/branding/climora/climora-icon-512.png",
    maskable192: "/branding/climora/climora-icon-maskable-192.png",
    maskable512: "/branding/climora/climora-icon-maskable-512.png",
    appleTouchIcon: "/branding/climora/climora-apple-touch-icon.png",
    ogImage: "/branding/climora/climora-og-image.png",
  },
} as const

export function getClimoraPageTitle(pageTitle?: string): string {
  if (!pageTitle) return CLIMORA_BRAND.browserTitle
  return `${pageTitle} | ${CLIMORA_BRAND.name}`
}
