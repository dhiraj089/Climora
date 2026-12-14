"""
Heat Shield India — Phase 4 Local Satellite & Geospatial Data Foundation Pipeline.

Runs with Python standard library only (no paid cloud services, no external API calls).
Reads `Weather Data/Weather Data.csv` strictly read-only without modifying the original file.

Responsibilities:
  1. Extract and validate monthly satellite index proxies (LST Day/Night, NDVI, NDBI, NDWI)
     for all 20 Indian cities across 2021-01-01 to 2025-12-31 (1,200 monthly records).
  2. Preserve the `SYNTHETIC` classification and provenance metadata unchanged.
  3. Generate `data/satellite/metadata/validation_report.json`.
  4. Maintain strictly separated storage directories under `data/satellite/`:
       - `synthetic/`  : extracted synthetic development proxy table
       - `authentic/`  : authentic satellite observations (empty/unconfigured until GEE runs)
       - `processed/`  : study-area buffer GeoJSONs & Thane 1 km pilot grid schema
       - `models/`     : Phase 5 leakage-free ML feature join manifest
       - `metadata/`   : dataset catalog & validation report

DATA INTEGRITY GUARANTEES:
  - Original `Weather Data/` files are NEVER modified.
  - Questionable data is flagged in the validation report, NEVER silently altered.
  - Synthetic city-level values are NEVER subdivided into locality or grid cells.
  - Daily satellite observations are NEVER invented from monthly records.
  - Circular city study-area buffers are explicitly labeled `STUDY_AREA_BUFFER`,
    NEVER official municipal boundaries.
"""
from __future__ import annotations

import csv
import json
import math
import statistics
from collections import defaultdict
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

from satellite_config import (
    DEFAULT_STUDY_AREA_BUFFER_KM,
    export_dataset_catalog_dict,
)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
WEATHER_CSV_PATH = PROJECT_ROOT / "Weather Data" / "Weather Data.csv"

SAT_ROOT = PROJECT_ROOT / "data" / "satellite"
SYNTHETIC_DIR = SAT_ROOT / "synthetic"
AUTHENTIC_DIR = SAT_ROOT / "authentic"
PROCESSED_DIR = SAT_ROOT / "processed"
MODELS_DIR = SAT_ROOT / "models"
METADATA_DIR = SAT_ROOT / "metadata"

EXPECTED_CITIES = [
    "Thane", "Mumbai", "Delhi", "Pune", "Ahmedabad",
    "Surat", "Nagpur", "Bengaluru", "Chennai", "Hyderabad",
    "Kolkata", "Jaipur", "Lucknow", "Patna", "Bhopal",
    "Indore", "Bhubaneswar", "Guwahati", "Kochi", "Chandigarh",
]

REQUIRED_SATELLITE_COLUMNS = [
    "city_id",
    "city",
    "state",
    "country",
    "latitude",
    "longitude",
    "year",
    "month",
    "month_start",
    "days_in_month",
    "lst_day_mean_c",
    "lst_night_mean_c",
    "ndvi",
    "ndbi",
    "ndwi",
    "data_status",
    "source",
]

INDIA_LAT_MIN, INDIA_LAT_MAX = 6.0, 38.0
INDIA_LON_MIN, INDIA_LON_MAX = 68.0, 98.0
PLAUSIBLE_LST_MIN_C, PLAUSIBLE_LST_MAX_C = -15.0, 75.0


def _ensure_dirs() -> None:
    for d in (SYNTHETIC_DIR, AUTHENTIC_DIR, PROCESSED_DIR, MODELS_DIR, METADATA_DIR):
        d.mkdir(parents=True, exist_ok=True)


def _parse_finite_float(raw: str) -> float | None:
    if raw is None or raw.strip() == "":
        return None
    try:
        val = float(raw)
    except ValueError:
        return None
    return val if math.isfinite(val) else None


def _summarize_series(values: list[float]) -> dict[str, Any]:
    if not values:
        return {"count": 0, "min": None, "max": None, "mean": None, "median": None, "stdev": None}
    return {
        "count": len(values),
        "min": round(min(values), 4),
        "max": round(max(values), 4),
        "mean": round(statistics.mean(values), 4),
        "median": round(statistics.median(values), 4),
        "stdev": round(statistics.stdev(values), 4) if len(values) > 1 else 0.0,
    }


def _build_circle_polygon(lon: float, lat: float, radius_km: float, vertices: int = 36) -> list[list[float]]:
    """Approximates a circular study-area buffer polygon in WGS84 degrees."""
    lat_deg_per_km = 1.0 / 111.32
    lon_deg_per_km = 1.0 / (111.32 * max(math.cos(math.radians(lat)), 0.1))
    ring: list[list[float]] = []
    for i in range(vertices):
        angle = 2.0 * math.pi * (i / vertices)
        d_lat = radius_km * math.sin(angle) * lat_deg_per_km
        d_lon = radius_km * math.cos(angle) * lon_deg_per_km
        ring.append([round(lon + d_lon, 6), round(lat + d_lat, 6)])
    ring.append(ring[0])
    return ring


def _build_thane_pilot_grid_geojson(center_lat: float, center_lon: float, half_span_km: float = 5.0, cell_km: float = 1.0) -> dict[str, Any]:
    """
    Constructs a 1 km x 1 km spatial grid geometry specification for the Thane pilot study area.
    All satellite and geospatial observation fields are explicitly `null` with `UNAVAILABLE`
    classification because authentic satellite rasters have not yet been ingested.
    NEVER subdivides synthetic city-level values into grid cells.
    """
    lat_step = cell_km / 111.32
    lon_step = cell_km / (111.32 * math.cos(math.radians(center_lat)))
    steps = int(round((2.0 * half_span_km) / cell_km))
    start_lat = center_lat - (steps / 2.0) * lat_step
    start_lon = center_lon - (steps / 2.0) * lon_step

    features: list[dict[str, Any]] = []
    for r in range(steps):
        for c in range(steps):
            min_lat = start_lat + r * lat_step
            max_lat = min_lat + lat_step
            min_lon = start_lon + c * lon_step
            max_lon = min_lon + lon_step
            cell_lat = round((min_lat + max_lat) / 2.0, 6)
            cell_lon = round((min_lon + max_lon) / 2.0, 6)
            grid_id = f"thane_1km_r{r:02d}_c{c:02d}"
            features.append({
                "type": "Feature",
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[
                        [round(min_lon, 6), round(min_lat, 6)],
                        [round(max_lon, 6), round(min_lat, 6)],
                        [round(max_lon, 6), round(max_lat, 6)],
                        [round(min_lon, 6), round(max_lat, 6)],
                        [round(min_lon, 6), round(min_lat, 6)],
                    ]],
                },
                "properties": {
                    "grid_id": grid_id,
                    "city_id": "thane",
                    "city": "Thane",
                    "state": "Maharashtra",
                    "coverage_level": "SPATIAL_GRID",
                    "boundary_type": "STUDY_AREA_GRID_1KM",
                    "resolution_m": 1000,
                    "latitude": cell_lat,
                    "longitude": cell_lon,
                    "observation_period": None,
                    "lst_day_c": None,
                    "lst_night_c": None,
                    "ndvi": None,
                    "ndbi": None,
                    "ndwi": None,
                    "elevation_m": None,
                    "slope_deg": None,
                    "land_cover_class": None,
                    "population_estimate": None,
                    "data_classification": "UNAVAILABLE",
                    "quality_flags": ["AUTHENTIC_SATELLITE_DATA_NOT_YET_INGESTED"],
                    "source_metadata": {
                        "note": "Empty 1 km grid template awaiting authentic Earth Engine raster ingestion. Synthetic city-level values are intentionally NOT disaggregating into grid cells.",
                    },
                },
            })

    return {
        "type": "FeatureCollection",
        "metadata": {
            "grid_name": "Thane 1 km Pilot Analysis Grid",
            "city_id": "thane",
            "state": "Maharashtra",
            "coverage_level": "SPATIAL_GRID",
            "boundary_type": "STUDY_AREA_GRID_1KM",
            "resolution_m": 1000,
            "cell_count": len(features),
            "data_classification": "UNAVAILABLE",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "limitations": [
                "Study-area grid centered on Thane coordinates (19.2183, 72.9781); NOT an official Thane Municipal Corporation ward boundary.",
                "Grid cells contain null environmental metrics until authentic satellite rasters are ingested.",
                "City-level SYNTHETIC Weather Data values are never subdivided into locality or grid cells.",
            ],
        },
        "features": features,
    }


def validate_and_extract_satellite_indices() -> tuple[dict[str, Any], list[dict[str, Any]], dict[str, dict[str, Any]]]:
    """Reads and validates satellite index columns from Weather Data/Weather Data.csv."""
    if not WEATHER_CSV_PATH.exists():
        raise FileNotFoundError(f"Expected dataset not found at {WEATHER_CSV_PATH}")

    extracted_rows: list[dict[str, Any]] = []
    city_registry: dict[str, dict[str, Any]] = {}
    seen_keys: set[tuple[str, int, int]] = set()
    duplicate_keys: list[str] = []
    missing_values: dict[str, int] = defaultdict(int)
    anomalies: list[dict[str, Any]] = []

    values_by_var: dict[str, list[float]] = defaultdict(list)
    city_month_counts: dict[str, int] = defaultdict(int)
    statuses_found: set[str] = set()
    sources_found: set[str] = set()
    dates_found: list[str] = []

    checks = {
        "ndvi_range_pass": True,
        "ndbi_range_pass": True,
        "ndwi_range_pass": True,
        "lst_finite_and_plausible_pass": True,
        "lst_day_gte_night_pass": True,
        "valid_dates_pass": True,
        "valid_india_coordinates_pass": True,
        "no_duplicates_pass": True,
        "no_missing_values_pass": True,
        "consistent_synthetic_classification_pass": True,
        "all_20_cities_present_pass": True,
        "expected_1200_records_pass": True,
    }

    with WEATHER_CSV_PATH.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        header = reader.fieldnames or []
        missing_cols = [c for c in REQUIRED_SATELLITE_COLUMNS if c not in header]
        if missing_cols:
            raise ValueError(f"Missing required satellite columns in Weather Data.csv: {missing_cols}")

        for row_idx, row in enumerate(reader, start=2):
            for col in REQUIRED_SATELLITE_COLUMNS:
                if row.get(col) is None or str(row.get(col)).strip() == "":
                    missing_values[col] += 1
                    checks["no_missing_values_pass"] = False

            city_id = (row.get("city_id") or "").strip().lower()
            city = (row.get("city") or "").strip()
            state = (row.get("state") or "").strip()
            country = (row.get("country") or "").strip()
            data_status = (row.get("data_status") or "").strip()
            source = (row.get("source") or "").strip()

            statuses_found.add(data_status)
            sources_found.add(source)
            if data_status != "SYNTHETIC":
                checks["consistent_synthetic_classification_pass"] = False
                anomalies.append({"row": row_idx, "check": "data_status", "value": data_status})

            lat = _parse_finite_float(row.get("latitude", ""))
            lon = _parse_finite_float(row.get("longitude", ""))
            if lat is None or lon is None or not (INDIA_LAT_MIN <= lat <= INDIA_LAT_MAX and INDIA_LON_MIN <= lon <= INDIA_LON_MAX):
                checks["valid_india_coordinates_pass"] = False
                anomalies.append({"row": row_idx, "check": "coordinates", "lat": lat, "lon": lon})

            try:
                year = int(row["year"])
                month = int(row["month"])
                days_in_month = int(row["days_in_month"])
                month_start = (row.get("month_start") or "").strip()
                parsed_date = date.fromisoformat(month_start)
                if parsed_date.year != year or parsed_date.month != month or parsed_date.day != 1:
                    checks["valid_dates_pass"] = False
                    anomalies.append({"row": row_idx, "check": "date_mismatch", "month_start": month_start})
                if not (date(2021, 1, 1) <= parsed_date <= date(2025, 12, 31)):
                    checks["valid_dates_pass"] = False
                    anomalies.append({"row": row_idx, "check": "date_out_of_range", "month_start": month_start})
                dates_found.append(month_start)
            except Exception:
                checks["valid_dates_pass"] = False
                year, month, days_in_month, month_start = -1, -1, -1, row.get("month_start", "")
                anomalies.append({"row": row_idx, "check": "invalid_date", "raw": month_start})

            key = (city_id, year, month)
            if key in seen_keys:
                checks["no_duplicates_pass"] = False
                duplicate_keys.append(f"{city_id}:{year}-{month:02d}")
            seen_keys.add(key)
            city_month_counts[city_id] += 1

            lst_day = _parse_finite_float(row.get("lst_day_mean_c", ""))
            lst_night = _parse_finite_float(row.get("lst_night_mean_c", ""))
            ndvi = _parse_finite_float(row.get("ndvi", ""))
            ndbi = _parse_finite_float(row.get("ndbi", ""))
            ndwi = _parse_finite_float(row.get("ndwi", ""))

            for col_name, val in (("lst_day_mean_c", lst_day), ("lst_night_mean_c", lst_night)):
                if val is None or not (PLAUSIBLE_LST_MIN_C <= val <= PLAUSIBLE_LST_MAX_C):
                    checks["lst_finite_and_plausible_pass"] = False
                    anomalies.append({"row": row_idx, "check": col_name, "value": val})
                else:
                    values_by_var[col_name].append(val)

            if lst_day is not None and lst_night is not None and lst_day < lst_night:
                checks["lst_day_gte_night_pass"] = False
                anomalies.append({
                    "row": row_idx,
                    "check": "lst_day_lt_night",
                    "city_id": city_id,
                    "month_start": month_start,
                    "lst_day_mean_c": lst_day,
                    "lst_night_mean_c": lst_night,
                })

            for idx_name, val, check_key in (
                ("ndvi", ndvi, "ndvi_range_pass"),
                ("ndbi", ndbi, "ndbi_range_pass"),
                ("ndwi", ndwi, "ndwi_range_pass"),
            ):
                if val is None or not (-1.0 <= val <= 1.0):
                    checks[check_key] = False
                    anomalies.append({"row": row_idx, "check": idx_name, "value": val})
                else:
                    values_by_var[idx_name].append(val)

            if city_id not in city_registry and lat is not None and lon is not None:
                city_registry[city_id] = {
                    "city_id": city_id,
                    "city": city,
                    "state": state,
                    "country": country,
                    "latitude": lat,
                    "longitude": lon,
                }

            extracted_rows.append({
                "city_id": city_id,
                "city": city,
                "state": state,
                "country": country,
                "latitude": lat,
                "longitude": lon,
                "year": year,
                "month": month,
                "month_start": month_start,
                "days_in_month": days_in_month,
                "lst_day_mean_c": lst_day,
                "lst_night_mean_c": lst_night,
                "ndvi": ndvi,
                "ndbi": ndbi,
                "ndwi": ndwi,
                "data_status": data_status,
                "source": source,
            })

    found_city_names = {c["city"] for c in city_registry.values()}
    missing_cities = [c for c in EXPECTED_CITIES if c not in found_city_names]
    if missing_cities or len(city_registry) != 20:
        checks["all_20_cities_present_pass"] = False
    if len(extracted_rows) != 1200:
        checks["expected_1200_records_pass"] = False

    overall_passed = all(checks.values())

    report: dict[str, Any] = {
        "schema_version": "phase4-satellite-validation-v1",
        "validated_at": datetime.now(timezone.utc).isoformat(),
        "source_file": "Weather Data/Weather Data.csv",
        "original_file_modified": False,
        "overall_status": "PASSED" if overall_passed else "FAILED_WITH_WARNINGS",
        "record_count": len(extracted_rows),
        "city_count": len(city_registry),
        "expected_city_count": 20,
        "missing_cities": missing_cities,
        "months_per_city": dict(sorted(city_month_counts.items())),
        "date_range": {
            "min_month_start": min(dates_found) if dates_found else None,
            "max_month_start": max(dates_found) if dates_found else None,
        },
        "classifications_found": sorted(statuses_found),
        "sources_found": sorted(sources_found),
        "temperature_units": "degC (verified plausible range -15 to 75 degC)",
        "checks": checks,
        "missing_values_by_column": dict(missing_values),
        "duplicate_keys": duplicate_keys,
        "anomaly_count": len(anomalies),
        "anomalies_sample": anomalies[:25],
        "variable_statistics": {
            var: _summarize_series(vals) for var, vals in values_by_var.items()
        },
        "provenance_warning": (
            "All 1,200 validated monthly records are classified as SYNTHETIC development proxies "
            "(HeatShield synthetic generator v1). They are NOT authentic satellite observations, "
            "must NOT be disaggregated to locality/street level, and must NOT be interpolated into "
            "synthetic daily satellite measurements."
        ),
    }

    return report, extracted_rows, city_registry


def write_outputs(
    report: dict[str, Any],
    extracted_rows: list[dict[str, Any]],
    city_registry: dict[str, dict[str, Any]],
) -> None:
    _ensure_dirs()

    # 1. Synthetic extracted satellite-index CSV (preserving SYNTHETIC provenance)
    out_csv = SYNTHETIC_DIR / "monthly_satellite_indices.csv"
    with out_csv.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=REQUIRED_SATELLITE_COLUMNS)
        writer.writeheader()
        writer.writerows(extracted_rows)

    # 2. Validation report
    (METADATA_DIR / "validation_report.json").write_text(
        json.dumps(report, indent=2), encoding="utf-8"
    )

    # 3. Official dataset catalog metadata
    (METADATA_DIR / "dataset_catalog.json").write_text(
        json.dumps(export_dataset_catalog_dict(), indent=2), encoding="utf-8"
    )

    # 4. Authentic satellite store status manifest (never fabricated)
    authentic_manifest_path = AUTHENTIC_DIR / "authentic_status.json"
    if not authentic_manifest_path.exists():
        authentic_manifest = {
            "provider": "Google Earth Engine (earthengine-api)",
            "status": "SATELLITE_PROVIDER_NOT_CONFIGURED",
            "classification": "UNAVAILABLE",
            "ingested_observations_count": 0,
            "last_checked_at": datetime.now(timezone.utc).isoformat(),
            "note": (
                "No authentic satellite observations have been ingested yet. "
                "Follow docs/SATELLITE_SETUP.md to configure Google Earth Engine "
                "and run pipeline/gee_satellite_ingestion.py --city thane --pilot."
            ),
        }
        authentic_manifest_path.write_text(
            json.dumps(authentic_manifest, indent=2), encoding="utf-8"
        )

    # 5. Study-area buffer GeoJSON for all 20 cities (explicitly STUDY_AREA_BUFFER, NOT municipal boundaries)
    buffer_features = []
    for city in city_registry.values():
        ring = _build_circle_polygon(
            city["longitude"], city["latitude"], DEFAULT_STUDY_AREA_BUFFER_KM
        )
        buffer_features.append({
            "type": "Feature",
            "geometry": {"type": "Polygon", "coordinates": [ring]},
            "properties": {
                "city_id": city["city_id"],
                "city": city["city"],
                "state": city["state"],
                "country": city["country"],
                "center_latitude": city["latitude"],
                "center_longitude": city["longitude"],
                "coverage_level": "CITY",
                "boundary_type": "STUDY_AREA_BUFFER",
                "buffer_radius_km": DEFAULT_STUDY_AREA_BUFFER_KM,
                "is_official_municipal_boundary": False,
                "boundary_disclaimer": (
                    f"Circular {DEFAULT_STUDY_AREA_BUFFER_KM} km study-area buffer around city-center "
                    "coordinates for remote sensing aggregation; NOT an official municipal boundary."
                ),
            },
        })

    study_areas_geojson = {
        "type": "FeatureCollection",
        "metadata": {
            "name": "Heat Shield India — 20-City Remote Sensing Study-Area Buffers",
            "boundary_type": "STUDY_AREA_BUFFER",
            "is_official_municipal_boundary": False,
            "buffer_radius_km": DEFAULT_STUDY_AREA_BUFFER_KM,
            "city_count": len(buffer_features),
            "generated_at": datetime.now(timezone.utc).isoformat(),
        },
        "features": buffer_features,
    }
    (PROCESSED_DIR / "city_study_area_buffers.geojson").write_text(
        json.dumps(study_areas_geojson, indent=2), encoding="utf-8"
    )

    # 6. Thane pilot 1 km spatial grid template (all metrics null / UNAVAILABLE)
    thane = city_registry.get("thane", {"latitude": 19.2183, "longitude": 72.9781})
    thane_grid = _build_thane_pilot_grid_geojson(thane["latitude"], thane["longitude"])
    (PROCESSED_DIR / "thane_pilot_grid_1km.geojson").write_text(
        json.dumps(thane_grid, indent=2), encoding="utf-8"
    )

    # 7. Phase 5 ML feature join contract (temporal leakage prevention)
    ml_feature_schema = {
        "schema_version": "phase4-ml-feature-contract-v1",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "training_status": "PREPARATION_ONLY_NO_MODELS_TRAINED_IN_PHASE_4",
        "target_phase": "Phase 5 (Experimental Machine Learning)",
        "spatial_join_key": ["city_id", "grid_id (when spatial rasters exist)"],
        "temporal_join_key": ["year", "month", "month_start"],
        "leakage_prevention_rules": [
            "Chronological splits only: Train (2021-2023), Validation (2024), Test (2025).",
            "Satellite features for period t must have acquisition_date <= end of period t.",
            "Future satellite observations (t + k, k > 0) must NEVER be joined to predict period t.",
            "Static reference-year layers (SRTM 2000, WorldCover 2021, GHSL epochs) must carry explicit reference_year metadata.",
            "Synthetic training features must NEVER be reported as verified real-world model accuracy.",
        ],
        "feature_groups": {
            "meteorological": [
                {"name": "air_temp_mean_c", "unit": "degC", "current_source": "SYNTHETIC / Live Open-Meteo"},
                {"name": "humidity_mean_pct", "unit": "%", "current_source": "SYNTHETIC / Live Open-Meteo"},
                {"name": "solar_radiation_mean_mj_m2_day", "unit": "MJ/m2/day", "current_source": "SYNTHETIC / Live Open-Meteo"},
                {"name": "wind_speed_mean_kmh", "unit": "km/h", "current_source": "SYNTHETIC / Live Open-Meteo"},
                {"name": "rainfall_total_mm", "unit": "mm", "current_source": "SYNTHETIC / Live Open-Meteo"},
            ],
            "satellite_indices": [
                {"name": "lst_day_mean_c", "unit": "degC", "current_source": "SYNTHETIC (2021-2025) / Future Landsat+MODIS"},
                {"name": "lst_night_mean_c", "unit": "degC", "current_source": "SYNTHETIC (2021-2025) / Future MODIS"},
                {"name": "ndvi", "unit": "index [-1, 1]", "current_source": "SYNTHETIC (2021-2025) / Future Sentinel-2+Landsat+MODIS"},
                {"name": "ndbi", "unit": "index [-1, 1]", "current_source": "SYNTHETIC (2021-2025) / Future Sentinel-2+Landsat"},
                {"name": "ndwi", "unit": "index [-1, 1]", "current_source": "SYNTHETIC (2021-2025) / Future Sentinel-2+Landsat"},
            ],
            "terrain_and_geospatial": [
                {"name": "elevation_m", "unit": "m", "current_source": "UNAVAILABLE (Future USGS/SRTMGL1_003)"},
                {"name": "slope_deg", "unit": "degrees", "current_source": "UNAVAILABLE (Future SRTM derived)"},
                {"name": "land_cover_fractions", "unit": "fraction [0, 1]", "current_source": "UNAVAILABLE (Future ESA/WorldCover/v200)"},
                {"name": "built_up_surface_m2", "unit": "m^2", "current_source": "UNAVAILABLE (Future JRC/GHSL/P2023A/GHS_BUILT_S)"},
                {"name": "population_exposure_count", "unit": "persons/cell", "current_source": "UNAVAILABLE (Future JRC/GHSL/P2023A/GHS_POP)"},
            ],
            "seasonal_temporal": [
                {"name": "month_sin", "unit": "dimensionless", "formula": "sin(2*pi*month/12)"},
                {"name": "month_cos", "unit": "dimensionless", "formula": "cos(2*pi*month/12)"},
                {"name": "imd_season", "unit": "categorical", "values": ["winter", "pre_monsoon", "monsoon", "post_monsoon"]},
            ],
        },
    }
    (MODELS_DIR / "ml_feature_schema.json").write_text(
        json.dumps(ml_feature_schema, indent=2), encoding="utf-8"
    )


def main() -> None:
    report, rows, city_registry = validate_and_extract_satellite_indices()
    write_outputs(report, rows, city_registry)
    print(f"[HeatShield Phase 4] Validation status : {report['overall_status']}")
    print(f"[HeatShield Phase 4] Records validated : {report['record_count']} ({report['city_count']} cities)")
    print(f"[HeatShield Phase 4] Date range        : {report['date_range']['min_month_start']} to {report['date_range']['max_month_start']}")
    print(f"[HeatShield Phase 4] Classifications   : {', '.join(report['classifications_found'])}")
    print(f"[HeatShield Phase 4] Anomalies         : {report['anomaly_count']}")
    print(f"[HeatShield Phase 4] Artifacts written : {SAT_ROOT}")


if __name__ == "__main__":
    main()
