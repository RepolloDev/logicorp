import {
  createMemo,
  createSignal,
  For,
  Match,
  onSettled,
  Show,
  Switch,
} from "solid-js";
import GeocercaFormEditor from "@components/catalogos/GeocercaFormEditor";
import RutaCorredorEditor from "@components/catalogos/RutaCorredorEditor";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import KpiStrip, { type KpiItem } from "@components/ui/KpiStrip";
import RightDrawer from "@components/ui/RightDrawer";
import StatusChip from "@components/ui/StatusChip";
import {
  ApiError,
  api,
  type Geocerca,
  type GeocercaPayload,
  type Ruta,
  type RutaPayload,
  type TipoZonaGeocerca,
} from "@api/index";
import { formatUsd } from "@lib/format";
import { TIPO_ZONA_META } from "@lib/status";
import { catalogDrawerStore, notify, useState } from "@stores/index";

interface Props {
  initialRutas?: Ruta[];
  initialGeocercas?: Geocerca[];
}

type ActiveTab = "rutas" | "geocercas";
const TIPO_ZONA_OPTIONS: TipoZonaGeocerca[] = [
  "Puerto",
  "Frontera",
  "Almacen",
  "Control",
];

export default function RutasGeocercasView(props: Props) {
  const activeDrawer = useState(catalogDrawerStore);
  const [tab, setTab] = createSignal<ActiveTab>("rutas");
  const [rutas, setRutas] = createSignal<Ruta[]>(() => props.initialRutas ?? []);
  const [geocercas, setGeocercas] = createSignal<Geocerca[]>(
    () => props.initialGeocercas ?? [],
  );
  const [loading, setLoading] = createSignal(
    () =>
      (props.initialRutas?.length ?? 0) === 0 &&
      (props.initialGeocercas?.length ?? 0) === 0,
  );
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [query, setQuery] = createSignal("");
  const [tipoGeoFilter, setTipoGeoFilter] = createSignal<
    "Todas" | TipoZonaGeocerca
  >("Todas");

  onSettled(() => {
    void (async () => {
      setLoadError(null);
      try {
        const [nextRutas, nextGeocercas] = await Promise.all([
          api.catalogos.rutas.listar(),
          api.catalogos.geocercas.listar(),
        ]);
        setRutas(nextRutas);
        setGeocercas(nextGeocercas);
      } catch (err) {
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "No se pudieron cargar las rutas y geocercas.",
        );
      } finally {
        setLoading(false);
      }
    })();
  });

  const [rutaError, setRutaError] = createSignal<string | null>(null);
  const [rutaSaving, setRutaSaving] = createSignal(false);

  const [geoError, setGeoError] = createSignal<string | null>(null);
  const [geoSaving, setGeoSaving] = createSignal(false);

  const kpiItems = createMemo<KpiItem[]>(() => [
    {
      label: "Corredores internacionales",
      value: rutas().length,
      valueClass: "primary-text",
    },
    {
      label: "Geocercas activas",
      value: geocercas().length,
    },
    {
      label: "Puertos y fronteras",
      value: geocercas().filter(
        (g) => g.tipo_zona === "Puerto" || g.tipo_zona === "Frontera",
      ).length,
    },
  ]);

  const filteredRutas = createMemo(() => {
    const q = query().trim().toLowerCase();
    return rutas().filter((r) => {
      if (!q) return true;
      return `${r.codigo} ${r.nombre} ${r.origen} ${r.destino}`
        .toLowerCase()
        .includes(q);
    });
  });

  const filteredGeocercas = createMemo(() => {
    const q = query().trim().toLowerCase();
    const tf = tipoGeoFilter();
    return geocercas().filter((g) => {
      if (tf !== "Todas" && g.tipo_zona !== tf) return false;
      if (!q) return true;
      return `${g.codigo} ${g.nombre_zona} ${g.ciudad_pais} ${g.tipo_zona}`
        .toLowerCase()
        .includes(q);
    });
  });

  const closeRutaDrawer = () => {
    catalogDrawerStore.set(null);
    setRutaError(null);
  };

  const closeGeoDrawer = () => {
    catalogDrawerStore.set(null);
    setGeoError(null);
  };

  const handleCreateRuta = async (payload: RutaPayload) => {
    setRutaError(null);
    setRutaSaving(true);
    try {
      const created = await api.catalogos.rutas.crear(payload);
      setRutas((prev) => [created, ...prev]);
      closeRutaDrawer();
      setTab("rutas");
      notify(`Corredor ${created.codigo} creado.`, "primary");
    } catch (err) {
      setRutaError(
        err instanceof ApiError
          ? err.message
          : "No se pudo crear la ruta.",
      );
    } finally {
      setRutaSaving(false);
    }
  };

  const handleCreateGeo = async (payload: GeocercaPayload) => {
    setGeoError(null);
    setGeoSaving(true);
    try {
      const created = await api.catalogos.geocercas.crear(payload);
      setGeocercas((prev) => [created, ...prev]);
      closeGeoDrawer();
      setTab("geocercas");
      notify(`Geocerca ${created.codigo} creada.`, "primary");
    } catch (err) {
      setGeoError(
        err instanceof ApiError
          ? err.message
          : "No se pudo crear la geocerca.",
      );
    } finally {
      setGeoSaving(false);
    }
  };

  return (
    <div class="lc-stack">
      <Show when={loadError()}>
        {(err) => <AlertBanner tone="error" message={err()} />}
      </Show>

      <KpiStrip columns={3} items={kpiItems()} />

      {/* Pestañas + buscador */}
      <article class="no-elevate border small-round no-padding surface-container-lowest">
        <div
          style={{
            display: "flex",
            "align-items": "center",
            "justify-content": "space-between",
            gap: "0.75rem",
            "flex-wrap": "wrap",
            "padding-inline": "0.5rem 1rem",
          }}
        >
          <div class="tabs left-align" role="tablist">
            <a
              role="tab"
              class={{ active: tab() === "rutas" }}
              aria-selected={tab() === "rutas" ? "true" : "false"}
              onClick={() => setTab("rutas")}
            >
              <i>route</i>
              <span>Corredores / Rutas ({rutas().length})</span>
            </a>
            <a
              role="tab"
              class={{ active: tab() === "geocercas" }}
              aria-selected={tab() === "geocercas" ? "true" : "false"}
              onClick={() => setTab("geocercas")}
            >
              <i>radar</i>
              <span>Geocercas ({geocercas().length})</span>
            </a>
          </div>

          <div
            class="field prefix border small small-round no-margin"
            style={{
              flex: "0 1 24rem",
              "inline-size": "min(24rem, 100%)",
              "min-inline-size": "min(100%, 18rem)",
              "margin-block": "0.45rem",
            }}
          >
            <i>search</i>
            <input
              type="search"
              placeholder={
                tab() === "rutas"
                  ? "Buscar código, origen o destino..."
                  : "Buscar código, nombre o ciudad..."
              }
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
            />
          </div>
        </div>
      </article>

      <Switch>
        <Match when={tab() === "rutas"}>
          <article class="no-elevate border small-round no-padding surface-container-lowest">
            <Show
              when={!loading() && filteredRutas().length > 0}
              fallback={
                <EmptyState
                  icon="route"
                  title={
                    loading()
                      ? "Cargando rutas..."
                      : "No hay rutas registradas con ese filtro"
                  }
                  description={
                    loading()
                      ? "Obteniendo corredores internacionales desde el servidor."
                      : "Ajusta la búsqueda o registra un nuevo corredor internacional."
                  }
                />
              }
            >
              <table class="lc-table">
                <thead>
                  <tr>
                    <th style={{ width: "13%" }}>Código</th>
                    <th style={{ width: "39%" }}>
                      Corredor (Origen → Destino)
                    </th>
                    <th style={{ width: "11%" }}>Distancia</th>
                    <th style={{ width: "13%" }}>Tarifa base</th>
                    <th style={{ width: "10%" }}>Nodos</th>
                    <th style={{ width: "14%", "text-align": "right" }}>
                      Acción
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <For each={filteredRutas()}>
                    {(ruta) => (
                      <tr>
                        <td class="bold">{ruta.codigo}</td>
                        <td>
                          <div class="bold">{ruta.nombre}</div>
                          <div class="small-text" style={{ opacity: "0.72" }}>
                            {ruta.origen} → {ruta.destino}
                          </div>
                        </td>
                        <td>{Math.round(ruta.distancia_km)} km</td>
                        <td class="bold primary-text">
                          {formatUsd(ruta.tarifa_base_usd)}
                        </td>
                        <td>
                          <StatusChip
                            size="sm"
                            label={`${ruta.nodos_codigos.length} nodos`}
                            toneClass="surface-container-highest"
                          />
                        </td>
                        <td style={{ "text-align": "right" }}>
                          <a
                            href={`/catalogos/rutas/${ruta.id_ruta}`}
                            class="button border small small-round"
                            style={{ margin: "0" }}
                          >
                            <i>visibility</i>
                            <span>Ver detalle</span>
                          </a>
                        </td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </Show>
          </article>
        </Match>

        <Match when={tab() === "geocercas"}>
          <nav class="wrap small-space" aria-label="Filtrar geocercas por tipo">
            <For each={["Todas", ...TIPO_ZONA_OPTIONS] as const}>
              {(tipo) => {
                const isActive = () => tipoGeoFilter() === tipo;
                return (
                  <button
                    type="button"
                    class={{
                      chip: true,
                      small: true,
                      "small-round": true,
                      "no-margin": true,
                      fill: isActive(),
                      active: isActive(),
                      border: !isActive(),
                    }}
                    aria-pressed={isActive() ? "true" : "false"}
                    onClick={() => setTipoGeoFilter(tipo)}
                  >
                    <span>{tipo}</span>
                  </button>
                );
              }}
            </For>
          </nav>

          <article class="no-elevate border small-round no-padding surface-container-lowest">
            <Show
              when={!loading() && filteredGeocercas().length > 0}
              fallback={
                <EmptyState
                  icon="radar"
                  title={
                    loading()
                      ? "Cargando geocercas..."
                      : "No hay geocercas con ese criterio"
                  }
                  description={
                    loading()
                      ? "Obteniendo zonas geográficas desde el servidor."
                      : "Cambia el filtro de zona o registra una nueva geocerca."
                  }
                />
              }
            >
              <table class="lc-table">
                <thead>
                  <tr>
                    <th style={{ width: "13%" }}>Código</th>
                    <th style={{ width: "33%" }}>Nombre y ubicación</th>
                    <th style={{ width: "12%" }}>Tipo</th>
                    <th style={{ width: "17%" }}>Coordenadas</th>
                    <th style={{ width: "11%" }}>Radio</th>
                    <th style={{ width: "14%", "text-align": "right" }}>
                      Acción
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <For each={filteredGeocercas()}>
                    {(geo) => (
                      <tr>
                        <td class="bold">{geo.codigo}</td>
                        <td>
                          <div class="bold">{geo.nombre_zona}</div>
                          <div class="small-text" style={{ opacity: "0.72" }}>
                            {geo.ciudad_pais}
                          </div>
                        </td>
                        <td>
                          <StatusChip {...TIPO_ZONA_META[geo.tipo_zona]} />
                        </td>
                        <td class="small-text">
                          {geo.latitud_centro.toFixed(4)},{" "}
                          {geo.longitud_centro.toFixed(4)}
                        </td>
                        <td>{geo.radio_metros.toLocaleString("en-US")} m</td>
                        <td style={{ "text-align": "right" }}>
                          <a
                            href={`/catalogos/geocercas/${geo.id_geocerca}`}
                            class="button border small small-round"
                            style={{ margin: "0" }}
                          >
                            <i>visibility</i>
                            <span>Ver detalle</span>
                          </a>
                        </td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </Show>
          </article>
        </Match>
      </Switch>

      {/* Drawer: Nueva Ruta con mapa interactivo y cards de nodos */}
      <RightDrawer
        open={activeDrawer() === "ruta"}
        onClose={closeRutaDrawer}
        title="Nueva ruta / corredor"
        subtitle="Selecciona los nodos en el mapa o en las tarjetas para trazar el recorrido y calcular distancia"
        width="min(820px, 92vw)"
        footer={
          <>
            <button
              type="button"
              class="border small-round"
              disabled={rutaSaving()}
              onClick={closeRutaDrawer}
            >
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              form="form-nueva-ruta"
              class="primary small-round"
              disabled={rutaSaving()}
            >
              <i>save</i>
              <span>{rutaSaving() ? "Guardando..." : "Guardar ruta"}</span>
            </button>
          </>
        }
      >
        <Show when={activeDrawer() === "ruta"}>
          <RutaCorredorEditor
            formId="form-nueva-ruta"
            mapId="drawer-nueva-ruta-map"
            mapHeight="300px"
            geocercas={geocercas()}
            error={rutaError()}
            saving={rutaSaving()}
            onSubmit={handleCreateRuta}
          />
        </Show>
      </RightDrawer>

      {/* Drawer: Nueva Geocerca con vista previa de punto GPS en vivo */}
      <RightDrawer
        open={activeDrawer() === "geocerca"}
        onClose={closeGeoDrawer}
        title="Nueva geocerca"
        subtitle="Define un perímetro geográfico y verifica el punto GPS en el mapa"
        width="min(620px, 92vw)"
        footer={
          <>
            <button
              type="button"
              class="border small-round"
              disabled={geoSaving()}
              onClick={closeGeoDrawer}
            >
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              form="form-nueva-geocerca"
              class="primary small-round"
              disabled={geoSaving()}
            >
              <i>save</i>
              <span>{geoSaving() ? "Guardando..." : "Guardar geocerca"}</span>
            </button>
          </>
        }
      >
        <Show when={activeDrawer() === "geocerca"}>
          <GeocercaFormEditor
            formId="form-nueva-geocerca"
            mapId="drawer-nueva-geocerca-map"
            mapHeight="260px"
            defaultShowMap={false}
            error={geoError()}
            saving={geoSaving()}
            onSubmit={handleCreateGeo}
          />
        </Show>
      </RightDrawer>
    </div>
  );
}
