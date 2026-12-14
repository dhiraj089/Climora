# Heat Shield India — India-Wide Coverage Validation Report

**Generated At:** 2026-12-08T16:08:38.502Z  
**Verification Target:** `http://localhost:3000`  
**Geographical Source:** GeoNames via Open-Meteo Geocoding API (CC BY 4.0)  
**Weather & Air Quality Providers:** Open-Meteo NWP Forecast API & Copernicus CAMS Air Quality API  

---

## 1. Executive Summary (Measured Runtime Results)

| Metric | Measured Result | Notes |
| --- | --- | --- |
| **States & UTs configured** | **36/36** | All 28 States + 8 Union Territories (137 representative locations) |
| **Weather requests successful** | **36/36** | Live Open-Meteo NWP 2m air temp, humidity, 24h rain, 10m wind |
| **Air quality requests successful** | **36/36** | Live Copernicus CAMS US EPA AQI & PM2.5/PM10 |
| **Hourly chart data available** | **36/36** | Today, Yesterday, and 7-day past hourly air temperature |
| **Regional isolation verified** | **36/36** | Zero unrelated national cities leaking into state hotspots/banner |
| **Representative cities verified** | **25/25** | Includes Itanagar, Tawang, Kohima, Aizawl, Leh, Port Blair, Kavaratti |
| **Dynamic India geocoding search** | **PASS** | Tested `/api/environment/locations?q=Siliguri` (non-historical city) |
| **Coordinate-based live lookup** | **PASS** | Tested `scope=coordinates&lat=27.0844&lon=93.6053` |
| **Authentic satellite data (LST/NDVI)** | **0/36** | Google Earth Engine credentials not configured on host |

---

## 2. National View Verification

- **Service State:** CACHED
- **Monitored Representative Locations:** 46/46 across **36/36 States & UTs**
- **Sampled Mean Air Temperature:** 18.1°C
- **Sampled Median US AQI (CAMS):** 136
- **Sampled Mean 24h Rainfall:** 0.9 mm
- **Sampled Mean Wind:** 6.4 km/h (NNW, vector mean)
- **Heat Stress Classification:** Low
- **Hourly Chart Points Populated:** 17/17

---

## 3. State & Union Territory Coverage Matrix (All 36 Regions)

| # | Region | Locs | Valid Coords | Weather | Temp (°C) | AQI (US) | Rain (24h) | Wind | Chart | Isolation | LST / NDVI |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| 1 | Andaman and Nicobar Islands | 2/2 | Yes | OK | 24.8°C | 67 | 0 mm | 11.8 km/h NNE | OK (17h) | PASS | GEE not configured |
| 2 | Andhra Pradesh | 5/5 | Yes | OK | 24°C | 163 | 0 mm | 5.2 km/h E | OK (17h) | PASS | GEE not configured |
| 3 | Arunachal Pradesh | 6/6 | Yes | OK | 8.5°C | 66 | 11.9 mm | 3.1 km/h WSW | OK (17h) | PASS | GEE not configured |
| 4 | Assam | 5/5 | Yes | OK | 16.6°C | 166 | 6.9 mm | 5.5 km/h ENE | OK (17h) | PASS | GEE not configured |
| 5 | Bihar | 4/4 | Yes | OK | 16.5°C | 139 | 0 mm | 7.6 km/h WSW | OK (17h) | PASS | GEE not configured |
| 6 | Chandigarh | 1/1 | Yes | OK | 13.7°C | 123 | 0 mm | 12 km/h NNW | OK (17h) | PASS | GEE not configured |
| 7 | Chhattisgarh | 4/4 | Yes | OK | 19.2°C | 137 | 0 mm | 6 km/h ESE | OK (17h) | PASS | GEE not configured |
| 8 | Dadra and Nagar Haveli and Daman and Diu | 3/3 | Yes | OK | 24.5°C | 121 | 0 mm | 2.2 km/h NE | OK (17h) | PASS | GEE not configured |
| 9 | Delhi | 2/2 | Yes | OK | 16.3°C | 141 | 0 mm | 5.5 km/h WNW | OK (17h) | PASS | GEE not configured |
| 10 | Goa | 2/2 | Yes | OK | 26.2°C | 120 | 0 mm | 4.9 km/h N | OK (17h) | PASS | GEE not configured |
| 11 | Gujarat | 6/6 | Yes | OK | 24.5°C | 114 | 0 mm | 8 km/h NW | OK (17h) | PASS | GEE not configured |
| 12 | Haryana | 4/4 | Yes | OK | 15.7°C | 149 | 0 mm | 8 km/h NW | OK (17h) | PASS | GEE not configured |
| 13 | Himachal Pradesh | 4/4 | Yes | OK | 4.1°C | 65 | 0 mm | 1.8 km/h NE | OK (17h) | PASS | GEE not configured |
| 14 | Jammu and Kashmir | 4/4 | Yes | OK | 1.9°C | 152 | 0 mm | 2.8 km/h ENE | OK (17h) | PASS | GEE not configured |
| 15 | Jharkhand | 4/4 | Yes | OK | 16.7°C | 130 | 0 mm | 7.4 km/h WNW | OK (17h) | PASS | GEE not configured |
| 16 | Karnataka | 5/5 | Yes | OK | 23.8°C | 89 | 0 mm | 8.3 km/h ENE | OK (17h) | PASS | GEE not configured |
| 17 | Kerala | 4/4 | Yes | OK | 27°C | 152 | 0.2 mm | 6.1 km/h NNW | OK (17h) | PASS | GEE not configured |
| 18 | Ladakh | 2/2 | Yes | OK | -15.9°C | 52 | 0 mm | 2.7 km/h N | OK (17h) | PASS | GEE not configured |
| 19 | Lakshadweep | 2/2 | Yes | OK | 29.4°C | 107 | 0 mm | 11.6 km/h NE | OK (17h) | PASS | GEE not configured |
| 20 | Madhya Pradesh | 5/5 | Yes | OK | 21.3°C | 122 | 0 mm | 4.7 km/h SSE | OK (17h) | PASS | GEE not configured |
| 21 | Maharashtra | 6/6 | Yes | OK | 25.6°C | 123 | 0 mm | 6.3 km/h NNW | OK (17h) | PASS | GEE not configured |
| 22 | Manipur | 3/3 | Yes | OK | 10.7°C | 145 | 0.2 mm | 3.6 km/h SW | OK (17h) | PASS | GEE not configured |
| 23 | Meghalaya | 3/3 | Yes | OK | 11.7°C | 157 | 0.2 mm | 5.3 km/h SSW | OK (17h) | PASS | GEE not configured |
| 24 | Mizoram | 3/3 | Yes | OK | 11.9°C | 117 | 0 mm | 2 km/h SE | OK (17h) | PASS | GEE not configured |
| 25 | Nagaland | 3/3 | Yes | OK | 11°C | 141 | 2.6 mm | 4.7 km/h NE | OK (17h) | PASS | GEE not configured |
| 26 | Odisha | 4/4 | Yes | OK | 20.6°C | 161 | 0 mm | 2.7 km/h SSW | OK (17h) | PASS | GEE not configured |
| 27 | Puducherry | 2/2 | Yes | OK | 25.5°C | 114 | 0 mm | 18.4 km/h NNE | OK (17h) | PASS | GEE not configured |
| 28 | Punjab | 4/4 | Yes | OK | 13.4°C | 162 | 0.1 mm | 7.8 km/h NNW | OK (17h) | PASS | GEE not configured |
| 29 | Rajasthan | 5/5 | Yes | OK | 20.9°C | 105 | 0 mm | 5.8 km/h NE | OK (17h) | PASS | GEE not configured |
| 30 | Sikkim | 3/3 | Yes | OK | 7.2°C | 125 | 21.8 mm | 3.8 km/h NW | OK (17h) | PASS | GEE not configured |
| 31 | Tamil Nadu | 5/5 | Yes | OK | 25.2°C | 116 | 0 mm | 11.8 km/h NE | OK (17h) | PASS | GEE not configured |
| 32 | Telangana | 4/4 | Yes | OK | 24.1°C | 154 | 0 mm | 4.7 km/h ESE | OK (17h) | PASS | GEE not configured |
| 33 | Tripura | 3/3 | Yes | OK | 17.2°C | 199 | 0.1 mm | 5.4 km/h WSW | OK (17h) | PASS | GEE not configured |
| 34 | Uttar Pradesh | 6/6 | Yes | OK | 17.8°C | 101 | 0 mm | 8.4 km/h WNW | OK (17h) | PASS | GEE not configured |
| 35 | Uttarakhand | 4/4 | Yes | OK | 8.7°C | 97 | 0 mm | 2.9 km/h NNE | OK (17h) | PASS | GEE not configured |
| 36 | West Bengal | 5/5 | Yes | OK | 15.2°C | 157 | 2 mm | 2.9 km/h W | OK (17h) | PASS | GEE not configured |

---

## 4. Representative Cities Verification (25 Cities)

| City | Status | Temp (°C) | US AQI | Rain (24h) | Wind (km/h) | Chart Hours | Synthetic History? |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Itanagar, Arunachal Pradesh | PASS | 12.8 | 91 | 14.3 mm | 5.2 | 17/17 | No (Live-only) |
| Tawang, Arunachal Pradesh | PASS | 3.7 | 49 | 7.3 mm | 3.1 | 17/17 | No (Live-only) |
| Kohima, Nagaland | PASS | 8.5 | 141 | 4.4 mm | 1.3 | 17/17 | No (Live-only) |
| Aizawl, Mizoram | PASS | 10.6 | 132 | 0 mm | 4 | 17/17 | No (Live-only) |
| Imphal, Manipur | PASS | 13.7 | 156 | 0.4 mm | 2.1 | 17/17 | No (Live-only) |
| Shillong, Meghalaya | PASS | 9.2 | 157 | 0 mm | 8.4 | 17/17 | No (Live-only) |
| Gangtok, Sikkim | PASS | 6.4 | 125 | 18.9 mm | 2.4 | 17/17 | No (Live-only) |
| Agartala, Tripura | PASS | 17.2 | 199 | 0 mm | 5.6 | 17/17 | No (Live-only) |
| Panaji, Goa | PASS | 26.6 | 108 | 0 mm | 5.7 | 17/17 | No (Live-only) |
| Ranchi, Jharkhand | PASS | 15.5 | 85 | 0 mm | 10.2 | 17/17 | No (Live-only) |
| Raipur, Chhattisgarh | PASS | 21.8 | 170 | 0 mm | 6.9 | 17/17 | No (Live-only) |
| Shimla, Himachal Pradesh | PASS | 2.8 | 69 | 0 mm | 2.2 | 17/17 | No (Live-only) |
| Dehradun, Uttarakhand | PASS | 10.7 | 107 | 0 mm | 1.1 | 17/17 | No (Live-only) |
| Leh, Ladakh | PASS | -14 | 46 | 0 mm | 3.5 | 17/17 | No (Live-only) |
| Srinagar, Jammu and Kashmir | PASS | -2.3 | 163 | 0 mm | 1.1 | 17/17 | No (Live-only) |
| Port Blair, Andaman and Nicobar Islands | PASS | 25.4 | 56 | 0 mm | 12 | 17/17 | No (Live-only) |
| Kavaratti, Lakshadweep | PASS | 29.4 | 104 | 0 mm | 11.1 | 17/17 | No (Live-only) |
| Puducherry, Puducherry | PASS | 24.9 | 122 | 0 mm | 17.9 | 17/17 | No (Live-only) |
| Daman, Dadra and Nagar Haveli and Daman and Diu | PASS | 24.8 | 121 | 0 mm | 3.4 | 17/17 | No (Live-only) |
| Chandigarh, Chandigarh | PASS | 13.7 | 123 | 0 mm | 12 | 17/17 | Yes (20-city) |
| Thane, Maharashtra | PASS | 26.3 | 182 | 0 mm | 5.7 | 17/17 | Yes (20-city) |
| Mumbai, Maharashtra | PASS | 26.8 | 182 | 0 mm | 10.1 | 17/17 | Yes (20-city) |
| Delhi, Delhi | PASS | 16.5 | 141 | 0 mm | 5.5 | 17/17 | Yes (20-city) |
| Bengaluru, Karnataka | PASS | 21.7 | 88 | 0 mm | 9.4 | 17/17 | Yes (20-city) |
| Chennai, Tamil Nadu | PASS | 25.5 | 124 | 0 mm | 12.6 | 17/17 | Yes (20-city) |

---

## 5. Satellite Data & Google Earth Engine Status

- **Current Status:** `SATELLITE_PROVIDER_NOT_CONFIGURED` (`0/36` regions with authentic LST/NDVI).
- **Exact Blocker:** No Google Earth Engine project ID (`GEE_PROJECT_ID`) or credentials (`GEE_SERVICE_ACCOUNT_KEY_PATH` / `~/.config/earthengine/credentials`) are configured on this machine, and `data/satellite/authentic/` contains 0 ingested authentic files.
- **Required Manual Setup:**
  1. Register a Google Cloud project with Earth Engine API enabled (no paid resources required for non-commercial research quota).
  2. Authenticate via `earthengine authenticate` or configure a service account key.
  3. Set `GEE_PROJECT_ID` (and optionally `GEE_SERVICE_ACCOUNT_KEY_PATH`) in `.env.local`.
  4. Run the offline ingestion script `python pipeline/gee_satellite_ingestion.py --city <city_id>` (see `docs/SATELLITE_SETUP.md`).
- **Data Integrity Guarantee:** Air temperature and synthetic 2021–2025 monthly LST/NDVI are NEVER substituted for authentic satellite LST or NDVI.

## 6. Known Limitations

- Regional and national summaries aggregate sampled representative monitoring locations (137 total; 46 national sample across all 36 states & UTs), NOT a continuous nationwide spatial grid.
- Air quality values are Open-Meteo Copernicus CAMS ~40 km model estimates using the US EPA AQI scale, not official CPCB ground station NAQI readings.
- No official IMD/NDMA government warning webhook is connected; alert banners explicitly distinguish application advisories from official bulletins.
