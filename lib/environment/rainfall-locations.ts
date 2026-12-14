/**
 * Climora — Phase 6.7.1 Hierarchical India Location Registry & Selection State.
 *
 * Enforces strict administrative hierarchy:
 *   INDIA -> STATE / UNION TERRITORY -> CITY / TOWN -> LOCALITY
 *
 * Rules:
 *   - Never falls back to Thane when another state or city is selected.
 *   - Never mixes Maharashtra localities into Assam or any other state.
 *   - Every locality has verified coordinates and belongs to a specific parent city.
 */
import { THANE_AREAS } from "@/lib/thane-areas"
import {
  ALL_36_INDIA_REGIONS,
  getAllIndiaLocations,
  getLocationsForState,
  normalizeIndianRegionName,
} from "./india-registry"

export type RainfallScope = "national" | "state" | "city" | "locality"

export interface RainLocationSelection {
  countryCode: "IN"
  scope: RainfallScope
  stateId: string | null
  cityId: string | null
  localityId: string | null
  latitude: number | null
  longitude: number | null
  displayName: string
}

export interface VerifiedLocality {
  id: string
  name: string
  cityName: string
  stateName: string
  lat: number
  lon: number
}

const RAW_CITY_LOCALITIES: Record<
  string,
  Array<{ name: string; lat: number; lon: number }>
> = {
  guwahati: [
    { name: "Dispur", lat: 26.1433, lon: 91.7898 },
    { name: "Beltola", lat: 26.1215, lon: 91.7976 },
    { name: "Pan Bazaar", lat: 26.1872, lon: 91.7448 },
    { name: "Maligaon", lat: 26.1587, lon: 91.6962 },
    { name: "Jalukbari", lat: 26.1538, lon: 91.6631 },
    { name: "Ganeshguri", lat: 26.1489, lon: 91.7844 },
  ],
  dibrugarh: [
    { name: "Chowkidinghee", lat: 27.4796, lon: 94.9182 },
    { name: "Graham Bazar", lat: 27.4754, lon: 94.9096 },
    { name: "Mancotta", lat: 27.4564, lon: 94.9032 },
    { name: "Mohanbari", lat: 27.4839, lon: 95.0169 },
  ],
  mumbai: [
    { name: "Colaba", lat: 18.9067, lon: 72.8147 },
    { name: "Dadar", lat: 19.0178, lon: 72.8478 },
    { name: "Bandra", lat: 19.0596, lon: 72.8295 },
    { name: "Andheri", lat: 19.1136, lon: 72.8697 },
    { name: "Powai", lat: 19.1176, lon: 72.906 },
    { name: "Borivali", lat: 19.2307, lon: 72.8567 },
  ],
  thane: THANE_AREAS.map((a) => ({
    name: a.name,
    lat: a.lat,
    lon: a.lon,
  })),
  pune: [
    { name: "Shivajinagar", lat: 18.5308, lon: 73.8475 },
    { name: "Kothrud", lat: 18.5074, lon: 73.8077 },
    { name: "Hinjewadi", lat: 18.5913, lon: 73.7389 },
    { name: "Viman Nagar", lat: 18.5679, lon: 73.9143 },
    { name: "Hadapsar", lat: 18.5089, lon: 73.9259 },
  ],
  bengaluru: [
    { name: "Koramangala", lat: 12.9352, lon: 77.6245 },
    { name: "Indiranagar", lat: 12.9784, lon: 77.6408 },
    { name: "Whitefield", lat: 12.9698, lon: 77.7499 },
    { name: "Jayanagar", lat: 12.9308, lon: 77.5838 },
    { name: "Hebbal", lat: 13.0358, lon: 77.597 },
    { name: "Electronic City", lat: 12.8452, lon: 77.6602 },
  ],
  delhi: [
    { name: "Connaught Place", lat: 28.6315, lon: 77.2167 },
    { name: "Dwarka", lat: 28.5921, lon: 77.046 },
    { name: "Rohini", lat: 28.7041, lon: 77.1025 },
    { name: "Saket", lat: 28.5245, lon: 77.2066 },
    { name: "Karol Bagh", lat: 28.6514, lon: 77.1907 },
  ],
  "new delhi": [
    { name: "Connaught Place", lat: 28.6315, lon: 77.2167 },
    { name: "Chanakyapuri", lat: 28.5967, lon: 77.1856 },
    { name: "Lodi Colony", lat: 28.5877, lon: 77.2244 },
    { name: "Vasant Kunj", lat: 28.5293, lon: 77.1541 },
  ],
  kolkata: [
    { name: "Park Street", lat: 22.5513, lon: 88.3526 },
    { name: "Salt Lake", lat: 22.5867, lon: 88.4172 },
    { name: "Ballygunge", lat: 22.5267, lon: 88.3652 },
    { name: "Dum Dum", lat: 22.6295, lon: 88.4201 },
    { name: "Jadavpur", lat: 22.4989, lon: 88.3714 },
  ],
  chennai: [
    { name: "T. Nagar", lat: 13.0418, lon: 80.2341 },
    { name: "Adyar", lat: 13.0012, lon: 80.2565 },
    { name: "Anna Nagar", lat: 13.085, lon: 80.2101 },
    { name: "Velachery", lat: 12.9815, lon: 80.218 },
    { name: "Mylapore", lat: 13.0368, lon: 80.2676 },
  ],
  hyderabad: [
    { name: "Banjara Hills", lat: 17.4156, lon: 78.4347 },
    { name: "Gachibowli", lat: 17.4401, lon: 78.3489 },
    { name: "Secunderabad", lat: 17.4399, lon: 78.4983 },
    { name: "Madhapur", lat: 17.4483, lon: 78.3915 },
    { name: "Kukatpally", lat: 17.4948, lon: 78.3996 },
  ],
  ahmedabad: [
    { name: "Navrangpura", lat: 23.0365, lon: 72.5611 },
    { name: "Satellite", lat: 23.0258, lon: 72.5177 },
    { name: "Maninagar", lat: 22.9962, lon: 72.6033 },
    { name: "Bopal", lat: 23.0338, lon: 72.4634 },
  ],
  jaipur: [
    { name: "Malviya Nagar", lat: 26.8549, lon: 75.8243 },
    { name: "Vaishali Nagar", lat: 26.9114, lon: 75.7445 },
    { name: "C-Scheme", lat: 26.9061, lon: 75.8001 },
    { name: "Mansarovar", lat: 26.8538, lon: 75.7634 },
  ],
  lucknow: [
    { name: "Gomti Nagar", lat: 26.85, lon: 80.9963 },
    { name: "Hazratganj", lat: 26.8467, lon: 80.9462 },
    { name: "Aliganj", lat: 26.8932, lon: 80.9412 },
    { name: "Indira Nagar", lat: 26.8821, lon: 80.9854 },
  ],
  kochi: [
    { name: "Ernakulam", lat: 9.9816, lon: 76.2999 },
    { name: "Fort Kochi", lat: 9.9658, lon: 76.2421 },
    { name: "Edappally", lat: 10.0261, lon: 76.3125 },
    { name: "Kakkanad", lat: 10.0159, lon: 76.3419 },
  ],
}

export function slugifyGeoId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
}

export function getVerifiedLocalitiesForCity(
  cityName: string | null | undefined,
  stateName: string | null | undefined
): VerifiedLocality[] {
  if (!cityName) return []
  const key = cityName.trim().toLowerCase()
  const entries = RAW_CITY_LOCALITIES[key] ?? []
  const resolvedState = stateName ?? "India"
  return entries.map((loc) => ({
    id: `loc-${slugifyGeoId(cityName)}-${slugifyGeoId(loc.name)}`,
    name: loc.name,
    cityName,
    stateName: resolvedState,
    lat: loc.lat,
    lon: loc.lon,
  }))
}

export function getCitiesForScope(stateName: string | null) {
  const canonical = stateName ? normalizeIndianRegionName(stateName) : null
  const locs = canonical ? getLocationsForState(canonical) : getAllIndiaLocations()
  return locs.map((l) => ({
    id: l.locationId,
    name: l.cityName,
    state: l.stateName ?? canonical ?? "India",
    district: l.districtName ?? null,
    lat: l.latitude,
    lon: l.longitude,
  }))
}

export function getAllStatesAndUTs(): string[] {
  return [...ALL_36_INDIA_REGIONS]
}

export function createNationalSelection(): RainLocationSelection {
  return {
    countryCode: "IN",
    scope: "national",
    stateId: null,
    cityId: null,
    localityId: null,
    latitude: null,
    longitude: null,
    displayName: "India",
  }
}

export function createStateSelection(stateName: string): RainLocationSelection {
  const canonical = normalizeIndianRegionName(stateName) ?? stateName
  return {
    countryCode: "IN",
    scope: "state",
    stateId: canonical,
    cityId: null,
    localityId: null,
    latitude: null,
    longitude: null,
    displayName: canonical,
  }
}

export function createCitySelection(params: {
  cityId: string
  cityName: string
  stateName: string
  latitude: number
  longitude: number
}): RainLocationSelection {
  return {
    countryCode: "IN",
    scope: "city",
    stateId: normalizeIndianRegionName(params.stateName) ?? params.stateName,
    cityId: params.cityId,
    localityId: null,
    latitude: params.latitude,
    longitude: params.longitude,
    displayName: `${params.cityName}, ${params.stateName}`,
  }
}

export function createLocalitySelection(params: {
  localityId: string
  localityName: string
  cityId: string
  cityName: string
  stateName: string
  latitude: number
  longitude: number
}): RainLocationSelection {
  return {
    countryCode: "IN",
    scope: "locality",
    stateId: normalizeIndianRegionName(params.stateName) ?? params.stateName,
    cityId: params.cityId,
    localityId: params.localityId,
    latitude: params.latitude,
    longitude: params.longitude,
    displayName: `${params.localityName}, ${params.cityName}`,
  }
}
