# Heat Shield India — Google Earth Engine Setup Guide (`docs/SATELLITE_SETUP.md`)

**Phase 4 — Optional Authentic Satellite Provider Setup (Windows PowerShell)**  
Developer: Dhiraj Jadhav

---

## 1. Prerequisites & Official Documentation

Google Earth Engine is **optional**. Without it, Heat Shield India operates normally using the validated 2021–2025 `SYNTHETIC` proxies and transparently reports `SATELLITE_PROVIDER_NOT_CONFIGURED` for authentic satellite endpoints.

- Earth Engine Overview: https://developers.google.com/earth-engine
- Access & Registration (Noncommercial / Research): https://developers.google.com/earth-engine/guides/access
- Authentication Guide: https://developers.google.com/earth-engine/guides/auth

> **Cost & Security Rules:**
> - Register a Google Cloud Project for **noncommercial / academic research** Earth Engine access (no paid billing required for standard noncommercial quotas).
> - Never enable paid cloud services unnecessarily.
> - Never commit credentials, OAuth tokens, or service-account JSON keys to Git.

---

## 2. Step-by-Step Windows PowerShell Setup

Run these commands from the project root (`HeatShield-Recovered`):

### Step 1: Create an isolated Python virtual environment
```powershell
python -m venv .venv-satellite
.\.venv-satellite\Scripts\Activate.ps1
```

### Step 2: Install the official Earth Engine Python library
```powershell
python -m pip install --upgrade pip
pip install -r pipeline\requirements-satellite.txt
```

### Step 3: Authenticate with Google Earth Engine
```powershell
earthengine authenticate
```
Follow the browser sign-in flow and grant only the required Earth Engine read permissions. Credentials are stored locally in `%USERPROFILE%\.config\earthengine\credentials` (outside the repository).

### Step 4: Configure your registered Google Cloud Project ID
Add your registered noncommercial Earth Engine project ID to `.env.local` (never committed):
```env
GEE_PROJECT_ID=your-registered-ee-project-id
```
Or set it in your current PowerShell session:
```powershell
$env:GEE_PROJECT_ID = "your-registered-ee-project-id"
```

### Step 5: Verify configuration
```powershell
python pipeline\gee_satellite_ingestion.py --check
```
- Before setup: returns `"status": "SATELLITE_PROVIDER_NOT_CONFIGURED"`.
- After setup: returns `"status": "CONFIGURED"`.

### Step 6: Run the small Thane pilot retrieval test
```powershell
python pipeline\gee_satellite_ingestion.py --city thane --pilot
```
This retrieves a single-month pilot composite (April 2024) over the 15 km Thane study-area buffer and writes `data/satellite/authentic/thane_authentic_monthly.json`.

### Step 7: Expand to 2021–2025 monthly history (controlled batch)
```powershell
python pipeline\gee_satellite_ingestion.py --city thane --start 2021-01-01 --end 2025-12-31
```

---

## 3. Running the Local Validation Pipeline (No GEE Required)

To re-validate `Weather Data/Weather Data.csv` and regenerate local geospatial metadata using Python standard library only:

```powershell
python pipeline\satellite_data_pipeline.py
```
