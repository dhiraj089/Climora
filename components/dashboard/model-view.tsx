import { MODEL_METRICS, RF_FEATURE_IMPORTANCE, PINN_TRAINING } from "@/lib/model-metrics"
import { Card, CardHeader, MeterRow, Badge } from "./primitives"
import { Cpu, Sigma, GitCompareArrows } from "lucide-react"

export function ModelView() {
  const rf = MODEL_METRICS[0]
  const pinn = MODEL_METRICS[1]

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="lg:col-span-2">
        <CardHeader
          icon={<GitCompareArrows size={16} />}
          title="Model validation — Random Forest vs Physics-Informed NN"
          subtitle="Held-out test metrics. The PINN embeds the Urban Energy Balance (Q* = QH + QE + ΔQS) in its loss."
        />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          {MODEL_METRICS.map((m, i) => (
            <div
              key={m.name}
              className="rounded-lg border p-4"
              style={i === 1 ? { borderColor: "var(--brand)" } : { borderColor: "var(--border)" }}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">{m.name}</span>
                {i === 1 ? <Badge tone="brand">Primary</Badge> : <Badge>Baseline</Badge>}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                <Metric label="RMSE" value={`${m.rmse}°C`} />
                <Metric label="MAE" value={`${m.mae}°C`} />
                <Metric label="R²" value={m.r2.toFixed(2)} />
                <Metric label="Energy residual" value={`${m.physicsResidual} W/m²`} />
              </dl>
            </div>
          ))}
        </div>
        <div className="border-t border-border px-5 py-4 text-sm leading-relaxed text-muted-foreground text-pretty">
          The PINN cuts RMSE by{" "}
          <span className="font-medium text-foreground">
            {(((rf.rmse - pinn.rmse) / rf.rmse) * 100).toFixed(0)}%
          </span>{" "}
          and reduces the energy-balance residual{" "}
          <span className="font-medium text-foreground">
            {(rf.physicsResidual / pinn.physicsResidual).toFixed(1)}×
          </span>
          , so its predictions are not just accurate but physically consistent — critical when extrapolating to
          un-instrumented blocks or new cities.
        </div>
      </Card>

      <Card>
        <CardHeader
          icon={<Cpu size={16} />}
          title="Random Forest feature importance"
          subtitle="Gini importance — sanity-checks the SHAP driver attributions"
        />
        <div className="space-y-4 p-5">
          {RF_FEATURE_IMPORTANCE.map((f) => (
            <MeterRow
              key={f.feature}
              label={f.feature}
              value={Math.round(f.importance * 100)}
              color="var(--brand)"
            />
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader
          icon={<Sigma size={16} />}
          title="PINN training convergence"
          subtitle="Data loss and physics (energy-balance) loss over epochs"
        />
        <div className="p-5">
          <TrainingChart />
          <div className="mt-4 flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-3 rounded-sm bg-brand" /> Data loss
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-3 rounded-sm bg-[var(--heat-medium)]" /> Physics loss
            </span>
          </div>
        </div>
      </Card>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-muted/50 px-3 py-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums">{value}</div>
    </div>
  )
}

function TrainingChart() {
  const w = 320
  const h = 140
  const pad = 4
  const maxLoss = 4
  const maxEpoch = 100
  const px = (e: number) => pad + (e / maxEpoch) * (w - pad * 2)
  const py = (l: number) => pad + (1 - l / maxLoss) * (h - pad * 2)
  const line = (key: "dataLoss" | "physicsLoss") =>
    PINN_TRAINING.map((p, i) => `${i === 0 ? "M" : "L"} ${px(p.epoch).toFixed(1)} ${py(p[key]).toFixed(1)}`).join(" ")

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="PINN training loss curves">
      {[0, 1, 2, 3, 4].map((l) => (
        <line key={l} x1={pad} y1={py(l)} x2={w - pad} y2={py(l)} stroke="var(--border)" strokeWidth={0.5} />
      ))}
      <path d={line("dataLoss")} fill="none" stroke="var(--brand)" strokeWidth={2} />
      <path d={line("physicsLoss")} fill="none" stroke="var(--heat-medium)" strokeWidth={2} />
    </svg>
  )
}
