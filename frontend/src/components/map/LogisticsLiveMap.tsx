import { createEffect, createMemo, createSignal, onSettled, Show } from "solid-js";
import type {
  ClienteViaje,
  EstadoEnvio,
  Geocerca,
  Ruta,
  RutaCliente,
  ViajeResumen,
} from "@api/index";
import { formatShortDateTime } from "@lib/format";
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

export type RutaMapa = Ruta | RutaCliente;
export type ViajeMapa = ViajeResumen | ClienteViaje;

export interface LogisticsLiveMapProps {
  id: string;
  title?: string;
  subtitle?: string;
  height?: string;
  rutas: RutaMapa[];
  geocercas: Geocerca[];
  viajes: ViajeMapa[];
  fallbackRuta?: RutaMapa | null;
  envioEstado?: EstadoEnvio;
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

const checkpointIconMap: Record<Geocerca["tipo_zona"], string> = {
  Puerto: "anchor",
  Frontera: "gavel",
  Almacen: "warehouse",
  Control: "location_on",
};

function getRutaCoords(ruta: RutaMapa): LngLatTuple[] {
  return (ruta.puntos_ruta_json ?? []).map((p) => [p.lng, p.lat] as LngLatTuple);
}

function isEnvioAtDestination(estado?: EstadoEnvio): boolean {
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
          label: focusGeo.nombre_zona || "Punto GPS",
          lng: focusGeo.longitud_centro,
          lat: focusGeo.latitud_centro,
          radiusMeters: Math.max(100, focusGeo.radio_metros),
          color: focusGeo.tipo_zona === "Frontera" ? "#9e6262" : "#1b6d3c",
        },
      ];
      const markers: MapMarker[] = [
        {
          id: `geo-${focusGeo.codigo || "preview"}`,
          lng: focusGeo.longitud_centro,
          lat: focusGeo.latitud_centro,
          label: focusGeo.nombre_zona || focusGeo.codigo || "Punto GPS",
          description: `${focusGeo.tipo_zona} · ${focusGeo.ciudad_pais || `${focusGeo.latitud_centro.toFixed(4)}, ${focusGeo.longitud_centro.toFixed(4)}`} · Radio ${focusGeo.radio_metros.toLocaleString("en-US")} m`,
          icon: checkpointIconMap[focusGeo.tipo_zona],
          size: "lg",
          color: "#1b6d3c",
          pulse: true,
        },
      ];
      return {
        geofences,
        markers,
        routeTasks: [],
        focusPoint: { lng: focusGeo.longitud_centro, lat: focusGeo.latitud_centro },
      };
    }

    const rutasPorId = new Map(rutas.map((r) => [r.id_ruta, r]));

    const focusedCodes = new Set<string>();
    if (!interactiveNodePick) {
      if (fallbackRuta) {
        for (const c of fallbackRuta.nodos_codigos) focusedCodes.add(c);
      } else if (viajes.length === 1 && !showTripPopupActions) {
        const r = rutasPorId.get(viajes[0].id_ruta);
        if (r) {
          for (const c of r.nodos_codigos) focusedCodes.add(c);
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
          f.tipo_zona === "Frontera" ||
          f.tipo_zona === "Almacen" ||
          (interactiveNodePick && selectedIndexMap.has(f.codigo)),
      )
      .map((f) => ({
        id: f.codigo,
        label: f.nombre_zona,
        lng: f.longitud_centro,
        lat: f.latitud_centro,
        radiusMeters: f.radio_metros,
        color:
          interactiveNodePick && selectedIndexMap.has(f.codigo)
            ? "#1b6d3c"
            : f.tipo_zona === "Frontera"
              ? "#9e6262"
              : "#5a7362",
      }));

    const previewOrderMap = new Map<string, number>();
    if (routePreview && fallbackRuta) {
      fallbackRuta.nodos_codigos.forEach((code, idx) =>
        previewOrderMap.set(code, idx),
      );
    }

    const checkpointMarkers: MapMarker[] = visibleGeos.map((f) => {
      const selIdx = selectedIndexMap.get(f.codigo);
      const isSelected = interactiveNodePick && selIdx !== undefined;
      const previewIdx = previewOrderMap.get(f.codigo);
      const isHighlightedPoint =
        routePreview && !fallbackRuta && highlightGeoNames.has(f.nombre_zona);
      const isPreviewEndpoint =
        (routePreview &&
          fallbackRuta !== null &&
          previewIdx !== undefined &&
          (previewIdx === 0 ||
            previewIdx === fallbackRuta.nodos_codigos.length - 1)) ||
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
            : previewIdx === fallbackRuta.nodos_codigos.length - 1
              ? " · Destino"
              : ` · Nodo #${previewIdx + 1}`;
      } else if (isHighlightedPoint) {
        roleTag = " · Seleccionado";
      }

      return {
        id: `geo-${f.codigo}`,
        lng: f.longitud_centro,
        lat: f.latitud_centro,
        label: `${f.nombre_zona}${roleTag}`,
        description: interactiveNodePick
          ? `${f.codigo} · ${f.tipo_zona} · ${f.ciudad_pais} (clic para ${isSelected ? "quitar" : "agregar"})`
          : `${f.codigo} · ${f.tipo_zona} · ${f.ciudad_pais}`,
        icon: checkpointIconMap[f.tipo_zona],
        size: isSelected || isPreviewEndpoint ? "md" : "sm",
        color:
          isSelected || isPreviewEndpoint
            ? "#1b6d3c"
            : f.tipo_zona === "Frontera"
              ? "#8c5a5a"
              : f.tipo_zona === "Control"
                ? "#7b877e"
                : "#637367",
        pulse:
          (isSelected &&
            (selIdx === 0 || selIdx === selectedCodes.length - 1)) ||
          isHighlightedPoint,
        meta: { geocercaCodigo: f.codigo },
      };
    });

    // Si en routePreview faltan geocercas cargadas para algunos nodos, genera marcadores desde los puntos de la ruta
    const fallbackCoords = fallbackRuta ? getRutaCoords(fallbackRuta) : [];
    if (
      routePreview &&
      fallbackRuta &&
      checkpointMarkers.length === 0 &&
      fallbackCoords.length >= 2
    ) {
      fallbackCoords.forEach(([lng, lat], idx) => {
        const code = fallbackRuta.nodos_codigos[idx] ?? `NODO-${idx + 1}`;
        const isFirst = idx === 0;
        const isLast = idx === fallbackCoords.length - 1;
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
      const ruta = rutasPorId.get(v.id_ruta);
      const rutaCoords = ruta ? getRutaCoords(ruta) : [];
      const hasLastPos = v.ultima_latitud !== null && v.ultima_longitud !== null;
      let lngLat: LngLatTuple | null = null;
      let statusDesc = v.ruta_nombre;
      let pulse = false;

      if (v.estado === "En Ruta" && hasLastPos) {
        lngLat = [v.ultima_longitud!, v.ultima_latitud!];
        const vel = v.ultima_velocidad_kmh ?? 0;
        const updatedLabel = v.ultima_marca_tiempo
          ? formatShortDateTime(v.ultima_marca_tiempo)
          : "reciente";
        statusDesc = `${v.ruta_nombre} · ${vel} km/h (${updatedLabel})`;
        pulse = true;
      } else if (ruta && rutaCoords.length >= 2) {
        const atEnd = v.estado === "Finalizado";
        lngLat = atEnd ? rutaCoords[rutaCoords.length - 1] : rutaCoords[0];
        statusDesc = atEnd
          ? `${v.ruta_nombre} · Finalizado en destino`
          : `${v.ruta_nombre} · ${v.estado} en origen`;
      }

      if (lngLat) {
        const hasCarga = "carga_kg" in v && "capacidad_kg" in v;
        truckMarkers.push({
          id: v.codigo,
          lng: lngLat[0],
          lat: lngLat[1],
          label: `${v.codigo} · ${v.camion_placa}`,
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
                  href: `/viajes/${v.id_viaje}`,
                },
              ]
            : undefined,
          meta: {
            codigo: v.codigo,
            ruta: `${v.ruta_codigo} (${v.ruta_nombre})`,
            camion: v.camion_placa,
            conductor: v.conductor_nombre,
            documentos: `${v.nro_crt} / ${v.nro_mic_dta}`,
            carga: hasCarga
              ? `${v.carga_kg.toLocaleString("en-US")} / ${v.capacidad_kg.toLocaleString("en-US")} kg (${v.modalidad})`
              : v.modalidad,
            velocidad: `${v.ultima_velocidad_kmh ?? 0} km/h`,
            actualizado: v.ultima_marca_tiempo
              ? formatShortDateTime(v.ultima_marca_tiempo)
              : v.estado,
          },
        });
      }

      if (ruta && rutaCoords.length >= 2) {
        const pos: LngLatTuple =
          v.estado === "En Ruta" && hasLastPos
            ? [v.ultima_longitud!, v.ultima_latitud!]
            : v.estado === "Finalizado"
              ? rutaCoords[rutaCoords.length - 1]
              : rutaCoords[0];

        routeTasks.push({
          routeId: `live-${v.codigo}`,
          tripCode: v.codigo,
          position: pos,
          waypoints: rutaCoords,
          label: `Ruta ${v.codigo}`,
        });
      }
    }

    if (viajes.length === 0 && fallbackRuta && fallbackCoords.length >= 2) {
      const atDest = isEnvioAtDestination(envioEstado);
      const coord = atDest
        ? fallbackCoords[fallbackCoords.length - 1]
        : fallbackCoords[0];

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
        position: fallbackCoords[0],
        waypoints: fallbackCoords,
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
