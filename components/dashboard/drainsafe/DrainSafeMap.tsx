"use client"

import dynamic from "next/dynamic"
import type { DrainSafeMapProps } from "./DrainSafeMapImpl"

export const DrainSafeMap = dynamic<DrainSafeMapProps>(
  () => import("./DrainSafeMapImpl").then((m) => m.DrainSafeMapImpl),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[210px] md:h-[460px] lg:h-[490px] rounded-2xl border border-[#E2DFD3] bg-[#E5EEDB]/40 flex flex-col items-center justify-center gap-2">
        <div className="h-8 w-8 rounded-full border-3 border-[#4D7546] border-t-transparent animate-spin" />
        <span className="text-xs font-medium text-[#5C627A]">Loading 3D Terrain & Hydrological Map…</span>
      </div>
    ),
  }
)
