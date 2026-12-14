"use client"

import dynamic from "next/dynamic"
import type { RainFlowMapProps } from "./RainFlowMapImpl"

const RainFlowMapDynamic = dynamic(
  () => import("./RainFlowMapImpl").then((m) => m.RainFlowMapImpl),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[480px] w-full items-center justify-center rounded-xl border border-[#84A59D]/25 bg-[#F2E9E4]/50">
        <div className="flex flex-col items-center gap-2.5">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#3B82F6] border-t-transparent" />
          <span className="text-xs font-medium text-[#5C627A]">
            Loading India Rainfall Map…
          </span>
        </div>
      </div>
    ),
  }
)

export function RainFlowMap(props: RainFlowMapProps) {
  return <RainFlowMapDynamic {...props} />
}
