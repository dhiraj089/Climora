"use client"

import { useEffect, useState } from "react"

/**
 * SSR-safe media query hook to avoid mounting hidden mobile and desktop
 * components (charts, Leaflet maps, data engines) simultaneously.
 *
 * Returns `null` during SSR and initial hydration frame so server/client
 * markup matches cleanly, then resolves to `true` (desktop >= 768px) or `false` (mobile).
 */
export function useIsDesktop(breakpointPx = 768): boolean | null {
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null)

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      setIsDesktop(true)
      return
    }
    const query = window.matchMedia(`(min-width: ${breakpointPx}px)`)
    const update = () => setIsDesktop(query.matches)
    update()

    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", update)
      return () => query.removeEventListener("change", update)
    }
    query.addListener(update)
    return () => query.removeListener(update)
  }, [breakpointPx])

  return isDesktop
}
