/**
 * GET /api/models/explainability?modelId=lst_day_experimental_v1&city=thane
 * Returns genuine SHAP global feature importance and local explanations
 * generated offline from the selected trained experimental models.
 */
import { NextResponse } from "next/server"
import {
  getShapExplanation,
  isExperimentalMlEnabled,
  listAvailableShapModelIds,
} from "@/lib/predictions"

export async function GET(request: Request) {
  if (!isExperimentalMlEnabled()) {
    return NextResponse.json(
      {
        status: "DISABLED",
        dataClassification: "EXPERIMENTAL_SYNTHETIC",
        error:
          "Experimental SHAP explainability endpoints are disabled in production by default. Set ENABLE_EXPERIMENTAL_ML=true only for non-production research.",
      },
      { status: 403 }
    )
  }

  const { searchParams } = new URL(request.url)
  const modelId = searchParams.get("modelId")?.trim() || "lst_day_experimental_v1"
  const city = searchParams.get("city")?.trim().toLowerCase() || null

  const shapDoc = getShapExplanation(modelId) as Record<string, any> | null
  if (!shapDoc) {
    return NextResponse.json(
      {
        status: "UNSUPPORTED",
        error: `No SHAP explanation available for modelId '${modelId}'.`,
        supportedModelIds: listAvailableShapModelIds(),
      },
      { status: 404 }
    )
  }

  const localList: Array<Record<string, any>> = shapDoc.local_explanations ?? []
  const filteredLocal = city
    ? localList.filter((item) => String(item.city_id).toLowerCase() === city)
    : localList

  return NextResponse.json({
    ...shapDoc,
    local_explanations: filteredLocal,
    requestedCity: city,
  })
}
