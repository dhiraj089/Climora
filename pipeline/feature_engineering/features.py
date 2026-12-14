"""
Heat Shield India — Phase 5 Reusable Feature Engineering & Chronological Splitting.

Key scientific safeguards:
  - Strict chronological splitting:
      Train:      2021-01-01 to 2023-12-31
      Validation: 2024-01-01 to 2024-12-31
      Test:       2025-01-01 to 2025-12-31
  - Zero future-data leakage:
      All lag and rolling features use shift >= 1 strictly within each city.
      All climatology / anomaly baselines are fit on the TRAINING split only.
  - Temporal resolution integrity:
      Monthly satellite proxies (LST, NDVI, NDBI, NDWI) stay strictly at monthly
      resolution and are NEVER fabricated or interpolated into daily tables.
"""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

TRAIN_START = pd.Timestamp("2021-01-01")
TRAIN_END = pd.Timestamp("2023-12-31")
VAL_START = pd.Timestamp("2024-01-01")
VAL_END = pd.Timestamp("2024-12-31")
TEST_START = pd.Timestamp("2025-01-01")
TEST_END = pd.Timestamp("2025-12-31")


def map_indian_season(month: int) -> str:
    """Standard IMD meteorological seasons for India."""
    if month in (12, 1, 2):
        return "winter"
    if month in (3, 4, 5):
        return "pre_monsoon_summer"
    if month in (6, 7, 8, 9):
        return "southwest_monsoon"
    return "post_monsoon"


def split_chronological(
    df: pd.DataFrame, date_col: str
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Split a time-series DataFrame strictly chronologically without shuffling."""
    dt = pd.to_datetime(df[date_col])
    train = df[(dt >= TRAIN_START) & (dt <= TRAIN_END)].copy()
    val = df[(dt >= VAL_START) & (dt <= VAL_END)].copy()
    test = df[(dt >= TEST_START) & (dt <= TEST_END)].copy()
    return train, val, test


def build_monthly_ml_features(monthly_df: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, Any]]:
    """
    Build leakage-free monthly features for experimental LST estimation.

    Target variables (NOT used as input features for their own estimation):
      - lst_day_mean_c
      - lst_night_mean_c

    Note: To avoid target leakage when estimating LST from weather + land-surface
    indices (NDVI/NDBI/NDWI) + location + seasonality, we do NOT include same-month
    LST or transformations of LST as input features.
    """
    df = monthly_df.copy()
    df["month_start_dt"] = pd.to_datetime(df["month_start"])
    df = df.sort_values(["city_id", "month_start_dt"]).reset_index(drop=True)

    # Temporal features
    df["season"] = df["month"].astype(int).map(map_indian_season)
    df["season_code"] = df["season"].map(
        {
            "winter": 0,
            "pre_monsoon_summer": 1,
            "southwest_monsoon": 2,
            "post_monsoon": 3,
        }
    )
    df["month_sin"] = np.sin(2.0 * np.pi * df["month"] / 12.0)
    df["month_cos"] = np.cos(2.0 * np.pi * df["month"] / 12.0)
    df["diurnal_temp_range_c"] = df["air_temp_max_mean_c"] - df["air_temp_min_mean_c"]

    # Historical lag & rolling features (weather only, strictly shift >= 1 per city)
    grp = df.groupby("city_id", sort=False)
    df["air_temp_lag_1m_c"] = grp["air_temp_mean_c"].shift(1)
    df["air_temp_roll_3m_past_c"] = grp["air_temp_mean_c"].transform(
        lambda s: s.shift(1).rolling(3, min_periods=1).mean()
    )
    df["rainfall_roll_3m_past_mm"] = grp["rainfall_total_mm"].transform(
        lambda s: s.shift(1).rolling(3, min_periods=1).sum()
    )
    df["humidity_lag_1m_pct"] = grp["humidity_mean_pct"].shift(1)

    # Fit climatological anomaly baselines on TRAINING split ONLY (2021-2023)
    train_mask = df["month_start_dt"] <= TRAIN_END
    city_month_temp_clim = (
        df.loc[train_mask]
        .groupby(["city_id", "month"])["air_temp_mean_c"]
        .mean()
        .rename("train_clim_air_temp_c")
    )
    df = df.merge(city_month_temp_clim, on=["city_id", "month"], how="left")
    # Fallback to national monthly mean (train only) if unseen city appears later
    national_month_temp_clim = (
        df.loc[train_mask].groupby("month")["air_temp_mean_c"].mean().to_dict()
    )
    df["train_clim_air_temp_c"] = df["train_clim_air_temp_c"].fillna(
        df["month"].map(national_month_temp_clim)
    )
    df["air_temp_anomaly_vs_train_clim_c"] = (
        df["air_temp_mean_c"] - df["train_clim_air_temp_c"]
    )

    # Core features available at LST estimation time (no target leakage)
    lst_feature_columns = [
        "latitude",
        "longitude",
        "month",
        "season_code",
        "month_sin",
        "month_cos",
        "air_temp_mean_c",
        "air_temp_min_mean_c",
        "air_temp_max_mean_c",
        "diurnal_temp_range_c",
        "humidity_mean_pct",
        "rainfall_total_mm",
        "wind_speed_mean_kmh",
        "cloud_cover_mean_pct",
        "solar_radiation_mean_mj_m2_day",
        "ndvi",
        "ndbi",
        "ndwi",
        "air_temp_anomaly_vs_train_clim_c",
    ]

    metadata = {
        "granularity": "monthly",
        "feature_columns": lst_feature_columns,
        "target_columns": ["lst_day_mean_c", "lst_night_mean_c"],
        "excluded_target_leakage_columns": [
            "lst_day_mean_c",
            "lst_night_mean_c",
            "lst_day_lag_1m_c",
        ],
        "climatology_fit_period": "2021-01-01 to 2023-12-31 (training split only)",
    }
    return df, metadata


def build_daily_ml_features(
    daily_df: pd.DataFrame, horizons: tuple[int, ...] = (1, 3, 7)
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """
    Build leakage-free daily lag/rolling features for experimental temperature forecasting.

    For a forecast made at the end of day t (using observations up to and including day t),
    predicting day t+h (`target_temp_h{h}d`):
      - All input features come strictly from <= day t.
      - Target `target_temp_h{h}d` is `air_temp_mean_c` shifted by -h within each city.
      - Satellite monthly proxies are NEVER included or fabricated at daily resolution.
    """
    df = daily_df.copy()
    df["date_dt"] = pd.to_datetime(df["date"])
    df = df.sort_values(["city_id", "date_dt"]).reset_index(drop=True)

    df["day"] = df["date_dt"].dt.day
    df["day_of_year"] = df["date_dt"].dt.dayofyear
    df["season"] = df["month"].astype(int).map(map_indian_season)
    df["season_code"] = df["season"].map(
        {
            "winter": 0,
            "pre_monsoon_summer": 1,
            "southwest_monsoon": 2,
            "post_monsoon": 3,
        }
    )
    df["month_sin"] = np.sin(2.0 * np.pi * df["month"] / 12.0)
    df["month_cos"] = np.cos(2.0 * np.pi * df["month"] / 12.0)
    df["doy_sin"] = np.sin(2.0 * np.pi * df["day_of_year"] / 365.25)
    df["doy_cos"] = np.cos(2.0 * np.pi * df["day_of_year"] / 365.25)
    df["diurnal_temp_range_c"] = df["air_temp_max_c"] - df["air_temp_min_c"]

    grp = df.groupby("city_id", sort=False)

    # Past lags (t-1, t-2, t-3, t-7, t-14)
    for lag in (1, 2, 3, 7, 14):
        df[f"temp_lag_{lag}d_c"] = grp["air_temp_mean_c"].shift(lag)

    # Rolling windows ending at day t (strictly no future days > t)
    df["temp_roll_3d_c"] = grp["air_temp_mean_c"].transform(
        lambda s: s.rolling(3, min_periods=3).mean()
    )
    df["temp_roll_7d_c"] = grp["air_temp_mean_c"].transform(
        lambda s: s.rolling(7, min_periods=7).mean()
    )
    df["temp_roll_14d_c"] = grp["air_temp_mean_c"].transform(
        lambda s: s.rolling(14, min_periods=14).mean()
    )
    df["temp_roll_30d_c"] = grp["air_temp_mean_c"].transform(
        lambda s: s.rolling(30, min_periods=30).mean()
    )
    df["temp_std_7d_c"] = grp["air_temp_mean_c"].transform(
        lambda s: s.rolling(7, min_periods=7).std()
    )
    df["temp_trend_3d_vs_14d_c"] = df["temp_roll_3d_c"] - df["temp_roll_14d_c"]

    df["humidity_roll_7d_pct"] = grp["humidity_pct"].transform(
        lambda s: s.rolling(7, min_periods=7).mean()
    )
    df["rainfall_roll_7d_mm"] = grp["rainfall_mm"].transform(
        lambda s: s.rolling(7, min_periods=7).sum()
    )
    df["solar_roll_7d_mj"] = grp["solar_radiation_mj_m2_day"].transform(
        lambda s: s.rolling(7, min_periods=7).mean()
    )
    df["cloud_roll_7d_pct"] = grp["cloud_cover_pct"].transform(
        lambda s: s.rolling(7, min_periods=7).mean()
    )

    # Climatology fit on TRAINING split ONLY (2021-2023)
    train_mask = df["date_dt"] <= TRAIN_END
    clim_city_month = (
        df.loc[train_mask]
        .groupby(["city_id", "month"])["air_temp_mean_c"]
        .mean()
        .rename("train_clim_temp_c")
    )
    df = df.merge(clim_city_month, on=["city_id", "month"], how="left")
    national_month_clim = (
        df.loc[train_mask].groupby("month")["air_temp_mean_c"].mean().to_dict()
    )
    df["train_clim_temp_c"] = df["train_clim_temp_c"].fillna(
        df["month"].map(national_month_clim)
    )
    df["temp_anomaly_vs_train_clim_c"] = df["air_temp_mean_c"] - df["train_clim_temp_c"]

    # Future targets for each horizon h (strictly labeled target_*)
    target_columns: dict[int, str] = {}
    target_date_columns: dict[int, str] = {}
    for h in horizons:
        t_col = f"target_temp_h{h}d"
        td_col = f"target_date_h{h}d"
        df[t_col] = grp["air_temp_mean_c"].shift(-h)
        df[td_col] = grp["date_dt"].shift(-h)
        target_columns[h] = t_col
        target_date_columns[h] = td_col

    feature_columns = [
        "latitude",
        "longitude",
        "month",
        "day_of_year",
        "season_code",
        "month_sin",
        "month_cos",
        "doy_sin",
        "doy_cos",
        "air_temp_mean_c",
        "air_temp_min_c",
        "air_temp_max_c",
        "diurnal_temp_range_c",
        "humidity_pct",
        "rainfall_mm",
        "wind_speed_kmh",
        "cloud_cover_pct",
        "solar_radiation_mj_m2_day",
        "temp_lag_1d_c",
        "temp_lag_2d_c",
        "temp_lag_3d_c",
        "temp_lag_7d_c",
        "temp_lag_14d_c",
        "temp_roll_3d_c",
        "temp_roll_7d_c",
        "temp_roll_14d_c",
        "temp_roll_30d_c",
        "temp_std_7d_c",
        "temp_trend_3d_vs_14d_c",
        "humidity_roll_7d_pct",
        "rainfall_roll_7d_mm",
        "solar_roll_7d_mj",
        "cloud_roll_7d_pct",
        "temp_anomaly_vs_train_clim_c",
    ]

    metadata = {
        "granularity": "daily",
        "satellite_indices_included": False,
        "feature_columns": feature_columns,
        "target_columns": target_columns,
        "target_date_columns": target_date_columns,
        "climatology_fit_period": "2021-01-01 to 2023-12-31 (training split only)",
    }
    return df, metadata


def verify_no_data_leakage(
    train_df: pd.DataFrame,
    val_df: pd.DataFrame,
    test_df: pd.DataFrame,
    date_col: str,
    feature_cols: list[str],
    target_col: str,
) -> dict[str, Any]:
    """Programmatically verify chronological separation and absence of target leakage."""
    train_max = pd.to_datetime(train_df[date_col]).max()
    val_min = pd.to_datetime(val_df[date_col]).min()
    val_max = pd.to_datetime(val_df[date_col]).max()
    test_min = pd.to_datetime(test_df[date_col]).min()

    chronological_ok = bool(train_max < val_min and val_max < test_min)
    target_not_in_features = target_col not in feature_cols
    no_target_prefix_in_features = all(not c.startswith("target_") for c in feature_cols)

    passed = chronological_ok and target_not_in_features and no_target_prefix_in_features
    if not passed:
        raise ValueError(
            f"Data leakage check failed: chronological_ok={chronological_ok}, "
            f"target_not_in_features={target_not_in_features}, "
            f"no_target_prefix_in_features={no_target_prefix_in_features}"
        )

    return {
        "passed": passed,
        "train_max_date": str(train_max.date()),
        "val_min_date": str(val_min.date()),
        "val_max_date": str(val_max.date()),
        "test_min_date": str(test_min.date()),
        "target_excluded_from_features": target_not_in_features,
    }
