import type { Zone, LulcClass, RiskClass } from "./types"

// ---------------------------------------------------------------------------
// SYNTHETIC MUMBAI DATA GENERATOR
// ---------------------------------------------------------------------------
// This produces physically-plausible, deterministic sample data structured
// exactly like the real pipeline output (lib/types.ts -> Zone). It is clearly
// labelled SYNTHETIC in the UI. To use real data, replace `generateZones()`
// with the loader in lib/real-data.ts once the Python pipeline has written a
// zones.json for the target city.
//
// Nothing here is a "magic number" without reason: coefficients come from the
// urban-heat literature (see comments) or are stated assumptions.
// ---------------------------------------------------------------------------

/** Deterministic PRNG (mulberry32) so the demo is reproducible across reloads. */
function mulberry32(seed: number) {
  return function () {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Thane bounding box (approx): 19.15–19.30 N, 72.94–73.04 E
const LAT_MIN = 19.15
const LAT_MAX = 19.30
const LON_MIN = 72.94
const LON_MAX = 73.04

export const GRID_ROWS = 14
export const GRID_COLS = 10

// Thane localities pinned to grid cells
// [row, col, name, dominant LULC]
const NAMED_CELLS: Array<[number, number, string, LulcClass]> = [
  [13, 4, "Thane Station", "dense-urban"],
  [12, 3, "Naupada", "commercial"],
  [12, 6, "Kopri", "residential"],
  [11, 3, "Wagle Estate", "industrial"],
  [9, 4, "Majiwada", "dense-urban"],
  [7, 6, "Manpada", "residential"],
  [5, 3, "Ghodbunder Rd", "commercial"],
  [6, 4, "Hiranandani Est.", "residential"],
  [10, 5, "Pokhran Road", "residential"],
  [11, 4, "Kolbad", "dense-urban"],
  [13, 5, "Charai", "dense-urban"],
  [12, 5, "Panchpakhadi", "residential"],
  [11, 2, "Louis Wadi", "residential"],
  [5, 4, "Brahmand", "residential"],
  [13, 7, "Kalwa", "industrial"],
  [3, 3, "Yeoor Hills", "vegetation"],
  [8, 7, "Upvan Lake", "water"],
  [4, 5, "Kasarvadavali", "informal-settlement"],
]

const LULC_BY_CHOICE: LulcClass[] = [
  "dense-urban",
  "residential",
  "commercial",
  "industrial",
  "informal-settlement",
  "vegetation",
  "barren",
]

/**
 * Simplified UTCI proxy in degrees C.
 * The full UTCI is a 6th-order polynomial of air temp, mean radiant temp, wind
 * and humidity. For a labelled prototype we use a defensible reduced form that
 * shifts air temperature by radiant load (LST excess over air) and humidity,
 * which reproduces the correct ordering of heat stress across zones.
 */
export function computeUTCI(airTemp: number, lst: number, humidity: number): number {
  const radiantLoad = 0.42 * (lst - airTemp) // radiant contribution (assumption, tuned to ~UEB)
  const humidityLoad = 0.06 * (humidity - 50) // muggy air raises perceived heat
  return airTemp + radiantLoad + humidityLoad
}

/**
 * UTCI thermal-stress bands (ISB / Bröde et al. 2012):
 *  >38 C  -> very strong / extreme heat stress  => HIGH
 *  32–38  -> strong heat stress                 => MEDIUM
 *  <32    -> moderate or less                    => LOW
 */
export function classifyRisk(utci: number): RiskClass {
  if (utci >= 38) return "high"
  if (utci >= 32) return "medium"
  return "low"
}

function lulcOf(rand: () => number, row: number): LulcClass {
  // south (low row) trends denser urban; north trends greener — matches Mumbai.
  if (row <= 4 && rand() < 0.5) return "vegetation"
  if (row >= 10 && rand() < 0.4) return "dense-urban"
  return LULC_BY_CHOICE[Math.floor(rand() * LULC_BY_CHOICE.length)]
}

interface LulcProfile {
  ndvi: [number, number]
  ndbi: [number, number]
  albedo: [number, number]
  density: [number, number]
}

// Feature ranges per land-use class (min,max), from typical Sentinel-2 values.
const PROFILES: Record<LulcClass, LulcProfile> = {
  "dense-urban": { ndvi: [0.05, 0.2], ndbi: [0.2, 0.45], albedo: [0.1, 0.16], density: [0.75, 0.95] },
  residential: { ndvi: [0.2, 0.4], ndbi: [0.05, 0.25], albedo: [0.14, 0.22], density: [0.45, 0.7] },
  commercial: { ndvi: [0.05, 0.18], ndbi: [0.25, 0.5], albedo: [0.12, 0.2], density: [0.7, 0.9] },
  industrial: { ndvi: [0.03, 0.15], ndbi: [0.3, 0.55], albedo: [0.08, 0.15], density: [0.65, 0.88] },
  "informal-settlement": { ndvi: [0.02, 0.12], ndbi: [0.35, 0.6], albedo: [0.09, 0.14], density: [0.85, 0.98] },
  vegetation: { ndvi: [0.5, 0.85], ndbi: [-0.3, 0.0], albedo: [0.18, 0.26], density: [0.05, 0.25] },
  water: { ndvi: [-0.2, 0.05], ndbi: [-0.4, -0.1], albedo: [0.05, 0.09], density: [0.0, 0.05] },
  barren: { ndvi: [0.05, 0.2], ndbi: [0.1, 0.3], albedo: [0.2, 0.32], density: [0.1, 0.3] },
}

function lerp(rand: () => number, [a, b]: [number, number]) {
  return a + (b - a) * rand()
}

const THANE_LOCALITIES_GRID: string[][] = [
  ["Gaimukh", "Chena Creek", "Nagla Bunder", "Bhayandarpada", "Haware City", "Kasarvadavali E", "Kavesar", "Gaimukh Hills", "Chenna Village", "Suraj Waterpark"],
  ["Ovale", "Ovale West", "Mogharpada", "Vijay Nagari", "Waghbil", "Kavesar North", "Kasarvadavali W", "Gaimukh Road", "Dongripada", "Ghodbunder Ridge"],
  ["Anand Nagar", "Kasheli Bridge", "Bhayandar Road", "Brahmand West", "Brahmand Central", "Hiranandani Est.", "Patlipada", "Manpada North", "Tikuji-Ni-Wadi", "Kolshet Ind."],
  ["Yeoor Hills", "Yeoor Forest", "Yeoor South", "Manpada West", "Manpada Central", "Manpada East", "Kolshet Road", "Balkum North", "Kasheli West", "Kasheli East"],
  ["Upvan Lake", "Upvan West", "Pokhran Road 2", "Vartak Nagar", "Samata Nagar", "Kolshet South", "Balkum West", "Balkum Central", "Balkum East", "Kalwa West"],
  ["Lokmanya Nagar", "Shivai Nagar", "Pokhran Road 1", "Devdaya Nagar", "Shastri Nagar", "Majiwada West", "Majiwada Central", "Majiwada East", "Saket Complex", "Kalwa North"],
  ["Subhash Nagar", "Wagle Industrial", "Wagle Estate W", "Khopat", "Kolbad Road", "Gokul Nagar", "Rabodi", "Rabodi North", "Kharegaon", "Kalwa Central"],
  ["Check Naka", "Wagle Estate E", "Louis Wadi", "Panchpakhadi W", "Panchpakhadi E", "Castle Mill", "Uthalsar", "Vrindavan Soc.", "Parsik Nagar", "Kalwa Station"],
  ["Mulund Border", "Kisan Nagar", "Naupada West", "Naupada Central", "Charai", "Jambli Naka", "Talao Pali", "Thane Station W", "Vitawa", "Kalwa South"],
  ["Mulund East", "Kopri West", "Kopri Colony", "Thane Station E", "Kopri East", "Chendani Koliwada", "Mumbra Ridge", "Mumbra North", "Manisha Nagar", "Reti Bunder"],
  ["Airoli Border", "Diva West", "Diva Central", "Diva East", "Mumbra Central", "Mumbra Station", "Kausa", "Kausa West", "Kausa East", "Shil Phata N"],
  ["Shil Phata W", "Shil Phata", "Shil Phata E", "Diva South", "Datta Nagar", "Katai Naka", "Padgha Road", "Nilje", "Bhiwandi Road", "Shil Junction"],
  ["Dombivli West", "Hedutane", "Koleshwar", "Gharivali", "Bhopar", "Desai Village", "Palava", "Palava City", "Usarghar", "Kalyan Phata"],
  ["Kalyan Phata W", "Dombivli Central", "Dombivli East", "Dombivli South", "Manpada Dombivli", "Sagaon", "Sonarpada", "Dawdi", "Kattai", "Taloja Border"],
]

export function generateZones(seed = 20260724): Zone[] {
  const rand = mulberry32(seed)
  const named = new Map<string, [string, LulcClass]>()
  for (const [r, c, name, lulc] of NAMED_CELLS) named.set(`${r}-${c}`, [name, lulc])

  const zones: Zone[] = []
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const key = `${row}-${col}`
      const namedEntry = named.get(key)
      const lulc: LulcClass = namedEntry ? namedEntry[1] : lulcOf(rand, row)
      const p = PROFILES[lulc]

      const ndvi = +lerp(rand, p.ndvi).toFixed(3)
      const ndbi = +lerp(rand, p.ndbi).toFixed(3)
      const albedo = +lerp(rand, p.albedo).toFixed(3)
      const buildingDensity = +lerp(rand, p.density).toFixed(3)
      const humidity = +(62 + rand() * 20).toFixed(1) // coastal Thane: humid 60–82%

      const base = 38
      const lst = +(
        base +
        12 * ndbi +
        10 * (1 - Math.max(ndvi, 0)) -
        12 * (albedo - 0.15) +
        6 * buildingDensity +
        (rand() - 0.5) * 2.0
      ).toFixed(2)

      const airTemp = +(25.5 + (lst - 38) * 0.15 + (rand() - 0.5)).toFixed(2)
      const utci = +computeUTCI(airTemp, lst, humidity).toFixed(2)
      const riskClass = classifyRisk(utci)

      const lat = +(LAT_MIN + ((GRID_ROWS - 1 - row) / (GRID_ROWS - 1)) * (LAT_MAX - LAT_MIN)).toFixed(4)
      const lon = +(LON_MIN + (col / (GRID_COLS - 1)) * (LON_MAX - LON_MIN)).toFixed(4)

      const population =
        lulc === "water" || lulc === "vegetation"
          ? Math.round(200 + rand() * 1500)
          : Math.round(4000 + buildingDensity * 22000 + rand() * 3000)

      const defaultLocalityName = THANE_LOCALITIES_GRID[row]?.[col] || `Thane Zone ${row * GRID_COLS + col + 1}`

      zones.push({
        id: key,
        name: namedEntry ? namedEntry[0] : defaultLocalityName,
        row,
        col,
        lat,
        lon,
        lulc,
        population,
        lst,
        airTemp,
        humidity,
        ndvi,
        ndbi,
        albedo,
        buildingDensity,
        utci,
        riskClass,
      })
    }
  }
  return zones
}

export const LULC_LABELS: Record<LulcClass, string> = {
  "dense-urban": "Dense Urban",
  residential: "Residential",
  commercial: "Commercial",
  industrial: "Industrial",
  "informal-settlement": "Informal Settlement",
  vegetation: "Vegetation / Park",
  water: "Water Body",
  barren: "Barren / Open",
}
