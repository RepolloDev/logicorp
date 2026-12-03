import { createMemo, createSignal, For, Show } from "solid-js";
import ProgramarViajeDrawer from "@components/islands/ProgramarViajeDrawer";
import EmptyState from "@components/ui/EmptyState";
import FilterToolbar, {
  type FilterOption,
} from "@components/ui/FilterToolbar";
import StatusChip from "@components/ui/StatusChip";
import CapacidadBar from "@components/viajes/CapacidadBar";
import { dataMiddleware } from "@data/index";
import type {
  CamionResumen,
  ConductorResumen,
  EnvioResumen,
  Ruta,
  ViajeResumen,
  ViajeStatus,
} from "@data/types";
import { VIAJE_STATUS_META } from "@lib/status";
import { createViajeDrawerStore, useState } from "@stores/index";

type FilterStatus = "Todos" | ViajeStatus;

interface Props {
  initialViajes: ViajeResumen[];
  rutas: Ruta[];
  initialCamiones: CamionResumen[];
  conductores: ConductorResumen[];
  initialEnvios: EnvioResumen[];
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
    () => props.initialViajes,
  );
  const [camiones, setCamiones] = createSignal<CamionResumen[]>(
    () => props.initialCamiones,
  );
  const [envios, setEnvios] = createSignal<EnvioResumen[]>(
    () => props.initialEnvios,
  );
  const [statusFilter, setStatusFilter] = createSignal<FilterStatus>("Todos");
  const [query, setQuery] = createSignal("");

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
        v.rutaCodigo.toLowerCase().includes(q) ||
        v.rutaNombre.toLowerCase().includes(q) ||
        v.camionPlaca.toLowerCase().includes(q) ||
        v.conductorNombre.toLowerCase().includes(q) ||
        v.nroCrt.toLowerCase().includes(q) ||
        v.nroMicDta.toLowerCase().includes(q)
      );
    });
  });

  const refreshResources = async () => {
    const [nextViajes, nextCamiones, nextEnvios] = await Promise.all([
      dataMiddleware.viajes.list(),
      dataMiddleware.catalogos.camiones(),
      dataMiddleware.envios.list(),
    ]);
    setViajes(nextViajes);
    setCamiones(nextCamiones);
    setEnvios(nextEnvios);
  };

  return (
    <section
      style={{ display: "flex", "flex-direction": "column", gap: "1rem" }}
    >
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
                    item.cantidadEnvios === 1
                      ? "1 envío"
                      : `${item.cantidadEnvios} envíos`;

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
                          title={`${item.rutaCodigo} · ${item.rutaNombre}`}
                        >
                          {item.rutaCodigo}
                        </div>
                      </td>

                      <td>
                        <div class="bold lc-truncate" title={item.camionPlaca}>
                          {item.camionPlaca}
                        </div>
                        <div
                          class="small-text lc-truncate"
                          style={{
                            opacity: "0.75",
                            "margin-block-start": "0.15rem",
                          }}
                          title={item.conductorNombre}
                        >
                          {item.conductorNombre}
                        </div>
                      </td>

                      <td>
                        <div
                          class="small-text bold lc-truncate"
                          title={`CRT: ${item.nroCrt}`}
                        >
                          {item.nroCrt}
                        </div>
                        <div
                          class="small-text lc-truncate"
                          style={{
                            opacity: "0.75",
                            "margin-block-start": "0.15rem",
                          }}
                          title={`MIC/DTA: ${item.nroMicDta}`}
                        >
                          {item.nroMicDta}
                        </div>
                      </td>

                      <td>
                        <CapacidadBar
                          cargaKg={item.cargaKg}
                          capacidadKg={item.capacidadKg}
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
                            href={`/viajes/${item.id}`}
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
          </tbody>
        </table>
      </article>

      {/* Drawer Programar Viaje */}
      <ProgramarViajeDrawer
        open={createOpen()}
        onClose={() => createViajeDrawerStore.set(false)}
        rutas={props.rutas}
        camiones={camiones()}
        conductores={props.conductores}
        envios={envios()}
        onCreated={() => void refreshResources()}
      />
    </section>
  );
}
