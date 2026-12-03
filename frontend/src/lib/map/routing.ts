import type { LngLatTuple } from "@lib/map/types";

const OSRM_BASE_URL = (
  import.meta.env.PUBLIC_OSRM_BASE_URL ||
  "https://router.project-osrm.org/route/v1/driving"
).replace(/\/$/, "");

export interface DynamicRouteResult {
  coordinates: LngLatTuple[];
  distanceKm: number;
  durationHours: number;
  source: "osrm" | "fallback";
}

const routeCache = new Map<string, DynamicRouteResult>();

function haversineKm(a: LngLatTuple, b: LngLatTuple): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Decodifica una polilínea OSRM con precisión de 6 decimales (~11 cm)
 * devolviendo pares [lng, lat] listos para GeoJSON / MapLibre.
 */
function decodePolyline(encoded: string, precision = 6): LngLatTuple[] {
  const factor = 10 ** precision;
  const coords: LngLatTuple[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    coords.push([lng / factor, lat / factor]);
  }

  return coords;
}

function cacheKey(points: LngLatTuple[], overview: string): string {
  return (
    overview +
    ":" +
    points.map(([lng, lat]) => `${lng.toFixed(5)},${lat.toFixed(5)}`).join(";")
  );
}

function fallbackRoute(waypoints: LngLatTuple[]): DynamicRouteResult {
  let km = 0;
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    km += haversineKm(waypoints[i], waypoints[i + 1]);
  }
  return {
    coordinates: waypoints,
    distanceKm: Number(km.toFixed(1)),
    durationHours: Number((km / 60).toFixed(1)),
    source: "fallback",
  };
}

export function clearRouteCache(): void {
  routeCache.clear();
}

/**
 * Calcula en el navegador la geometría carretera exacta usando OSRM
 * (overview=full + polyline6, sin guardar polilíneas en la base de datos).
 */
export async function computeRoadPath(
  waypoints: LngLatTuple[],
  options: {
    overview?: "full" | "simplified";
    signal?: AbortSignal;
    forceRefresh?: boolean;
  } = {},
): Promise<DynamicRouteResult> {
  if (waypoints.length < 2) {
    return {
      coordinates: waypoints,
      distanceKm: 0,
      durationHours: 0,
      source: "fallback",
    };
  }

  const overview = options.overview ?? "full";
  const key = cacheKey(waypoints, overview);
  if (!options.forceRefresh) {
    const cached = routeCache.get(key);
    if (cached) return cached;
  }

  const coordsParam = waypoints
    .map(([lng, lat]) => `${lng.toFixed(6)},${lat.toFixed(6)}`)
    .join(";");
  const url = `${OSRM_BASE_URL}/${coordsParam}?overview=${overview}&geometries=polyline6&steps=false`;

  try {
    const response = await fetch(url, { signal: options.signal });
    if (!response.ok) {
      throw new Error(`OSRM HTTP ${response.status}`);
    }
    const data = (await response.json()) as {
      code?: string;
      routes?: Array<{
        distance: number;
        duration: number;
        geometry: string;
      }>;
    };

    const best = data.routes?.[0];
    if (data.code !== "Ok" || !best?.geometry) {
      return fallbackRoute(waypoints);
    }

    const coordinates = decodePolyline(best.geometry, 6);
    if (coordinates.length < 2) {
      return fallbackRoute(waypoints);
    }

    const result: DynamicRouteResult = {
      coordinates,
      distanceKm: Number((best.distance / 1000).toFixed(1)),
      durationHours: Number((best.duration / 3600).toFixed(1)),
      source: "osrm",
    };
    routeCache.set(key, result);
    return result;
  } catch {
    return fallbackRoute(waypoints);
  }
}

export interface TruckJourneyResult {
  traveled: DynamicRouteResult | null;
  remaining: DynamicRouteResult;
}

/**
 * Divide los puntos del corredor alrededor de la posición actual del camión
 * y calcula con OSRM tanto el tramo ya recorrido (origen -> camión)
 * como el tramo restante (camión -> destino) sobre carretera real.
 */
export async function computeTruckJourney(
  truckPosition: LngLatTuple,
  corridorWaypoints: LngLatTuple[],
  options: { signal?: AbortSignal; forceRefresh?: boolean } = {},
): Promise<TruckJourneyResult> {
  if (corridorWaypoints.length === 0) {
    return {
      traveled: null,
      remaining: {
        coordinates: [truckPosition],
        distanceKm: 0,
        durationHours: 0,
        source: "fallback",
      },
    };
  }

  const destination = corridorWaypoints[corridorWaypoints.length - 1];
  if (corridorWaypoints.length === 1) {
    const remaining = await computeRoadPath(
      [truckPosition, destination],
      options,
    );
    return { traveled: null, remaining };
  }

  let closestIdx = 0;
  let minDistance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < corridorWaypoints.length; i += 1) {
    const d = haversineKm(truckPosition, corridorWaypoints[i]);
    if (d < minDistance) {
      minDistance = d;
      closestIdx = i;
    }
  }

  const traveledWaypoints: LngLatTuple[] =
    closestIdx > 0
      ? [...corridorWaypoints.slice(0, closestIdx), truckPosition]
      : [];

  const remainingWaypoints: LngLatTuple[] = [
    truckPosition,
    ...corridorWaypoints.slice(
      Math.min(closestIdx + 1, corridorWaypoints.length - 1),
    ),
  ];

  const [traveled, remaining] = await Promise.all([
    traveledWaypoints.length >= 2
      ? computeRoadPath(traveledWaypoints, options)
      : Promise.resolve(null),
    computeRoadPath(remainingWaypoints, options),
  ]);

  return { traveled, remaining };
}

/**
 * Calcula únicamente la carretera restante desde el camión hasta el destino.
 */
export async function computeTruckRemainingRoute(
  truckPosition: LngLatTuple,
  corridorWaypoints: LngLatTuple[],
  options: { signal?: AbortSignal } = {},
): Promise<DynamicRouteResult> {
  const { remaining } = await computeTruckJourney(
    truckPosition,
    corridorWaypoints,
    options,
  );
  return remaining;
}
