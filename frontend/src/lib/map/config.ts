import type { StyleSpecification } from "maplibre-gl";
import type { LngLatTuple, MapStylePreset } from "@lib/map/types";

/** Centro geográfico aproximado del corredor Bolivia - Chile */
export const DEFAULT_MAP_CENTER: LngLatTuple = [-68.8, -18.0];
export const DEFAULT_MAP_ZOOM = 6;

export const OSM_RASTER_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "&copy; OpenStreetMap contributors",
    },
  },
  layers: [
    {
      id: "osm-tiles",
      type: "raster",
      source: "osm",
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

export const MAP_STYLE_URLS: Record<
  Exclude<MapStylePreset, "osm">,
  string
> = {
  liberty: "https://tiles.openfreemap.org/styles/liberty",
  positron: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
};

export function resolveMapStyle(
  preset: MapStylePreset,
  customUrl?: string,
): string | StyleSpecification {
  if (customUrl && customUrl.trim().length > 0) {
    return customUrl.trim();
  }
  const envUrl = import.meta.env.PUBLIC_MAP_STYLE_URL;
  if (envUrl && envUrl.trim().length > 0 && preset === "liberty") {
    return envUrl.trim();
  }
  if (preset === "osm") {
    return OSM_RASTER_STYLE;
  }
  return MAP_STYLE_URLS[preset];
}

/**
 * Convierte un punto central y radio en metros a un polígono GeoJSON aproximado
 * para dibujar geocercas con escala real en el mapa.
 */
export function createCirclePolygon(
  lng: number,
  lat: number,
  radiusMeters: number,
  steps = 48,
): LngLatTuple[] {
  const earthRadiusMeters = 6_378_137;
  const latRadians = (lat * Math.PI) / 180;
  const deltaLat = (radiusMeters / earthRadiusMeters) * (180 / Math.PI);
  const deltaLng = deltaLat / Math.cos(latRadians);

  const ring: LngLatTuple[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * 2 * Math.PI;
    ring.push([
      lng + deltaLng * Math.cos(angle),
      lat + deltaLat * Math.sin(angle),
    ]);
  }
  return ring;
}
