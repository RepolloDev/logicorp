import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  onSettled,
  Show,
} from "solid-js";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import StatusChip from "@components/ui/StatusChip";
import { dataMiddleware } from "@data/index";
import type { Geocerca, Ruta } from "@data/types";
import { formatUsd } from "@lib/format";

interface Props {
  rutas: Ruta[];
  geocercas?: Geocerca[];
  selectedRutaId: number | null;
  onSelect: (ruta: Ruta | null) => void;
  showMapPreview?: boolean;
  mapHeight?: string;
}

type AnchorSide = "origin" | "destination" | null;

export default function RouteSelector(props: Props) {
  const uid = createUniqueId();
  const originInputId = `route-origin-${uid}`;
  const destInputId = `route-dest-${uid}`;
  const previewMapId = `route-preview-map-${uid}`;

  const [origin, setOrigin] = createSignal("");
  const [destination, setDestination] = createSignal("");
  const [anchor, setAnchor] = createSignal<AnchorSide>(null);
  const [originQuery, setOriginQuery] = createSignal("");
  const [destQuery, setDestQuery] = createSignal("");
  const [originOpen, setOriginOpen] = createSignal(false);
  const [destOpen, setDestOpen] = createSignal(false);
  const [loadedGeocercas, setLoadedGeocercas] = createSignal<Geocerca[]>([]);

  let originInputRef: HTMLInputElement | undefined;
  let destInputRef: HTMLInputElement | undefined;

  const shouldShowMap = createMemo(() => props.showMapPreview !== false);
  const hasExternalGeocercas = createMemo(
    () => Boolean(props.geocercas && props.geocercas.length > 0),
  );

  onSettled(() => {
    void dataMiddleware.rutas
      .geocercas()
      .then((list) => setLoadedGeocercas(list))
      .catch(() => {
        // El mapa sintetiza marcadores desde ruta.coordenadas si no hay geocercas
      });
  });

  const resolvedGeocercas = createMemo<Geocerca[]>(() =>
    hasExternalGeocercas() ? (props.geocercas ?? []) : loadedGeocercas(),
  );

  const geoByCode = createMemo(
    () => new Map(resolvedGeocercas().map((g) => [g.codigo, g])),
  );

  // Sincroniza origen/destino solo cuando el padre cambia selectedRutaId externamente
  createEffect(
    () => props.selectedRutaId,
    (id) => {
      if (id === null) {
        if (origin() && destination()) {
          setOrigin("");
          setDestination("");
          setAnchor(null);
          setOriginQuery("");
          setDestQuery("");
        }
        return;
      }
      const match = props.rutas.find((r) => r.id === id);
      if (match) {
        setOrigin(match.origen);
        setDestination(match.destino);
        setOriginQuery(match.origen);
        setDestQuery(match.destino);
        if (anchor() === null) setAnchor("origin");
      }
    },
  );

  // Qué lado está actualmente restringido por la selección del otro input:
  // - Al inicio (anchor === null): ambos muestran todas las opciones.
  // - Si el usuario eligió Origen (anchor === "origin"): Origen mantiene todas las opciones,
  //   y Destino queda limitado a los destinos conectados con ese Origen.
  // - Si el usuario eligió Destino (anchor === "destination"): Destino mantiene todas las opciones,
  //   y Origen queda limitado a los orígenes conectados con ese Destino.
  const isOriginRestricted = createMemo(
    () => anchor() === "destination" && Boolean(destination()),
  );
  const isDestRestricted = createMemo(
    () => anchor() === "origin" && Boolean(origin()),
  );

  const originOptions = createMemo(() => {
    const dest = destination();
    const q = originQuery().trim().toLowerCase();
    const isExactSelected = Boolean(origin() && originQuery() === origin());
    const pool = isOriginRestricted()
      ? props.rutas.filter((r) => r.destino === dest)
      : props.rutas;

    const destinationsByOrigin = new Map<string, Set<string>>();
    const routeCounts = new Map<string, number>();
    for (const r of pool) {
      routeCounts.set(r.origen, (routeCounts.get(r.origen) ?? 0) + 1);
      if (!destinationsByOrigin.has(r.origen)) {
        destinationsByOrigin.set(r.origen, new Set());
      }
      destinationsByOrigin.get(r.origen)!.add(r.destino);
    }

    return Array.from(routeCounts.entries())
      .map(([name, count]) => ({
        name,
        count,
        relatedCount: destinationsByOrigin.get(name)?.size ?? 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"))
      .filter((item) =>
        !q || isExactSelected ? true : item.name.toLowerCase().includes(q),
      );
  });

  const destOptions = createMemo(() => {
    const orig = origin();
    const q = destQuery().trim().toLowerCase();
    const isExactSelected = Boolean(
      destination() && destQuery() === destination(),
    );
    const pool = isDestRestricted()
      ? props.rutas.filter((r) => r.origen === orig)
      : props.rutas;

    const originsByDest = new Map<string, Set<string>>();
    const routeCounts = new Map<string, number>();
    for (const r of pool) {
      routeCounts.set(r.destino, (routeCounts.get(r.destino) ?? 0) + 1);
      if (!originsByDest.has(r.destino)) {
        originsByDest.set(r.destino, new Set());
      }
      originsByDest.get(r.destino)!.add(r.origen);
    }

    return Array.from(routeCounts.entries())
      .map(([name, count]) => ({
        name,
        count,
        relatedCount: originsByDest.get(name)?.size ?? 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"))
      .filter((item) =>
        !q || isExactSelected ? true : item.name.toLowerCase().includes(q),
      );
  });

  const matchingRoutes = createMemo(() => {
    const orig = origin();
    const dest = destination();
    if (!orig || !dest) return [];
    return props.rutas.filter((r) => r.origen === orig && r.destino === dest);
  });

  const selectedRoute = createMemo(
    () => props.rutas.find((r) => r.id === props.selectedRutaId) ?? null,
  );

  // Geocercas visibles en el mapa cuando todavía no hay ruta completa:
  // - Si hay un origen o destino elegido, muestra solo los nodos de las rutas candidatas.
  // - Si no hay nada elegido, muestra los nodos extremos disponibles en todas las rutas.
  const previewGeocercas = createMemo<Geocerca[]>(() => {
    const allGeos = resolvedGeocercas();
    const route = selectedRoute();
    if (route) return allGeos;

    const orig = origin();
    const dest = destination();
    const candidateRoutes =
      orig && !dest
        ? props.rutas.filter((r) => r.origen === orig)
        : dest && !orig
          ? props.rutas.filter((r) => r.destino === dest)
          : props.rutas;

    const endpointNames = new Set<string>();
    for (const r of candidateRoutes) {
      endpointNames.add(r.origen);
      endpointNames.add(r.destino);
    }
    const filtered = allGeos.filter((g) => endpointNames.has(g.nombre));
    return filtered.length > 0 ? filtered : allGeos;
  });

  const highlightGeoNames = createMemo<string[]>(() => {
    if (selectedRoute()) return [];
    const list: string[] = [];
    if (origin()) list.push(origin());
    if (destination()) list.push(destination());
    return list;
  });

  const originDisplay = () => (originOpen() ? originQuery() : origin());
  const destDisplay = () => (destOpen() ? destQuery() : destination());

  const syncSelection = (nextOrigin: string, nextDest: string) => {
    if (!nextOrigin || !nextDest) {
      props.onSelect(null);
      return;
    }
    const matches = props.rutas.filter(
      (r) => r.origen === nextOrigin && r.destino === nextDest,
    );
    if (matches.length === 1) {
      props.onSelect(matches[0]);
    } else if (matches.length > 1) {
      const keep = matches.find((r) => r.id === props.selectedRutaId);
      props.onSelect(keep ?? matches[0]);
    } else {
      props.onSelect(null);
    }
  };

  const handleSelectOrigin = (value: string) => {
    const currentDest = destination();
    const nextAnchor: AnchorSide =
      anchor() === "destination" && currentDest ? "destination" : "origin";

    setAnchor(nextAnchor);
    setOrigin(value);
    setOriginQuery(value);
    setOriginOpen(false);

    let nextDest = currentDest;
    if (
      nextDest &&
      !props.rutas.some((r) => r.origen === value && r.destino === nextDest)
    ) {
      nextDest = "";
      setDestination("");
      setDestQuery("");
      setAnchor("origin");
    }
    syncSelection(value, nextDest);
  };

  const handleSelectDest = (value: string) => {
    const currentOrigin = origin();
    const nextAnchor: AnchorSide =
      anchor() === "origin" && currentOrigin ? "origin" : "destination";

    setAnchor(nextAnchor);
    setDestination(value);
    setDestQuery(value);
    setDestOpen(false);

    let nextOrigin = currentOrigin;
    if (
      nextOrigin &&
      !props.rutas.some((r) => r.origen === nextOrigin && r.destino === value)
    ) {
      nextOrigin = "";
      setOrigin("");
      setOriginQuery("");
      setAnchor("destination");
    }
    syncSelection(nextOrigin, value);
  };

  const handleClearOrigin = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setOrigin("");
    setOriginQuery("");
    setAnchor(destination() ? "destination" : null);
    props.onSelect(null);
    originInputRef?.focus();
    setOriginOpen(true);
  };

  const handleClearDest = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setDestination("");
    setDestQuery("");
    setAnchor(origin() ? "origin" : null);
    props.onSelect(null);
    destInputRef?.focus();
    setDestOpen(true);
  };

  const handleClearAll = () => {
    setOrigin("");
    setDestination("");
    setAnchor(null);
    setOriginQuery("");
    setDestQuery("");
    props.onSelect(null);
  };

  const mapTitle = createMemo(() => {
    const route = selectedRoute();
    if (route) return `Corredor ${route.codigo}`;
    if (origin()) return `Desde ${origin()}`;
    if (destination()) return `Hacia ${destination()}`;
    return "Mapa de corredores disponibles";
  });

  const mapSubtitle = createMemo(() => {
    const route = selectedRoute();
    if (route) {
      return `${route.nodosCodigos.length} nodos · ${Math.round(route.distanciaKm)} km`;
    }
    if (origin()) {
      const count = destOptions().length;
      return count === 1
        ? "1 destino conectado, selecciona el destino"
        : `${count} destinos conectados, selecciona el destino`;
    }
    if (destination()) {
      const count = originOptions().length;
      return count === 1
        ? "1 origen conectado, selecciona el origen"
        : `${count} orígenes conectados, selecciona el origen`;
    }
    return "Elige origen o destino para filtrar las conexiones";
  });

  return (
    <div class="lc-stack-sm">
      <div class="grid">
        {/* Origen */}
        <div class="s6">
          <div class="field label prefix suffix border small-round no-margin">
            <i>trip_origin</i>
            <input
              ref={originInputRef}
              id={originInputId}
              type="text"
              placeholder=" "
              spellcheck={false}
              autocomplete="off"
              required
              class={{ active: originOpen() || Boolean(originDisplay()) }}
              value={originDisplay()}
              onFocus={() => {
                setOriginQuery(origin());
                setOriginOpen(true);
              }}
              onClick={() => setOriginOpen(true)}
              onInput={(e) => {
                const val = e.currentTarget.value;
                setOriginQuery(val);
                setOriginOpen(true);
                if (val !== origin()) {
                  setOrigin("");
                  if (!val) setAnchor(destination() ? "destination" : null);
                  props.onSelect(null);
                }
              }}
              onBlur={() => {
                setOriginOpen(false);
                setOriginQuery(origin());
              }}
            />
            <label
              for={originInputId}
              class={{ active: originOpen() || Boolean(originDisplay()) }}
            >
              Origen *
            </label>
            <Show when={origin()} fallback={<i>arrow_drop_down</i>}>
              <a
                role="button"
                class="front"
                aria-label="Limpiar origen"
                title="Limpiar origen"
                onMouseDown={handleClearOrigin}
              >
                <i>close</i>
              </a>
            </Show>

            <menu
              class={{
                "no-elevate": true,
                "small-round": true,
                active: originOpen(),
              }}
              role="listbox"
            >
              <Show when={isOriginRestricted()}>
                <li
                  style={{
                    "pointer-events": "none",
                    "padding-block": "0.35rem",
                    opacity: "0.72",
                  }}
                >
                  <span class="small-text bold">
                    Orígenes conectados con {destination()}
                  </span>
                </li>
              </Show>
              <Show
                when={originOptions().length > 0}
                fallback={
                  <li style={{ "pointer-events": "none", opacity: "0.75" }}>
                    <span class="small-text">Sin orígenes disponibles.</span>
                  </li>
                }
              >
                <For each={originOptions()}>
                  {(opt) => (
                    <li
                      role="option"
                      tabindex={0}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectOrigin(opt.name);
                      }}
                    >
                      <div class="max" style={{ "min-inline-size": "0" }}>
                        <div
                          class="bold small-text lc-truncate"
                          title={opt.name}
                        >
                          {opt.name}
                        </div>
                        <div class="small-text" style={{ opacity: "0.72" }}>
                          {isOriginRestricted()
                            ? opt.count === 1
                              ? "1 corredor directo"
                              : `${opt.count} corredores disponibles`
                            : opt.relatedCount === 1
                              ? "1 destino relacionado"
                              : `${opt.relatedCount} destinos relacionados`}
                        </div>
                      </div>
                    </li>
                  )}
                </For>
              </Show>
            </menu>
          </div>
        </div>

        {/* Destino */}
        <div class="s6">
          <div class="field label prefix suffix border small-round no-margin">
            <i>flag</i>
            <input
              ref={destInputRef}
              id={destInputId}
              type="text"
              placeholder=" "
              spellcheck={false}
              autocomplete="off"
              required
              class={{ active: destOpen() || Boolean(destDisplay()) }}
              value={destDisplay()}
              onFocus={() => {
                setDestQuery(destination());
                setDestOpen(true);
              }}
              onClick={() => setDestOpen(true)}
              onInput={(e) => {
                const val = e.currentTarget.value;
                setDestQuery(val);
                setDestOpen(true);
                if (val !== destination()) {
                  setDestination("");
                  if (!val) setAnchor(origin() ? "origin" : null);
                  props.onSelect(null);
                }
              }}
              onBlur={() => {
                setDestOpen(false);
                setDestQuery(destination());
              }}
            />
            <label
              for={destInputId}
              class={{ active: destOpen() || Boolean(destDisplay()) }}
            >
              Destino *
            </label>
            <Show when={destination()} fallback={<i>arrow_drop_down</i>}>
              <a
                role="button"
                class="front"
                aria-label="Limpiar destino"
                title="Limpiar destino"
                onMouseDown={handleClearDest}
              >
                <i>close</i>
              </a>
            </Show>

            <menu
              class={{
                "no-elevate": true,
                "small-round": true,
                active: destOpen(),
              }}
              role="listbox"
            >
              <Show when={isDestRestricted()}>
                <li
                  style={{
                    "pointer-events": "none",
                    "padding-block": "0.35rem",
                    opacity: "0.72",
                  }}
                >
                  <span class="small-text bold">
                    Destinos conectados desde {origin()}
                  </span>
                </li>
              </Show>
              <Show
                when={destOptions().length > 0}
                fallback={
                  <li style={{ "pointer-events": "none", opacity: "0.75" }}>
                    <span class="small-text">
                      Sin destinos para este origen.
                    </span>
                  </li>
                }
              >
                <For each={destOptions()}>
                  {(opt) => (
                    <li
                      role="option"
                      tabindex={0}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectDest(opt.name);
                      }}
                    >
                      <div class="max" style={{ "min-inline-size": "0" }}>
                        <div
                          class="bold small-text lc-truncate"
                          title={opt.name}
                        >
                          {opt.name}
                        </div>
                        <div class="small-text" style={{ opacity: "0.72" }}>
                          {isDestRestricted()
                            ? opt.count === 1
                              ? "1 corredor directo"
                              : `${opt.count} corredores disponibles`
                            : opt.relatedCount === 1
                              ? "1 origen relacionado"
                              : `${opt.relatedCount} orígenes relacionados`}
                        </div>
                      </div>
                    </li>
                  )}
                </For>
              </Show>
            </menu>
          </div>
        </div>
      </div>

      {/* Si hay múltiples corredores entre el mismo origen y destino */}
      <Show when={matchingRoutes().length > 1}>
        <div class="lc-stack-sm">
          <div class="small-text bold" style={{ opacity: "0.75" }}>
            Selecciona el corredor disponible
          </div>
          <For each={matchingRoutes()}>
            {(ruta) => {
              const isSelected = () => props.selectedRutaId === ruta.id;
              return (
                <article
                  class={{
                    "no-elevate": true,
                    border: true,
                    "primary-border": isSelected(),
                    "small-round": true,
                    "small-padding": true,
                    "surface-container-low": isSelected(),
                    "surface-container-lowest": !isSelected(),
                  }}
                  style={{ cursor: "pointer" }}
                  onClick={() => props.onSelect(ruta)}
                >
                  <div class="lc-between">
                    <div class="max" style={{ "min-inline-size": "0" }}>
                      <div class="bold small-text lc-truncate">
                        {ruta.nombre}
                      </div>
                      <div class="small-text" style={{ opacity: "0.75" }}>
                        {ruta.codigo} · {Math.round(ruta.distanciaKm)} km ·{" "}
                        {ruta.nodosCodigos.length} nodos · Base{" "}
                        {formatUsd(ruta.tarifaBaseUsd)}
                      </div>
                    </div>
                    <Show when={isSelected()}>
                      <StatusChip
                        size="sm"
                        label="Seleccionada"
                        toneClass="primary-container"
                      />
                    </Show>
                  </div>
                </article>
              );
            }}
          </For>
        </div>
      </Show>

      {/* Resumen del corredor con recorrido vertical limpio */}
      <Show when={selectedRoute()}>
        {(ruta) => (
          <article class="no-elevate border small-round small-padding surface-container-low">
            <div class="lc-between">
              <div
                class="lc-inline"
                style={{ "min-inline-size": "0", flex: "1 1 auto" }}
              >
                <i
                  class="primary-text"
                  style={{
                    "font-size": "var(--lc-icon-md)",
                    "flex-shrink": "0",
                  }}
                >
                  alt_route
                </i>
                <div class="max" style={{ "min-inline-size": "0" }}>
                  <div
                    class="bold small-text lc-truncate"
                    title={ruta().nombre}
                  >
                    {ruta().codigo} · {ruta().nombre}
                  </div>
                  <div class="small-text" style={{ opacity: "0.78" }}>
                    {Math.round(ruta().distanciaKm)} km ·{" "}
                    {ruta().nodosCodigos.length} nodos de control · Tarifa base{" "}
                    {formatUsd(ruta().tarifaBaseUsd)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                class="circle transparent small no-margin"
                title="Limpiar selección de ruta"
                aria-label="Limpiar selección de ruta"
                onClick={handleClearAll}
              >
                <i>close</i>
              </button>
            </div>

            <Show when={ruta().nodosCodigos.length > 0}>
              <ol class="lc-route-path" aria-label="Nodos del corredor">
                <For each={ruta().nodosCodigos}>
                  {(code, idx) => {
                    const geo = () => geoByCode().get(code);
                    const isFirst = () => idx() === 0;
                    const isLast = () =>
                      idx() === ruta().nodosCodigos.length - 1;
                    const isEndpoint = () => isFirst() || isLast();
                    const isBorder = () => geo()?.tipo === "Frontera";
                    const roleLabel = () => {
                      if (isFirst()) return "Origen";
                      if (isLast()) return "Destino";
                      return geo()?.tipo ?? "Control";
                    };
                    return (
                      <li class="lc-route-step">
                        <span
                          class={{
                            "lc-route-dot": true,
                            endpoint: isEndpoint(),
                            "border-node": !isEndpoint() && isBorder(),
                          }}
                          aria-hidden="true"
                        />
                        <span
                          class={{
                            "small-text": true,
                            bold: isEndpoint(),
                            "lc-truncate": true,
                          }}
                          title={
                            geo()
                              ? `${code} · ${geo()!.nombre} (${geo()!.ciudadPais})`
                              : code
                          }
                        >
                          {geo()?.nombre ?? code}
                        </span>
                        <span class="lc-route-step-meta">{roleLabel()}</span>
                      </li>
                    );
                  }}
                </For>
              </ol>
            </Show>
          </article>
        )}
      </Show>

      {/* Mapa siempre visible para confirmar visualmente nodos y corredor */}
      <Show when={shouldShowMap()}>
        <LogisticsLiveMap
          compact
          routePreview
          id={previewMapId}
          height={props.mapHeight ?? "190px"}
          title={mapTitle()}
          subtitle={mapSubtitle()}
          rutas={selectedRoute() ? [selectedRoute()!] : props.rutas}
          geocercas={previewGeocercas()}
          viajes={[]}
          fallbackRuta={selectedRoute()}
          highlightGeoNames={highlightGeoNames()}
        />
      </Show>
    </div>
  );
}
