# Heat Shield India — Geospatial Data & Spatial Grid Architecture (`docs/GEOSPATIAL_DATA.md`)

**Phase 4 — Satellite & Geospatial Data Foundation**  
Developer: Dhiraj Jadhav

---

## 1. Coverage Hierarchy & Boundary Ethics

Heat Shield India distinguishes five spatial coverage levels:

| Coverage Level | Typical Spatial Scale | Current Implementation |
| --- | --- | --- |
| `NATIONAL` | Coarse grids (1 km–5 km) / 20-city summary | 20-city synthetic monthly registry + India-wide Open-Meteo geocoding |
| `STATE` | State-filtered city aggregates | Supported via `?state=` filter in `/api/geospatial/satellite` |
| `CITY` | 250 m to 1 km analysis grids / city-center study-area buffers | 20 circular 15 km study-area buffers (`data/satellite/processed/city_study_area_buffers.geojson`) |
| `LOCALITY` | 10 m–30 m authentic satellite products | Awaits authentic Sentinel-2 / Landsat / WorldCover raster ingestion |
| `SPATIAL_GRID` | Regular indexed analysis cells | Thane 1 km pilot grid template (`data/satellite/processed/thane_pilot_grid_1km.geojson`) |

> **Boundary Integrity Rule:** Circular study-area buffers are explicitly tagged `boundary_type: "STUDY_AREA_BUFFER"` and `is_official_municipal_boundary: false`. They are **never** represented as official municipal or ward boundaries.

---

## 2. Terrain, Land Cover, Built-Up & Population Datasets

| Variable | Dataset ID | Version / Epoch | Reference Year | Native Resolution | Units | License | Known Limitations |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Elevation | `USGS/SRTMGL1_003` | SRTM v3 | **2000 (Static)** | 30 m | m | USGS Public Domain | Radar DSM includes building/canopy heights; does not reflect post-2000 earthworks or stormwater drains. |
| Terrain Slope | `USGS/SRTMGL1_003` (derived) | `ee.Terrain.slope` | **2000 (Static)** | 30 m | degrees | USGS Public Domain | Slope alone cannot predict urban waterlogging without drainage network capacity data. |
| Land Cover | `ESA/WorldCover/v200` | v200 | **2021 (Reference)** | 10 m | Categorical classes (10–100) | CC BY 4.0 | Static 2021 map; does not reflect land-use change after 2021. |
| Built-Up Surface | `JRC/GHSL/P2023A/GHS_BUILT_S` | P2023A | **2020 observed / 2025–2030 projected** | 100 m | m² / cell | CC BY 4.0 | Does not directly measure building height, roof material, or cooling capacity. |
| Population Exposure Input | `JRC/GHSL/P2023A/GHS_POP` | P2023A | **2020 census-based / 2025–2030 projected** | 100 m | residential persons / cell | CC BY 4.0 | Residential disaggregation only (not real-time daytime commuter counts); must **not** be used alone to claim exact people at risk. |

> **Static / Reference-Year Rule:** Static and reference-year datasets are explicitly flagged `isStaticOrReferenceYear: true` and are never presented as live or current conditions. Missing values are returned as `null` with `UNAVAILABLE` classification—never fabricated.

---

## 3. Spatial Grid Architecture

Every spatial grid cell schema supports:

- `gridId`, `geometry` (GeoJSON Polygon), `latitude`, `longitude`
- `cityId`, `state`, `coverageLevel`, `boundaryType`, `resolutionMeters`
- `observationPeriod`
- `lstDayC`, `lstNightC`, `ndvi`, `ndbi`, `ndwi`
- `elevationMeters`, `slopeDegrees`, `landCoverClass`, `populationEstimate`
- `dataClassification`, `qualityFlags`, `sourceMetadata`

### Thane 1 km Pilot Grid
- Location: `data/satellite/processed/thane_pilot_grid_1km.geojson` (100 cells covering a 10 km × 10 km study window centered on Thane `19.2183°N, 72.9781°E`).
- All environmental fields are currently `null` with `data_classification: "UNAVAILABLE"` because authentic satellite rasters have not yet been ingested.
- City-level `SYNTHETIC` values from `Weather Data.csv` are **never** subdivided into grid cells.

---

## 4. Storage Separation Architecture

All raw and processed geospatial data lives outside `public/` and large rasters/archives (`*.tif`, `*.parquet`, `data/satellite/raw/`) are excluded from Git via `.gitignore`:

- `data/satellite/synthetic/` — Extracted synthetic monthly index CSV (`SYNTHETIC`).
- `data/satellite/authentic/` — Authentic Earth Engine ingestion outputs (`SATELLITE_DERIVED`, when configured).
- `data/satellite/processed/` — Small GeoJSON study-area buffers and pilot grid specifications.
- `data/satellite/models/` — Phase 5 leakage-free ML feature join schema (`ml_feature_schema.json`).
- `data/satellite/metadata/` — Official dataset catalog (`dataset_catalog.json`) and validation report (`validation_report.json`).

---

## 5. Future Analytical & Intervention Planning Interfaces

`GET /api/geospatial/layers?cityId=thane` returns both the terrain/land-cover/population layer descriptors and the `interventionPlanning` capability contract preparing future Phase 6+ workflows (urban heat hotspots, green infrastructure, vegetation analysis, tree-planting suitability, cool roof assessment, water-sensitive urban planning, cooling scenarios, flood susceptibility, and population exposure) without fabricating cooling benefits, tree counts, flood probabilities, or intervention costs.
