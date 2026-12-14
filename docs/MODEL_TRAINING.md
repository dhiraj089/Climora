# Heat Shield India — Phase 5 Model Training & Feature Engineering

## 1. Python Environment

- **Virtual Environment:** `.venv/` (Python `3.10.11`, excluded from Git via `.gitignore`)
- **Requirements File:** `pipeline/requirements-ml.txt`
- **Core Pinned Dependencies:** `pandas==2.3.3`, `numpy==2.2.6`, `scikit-learn==1.7.2`, `scipy==1.15.3`, `xgboost==3.2.0`, `statsmodels==0.15.0`, `shap==0.49.1`, `joblib==1.6.0`, `matplotlib==3.10.9`, `pyarrow==25.0.1`, `pytest==9.2.0`, `pythermalcomfort==4.6.2`.
- **Excluded Heavy Frameworks:** TensorFlow and PyTorch were intentionally NOT installed; efficient linear, ensemble, and gradient-boosted baselines are preferred prior to authentic observational data acquisition.

---

## 2. Data Validation & Cleaning

Implemented in `pipeline/feature_engineering/validation.py`:
- Loads untouched originals: `Weather Data/Weather Data.csv` (1,200 rows, 20 cities) and `Weather Data/weather_daily.csv` (36,520 rows, 20 cities).
- Verifies schema completeness, zero missing values, zero duplicates, valid ISO dates (`2021-01-01` to `2025-12-31`), valid India coordinates (`lat 6–38`, `lon 68–98`), temperature ordering (`min <= mean <= max`), humidity `[0, 100]`, rainfall `>= 0`, cloud cover `[0, 100]`, NDVI/NDBI/NDWI `[-1, 1]`, finite numerics, and `data_status == SYNTHETIC`.
- Flags extreme observations (>4σ) for auditability while retaining genuine extremes.
- Writes separate processed tables to `data/ml_processed/monthly_cleaned.csv` and `data/ml_processed/daily_cleaned.csv` and writes `output/model_metrics/data_validation_report.json`.

---

## 3. Feature Engineering & Leakage Prevention

Implemented in `pipeline/feature_engineering/features.py`:
- **Chronological Split Policy (Zero Random Shuffling):**
  - **Training:** `2021-01-01` to `2023-12-31`
  - **Validation:** `2024-01-01` to `2024-12-31` (model selection & conformal residual calibration)
  - **Testing:** `2025-01-01` to `2025-12-31` (strictly isolated final evaluation)
- **Monthly LST Features (19 features):** `latitude`, `longitude`, `month`, `season_code`, `month_sin`, `month_cos`, `air_temp_mean_c`, `air_temp_min_mean_c`, `air_temp_max_mean_c`, `diurnal_temp_range_c`, `humidity_mean_pct`, `rainfall_total_mm`, `wind_speed_mean_kmh`, `cloud_cover_mean_pct`, `solar_radiation_mean_mj_m2_day`, `ndvi`, `ndbi`, `ndwi`, `air_temp_anomaly_vs_train_clim_c` (climatology fit on 2021–2023 train split ONLY). Same-month LST and LST lags are excluded from inputs to prevent target leakage.
- **Daily Temperature Forecast Features (34 features):** Location (`latitude`, `longitude`), calendar/cyclical (`month`, `day_of_year`, `season_code`, `month_sin/cos`, `doy_sin/cos`), day-`t` weather (`air_temp_mean/min/max`, `diurnal_temp_range_c`, `humidity_pct`, `rainfall_mm`, `wind_speed_kmh`, `cloud_cover_pct`, `solar_radiation_mj_m2_day`), strictly past lags (`1d, 2d, 3d, 7d, 14d`), trailing rolling statistics (`3d, 7d, 14d, 30d` mean, `7d` std, `3d vs 14d` trend, `7d` humidity/rainfall/solar/cloud), and train-only climatology anomaly. Satellite indices are NEVER included in daily tables.
- **Automated Leakage Assertions:** `verify_no_data_leakage()` asserts `train_max < val_min` and `val_max < test_min` and confirms no target columns appear in feature lists.

---

## 4. Reproducible Commands

```powershell
# 1. Run full offline validation, training, evaluation, SHAP, precomputation & registry pipeline
.\.venv\Scripts\python.exe -m pipeline.training.run_all

# 2. Run automated Python ML unit & governance tests
.\.venv\Scripts\python.exe -m pytest pipeline/tests/test_phase5_ml.py -v
```
