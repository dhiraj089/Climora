<p align="center">
  <img src="public/branding/climora/climora-horizontal-logo.png" alt="Climora — Weather & Environmental Intelligence" width="420" />
</p>

<h1 align="center">CLIMORA</h1>

<p align="center">
  <strong>Your climate. Understood.</strong><br />
  <code>WEATHER · ENVIRONMENT · INTELLIGENCE</code>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Python-3-3776AB?logo=python&logoColor=white" alt="Python 3" />
</p>

---

## Overview

**Climora** is a mobile-first weather and environmental intelligence platform designed to help users understand current environmental conditions, explore historical climate patterns, identify upcoming seasonal hazards, and prepare for everyday weather changes across India.

It brings together live numerical weather prediction (NWP) and air quality APIs, interactive geospatial mapping, five-year historical climate analysis, and personalized preparation guidance in a unified responsive interface built for both mobile and desktop workflows.

> **Scope & Accuracy Note:** Climora relies on gridded weather models, reanalysis datasets, air quality model estimates, and a clearly labeled synthetic development archive. It does not claim nationwide street-level sensor precision, nor are all derived hazard indices independently validated against ground-station networks.

---

## Core Sections

Climora is organized into four functional groups spanning nine user-facing sections:

### Analysis & Forecast
1. **Heat Pulse** — Current environmental monitoring with live temperature, apparent heat stress, air quality index (AQI), rainfall conditions, interactive India-wide location selection, and telemetry summaries.
2. **Safe Hours** — 48-hour weather-based outdoor planning highlighting relatively suitable activity windows based on hourly thermal comfort, precipitation, UV/solar exposure, and air quality forecasts.
3. **Climate Echo** — Five-year climate exploration featuring seasonal patterns, monthly trends, annual comparisons, and historical climate context across Indian cities.

### Geospatial Views
4. **Heat Map** — Interactive geographical environmental visualization supporting multi-layer spatial exploration, thermal/hazard overlays, and India-wide regional inspection.

### Environmental Hazards
5. **PureAir** — Air quality monitoring with particulate matter (`PM2.5`, `PM10`) and pollutant breakdowns, short-term AQI forecasts, spatial mapping, and practical exposure guidance.
6. **RainFlow** — Live precipitation tracking, short-term rainfall forecasts, seasonal monsoon patterns, and five-year rainfall history.
7. **DrainSafe** — Rainfall-related waterlogging susceptibility and terrain-informed flood risk awareness with historical context and interactive map layers.
8. **Risk Horizon** — Multi-hazard seasonal environmental risk monitoring covering heat, winter cold, heavy rainfall, flood susceptibility, and air-quality hazard awareness.

### Decision & AI
9. **Intervention Plan** — Personalized weather preparation offering practical clothing guidance, hydration and nutrition suggestions, packing checklists, seasonal readiness plans, and everyday precautions, complemented by the Gemini-powered **Climora Assistant**.

---

## Climora Assistant

**Climora Assistant** (*Your climate. Understood.*) is a server-grounded environmental intelligence assistant integrated with all nine Climora sections:

- **Gemini AI Integration (`@google/genai`):** Uses server-side `GEMINI_API_KEY` (and optional `GEMINI_MODEL` override) with supported Gemini Flash-class models. Secrets are never exposed to the browser.
- **Verified Environmental Grounding:** Selectively queries Climora's live weather, 48-hour/7-day forecasts, PureAir CAMS AQI, Safe Hours windows, RainFlow outlook, DrainSafe terrain susceptibility, Risk Horizon seasonal risks, Intervention Plan recommendations, and 2021–2025 Climate Echo historical archive (clearly distinguishing synthetic development data from ERA5 reanalysis).
- **Live & India-Wide Location Support:** Supports explicit GPS consent, manual city/state search across India, follow-up conversation location retention, and National India overview.
- **Multilingual Support:** Responds in English, Hindi (`हिंदी`), and Marathi (`मराठी`) while preserving accurate scientific units.
- **Graceful Non-AI Fallback:** If `GEMINI_API_KEY` is unconfigured or provider quotas are reached, the assistant transparently serves verified **Climora Data Summary** responses with structured cards, source attributions, and section links.
- **Responsive UI:** Uses Climora's warm ivory and sage-green palette with a desktop floating chat panel (`≥768px`) and a full-screen safe-area-aware mobile sheet (`<768px`) positioned cleanly above mobile bottom navigation.

**Configuration & Quotas:** Set `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`) in `.env.local` for local development or in Vercel Environment Variables for production. Free-tier Google AI Studio keys are subject to Google's per-minute and daily rate limits; `/api/chat` also enforces request size, message length, concurrency, and per-instance rate-limit protections.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend & App Framework** | Next.js 16 (App Router), React 19, TypeScript 5.7 |
| **Styling & UI** | Tailwind CSS 4, Base UI (`@base-ui/react`), Lucide Icons, `tw-animate-css` |
| **Geospatial & Mapping** | MapLibre GL (`maplibre-gl`), Leaflet (`leaflet`) |
| **Data Visualization & Export** | Recharts (`recharts`), jsPDF (`jspdf`, `jspdf-autotable`) |
| **Data & ML Pipeline** | Python 3, SQLite (`data/weather/heatshield_weather.sqlite`), CSV datasets, scikit-learn / joblib experimental artifacts |
| **External APIs & Optional Services** | Open-Meteo (Weather, Air Quality CAMS, Geocoding, ERA5 Archive), Google Gemini API (`@google/genai`, optional), Google Earth Engine (optional), Twilio SMS/WhatsApp (optional) |

---

## Data Sources & Provenance

Climora separates authentic third-party environmental feeds from synthetic development data and surfaces provenance metadata in its API responses:

- **Live Weather & 48-Hour Forecasts:** [Open-Meteo Weather Forecast API](https://open-meteo.com/en/docs) (NWP models including ECMWF IFS, GFS, ICON). *Model estimates & forecasts; CC BY 4.0 for non-commercial use.*
- **Air Quality (PM2.5, PM10, US AQI):** [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) powered by Copernicus Atmosphere Monitoring Service (CAMS). *Global model estimates, not direct street-level regulatory monitors.*
- **Location Search & Geocoding:** [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api) (GeoNames).
- **Historical Weather Reanalysis:** [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api) (ECMWF ERA5 / ERA5-Land reanalysis). *Gridded reanalysis output, not direct station records.*
- **Basemaps & Elevation/Terrain Context:** OpenStreetMap standard tiles (default key-free basemap), optional CARTO Voyager basemap (`NEXT_PUBLIC_CARTO_BASEMAP_KEY`), and regional terrain/topography profiles.
- **Satellite & Remote Sensing Foundation (Optional):** Prepared for Google Earth Engine (USGS/NASA Landsat 8/9, ESA Sentinel-2, NASA MODIS, USGS SRTM, ESA WorldCover, JRC GHSL). Remains inactive and reports `SATELLITE_PROVIDER_NOT_CONFIGURED` unless Earth Engine credentials are configured.
- **Five-Year Development Dataset (`Weather Data/`):** Contains **synthetic development data** covering **2021–2025** across **20 selected Indian cities** (`1,200` monthly records in `Weather Data/Weather Data.csv` and `36,520` daily records in `Weather Data/weather_daily.csv`, generated reproducibly via `Weather Data/generate_weather_data.py`). **This dataset is synthetic and must not be represented as verified historical weather observations or satellite retrievals.** See [Weather Data/README.md](Weather%20Data/README.md) for full details.

---

## Project Structure

```text
Climora/
├── app/                     # Next.js App Router pages, layout, manifest & API routes
│   └── api/                 # Server endpoints (environment, weather, geospatial, predictions, chat, alerts)
├── components/              # UI components, branding, and all nine dashboard sections
├── data/                    # Processed weather SQLite store, ML splits & geospatial metadata
├── docs/                    # Technical documentation (data provenance, pipelines, ML & APIs)
├── hooks/                   # Custom React hooks (responsive layout, ambient audio)
├── lib/                     # Domain services (environment, weather, geospatial, predictions, branding)
├── output/                  # Experimental ML metrics, SHAP explanations & model registry
├── pipeline/                # Python data ingestion, feature engineering, training & test suite
├── public/                  # Official Climora branding assets, icons, maps & static media
├── scripts/                 # Verification and API testing scripts
├── services/                # Optional external notification services (Twilio)
├── Weather Data/            # 2021–2025 synthetic development archive & generator script
├── .env.example             # Environment variable template
├── .gitignore               # Git ignore rules
├── next.config.mjs          # Next.js configuration
├── package.json             # Dependencies and scripts
├── pnpm-lock.yaml           # Locked pnpm dependency graph
└── README.md
```

---

## Local Installation

### Prerequisites
- **Node.js:** v20+ (TypeScript 5.7, `@types/node` v24)
- **pnpm:** v9+ or v10+
- **Python 3** *(optional, only required for running the `pipeline/` data and ML scripts)*

### Setup & Run

```bash
# 1. Clone the repository
git clone https://github.com/dhiraj089/Climora.git
cd Climora

# 2. Install dependencies using the locked dependency graph
pnpm install --frozen-lockfile

# 3. Configure environment variables (optional integrations)
cp .env.example .env.local
# Edit .env.local if enabling Gemini AI chat, CARTO basemaps, Google Earth Engine, or Twilio alerts.
# Core Open-Meteo weather, AQI, rainfall, and geocoding features work without API keys.

# 4. Start the local development server
pnpm dev
```

Open the localhost URL reported by Next.js (typically `http://localhost:3000`).

### Production Build & Start

```bash
pnpm build
pnpm start
```

### Environment Variables

| Variable | Requirement | Scope | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_CARTO_BASEMAP_KEY` | Optional | Public (Client) | Enables CARTO Voyager basemap in PureAir (falls back to OpenStreetMap when unset) |
| `GEMINI_API_KEY` | Optional | Server-only | Enables the Climora AI Assistant (`/api/chat`) |
| `ENABLE_EXPERIMENTAL_ML` | Optional | Server-only | Toggles experimental ML routes (`true` in dev, `false` in prod by default) |
| `GEE_PROJECT_ID` | Optional | Server-only | Google Earth Engine project ID for authentic satellite ingestion |
| `GEE_SERVICE_ACCOUNT_KEY_PATH` | Optional | Server-only | Path to GEE service-account credentials (never commit key files) |
| `TWILIO_ACCOUNT_SID` | Optional | Server-only | Twilio account SID for SMS/WhatsApp hazard alerts |
| `TWILIO_AUTH_TOKEN` | Optional | Server-only | Twilio auth token |
| `TWILIO_PHONE_NUMBER` | Optional | Server-only | Twilio sender phone number for SMS |
| `TWILIO_WHATSAPP_NUMBER` | Optional | Server-only | Twilio sender number for WhatsApp |
| `OFFICIAL_ALERT_PHONE` | Optional | Server-only | Recipient number for automated threshold alerts |

---

## Screenshots

*Live desktop and mobile screenshot gallery is pending capture from a production build.*

---

## Developer

**Dhiraj Jadhav**

- **GitHub:** [https://github.com/dhiraj089](https://github.com/dhiraj089)
- **Portfolio:** [https://dhirajjadhavportfolio.vercel.app/](https://dhirajjadhavportfolio.vercel.app/)

---

## Environmental Data Disclaimer

Climora provides informational weather and environmental guidance only. Weather forecasts, air quality values, heat stress indices, rainfall estimates, and historical climate visualizations may be model-estimated, forecast-based, derived from historical reanalysis (such as ECMWF ERA5), or backed by the clearly labeled 2021–2025 synthetic development dataset (`Weather Data/`).

Climora does **not** replace official meteorological agencies, municipal disaster management authorities, air quality monitoring boards, or emergency advisories (such as IMD, NDMA, or CPCB). Always consult official government and emergency sources for safety-critical decisions.

---

## License

No open-source license has been selected for this repository yet. All rights reserved by the author unless a license is explicitly added. Third-party datasets, maps, and libraries remain subject to their respective licenses and attribution terms.
