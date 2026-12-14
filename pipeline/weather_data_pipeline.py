"""
Heat Shield — Phase 2 Centralized Weather Data Pipeline.

Validates the provided synthetic 5-year Indian cities weather dataset
(`Weather Data/Weather Data.csv` and `Weather Data/weather_daily.csv`),
builds a centralized indexed SQLite database (`data/weather/heatshield_weather.sqlite`),
exports a city registry and validation report, and prepares chronological
leakage-free ML feature splits (Train: 2021-2023, Val: 2024, Test: 2025).

Python standard library only. Original CSVs in `Weather Data/` are read-only
and never modified.

IMPORTANT: All records in this dataset carry `data_status = 'SYNTHETIC'`.
They must never be represented as authentic historical observations, live
weather, or validated real-world ML accuracy.
"""
from __future__ import annotations

import calendar
import csv
import json
import math
import sqlite3
import statistics
from collections import defaultdict
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent
WEATHER_DATA_DIR = PROJECT_ROOT / "Weather Data"
MONTHLY_CSV = WEATHER_DATA_DIR / "Weather Data.csv"
DAILY_CSV = WEATHER_DATA_DIR / "weather_daily.csv"

OUT_DIR = PROJECT_ROOT / "data" / "weather"
SQLITE_PATH = OUT_DIR / "heatshield_weather.sqlite"
VALIDATION_REPORT_PATH = OUT_DIR / "validation_report.json"
CITY_REGISTRY_PATH = OUT_DIR / "city_registry.json"
ML_DIR = OUT_DIR / "ml"
ML_MANIFEST_PATH = ML_DIR / "ml_manifest.json"

EXPECTED_CITIES = [
    "Thane", "Mumbai", "Delhi", "Pune", "Ahmedabad",
    "Surat", "Nagpur", "Bengaluru", "Chennai", "Hyderabad",
    "Kolkata", "Jaipur", "Lucknow", "Patna", "Bhopal",
    "Indore", "Bhubaneswar", "Guwahati", "Kochi", "Chandigarh",
]

EXPECTED_MONTHLY_COLUMNS = [
    "city_id", "city", "state", "country", "latitude", "longitude",
    "year", "month", "month_start", "days_in_month",
    "air_temp_mean_c", "air_temp_min_mean_c", "air_temp_max_mean_c",
    "air_temp_peak_c", "humidity_mean_pct", "rainfall_total_mm",
    "wind_speed_mean_kmh", "cloud_cover_mean_pct",
    "solar_radiation_mean_mj_m2_day", "lst_day_mean_c", "lst_night_mean_c",
    "ndvi", "ndbi", "ndwi", "pm25_mean_ug_m3", "pm10_mean_ug_m3",
    "data_status", "source",
]

EXPECTED_DAILY_COLUMNS = [
    "city_id", "city", "state", "country", "latitude", "longitude",
    "date", "year", "month",
    "air_temp_mean_c", "air_temp_min_c", "air_temp_max_c",
    "humidity_pct", "rainfall_mm", "wind_speed_kmh", "cloud_cover_pct",
    "solar_radiation_mj_m2_day", "pm25_ug_m3", "pm10_ug_m3",
    "data_status", "source",
]

MONTHLY_FLOAT_COLS = {
    "latitude", "longitude",
    "air_temp_mean_c", "air_temp_min_mean_c", "air_temp_max_mean_c",
    "air_temp_peak_c", "humidity_mean_pct", "rainfall_total_mm",
    "wind_speed_mean_kmh", "cloud_cover_mean_pct",
    "solar_radiation_mean_mj_m2_day", "lst_day_mean_c", "lst_night_mean_c",
    "ndvi", "ndbi", "ndwi", "pm25_mean_ug_m3", "pm10_mean_ug_m3",
}
MONTHLY_INT_COLS = {"year", "month", "days_in_month"}

DAILY_FLOAT_COLS = {
    "latitude", "longitude",
    "air_temp_mean_c", "air_temp_min_c", "air_temp_max_c",
    "humidity_pct", "rainfall_mm", "wind_speed_kmh", "cloud_cover_pct",
    "solar_radiation_mj_m2_day", "pm25_ug_m3", "pm10_ug_m3",
}
DAILY_INT_COLS = {"year", "month"}

EXPECTED_YEARS = [2021, 2022, 2023, 2024, 2025]
EXPECTED_MONTHLY_COUNT = 1200
EXPECTED_DAILY_COUNT = 36520


def indian_season(month: int) -> str:
    """IMD-aligned Indian meteorological season for a calendar month."""
    if month in (12, 1, 2):
        return "winter"
    if month in (3, 4, 5):
        return "pre_monsoon"
    if month in (6, 7, 8, 9):
        return "monsoon"
    return "post_monsoon"


def parse_csv(
    path: Path,
    int_cols: set[str],
    float_cols: set[str],
) -> tuple[list[str], list[dict[str, Any]], list[str]]:
    """Read CSV preserving column order and report parse/missing errors."""
    errors: list[str] = []
    rows: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        columns = list(reader.fieldnames or [])
        for idx, raw in enumerate(reader, start=2):
            parsed: dict[str, Any] = {}
            for col in columns:
                val = raw.get(col)
                if val is None or val.strip() == "":
                    errors.append(f"{path.name}:L{idx} missing value in column '{col}'")
                    parsed[col] = None
                    continue
                val_s = val.strip()
                if col in int_cols:
                    try:
                        parsed[col] = int(val_s)
                    except ValueError:
                        errors.append(f"{path.name}:L{idx} invalid int '{val_s}' in '{col}'")
                        parsed[col] = None
                elif col in float_cols:
                    try:
                        num = float(val_s)
                        if math.isnan(num) or math.isinf(num):
                            errors.append(f"{path.name}:L{idx} non-finite float in '{col}'")
                            parsed[col] = None
                        else:
                            parsed[col] = num
                    except ValueError:
                        errors.append(f"{path.name}:L{idx} invalid float '{val_s}' in '{col}'")
                        parsed[col] = None
                else:
                    parsed[col] = val_s
            rows.append(parsed)
    return columns, rows, errors


def validate_datasets(
    monthly_cols: list[str],
    monthly_rows: list[dict[str, Any]],
    monthly_parse_errors: list[str],
    daily_cols: list[str],
    daily_rows: list[dict[str, Any]],
    daily_parse_errors: list[str],
) -> dict[str, Any]:
    """Run comprehensive validation checks across monthly and daily datasets."""
    checks: list[dict[str, Any]] = []

    def record_check(name: str, passed: bool, details: Any) -> None:
        checks.append({"check": name, "passed": bool(passed), "details": details})

    # 1. Columns and types
    record_check(
        "monthly_columns",
        monthly_cols == EXPECTED_MONTHLY_COLUMNS,
        {"expected": len(EXPECTED_MONTHLY_COLUMNS), "actual": len(monthly_cols), "exact_match": monthly_cols == EXPECTED_MONTHLY_COLUMNS},
    )
    record_check(
        "daily_columns",
        daily_cols == EXPECTED_DAILY_COLUMNS,
        {"expected": len(EXPECTED_DAILY_COLUMNS), "actual": len(daily_cols), "exact_match": daily_cols == EXPECTED_DAILY_COLUMNS},
    )
    record_check(
        "missing_and_type_parse_errors",
        len(monthly_parse_errors) == 0 and len(daily_parse_errors) == 0,
        {"monthly_errors": len(monthly_parse_errors), "daily_errors": len(daily_parse_errors)},
    )

    # 2. Row counts
    record_check(
        "row_counts",
        len(monthly_rows) == EXPECTED_MONTHLY_COUNT and len(daily_rows) == EXPECTED_DAILY_COUNT,
        {
            "monthly_expected": EXPECTED_MONTHLY_COUNT,
            "monthly_actual": len(monthly_rows),
            "daily_expected": EXPECTED_DAILY_COUNT,
            "daily_actual": len(daily_rows),
        },
    )

    # 3. Cities coverage
    monthly_cities = sorted({r["city"] for r in monthly_rows})
    daily_cities = sorted({r["city"] for r in daily_rows})
    expected_sorted = sorted(EXPECTED_CITIES)
    record_check(
        "twenty_unique_cities",
        monthly_cities == expected_sorted and daily_cities == expected_sorted,
        {"monthly_city_count": len(monthly_cities), "daily_city_count": len(daily_cities), "matches_expected_20": monthly_cities == expected_sorted},
    )

    # 4. Five complete calendar years & 12 months per year per city
    monthly_years = sorted({r["year"] for r in monthly_rows})
    daily_years = sorted({r["year"] for r in daily_rows})
    months_per_city_year: dict[tuple[str, int], set[int]] = defaultdict(set)
    for r in monthly_rows:
        months_per_city_year[(r["city_id"], r["year"])].add(r["month"])
    all_twelve = (
        len(months_per_city_year) == 20 * 5
        and all(v == set(range(1, 13)) for v in months_per_city_year.values())
    )
    record_check(
        "five_complete_years_twelve_months",
        monthly_years == EXPECTED_YEARS and daily_years == EXPECTED_YEARS and all_twelve,
        {"monthly_years": monthly_years, "daily_years": daily_years, "all_city_years_have_12_months": all_twelve},
    )

    # 5. Valid ISO dates and calendar consistency
    invalid_monthly_dates = 0
    for r in monthly_rows:
        try:
            d = date.fromisoformat(r["month_start"])
            expected_days = calendar.monthrange(r["year"], r["month"])[1]
            if d.year != r["year"] or d.month != r["month"] or d.day != 1 or r["days_in_month"] != expected_days:
                invalid_monthly_dates += 1
        except Exception:
            invalid_monthly_dates += 1

    invalid_daily_dates = 0
    daily_dates: list[str] = []
    for r in daily_rows:
        try:
            d = date.fromisoformat(r["date"])
            if d.year != r["year"] or d.month != r["month"]:
                invalid_daily_dates += 1
            daily_dates.append(r["date"])
        except Exception:
            invalid_daily_dates += 1

    min_date = min(daily_dates) if daily_dates else None
    max_date = max(daily_dates) if daily_dates else None
    record_check(
        "valid_dates_and_range",
        invalid_monthly_dates == 0 and invalid_daily_dates == 0 and min_date == "2021-01-01" and max_date == "2025-12-31",
        {"invalid_monthly_dates": invalid_monthly_dates, "invalid_daily_dates": invalid_daily_dates, "start_date": min_date, "end_date": max_date},
    )

    # 6. Uniqueness / no duplicates
    monthly_keys = [(r["city_id"], r["year"], r["month"]) for r in monthly_rows]
    daily_keys = [(r["city_id"], r["date"]) for r in daily_rows]
    monthly_dups = len(monthly_keys) - len(set(monthly_keys))
    daily_dups = len(daily_keys) - len(set(daily_keys))
    record_check(
        "unique_keys_no_duplicates",
        monthly_dups == 0 and daily_dups == 0,
        {"monthly_duplicates": monthly_dups, "daily_duplicates": daily_dups},
    )

    # 7. Coordinates validity (India bounds: lat 6..38, lon 68..98) and consistency per city
    coord_map: dict[str, set[tuple[float, float]]] = defaultdict(set)
    invalid_coords = 0
    for r in monthly_rows + daily_rows:
        lat, lon = r["latitude"], r["longitude"]
        coord_map[r["city_id"]].add((lat, lon))
        if not (6.0 <= lat <= 38.0 and 68.0 <= lon <= 98.0):
            invalid_coords += 1
    inconsistent_city_coords = sum(1 for v in coord_map.values() if len(v) != 1)
    record_check(
        "valid_consistent_coordinates",
        invalid_coords == 0 and inconsistent_city_coords == 0,
        {"invalid_coords": invalid_coords, "inconsistent_city_coords": inconsistent_city_coords},
    )

    # 8. Physical & domain bounds
    temp_range_violations = 0
    temp_order_violations = 0
    rain_violations = 0
    humidity_violations = 0
    index_violations = 0
    other_bounds_violations = 0

    for r in daily_rows:
        tmin, tmean, tmax = r["air_temp_min_c"], r["air_temp_mean_c"], r["air_temp_max_c"]
        if not (-15.0 <= tmin <= 60.0 and -15.0 <= tmax <= 60.0):
            temp_range_violations += 1
        if not (tmin <= tmean + 0.01 and tmean <= tmax + 0.01):
            temp_order_violations += 1
        if r["rainfall_mm"] < 0:
            rain_violations += 1
        if not (0.0 <= r["humidity_pct"] <= 100.0):
            humidity_violations += 1
        if (
            r["wind_speed_kmh"] < 0
            or not (0.0 <= r["cloud_cover_pct"] <= 100.0)
            or r["solar_radiation_mj_m2_day"] < 0
            or r["pm25_ug_m3"] < 0
            or r["pm10_ug_m3"] < 0
        ):
            other_bounds_violations += 1

    for r in monthly_rows:
        tmin, tmean, tmax, tpeak = (
            r["air_temp_min_mean_c"],
            r["air_temp_mean_c"],
            r["air_temp_max_mean_c"],
            r["air_temp_peak_c"],
        )
        if not (-15.0 <= tmin <= 60.0 and -15.0 <= tpeak <= 60.0):
            temp_range_violations += 1
        if not (tmin <= tmean + 0.01 and tmean <= tmax + 0.01 and tmax <= tpeak + 0.01):
            temp_order_violations += 1
        if r["rainfall_total_mm"] < 0:
            rain_violations += 1
        if not (0.0 <= r["humidity_mean_pct"] <= 100.0):
            humidity_violations += 1
        for idx_col in ("ndvi", "ndbi", "ndwi"):
            if not (-1.0 <= r[idx_col] <= 1.0):
                index_violations += 1
        if (
            r["wind_speed_mean_kmh"] < 0
            or not (0.0 <= r["cloud_cover_mean_pct"] <= 100.0)
            or r["solar_radiation_mean_mj_m2_day"] < 0
            or r["pm25_mean_ug_m3"] < 0
            or r["pm10_mean_ug_m3"] < 0
        ):
            other_bounds_violations += 1

    record_check(
        "temperature_ranges_and_consistency",
        temp_range_violations == 0 and temp_order_violations == 0,
        {"range_violations": temp_range_violations, "min_mean_max_order_violations": temp_order_violations},
    )
    record_check(
        "nonnegative_rainfall",
        rain_violations == 0,
        {"violations": rain_violations},
    )
    record_check(
        "humidity_0_to_100",
        humidity_violations == 0,
        {"violations": humidity_violations},
    )
    record_check(
        "satellite_indices_minus1_to_1",
        index_violations == 0,
        {"violations": index_violations},
    )
    record_check(
        "wind_cloud_solar_pm_bounds",
        other_bounds_violations == 0,
        {"violations": other_bounds_violations},
    )

    # 9. Provenance consistency
    statuses = sorted({r["data_status"] for r in monthly_rows + daily_rows})
    sources = sorted({r["source"] for r in monthly_rows + daily_rows})
    record_check(
        "consistent_synthetic_provenance",
        statuses == ["SYNTHETIC"] and len(sources) == 1,
        {"data_status_values": statuses, "source_values": sources},
    )

    # 10. Monthly vs Daily aggregation agreement
    daily_grouped: dict[tuple[str, int, int], list[dict[str, Any]]] = defaultdict(list)
    for r in daily_rows:
        daily_grouped[(r["city_id"], r["year"], r["month"])].append(r)

    agg_comparisons = [
        ("air_temp_mean_c", "air_temp_mean_c", "mean", 0.02),
        ("air_temp_min_mean_c", "air_temp_min_c", "mean", 0.02),
        ("air_temp_max_mean_c", "air_temp_max_c", "mean", 0.02),
        ("air_temp_peak_c", "air_temp_max_c", "max", 0.01),
        ("humidity_mean_pct", "humidity_pct", "mean", 0.02),
        ("rainfall_total_mm", "rainfall_mm", "sum", 0.05),
        ("wind_speed_mean_kmh", "wind_speed_kmh", "mean", 0.02),
        ("cloud_cover_mean_pct", "cloud_cover_pct", "mean", 0.02),
        ("solar_radiation_mean_mj_m2_day", "solar_radiation_mj_m2_day", "mean", 0.02),
        ("pm25_mean_ug_m3", "pm25_ug_m3", "mean", 0.02),
        ("pm10_mean_ug_m3", "pm10_ug_m3", "mean", 0.02),
    ]

    agg_stats: dict[str, dict[str, Any]] = {}
    agg_all_pass = True
    day_count_mismatches = 0
    for m_col, d_col, op, tol in agg_comparisons:
        max_diff = 0.0
        exceeded = 0
        for mr in monthly_rows:
            key = (mr["city_id"], mr["year"], mr["month"])
            drows = daily_grouped.get(key, [])
            if len(drows) != mr["days_in_month"]:
                day_count_mismatches += 1
            vals = [dr[d_col] for dr in drows]
            if op == "mean":
                expected = statistics.mean(vals)
            elif op == "sum":
                expected = sum(vals)
            else:
                expected = max(vals)
            diff = abs(mr[m_col] - expected)
            if diff > max_diff:
                max_diff = diff
            if diff > tol:
                exceeded += 1
        passed = exceeded == 0
        if not passed:
            agg_all_pass = False
        agg_stats[m_col] = {
            "daily_column": d_col,
            "aggregation": op,
            "tolerance": tol,
            "max_abs_diff": round(max_diff, 6),
            "rows_exceeding_tolerance": exceeded,
            "passed": passed,
        }

    record_check(
        "monthly_daily_aggregation_agreement",
        agg_all_pass and day_count_mismatches == 0,
        {"day_count_mismatches": day_count_mismatches, "metrics": agg_stats},
    )

    # Summary statistics for documentation
    def min_max_mean(rows: list[dict[str, Any]], col: str) -> dict[str, float]:
        vals = [r[col] for r in rows]
        return {
            "min": round(min(vals), 3),
            "max": round(max(vals), 3),
            "mean": round(statistics.mean(vals), 3),
        }

    summary_ranges = {
        "daily": {
            col: min_max_mean(daily_rows, col)
            for col in [
                "air_temp_mean_c", "air_temp_min_c", "air_temp_max_c",
                "humidity_pct", "rainfall_mm", "wind_speed_kmh",
                "cloud_cover_pct", "solar_radiation_mj_m2_day",
                "pm25_ug_m3", "pm10_ug_m3",
            ]
        },
        "monthly": {
            col: min_max_mean(monthly_rows, col)
            for col in [
                "air_temp_mean_c", "air_temp_min_mean_c", "air_temp_max_mean_c",
                "air_temp_peak_c", "humidity_mean_pct", "rainfall_total_mm",
                "wind_speed_mean_kmh", "cloud_cover_mean_pct",
                "solar_radiation_mean_mj_m2_day",
                "lst_day_mean_c", "lst_night_mean_c",
                "ndvi", "ndbi", "ndwi",
                "pm25_mean_ug_m3", "pm10_mean_ug_m3",
            ]
        },
    }

    all_passed = all(c["passed"] for c in checks)
    return {
        "validated_at": datetime.now(timezone.utc).isoformat(),
        "overall_status": "PASSED" if all_passed else "FAILED",
        "data_status": "SYNTHETIC",
        "source": sources[0] if len(sources) == 1 else str(sources),
        "generator_seed": 20261208,
        "files": {
            "monthly_csv": str(MONTHLY_CSV.relative_to(PROJECT_ROOT)).replace("\\", "/"),
            "daily_csv": str(DAILY_CSV.relative_to(PROJECT_ROOT)).replace("\\", "/"),
        },
        "counts": {
            "monthly_records": len(monthly_rows),
            "daily_records": len(daily_rows),
            "cities": len(monthly_cities),
            "years": monthly_years,
            "months_per_city": 60,
        },
        "checks": checks,
        "summary_ranges": summary_ranges,
    }


def build_sqlite_and_registry(
    monthly_rows: list[dict[str, Any]],
    daily_rows: list[dict[str, Any]],
    validation_report: dict[str, Any],
) -> list[dict[str, Any]]:
    """Build centralized SQLite store and export lightweight city registry JSON."""
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if SQLITE_PATH.exists():
        SQLITE_PATH.unlink()

    conn = sqlite3.connect(str(SQLITE_PATH))
    try:
        cur = conn.cursor()
        cur.executescript(
            """
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = NORMAL;

            CREATE TABLE dataset_metadata (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE cities (
                city_id TEXT PRIMARY KEY,
                city TEXT NOT NULL,
                state TEXT NOT NULL,
                country TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                start_date TEXT NOT NULL,
                end_date TEXT NOT NULL,
                monthly_record_count INTEGER NOT NULL,
                daily_record_count INTEGER NOT NULL,
                data_status TEXT NOT NULL,
                source TEXT NOT NULL
            );

            CREATE TABLE weather_monthly (
                city_id TEXT NOT NULL,
                city TEXT NOT NULL,
                state TEXT NOT NULL,
                country TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                year INTEGER NOT NULL,
                month INTEGER NOT NULL,
                month_start TEXT NOT NULL,
                days_in_month INTEGER NOT NULL,
                air_temp_mean_c REAL NOT NULL,
                air_temp_min_mean_c REAL NOT NULL,
                air_temp_max_mean_c REAL NOT NULL,
                air_temp_peak_c REAL NOT NULL,
                humidity_mean_pct REAL NOT NULL,
                rainfall_total_mm REAL NOT NULL,
                wind_speed_mean_kmh REAL NOT NULL,
                cloud_cover_mean_pct REAL NOT NULL,
                solar_radiation_mean_mj_m2_day REAL NOT NULL,
                lst_day_mean_c REAL NOT NULL,
                lst_night_mean_c REAL NOT NULL,
                ndvi REAL NOT NULL,
                ndbi REAL NOT NULL,
                ndwi REAL NOT NULL,
                pm25_mean_ug_m3 REAL NOT NULL,
                pm10_mean_ug_m3 REAL NOT NULL,
                data_status TEXT NOT NULL,
                source TEXT NOT NULL,
                PRIMARY KEY (city_id, year, month),
                FOREIGN KEY (city_id) REFERENCES cities(city_id)
            );

            CREATE TABLE weather_daily (
                city_id TEXT NOT NULL,
                city TEXT NOT NULL,
                state TEXT NOT NULL,
                country TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                date TEXT NOT NULL,
                year INTEGER NOT NULL,
                month INTEGER NOT NULL,
                air_temp_mean_c REAL NOT NULL,
                air_temp_min_c REAL NOT NULL,
                air_temp_max_c REAL NOT NULL,
                humidity_pct REAL NOT NULL,
                rainfall_mm REAL NOT NULL,
                wind_speed_kmh REAL NOT NULL,
                cloud_cover_pct REAL NOT NULL,
                solar_radiation_mj_m2_day REAL NOT NULL,
                pm25_ug_m3 REAL NOT NULL,
                pm10_ug_m3 REAL NOT NULL,
                data_status TEXT NOT NULL,
                source TEXT NOT NULL,
                PRIMARY KEY (city_id, date),
                FOREIGN KEY (city_id) REFERENCES cities(city_id)
            );

            CREATE INDEX idx_monthly_state_ym ON weather_monthly(state, year, month);
            CREATE INDEX idx_monthly_ym ON weather_monthly(year, month);
            CREATE INDEX idx_monthly_start ON weather_monthly(month_start);
            CREATE INDEX idx_daily_city_ym ON weather_daily(city_id, year, month);
            CREATE INDEX idx_daily_state_date ON weather_daily(state, date);
            CREATE INDEX idx_daily_date ON weather_daily(date);
            """
        )

        # Build city registry preserving order of appearance in dataset
        city_order: list[str] = []
        city_info: dict[str, dict[str, Any]] = {}
        monthly_counts: dict[str, int] = defaultdict(int)
        daily_counts: dict[str, int] = defaultdict(int)
        daily_min_date: dict[str, str] = {}
        daily_max_date: dict[str, str] = {}

        for r in monthly_rows:
            cid = r["city_id"]
            monthly_counts[cid] += 1
            if cid not in city_info:
                city_order.append(cid)
                city_info[cid] = {
                    "city_id": cid,
                    "city": r["city"],
                    "state": r["state"],
                    "country": r["country"],
                    "latitude": r["latitude"],
                    "longitude": r["longitude"],
                    "data_status": r["data_status"],
                    "source": r["source"],
                }

        for r in daily_rows:
            cid = r["city_id"]
            daily_counts[cid] += 1
            d = r["date"]
            if cid not in daily_min_date or d < daily_min_date[cid]:
                daily_min_date[cid] = d
            if cid not in daily_max_date or d > daily_max_date[cid]:
                daily_max_date[cid] = d

        city_records: list[dict[str, Any]] = []
        for cid in city_order:
            info = city_info[cid]
            rec = {
                **info,
                "start_date": daily_min_date[cid],
                "end_date": daily_max_date[cid],
                "monthly_record_count": monthly_counts[cid],
                "daily_record_count": daily_counts[cid],
            }
            city_records.append(rec)

        cur.executemany(
            """
            INSERT INTO cities (
                city_id, city, state, country, latitude, longitude,
                start_date, end_date, monthly_record_count, daily_record_count,
                data_status, source
            ) VALUES (
                :city_id, :city, :state, :country, :latitude, :longitude,
                :start_date, :end_date, :monthly_record_count, :daily_record_count,
                :data_status, :source
            )
            """,
            city_records,
        )

        monthly_placeholders = ", ".join(f":{c}" for c in EXPECTED_MONTHLY_COLUMNS)
        cur.executemany(
            f"INSERT INTO weather_monthly ({', '.join(EXPECTED_MONTHLY_COLUMNS)}) VALUES ({monthly_placeholders})",
            monthly_rows,
        )

        daily_placeholders = ", ".join(f":{c}" for c in EXPECTED_DAILY_COLUMNS)
        cur.executemany(
            f"INSERT INTO weather_daily ({', '.join(EXPECTED_DAILY_COLUMNS)}) VALUES ({daily_placeholders})",
            daily_rows,
        )

        metadata_items = {
            "dataset_name": "Heat Shield 5-Year Synthetic Indian Cities Weather Dataset",
            "data_status": "SYNTHETIC",
            "source": validation_report["source"],
            "generator_seed": "20261208",
            "start_date": "2021-01-01",
            "end_date": "2025-12-31",
            "city_count": str(len(city_records)),
            "monthly_records": str(len(monthly_rows)),
            "daily_records": str(len(daily_rows)),
            "validation_status": validation_report["overall_status"],
            "validated_at": validation_report["validated_at"],
            "limitations": json.dumps([
                "SYNTHETIC development fixture only; not observed historical weather or satellite retrievals.",
                "Covers 20 selected Indian cities at approximate city-center coordinates, not all Indian cities or ward boundaries.",
                "Satellite index proxies (LST, NDVI, NDBI, NDWI) exist at monthly granularity only and must not be interpolated into daily observations.",
                "No validated UTCI, official CPCB/US AQI, measured flood/waterlogging depth, population exposure, hourly observations, or live/forecast feeds are included.",
                "Must never be used to trigger real public alerts, safety advisories, or production database writes.",
            ]),
        }
        cur.executemany(
            "INSERT INTO dataset_metadata (key, value) VALUES (?, ?)",
            list(metadata_items.items()),
        )

        conn.commit()
    finally:
        conn.close()

    with CITY_REGISTRY_PATH.open("w", encoding="utf-8") as f:
        json.dump(
            {
                "data_status": "SYNTHETIC",
                "source": validation_report["source"],
                "coverage_note": "20 selected Indian cities at approximate city-center coordinates; does not cover all Indian cities or sub-city wards.",
                "total_cities": len(city_records),
                "cities": city_records,
            },
            f,
            indent=2,
        )

    return city_records


def build_ml_foundation(
    monthly_rows: list[dict[str, Any]],
    daily_rows: list[dict[str, Any]],
) -> dict[str, Any]:
    """
    Build leakage-free chronological ML feature tables for experimental models.

    Splits (strictly chronological):
      - train: 2021-2023
      - val:   2024
      - test:  2025

    Anti-leakage rules:
      - Rolling/lagged historical temperature trends use strictly past observations
        (shift >= 1 within each city sorted chronologically).
      - Monthly satellite proxies (LST, NDVI, NDBI, NDWI) are NEVER interpolated
        into daily rows; they appear only in the monthly ML split tables.
      - Every exported row preserves `data_status = 'SYNTHETIC'` and
        `ml_mode = 'EXPERIMENTAL_SYNTHETIC_DEMO'`.
    """
    ML_DIR.mkdir(parents=True, exist_ok=True)

    # --- 1. Daily feature table (weather + PM + calendar + strictly causal temp lags) ---
    daily_by_city: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in daily_rows:
        daily_by_city[r["city_id"]].append(r)

    daily_splits: dict[str, list[dict[str, Any]]] = {"train": [], "val": [], "test": []}
    for cid, rows in daily_by_city.items():
        rows_sorted = sorted(rows, key=lambda x: x["date"])
        past_temps: list[float] = []
        for r in rows_sorted:
            lag_1d = past_temps[-1] if len(past_temps) >= 1 else ""
            roll_7d = round(statistics.mean(past_temps[-7:]), 3) if len(past_temps) >= 7 else ""
            roll_30d = round(statistics.mean(past_temps[-30:]), 3) if len(past_temps) >= 30 else ""
            trend_7d_vs_30d = (
                round(roll_7d - roll_30d, 3)
                if isinstance(roll_7d, float) and isinstance(roll_30d, float)
                else ""
            )
            year = r["year"]
            split = "train" if year <= 2023 else ("val" if year == 2024 else "test")
            feat_row = {
                "city_id": r["city_id"],
                "city": r["city"],
                "state": r["state"],
                "latitude": r["latitude"],
                "longitude": r["longitude"],
                "date": r["date"],
                "year": year,
                "month": r["month"],
                "season": indian_season(r["month"]),
                "air_temp_mean_c": r["air_temp_mean_c"],
                "air_temp_min_c": r["air_temp_min_c"],
                "air_temp_max_c": r["air_temp_max_c"],
                "humidity_pct": r["humidity_pct"],
                "rainfall_mm": r["rainfall_mm"],
                "wind_speed_kmh": r["wind_speed_kmh"],
                "cloud_cover_pct": r["cloud_cover_pct"],
                "solar_radiation_mj_m2_day": r["solar_radiation_mj_m2_day"],
                "pm25_ug_m3": r["pm25_ug_m3"],
                "pm10_ug_m3": r["pm10_ug_m3"],
                "temp_lag_1d_c": lag_1d,
                "temp_roll_7d_past_c": roll_7d,
                "temp_roll_30d_past_c": roll_30d,
                "temp_trend_7d_vs_30d_c": trend_7d_vs_30d,
                "split": split,
                "data_status": r["data_status"],
                "ml_mode": "EXPERIMENTAL_SYNTHETIC_DEMO",
            }
            daily_splits[split].append(feat_row)
            # Append AFTER computing features to strictly prevent current/future leakage
            past_temps.append(r["air_temp_mean_c"])

    # --- 2. Monthly feature table (weather + satellite proxies + PM + causal lags) ---
    monthly_by_city: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in monthly_rows:
        monthly_by_city[r["city_id"]].append(r)

    monthly_splits: dict[str, list[dict[str, Any]]] = {"train": [], "val": [], "test": []}
    for cid, rows in monthly_by_city.items():
        rows_sorted = sorted(rows, key=lambda x: (x["year"], x["month"]))
        past_temps: list[float] = []
        past_lst_day: list[float] = []
        for r in rows_sorted:
            lag_1m_temp = past_temps[-1] if len(past_temps) >= 1 else ""
            roll_3m_temp = round(statistics.mean(past_temps[-3:]), 3) if len(past_temps) >= 3 else ""
            lag_12m_temp = past_temps[-12] if len(past_temps) >= 12 else ""
            yoy_temp_delta = (
                round(past_temps[-1] - past_temps[-13], 3)
                if len(past_temps) >= 13
                else ""
            )
            lag_1m_lst_day = past_lst_day[-1] if len(past_lst_day) >= 1 else ""

            year = r["year"]
            split = "train" if year <= 2023 else ("val" if year == 2024 else "test")
            feat_row = {
                "city_id": r["city_id"],
                "city": r["city"],
                "state": r["state"],
                "latitude": r["latitude"],
                "longitude": r["longitude"],
                "year": year,
                "month": r["month"],
                "month_start": r["month_start"],
                "season": indian_season(r["month"]),
                "air_temp_mean_c": r["air_temp_mean_c"],
                "air_temp_min_mean_c": r["air_temp_min_mean_c"],
                "air_temp_max_mean_c": r["air_temp_max_mean_c"],
                "air_temp_peak_c": r["air_temp_peak_c"],
                "humidity_mean_pct": r["humidity_mean_pct"],
                "rainfall_total_mm": r["rainfall_total_mm"],
                "wind_speed_mean_kmh": r["wind_speed_mean_kmh"],
                "cloud_cover_mean_pct": r["cloud_cover_mean_pct"],
                "solar_radiation_mean_mj_m2_day": r["solar_radiation_mean_mj_m2_day"],
                "lst_day_mean_c": r["lst_day_mean_c"],
                "lst_night_mean_c": r["lst_night_mean_c"],
                "ndvi": r["ndvi"],
                "ndbi": r["ndbi"],
                "ndwi": r["ndwi"],
                "pm25_mean_ug_m3": r["pm25_mean_ug_m3"],
                "pm10_mean_ug_m3": r["pm10_mean_ug_m3"],
                "temp_lag_1m_c": lag_1m_temp,
                "temp_roll_3m_past_c": roll_3m_temp,
                "temp_lag_12m_c": lag_12m_temp,
                "temp_yoy_lag_delta_c": yoy_temp_delta,
                "lst_day_lag_1m_c": lag_1m_lst_day,
                "split": split,
                "data_status": r["data_status"],
                "ml_mode": "EXPERIMENTAL_SYNTHETIC_DEMO",
            }
            monthly_splits[split].append(feat_row)
            past_temps.append(r["air_temp_mean_c"])
            past_lst_day.append(r["lst_day_mean_c"])

    def write_split_csv(filename: str, rows: list[dict[str, Any]]) -> dict[str, Any]:
        path = ML_DIR / filename
        with path.open("w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)
        return {
            "path": str(path.relative_to(PROJECT_ROOT)).replace("\\", "/"),
            "rows": len(rows),
            "years": sorted({r["year"] for r in rows}),
        }

    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "data_status": "SYNTHETIC",
        "ml_mode": "EXPERIMENTAL_SYNTHETIC_DEMO",
        "warning": (
            "Prepared from SYNTHETIC weather fixtures only. Models trained on these splits "
            "learn generator assumptions, not real-world atmospheric or satellite physics. "
            "Do not claim real-world predictive accuracy until retrained and validated on "
            "authentic independent observational data."
        ),
        "split_policy": {
            "strategy": "strict_chronological",
            "train_years": [2021, 2022, 2023],
            "validation_years": [2024],
            "test_years": [2025],
            "leakage_prevention": [
                "All lag and rolling trend features are computed strictly from prior timestamps (shift >= 1).",
                "No target or future-year statistics are used during feature engineering.",
                "Monthly satellite index proxies (LST, NDVI, NDBI, NDWI) are kept strictly at monthly resolution and never interpolated into daily records.",
            ],
        },
        "daily_features": {
            "granularity": "daily",
            "satellite_indices_included": False,
            "feature_columns": [
                "air_temp_mean_c", "air_temp_min_c", "air_temp_max_c",
                "humidity_pct", "rainfall_mm", "wind_speed_kmh",
                "cloud_cover_pct", "solar_radiation_mj_m2_day",
                "pm25_ug_m3", "pm10_ug_m3", "month", "season",
                "temp_lag_1d_c", "temp_roll_7d_past_c",
                "temp_roll_30d_past_c", "temp_trend_7d_vs_30d_c",
            ],
            "splits": {
                "train": write_split_csv("train_2021_2023_daily.csv", daily_splits["train"]),
                "val": write_split_csv("val_2024_daily.csv", daily_splits["val"]),
                "test": write_split_csv("test_2025_daily.csv", daily_splits["test"]),
            },
        },
        "monthly_features": {
            "granularity": "monthly",
            "satellite_indices_included": True,
            "feature_columns": [
                "air_temp_mean_c", "air_temp_min_mean_c", "air_temp_max_mean_c",
                "air_temp_peak_c", "humidity_mean_pct", "rainfall_total_mm",
                "wind_speed_mean_kmh", "cloud_cover_mean_pct",
                "solar_radiation_mean_mj_m2_day",
                "lst_day_mean_c", "lst_night_mean_c", "ndvi", "ndbi", "ndwi",
                "pm25_mean_ug_m3", "pm10_mean_ug_m3", "month", "season",
                "temp_lag_1m_c", "temp_roll_3m_past_c", "temp_lag_12m_c",
                "temp_yoy_lag_delta_c", "lst_day_lag_1m_c",
            ],
            "splits": {
                "train": write_split_csv("train_2021_2023_monthly.csv", monthly_splits["train"]),
                "val": write_split_csv("val_2024_monthly.csv", monthly_splits["val"]),
                "test": write_split_csv("test_2025_monthly.csv", monthly_splits["test"]),
            },
        },
    }

    with ML_MANIFEST_PATH.open("w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    return manifest


def main() -> None:
    if not MONTHLY_CSV.exists() or not DAILY_CSV.exists():
        raise FileNotFoundError(f"Expected CSV files in {WEATHER_DATA_DIR}")

    monthly_cols, monthly_rows, monthly_parse_errors = parse_csv(
        MONTHLY_CSV, MONTHLY_INT_COLS, MONTHLY_FLOAT_COLS
    )
    daily_cols, daily_rows, daily_parse_errors = parse_csv(
        DAILY_CSV, DAILY_INT_COLS, DAILY_FLOAT_COLS
    )

    report = validate_datasets(
        monthly_cols, monthly_rows, monthly_parse_errors,
        daily_cols, daily_rows, daily_parse_errors,
    )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with VALIDATION_REPORT_PATH.open("w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    if report["overall_status"] != "PASSED":
        print("VALIDATION FAILED! See", VALIDATION_REPORT_PATH)
        for c in report["checks"]:
            if not c["passed"]:
                print("  FAILED:", c["check"], c["details"])
        raise SystemExit(1)

    cities = build_sqlite_and_registry(monthly_rows, daily_rows, report)
    manifest = build_ml_foundation(monthly_rows, daily_rows)

    print(f"Validation: {report['overall_status']} ({len(report['checks'])}/{len(report['checks'])} checks passed)")
    print(f"SQLite DB:  {SQLITE_PATH} ({SQLITE_PATH.stat().st_size:,} bytes)")
    print(f"Cities:     {len(cities)}")
    print(f"Monthly:    {len(monthly_rows)} rows | Daily: {len(daily_rows)} rows")
    print(
        "ML Splits (Daily):  "
        f"train={manifest['daily_features']['splits']['train']['rows']}, "
        f"val={manifest['daily_features']['splits']['val']['rows']}, "
        f"test={manifest['daily_features']['splits']['test']['rows']}"
    )
    print(
        "ML Splits (Monthly): "
        f"train={manifest['monthly_features']['splits']['train']['rows']}, "
        f"val={manifest['monthly_features']['splits']['val']['rows']}, "
        f"test={manifest['monthly_features']['splits']['test']['rows']}"
    )


if __name__ == "__main__":
    main()
