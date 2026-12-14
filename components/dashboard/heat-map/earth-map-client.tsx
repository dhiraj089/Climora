"use client"

import dynamic from "next/dynamic"

export const EarthIntelligenceMapClient = dynamic(
  () => import("./earth-intelligence-map").then((m) => m.EarthIntelligenceMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[540px] sm:h-[620px] lg:h-[750px] rounded-[16px] border border-[#D7D2C3] bg-[#0F2438] flex flex-col items-center justify-center gap-3 text-[#FAF9F3]">
        <div className="h-9 w-9 rounded-full border-3 border-[#E47734] border-t-transparent animate-spin" />
        <div className="text-xs font-medium tracking-wide text-[#FAF9F3]/85">
          Initializing interactive Earth satellite canvas…
        </div>
      </div>
    ),
  }
)
