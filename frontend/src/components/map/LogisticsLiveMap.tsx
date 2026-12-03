import { createEffect, createMemo, createSignal, onSettled, Show } from "solid-js";
import type { EnvioStatus, Geocerca, Ruta, ViajeResumen } from "@data/types";
import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  initLogisticsMap,
  type LngLatTuple,
  type LogisticsMapHandle,
  type MapGeofence,
  type MapMarker,
  type MapMarkerAction,
} from "@lib/map/index";

export interface LogisticsLiveMapProps {
  id: string;
  title?: string;
  subtitle?: string;
  height?: string;
  rutas: Ruta[];
  geocercas: Geocerca[];
  viajes: ViajeResumen[];
  fallbackRuta?: Ruta | null;
  envioEstado?: EnvioStatus;
  showTripPopupActions?: boolean;
  /** Modo selector interactivo de nodos para edición/creación de rutas */
  interactiveNodePick?: boolean;
  selectedNodeCodes?: string[];
  onToggleNode?: (codigo: string) => void;
  /** Modo punto GPS / geocerca individual (dibuja radio para cualquier tipo) */
  focusGeo?: Geocerca | null;
  /** Modo compacto sin tarjeta grande (para previsualizaciones dentro de drawers/formularios) */
  compact?: boolean;
  /** Modo previsualización de corredor: resalta nodos origen/destino e intermedios sin marcador ficticio de camión */
  routePreview?: boolean;
  /** Nombres de geocercas a resaltar mientras el usuario elige solo origen o destino */
  highlightGeoNames?: string[];
  onMapClick?: (coords: { lng: number; lat: number }) => void;
  onReady?: (handle: LogisticsMapHandle) => void;
  onMarkerAction?: (marker: MapMarker, action: MapMarkerAction) => void;
  onEtaSolved?: (
    tripCode: string,
    eta: { distanceKm: number; durationHours: number },
  ) => void;
  onCorridorSolved?: (metrics: {
    distanceKm: number;
    durationHours: number;
    source: "osrm" | "fallback";
  }) => void;
}

interface RouteTaskDescriptor {
  routeId: string;
  tripCode?: string;
  isCorridor?: boolean;
  position: LngLatTuple;
  waypoints: LngLatTuple[];
  label: string;
}

interface MapSnapshot {
  geofences: MapGeofence[];
  markers: MapMarker[];
  routeTasks: RouteTaskDescriptor[];
  focusPoint: { lng: number; lat: number } | null;
}

const checkpointIconMap: Record<Geocerca["tipo"], string> = {
  Puerto: "anchor",
  Frontera: "gavel",
  Almacen: "warehouse",
  Control: "location_on",
};

function isEnvioAtDestination(estado?: EnvioStatus): boolean {
  return (
    estado === "EnAlmacen" ||
    estado === "Cuarentena" ||
    estado === "EntregadoPOD" ||
    estado === "LiberadoAduana"
  );
}

export default function LogisticsLiveMap(props: LogisticsLiveMapProps) {
  let mapContainer: HTMLDivElement | undefined;
  let mapHandle: LogisticsMapHandle | undefined;
  let syncSeq = 0;

  const [mapReady, setMapReady] = createSignal(false);
  const [reloadTick, setReloadTick] = createSignal(0);
  const [reloading, setReloading] = createSignal(false);

  // Todas las lecturas reactivas de props se calculan aquí (fuera de onSettled)
  // para cumplir con Solid 2.0 y evitar PRIMITIVE_IN_FORBIDDEN_SCOPE.
  const mapSnapshot = createMemo<MapSnapshot>(() => {
    const rutas = props.rutas;
    const geocercas = props.geocercas;
    const viajes = props.viajes;
    const fallbackRuta = props.fallbackRuta ?? null;
    const envioEstado = props.envioEstado;
    const showTripPopupActions = Boolean(props.showTripPopupActions);
    const interactiveNodePick = Boolean(props.interactiveNodePick);
    const routePreview = Boolean(props.routePreview);
    const highlightGeoNames = new Set(props.highlightGeoNames ?? []);
    const selectedCodes = props.selectedNodeCodes ?? [];
    const focusGeo = props.focusGeo ?? null;

    // Caso 1: Vista enfocada en una sola geocerca (creación / edición de punto GPS)
    if (focusGeo) {
      const geofences: MapGeofence[] = [
        {
          id: focusGeo.codigo || "geo-preview",
          label: focusGeo.nombre || "Punto GPS",
          lng: focusGeo.lng,
          lat: focusGeo.lat,
          radiusMeters: Math.max(100, focusGeo.radioMetros),
          color: focusGeo.tipo === "Frontera" ? "#9e6262" : "#1b6d3c",
        },
      ];
      const markers: MapMarker[] = [
        {
          id: `geo-${focusGeo.codigo || "preview"}`,
          lng: focusGeo.lng,
          lat: focusGeo.lat,
          label: focusGeo.nombre || focusGeo.codigo || "Punto GPS",
          description: `${focusGeo.tipo} · ${focusGeo.ciudadPais || `${focusGeo.lat.toFixed(4)}, ${focusGeo.lng.toFixed(4)}`} · Radio ${focusGeo.radioMetros.toLocaleString("en-US")} m`,
          icon: checkpointIconMap[focusGeo.tipo],
          size: "lg",
          color: "#1b6d3c",
          pulse: true,
        },
      ];
      return {
        geofences,
        markers,
        routeTasks: [],
        focusPoint: { lng: focusGeo.lng, lat: focusGeo.lat },
      };
    }

    const rutasPorId = new Map(rutas.map((r) => [r.id, r]));

    const focusedCodes = new Set<string>();
    if (!interactiveNodePick) {
      if (fallbackRuta) {
        for (const c of fallbackRuta.nodosCodigos) focusedCodes.add(c);
      } else if (viajes.length === 1 && !showTripPopupActions) {
        const r = rutasPorId.get(viajes[0].rutaId);
        if (r) {
          for (const c of r.nodosCodigos) focusedCodes.add(c);
        }
      }
    }

    const visibleGeos =
      focusedCodes.size > 0
        ? geocercas.filter((g) => focusedCodes.has(g.codigo))
        : geocercas;

    const selectedIndexMap = new Map<string, number>();
    selectedCodes.forEach((code, idx) => selectedIndexMap.set(code, idx));

    const geofences: MapGeofence[] = visibleGeos
      .filter(
        (f) =>
          f.tipo === "Frontera" ||
          f.tipo === "Almacen" ||
          (interactiveNodePick && selectedIndexMap.has(f.codigo)),
      )
      .map((f) => ({
        id: f.codigo,
        label: f.nombre,
        lng: f.lng,
        lat: f.lat,
        radiusMeters: f.radioMetros,
        color:
          interactiveNodePick && selectedIndexMap.has(f.codigo)
            ? "#1b6d3c"
            : f.tipo === "Frontera"
              ? "#9e6262"
              : "#5a7362",
      }));

    const previewOrderMap = new Map<string, number>();
    if (routePreview && fallbackRuta) {
      fallbackRuta.nodosCodigos.forEach((code, idx) =>
        previewOrderMap.set(code, idx),
      );
    }

    const checkpointMarkers: MapMarker[] = visibleGeos.map((f) => {
      const selIdx = selectedIndexMap.get(f.codigo);
      const isSelected = interactiveNodePick && selIdx !== undefined;
      const previewIdx = previewOrderMap.get(f.codigo);
      const isHighlightedPoint =
        routePreview && !fallbackRuta && highlightGeoNames.has(f.nombre);
      const isPreviewEndpoint =
        (routePreview &&
          fallbackRuta !== null &&
          previewIdx !== undefined &&
          (previewIdx === 0 ||
            previewIdx === fallbackRuta.nodosCodigos.length - 1)) ||
        isHighlightedPoint;

      let roleTag = "";
      if (isSelected) {
        roleTag =
          selIdx === 0
            ? " · #1 Origen"
            : selIdx === selectedCodes.length - 1 && selectedCodes.length > 1
              ? ` · #${selIdx + 1} Destino`
              : ` · #${selIdx + 1}`;
      } else if (routePreview && previewIdx !== undefined && fallbackRuta) {
        roleTag =
          previewIdx === 0
            ? " · Origen"
            : previewIdx === fallbackRuta.nodosCodigos.length - 1
              ? " · Destino"
              : ` · Nodo #${previewIdx + 1}`;
      } else if (isHighlightedPoint) {
        roleTag = " · Seleccionado";
      }

      return {
        id: `geo-${f.codigo}`,
        lng: f.lng,
        lat: f.lat,
        label: `${f.nombre}${roleTag}`,
        description: interactiveNodePick
          ? `${f.codigo} · ${f.tipo} · ${f.ciudadPais} (clic para ${isSelected ? "quitar" : "agregar"})`
          : `${f.codigo} · ${f.tipo} · ${f.ciudadPais}`,
        icon: checkpointIconMap[f.tipo],
        size: isSelected || isPreviewEndpoint ? "md" : "sm",
        color:
          isSelected || isPreviewEndpoint
            ? "#1b6d3c"
            : f.tipo === "Frontera"
              ? "#8c5a5a"
              : f.tipo === "Control"
                ? "#7b877e"
                : "#637367",
        pulse:
          (isSelected &&
            (selIdx === 0 || selIdx === selectedCodes.length - 1)) ||
          isHighlightedPoint,
        meta: { geocercaCodigo: f.codigo },
      };
    });

    // Si en routePreview faltan geocercas cargadas para algunos nodos, genera marcadores desde las coordenadas de la ruta
    if (
      routePreview &&
      fallbackRuta &&
      checkpointMarkers.length === 0 &&
      fallbackRuta.coordenadas.length >= 2
    ) {
      fallbackRuta.coordenadas.forEach(([lng, lat], idx) => {
        const code = fallbackRuta.nodosCodigos[idx] ?? `NODO-${idx + 1}`;
        const isFirst = idx === 0;
        const isLast = idx === fallbackRuta.coordenadas.length - 1;
        checkpointMarkers.push({
          id: `preview-node-${code}-${idx}`,
          lng,
          lat,
          label: isFirst
            ? `${fallbackRuta.origen} · Origen`
            : isLast
              ? `${fallbackRuta.destino} · Destino`
              : `${code} · Nodo #${idx + 1}`,
          description: `${fallbackRuta.codigo} · ${code}`,
          icon: isFirst ? "trip_origin" : isLast ? "flag" : "location_on",
          size: isFirst || isLast ? "md" : "sm",
          color: isFirst || isLast ? "#1b6d3c" : "#637367",
          pulse: false,
        });
      });
    }

    const truckMarkers: MapMarker[] = [];
    const routeTasks: RouteTaskDescriptor[] = [];

    for (const v of viajes) {
      const ruta = rutasPorId.get(v.rutaId);
      let lngLat: LngLatTuple | null = null;
      let statusDesc = v.rutaNombre;
      let pulse = false;

      if (v.estado === "En Ruta" && v.ultimaPosicion) {
        lngLat = [v.ultimaPosicion.lng, v.ultimaPosicion.lat];
        statusDesc = `${v.rutaNombre} · ${v.ultimaPosicion.velocidadKmh} km/h (${v.ultimaPosicion.actualizadoHace})`;
        pulse = true;
      } else if (ruta && ruta.coordenadas.length >= 2) {
        const atEnd = v.estado === "Finalizado";
        lngLat = atEnd
          ? ruta.coordenadas[ruta.coordenadas.length - 1]
          : ruta.coordenadas[0];
        statusDesc = atEnd
          ? `${v.rutaNombre} · Finalizado en destino`
          : `${v.rutaNombre} · ${v.estado} en origen`;
      }

      if (lngLat) {
        truckMarkers.push({
          id: v.codigo,
          lng: lngLat[0],
          lat: lngLat[1],
          label: `${v.codigo} · ${v.camionPlaca}`,
          description: statusDesc,
          icon: v.estado === "Finalizado" ? "check_circle" : "local_shipping",
          size: "lg",
          color: "#1b6d3c",
          pulse,
          actions: showTripPopupActions
            ? [
                {
                  id: "ver-detalle",
                  label: "Ver detalle",
                  icon: "visibility",
                  variant: "primary",
                },
                {
                  id: "ir-viajes",
                  label: "Viajes",
                  icon: "route",
                  variant: "border",
                  href: `/viajes/${v.id}`,
                },
              ]
            : undefined,
          meta: {
            codigo: v.codigo,
            ruta: `${v.rutaCodigo} (${v.rutaNombre})`,
            camion: v.camionPlaca,
            conductor: v.conductorNombre,
            documentos: `${v.nroCrt} / ${v.nroMicDta}`,
            carga: `${v.cargaKg.toLocaleString("en-US")} / ${v.capacidadKg.toLocaleString("en-US")} kg (${v.modalidad})`,
            velocidad: v.ultimaPosicion
              ? `${v.ultimaPosicion.velocidadKmh} km/h`
              : "0 km/h",
            actualizado: v.ultimaPosicion?.actualizadoHace ?? v.estado,
          },
        });
      }

      if (ruta && ruta.coordenadas.length >= 2) {
        const pos: LngLatTuple =
          v.estado === "En Ruta" && v.ultimaPosicion
            ? [v.ultimaPosicion.lng, v.ultimaPosicion.lat]
            : v.estado === "Finalizado"
              ? ruta.coordenadas[ruta.coordenadas.length - 1]
              : ruta.coordenadas[0];

        routeTasks.push({
          routeId: `live-${v.codigo}`,
          tripCode: v.codigo,
          position: pos,
          waypoints: ruta.coordenadas,
          label: `Ruta ${v.codigo}`,
        });
      }
    }

    if (
      viajes.length === 0 &&
      fallbackRuta &&
      fallbackRuta.coordenadas.length >= 2
    ) {
      const atDest = isEnvioAtDestination(envioEstado);
      const coord = atDest
        ? fallbackRuta.coordenadas[fallbackRuta.coordenadas.length - 1]
        : fallbackRuta.coordenadas[0];

      if (!interactiveNodePick && !routePreview) {
        truckMarkers.push({
          id: "envio-anchor",
          lng: coord[0],
          lat: coord[1],
          label: atDest
            ? `Destino · ${fallbackRuta.destino}`
            : `Origen · ${fallbackRuta.origen}`,
          description: atDest
            ? "Carga en recinto destino / entregada"
            : "Carga en preparación de despacho",
          icon: atDest ? "check_circle" : "local_shipping",
          size: "lg",
          color: "#1b6d3c",
          pulse: false,
        });
      }

      routeTasks.push({
        routeId: `corridor-${fallbackRuta.codigo || "preview"}`,
        isCorridor: true,
        position: fallbackRuta.coordenadas[0],
        waypoints: fallbackRuta.coordenadas,
        label: fallbackRuta.nombre || "Corredor",
      });
    }

    return {
      geofences,
      markers: [...checkpointMarkers, ...truckMarkers],
      routeTasks,
      focusPoint: null,
    };
  });

  const applySnapshot = async (snapshot: MapSnapshot, forceRefresh: boolean) => {
    const handle = mapHandle;
    if (!handle) return;

    const currentSeq = ++syncSeq;
    setReloading(true);

    try {
      handle.setGeofences(snapshot.geofences);
      handle.setMarkers(snapshot.markers);
      handle.setRoutes([]);

      const tasks = snapshot.routeTasks.map((task) =>
        handle
          .updateTruckRoute(task.routeId, task.position, task.waypoints, {
            color: "#1b6d3c",
            width: 4,
            dashed: false,
            label: task.label,
            forceRefresh,
          })
          .then((solved) => {
            if (currentSeq !== syncSeq) return;
            if (task.tripCode) {
              props.onEtaSolved?.(task.tripCode, {
                distanceKm: solved.distanceKm,
                durationHours: solved.durationHours,
              });
            }
            if (task.isCorridor) {
              props.onCorridorSolved?.(solved);
            }
          }),
      );

      handle.map.resize();
      if (snapshot.focusPoint) {
        handle.flyTo(snapshot.focusPoint.lng, snapshot.focusPoint.lat, 12);
      } else {
        handle.fitAll();
      }
      await Promise.allSettled(tasks);

      if (currentSeq === syncSeq && mapHandle === handle) {
        if (snapshot.focusPoint) {
          handle.flyTo(snapshot.focusPoint.lng, snapshot.focusPoint.lat, 12);
        } else if (!props.interactiveNodePick) {
          handle.fitAll();
        }
      }
    } finally {
      if (currentSeq === syncSeq) {
        setReloading(false);
      }
    }
  };

  // Montaje puro del contenedor MapLibre sin leer props reactivas en onSettled
  onSettled(() => {
    const el = mapContainer;
    if (!el) return;

    const onMapReady = () => {
      setMapReady(true);
      if (mapHandle) {
        props.onReady?.(mapHandle);
      }
    };

    const onMarkerAction = (event: Event) => {
      const { marker, action } = (
        event as CustomEvent<{ marker: MapMarker; action: MapMarkerAction }>
      ).detail;
      props.onMarkerAction?.(marker, action);
    };

    const onMarkerClick = (event: Event) => {
      const marker = (event as CustomEvent<MapMarker>).detail;
      const code = marker?.meta?.geocercaCodigo;
      if (typeof code === "string") {
        props.onToggleNode?.(code);
      }
    };

    const onMapClick = (event: Event) => {
      const coords = (event as CustomEvent<{ lng: number; lat: number }>).detail;
      if (coords && typeof coords.lat === "number" && typeof coords.lng === "number") {
        props.onMapClick?.(coords);
      }
    };

    el.addEventListener("logicorp:map-ready", onMapReady);
    el.addEventListener("logicorp:marker-action", onMarkerAction);
    el.addEventListener("logicorp:marker-click", onMarkerClick);
    el.addEventListener("logicorp:map-click", onMapClick);

    const handle = initLogisticsMap(el, {
      id: el.id || "logistics-live-map",
      stylePreset: "positron",
      center: DEFAULT_MAP_CENTER,
      zoom: DEFAULT_MAP_ZOOM,
      minZoom: 3,
      maxZoom: 18,
      interactive: true,
      showControls: true,
      fitBounds: true,
      routes: [],
      geofences: [],
      markers: [],
    });
    mapHandle = handle;

    let lastWidth = el.clientWidth;
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver((entries) => {
            const width = entries[0]?.contentRect.width ?? el.clientWidth;
            if (width <= 0) {
              lastWidth = 0;
              return;
            }
            const becameVisible = lastWidth === 0 && width > 0;
            lastWidth = width;
            handle.map.resize();
            if (becameVisible) {
              handle.fitAll();
            }
          })
        : null;
    ro?.observe(el);

    return () => {
      syncSeq += 1;
      setMapReady(false);
      ro?.disconnect();
      el.removeEventListener("logicorp:map-ready", onMapReady);
      el.removeEventListener("logicorp:marker-action", onMarkerAction);
      el.removeEventListener("logicorp:marker-click", onMarkerClick);
      el.removeEventListener("logicorp:map-click", onMapClick);
      handle.destroy();
      mapHandle = undefined;
    };
  });

  let lastHandledTick = 0;

  createEffect(
    () => ({
      ready: mapReady(),
      snapshot: mapSnapshot(),
      tick: reloadTick(),
    }),
    ({ ready, snapshot, tick }) => {
      if (!ready) return;
      const forceRefresh = tick !== lastHandledTick;
      lastHandledTick = tick;
      void applySnapshot(snapshot, forceRefresh);
    },
  );

  return (
    <Show
      when={!props.compact}
      fallback={
        <article
          class="no-elevate border small-round no-padding surface-container-lowest no-margin"
          style={{ overflow: "hidden" }}
        >
          <div
            class="surface-container-low"
            style={{
              display: "flex",
              "align-items": "center",
              "justify-content": "space-between",
              "flex-wrap": "nowrap",
              gap: "var(--lc-space-2)",
              padding: "0.45rem 0.75rem",
              "border-block-end": "0.0625rem solid var(--outline-variant)",
            }}
          >
            <div
              class="lc-inline"
              style={{
                "min-inline-size": "0",
                flex: "1 1 0",
                overflow: "hidden",
              }}
            >
              <i
                class="primary-text"
                style={{ "font-size": "var(--lc-icon-sm)", "flex-shrink": "0" }}
              >
                map
              </i>
              <span class="small-text bold lc-truncate">
                {props.title ?? "Vista previa de ruta"}
              </span>
              <Show when={props.subtitle}>
                {(sub) => (
                  <span
                    class="small-text lc-truncate"
                    style={{ opacity: "0.72" }}
                  >
                    · {sub()}
                  </span>
                )}
              </Show>
            </div>
            <button
              type="button"
              class="transparent circle small no-margin"
              style={{ "flex-shrink": "0" }}
              title="Encuadrar ruta"
              aria-label="Encuadrar ruta"
              onClick={() => mapHandle?.fitAll()}
            >
              <i style={{ "font-size": "var(--lc-icon-sm)" }}>
                center_focus_strong
              </i>
            </button>
          </div>

          <div
            class="lc-map-muted"
            style={{
              "background-color": "var(--surface-container-low)",
            }}
          >
            <div
              id={props.id}
              ref={(el) => {
                mapContainer = el;
              }}
              style={{ width: "100%", height: props.height ?? "190px" }}
              role="region"
              aria-label="Vista previa del corredor y sus nodos"
            />
          </div>
        </article>
      }
    >
      <article class="no-elevate border small-round padding surface-container-lowest no-margin">
        <header class="transparent no-padding">
          <nav>
            <div class="max">
              <h6 class="no-margin bold">{props.title ?? "Mapa en vivo"}</h6>
              <Show when={props.subtitle}>
                {(sub) => (
                  <div class="small-text" style={{ opacity: "0.72" }}>
                    {sub()}
                  </div>
                )}
              </Show>
            </div>
            <button
              type="button"
              class="border small small-round"
              style={{ margin: "0" }}
              disabled={!mapReady() || reloading()}
              title="Recalcular ruta en mapa"
              onClick={() => setReloadTick((n) => n + 1)}
            >
              <i>refresh</i>
              <span>{reloading() ? "Recargando..." : "Recargar"}</span>
            </button>
            <button
              type="button"
              class="border small small-round"
              style={{ margin: "0" }}
              onClick={() => {
                const fp = mapSnapshot().focusPoint;
                if (fp) {
                  mapHandle?.flyTo(fp.lng, fp.lat, 13);
                } else {
                  mapHandle?.fitAll();
                }
              }}
            >
              <i>center_focus_strong</i>
              <span>Encuadrar</span>
            </button>
          </nav>
        </header>

        <div class="small-space" />

        <div
          class="small-round border no-padding lc-map-muted"
          style={{
            overflow: "hidden",
            "background-color": "var(--surface-container-low)",
          }}
        >
          <div
            id={props.id}
            ref={(el) => {
              mapContainer = el;
            }}
            style={{ width: "100%", height: props.height ?? "560px" }}
            role="region"
            aria-label="Mapa logístico interactivo"
          />
        </div>
      </article>
    </Show>
  );
}
