import type { CitySummary } from "@/lib/summary"
import { Card } from "./primitives"
import { Thermometer, Flame, TriangleAlert, Users, Trees } from "lucide-react"

function Stat({
  icon,
  label,
  value,
  hint,
  tone,
  cardStyle,
}: {
  icon: React.ReactNode
  label: string
  value: string
  hint: string
  tone: string
  cardStyle?: string
}) {
  return (
    <Card className={`p-4 transition-all duration-300 ${cardStyle || ""}`}>
      <div className="flex items-center justify-between text-[#6C757D]">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C627A]">{label}</span>
        <span style={{ color: tone }}>{icon}</span>
      </div>
      <div className="mt-2 font-mono text-2xl font-black tabular-nums text-[#3D405B]">{value}</div>
      <p className="mt-1 text-xs text-[#6C757D] text-pretty">{hint}</p>
    </Card>
  )
}

export function StatCards({ summary }: { summary: CitySummary }) {
  const isHighLst = summary.maxLst >= 40

  return (
    <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
      {/* Air Temperature */}
      <Stat
        icon={<Thermometer size={18} />}
        label="Ambient Air Temp"
        value={`${summary.meanAirTemp}°C`}
        hint={`Max: ${summary.maxAirTemp}°C live weather`}
        tone="#84A59D"
        cardStyle="bg-[#84A59D]/10 border-[#84A59D]/30 text-[#3D405B]"
      />

      {/* Surface Temperature (LST) */}
      <Stat
        icon={<Flame size={18} />}
        label="Peak Surface (LST)"
        value={`${summary.maxLst}°C`}
        hint={`Hottest: ${summary.hottestZone.name}`}
        tone="#E07A5F"
        cardStyle={
          isHighLst
            ? "bg-[#E07A5F]/15 border-[#E07A5F]/45 text-[#3D405B] shadow-[0_4px_15px_rgba(224,122,95,0.2)]"
            : "bg-[#F2E9E4] border-[#84A59D]/25 text-[#3D405B]"
        }
      />

      {/* High Risk Zones */}
      <Stat
        icon={<TriangleAlert size={18} />}
        label="High-Risk Hotspots"
        value={`${summary.highRisk}`}
        hint={`of ${summary.totalZones} urban cells`}
        tone="#E07A5F"
        cardStyle={
          summary.highRisk > 0
            ? "bg-[#E07A5F]/10 border-[#E07A5F]/35 text-[#3D405B]"
            : "bg-[#84A59D]/10 border-[#84A59D]/25 text-[#3D405B]"
        }
      />

      {/* People at Risk */}
      <Stat
        icon={<Users size={18} />}
        label="People at High Risk"
        value={summary.populationAtHighRisk.toLocaleString("en-IN")}
        hint="in urban heat islands"
        tone="#3D405B"
        cardStyle="bg-[#F2E9E4]/80 border-[#84A59D]/25 text-[#3D405B]"
      />

      {/* Mean Vegetation */}
      <Stat
        icon={<Trees size={18} />}
        label="Mean Vegetation"
        value={summary.meanNdvi.toFixed(2)}
        hint="NDVI Index (0..1)"
        tone="#84A59D"
        cardStyle="bg-[#84A59D]/15 border-[#84A59D]/35 text-[#3D405B]"
      />
    </div>
  )
}
