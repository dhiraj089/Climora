"use client"

import dynamic from "next/dynamic"

export const GeographicMap = dynamic(
  () => import("./geographic-map-impl").then((mod) => mod.GeographicMapImpl),
  { 
    ssr: false,
    loading: () => (
      <div className="w-full h-[500px] sm:h-[600px] rounded-xl border border-border shadow-sm flex items-center justify-center bg-muted/20">
        <div className="animate-spin h-8 w-8 border-4 border-brand border-t-transparent rounded-full" />
      </div>
    )
  }
)
