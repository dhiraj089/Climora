/**
 * GET /api/predictions/lst?city=thane
 * Returns precomputed EXPERIMENTAL_SYNTHETIC monthly daytime & nighttime LST
 * estimates. Disabled in production by default to prevent presenting synthetic
 * predictions as authentic satellite LST measurements.
 */
import { NextResponse } from "next/server"
import {
  getPrecomputedExperimentalPredictions,
  isExperimentalMlEnabled,
} from "@/lib/predictions"

export async function GET(request: Request) {
  if (!isExperimentalMlEnabled()) {
    return NextResponse.json(
      {
        status: "DISABLED",
        dataClassification: "EXPERIMENTAL_SYNTHETIC",
        error:
          "Experimental synthetic LST prediction endpoint is disabled in production by default. Authentic satellite LST requires configured Google Earth Engine / Landsat / MODIS pipelines.",
      },
      { status: 403 }
    )
  }

  const { searchParams } = new URL(request.url)
  const city = (searchParams.get("city") || "thane").trim().toLowerCase()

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

  const cityEntry = precomputed.lst_monthly_by_city?.[city]
  if (!cityEntry) {
    return NextResponse.json(
      {
        status: "UNSUPPORTED",
        dataClassification: "EXPERIMENTAL_SYNTHETIC",
        error: `City '${city}' is not in the 20-city synthetic training registry.`,
        supportedCities: Object.keys(precomputed.lst_monthly_by_city ?? {}).sort(),
      },
      { status: 404 }
    )
  }

  return NextResponse.json({
    location: {
      cityId: cityEntry.city_id,
      displayName: `${cityEntry.city}, ${cityEntry.state}`,
      state: cityEntry.state,
      latitude: cityEntry.latitude,
      longitude: cityEntry.longitude,
    },
    predictionTimestamp: precomputed.generated_at,
    targetPeriod: cityEntry.reference_month,
    inputDataSources: ["Weather Data/Weather Data.csv (SYNTHETIC monthly records)"],
    dataClassification: "EXPERIMENTAL_SYNTHETIC",
    modelName: "Experimental Monthly Daytime & Nighttime LST Estimators",
    modelVersion: "1.0.0-experimental",
    results: {
      lstDay: cityEntry.lst_day_prediction,
      lstNight: cityEntry.lst_night_prediction,
      syntheticReferenceObserved: {
        lstDayMeanC: cityEntry.observed_synthetic_lst_day_c,
        lstNightMeanC: cityEntry.observed_synthetic_lst_night_c,
        airTempMeanC: cityEntry.air_temp_mean_c,
        ndvi: cityEntry.ndvi,
        ndbi: cityEntry.ndbi,
        ndwi: cityEntry.ndwi,
      },
    },
    units: "°C",
    uncertainty: {
      available: true,
      method: "Empirical 90% split-conformal intervals from 2024 synthetic validation residuals",
      isRealWorldCalibrated: false,
      note: "Synthetic-data prediction intervals are NOT validated real-world uncertainty.",
    },
    validationStatus: "EXPERIMENTAL_SYNTHETIC",
    knownLimitations: [
      "Trained solely on synthetic monthly Weather Data (2021-2023).",
      "MUST NOT be represented as actual satellite LST observations.",
      "Disabled in production until validated against authentic independent MODIS/Landsat observations.",
    ],
  })
}
