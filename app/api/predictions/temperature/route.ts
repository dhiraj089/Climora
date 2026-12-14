/**
 * GET /api/predictions/temperature?city=thane&horizon=1
 * Returns precomputed EXPERIMENTAL_SYNTHETIC daily temperature forecasts
 * (horizons: 1, 3, or 7 days). Disabled in production by default.
 * Authentic 48-hour hourly forecasts remain exclusively at /api/environment/forecast.
 */
import { NextResponse } from "next/server"
import {
  getPrecomputedExperimentalPredictions,
  isExperimentalMlEnabled,
} from "@/lib/predictions"

const SUPPORTED_HORIZONS = new Set(["1", "3", "7", "all"])

export async function GET(request: Request) {
  if (!isExperimentalMlEnabled()) {
    return NextResponse.json(
      {
        status: "DISABLED",
        dataClassification: "EXPERIMENTAL_SYNTHETIC",
        error:
          "Experimental synthetic daily temperature forecasting endpoint is disabled in production by default. Use /api/environment/forecast for authentic 48-hour hourly weather forecasts.",
      },
      { status: 403 }
    )
  }

  const { searchParams } = new URL(request.url)
  const city = (searchParams.get("city") || "thane").trim().toLowerCase()
  const horizon = (searchParams.get("horizon") || "all").trim().toLowerCase()

  if (!SUPPORTED_HORIZONS.has(horizon)) {
    return NextResponse.json(
      {
        status: "UNSUPPORTED",
        error: `Unsupported forecast horizon '${horizon}'. Only daily horizons 1, 3, 7 (or 'all') are trained. Do NOT request hourly horizons from daily ML models; use /api/environment/forecast for authentic 48-hour hourly forecasts.`,
        supportedHorizons: ["1", "3", "7", "all"],
      },
      { status: 400 }
    )
  }

  const precomputed = getPrecomputedExperimentalPredictions()
  if (!precomputed) {
    return NextResponse.json(
      {
        status: "UNAVAILABLE",
        error: "Precomputed experimental predictions not found. Run the Phase 5 training pipeline.",
      },
      { status: 503 }
    )
  }

  const cityEntry = precomputed.temperature_daily_by_city?.[city]
  if (!cityEntry) {
    return NextResponse.json(
      {
        status: "UNSUPPORTED",
        dataClassification: "EXPERIMENTAL_SYNTHETIC",
        error: `City '${city}' is not in the 20-city synthetic training registry.`,
        supportedCities: Object.keys(precomputed.temperature_daily_by_city ?? {}).sort(),
      },
      { status: 404 }
    )
  }

  const selectedHorizons =
    horizon === "all" ? cityEntry.horizons : { [`${horizon}d`]: cityEntry.horizons[`${horizon}d`] }

  return NextResponse.json({
    location: {
      cityId: cityEntry.city_id,
      displayName: `${cityEntry.city}, ${cityEntry.state}`,
      state: cityEntry.state,
      latitude: cityEntry.latitude,
      longitude: cityEntry.longitude,
    },
    predictionTimestamp: precomputed.generated_at,
    targetPeriod: `origin_${cityEntry.origin_date}_plus_${horizon === "all" ? "1d_3d_7d" : `${horizon}d`}`,
    inputDataSources: ["Weather Data/weather_daily.csv (SYNTHETIC daily records)"],
    dataClassification: "EXPERIMENTAL_SYNTHETIC",
    modelName: "Experimental Daily Air Temperature Forecasting Pipeline",
    modelVersion: "1.0.0-experimental",
    results: {
      originDate: cityEntry.origin_date,
      originAirTempMeanC: cityEntry.origin_air_temp_mean_c,
      horizons: selectedHorizons,
      authentic48hForecastEndpoint: `/api/environment/forecast?city=${encodeURIComponent(city)}`,
    },
    units: "°C",
    uncertainty: {
      available: true,
      method: "Empirical 90% split-conformal intervals from 2024 synthetic validation residuals",
      isRealWorldCalibrated: false,
      note: "Synthetic-data prediction intervals are NOT validated real-world forecast uncertainty.",
    },
    validationStatus: "EXPERIMENTAL_SYNTHETIC",
    knownLimitations: [
      "Trained solely on synthetic daily records (2021-2023); NOT a validated 48-hour hourly forecast model.",
      "Authentic user-facing 48-hour hourly forecasts are served exclusively by /api/environment/forecast (Phase 3 Open-Meteo NWP).",
    ],
  })
}
