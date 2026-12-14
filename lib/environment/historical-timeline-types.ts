/**
 * Heat Shield India — Phase 6.3 Historical Climate Timeline Types & Metric Catalog.
 *
 * Pure TypeScript definitions and formatting metadata shared across server data
 * services and client UI components (no Node-only imports).
 */
import type { DataClassification, EnvironmentalLocation, ProviderAttribution } from "./types"

export const HISTORICAL_ARCHIVE_YEARS = [2021, 2022, 2023, 2024, 2025] as const
export type HistoricalArchiveYear = (typeof HISTORICAL_ARCHIVE_YEARS)[number]

/**
 * Documented experimental threshold for High-Heat Days.
 * Not an official IMD heatwave declaration (which requires station-specific
 * departure from 30-year climatological normals).
 */
export const HIGH_HEAT_THRESHOLD_C = 36

export type HistoricalSourceMode = "synthetic_archive" | "reanalysis_open_meteo"

export interface HistoricalProvenance {
  sourceMode: HistoricalSourceMode
  dataClassification: DataClassification
  isSynthetic: boolean
  badgeLabel: string
  shortLabel: string
  provider: ProviderAttribution
  coveragePeriod: string
  spatialResolution: string
  aqiMethodologyNote: string | null
  highHeatThresholdNote: string
  limitations: string[]
}

export interface SupportedArchiveCity {
  cityId: string
  city: string
  state: string
  latitude: number
  longitude: number
  monthlyRecordCount: number
  dailyRecordCount: number
}

export interface AnnualMetricDelta {
  delta: number | null
  pctDelta: number | null
  formatted: string
  direction: "up" | "down" | "flat" | "baseline" | "unavailable"
  comparisonLabel: string
}

export interface AnnualSummaryCardValues {
  year: HistoricalArchiveYear
  monthsCovered: number
  daysCovered: number
  maxTempC: number | null
  maxTempDate: string | null
  totalRainfallMm: number | null
  particulateAqiEst: number | null
  avgPm25UgM3: number | null
  avgPm10UgM3: number | null
  ndviProxy: number | null
  highHeatDays: number | null
  airTempMeanC: number | null
  airTempMinMeanC: number | null
  airTempMaxMeanC: number | null
  humidityMeanPct: number | null
  windSpeedMeanKmh: number | null
  cloudCoverMeanPct: number | null
  solarRadiationMeanMj: number | null
  lstDayMeanC: number | null
  lstNightMeanC: number | null
  ndbiProxy: number | null
  ndwiProxy: number | null
}

export interface ComparisonTableRow {
  key: "maxTemp" | "totalRainfall" | "aqi" | "ndvi" | "highHeatDays"
  label: string
  unit: string
  previousValue: number | null
  previousFormatted: string
  selectedValue: number | null
  selectedFormatted: string
  change: AnnualMetricDelta
  note?: string
}

export interface SeasonChartPoint {
  label: string
  monthKey: string // e.g. "2025-03" or "__gap__"
  value: number | null
  secondaryValue?: number | null
  secondaryLabel?: string
  year?: number
  month?: number
  isGap?: boolean
}

export interface SeasonalTimelineSection {
  id: "summer" | "monsoon" | "post_monsoon" | "winter"
  title: string
  periodLabel: string
  coverageNote?: string
  isPartialOrNonConsecutive?: boolean
  imageSrc: string
  imageAlt: string
  summary: string
  chartTitle: string
  chartUnit: string
  chartType: "area_orange" | "bar_blue" | "area_green" | "area_lavender"
  highlightLabel: string
  highlightValue: string
  points: SeasonChartPoint[]
  details: Array<{ label: string; value: string }>
}

export interface SupportingDayRecord {
  date: string
  airTempMeanC: number | null
  airTempMinC: number | null
  airTempMaxC: number | null
  rainfallMm: number | null
  humidityPct: number | null
  windSpeedKmh: number | null
  cloudCoverPct: number | null
  solarRadiationMj: number | null
  pm25UgM3: number | null
  pm10UgM3: number | null
  particulateAqiEst: number | null
}

export interface NotableHistoricalEvent {
  id: string
  category: "heat" | "rainfall" | "monsoon_peak" | "air_quality" | "vegetation" | "cool"
  dateBadge: string
  title: string
  description: string
  metricHighlight: string
  startDate: string
  endDate: string
  supportingSummary: string
  supportingDays: SupportingDayRecord[]
}

export interface HistoricalMonthlyRow {
  year: number
  month: number
  monthName: string
  monthShort: string
  monthStart: string
  daysInMonth: number
  airTempMeanC: number | null
  airTempMinMeanC: number | null
  airTempMaxMeanC: number | null
  airTempPeakC: number | null
  rainfallTotalMm: number | null
  humidityMeanPct: number | null
  windSpeedMeanKmh: number | null
  cloudCoverMeanPct: number | null
  solarRadiationMeanMj: number | null
  lstDayMeanC: number | null
  lstNightMeanC: number | null
  ndvi: number | null
  ndbi: number | null
  ndwi: number | null
  pm25MeanUgM3: number | null
  pm10MeanUgM3: number | null
  particulateAqiEst: number | null
  highHeatDays: number | null
  dataStatus: DataClassification
  source: string
}

export interface HistoricalInsightItem {
  id: string
  category: "temperature" | "rainfall" | "satellite" | "air_quality"
  title: string
  value: string
  detail: string
  isSimulated: boolean
}

export interface HistoricalTimelinePayload {
  ok: true
  location: EnvironmentalLocation
  selectedYear: HistoricalArchiveYear
  previousYear: HistoricalArchiveYear | null
  isBaselineYear: boolean
  availableYears: HistoricalArchiveYear[]
  provenance: HistoricalProvenance
  archiveStats: {
    totalArchiveMonthlyRecords: number
    totalArchiveDailyRecords: number
    cityMonthlyRecords: number
    cityDailyRecords: number
  }
  annualSummary: AnnualSummaryCardValues
  previousYearSummary: AnnualSummaryCardValues | null
  cardDeltas: {
    maxTemp: AnnualMetricDelta
    totalRainfall: AnnualMetricDelta
    aqi: AnnualMetricDelta
    ndvi: AnnualMetricDelta
    highHeatDays: AnnualMetricDelta
  }
  comparisonRows: ComparisonTableRow[]
  seasons: {
    summer: SeasonalTimelineSection
    monsoon: SeasonalTimelineSection
    postMonsoon: SeasonalTimelineSection
    winter: SeasonalTimelineSection
  }
  notableEvents: NotableHistoricalEvent[]
  monthlyRecordsForYear: HistoricalMonthlyRow[]
  fiveYearMatrix: HistoricalMonthlyRow[]
  insights: HistoricalInsightItem[]
  supportedArchiveCities: SupportedArchiveCity[]
}

export interface HistoricalDailySlicePayload {
  ok: true
  location: EnvironmentalLocation
  year: HistoricalArchiveYear
  month: number
  monthName: string
  provenance: HistoricalProvenance
  recordCount: number
  records: SupportingDayRecord[]
  monthlySatelliteProxies: {
    lstDayMeanC: number | null
    lstNightMeanC: number | null
    ndvi: number | null
    ndbi: number | null
    ndwi: number | null
    note: string
  }
}

export type MonthlyMetricKey =
  | "airTempPeakC"
  | "airTempMeanC"
  | "rainfallTotalMm"
  | "humidityMeanPct"
  | "windSpeedMeanKmh"
  | "solarRadiationMeanMj"
  | "cloudCoverMeanPct"
  | "lstDayMeanC"
  | "lstNightMeanC"
  | "ndvi"
  | "ndbi"
  | "ndwi"
  | "pm25MeanUgM3"
  | "pm10MeanUgM3"
  | "particulateAqiEst"

export interface MonthlyMetricDefinition {
  key: MonthlyMetricKey
  label: string
  shortLabel: string
  unit: string
  group: "Weather" | "Satellite Proxies" | "Air Pollution"
  decimals: number
  color: string
  palette: "heat" | "rain" | "veg" | "built" | "water" | "air" | "neutral"
}

export const MONTHLY_METRICS_CATALOG: MonthlyMetricDefinition[] = [
  {
    key: "airTempPeakC",
    label: "Peak Air Temperature",
    shortLabel: "Peak Temp",
    unit: "°C",
    group: "Weather",
    decimals: 1,
    color: "#DE7935",
    palette: "heat",
  },
  {
    key: "airTempMeanC",
    label: "Mean Air Temperature",
    shortLabel: "Mean Temp",
    unit: "°C",
    group: "Weather",
    decimals: 1,
    color: "#E07A5F",
    palette: "heat",
  },
  {
    key: "rainfallTotalMm",
    label: "Total Rainfall",
    shortLabel: "Rainfall",
    unit: "mm",
    group: "Weather",
    decimals: 1,
    color: "#518FD8",
    palette: "rain",
  },
  {
    key: "humidityMeanPct",
    label: "Relative Humidity",
    shortLabel: "Humidity",
    unit: "%",
    group: "Weather",
    decimals: 1,
    color: "#4B86B4",
    palette: "rain",
  },
  {
    key: "windSpeedMeanKmh",
    label: "Wind Speed",
    shortLabel: "Wind",
    unit: "km/h",
    group: "Weather",
    decimals: 1,
    color: "#5C7D8E",
    palette: "neutral",
  },
  {
    key: "solarRadiationMeanMj",
    label: "Solar Radiation",
    shortLabel: "Solar Rad.",
    unit: "MJ/m²/d",
    group: "Weather",
    decimals: 1,
    color: "#D98A2B",
    palette: "heat",
  },
  {
    key: "cloudCoverMeanPct",
    label: "Cloud Cover",
    shortLabel: "Cloud Cover",
    unit: "%",
    group: "Weather",
    decimals: 1,
    color: "#7A879C",
    palette: "neutral",
  },
  {
    key: "lstDayMeanC",
    label: "Daytime LST Proxy",
    shortLabel: "Day LST",
    unit: "°C",
    group: "Satellite Proxies",
    decimals: 1,
    color: "#C85A32",
    palette: "heat",
  },
  {
    key: "lstNightMeanC",
    label: "Nighttime LST Proxy",
    shortLabel: "Night LST",
    unit: "°C",
    group: "Satellite Proxies",
    decimals: 1,
    color: "#8B69C8",
    palette: "heat",
  },
  {
    key: "ndvi",
    label: "NDVI Vegetation Proxy",
    shortLabel: "NDVI",
    unit: "index",
    group: "Satellite Proxies",
    decimals: 3,
    color: "#648B48",
    palette: "veg",
  },
  {
    key: "ndbi",
    label: "NDBI Built-up Proxy",
    shortLabel: "NDBI",
    unit: "index",
    group: "Satellite Proxies",
    decimals: 3,
    color: "#9A6B4C",
    palette: "built",
  },
  {
    key: "ndwi",
    label: "NDWI Water Proxy",
    shortLabel: "NDWI",
    unit: "index",
    group: "Satellite Proxies",
    decimals: 3,
    color: "#3B82A6",
    palette: "water",
  },
  {
    key: "pm25MeanUgM3",
    label: "PM2.5 Concentration",
    shortLabel: "PM2.5",
    unit: "µg/m³",
    group: "Air Pollution",
    decimals: 1,
    color: "#4D6B5C",
    palette: "air",
  },
  {
    key: "pm10MeanUgM3",
    label: "PM10 Concentration",
    shortLabel: "PM10",
    unit: "µg/m³",
    group: "Air Pollution",
    decimals: 1,
    color: "#6D7F6E",
    palette: "air",
  },
  {
    key: "particulateAqiEst",
    label: "Particulate AQI (Est.)",
    shortLabel: "Part. AQI*",
    unit: "index",
    group: "Air Pollution",
    decimals: 0,
    color: "#4B8659",
    palette: "air",
  },
]
