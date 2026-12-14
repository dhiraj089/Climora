"use client"

import dynamic from "next/dynamic"
import type { RiskHorizonMapProps } from "./RiskHorizonMapImpl"

export const RiskHorizonMap = dynamic<RiskHorizonMapProps>(
  () => import("./RiskHorizonMapImpl").then((m) => m.RiskHorizonMapImpl),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[275px] md:h-[430px] lg:h-[465px] w-full items-center justify-center rounded-2xl border border-[#D8D6C8] bg-[#142C42] text-xs font-medium text-[#E8F1F5]">
        <div className="flex items-center gap-2.5">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#84A59D] border-t-transparent" />
          <span>Loading satellite environmental risk map…</span>
        </div>
      </div>
    ),
  }
)
