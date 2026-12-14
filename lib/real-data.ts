import type { Zone, CityHistoricalData, AnnualSummary } from "./types"

// ---------------------------------------------------------------------------
// REAL-DATA HOOKS (Satellite, ERA5-Land Reanalysis & Live Open-Meteo Ingestion)
// ---------------------------------------------------------------------------

export const USE_REAL_DATA = true

export interface CityDataset {
  city: string
  cityName?: string
  captureDate?: string
  source: "synthetic" | "satellite" | "reanalysis"
  annual_summaries?: AnnualSummary[]
  zones: Zone[]
}

/**
 * Loads a real, pipeline-produced dataset from /public/data/<city>.json.
 */
export async function loadRealCity(city: string): Promise<CityHistoricalData | null> {
  try {
    const res = await fetch(`/data/${city.toLowerCase()}.json`, { cache: "no-store" })
    if (!res.ok) return null
    const json = (await res.json()) as CityHistoricalData
    return json
  } catch (e) {
    console.error(`Failed to load historical data for ${city}:`, e)
    return null
  }
}

/**
 * Loads the master combined 2015-2026 climate dataset from /data/historical_2015_2026.json.
 */
export async function loadMasterHistoricalData(): Promise<{
  metadata: any
  modelEvaluation: any
  cities: Record<string, CityHistoricalData>
} | null> {
  try {
    const res = await fetch("/data/historical_2015_2026.json", { cache: "no-store" })
    if (!res.ok) return null
    return await res.json()
  } catch (e) {
    console.error("Failed to load master historical dataset:", e)
    return null
  }
}

// --- Pipeline endpoint contracts (implemented in Python, documented here) -----
// Each corresponds to a script under /python. They are declared so the frontend
// team knows the exact shape the backend must return.

export interface PipelineEndpoints {
  /** GET Google Earth Engine composite -> Landsat 8 LST GeoTIFF/array */
  fetchLandsatLST: (bbox: number[], date: string) => Promise<number[][]>
  /** GET ECOSTRESS high-res LST for hotspot refinement */
  fetchEcostressLST: (bbox: number[], date: string) => Promise<number[][]>
  /** GET Sentinel-2 -> NDVI, NDBI, albedo, LULC bands */
  fetchSentinelIndices: (bbox: number[], date: string) => Promise<Record<string, number[][]>>
  /** GET ERA5 reanalysis -> air temp, humidity, wind */
  fetchEra5: (bbox: number[], date: string) => Promise<Record<string, number[][]>>
}
