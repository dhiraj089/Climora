import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("glass-organic natural-shadow rounded-2xl p-0 transition-all duration-300 hover:scale-[1.005]", className)}>
      {children}
    </div>
  )
}

export function CardHeader({
  title,
  subtitle,
  icon,
  action,
}: {
  title: string
  subtitle?: string
  icon?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[rgba(132,165,157,0.2)] px-5 py-4">
      <div className="flex items-start gap-3">
        {icon ? <div className="mt-0.5 text-[#84A59D]">{icon}</div> : null}
        <div>
          <h3 className="font-serif text-base font-bold leading-tight text-[#3D405B]">{title}</h3>
          {subtitle ? <p className="mt-1 text-xs leading-relaxed text-[#6C757D] text-pretty">{subtitle}</p> : null}
        </div>
      </div>
      {action}
    </div>
  )
}

export function Badge({
  children,
  tone = "default",
  className,
}: {
  children: ReactNode
  tone?: "default" | "high" | "medium" | "low" | "brand"
  className?: string
}) {
  const tones: Record<string, string> = {
    default: "bg-[#F2E9E4] text-[#3D405B] border border-[#84A59D]/20",
    brand: "bg-[#84A59D]/20 text-[#3D405B] border border-[#84A59D]/40 font-bold",
    high: "bg-[#E07A5F]/20 text-[#E07A5F] border border-[#E07A5F]/40 font-bold",
    medium: "bg-[#F4F1DE] text-[#3D405B] border border-[#84A59D]/30",
    low: "bg-[#84A59D]/15 text-[#5C7E75] border border-[#84A59D]/30",
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Horizontal labelled progress bar used for drivers, importances, etc. */
export function MeterRow({
  label,
  value,
  suffix = "%",
  color = "#84A59D",
  sub,
}: {
  label: string
  value: number
  suffix?: string
  color?: string
  sub?: string
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium text-[#3D405B]">{label}</span>
        <span className="font-mono tabular-nums text-[#5C627A] font-semibold">
          {value}
          {suffix}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[#F2E9E4]">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${Math.max(2, Math.min(100, value))}%`, backgroundColor: color }}
        />
      </div>
      {sub ? <p className="text-xs text-[#6C757D]">{sub}</p> : null}
    </div>
  )
}
