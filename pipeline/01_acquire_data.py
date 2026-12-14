"""
Stage 01 - Satellite data acquisition & Land Surface Temperature retrieval.

Pulls, for the configured city and hot-season window:
  * Landsat 8/9 Collection-2 Level-2 -> LST (Kelvin -> Celsius) via the ST_B10 band
  * Sentinel-2 SR -> NDVI, NDBI, albedo
  * ERA5-Land -> 2 m air temperature & relative humidity
and rasterises them onto a ~1 km grid, writing a per-cell feature table.

Requires a Google Earth Engine account:  `earthengine authenticate`

Run:  python 01_acquire_data.py --city mumbai
Output: output/<city>_features.parquet
"""
from __future__ import annotations

import argparse
import os

import pandas as pd

from config import CITIES, OUTPUT_DIR


def _init_ee():
    import ee

    try:
        ee.Initialize()
    except Exception:
        ee.Authenticate()
        ee.Initialize()
    return ee


def _mask_l2_clouds(img):
    """Mask clouds/shadows using the Landsat C2 QA_PIXEL bitmask."""
    qa = img.select("QA_PIXEL")
    # bits 3 (cloud) and 4 (cloud shadow)
    cloud = qa.bitwiseAnd(1 << 3).eq(0)
    shadow = qa.bitwiseAnd(1 << 4).eq(0)
    return img.updateMask(cloud).updateMask(shadow)


def build_lst_collection(ee, geom, start, end, max_cloud):
    """Median LST (deg C) composite from Landsat 8/9 surface temperature band."""
    col = (
        ee.ImageCollection("LANDSAT/LC08/C02/T1_L2")
        .merge(ee.ImageCollection("LANDSAT/LC09/C02/T1_L2"))
        .filterBounds(geom)
        .filterDate(start, end)
        .filter(ee.Filter.lt("CLOUD_COVER", max_cloud))
        .map(_mask_l2_clouds)
    )

    def to_celsius(img):
        # ST_B10 scale/offset per Landsat C2 L2 spec, Kelvin -> Celsius
        lst = img.select("ST_B10").multiply(0.00341802).add(149.0).subtract(273.15)
        return lst.rename("lst").copyProperties(img, ["system:time_start"])

    return col.map(to_celsius).median().rename("lst")


def build_optical(ee, geom, start, end, max_cloud):
    """NDVI, NDBI and a broadband albedo proxy from Sentinel-2 SR."""
    s2 = (
        ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
        .filterBounds(geom)
        .filterDate(start, end)
        .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", max_cloud))
        .median()
    )
    ndvi = s2.normalizedDifference(["B8", "B4"]).rename("ndvi")
    ndbi = s2.normalizedDifference(["B11", "B8"]).rename("ndbi")
    # Liang (2001) broadband albedo approximation (subset of terms)
    albedo = (
        s2.select("B2").multiply(0.356)
        .add(s2.select("B4").multiply(0.130))
        .add(s2.select("B8").multiply(0.373))
        .add(s2.select("B11").multiply(0.085))
        .add(s2.select("B12").multiply(0.072))
        .subtract(0.0018)
        .divide(10000)
        .rename("albedo")
    )
    return ndvi.addBands(ndbi).addBands(albedo)


def build_era5(ee, geom, start, end):
    """2 m air temperature (deg C) and relative humidity (%) from ERA5-Land."""
    era = (
        ee.ImageCollection("ECMWF/ERA5_LAND/HOURLY")
        .filterBounds(geom)
        .filterDate(start, end)
        .select(["temperature_2m", "dewpoint_temperature_2m"])
        .mean()
    )
    tair = era.select("temperature_2m").subtract(273.15).rename("air_temp")
    tdew = era.select("dewpoint_temperature_2m").subtract(273.15)
    # August-Roche-Magnus RH from T and Td
    import math  # noqa: F401  (used symbolically in the ee expression below)

    rh = tair.expression(
        "100 * (exp((17.625 * td) / (243.04 + td)) / exp((17.625 * t) / (243.04 + t)))",
        {"td": tdew, "t": tair},
    ).rename("humidity")
    return tair.addBands(rh)


def main(city_key: str):
    ee = _init_ee()
    cfg = CITIES[city_key]
    geom = ee.Geometry.Rectangle(list(cfg.bbox))

    print(f"[HeatShield] Acquiring imagery for {cfg.name} ({cfg.start_date}..{cfg.end_date})")
    lst = build_lst_collection(ee, geom, cfg.start_date, cfg.end_date, cfg.max_cloud_pct)
    optical = build_optical(ee, geom, cfg.start_date, cfg.end_date, cfg.max_cloud_pct)
    era5 = build_era5(ee, geom, cfg.start_date, cfg.end_date)

    stack = lst.addBands(optical).addBands(era5)

    # Aggregate to the analysis grid.
    grid = geom.coveringGrid(ee.Projection("EPSG:4326"), cfg.cell_size_m / 111320.0)
    reduced = stack.reduceRegions(
        collection=grid,
        reducer=ee.Reducer.mean(),
        scale=cfg.cell_size_m,
    )

    print("[HeatShield] Downloading per-cell feature table from Earth Engine ...")
    rows = reduced.getInfo()["features"]
    records = []
    for i, f in enumerate(rows):
        p = f["properties"]
        centroid = ee.Geometry(f["geometry"]).centroid(1).coordinates().getInfo()
        records.append(
            {
                "id": str(i),
                "lon": round(centroid[0], 4),
                "lat": round(centroid[1], 4),
                "lst": p.get("lst"),
                "ndvi": p.get("ndvi"),
                "ndbi": p.get("ndbi"),
                "albedo": p.get("albedo"),
                "air_temp": p.get("air_temp"),
                "humidity": p.get("humidity"),
            }
        )

    df = pd.DataFrame.from_records(records).dropna(subset=["lst"])
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    out = os.path.join(OUTPUT_DIR, f"{city_key}_features.parquet")
    df.to_parquet(out, index=False)
    print(f"[HeatShield] Wrote {len(df)} cells -> {out}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--city", default="mumbai", choices=list(CITIES))
    main(ap.parse_args().city)
