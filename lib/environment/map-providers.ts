export interface MapBasemapProvider {
  id: "carto" | "osm"
  name: string
  url: string
  attribution: string
  maxZoom: number
}

const OSM_BASEMAP: MapBasemapProvider = {
  id: "osm",
  name: "OpenStreetMap",
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  maxZoom: 19,
}

export function getPureAirBasemapConfig(): {
  primary: MapBasemapProvider
  fallback: MapBasemapProvider
  hasCartoKey: boolean
} {
  const cartoKey = process.env.NEXT_PUBLIC_CARTO_BASEMAP_KEY?.trim()

  if (cartoKey) {
    const cartoBasemap: MapBasemapProvider = {
      id: "carto",
      name: "CARTO Voyager",
      url: `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(
        cartoKey
      )}`,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
      maxZoom: 19,
    }
    return {
      primary: cartoBasemap,
      fallback: OSM_BASEMAP,
      hasCartoKey: true,
    }
  }

  return {
    primary: OSM_BASEMAP,
    fallback: OSM_BASEMAP,
    hasCartoKey: false,
  }
}
