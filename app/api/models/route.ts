/**
 * GET /api/models
 * Returns the centralized Phase 5 model registry, validation statuses,
 * and evaluation summary reports (read-only from offline training outputs).
 */
import { NextResponse } from "next/server"
import {
  getDataValidationReport,
  getLstEvaluationReport,
  getModelRegistry,
  getTemperatureEvaluationReport,
  isExperimentalMlEnabled,
} from "@/lib/predictions"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const includeMetrics = searchParams.get("includeMetrics") === "true"

  const registry = getModelRegistry()
  if (!registry) {
    return NextResponse.json(
      {
        status: "UNAVAILABLE",
        error:
          "Model registry not found. Run `.\\.venv\\Scripts\\python.exe -m pipeline.training.run_all` to populate output/model_registry.json.",
      },
      { status: 503 }
    )
  }

  return NextResponse.json({
    experimentalEndpointsEnabled: isExperimentalMlEnabled(),
    registry,
    ...(includeMetrics
      ? {
          evaluationReports: {
            dataValidation: getDataValidationReport(),
            lstModels: getLstEvaluationReport(),
            temperatureForecastModels: getTemperatureEvaluationReport(),
          },
        }
      : {}),
  })
}
