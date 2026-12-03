import {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  ScaleControl,
  setWorkerUrl,
  type GeoJSONSource,
  type MapMouseEvent,
} from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import {
  createCirclePolygon,
  OSM_RASTER_STYLE,
  resolveMapStyle,
} from "@lib/map/config";
import {
  computeRoadPath,
  computeTruckJourney,
} from "@lib/map/routing";
import type {
  LngLatTuple,
  LogisticsMapHandle,
  MapGeofence,
  MapInitConfig,
  MapMarker,
  MapMarkerAction,
  MapRoute,
  MapStylePreset,
} from "@lib/map/types";

let workerConfigured = false;
function ensureMapLibreWorker(): void {
  if (workerConfigured || typeof window === "undefined") return;
  setWorkerUrl(maplibreWorkerUrl);
  workerConfigured = true;
}

const ROUTES_SOURCE_ID = "logicorp-routes";
const ROUTES_LAYER_ID = "logicorp-routes-line";
const ROUTES_DASHED_LAYER_ID = "logicorp-routes-dashed";
const GEOFENCES_SOURCE_ID = "logicorp-geofences";
const GEOFENCES_FILL_LAYER_ID = "logicorp-geofences-fill";
const GEOFENCES_LINE_LAYER_ID = "logicorp-geofences-line";

const registry = new Map<string, LogisticsMapHandle>();

export function getLogisticsMap(id: string): LogisticsMapHandle | undefined {
  return registry.get(id);
}

function buildRoutesGeoJson(routes: MapRoute[]) {
  return {
    type: "FeatureCollection" as const,
    features: routes.map((route) => ({
      type: "Feature" as const,
      properties: {
        id: route.id,
        label: route.label ?? route.id,
        color: route.color ?? "#1b6d3c",
        width: route.width ?? 4,
        dashed: Boolean(route.dashed),
      },
      geometry: {
        type: "LineString" as const,
        coordinates: route.coordinates,
      },
    })),
  };
}

function buildGeofencesGeoJson(geofences: MapGeofence[]) {
  return {
    type: "FeatureCollection" as const,
    features: geofences.map((fence) => ({
      type: "Feature" as const,
      properties: {
        id: fence.id,
        label: fence.label,
        color: fence.color ?? "#1b6d3c",
      },
      geometry: {
        type: "Polygon" as const,
        coordinates: [
          createCirclePolygon(fence.lng, fence.lat, fence.radiusMeters),
        ],
      },
    })),
  };
}

function openDialogById(modalId: string): void {
  const dialog = document.getElementById(modalId);
  if (!dialog) return;
  const beerUi = (window as unknown as { ui?: (selector: string) => void }).ui;
  if (typeof beerUi === "function") {
    beerUi(`#${modalId}`);
    return;
  }
  dialog.classList.add("active");
}

function createMarkerElement(item: MapMarker): HTMLElement {
  const wrapper = document.createElement("div");
  wrapper.className = "lc-map-pin-wrap";
  wrapper.title = item.label;

  const dot = document.createElement("div");
  const sizeClass = `lc-map-pin-${item.size ?? "md"}`;
  dot.className = item.pulse
    ? `lc-map-pin ${sizeClass} lc-map-pin-pulse`
    : `lc-map-pin ${sizeClass}`;
  dot.style.setProperty("--lc-pin-color", item.color ?? "#1b6d3c");

  const iconEl = document.createElement("i");
  iconEl.textContent = item.icon ?? "location_on";
  dot.appendChild(iconEl);
  wrapper.appendChild(dot);
  return wrapper;
}

function createPopupContent(
  item: MapMarker,
  hostElement: HTMLElement,
  onActionDone?: () => void,
): HTMLElement {
  const root = document.createElement("div");
  root.className = "lc-map-popup";

  const title = document.createElement("strong");
  title.className = "lc-map-popup-title";
  title.textContent = item.label;
  root.appendChild(title);

  if (item.description) {
    const desc = document.createElement("p");
    desc.className = "lc-map-popup-desc";
    desc.textContent = item.description;
    root.appendChild(desc);
  }

  if (item.actions && item.actions.length > 0) {
    const actionsRow = document.createElement("div");
    actionsRow.className = "lc-map-popup-actions";

    for (const action of item.actions) {
      const el = action.href
        ? document.createElement("a")
        : document.createElement("button");

      if (action.href && el instanceof HTMLAnchorElement) {
        el.href = action.href;
        el.className = `button small small-round ${action.variant ?? "primary"}`;
      } else if (el instanceof HTMLButtonElement) {
        el.type = "button";
        el.className = `small small-round ${action.variant ?? "primary"}`;
      }

      if (action.icon) {
        const icon = document.createElement("i");
        icon.textContent = action.icon;
        el.appendChild(icon);
      }

      const label = document.createElement("span");
      label.textContent = action.label;
      el.appendChild(label);

      if (!action.href) {
        el.addEventListener("click", (event) => {
          event.stopPropagation();
          hostElement.dispatchEvent(
            new CustomEvent<{ marker: MapMarker; action: MapMarkerAction }>(
              "logicorp:marker-action",
              {
                bubbles: true,
                detail: { marker: item, action },
              },
            ),
          );
          if (action.modalId) {
            openDialogById(action.modalId);
          }
          onActionDone?.();
        });
      }

      actionsRow.appendChild(el);
    }

    root.appendChild(actionsRow);
  }

  return root;
}

export function initLogisticsMap(
  hostElement: HTMLElement,
  config: MapInitConfig,
): LogisticsMapHandle {
  ensureMapLibreWorker();

  const existing = registry.get(config.id);
  if (existing) {
    existing.destroy();
  }

  let currentMarkers: MapMarker[] = [...config.markers];
  let currentRoutes: MapRoute[] = [...config.routes];
  let currentGeofences: MapGeofence[] = [...config.geofences];
  let usedFallbackStyle = false;
  let styleReady = false;
  let isDestroyed = false;
  const activeMarkers = new Map<string, Marker>();

  const map = new MapLibreMap({
    container: hostElement,
    style: resolveMapStyle(config.stylePreset, config.styleUrl),
    center: config.center,
    zoom: config.zoom,
    minZoom: config.minZoom,
    maxZoom: config.maxZoom,
    maxPitch: 0,
    pitchWithRotate: false,
    dragRotate: false,
    interactive: config.interactive,
  });

  if (config.showControls) {
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.addControl(
      new ScaleControl({ maxWidth: 120, unit: "metric" }),
      "bottom-left",
    );
  }

  const syncVectorLayers = () => {
    const routesData = buildRoutesGeoJson(currentRoutes);
    const routesSource = map.getSource(ROUTES_SOURCE_ID) as
      | GeoJSONSource
      | undefined;

    if (routesSource) {
      routesSource.setData(routesData);
    } else {
      map.addSource(ROUTES_SOURCE_ID, {
        type: "geojson",
        data: routesData,
        tolerance: 0.1,
      });
      map.addLayer({
        id: ROUTES_LAYER_ID,
        type: "line",
        source: ROUTES_SOURCE_ID,
        filter: ["==", ["get", "dashed"], false],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["get", "width"],
          "line-opacity": 0.9,
        },
      });
      map.addLayer({
        id: ROUTES_DASHED_LAYER_ID,
        type: "line",
        source: ROUTES_SOURCE_ID,
        filter: ["==", ["get", "dashed"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["get", "width"],
          "line-dasharray": [2, 2],
          "line-opacity": 0.85,
        },
      });
    }

    const fencesData = buildGeofencesGeoJson(currentGeofences);
    const fencesSource = map.getSource(GEOFENCES_SOURCE_ID) as
      | GeoJSONSource
      | undefined;

    if (fencesSource) {
      fencesSource.setData(fencesData);
    } else {
      map.addSource(GEOFENCES_SOURCE_ID, {
        type: "geojson",
        data: fencesData,
      });
      map.addLayer({
        id: GEOFENCES_FILL_LAYER_ID,
        type: "fill",
        source: GEOFENCES_SOURCE_ID,
        paint: {
          "fill-color": ["get", "color"],
          "fill-opacity": 0.14,
        },
      });
      map.addLayer({
        id: GEOFENCES_LINE_LAYER_ID,
        type: "line",
        source: GEOFENCES_SOURCE_ID,
        paint: {
          "line-color": ["get", "color"],
          "line-width": 1.5,
          "line-opacity": 0.55,
        },
      });
    }
  };

  const renderMarkers = () => {
    for (const marker of activeMarkers.values()) {
      marker.remove();
    }
    activeMarkers.clear();

    for (const item of currentMarkers) {
      const popup = new Popup({ offset: 22, closeButton: true, maxWidth: "280px" });
      popup.setDOMContent(
        createPopupContent(item, hostElement, () => popup.remove()),
      );

      const markerOptions = item.icon
        ? { element: createMarkerElement(item), anchor: "center" as const }
        : { color: item.color ?? "#1b6d3c" };

      const marker = new Marker(markerOptions)
        .setLngLat([item.lng, item.lat])
        .setPopup(popup)
        .addTo(map);

      marker.getElement().addEventListener("click", () => {
        hostElement.dispatchEvent(
          new CustomEvent("logicorp:marker-click", {
            bubbles: true,
            detail: item,
          }),
        );
      });

      activeMarkers.set(item.id, marker);
    }
  };

  const fitAll = () => {
    const points: LngLatTuple[] = [];
    for (const marker of currentMarkers) {
      points.push([marker.lng, marker.lat]);
    }
    for (const route of currentRoutes) {
      for (const coord of route.coordinates) {
        points.push(coord);
      }
    }
    for (const fence of currentGeofences) {
      points.push([fence.lng, fence.lat]);
    }

    if (points.length === 0) return;

    if (points.length === 1) {
      map.flyTo({ center: points[0], zoom: Math.max(config.zoom, 10) });
      return;
    }

    const bounds = new LngLatBounds(points[0], points[0]);
    for (const pt of points.slice(1)) {
      bounds.extend(pt);
    }
    map.fitBounds(bounds, { padding: 48, maxZoom: 12, duration: 500 });
  };

  const trySyncVectorLayers = () => {
    if (isDestroyed || (!styleReady && !map.isStyleLoaded())) return;
    try {
      syncVectorLayers();
    } catch {
      // Si el estilo se está recargando en paralelo, style.load volverá a sincronizar.
    }
  };

  map.on("error", () => {
    if (!styleReady && !usedFallbackStyle && config.stylePreset !== "osm") {
      usedFallbackStyle = true;
      styleReady = false;
      map.setStyle(OSM_RASTER_STYLE);
    }
  });

  map.on("style.load", () => {
    styleReady = true;
    trySyncVectorLayers();
  });

  const hydrateSnapRoutes = async () => {
    const candidates = currentRoutes.filter(
      (r) => r.snapToRoad && r.coordinates.length >= 2,
    );
    if (candidates.length === 0) return;

    await Promise.all(
      candidates.map(async (route) => {
        const solved = await computeRoadPath(route.coordinates);
        const idx = currentRoutes.findIndex((r) => r.id === route.id);
        if (idx >= 0) {
          currentRoutes[idx] = {
            ...currentRoutes[idx],
            coordinates: solved.coordinates,
            snapToRoad: false,
          };
        }
      }),
    );
    trySyncVectorLayers();
  };

  map.on("load", () => {
    styleReady = true;
    trySyncVectorLayers();
    renderMarkers();
    if (config.fitBounds) {
      fitAll();
    }
    void hydrateSnapRoutes();
    hostElement.dispatchEvent(
      new CustomEvent("logicorp:map-ready", {
        bubbles: true,
        detail: handle,
      }),
    );
  });

  map.on("click", (event: MapMouseEvent) => {
    hostElement.dispatchEvent(
      new CustomEvent("logicorp:map-click", {
        bubbles: true,
        detail: {
          lng: Number(event.lngLat.lng.toFixed(6)),
          lat: Number(event.lngLat.lat.toFixed(6)),
        },
      }),
    );
  });

  const resizeObserver = new ResizeObserver(() => {
    map.resize();
  });
  resizeObserver.observe(hostElement);

  const handle: LogisticsMapHandle = {
    id: config.id,
    map,
    setMarkers(markers) {
      currentMarkers = [...markers];
      renderMarkers();
    },
    upsertMarker(marker) {
      const idx = currentMarkers.findIndex((m) => m.id === marker.id);
      if (idx >= 0) {
        currentMarkers[idx] = marker;
      } else {
        currentMarkers.push(marker);
      }
      renderMarkers();
    },
    removeMarker(id) {
      currentMarkers = currentMarkers.filter((m) => m.id !== id);
      const marker = activeMarkers.get(id);
      if (marker) {
        marker.remove();
        activeMarkers.delete(id);
      }
    },
    setRoutes(routes) {
      currentRoutes = [...routes];
      trySyncVectorLayers();
      void hydrateSnapRoutes();
    },
    addPath(route) {
      const idx = currentRoutes.findIndex((r) => r.id === route.id);
      if (idx >= 0) {
        currentRoutes[idx] = route;
      } else {
        currentRoutes.push(route);
      }
      trySyncVectorLayers();
      if (route.snapToRoad) {
        void hydrateSnapRoutes();
      }
    },
    async updateTruckRoute(routeId, truckPosition, corridorWaypoints, style = {}) {
      const { traveled, remaining } = await computeTruckJourney(
        truckPosition,
        corridorWaypoints,
        { forceRefresh: style.forceRefresh },
      );

      if (isDestroyed) {
        return {
          distanceKm: remaining.distanceKm,
          durationHours: remaining.durationHours,
          source: remaining.source,
        };
      }

      const upsertRoute = (route: MapRoute) => {
        const idx = currentRoutes.findIndex((r) => r.id === route.id);
        if (idx >= 0) {
          currentRoutes[idx] = route;
        } else {
          currentRoutes.push(route);
        }
      };

      if (traveled && traveled.coordinates.length >= 2) {
        upsertRoute({
          id: `${routeId}-traveled`,
          label: `${style.label ?? routeId} (recorrido)`,
          coordinates: traveled.coordinates,
          color: "#93a899",
          width: 3.5,
          dashed: false,
          snapToRoad: false,
        });
      }

      upsertRoute({
        id: routeId,
        label: style.label ?? routeId,
        coordinates: remaining.coordinates,
        color: style.color ?? "#1b6d3c",
        width: style.width ?? 4,
        dashed: false,
        snapToRoad: false,
      });

      trySyncVectorLayers();
      return {
        distanceKm: remaining.distanceKm,
        durationHours: remaining.durationHours,
        source: remaining.source,
      };
    },
    setGeofences(geofences) {
      currentGeofences = [...geofences];
      trySyncVectorLayers();
    },
    flyTo(lng, lat, zoom) {
      map.flyTo({ center: [lng, lat], zoom: zoom ?? map.getZoom() });
    },
    fitAll,
    setStylePreset(preset: MapStylePreset) {
      usedFallbackStyle = preset === "osm";
      styleReady = false;
      map.setStyle(resolveMapStyle(preset));
    },
    destroy() {
      isDestroyed = true;
      styleReady = false;
      resizeObserver.disconnect();
      for (const marker of activeMarkers.values()) {
        marker.remove();
      }
      activeMarkers.clear();
      map.remove();
      registry.delete(config.id);
    },
  };

  registry.set(config.id, handle);
  return handle;
}
