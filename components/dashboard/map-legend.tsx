import { lstColor } from "@/lib/summary"

interface MapLegendProps {
  mode?: "lst" | "risk"
}

export function MapLegend({ mode = "lst" }: MapLegendProps) {
  if (mode === "lst") {
    const levels = [
      { color: lstColor(45), label: "> 44°C" },
      { color: lstColor(43), label: "42°C - 44°C" },
      { color: lstColor(41), label: "40°C - 42°C" },
      { color: lstColor(39), label: "38°C - 40°C" },
      { color: lstColor(37), label: "36°C - 38°C" },
      { color: lstColor(35), label: "34°C - 36°C" },
      { color: lstColor(33), label: "32°C - 34°C" },
      { color: lstColor(31), label: "30°C - 32°C" },
      { color: lstColor(29), label: "< 30°C" },
    ]

    return (
      <div className="w-full max-w-[160px] border border-border rounded-lg bg-card overflow-hidden shadow-sm shrink-0">
        <div className="bg-slate-900 dark:bg-slate-950 text-[10px] text-slate-100 font-bold px-3 py-2 uppercase tracking-wider text-center border-b border-border">
          LST (°C)
        </div>
        <div className="flex flex-col py-1 bg-card">
          {levels.map((lvl, idx) => (
            <div key={idx} className="flex items-center gap-2.5 px-3 py-1 text-[11px]">
              <span className="inline-block h-3.5 w-3.5 rounded-sm border border-black/10 shrink-0" style={{ background: lvl.color }} />
              <span className="font-mono text-muted-foreground font-semibold">{lvl.label}</span>
            </div>
          ))}
          <div className="flex items-center gap-2.5 px-3 py-1 text-[11px] border-t border-border/50 mt-1 pt-1.5">
            <span className="inline-block h-3.5 w-3.5 rounded-sm border border-black/10 shrink-0" style={{ background: "oklch(0.45 0.09 240)" }} />
            <span className="text-muted-foreground font-medium">Water body</span>
          </div>
        </div>
      </div>
    )
  }

  // mode === "risk"
  return (
    <div className="w-full max-w-[160px] border border-border rounded-lg bg-card overflow-hidden shadow-sm shrink-0">
      <div className="bg-slate-900 dark:bg-slate-950 text-[10px] text-slate-100 font-bold px-3 py-2 uppercase tracking-wider text-center border-b border-border">
        UTCI Risk
      </div>
      <div className="flex flex-col py-1 bg-card">
        <div className="flex items-center gap-2.5 px-3 py-1 text-[11px]">
          <span className="inline-block h-3.5 w-3.5 rounded-sm border border-black/10 shrink-0 bg-[var(--heat-high)]" />
          <span className="font-semibold text-muted-foreground">High (≥ 38°C)</span>
        </div>
        <div className="flex items-center gap-2.5 px-3 py-1 text-[11px]">
          <span className="inline-block h-3.5 w-3.5 rounded-sm border border-black/10 shrink-0 bg-[var(--heat-medium)]" />
          <span className="font-semibold text-muted-foreground">Medium (32°C - 38°C)</span>
        </div>
        <div className="flex items-center gap-2.5 px-3 py-1 text-[11px]">
          <span className="inline-block h-3.5 w-3.5 rounded-sm border border-black/10 shrink-0 bg-[var(--heat-low)]" />
          <span className="font-semibold text-muted-foreground">Low (&lt; 32°C)</span>
        </div>
        <div className="flex items-center gap-2.5 px-3 py-1 text-[11px] border-t border-border/50 mt-1 pt-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded-sm border border-black/10 shrink-0" style={{ background: "oklch(0.45 0.09 240)" }} />
          <span className="text-muted-foreground font-medium">Water body</span>
        </div>
      </div>
    </div>
  )
}
