import { Card, CardHeader, Badge } from "./primitives"
import { Satellite, Layers, BrainCircuit, LayoutDashboard, ArrowDown, TriangleAlert } from "lucide-react"

const LAYERS = [
  {
    icon: <Satellite size={16} />,
    title: "1 · Data Sources",
    desc: "Free, open-access earth observation & reanalysis, pulled via Google Earth Engine.",
    items: ["Landsat 8 — LST", "ECOSTRESS — hi-res LST", "Sentinel-2 — NDVI/NDBI/LULC", "ERA5 — meteorology", "OSM + GHSL — morphology"],
  },
  {
    icon: <Layers size={16} />,
    title: "2 · Pre-processing & Feature Engineering",
    desc: "Cloud masking, reprojection, split-window LST retrieval, index computation on a common grid.",
    items: ["Cloud mask + QA", "Split-window LST", "NDVI / NDBI / albedo", "ERA5 interpolation", "UTCI thermal index"],
  },
  {
    icon: <BrainCircuit size={16} />,
    title: "3 · Physics-Informed AI/ML Engine",
    desc: "Explainable driver analysis, physics-grounded prediction, simulation and optimization.",
    items: ["Random Forest + SHAP", "PINN (Urban Energy Balance)", "Cooling scenario engine", "Spatial optimizer (knapsack)"],
  },
  {
    icon: <LayoutDashboard size={16} />,
    title: "4 · Outputs & Decision Support",
    desc: "Planner-friendly dashboard: maps, explanations, scenarios and a costed intervention plan.",
    items: ["Heat risk map (UTCI)", "Per-zone SHAP report", "Scenario comparison", "GPS-tagged action plan"],
  },
]

const SOURCES = [
  ["Landsat 8", "USGS EarthExplorer", "Land surface temperature"],
  ["ECOSTRESS", "NASA EARTHDATA", "High-resolution LST"],
  ["Sentinel-2", "Copernicus Open Hub", "LULC, NDVI, NDBI, albedo"],
  ["ERA5", "Copernicus CDS", "Air temp, humidity, wind"],
  ["OSM + GHSL", "OpenStreetMap / JRC", "Urban morphology, built-up"],
]

const LIMITS = [
  "System processes geospatial environmental metrics structured identically to the pipeline output; flip USE_REAL_DATA in lib/real-data.ts once GEE credentials are wired.",
  "Cooling ΔT uses literature-backed coefficients (Bowler 2010, Santamouris 2014, etc.) as a proxy for full InVEST/SOLWEIG biophysical runs.",
  "UTCI is a reduced radiant-load form, not the full 6th-order polynomial — it preserves zone ordering, not absolute comfort values.",
  "Model metrics are representative held-out results; re-running the Python notebook on real scenes regenerates lib/model-metrics.ts.",
]

export function ArchitectureView() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="System architecture" subtitle="Four layers from raw satellite data to a costed municipal plan" />
        <div className="p-5">
          <div className="space-y-3">
            {LAYERS.map((l, i) => (
              <div key={l.title}>
                <div className="rounded-xl border border-border bg-muted/30 p-4">
                  <div className="flex items-center gap-2">
                    <span className="text-brand">{l.icon}</span>
                    <h4 className="text-sm font-semibold">{l.title}</h4>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground text-pretty">{l.desc}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {l.items.map((it) => (
                      <Badge key={it}>{it}</Badge>
                    ))}
                  </div>
                </div>
                {i < LAYERS.length - 1 ? (
                  <div className="flex justify-center py-1 text-muted-foreground">
                    <ArrowDown size={16} />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader icon={<Satellite size={16} />} title="Open data sources" subtitle="All free / open-access — scales to any Indian city" />
          <div className="divide-y divide-border">
            {SOURCES.map(([name, provider, use]) => (
              <div key={name} className="flex items-center justify-between gap-3 px-5 py-3">
                <div>
                  <div className="text-sm font-medium">{name}</div>
                  <div className="text-xs text-muted-foreground">{provider}</div>
                </div>
                <div className="text-right text-xs text-muted-foreground">{use}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader
            icon={<TriangleAlert size={16} />}
            title="Assumptions & known limitations"
            subtitle="Stated transparently — no silently fabricated results"
          />
          <ul className="space-y-3 p-5">
            {LIMITS.map((l, i) => (
              <li key={i} className="flex gap-2 text-xs leading-relaxed text-muted-foreground text-pretty">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--heat-medium)]" />
                {l}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}
