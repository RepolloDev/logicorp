import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import {
  api,
  ApiError,
  type Camion,
  type Conductor,
  type EnvioResumen,
  type EstadoViaje,
  type Ruta,
  type ViajeResumen,
} from "@api/index";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import FilterToolbar, {
  type FilterOption,
} from "@components/ui/FilterToolbar";
import StatusChip from "@components/ui/StatusChip";
import CapacidadBar from "@components/viajes/CapacidadBar";
import ProgramarViajeDrawer from "@components/viajes/ProgramarViajeDrawer";
import { VIAJE_STATUS_META } from "@lib/status";
import { createViajeDrawerStore, useState } from "@stores/index";

type FilterStatus = "Todos" | EstadoViaje;

interface Props {
  initialViajes?: ViajeResumen[];
  rutas?: Ruta[];
  initialCamiones?: Camion[];
  conductores?: Conductor[];
  initialEnvios?: EnvioResumen[];
}

const FILTER_OPTIONS: FilterStatus[] = [
  "Todos",
  "Programado",
  "En Ruta",
  "Finalizado",
  "Cancelado",
];

export default function ViajesView(props: Props) {
  const createOpen = useState(createViajeDrawerStore);

  const [viajes, setViajes] = createSignal<ViajeResumen[]>(
    () => props.initialViajes ?? [],
  );
  const [rutas, setRutas] = createSignal<Ruta[]>(() => props.rutas ?? []);
  const [camiones, setCamiones] = createSignal<Camion[]>(
    () => props.initialCamiones ?? [],
  );
  const [conductores, setConductores] = createSignal<Conductor[]>(
    () => props.conductores ?? [],
  );
  const [envios, setEnvios] = createSignal<EnvioResumen[]>(
    () => props.initialEnvios ?? [],
  );
  const [loading, setLoading] = createSignal(
    () => (props.initialViajes?.length ?? 0) === 0,
  );
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [statusFilter, setStatusFilter] = createSignal<FilterStatus>("Todos");
  const [query, setQuery] = createSignal("");

  const refreshResources = async () => {
    setLoadError(null);
    try {
      const [
        nextViajes,
        nextRutas,
        nextCamiones,
        nextConductores,
        nextEnvios,
      ] = await Promise.all([
        api.viajes.listar(),
        api.catalogos.rutas.listar(),
        api.catalogos.camiones.listar(),
        api.catalogos.conductores.listar(),
        api.envios.listar(),
      ]);
      setViajes(nextViajes);
      setRutas(nextRutas);
      setCamiones(nextCamiones);
      setConductores(nextConductores);
      setEnvios(nextEnvios);
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : "No se pudieron cargar los viajes.",
      );
    } finally {
      setLoading(false);
    }
  };

  onSettled(() => {
    void refreshResources();
  });

  const counts = createMemo(() => {
    const all = viajes();
    return {
      Todos: all.length,
      Programado: all.filter((v) => v.estado === "Programado").length,
      "En Ruta": all.filter((v) => v.estado === "En Ruta").length,
      Finalizado: all.filter((v) => v.estado === "Finalizado").length,
      Cancelado: all.filter((v) => v.estado === "Cancelado").length,
    };
  });

  const filterOptions = createMemo<FilterOption<FilterStatus>[]>(() =>
    FILTER_OPTIONS.map((status) => ({
      value: status,
      label: status === "Todos" ? "Todos" : VIAJE_STATUS_META[status].label,
      count: counts()[status],
    })),
  );

  const filtered = createMemo(() => {
    const active = statusFilter();
    const q = query().trim().toLowerCase();
    return viajes().filter((v) => {
      if (active !== "Todos" && v.estado !== active) return false;
      if (!q) return true;
      return (
        v.codigo.toLowerCase().includes(q) ||
        v.ruta_codigo.toLowerCase().includes(q) ||
        v.ruta_nombre.toLowerCase().includes(q) ||
        v.camion_placa.toLowerCase().includes(q) ||
        v.conductor_nombre.toLowerCase().includes(q) ||
        v.nro_crt.toLowerCase().includes(q) ||
        v.nro_mic_dta.toLowerCase().includes(q)
      );
    });
  });

  return (
    <section
      style={{ display: "flex", "flex-direction": "column", gap: "1rem" }}
    >
      <Show when={loadError()}>
        {(msg) => <AlertBanner tone="error" message={msg()} />}
      </Show>

      {/* Filtros de estado y buscador */}
      <FilterToolbar
        options={filterOptions()}
        activeValue={statusFilter()}
        onSelect={setStatusFilter}
        query={query()}
        onQueryChange={setQuery}
        searchPlaceholder="Buscar por código, ruta, placa, conductor, CRT o MIC/DTA"
        ariaLabel="Filtros por estado de viaje"
      />

      {/* Tabla principal de viajes */}
      <article
        class="no-elevate border small-round no-padding surface-container-lowest"
        style={{ overflow: "hidden" }}
      >
        <table class="lc-table">
          <colgroup>
            <col style={{ width: "16%" }} />
            <col style={{ width: "20%" }} />
            <col style={{ width: "17%" }} />
            <col style={{ width: "21%" }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: "14%" }} />
          </colgroup>
          <thead>
            <tr>
              <th>Viaje / Ruta</th>
              <th>Camión / Conductor</th>
              <th>Documentos</th>
              <th>Carga / Capacidad</th>
              <th>Estado</th>
              <th class="center-align">Acciones</th>
            </tr>
          </thead>
          <tbody>
            <Show
              when={!loading()}
              fallback={
                <tr>
                  <td colspan={6}>
                    <div class="padding center-align small-text">
                      Cargando viajes...
                    </div>
                  </td>
                </tr>
              }
            >
              <Show
                when={filtered().length > 0}
                fallback={
                  <tr>
                    <td colspan={6}>
                      <EmptyState
                        compact
                        icon="route"
                        title="No se encontraron viajes con los filtros actuales."
                      />
                    </td>
                  </tr>
                }
              >
                <For each={filtered()}>
                  {(item) => {
                    const statusMeta = VIAJE_STATUS_META[item.estado];
                    const enviosLabel =
                      item.cantidad_envios === 1
                        ? "1 envío"
                        : `${item.cantidad_envios} envíos`;

                    return (
                      <tr>
                        <td>
                          <div
                            style={{
                              display: "flex",
                              "align-items": "center",
                              gap: "0.4rem",
                              "min-inline-size": "0",
                            }}
                          >
                            <span
                              class="bold primary-text lc-truncate"
                              title={item.codigo}
                            >
                              {item.codigo}
                            </span>
                            <StatusChip
                              label={item.modalidad}
                              toneClass="secondary-container"
                              size="sm"
                            />
                          </div>
                          <div
                            class="small-text lc-truncate"
                            style={{
                              opacity: "0.75",
                              "margin-block-start": "0.15rem",
                            }}
                            title={`${item.ruta_codigo} · ${item.ruta_nombre}`}
                          >
                            {item.ruta_codigo}
                          </div>
                        </td>

                        <td>
                          <div
                            class="bold lc-truncate"
                            title={item.camion_placa}
                          >
                            {item.camion_placa}
                          </div>
                          <div
                            class="small-text lc-truncate"
                            style={{
                              opacity: "0.75",
                              "margin-block-start": "0.15rem",
                            }}
                            title={item.conductor_nombre}
                          >
                            {item.conductor_nombre}
                          </div>
                        </td>

                        <td>
                          <div
                            class="small-text bold lc-truncate"
                            title={`CRT: ${item.nro_crt}`}
                          >
                            {item.nro_crt}
                          </div>
                          <div
                            class="small-text lc-truncate"
                            style={{
                              opacity: "0.75",
                              "margin-block-start": "0.15rem",
                            }}
                            title={`MIC/DTA: ${item.nro_mic_dta}`}
                          >
                            {item.nro_mic_dta}
                          </div>
                        </td>

                        <td>
                          <CapacidadBar
                            cargaKg={item.carga_kg}
                            capacidadKg={item.capacidad_kg}
                            compact
                          />
                          <div
                            class="small-text"
                            style={{
                              opacity: "0.75",
                              "margin-block-start": "0.15rem",
                            }}
                          >
                            {enviosLabel}
                          </div>
                        </td>

                        <td style={{ "white-space": "nowrap" }}>
                          <StatusChip
                            label={statusMeta.label}
                            toneClass={statusMeta.toneClass}
                            size="sm"
                          />
                        </td>

                        <td>
                          <div class="lc-actions-cell">
                            <a
                              href={`/viajes/${item.id_viaje}`}
                              class="button border small small-round"
                            >
                              <span>Ver detalle</span>
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  }}
                </For>
              </Show>
            </Show>
          </tbody>
        </table>
      </article>

      {/* Drawer Programar Viaje */}
      <ProgramarViajeDrawer
        open={createOpen()}
        onClose={() => createViajeDrawerStore.set(false)}
        rutas={rutas()}
        camiones={camiones()}
        conductores={conductores()}
        envios={envios()}
        onCreated={() => void refreshResources()}
      />
    </section>
  );
}
