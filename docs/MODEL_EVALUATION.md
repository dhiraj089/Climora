# Heat Shield India — Phase 5 Model Evaluation & Model Cards

> **CRITICAL DISCLAIMER:** All ML metrics below are measured on **SYNTHETIC** datasets (`2021-2025`). Strong fit on synthetic data reflects how well an algorithm captures the synthetic generator's mathematical structure and **does NOT establish real-world environmental prediction accuracy**.

---

## 1. Model 1 — Experimental Monthly LST Estimation (`Weather Data.csv`)

- **Splits:** Train `2021-2023` = 720 rows | Validation `2024` = 240 rows | Test `2025` = 240 rows.
- **Geographical Holdout:** Trained on 16 cities (`2021-2023`, 576 rows), evaluated on 4 unseen cities (`jaipur`, `kochi`, `guwahati`, `chandigarh`, `2024-2025`, 96 rows).

### 1.1 Daytime LST (`lst_day_mean_c`) — Selected: `linear_regression`

| Algorithm | Val MAE (°C) | Val RMSE (°C) | Val R² | Test MAE (°C) | Test RMSE (°C) | Test R² |
|---|---:|---:|---:|---:|---:|---:|
| Seasonal Climatology Baseline | 1.3128 | 1.6819 | 0.9095 | 1.3743 | 1.6708 | 0.9029 |
| **Linear Regression (Selected)** | **0.8039** | **1.0153** | **0.9670** | **0.8707** | **1.0567** | **0.9612** |
| Gradient Boosting Regressor | 0.8361 | 1.1138 | 0.9603 | 0.8675 | 1.0995 | 0.9580 |
| XGBoost Regressor | 0.8452 | 1.1193 | 0.9599 | 0.9018 | 1.1316 | 0.9555 |
| Random Forest Regressor | 0.9275 | 1.1979 | 0.9541 | 0.8925 | 1.1241 | 0.9560 |

- **4-City Geographical Holdout (Unseen Cities):** MAE = `0.7778 °C`, RMSE = `0.9673 °C`, R² = `0.9752`, Mean Bias = `-0.2125 °C`.

### 1.2 Nighttime LST (`lst_night_mean_c`) — Selected: `linear_regression`

| Algorithm | Val MAE (°C) | Val RMSE (°C) | Val R² | Test MAE (°C) | Test RMSE (°C) | Test R² |
|---|---:|---:|---:|---:|---:|---:|
| Seasonal Climatology Baseline | 1.0515 | 1.3115 | 0.9284 | 1.1907 | 1.5159 | 0.9066 |
| **Linear Regression (Selected)** | **0.4829** | **0.5883** | **0.9856** | **0.4845** | **0.6164** | **0.9846** |
| Gradient Boosting Regressor | 0.5064 | 0.6204 | 0.9840 | 0.5328 | 0.6778 | 0.9813 |
| XGBoost Regressor | 0.5134 | 0.6334 | 0.9833 | 0.5305 | 0.6808 | 0.9812 |
| Random Forest Regressor | 0.5301 | 0.6533 | 0.9822 | 0.5658 | 0.7010 | 0.9800 |

- **4-City Geographical Holdout (Unseen Cities):** MAE = `0.5149 °C`, RMSE = `0.6482 °C`, R² = `0.9847`, Mean Bias = `-0.0063 °C`.

---

## 2. Model 2 — Experimental Daily Temperature Forecasting (`weather_daily.csv`)

- **Splits (after 30-day rolling warmup):**
  - 1-day: Train = `21,300` | Val = `7,320` | Test = `7,300`
  - 3-day: Train = `21,260` | Val = `7,320` | Test = `7,300`
  - 7-day: Train = `21,180` | Val = `7,320` | Test = `7,300`
- **SARIMA Walk-Forward Benchmark (3 representative cities: Thane, Delhi, Jaipur — 1-day horizon):**
  - Val 2024 Mean: MAE = `1.2458 °C`, RMSE = `1.6322 °C`, R² = `0.7943`
  - Test 2025 Mean: MAE = `1.2059 °C`, RMSE = `1.5774 °C`, R² = `0.8201`

### 2.1 Multi-Horizon Comparison (Selected: `xgboost` for 1d, 3d, 7d)

| Horizon | Algorithm | Val MAE (°C) | Val RMSE (°C) | Val R² | Test MAE (°C) | Test RMSE (°C) | Test R² |
|---|---|---:|---:|---:|---:|---:|---:|
| **1-Day** | Persistence Baseline | 1.2969 | 1.6662 | 0.8840 | 1.3015 | 1.6899 | 0.8812 |
| 1-Day | Seasonal Average Baseline | 1.5721 | 1.9844 | 0.8355 | 1.6300 | 2.0344 | 0.8278 |
| 1-Day | Random Forest (lag features) | 1.1923 | 1.5256 | 0.9028 | 1.2055 | 1.5491 | 0.9002 |
| **1-Day** | **XGBoost (Selected)** | **1.1756** | **1.4992** | **0.9061** | **1.1678** | **1.4841** | **0.9084** |
| **3-Day** | Persistence Baseline | 1.8363 | 2.3327 | 0.7727 | 1.8394 | 2.3720 | 0.7660 |
| 3-Day | Seasonal Average Baseline | 1.5725 | 1.9849 | 0.8354 | 1.6305 | 2.0349 | 0.8278 |
| 3-Day | Random Forest (lag features) | 1.5039 | 1.8945 | 0.8501 | 1.5282 | 1.9314 | 0.8448 |
| **3-Day** | **XGBoost (Selected)** | **1.4629** | **1.8455** | **0.8577** | **1.4853** | **1.8669** | **0.8550** |
| **7-Day** | Persistence Baseline | 2.1333 | 2.7343 | 0.6877 | 2.1848 | 2.8105 | 0.6714 |
| 7-Day | Seasonal Average Baseline | 1.5729 | 1.9855 | 0.8353 | 1.6301 | 2.0342 | 0.8279 |
| 7-Day | Random Forest (lag features) | 1.5659 | 1.9739 | 0.8373 | 1.6118 | 2.0329 | 0.8281 |
| **7-Day** | **XGBoost (Selected)** | **1.5425** | **1.9416** | **0.8425** | **1.5682** | **1.9700** | **0.8386** |

- **4-City Geographical Holdout (Unseen Cities, 2,924 rows):**
  - 1-Day XGBoost: MAE `1.1870 °C`, RMSE `1.5159 °C`, R² `0.9161`
  - 3-Day XGBoost: MAE `1.4996 °C`, RMSE `1.8954 °C`, R² `0.8689`
  - 7-Day XGBoost: MAE `1.6663 °C`, RMSE `2.1059 °C`, R² `0.8381`

---

## 3. SHAP Explainability Summary

- **LST Day & LST Night (`LinearRegression`):** Explained via `shap.LinearExplainer` on 120 representative training samples (`output/explanations/lst_day_shap.json`, `lst_night_shap.json`, and PNG bar/summary plots in `output/explanations/plots/`).
- **1-Day Daily Temperature (`XGBRegressor`):** Explained via XGBoost native exact TreeSHAP (`pred_contribs=True`) (`output/explanations/temp_forecast_1d_shap.json` and PNG plots).
- **Causal Disclaimer:** SHAP attributions describe how the synthetic-trained model weights features and do NOT prove physical or environmental causation.

---

## 4. Required Authentic-Data Validation Before Production Promotion

Before any model can transition from `EXPERIMENTAL_SYNTHETIC` to `VALIDATED`:
1. Retrain and evaluate LST models against authentic cloud-screened Landsat 8/9 and MODIS LST + Sentinel-2 NDVI/NDBI/NDWI rasters paired with IMD/ERA5-Land weather.
2. Validate daily temperature forecasting models against authentic multi-year IMD/station records across multiple Indian climate zones.
3. Acquire verified historical municipal flood/waterlogging incident records, DEM/slope, soil moisture, and drainage networks before training any supervised flood model.
