# Heat Shield India — Remote Sensing Processing Pipeline (`docs/REMOTE_SENSING_PIPELINE.md`)

**Phase 4 — Satellite & Geospatial Data Foundation**  
Developer: Dhiraj Jadhav

---

## 1. Pipeline Components

| Script | Dependencies | Purpose |
| --- | --- | --- |
| `pipeline/satellite_config.py` | Python stdlib | Central catalog of 10 official Earth Engine datasets, band definitions, scaling formulas, quality masks, and study-area buffer parameters. |
| `pipeline/satellite_data_pipeline.py` | Python stdlib | Local read-only validation of `Weather Data/Weather Data.csv`, generation of `data/satellite/` separated storage, validation report, study-area buffer GeoJSONs, Thane 1 km pilot grid template, and Phase 5 ML feature join contract. |
| `pipeline/gee_satellite_ingestion.py` | Optional `earthengine-api` | Controlled monthly satellite ingestion (2021–2025 historical + 2026+ incremental) with cloud/QA masking, reflectance scaling, LST conversion, spectral index calculation, and graceful `SATELLITE_PROVIDER_NOT_CONFIGURED` fallback. |

---

## 2. Quality Masking & Preprocessing Steps

1. **Landsat 8/9 Collection 2 Level 2 (`LANDSAT/LC08/C02/T1_L2`, `LANDSAT/LC09/C02/T1_L2`):**
   - Filter by study-area geometry, date range, `CLOUD_COVER < max_cloud_pct`, and presence of `ST_B10` (separating ST-valid scenes from SR-only scenes).
   - Mask `QA_PIXEL` bits 0 (Fill), 1 (Dilated Cloud), 2 (Cirrus), 3 (Cloud), 4 (Cloud Shadow), 5 (Snow) and require `QA_RADSAT == 0`.
   - Scale surface reflectance (`SR * 0.0000275 - 0.2`) and require physical reflectance in `[0, 1]`.
   - Convert valid `ST_B10 > 0` to Celsius: `(ST_B10 * 0.00341802) + 149.0 - 273.15`.
   - Compute NDVI, NDBI, and McFeeters surface-water NDWI with zero-denominator guards (`|denominator| > 1e-6`).
2. **Sentinel-2 SR Harmonized (`COPERNICUS/S2_SR_HARMONIZED`):**
   - Mask `SCL` classes `0, 1, 3, 8, 9, 10, 11`.
   - Scale reflectance by `0.0001`.
   - Harmonize `B8` (10 m) to `B11` (20 m) projection before computing NDBI.
   - Compute NDVI (`B8, B4`), NDBI (`B11, B8`), and surface-water NDWI (`B3, B8`).
3. **MODIS LST (`MODIS/061/MOD11A1`, `MODIS/061/MOD11A2`):**
   - Mask `QC_Day` and `QC_Night` independently (mandatory QA bits 0–1 `<= 1`, `DN > 0`).
   - Scale to Celsius: `(DN * 0.02) - 273.15`.
   - Store daytime and nighttime LST strictly separately.

---

## 3. Controlled Batch Processing Strategy

- **Never** download the entire raw Indian satellite archive into the repository.
- **Never** execute long Earth Engine processing jobs inside Next.js web request handlers.
- Start with the **Thane single-month pilot** (`--city thane --pilot`) before expanding to 2021–2025 monthly batches or all 20 cities.
- Incremental 2026+ updates run by passing `--start 2026-01-01 --end 2026-12-31` in scheduled offline batch jobs that write compact JSON/CSV summaries into `data/satellite/authentic/`.

---

## 4. Phase 5 Machine Learning Input Preparation (Leakage-Free)

`data/satellite/models/ml_feature_schema.json` defines the spatial-temporal join contract for Phase 5:

- **Chronological splits:** Train (`2021–2023`), Validation (`2024`), Test (`2025`).
- **Temporal leakage prevention:** Satellite features joined to target period $t$ must satisfy $\text{acquisition\_date} \le \text{end}(t)$. Future observations ($t + k, k > 0$) are strictly prohibited.
- **No models trained in Phase 4:** Production safety models and synthetic accuracy claims are strictly out of scope for Phase 4.
