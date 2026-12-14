/**
 * Heat Shield India — Future Authentic Satellite Data Interfaces.
 *
 * Prepared for future integration of:
 *   - Daytime Land Surface Temperature (LST)
 *   - Nighttime Land Surface Temperature (LST)
 *   - NDVI (Normalized Difference Vegetation Index)
 *   - NDBI (Normalized Difference Built-up Index)
 *   - NDWI (Normalized Difference Water Index)
 *
 * CRITICAL DATA INTEGRITY RULES:
 *   - Open-Meteo 2m air temperature is NOT Land Surface Temperature (LST).
 *   - Shallow soil temperature (soil_temperature_0cm) is NOT satellite-derived LST.
 *   - Never synthesize fake current NDVI, NDBI, or NDWI from weather conditions.
 *   - When authentic satellite retrievals are unavailable, return null values
 *     with explicit UNAVAILABLE status.
 */
import {
  getLatestValidSatelliteObservation,
  isGeeEnvConfigured,
  listAuthenticIngestedCityIds,
} from "@/lib/geospatial"
import type { EnvironmentalLocation, SatelliteObservationPayload } from "./types"

export interface AuthenticSatelliteQuery {
  location: EnvironmentalLocation
  startDate?: string
  endDate?: string
  maxCloudCoveragePct?: number
}

export interface AuthenticSatelliteProvider {
  readonly id: string
  readonly name: string
  readonly configured: boolean
  fetchLatestObservation(query: AuthenticSatelliteQuery): Promise<SatelliteObservationPayload>
}

export function buildUnavailableSatellitePayload(reason?: string): SatelliteObservationPayload {
  return {
    status: "UNAVAILABLE",
    classification: "UNAVAILABLE",
    lstDayC: null,
    lstNightC: null,
    ndvi: null,
    ndbi: null,
    ndwi: null,
    modelEstimatedLstC: null,
    acquisitionDate: null,
    spatialResolutionMeters: null,
    cloudCoveragePct: null,
    qualityFlags: ["SATELLITE_PROVIDER_NOT_CONFIGURED"],
    dataSource: null,
    reasonUnavailable:
      reason ??
      "Authentic satellite observations (Landsat 8/9, Sentinel-2, MODIS) are not yet configured (SATELLITE_PROVIDER_NOT_CONFIGURED). See docs/SATELLITE_SETUP.md.",
    note:
      "Air temperature and shallow soil temperature from Open-Meteo are NOT substituted for satellite-derived LST. " +
      "Monthly LST/NDVI/NDBI/NDWI values in the 2021-2025 Weather Data dataset are SYNTHETIC development proxies only.",
  }
}

export const pendingSatelliteProvider: AuthenticSatelliteProvider = {
  id: "google-earth-engine-optional",
  name: "Google Earth Engine Satellite EO Pipeline (Landsat 8/9, Sentinel-2, MODIS, SRTM, GHSL, WorldCover)",
  get configured() {
    return isGeeEnvConfigured() || listAuthenticIngestedCityIds().length > 0
  },
  async fetchLatestObservation(query: AuthenticSatelliteQuery) {
    return getLatestValidSatelliteObservation(query.location)
  },
}
