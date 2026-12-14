"""
Heat Shield India — Phase 4 Satellite & Geospatial Dataset Configuration.

Centralizes official Google Earth Engine dataset identifiers, supported bands,
scale factors, quality mask bit definitions, spectral index formulas, spatial
resolutions, licensing terms, and 20-city study-area buffer specifications.

DATA INTEGRITY NOTES:
  - Circular city study-area buffers are explicitly labeled as STUDY_AREA_BUFFER
    and are NEVER represented as official municipal or administrative boundaries.
  - Static / reference-year datasets (SRTM 2000, ESA WorldCover 2021, GHSL
    epochs) are explicitly tagged with their reference years and must never be
    presented as live or current conditions.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any


@dataclass(frozen=True)
class SatelliteDatasetSpec:
    dataset_key: str
    earth_engine_id: str
    name: str
    provider: str
    category: str  # thermal_lst | optical_surface_reflectance | vegetation | terrain | land_cover | population | built_up
    native_resolution_m: int
    temporal_cadence: str
    reference_period: str
    is_static_or_reference_year: bool
    supported_bands: tuple[str, ...]
    official_docs_url: str
    license: str
    scaling_notes: str
    quality_mask_notes: str
    known_limitations: tuple[str, ...]


OFFICIAL_EE_DATASETS: dict[str, SatelliteDatasetSpec] = {
    "landsat_8_l2": SatelliteDatasetSpec(
        dataset_key="landsat_8_l2",
        earth_engine_id="LANDSAT/LC08/C02/T1_L2",
        name="USGS Landsat 8 Level 2, Collection 2, Tier 1",
        provider="USGS / NASA",
        category="thermal_lst",
        native_resolution_m=30,
        temporal_cadence="16-day repeat cycle (daytime ~10:00-10:30 local solar time)",
        reference_period="2013-03-18 to present (delayed by scene processing)",
        is_static_or_reference_year=False,
        supported_bands=("SR_B3", "SR_B4", "SR_B5", "SR_B6", "ST_B10", "ST_QA", "QA_PIXEL", "QA_RADSAT"),
        official_docs_url="https://developers.google.com/earth-engine/datasets/catalog/LANDSAT_LC08_C02_T1_L2",
        license="USGS Public Domain (CC0 / unrestricted public use with attribution)",
        scaling_notes=(
            "Surface Reflectance (SR_B*): reflectance = DN * 0.0000275 - 0.2. "
            "Surface Temperature (ST_B10): LST_K = ST_B10 * 0.00341802 + 149.0; "
            "LST_C = (ST_B10 * 0.00341802) + 149.0 - 273.15. "
            "Note: TIRS Band 10 native resolution is 100 m, resampled to 30 m by USGS."
        ),
        quality_mask_notes=(
            "Use QA_PIXEL bitmask: exclude Fill (bit 0), Dilated Cloud (bit 1), Cirrus (bit 2), "
            "Cloud (bit 3), Cloud Shadow (bit 4), Snow (bit 5); require QA_RADSAT == 0; "
            "verify ST_B10 band presence (some scenes are SR-only without valid ST products)."
        ),
        known_limitations=(
            "Daytime overpass only; never represent Landsat ST_B10 as nighttime LST.",
            "Thermal band is natively 100 m resampled to 30 m.",
            "Heavy monsoon cloud cover over India can cause zero valid observations in a month.",
            "Not all Collection 2 L2 scenes include a valid Surface Temperature product.",
        ),
    ),
    "landsat_9_l2": SatelliteDatasetSpec(
        dataset_key="landsat_9_l2",
        earth_engine_id="LANDSAT/LC09/C02/T1_L2",
        name="USGS Landsat 9 Level 2, Collection 2, Tier 1",
        provider="USGS / NASA",
        category="thermal_lst",
        native_resolution_m=30,
        temporal_cadence="16-day repeat cycle (8-day combined with Landsat 8; daytime overpass)",
        reference_period="2021-10-31 to present (delayed by scene processing)",
        is_static_or_reference_year=False,
        supported_bands=("SR_B3", "SR_B4", "SR_B5", "SR_B6", "ST_B10", "ST_QA", "QA_PIXEL", "QA_RADSAT"),
        official_docs_url="https://developers.google.com/earth-engine/datasets/catalog/LANDSAT_LC09_C02_T1_L2",
        license="USGS Public Domain (CC0 / unrestricted public use with attribution)",
        scaling_notes=(
            "Identical Collection 2 Level 2 scaling to Landsat 8: "
            "SR = DN * 0.0000275 - 0.2; LST_C = (ST_B10 * 0.00341802) + 149.0 - 273.15."
        ),
        quality_mask_notes=(
            "Same QA_PIXEL bitmask as Landsat 8 (exclude bits 0-5) and QA_RADSAT == 0; "
            "distinguish scenes with valid ST_B10 from SR-only scenes."
        ),
        known_limitations=(
            "Available only from late October 2021 onward (not available for Jan-Oct 2021).",
            "Daytime overpass only; never represent as nighttime LST.",
            "Monsoon cloud cover causes missing monthly observations across India.",
        ),
    ),
    "sentinel_2_sr": SatelliteDatasetSpec(
        dataset_key="sentinel_2_sr",
        earth_engine_id="COPERNICUS/S2_SR_HARMONIZED",
        name="Harmonized Sentinel-2 MSI: MultiSpectral Instrument, Level-2A (SR)",
        provider="European Union / ESA / Copernicus",
        category="optical_surface_reflectance",
        native_resolution_m=10,
        temporal_cadence="5-day revisit (combined Sentinel-2A/2B/2C)",
        reference_period="2017-03-28 to present",
        is_static_or_reference_year=False,
        supported_bands=("B3", "B4", "B8", "B11", "SCL", "QA60"),
        official_docs_url="https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_S2_SR_HARMONIZED",
        license="Copernicus Free, Full and Open Data Policy (attribution required)",
        scaling_notes=(
            "Reflectance = DN * 0.0001 (harmonized baseline offset already normalized in S2_SR_HARMONIZED). "
            "B3 (Green), B4 (Red), B8 (NIR) are 10 m; B11 (SWIR1) is 20 m — harmonize B8 and B11 to "
            "20 m (or target analysis grid) before computing NDBI."
        ),
        quality_mask_notes=(
            "Use Scene Classification Layer (SCL): mask classes 0 (No data), 1 (Saturated/defective), "
            "3 (Cloud shadows), 8 (Cloud medium prob), 9 (Cloud high prob), 10 (Thin cirrus), 11 (Snow/ice); "
            "optionally cross-check QA60 bits 10 (opaque clouds) and 11 (cirrus)."
        ),
        known_limitations=(
            "Sentinel-2 has NO thermal infrared band and CANNOT measure Land Surface Temperature (LST).",
            "B11 (SWIR) is 20 m while B8 (NIR) is 10 m; resolution harmonization is required for NDBI.",
            "Monsoon clouds reduce clear-sky observations during June-September in India.",
        ),
    ),
    "modis_daily_lst": SatelliteDatasetSpec(
        dataset_key="modis_daily_lst",
        earth_engine_id="MODIS/061/MOD11A1",
        name="MOD11A1.061 Terra Land Surface Temperature and Emissivity Daily Global 1km",
        provider="NASA LP DAAC at the USGS EROS Center",
        category="thermal_lst",
        native_resolution_m=1000,
        temporal_cadence="Daily (Terra ~10:30 daytime and ~22:30 nighttime local solar time)",
        reference_period="2000-02-24 to present",
        is_static_or_reference_year=False,
        supported_bands=("LST_Day_1km", "QC_Day", "LST_Night_1km", "QC_Night", "Clear_day_cov", "Clear_night_cov"),
        official_docs_url="https://developers.google.com/earth-engine/datasets/catalog/MODIS_061_MOD11A1",
        license="NASA / USGS Public Domain (open data with attribution)",
        scaling_notes=(
            "Official MODIS Collection 6.1 scale factor = 0.02 K/DN. "
            "LST_Day_C = (LST_Day_1km * 0.02) - 273.15; "
            "LST_Night_C = (LST_Night_1km * 0.02) - 273.15. "
            "Exclude DN == 0 (fill value)."
        ),
        quality_mask_notes=(
            "Filter QC_Day and QC_Night independently: mandatory QA flags (bits 0-1) == 0 (good quality) "
            "or <= 1 (other quality, checking bits 6-7 average LST error <= 2 K)."
        ),
        known_limitations=(
            "1 km spatial resolution captures city-scale thermal patterns, not street-level microclimates.",
            "Daytime and nighttime LST are stored and processed strictly separately.",
            "Cloud cover prevents thermal retrieval on overcast monsoon days.",
        ),
    ),
    "modis_8day_lst": SatelliteDatasetSpec(
        dataset_key="modis_8day_lst",
        earth_engine_id="MODIS/061/MOD11A2",
        name="MOD11A2.061 Terra Land Surface Temperature and Emissivity 8-Day Global 1km",
        provider="NASA LP DAAC at the USGS EROS Center",
        category="thermal_lst",
        native_resolution_m=1000,
        temporal_cadence="8-day clear-sky composite (daytime and nighttime separated)",
        reference_period="2000-02-18 to present",
        is_static_or_reference_year=False,
        supported_bands=("LST_Day_1km", "QC_Day", "LST_Night_1km", "QC_Night", "Clear_sky_days", "Clear_sky_nights"),
        official_docs_url="https://developers.google.com/earth-engine/datasets/catalog/MODIS_061_MOD11A2",
        license="NASA / USGS Public Domain (open data with attribution)",
        scaling_notes=(
            "Official MODIS Collection 6.1 scale factor = 0.02 K/DN. "
            "LST_C = (LST_*_1km * 0.02) - 273.15. Exclude DN == 0."
        ),
        quality_mask_notes=(
            "Check QC_Day and QC_Night mandatory QA bits (bits 0-1 <= 1) and LST error bits (bits 6-7)."
        ),
        known_limitations=(
            "8-day composite averages clear-sky days only; can be warm-biased during partly cloudy months.",
            "1 km resolution is suitable for city/regional analysis, not parcel-level mapping.",
        ),
    ),
    "modis_vegetation": SatelliteDatasetSpec(
        dataset_key="modis_vegetation",
        earth_engine_id="MODIS/061/MOD13Q1",
        name="MOD13Q1.061 Terra Vegetation Indices 16-Day Global 250m",
        provider="NASA LP DAAC at the USGS EROS Center",
        category="vegetation",
        native_resolution_m=250,
        temporal_cadence="16-day composite",
        reference_period="2000-02-18 to present",
        is_static_or_reference_year=False,
        supported_bands=("NDVI", "EVI", "DetailedQA", "SummaryQA"),
        official_docs_url="https://developers.google.com/earth-engine/datasets/catalog/MODIS_061_MOD13Q1",
        license="NASA / USGS Public Domain (open data with attribution)",
        scaling_notes="Official scale factor = 0.0001. NDVI = raw_NDVI * 0.0001 (valid range -0.2 to 1.0).",
        quality_mask_notes="Filter SummaryQA in {0 (Good data), 1 (Marginal data)}; exclude 2 (Snow/Ice) and 3 (Cloudy).",
        known_limitations=(
            "250 m pixels mix trees, grass, roads, and buildings in dense Indian urban cores.",
            "NDVI is a spectral greenness index, NOT a direct tree count or exact canopy percentage.",
        ),
    ),
    "srtm_elevation": SatelliteDatasetSpec(
        dataset_key="srtm_elevation",
        earth_engine_id="USGS/SRTMGL1_003",
        name="NASA SRTM Digital Elevation 30m (SRTMGL1_003)",
        provider="NASA / USGS / JPL-Caltech",
        category="terrain",
        native_resolution_m=30,
        temporal_cadence="Static mission acquisition",
        reference_period="2000-02-11 to 2000-02-22 (Reference year: 2000)",
        is_static_or_reference_year=True,
        supported_bands=("elevation",),
        official_docs_url="https://developers.google.com/earth-engine/datasets/catalog/USGS_SRTMGL1_003",
        license="USGS / NASA Public Domain",
        scaling_notes=(
            "Elevation in meters above WGS84/EGM96 geoid. "
            "Terrain slope (degrees) derived via ee.Terrain.slope(elevation)."
        ),
        quality_mask_notes="Void-filled SRTM v3; check for coastal/water-body artifacts and urban building-height bias.",
        known_limitations=(
            "Static year-2000 radar DSM (not bare-earth DTM); tall urban structures and dense canopy can elevate values.",
            "Does not reflect post-2000 earthworks, highway embankments, or stormwater drainage modifications.",
            "Elevation and slope alone are insufficient to predict urban waterlogging without drainage network data.",
        ),
    ),
    "ghsl_population": SatelliteDatasetSpec(
        dataset_key="ghsl_population",
        earth_engine_id="JRC/GHSL/P2023A/GHS_POP",
        name="GHSL: Global Population Surfaces 1975-2030 (P2023A)",
        provider="European Commission Joint Research Centre (JRC)",
        category="population",
        native_resolution_m=100,
        temporal_cadence="5-year epochs (1975, 1980, ..., 2020, 2025, 2030)",
        reference_period="Multi-epoch reference grid (e.g., 2020 census-based; 2025/2030 projected)",
        is_static_or_reference_year=True,
        supported_bands=("population_count",),
        official_docs_url="https://developers.google.com/earth-engine/datasets/catalog/JRC_GHSL_P2023A_GHS_POP",
        license="CC BY 4.0 (European Commission JRC attribution required)",
        scaling_notes="Estimated residential population count per 100 m grid cell (persons/cell).",
        quality_mask_notes="Select explicit reference epoch image (e.g., 2020 or 2025) and record epoch year in metadata.",
        known_limitations=(
            "Static/projected residential disaggregation model; does NOT represent real-time daytime commuter counts.",
            "2025 and 2030 epochs are demographic projections, not live census counts.",
            "Must NOT be used alone to claim exact people at risk without exposure and vulnerability analysis.",
        ),
    ),
    "ghsl_built_up": SatelliteDatasetSpec(
        dataset_key="ghsl_built_up",
        earth_engine_id="JRC/GHSL/P2023A/GHS_BUILT_S",
        name="GHSL: Global Built-Up Surface 1975-2030 (P2023A)",
        provider="European Commission Joint Research Centre (JRC)",
        category="built_up",
        native_resolution_m=100,
        temporal_cadence="5-year epochs (1975 to 2030)",
        reference_period="Multi-epoch reference grid (2020 observed / 2025-2030 projected)",
        is_static_or_reference_year=True,
        supported_bands=("built_surface", "built_surface_nres"),
        official_docs_url="https://developers.google.com/earth-engine/datasets/catalog/JRC_GHSL_P2023A_GHS_BUILT_S",
        license="CC BY 4.0 (European Commission JRC attribution required)",
        scaling_notes="Total and non-residential built-up surface area in square meters per 100 m grid cell (m^2).",
        quality_mask_notes="Select explicit epoch year and record whether epoch is observed (<=2020) or projected (>=2025).",
        known_limitations=(
            "Reference-epoch static/projected surface; does not capture real-time construction.",
            "Built-up surface area does not directly measure building height, roof material, or cooling capacity.",
        ),
    ),
    "esa_worldcover": SatelliteDatasetSpec(
        dataset_key="esa_worldcover",
        earth_engine_id="ESA/WorldCover/v200",
        name="ESA WorldCover 10m v200 (2021)",
        provider="European Space Agency (ESA) WorldCover Consortium",
        category="land_cover",
        native_resolution_m=10,
        temporal_cadence="Annual reference map (v200 = 2021; v100 = 2020)",
        reference_period="2021-01-01 to 2021-12-31 (Reference year: 2021)",
        is_static_or_reference_year=True,
        supported_bands=("Map",),
        official_docs_url="https://developers.google.com/earth-engine/datasets/catalog/ESA_WorldCover_v200",
        license="CC BY 4.0 (ESA WorldCover attribution required)",
        scaling_notes=(
            "Discrete land cover classes: 10 Tree cover, 20 Shrubland, 30 Grassland, 40 Cropland, "
            "50 Built-up, 60 Bare/sparse vegetation, 70 Snow/ice, 80 Permanent water bodies, "
            "90 Herbaceous wetland, 95 Mangroves, 100 Moss/lichen."
        ),
        quality_mask_notes="Evaluate categorical class fractions within each analysis grid cell rather than mean DN.",
        known_limitations=(
            "Reference-year 2021 land cover map; does not reflect land-use changes after 2021.",
            "Global classification accuracy varies in heterogeneous Indian peri-urban zones.",
        ),
    ),
}


SPECTRAL_INDEX_DEFINITIONS: dict[str, dict[str, Any]] = {
    "lst_landsat": {
        "name": "Landsat Collection 2 Level 2 Land Surface Temperature (Daytime)",
        "unit": "degC",
        "formula": "LST_C = (ST_B10 * 0.00341802) + 149.0 - 273.15",
        "bands": {"landsat_8_9": {"thermal": "ST_B10", "qa": "QA_PIXEL"}},
        "plausible_range_c": [-20.0, 80.0],
        "notes": "Daytime overpass (~10:00-10:30 local solar time). Distinct from air temperature and soil temperature.",
    },
    "lst_modis": {
        "name": "MODIS Collection 6.1 Land Surface Temperature (Daytime & Nighttime)",
        "unit": "degC",
        "formula": "LST_C = (LST_Day_1km_or_LST_Night_1km * 0.02) - 273.15",
        "bands": {"modis": {"day": "LST_Day_1km", "night": "LST_Night_1km", "qc_day": "QC_Day", "qc_night": "QC_Night"}},
        "plausible_range_c": [-20.0, 80.0],
        "notes": "Daytime and nighttime LST are retrieved and stored separately.",
    },
    "ndvi": {
        "name": "Normalized Difference Vegetation Index (NDVI)",
        "unit": "index [-1, 1]",
        "formula": "NDVI = (NIR - RED) / (NIR + RED)",
        "bands": {
            "landsat_8_9": {"nir": "SR_B5", "red": "SR_B4"},
            "sentinel_2": {"nir": "B8", "red": "B4"},
        },
        "valid_range": [-1.0, 1.0],
        "notes": (
            "Handle zero or invalid denominators (NIR + RED == 0 -> masked/null). "
            "Measures spectral greenness, NOT direct tree count or exact canopy cover percentage."
        ),
    },
    "ndbi": {
        "name": "Normalized Difference Built-up Index (NDBI)",
        "unit": "index [-1, 1]",
        "formula": "NDBI = (SWIR - NIR) / (SWIR + NIR)",
        "bands": {
            "landsat_8_9": {"swir": "SR_B6", "nir": "SR_B5"},
            "sentinel_2": {"swir": "B11 (20m)", "nir": "B8 (10m -> harmonized to 20m)"},
        },
        "valid_range": [-1.0, 1.0],
        "notes": (
            "Measures built-up spectral response, NOT exact building density. "
            "Bare soil, dry agricultural land, and rock surfaces can exhibit similar positive NDBI values."
        ),
    },
    "ndwi": {
        "name": "Surface-Water Normalized Difference Water Index (McFeeters 1996 NDWI)",
        "unit": "index [-1, 1]",
        "formula": "NDWI = (GREEN - NIR) / (GREEN + NIR)",
        "bands": {
            "landsat_8_9": {"green": "SR_B3", "nir": "SR_B5"},
            "sentinel_2": {"green": "B3", "nir": "B8"},
        },
        "valid_range": [-1.0, 1.0],
        "notes": (
            "Specifically McFeeters (1996) surface-water NDWI using GREEN and NIR — NOT Gao (1996) "
            "vegetation water-content NDWI/NDMI (NIR/SWIR). Positive NDWI pixels indicate open water or "
            "wet/shadowed surfaces and must NEVER be classified automatically as verified flood incidents."
        ),
    },
}


# Default study-area buffer radius (km) around city-center coordinates.
# Explicitly labeled STUDY_AREA_BUFFER (not official municipal boundaries).
DEFAULT_STUDY_AREA_BUFFER_KM = 15.0


def export_dataset_catalog_dict() -> dict[str, Any]:
    """Returns a JSON-serializable dictionary of all official Earth Engine datasets."""
    return {
        "catalog_version": "phase4-v1",
        "datasets": {k: asdict(v) for k, v in OFFICIAL_EE_DATASETS.items()},
        "spectral_indices": SPECTRAL_INDEX_DEFINITIONS,
    }
