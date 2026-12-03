import { createMemo, createSignal, For, Show } from "solid-js";
import CrearEnvioDirectoDrawer from "@components/islands/CrearEnvioDirectoDrawer";
import EmptyState from "@components/ui/EmptyState";
import FilterToolbar, {
  type FilterOption,
} from "@components/ui/FilterToolbar";
import StatusChip from "@components/ui/StatusChip";
import type {
  ClienteResumen,
  EnvioResumen,
  EnvioStatus,
  Ruta,
} from "@data/types";
import { formatKg } from "@lib/format";
import {
  ENVIO_STATUS_META,
  ENVIO_STATUS_ORDER,
  getCanalMeta,
} from "@lib/status";
import { createEnvioDrawerStore, useState } from "@stores/index";

type StatusFilter = "Todos" | EnvioStatus;
type CanalFilter =
  | "Todos"
  | "Pendiente"
  | "Verde"
  | "Amarillo"
  | "Rojo"
  | "SinTramite";

interface Props {
  initialEnvios: EnvioResumen[];
  clientes: ClienteResumen[];
  rutas: Ruta[];
}

const QUICK_STATUSES: { value: StatusFilter; label: string }[] = [
  { value: "Todos", label: "Todos" },
  { value: "Registrado", label: "Registrados" },
  { value: "EnTransito", label: "En tránsito" },
  { value: "RetenidoAduana", label: "Retenidos" },
  { value: "EnAlmacen", label: "En almacén" },
  { value: "EntregadoPOD", label: "Entregados" },
];

export default function EnviosView(props: Props) {
  const [envios, setEnvios] = createSignal<EnvioResumen[]>(
    () => props.initialEnvios,
  );
  const [statusFilter, setStatusFilter] = createSignal<StatusFilter>("Todos");
  const [canalFilter, setCanalFilter] = createSignal<CanalFilter>("Todos");
  const [query, setQuery] = createSignal("");
  const drawerOpen = useState(createEnvioDrawerStore);

  const countByStatus = createMemo(() => {
    const map: Record<string, number> = { Todos: envios().length };
    for (const status of ENVIO_STATUS_ORDER) map[status] = 0;
    for (const item of envios()) {
      map[item.estado] = (map[item.estado] ?? 0) + 1;
    }
    return map;
  });

  const quickOptions = createMemo<FilterOption<StatusFilter>[]>(() =>
    QUICK_STATUSES.map((opt) => ({
      value: opt.value,
      label: opt.label,
      count: countByStatus()[opt.value] ?? 0,
    })),
  );

  const filtered = createMemo(() => {
    const activeStatus = statusFilter();
    const activeCanal = canalFilter();
    const q = query().trim().toLowerCase();

    return envios().filter((item) => {
      if (activeStatus !== "Todos" && item.estado !== activeStatus) {
        return false;
      }
      if (activeCanal !== "Todos") {
        if (activeCanal === "SinTramite" && item.canalAduana !== null) {
          return false;
        }
        if (activeCanal !== "SinTramite" && item.canalAduana !== activeCanal) {
          return false;
        }
      }
      if (!q) return true;
      return (
        item.codigo.toLowerCase().includes(q) ||
        item.clienteNombre.toLowerCase().includes(q) ||
        item.rutaCodigo.toLowerCase().includes(q) ||
        (item.viajeCodigo?.toLowerCase().includes(q) ?? false)
      );
    });
  });

  const hasActiveFilters = createMemo(
    () =>
      statusFilter() !== "Todos" ||
      canalFilter() !== "Todos" ||
      query().trim().length > 0,
  );

  const resetFilters = () => {
    setStatusFilter("Todos");
    setCanalFilter("Todos");
    setQuery("");
  };

  const handleCreated = (nuevo: EnvioResumen) => {
    setEnvios((prev) => [nuevo, ...prev]);
  };

  return (
    <section class="lc-stack">
      <FilterToolbar
        options={quickOptions()}
        activeValue={statusFilter()}
        onSelect={(val) => {
          if (val === "Todos") {
            resetFilters();
          } else {
            setStatusFilter(val);
          }
        }}
        query={query()}
        onQueryChange={setQuery}
        searchPlaceholder="Buscar código, cliente, ruta o viaje..."
        ariaLabel="Accesos rápidos por estado de envío"
        extra={
          <>
            <div
              class="field label suffix border small small-round no-margin"
              style={{ "inline-size": "13rem" }}
            >
              <select
                id="envios-filtro-estado"
                value={statusFilter()}
                onChange={(e) =>
                  setStatusFilter(e.currentTarget.value as StatusFilter)
                }
              >
                <option value="Todos">Todos ({countByStatus().Todos})</option>
                <For each={ENVIO_STATUS_ORDER}>
                  {(status) => (
                    <option value={status}>
                      {ENVIO_STATUS_META[status].label} ({countByStatus()[status]})
                    </option>
                  )}
                </For>
              </select>
              <label for="envios-filtro-estado" class="active">
                Estado
              </label>
              <i>arrow_drop_down</i>
            </div>

            <div
              class="field label suffix border small small-round no-margin"
              style={{ "inline-size": "11.5rem" }}
            >
              <select
                id="envios-filtro-canal"
                value={canalFilter()}
                onChange={(e) =>
                  setCanalFilter(e.currentTarget.value as CanalFilter)
                }
              >
                <option value="Todos">Todos</option>
                <option value="Pendiente">Pendiente</option>
                <option value="Verde">Verde</option>
                <option value="Amarillo">Amarillo</option>
                <option value="Rojo">Rojo</option>
                <option value="SinTramite">Sin trámite</option>
              </select>
              <label for="envios-filtro-canal" class="active">
                Canal aduana
              </label>
              <i>arrow_drop_down</i>
            </div>
          </>
        }
      />

      <article
        class="no-elevate border small-round no-padding surface-container-lowest"
        style={{ overflow: "hidden" }}
      >
        <table class="lc-table">
          <colgroup>
            <col style={{ width: "15%" }} />
            <col style={{ width: "26%" }} />
            <col style={{ width: "15%" }} />
            <col style={{ width: "17%" }} />
            <col style={{ width: "13%" }} />
            <col style={{ width: "14%" }} />
          </colgroup>
          <thead>
            <tr>
              <th>Código</th>
              <th>Cliente / Ruta</th>
              <th>Carga</th>
              <th>Estado</th>
              <th>Canal aduana</th>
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
                      icon="local_shipping"
                      title="No se encontraron envíos con los filtros actuales."
                      action={
                        <Show when={hasActiveFilters()}>
                          <button
                            type="button"
                            class="border small small-round"
                            onClick={resetFilters}
                          >
                            <span>Limpiar filtros</span>
                          </button>
                        </Show>
                      }
                    />
                  </td>
                </tr>
              }
            >
              <For each={filtered()}>
                {(item) => {
                  const statusMeta = ENVIO_STATUS_META[item.estado];
                  const canalMeta = getCanalMeta(item.canalAduana);
                  const opLabel =
                    item.tipoOperacion === "Importacion"
                      ? "Importación"
                      : "Exportación";
                  const routeMeta = `${item.rutaCodigo} · ${item.modalidad} · ${opLabel}`;
                  const loadText = `${formatKg(item.pesoKg)} kg · ${item.bultos} bultos`;

                  return (
                    <tr>
                      <td>
                        <div
                          class="bold primary-text lc-truncate"
                          title={item.codigo}
                        >
                          {item.codigo}
                        </div>
                        <div
                          class="small-text lc-truncate"
                          style={{
                            opacity: "0.72",
                            "margin-block-start": "0.15rem",
                          }}
                          title={
                            item.viajeCodigo
                              ? `Viaje asignado: ${item.viajeCodigo}`
                              : "Sin viaje asignado"
                          }
                        >
                          {item.viajeCodigo
                            ? `Viaje ${item.viajeCodigo}`
                            : "Sin viaje"}
                        </div>
                      </td>

                      <td>
                        <div
                          class="bold lc-truncate"
                          title={item.clienteNombre}
                        >
                          {item.clienteNombre}
                        </div>
                        <div
                          class="small-text lc-truncate"
                          style={{
                            opacity: "0.75",
                            "margin-block-start": "0.15rem",
                          }}
                          title={routeMeta}
                        >
                          {routeMeta}
                        </div>
                      </td>

                      <td>
                        <span class="lc-truncate" title={loadText}>
                          {loadText}
                        </span>
                      </td>

                      <td style={{ "white-space": "nowrap" }}>
                        <StatusChip
                          label={statusMeta.label}
                          toneClass={statusMeta.toneClass}
                        />
                      </td>

                      <td style={{ "white-space": "nowrap" }}>
                        <StatusChip
                          label={canalMeta.label}
                          toneClass={canalMeta.toneClass}
                          icon={canalMeta.icon}
                        />
                      </td>

                      <td>
                        <div class="lc-actions-cell">
                          <a
                            href={`/envios/${item.id}`}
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

      <CrearEnvioDirectoDrawer
        open={drawerOpen()}
        onClose={() => createEnvioDrawerStore.set(false)}
        clientes={props.clientes}
        rutas={props.rutas}
        onCreated={handleCreated}
      />
    </section>
  );
}
