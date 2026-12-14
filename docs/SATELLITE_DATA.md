# Heat Shield India — Satellite Data Reference (`docs/SATELLITE_DATA.md`)

**Phase 4 — Satellite & Geospatial Data Foundation**  
Developer: Dhiraj Jadhav

---

## 1. Overview & Provenance Separation

Heat Shield India strictly separates **synthetic historical development proxies** from **authentic satellite-derived observations**:

| Classification | Source | Status in Phase 4 | Usage Rules |
| --- | --- | --- | --- |
| `SYNTHETIC` | `Weather Data/Weather Data.csv` (`HeatShield synthetic generator v1`) | **Active & Validated** (1,200 monthly records, 20 Indian cities, 2021-01-01 to 2025-12-31) | Development proxies only. Never present as authentic satellite observations; never disaggregate to locality/street level; never interpolate into daily satellite measurements. |
| `SATELLITE_DERIVED` | Google Earth Engine (`earthengine-api`) — Landsat 8/9, Sentinel-2, MODIS | **Optional Provider (`SATELLITE_PROVIDER_NOT_CONFIGURED`)** | Never silently substituted with `SYNTHETIC` data. Latest cloud-free acquisition is **never** labeled "live" or "real-time". |
| `UNAVAILABLE` | Returned when authentic satellite observations are not yet ingested | **Active Guardrail** | Explicit `null` values with reason and setup documentation pointer. |

> **Critical Distinction:** Air temperature (`temperature_2m`) and shallow soil temperature (`soil_temperature_0cm`) from Open-Meteo are **NOT** satellite-derived Land Surface Temperature (LST).

---

## 2. Validated Synthetic Satellite Index Proxies (2021–2025)

Extracted strictly read-only from `Weather Data/Weather Data.csv` (original file untouched) and validated by `pipeline/satellite_data_pipeline.py`:

- **Coverage:** 20 Indian cities (`Thane`, `Mumbai`, `Delhi`, `Pune`, `Ahmedabad`, `Surat`, `Nagpur`, `Bengaluru`, `Chennai`, `Hyderabad`, `Kolkata`, `Jaipur`, `Lucknow`, `Patna`, `Bhopal`, `Indore`, `Bhubaneswar`, `Guwahati`, `Kochi`, `Chandigarh`).
- **Temporal span:** 60 monthly records per city (`2021-01-01` to `2025-12-01`), **1,200 total records**.
- **Validation result:** `PASSED` (`0` anomalies, `0` missing values, `0` duplicates, `100%` consistent `SYNTHETIC` classification).

| Variable | Unit | Validated Range (2021–2025) | Mean | Notes |
| --- | --- | --- | --- | --- |
| `lst_day_mean_c` | °C | `24.50` to `54.36` | `38.923` | Monthly daytime LST proxy (`SYNTHETIC`) |
| `lst_night_mean_c` | °C | `7.62` to `34.21` | `23.346` | Monthly nighttime LST proxy (`SYNTHETIC`; verified `day >= night`) |
| `ndvi` | index `[-1, 1]` | `0.106` to `0.690` | `0.362` | Vegetation greenness proxy (`SYNTHETIC`) |
| `ndbi` | index `[-1, 1]` | `0.074` to `0.467` | `0.274` | Built-up spectral proxy (`SYNTHETIC`) |
| `ndwi` | index `[-1, 1]` | `-0.309` to `0.014` | `-0.175` | Surface-water proxy (`SYNTHETIC`) |

Validation report artifact: `data/satellite/metadata/validation_report.json`.

---

## 3. Official Earth Engine Satellite Datasets

| Dataset | Official EE Identifier | Native Resolution | Cadence | Bands Used | Official Documentation | License |
| --- | --- | --- | --- | --- | --- | --- |
| Landsat 8 C2 L2 | `LANDSAT/LC08/C02/T1_L2` | 30 m (TIRS 100 m resampled) | 16-day (daytime) | `SR_B3`, `SR_B4`, `SR_B5`, `SR_B6`, `ST_B10`, `QA_PIXEL`, `QA_RADSAT` | [EE Catalog](https://developers.google.com/earth-engine/datasets/catalog/LANDSAT_LC08_C02_T1_L2) | USGS Public Domain |
| Landsat 9 C2 L2 | `LANDSAT/LC09/C02/T1_L2` | 30 m (TIRS 100 m resampled) | 16-day (daytime; from Oct 2021) | `SR_B3`, `SR_B4`, `SR_B5`, `SR_B6`, `ST_B10`, `QA_PIXEL`, `QA_RADSAT` | [EE Catalog](https://developers.google.com/earth-engine/datasets/catalog/LANDSAT_LC09_C02_T1_L2) | USGS Public Domain |
| Sentinel-2 SR Harmonized | `COPERNICUS/S2_SR_HARMONIZED` | 10 m (`B3,B4,B8`), 20 m (`B11`) | 5-day revisit | `B3`, `B4`, `B8`, `B11`, `SCL`, `QA60` | [EE Catalog](https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_S2_SR_HARMONIZED) | Copernicus Open Data |
| MODIS Daily LST | `MODIS/061/MOD11A1` | 1,000 m | Daily (Day & Night separated) | `LST_Day_1km`, `QC_Day`, `LST_Night_1km`, `QC_Night` | [EE Catalog](https://developers.google.com/earth-engine/datasets/catalog/MODIS_061_MOD11A1) | NASA / USGS Public Domain |
| MODIS 8-Day LST | `MODIS/061/MOD11A2` | 1,000 m | 8-day composite (Day & Night) | `LST_Day_1km`, `QC_Day`, `LST_Night_1km`, `QC_Night` | [EE Catalog](https://developers.google.com/earth-engine/datasets/catalog/MODIS_061_MOD11A2) | NASA / USGS Public Domain |
| MODIS Vegetation | `MODIS/061/MOD13Q1` | 250 m | 16-day composite | `NDVI`, `EVI`, `SummaryQA`, `DetailedQA` | [EE Catalog](https://developers.google.com/earth-engine/datasets/catalog/MODIS_061_MOD13Q1) | NASA / USGS Public Domain |

---

## 4. Spectral Index Formulas & Interpretation Guardrails

### 4.1 Land Surface Temperature (LST)
- **Landsat 8/9 Collection 2 Level 2 (`ST_B10`):**
  $$\text{LST}_{\text{C}} = (\text{ST\_B10} \times 0.00341802) + 149.0 - 273.15$$
  - Daytime overpass only (~10:00–10:30 local solar time); never presented as nighttime LST.
  - Scenes without a valid `ST_B10` band (surface-reflectance-only scenes) are explicitly filtered out before LST aggregation.
- **MODIS (`MOD11A1` / `MOD11A2`):**
  $$\text{LST}_{\text{C}} = (\text{DN} \times 0.02) - 273.15 \quad (\text{excluding } \text{DN} = 0)$$
  - `LST_Day_1km` and `LST_Night_1km` are masked independently using `QC_Day` and `QC_Night` and stored separately.

### 4.2 NDVI (Vegetation Greenness)
$$\text{NDVI} = \frac{\text{NIR} - \text{RED}}{\text{NIR} + \text{RED}}$$
- Landsat 8/9: `NIR = SR_B5`, `RED = SR_B4` (after `DN * 0.0000275 - 0.2` scaling).
- Sentinel-2: `NIR = B8`, `RED = B4` (after `DN * 0.0001` scaling).
- Zero or near-zero denominators (`|NIR + RED| <= 1e-6`) are masked to null.
- **Limitation:** NDVI is a spectral greenness index, **not** a direct tree count or exact percentage of tree canopy cover.

### 4.3 NDBI (Built-Up Spectral Response)
$$\text{NDBI} = \frac{\text{SWIR} - \text{NIR}}{\text{SWIR} + \text{NIR}}$$
- Landsat 8/9: `SWIR = SR_B6`, `NIR = SR_B5`.
- Sentinel-2: `SWIR = B11` (20 m), `NIR = B8` (10 m harmonized to 20 m before differencing).
- **Limitation:** NDBI is **not** an exact measurement of building density; bare soil, dry fallow land, and exposed rock exhibit similar positive NDBI signatures.

### 4.4 Surface-Water NDWI (McFeeters 1996)
$$\text{NDWI} = \frac{\text{GREEN} - \text{NIR}}{\text{GREEN} + \text{NIR}}$$
- Landsat 8/9: `GREEN = SR_B3`, `NIR = SR_B5`.
- Sentinel-2: `GREEN = B3`, `NIR = B8`.
- **Critical Distinction:** This is **McFeeters (1996) surface-water NDWI**, NOT Gao (1996) vegetation water-content NDWI/NDMI (`NIR/SWIR`).
- **Limitation:** Positive NDWI pixels indicate open water or wet/shadowed surfaces and must **never** be automatically classified as verified flood incidents.

---

## 5. Missing Observations & Monsoon Cloud Cover

Across India (especially coastal Maharashtra, Kerala, Assam, and West Bengal during June–September), persistent monsoon cloud cover frequently results in zero valid optical or thermal pixels for a given month. The pipeline preserves valid observation counts (`valid_observation_counts`) and returns explicit `null` values rather than fabricating or interpolating missing satellite observations.

---

## 6. Backend API Endpoints

- `GET /api/geospatial/availability` — Provider status, official dataset catalog, validation summary, ML contract readiness.
- `GET /api/geospatial/satellite?mode=history&cityId=thane&variable=lst,ndvi,ndbi,ndwi&startDate=2021-01-01&endDate=2025-12-31&classification=SYNTHETIC`
- `GET /api/geospatial/satellite?mode=latest&cityId=thane` — Returns latest authentic observation (`UNAVAILABLE` when GEE is not configured; never substitutes synthetic).
- `GET /api/geospatial/satellite?mode=compare&year=2024&month=5` — Multi-city index comparison with full provenance metadata.
