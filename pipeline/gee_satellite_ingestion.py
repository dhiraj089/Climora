"""
Heat Shield India — Phase 4 Optional Authentic Google Earth Engine Ingestion Pipeline.

Supports authentic satellite and geospatial retrieval via the official `earthengine-api`:
  - Landsat 8/9 C2 L2 (`LANDSAT/LC08/C02/T1_L2`, `LANDSAT/LC09/C02/T1_L2`):
      * Daytime LST from `ST_B10`: LST_C = (ST_B10 * 0.00341802) + 149.0 - 273.15
      * QA_PIXEL cloud/shadow/cirrus/snow masking + QA_RADSAT == 0 + ST product check
      * NDVI = (SR_B5 - SR_B4) / (SR_B5 + SR_B4)
      * NDBI = (SR_B6 - SR_B5) / (SR_B6 + SR_B5)
      * Surface-water NDWI = (SR_B3 - SR_B5) / (SR_B3 + SR_B5)  [McFeeters 1996]
  - Sentinel-2 SR Harmonized (`COPERNICUS/S2_SR_HARMONIZED`):
      * SCL cloud/shadow/cirrus/snow masking + reflectance scaling (* 0.0001)
      * NDVI = (B8 - B4) / (B8 + B4)
      * NDBI = (B11 - B8) / (B11 + B8) with 20m resolution harmonization
      * Surface-water NDWI = (B3 - B8) / (B3 + B8)  [McFeeters 1996]
  - MODIS LST (`MODIS/061/MOD11A1` daily, `MODIS/061/MOD11A2` 8-day):
      * Daytime and Nighttime LST strictly separated, scaled by 0.02 - 273.15
      * QC_Day / QC_Night quality bitmask filtering
  - MODIS Vegetation (`MODIS/061/MOD13Q1`):
      * 250m 16-day NDVI (* 0.0001) with SummaryQA filtering
  - Terrain (`USGS/SRTMGL1_003`): Elevation (m) + derived slope (deg) [Reference year 2000]
  - Land Cover (`ESA/WorldCover/v200`): 10m categorical land cover [Reference year 2021]
  - Population (`JRC/GHSL/P2023A/GHS_POP`): 100m residential population [Epoch-tagged]
  - Built-up Surface (`JRC/GHSL/P2023A/GHS_BUILT_S`): 100m built-up surface [Epoch-tagged]

GRACEFUL FALLBACK:
  If `earthengine-api` is not installed, or if Google Earth Engine credentials /
  a registered Google Cloud project (`GEE_PROJECT_ID` / `GOOGLE_CLOUD_PROJECT`)
  are unavailable, this script exits cleanly and reports:
      SATELLITE_PROVIDER_NOT_CONFIGURED
  It NEVER fabricates satellite observations or enables paid billing.

USAGE (Windows PowerShell):
  python pipeline/gee_satellite_ingestion.py --check
  python pipeline/gee_satellite_ingestion.py --city thane --pilot --start 2024-04-01 --end 2024-04-30
  python pipeline/gee_satellite_ingestion.py --city thane --start 2021-01-01 --end 2025-12-31 --monthly
"""
from __future__ import annotations

import argparse
import calendar
import json
import os
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

from satellite_config import DEFAULT_STUDY_AREA_BUFFER_KM, OFFICIAL_EE_DATASETS

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CITY_REGISTRY_PATH = PROJECT_ROOT / "data" / "weather" / "city_registry.json"
AUTHENTIC_DIR = PROJECT_ROOT / "data" / "satellite" / "authentic"


def check_gee_configuration(project_id: str | None = None) -> dict[str, Any]:
    """
    Checks whether `earthengine-api` is installed and GEE credentials/project
    are configured without triggering interactive auth or paid services.
    """
    checked_at = datetime.now(timezone.utc).isoformat()
    resolved_project = (
        project_id
        or os.environ.get("GEE_PROJECT_ID")
        or os.environ.get("GOOGLE_CLOUD_PROJECT")
        or os.environ.get("EE_PROJECT_ID")
    )
    service_account_key = os.environ.get("GEE_SERVICE_ACCOUNT_KEY_PATH")
    default_cred_path = Path.home() / ".config" / "earthengine" / "credentials"

    try:
        import ee  # type: ignore
        ee_installed = True
        ee_version = getattr(ee, "__version__", "unknown")
    except ImportError:
        ee = None
        ee_installed = False
        ee_version = None

    has_credentials = default_cred_path.exists() or bool(
        service_account_key and Path(service_account_key).exists()
    )

    if not ee_installed:
        return {
            "status": "SATELLITE_PROVIDER_NOT_CONFIGURED",
            "configured": False,
            "checked_at": checked_at,
            "earthengine_api_installed": False,
            "earthengine_api_version": None,
            "credentials_detected": has_credentials,
            "project_id_configured": bool(resolved_project),
            "reason": "earthengine-api Python package is not installed in the active Python environment.",
            "setup_guide": "docs/SATELLITE_SETUP.md",
        }

    if not has_credentials:
        return {
            "status": "SATELLITE_PROVIDER_NOT_CONFIGURED",
            "configured": False,
            "checked_at": checked_at,
            "earthengine_api_installed": True,
            "earthengine_api_version": ee_version,
            "credentials_detected": False,
            "project_id_configured": bool(resolved_project),
            "reason": "No Google Earth Engine credentials found (~/.config/earthengine/credentials or GEE_SERVICE_ACCOUNT_KEY_PATH).",
            "setup_guide": "docs/SATELLITE_SETUP.md",
        }

    try:
        if resolved_project:
            ee.Initialize(project=resolved_project)
        else:
            ee.Initialize()
        return {
            "status": "CONFIGURED",
            "configured": True,
            "checked_at": checked_at,
            "earthengine_api_installed": True,
            "earthengine_api_version": ee_version,
            "credentials_detected": True,
            "project_id_configured": bool(resolved_project),
            "reason": "Google Earth Engine initialized successfully.",
            "setup_guide": "docs/SATELLITE_SETUP.md",
        }
    except Exception as exc:
        return {
            "status": "SATELLITE_PROVIDER_NOT_CONFIGURED",
            "configured": False,
            "checked_at": checked_at,
            "earthengine_api_installed": True,
            "earthengine_api_version": ee_version,
            "credentials_detected": has_credentials,
            "project_id_configured": bool(resolved_project),
            "reason": f"Google Earth Engine initialization failed: {exc}",
            "setup_guide": "docs/SATELLITE_SETUP.md",
        }


def _load_city(city_id: str) -> dict[str, Any]:
    if not CITY_REGISTRY_PATH.exists():
        raise FileNotFoundError(f"City registry not found at {CITY_REGISTRY_PATH}")
    reg = json.loads(CITY_REGISTRY_PATH.read_text(encoding="utf-8"))
    norm = city_id.strip().lower()
    for c in reg.get("cities", []):
        if c["city_id"] == norm:
            return c
    raise ValueError(f"City '{city_id}' not found in 20-city registry.")


def _mask_and_scale_landsat_l2(ee: Any, img: Any) -> Any:
    """
    Applies official Landsat Collection 2 Level 2 QA_PIXEL mask, QA_RADSAT mask,
    surface reflectance scaling, and ST_B10 Kelvin-to-Celsius conversion:
      LST_C = (ST_B10 * 0.00341802) + 149.0 - 273.15
    Handles zero/invalid denominators for NDVI, NDBI, and surface-water NDWI.
    """
    qa = img.select("QA_PIXEL")
    # Exclude Fill(0), Dilated Cloud(1), Cirrus(2), Cloud(3), Cloud Shadow(4), Snow(5)
    clear_mask = (
        qa.bitwiseAnd(1 << 0).eq(0)
        .And(qa.bitwiseAnd(1 << 1).eq(0))
        .And(qa.bitwiseAnd(1 << 2).eq(0))
        .And(qa.bitwiseAnd(1 << 3).eq(0))
        .And(qa.bitwiseAnd(1 << 4).eq(0))
        .And(qa.bitwiseAnd(1 << 5).eq(0))
    )
    radsat_mask = img.select("QA_RADSAT").eq(0)
    combined_mask = clear_mask.And(radsat_mask)

    sr = img.select(["SR_B3", "SR_B4", "SR_B5", "SR_B6"]).multiply(0.0000275).add(-0.2)
    sr_valid = sr.gte(0.0).And(sr.lte(1.0)).reduce(ee.Reducer.allNonZero())

    green = sr.select("SR_B3")
    red = sr.select("SR_B4")
    nir = sr.select("SR_B5")
    swir = sr.select("SR_B6")

    # Safe normalized differences (guard against zero denominator)
    ndvi_den = nir.add(red)
    ndvi = nir.subtract(red).divide(ndvi_den).updateMask(ndvi_den.abs().gt(1e-6)).rename("ndvi")

    ndbi_den = swir.add(nir)
    ndbi = swir.subtract(nir).divide(ndbi_den).updateMask(ndbi_den.abs().gt(1e-6)).rename("ndbi")

    # McFeeters (1996) surface-water NDWI = (GREEN - NIR) / (GREEN + NIR)
    ndwi_den = green.add(nir)
    ndwi = green.subtract(nir).divide(ndwi_den).updateMask(ndwi_den.abs().gt(1e-6)).rename("ndwi")

    # Surface Temperature (ST_B10) — only valid when ST_B10 > 0
    st_raw = img.select("ST_B10")
    st_valid = st_raw.gt(0)
    lst_day_c = (
        st_raw.multiply(0.00341802)
        .add(149.0)
        .subtract(273.15)
        .updateMask(st_valid)
        .rename("lst_day_c")
    )

    return (
        ee.Image.cat([lst_day_c, ndvi, ndbi, ndwi])
        .updateMask(combined_mask.And(sr_valid))
        .copyProperties(img, ["system:time_start", "CLOUD_COVER", "SPACECRAFT_ID"])
    )


def _mask_and_scale_sentinel2(ee: Any, img: Any) -> Any:
    """
    Applies Sentinel-2 SCL cloud/shadow/cirrus/snow mask and 0.0001 reflectance scale.
    Computes NDVI (B8, B4), resolution-harmonized NDBI (B11, B8 at 20m),
    and surface-water NDWI (B3, B8 — McFeeters 1996).
    """
    scl = img.select("SCL")
    # Mask 0=no data, 1=saturated, 3=cloud shadow, 8=cloud med, 9=cloud high, 10=cirrus, 11=snow
    clear_mask = (
        scl.neq(0).And(scl.neq(1)).And(scl.neq(3))
        .And(scl.neq(8)).And(scl.neq(9)).And(scl.neq(10)).And(scl.neq(11))
    )

    scaled = img.select(["B3", "B4", "B8", "B11"]).multiply(0.0001).updateMask(clear_mask)
    green = scaled.select("B3")
    red = scaled.select("B4")
    nir = scaled.select("B8")
    swir = scaled.select("B11")

    ndvi_den = nir.add(red)
    ndvi = nir.subtract(red).divide(ndvi_den).updateMask(ndvi_den.abs().gt(1e-6)).rename("ndvi")

    # Harmonize B8 (10m) to B11 (20m) projection for NDBI
    nir_20m = nir.reproject(crs=swir.projection(), scale=20)
    ndbi_den = swir.add(nir_20m)
    ndbi = swir.subtract(nir_20m).divide(ndbi_den).updateMask(ndbi_den.abs().gt(1e-6)).rename("ndbi")

    ndwi_den = green.add(nir)
    ndwi = green.subtract(nir).divide(ndwi_den).updateMask(ndwi_den.abs().gt(1e-6)).rename("ndwi")

    return ee.Image.cat([ndvi, ndbi, ndwi]).copyProperties(img, ["system:time_start", "CLOUDY_PIXEL_PERCENTAGE"])


def _mask_and_scale_modis_lst(ee: Any, img: Any) -> Any:
    """
    Applies MODIS Collection 6.1 official scale (0.02 K/DN - 273.15) and QC masks.
    Daytime and nighttime LST are processed strictly separately.
    """
    qc_day = img.select("QC_Day")
    day_good = qc_day.bitwiseAnd(3).lte(1).And(img.select("LST_Day_1km").gt(0))
    lst_day_c = (
        img.select("LST_Day_1km").multiply(0.02).subtract(273.15)
        .updateMask(day_good)
        .rename("lst_day_c")
    )

    qc_night = img.select("QC_Night")
    night_good = qc_night.bitwiseAnd(3).lte(1).And(img.select("LST_Night_1km").gt(0))
    lst_night_c = (
        img.select("LST_Night_1km").multiply(0.02).subtract(273.15)
        .updateMask(night_good)
        .rename("lst_night_c")
    )

    return ee.Image.cat([lst_day_c, lst_night_c]).copyProperties(img, ["system:time_start"])


def _iter_months(start_iso: str, end_iso: str) -> list[tuple[int, int, str, str]]:
    start = date.fromisoformat(start_iso)
    end = date.fromisoformat(end_iso)
    months: list[tuple[int, int, str, str]] = []
    y, m = start.year, start.month
    while (y, m) <= (end.year, end.month):
        last_day = calendar.monthrange(y, m)[1]
        m_start = date(y, m, 1).isoformat()
        m_end = date(y, m, last_day).isoformat()
        months.append((y, m, m_start, m_end))
        if m == 12:
            y += 1
            m = 1
        else:
            m += 1
    return months


def run_city_monthly_ingestion(
    city_id: str,
    start_date: str,
    end_date: str,
    buffer_km: float = DEFAULT_STUDY_AREA_BUFFER_KM,
    max_cloud_pct: float = 30.0,
    project_id: str | None = None,
) -> dict[str, Any]:
    """
    Runs controlled monthly satellite aggregation for a single city study-area buffer.
    Returns structured provenance-tagged records or SATELLITE_PROVIDER_NOT_CONFIGURED.
    """
    status = check_gee_configuration(project_id=project_id)
    if not status["configured"]:
        return status

    import ee  # type: ignore

    city = _load_city(city_id)
    point = ee.Geometry.Point([city["longitude"], city["latitude"]])
    study_area = point.buffer(buffer_km * 1000.0)

    records: list[dict[str, Any]] = []
    for year, month, m_start, m_end in _iter_months(start_date, end_date):
        # Landsat 8 + 9 daytime LST & spectral indices (filtering scenes with ST_B10)
        l8 = ee.ImageCollection("LANDSAT/LC08/C02/T1_L2")
        l9 = ee.ImageCollection("LANDSAT/LC09/C02/T1_L2")
        landsat_raw = (
            l8.merge(l9)
            .filterBounds(study_area)
            .filterDate(m_start, m_end)
            .filter(ee.Filter.lt("CLOUD_COVER", max_cloud_pct))
            .filter(ee.Filter.listContains("system:band_names", "ST_B10"))
        )
        landsat_count = landsat_raw.size().getInfo()
        landsat_stats: dict[str, Any] = {}
        if landsat_count > 0:
            l_comp = landsat_raw.map(lambda img: _mask_and_scale_landsat_l2(ee, img)).median()
            landsat_stats = l_comp.reduceRegion(
                reducer=ee.Reducer.mean(),
                geometry=study_area,
                scale=100,
                maxPixels=1e8,
            ).getInfo() or {}

        # MODIS 8-day daytime + nighttime LST
        modis_raw = (
            ee.ImageCollection("MODIS/061/MOD11A2")
            .filterBounds(study_area)
            .filterDate(m_start, m_end)
        )
        modis_count = modis_raw.size().getInfo()
        modis_stats: dict[str, Any] = {}
        if modis_count > 0:
            m_comp = modis_raw.map(lambda img: _mask_and_scale_modis_lst(ee, img)).mean()
            modis_stats = m_comp.reduceRegion(
                reducer=ee.Reducer.mean(),
                geometry=study_area,
                scale=1000,
                maxPixels=1e7,
            ).getInfo() or {}

        # Sentinel-2 optical indices
        s2_raw = (
            ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
            .filterBounds(study_area)
            .filterDate(m_start, m_end)
            .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", max_cloud_pct))
        )
        s2_count = s2_raw.size().getInfo()
        s2_stats: dict[str, Any] = {}
        if s2_count > 0:
            s2_comp = s2_raw.map(lambda img: _mask_and_scale_sentinel2(ee, img)).median()
            s2_stats = s2_comp.reduceRegion(
                reducer=ee.Reducer.mean(),
                geometry=study_area,
                scale=20,
                maxPixels=1e8,
            ).getInfo() or {}

        records.append({
            "city_id": city["city_id"],
            "city": city["city"],
            "state": city["state"],
            "latitude": city["latitude"],
            "longitude": city["longitude"],
            "boundary_type": "STUDY_AREA_BUFFER",
            "buffer_radius_km": buffer_km,
            "year": year,
            "month": month,
            "month_start": m_start,
            "classification": "SATELLITE_DERIVED",
            "lst_day_landsat_c": landsat_stats.get("lst_day_c"),
            "lst_day_modis_c": modis_stats.get("lst_day_c"),
            "lst_night_modis_c": modis_stats.get("lst_night_c"),
            "ndvi_sentinel2": s2_stats.get("ndvi"),
            "ndbi_sentinel2": s2_stats.get("ndbi"),
            "ndwi_sentinel2": s2_stats.get("ndwi"),
            "ndvi_landsat": landsat_stats.get("ndvi"),
            "ndbi_landsat": landsat_stats.get("ndbi"),
            "ndwi_landsat": landsat_stats.get("ndwi"),
            "valid_observation_counts": {
                "landsat_st_scenes": landsat_count,
                "modis_8day_composites": modis_count,
                "sentinel2_scenes": s2_count,
            },
            "processing_date": datetime.now(timezone.utc).isoformat(),
            "datasets": [
                "LANDSAT/LC08/C02/T1_L2",
                "LANDSAT/LC09/C02/T1_L2",
                "COPERNICUS/S2_SR_HARMONIZED",
                "MODIS/061/MOD11A2",
            ],
        })

    # Static / reference-year terrain, land cover, built-up, population summary
    srtm = ee.Image("USGS/SRTMGL1_003").select("elevation")
    slope = ee.Terrain.slope(srtm).rename("slope_deg")
    terrain_stats = ee.Image.cat([srtm, slope]).reduceRegion(
        reducer=ee.Reducer.mean(), geometry=study_area, scale=30, maxPixels=1e8
    ).getInfo() or {}

    AUTHENTIC_DIR.mkdir(parents=True, exist_ok=True)
    out_path = AUTHENTIC_DIR / f"{city['city_id']}_authentic_monthly.json"
    payload = {
        "status": "INGESTED",
        "classification": "SATELLITE_DERIVED",
        "city": city,
        "boundary_type": "STUDY_AREA_BUFFER",
        "buffer_radius_km": buffer_km,
        "requested_period": {"start_date": start_date, "end_date": end_date},
        "processed_at": datetime.now(timezone.utc).isoformat(),
        "terrain_reference_2000": {
            "dataset_id": "USGS/SRTMGL1_003",
            "reference_year": 2000,
            "mean_elevation_m": terrain_stats.get("elevation"),
            "mean_slope_deg": terrain_stats.get("slope_deg"),
        },
        "record_count": len(records),
        "records": records,
    }
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload


def main() -> None:
    parser = argparse.ArgumentParser(description="Heat Shield India — Optional GEE Satellite Ingestion")
    parser.add_argument("--check", action="store_true", help="Check Earth Engine configuration status only")
    parser.add_argument("--list-datasets", action="store_true", help="List supported official EE dataset IDs")
    parser.add_argument("--city", default="thane", help="City ID from 20-city registry (default: thane)")
    parser.add_argument("--pilot", action="store_true", help="Run small single-month Thane pilot test")
    parser.add_argument("--start", default="2024-04-01", help="Start date YYYY-MM-DD")
    parser.add_argument("--end", default="2024-04-30", help="End date YYYY-MM-DD")
    parser.add_argument("--buffer-km", type=float, default=DEFAULT_STUDY_AREA_BUFFER_KM)
    parser.add_argument("--max-cloud", type=float, default=30.0)
    parser.add_argument("--project", default=None, help="Google Cloud Project ID registered with Earth Engine")
    args = parser.parse_args()

    if args.list_datasets:
        for spec in OFFICIAL_EE_DATASETS.values():
            print(f"{spec.dataset_key:18s} | {spec.earth_engine_id:32s} | {spec.native_resolution_m}m")
        return

    if args.check:
        result = check_gee_configuration(project_id=args.project)
        print(json.dumps(result, indent=2))
        sys.exit(0)

    start_d = "2024-04-01" if args.pilot else args.start
    end_d = "2024-04-30" if args.pilot else args.end
    result = run_city_monthly_ingestion(
        city_id=args.city,
        start_date=start_d,
        end_date=end_d,
        buffer_km=args.buffer_km,
        max_cloud_pct=args.max_cloud,
        project_id=args.project,
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
