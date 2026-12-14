/**
 * Heat Shield India — Phase 4 Reusable Satellite & Geospatial Backend Services.
 *
 * Provides:
 *   - getSatelliteAvailability()
 *   - getLatestValidSatelliteObservation()
 *   - getMonthlySatelliteHistory()         [LST day/night, NDVI, NDBI, NDWI]
 *   - compareSatelliteIndices()            [multi-city / variable comparison]
 *   - getSpatialGrid()                     [spatial grid architecture & cells]
 *   - getGeospatialLayers()                [elevation, slope, land cover, built-up, population]
 *   - getMlFeatureJoinContract()           [Phase 5 leakage-free ML inputs]
 *   - getInterventionPlanningInputs()      [Phase 6+ analytical planning contract]
 *
 * STRICT DATA INTEGRITY RULES:
 *   - Authentic `SATELLITE_DERIVED` queries NEVER silently fall back to `SYNTHETIC` data.
 *   - Synthetic monthly records preserve `SYNTHETIC` classification and provenance.
 *   - Never claims latest satellite observations are "live" or "real-time".
 *   - Never subdivides city-level synthetic values into locality or grid cells.
 *   - Never runs long GEE processing jobs inside Next.js HTTP requests.
 */
import { getWeatherDb, toPlainRows } from "@/lib/weather/store"
import { normalizeCityId } from "@/lib/weather/cities"
import { DEFAULT_THANE_LOCATION, resolveLocationFromParams } from "@/lib/environment/locations"
import type { EnvironmentalLocation, SatelliteObservationPayload } from "@/lib/environment/types"
import {
  OFFICIAL_SATELLITE_DATASETS,
  SATELLITE_INDEX_UNITS,
  SYNTHETIC_SATELLITE_LIMITATIONS,
} from "./catalog"
import {
  SATELLITE_ML_SCHEMA_PATH,
  SATELLITE_THANE_PILOT_GRID_PATH,
  SATELLITE_VALIDATION_REPORT_PATH,
  isGeeEnvConfigured,
  listAuthenticIngestedCityIds,
  readAuthenticCityObservations,
  readJsonSafe,
} from "./store"
import type {
  GeospatialLayerDescriptor,
  GeospatialLayersPayload,
  InterventionPlanningInputs,
  MlFeatureJoinContract,
  MonthlySatelliteIndexRecord,
  SatelliteAvailabilityPayload,
  SatelliteComparisonPayload,
  SatelliteHistoryPayload,
  SatelliteHistoryQuery,
  SatelliteIndexComparisonEntry,
  SatelliteIndexVariable,
  SpatialGridCell,
  SpatialGridPayload,
} from "./types"

const VALID_INDEX_VARS: ReadonlySet<SatelliteIndexVariable> = new Set([
  "lst_day_mean_c",
  "lst_night_mean_c",
  "ndvi",
  "ndbi",
  "ndwi",
])

interface ValidationReportArtifact {
  overall_status: string
  validated_at: string
  record_count: number
  city_count: number
  anomaly_count: number
}

function round3(n: number | null | undefined): number | null {
  if (n === null || n === undefined || !Number.isFinite(n)) return null
  return Math.round(n * 1000) / 1000
}

/**
 * 1. Satellite data availability & provider status.
 */
export function getSatelliteAvailability(): SatelliteAvailabilityPayload {
  const report = readJsonSafe<ValidationReportArtifact>(SATELLITE_VALIDATION_REPORT_PATH)
  const ingestedCities = listAuthenticIngestedCityIds()
  const geeConfigured = isGeeEnvConfigured()
  const authenticAvailable = ingestedCities.length > 0

  return {
    providerStatus: geeConfigured ? "CONFIGURED" : "SATELLITE_PROVIDER_NOT_CONFIGURED",
    authenticSatelliteAvailable: authenticAvailable,
    syntheticHistoricalProxiesAvailable: Boolean(report && report.record_count === 1200),
    supportedHistoricalCitiesCount: report?.city_count ?? 20,
    historicalPeriod: {
      startDate: "2021-01-01",
      endDate: "2025-12-31",
      monthsPerCity: 60,
      totalMonthlyRecords: report?.record_count ?? 1200,
    },
    validationSummary: {
      status: report?.overall_status ?? "NOT_VALIDATED",
      validatedAt: report?.validated_at ?? null,
      anomalyCount: report?.anomaly_count ?? null,
    },
    officialDatasets: OFFICIAL_SATELLITE_DATASETS,
    storageSeparation: {
      syntheticDir: "data/satellite/synthetic/",
      authenticDir: "data/satellite/authentic/",
      processedDir: "data/satellite/processed/",
      modelsDir: "data/satellite/models/",
      metadataDir: "data/satellite/metadata/",
    },
    provenance: {
      classification: authenticAvailable ? "SATELLITE_DERIVED" : "UNAVAILABLE",
      sourceName: authenticAvailable
        ? "Google Earth Engine (Local Ingested Cache)"
        : "Google Earth Engine (Not Configured)",
      datasetId: authenticAvailable
        ? "LANDSAT/LC08-09/C02/T1_L2 + COPERNICUS/S2_SR_HARMONIZED + MODIS/061/MOD11A2"
        : "SATELLITE_PROVIDER_NOT_CONFIGURED",
      acquisitionDate: null,
      processingDate: report?.validated_at ?? null,
      referencePeriod: "2021-01-01 to 2025-12-31 (synthetic proxies); authentic pending GEE ingestion",
      spatialResolution: "City-center synthetic proxy (authentic 10 m–1 km when ingested)",
      qualityStatus: authenticAvailable ? "GOOD" : "UNAVAILABLE",
      validObservationCount: authenticAvailable ? ingestedCities.length : 0,
      isRealTime: false,
      knownLimitations: [
        "Authentic satellite data is NOT live or real-time; it reflects the latest cloud-free acquisition date.",
        "Synthetic 2021-2025 monthly proxies are stored and queried separately from authentic satellite observations.",
      ],
    },
  }
}

/**
 * 2. Latest valid AUTHENTIC satellite observation for a location.
 * Strictly returns UNAVAILABLE when authentic GEE observations have not been ingested.
 * NEVER substitutes synthetic data.
 */
export function getLatestValidSatelliteObservation(
  location: EnvironmentalLocation
): SatelliteObservationPayload {
  if (location.historicalCityId) {
    const ingested = readAuthenticCityObservations(location.historicalCityId)
    if (ingested && ingested.records.length > 0) {
      const latest = ingested.records[ingested.records.length - 1]
      return {
        status: "AVAILABLE",
        classification: "SATELLITE_DERIVED",
        lstDayC: round3(
          (latest.lst_day_landsat_c as number | null) ?? (latest.lst_day_modis_c as number | null)
        ),
        lstNightC: round3(latest.lst_night_modis_c as number | null),
        ndvi: round3((latest.ndvi_sentinel2 as number | null) ?? (latest.ndvi_landsat as number | null)),
        ndbi: round3((latest.ndbi_sentinel2 as number | null) ?? (latest.ndbi_landsat as number | null)),
        ndwi: round3((latest.ndwi_sentinel2 as number | null) ?? (latest.ndwi_landsat as number | null)),
        modelEstimatedLstC: null,
        acquisitionDate: (latest.month_start as string) ?? null,
        spatialResolutionMeters: 30,
        cloudCoveragePct: null,
        qualityFlags: ["CLOUD_MASKED_MONTHLY_COMPOSITE", "STUDY_AREA_BUFFER_AGGREGATE"],
        dataSource: "Google Earth Engine (Landsat 8/9 C2 L2, Sentinel-2 SR, MODIS MOD11A2)",
        reasonUnavailable: null,
        note:
          "Latest ingested monthly satellite composite (NOT live or real-time). " +
          `Aggregated over a ${ingested.buffer_radius_km} km study-area buffer around ${location.displayName}.`,
      }
    }
  }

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
      `No authentic satellite observations are ingested for ${location.displayName} ` +
      "(SATELLITE_PROVIDER_NOT_CONFIGURED). Configure Google Earth Engine via docs/SATELLITE_SETUP.md.",
    note:
      "Synthetic 2021-2025 monthly values are intentionally NOT substituted for authentic satellite observations. " +
      "Air temperature and shallow soil temperature from Open-Meteo are NOT satellite-derived LST.",
  }
}

/**
 * 3. Monthly satellite index history (LST Day/Night, NDVI, NDBI, NDWI).
 * Supports filtering by city, coordinates, date range, variable, and data classification.
 */
export function getMonthlySatelliteHistory(
  query: SatelliteHistoryQuery
): SatelliteHistoryPayload {
  const requestedClassification = query.classification ?? "SYNTHETIC"
  const resolved = resolveLocationFromParams({
    cityId: query.cityId,
    lat: query.lat,
    lon: query.lon,
  })
  const location = resolved.location

  const selectedVars: SatelliteIndexVariable[] =
    query.variables && query.variables.length > 0
      ? query.variables.filter((v) => VALID_INDEX_VARS.has(v))
      : ["lst_day_mean_c", "lst_night_mean_c", "ndvi", "ndbi", "ndwi"]

  const units: Record<string, string> = {}
  for (const v of selectedVars) {
    units[v] = SATELLITE_INDEX_UNITS[v]
  }

  // Strictly separate SATELLITE_DERIVED from SYNTHETIC — never silently substitute
  if (requestedClassification === "SATELLITE_DERIVED") {
    const cityKey = query.cityId ? normalizeCityId(query.cityId) : location?.historicalCityId ?? null
    const ingested = cityKey ? readAuthenticCityObservations(cityKey) : null
    if (!ingested || ingested.records.length === 0) {
      return {
        requestedClassification: "SATELLITE_DERIVED",
        coverageLevel: "CITY",
        boundaryType: "STUDY_AREA_BUFFER",
        location,
        recordCount: 0,
        units,
        records: [],
        provenance: {
          classification: "UNAVAILABLE",
          sourceName: "Google Earth Engine (Not Configured)",
          datasetId: "SATELLITE_PROVIDER_NOT_CONFIGURED",
          acquisitionDate: null,
          processingDate: null,
          referencePeriod: `${query.startDate ?? "2021-01-01"} to ${query.endDate ?? "2025-12-31"}`,
          spatialResolution: "10 m–1 km (pending ingestion)",
          qualityStatus: "UNAVAILABLE",
          validObservationCount: 0,
          isRealTime: false,
          knownLimitations: [
            "Authentic satellite data has not been ingested for this city (SATELLITE_PROVIDER_NOT_CONFIGURED).",
            "Synthetic development data is intentionally NOT substituted when SATELLITE_DERIVED is requested.",
          ],
        },
      }
    }

    const mapped: MonthlySatelliteIndexRecord[] = ingested.records
      .filter((r) => {
        const ms = String(r.month_start ?? "")
        if (query.startDate && ms < query.startDate) return false
        if (query.endDate && ms > query.endDate) return false
        if (query.year !== undefined && Number(r.year) !== query.year) return false
        if (query.month !== undefined && Number(r.month) !== query.month) return false
        return true
      })
      .map((r) => ({
        city_id: ingested.city.city_id,
        city: ingested.city.city,
        state: ingested.city.state,
        country: "India",
        latitude: ingested.city.latitude,
        longitude: ingested.city.longitude,
        year: Number(r.year),
        month: Number(r.month),
        month_start: String(r.month_start),
        days_in_month: 30,
        lst_day_mean_c: round3((r.lst_day_landsat_c as number | null) ?? (r.lst_day_modis_c as number | null)),
        lst_night_mean_c: round3(r.lst_night_modis_c as number | null),
        ndvi: round3((r.ndvi_sentinel2 as number | null) ?? (r.ndvi_landsat as number | null)),
        ndbi: round3((r.ndbi_sentinel2 as number | null) ?? (r.ndbi_landsat as number | null)),
        ndwi: round3((r.ndwi_sentinel2 as number | null) ?? (r.ndwi_landsat as number | null)),
        data_status: "SATELLITE_DERIVED",
        source: "Google Earth Engine (Landsat 8/9 C2 L2, Sentinel-2 SR, MODIS MOD11A2)",
      }))

    return {
      requestedClassification: "SATELLITE_DERIVED",
      coverageLevel: "CITY",
      boundaryType: "STUDY_AREA_BUFFER",
      location,
      recordCount: mapped.length,
      units,
      records: mapped,
      provenance: {
        classification: "SATELLITE_DERIVED",
        sourceName: "Google Earth Engine (Ingested Local Cache)",
        datasetId: "LANDSAT/LC08-09/C02/T1_L2 + COPERNICUS/S2_SR_HARMONIZED + MODIS/061/MOD11A2",
        acquisitionDate: mapped.length > 0 ? mapped[mapped.length - 1].month_start : null,
        processingDate: ingested.processed_at,
        referencePeriod: `${query.startDate ?? "2021-01-01"} to ${query.endDate ?? "2025-12-31"}`,
        spatialResolution: `Study-area buffer (${ingested.buffer_radius_km} km radius; 10 m–1 km native bands)`,
        qualityStatus: "GOOD",
        validObservationCount: mapped.length,
        isRealTime: false,
        knownLimitations: [
          "Monthly composites aggregated over a circular study-area buffer (not an official municipal boundary).",
          "Not live or real-time; monsoon cloud cover can produce null monthly observations.",
        ],
      },
    }
  }

  // SYNTHETIC 2021-2025 monthly records from centralized Phase 2 SQLite store
  const db = getWeatherDb()
  const clauses: string[] = []
  const params: Array<string | number> = []

  const cityIds: string[] = []
  if (query.cityId) cityIds.push(normalizeCityId(query.cityId))
  if (query.cityIds) {
    for (const id of query.cityIds) {
      const n = normalizeCityId(id)
      if (n && !cityIds.includes(n)) cityIds.push(n)
    }
  }
  if (cityIds.length === 0 && location?.historicalCityId && (query.lat !== undefined || query.lon !== undefined)) {
    cityIds.push(location.historicalCityId)
  }

  if (cityIds.length > 0) {
    clauses.push(`city_id IN (${cityIds.map(() => "?").join(", ")})`)
    params.push(...cityIds)
  }
  if (query.state) {
    clauses.push("LOWER(state) = LOWER(?)")
    params.push(query.state.trim())
  }
  if (query.year !== undefined) {
    clauses.push("year = ?")
    params.push(query.year)
  }
  if (query.month !== undefined) {
    clauses.push("month = ?")
    params.push(query.month)
  }
  if (query.startDate) {
    clauses.push("month_start >= ?")
    params.push(query.startDate)
  }
  if (query.endDate) {
    clauses.push("month_start <= ?")
    params.push(query.endDate)
  }

  const baseCols = [
    "city_id",
    "city",
    "state",
    "country",
    "latitude",
    "longitude",
    "year",
    "month",
    "month_start",
    "days_in_month",
    ...selectedVars,
    "data_status",
    "source",
  ]
  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : ""
  const limit = Math.min(Math.max(query.limit ?? 1200, 1), 1200)
  const offset = Math.max(query.offset ?? 0, 0)

  const sql = `
    SELECT ${baseCols.join(", ")}
    FROM weather_monthly
    ${whereSql}
    ORDER BY city_id ASC, year ASC, month ASC
    LIMIT ? OFFSET ?
  `
  const rows = toPlainRows<Partial<MonthlySatelliteIndexRecord>>(
    db.prepare(sql).all(...params, limit, offset)
  )

  const report = readJsonSafe<ValidationReportArtifact>(SATELLITE_VALIDATION_REPORT_PATH)

  return {
    requestedClassification: "SYNTHETIC",
    coverageLevel: cityIds.length === 1 ? "CITY" : query.state ? "STATE" : "NATIONAL",
    boundaryType: "POINT_COORDINATE",
    location: cityIds.length === 1 ? location : null,
    recordCount: rows.length,
    units,
    records: rows,
    provenance: {
      classification: "SYNTHETIC",
      sourceName: "HeatShield synthetic generator v1 (Weather Data/Weather Data.csv)",
      datasetId: "local://Weather Data/Weather Data.csv",
      acquisitionDate: null,
      processingDate: report?.validated_at ?? null,
      referencePeriod: "2021-01-01 to 2025-12-31 (monthly)",
      spatialResolution: "City-center point proxy (20 Indian cities)",
      qualityStatus: "VALIDATED_SYNTHETIC",
      validObservationCount: rows.length,
      isRealTime: false,
      knownLimitations: SYNTHETIC_SATELLITE_LIMITATIONS,
    },
  }
}

/**
 * 4. Multi-city environmental index comparison (LST, NDVI, NDBI, NDWI).
 */
export function compareSatelliteIndices(params: {
  cityIds?: string[]
  startDate?: string
  endDate?: string
  year?: number
  month?: number
}): SatelliteComparisonPayload {
  const db = getWeatherDb()
  const clauses: string[] = []
  const sqlParams: Array<string | number> = []

  if (params.cityIds && params.cityIds.length > 0) {
    const normIds = params.cityIds.map(normalizeCityId).filter(Boolean)
    if (normIds.length > 0) {
      clauses.push(`city_id IN (${normIds.map(() => "?").join(", ")})`)
      sqlParams.push(...normIds)
    }
  }
  if (params.year !== undefined) {
    clauses.push("year = ?")
    sqlParams.push(params.year)
  }
  if (params.month !== undefined) {
    clauses.push("month = ?")
    sqlParams.push(params.month)
  }
  if (params.startDate) {
    clauses.push("month_start >= ?")
    sqlParams.push(params.startDate)
  }
  if (params.endDate) {
    clauses.push("month_start <= ?")
    sqlParams.push(params.endDate)
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : ""
  const sql = `
    SELECT
      city_id,
      city,
      state,
      latitude,
      longitude,
      COUNT(*) as monthsIncluded,
      AVG(lst_day_mean_c) as lstDayMeanC,
      MAX(lst_day_mean_c) as lstDayMaxC,
      AVG(lst_night_mean_c) as lstNightMeanC,
      AVG(ndvi) as ndviMean,
      AVG(ndbi) as ndbiMean,
      AVG(ndwi) as ndwiMean
    FROM weather_monthly
    ${whereSql}
    GROUP BY city_id, city, state, latitude, longitude
    ORDER BY lstDayMeanC DESC
  `

  const rawRows = toPlainRows<SatelliteIndexComparisonEntry>(db.prepare(sql).all(...sqlParams))
  const entries: SatelliteIndexComparisonEntry[] = rawRows.map((r) => ({
    ...r,
    lstDayMeanC: round3(r.lstDayMeanC),
    lstDayMaxC: round3(r.lstDayMaxC),
    lstNightMeanC: round3(r.lstNightMeanC),
    ndviMean: round3(r.ndviMean),
    ndbiMean: round3(r.ndbiMean),
    ndwiMean: round3(r.ndwiMean),
  }))

  const report = readJsonSafe<ValidationReportArtifact>(SATELLITE_VALIDATION_REPORT_PATH)

  return {
    requestedClassification: "SYNTHETIC",
    period: {
      startDate: params.startDate,
      endDate: params.endDate,
      year: params.year,
      month: params.month,
    },
    cityCount: entries.length,
    entries,
    provenance: {
      classification: "SYNTHETIC",
      sourceName: "HeatShield synthetic generator v1 (Weather Data/Weather Data.csv)",
      datasetId: "local://Weather Data/Weather Data.csv",
      acquisitionDate: null,
      processingDate: report?.validated_at ?? null,
      referencePeriod: "2021-01-01 to 2025-12-31",
      spatialResolution: "City-center point proxy (20 Indian cities)",
      qualityStatus: "VALIDATED_SYNTHETIC",
      validObservationCount: entries.reduce((acc, e) => acc + e.monthsIncluded, 0),
      isRealTime: false,
      knownLimitations: SYNTHETIC_SATELLITE_LIMITATIONS,
    },
  }
}

/**
 * 5. Spatial grid retrieval (Thane 1 km pilot grid template & hierarchy specification).
 * Never subdivides synthetic city-level values into fake locality measurements.
 */
export function getSpatialGrid(cityId = "thane", limit = 100): SpatialGridPayload {
  const normId = normalizeCityId(cityId) || "thane"
  interface RawGeoJsonGrid {
    metadata: {
      grid_name: string
      city_id: string
      state: string
      resolution_m: number
      cell_count: number
      generated_at: string
      limitations: string[]
    }
    features: Array<{
      geometry: { type: "Polygon"; coordinates: number[][][] }
      properties: Record<string, unknown>
    }>
  }

  const rawGrid = normId === "thane"
    ? readJsonSafe<RawGeoJsonGrid>(SATELLITE_THANE_PILOT_GRID_PATH)
    : null

  const cells: SpatialGridCell[] = (rawGrid?.features ?? []).slice(0, Math.max(1, Math.min(limit, 500))).map((f) => ({
    gridId: String(f.properties.grid_id),
    geometry: f.geometry,
    latitude: Number(f.properties.latitude),
    longitude: Number(f.properties.longitude),
    cityId: String(f.properties.city_id),
    state: String(f.properties.state),
    coverageLevel: "SPATIAL_GRID",
    boundaryType: "STUDY_AREA_GRID_1KM",
    resolutionMeters: Number(f.properties.resolution_m ?? 1000),
    observationPeriod: (f.properties.observation_period as string | null) ?? null,
    lstDayC: (f.properties.lst_day_c as number | null) ?? null,
    lstNightC: (f.properties.lst_night_c as number | null) ?? null,
    ndvi: (f.properties.ndvi as number | null) ?? null,
    ndbi: (f.properties.ndbi as number | null) ?? null,
    ndwi: (f.properties.ndwi as number | null) ?? null,
    elevationMeters: (f.properties.elevation_m as number | null) ?? null,
    slopeDegrees: (f.properties.slope_deg as number | null) ?? null,
    landCoverClass: (f.properties.land_cover_class as string | null) ?? null,
    populationEstimate: (f.properties.population_estimate as number | null) ?? null,
    dataClassification: "UNAVAILABLE",
    qualityFlags: (f.properties.quality_flags as string[]) ?? ["AUTHENTIC_SATELLITE_DATA_NOT_YET_INGESTED"],
    sourceMetadata: (f.properties.source_metadata as Record<string, unknown>) ?? {},
  }))

  return {
    gridName: rawGrid?.metadata.grid_name ?? `Spatial Grid Architecture (${normId})`,
    cityId: normId,
    state: rawGrid?.metadata.state ?? "India",
    coverageLevel: "SPATIAL_GRID",
    boundaryType: "STUDY_AREA_GRID_1KM",
    isOfficialMunicipalBoundary: false,
    resolutionMeters: rawGrid?.metadata.resolution_m ?? 1000,
    cellCount: cells.length,
    hasAuthenticObservations: false,
    suggestedHierarchy: {
      national: "Coarse-resolution satellite grids (1 km–5 km MODIS / ERA5-Land)",
      city: "250 m to 1 km analysis grids (Landsat/MODIS/GHSL/SRTM)",
      locality: "10 m to 30 m satellite products where actual clear-sky observations are available (Sentinel-2 / Landsat / WorldCover)",
    },
    cells,
    provenance: {
      classification: "UNAVAILABLE",
      sourceName: "Heat Shield Spatial Grid Foundation (Awaiting Authentic Raster Ingestion)",
      datasetId: "local://data/satellite/processed/thane_pilot_grid_1km.geojson",
      acquisitionDate: null,
      processingDate: rawGrid?.metadata.generated_at ?? null,
      referencePeriod: "Pending authentic Earth Engine raster ingestion",
      spatialResolution: "1000 m study-area pilot grid",
      qualityStatus: "UNAVAILABLE",
      validObservationCount: 0,
      isRealTime: false,
      knownLimitations: rawGrid?.metadata.limitations ?? [
        "Spatial grid cells are empty templates until authentic Earth Engine rasters are ingested.",
        "City-level SYNTHETIC values are never subdivided into locality or grid cells.",
      ],
    },
  }
}

/**
 * 6. Terrain, land-cover, built-up surface, and population exposure input interfaces.
 * Returns verified provenance metadata and explicit UNAVAILABLE when rasters are not yet ingested.
 */
export function getGeospatialLayers(
  location: EnvironmentalLocation = DEFAULT_THANE_LOCATION
): GeospatialLayersPayload {
  const ingested = location.historicalCityId
    ? readAuthenticCityObservations(location.historicalCityId)
    : null
  const terrainRef = ingested?.terrain_reference_2000

  const layers: GeospatialLayerDescriptor[] = [
    {
      variable: "elevation",
      label: "Terrain Elevation",
      classification: terrainRef?.mean_elevation_m != null ? "SATELLITE_DERIVED" : "UNAVAILABLE",
      value: round3(terrainRef?.mean_elevation_m),
      unit: "m",
      source: "NASA / USGS / JPL-Caltech",
      datasetId: "USGS/SRTMGL1_003",
      datasetVersion: "SRTM v3 (GL1_003)",
      referenceYear: 2000,
      isStaticOrReferenceYear: true,
      spatialResolution: "30 m",
      processingMethodology: "Mean elevation over circular city study-area buffer from SRTMGL1_003.",
      knownLimitations: [
        "Static year-2000 radar DSM; tall buildings and canopy can bias urban elevation.",
        "Does not reflect post-2000 earthworks or municipal drainage infrastructure.",
      ],
    },
    {
      variable: "slope",
      label: "Terrain Slope",
      classification: terrainRef?.mean_slope_deg != null ? "SATELLITE_DERIVED" : "UNAVAILABLE",
      value: round3(terrainRef?.mean_slope_deg),
      unit: "degrees",
      source: "NASA / USGS / JPL-Caltech (derived)",
      datasetId: "USGS/SRTMGL1_003",
      datasetVersion: "SRTM v3 derived via ee.Terrain.slope",
      referenceYear: 2000,
      isStaticOrReferenceYear: true,
      spatialResolution: "30 m",
      processingMethodology: "Terrain slope in degrees computed from SRTM 30 m elevation.",
      knownLimitations: [
        "Slope alone cannot determine urban waterlogging without stormwater drainage network data.",
      ],
    },
    {
      variable: "land_cover",
      label: "Land Cover",
      classification: "UNAVAILABLE",
      value: null,
      unit: "categorical class fractions",
      source: "ESA WorldCover Consortium",
      datasetId: "ESA/WorldCover/v200",
      datasetVersion: "v200 (2021)",
      referenceYear: 2021,
      isStaticOrReferenceYear: true,
      spatialResolution: "10 m",
      processingMethodology: "Area-weighted categorical class histogram over study area.",
      knownLimitations: [
        "Static 2021 reference map; does not capture post-2021 land-use changes.",
      ],
    },
    {
      variable: "built_up_surface",
      label: "Built-Up Surface",
      classification: "UNAVAILABLE",
      value: null,
      unit: "m² per 100 m cell",
      source: "European Commission JRC",
      datasetId: "JRC/GHSL/P2023A/GHS_BUILT_S",
      datasetVersion: "GHSL P2023A",
      referenceYear: "2020 (observed) / 2025 (projected)",
      isStaticOrReferenceYear: true,
      spatialResolution: "100 m",
      processingMethodology: "Mean/sum built-up surface area from explicit GHSL epoch.",
      knownLimitations: [
        "Reference-epoch surface; does not directly measure building height or roof albedo.",
      ],
    },
    {
      variable: "population_density",
      label: "Population Exposure Input",
      classification: "UNAVAILABLE",
      value: null,
      unit: "estimated residential persons per 100 m cell",
      source: "European Commission JRC",
      datasetId: "JRC/GHSL/P2023A/GHS_POP",
      datasetVersion: "GHSL P2023A",
      referenceYear: "2020 (census-based) / 2025 (projected)",
      isStaticOrReferenceYear: true,
      spatialResolution: "100 m",
      processingMethodology: "Spatial sum/mean of residential population count per grid cell.",
      knownLimitations: [
        "Static/projected residential disaggregation; NOT real-time daytime commuter counts.",
        "Do NOT estimate exact people at risk without dedicated exposure and vulnerability modeling.",
      ],
    },
    {
      variable: "surface_water",
      label: "Surface Water Extent (Reference)",
      classification: "UNAVAILABLE",
      value: null,
      unit: "fraction / NDWI (McFeeters 1996)",
      source: "ESA WorldCover Class 80 + Sentinel-2/Landsat NDWI",
      datasetId: "ESA/WorldCover/v200 + COPERNICUS/S2_SR_HARMONIZED",
      datasetVersion: "v200 / S2_SR_HARMONIZED",
      referenceYear: "2021 (static) / acquisition-dated (NDWI)",
      isStaticOrReferenceYear: true,
      spatialResolution: "10 m–30 m",
      processingMethodology: "Permanent water class fraction paired with cloud-masked surface-water NDWI.",
      knownLimitations: [
        "Positive NDWI pixels must NOT be classified automatically as verified flood incidents.",
      ],
    },
    {
      variable: "urban_vegetation",
      label: "Urban Vegetation Proxy",
      classification: "UNAVAILABLE",
      value: null,
      unit: "NDVI / ESA WorldCover Tree+Grass fraction",
      source: "ESA WorldCover + Sentinel-2 / MODIS MOD13Q1",
      datasetId: "ESA/WorldCover/v200 + MODIS/061/MOD13Q1",
      datasetVersion: "v200 / 061",
      referenceYear: "2021 (static) / acquisition-dated (NDVI)",
      isStaticOrReferenceYear: true,
      spatialResolution: "10 m–250 m",
      processingMethodology: "Vegetation class fraction combined with cloud-masked NDVI.",
      knownLimitations: [
        "NDVI is a spectral greenness index, NOT a direct tree count or exact canopy cover percentage.",
      ],
    },
  ]

  const hasAnyAuthentic = layers.some((l) => l.classification === "SATELLITE_DERIVED")

  return {
    location,
    coverageLevel: "CITY",
    boundaryType: "STUDY_AREA_BUFFER",
    layers,
    provenance: {
      classification: hasAnyAuthentic ? "SATELLITE_DERIVED" : "UNAVAILABLE",
      sourceName: "Heat Shield Geospatial Reference Layer Interface",
      datasetId: "USGS/SRTMGL1_003 + ESA/WorldCover/v200 + JRC/GHSL/P2023A/*",
      acquisitionDate: null,
      processingDate: ingested?.processed_at ?? null,
      referencePeriod: "Static / reference-year epochs (2000, 2020, 2021, 2025)",
      spatialResolution: "10 m–100 m native",
      qualityStatus: hasAnyAuthentic ? "GOOD" : "UNAVAILABLE",
      validObservationCount: hasAnyAuthentic ? 1 : 0,
      isRealTime: false,
      knownLimitations: [
        "Static and reference-year geospatial datasets do NOT represent live conditions.",
        "Missing terrain, land-cover, and population layers are returned as null/UNAVAILABLE, never fabricated.",
      ],
    },
  }
}

/**
 * 7. Phase 5 ML feature join contract (read-only schema; no models trained in Phase 4).
 */
export function getMlFeatureJoinContract(): MlFeatureJoinContract | null {
  return readJsonSafe<MlFeatureJoinContract>(SATELLITE_ML_SCHEMA_PATH)
}

/**
 * 8. Future intervention planning data interface (Phase 6+ analytical foundation).
 */
export function getInterventionPlanningInputs(
  location: EnvironmentalLocation = DEFAULT_THANE_LOCATION
): InterventionPlanningInputs {
  const ingested = location.historicalCityId
    ? readAuthenticCityObservations(location.historicalCityId)
    : null
  return {
    location,
    status: "DATA_FOUNDATION_INTERFACE_ONLY",
    supportedDomains: [
      "urban_heat_hotspot_identification",
      "green_infrastructure_planning",
      "vegetation_analysis",
      "potential_tree_planting_locations",
      "cool_roof_assessment",
      "water_sensitive_urban_planning",
      "urban_cooling_scenarios",
      "flood_susceptibility_assessment",
      "population_exposure_analysis",
    ],
    availableInputs: {
      syntheticMonthlyIndices: Boolean(location.historicalCityId),
      authenticSatelliteRasters: Boolean(ingested && ingested.records.length > 0),
      terrainAndSlope: Boolean(ingested?.terrain_reference_2000),
      landCover: false,
      populationExposure: false,
    },
    guardrails: [
      "Future analytical capability interface only — no cooling benefits, tree requirements, flood probabilities, or intervention costs are fabricated.",
      "Do not infer causation from simple correlations between LST, NDVI, NDBI, and NDWI.",
    ],
  }
}
