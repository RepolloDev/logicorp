import type { Map as MapLibreMap } from "maplibre-gl";

export type LngLatTuple = [number, number];

export type MapStylePreset = "liberty" | "positron" | "osm";
export type MapMarkerSize = "sm" | "md" | "lg";

export interface MapMarkerAction {
  id: string;
  label: string;
  icon?: string;
  variant?: "primary" | "border" | "error";
  href?: string;
  /** ID de un <dialog> de BeerCSS a abrir al hacer clic */
  modalId?: string;
}

export interface MapMarker {
  id: string;
  lng: number;
  lat: number;
  label: string;
  description?: string;
  /** Nombre del ícono Material Symbols (ej. "local_shipping", "warehouse", "gavel") */
  icon?: string;
  size?: MapMarkerSize;
  color?: string;
  pulse?: boolean;
  actions?: MapMarkerAction[];
  meta?: Record<string, unknown>;
}

export interface MapRoute {
  id: string;
  label?: string;
  coordinates: LngLatTuple[];
  color?: string;
  width?: number;
  dashed?: boolean;
  /** Si es true, calcula el trazado carretero real en el navegador con OSRM */
  snapToRoad?: boolean;
}

export interface MapGeofence {
  id: string;
  label: string;
  lng: number;
  lat: number;
  radiusMeters: number;
  color?: string;
}

export interface MapInitConfig {
  id: string;
  stylePreset: MapStylePreset;
  styleUrl?: string;
  center: LngLatTuple;
  zoom: number;
  minZoom?: number;
  maxZoom?: number;
  interactive: boolean;
  showControls: boolean;
  fitBounds: boolean;
  markers: MapMarker[];
  routes: MapRoute[];
  geofences: MapGeofence[];
}

export interface LogisticsMapHandle {
  readonly id: string;
  readonly map: MapLibreMap;
  setMarkers(markers: MapMarker[]): void;
  upsertMarker(marker: MapMarker): void;
  removeMarker(id: string): void;
  setRoutes(routes: MapRoute[]): void;
  addPath(route: MapRoute): void;
  updateTruckRoute(
    routeId: string,
    truckPosition: LngLatTuple,
    corridorWaypoints: LngLatTuple[],
    style?: {
      color?: string;
      width?: number;
      dashed?: boolean;
      label?: string;
      forceRefresh?: boolean;
    },
  ): Promise<{ distanceKm: number; durationHours: number; source: "osrm" | "fallback" }>;
  setGeofences(geofences: MapGeofence[]): void;
  flyTo(lng: number, lat: number, zoom?: number): void;
  fitAll(): void;
  setStylePreset(preset: MapStylePreset): void;
  destroy(): void;
}
