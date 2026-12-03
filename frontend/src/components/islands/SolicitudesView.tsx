import { createMemo, createSignal, For, Show } from "solid-js";
import CrearSolicitudDrawer from "@components/islands/CrearSolicitudDrawer";
import EmptyState from "@components/ui/EmptyState";
import FilterToolbar, {
  type FilterOption,
} from "@components/ui/FilterToolbar";
import StatusChip from "@components/ui/StatusChip";
import type {
  ClienteResumen,
  Ruta,
  SolicitudResumen,
  SolicitudStatus,
} from "@data/types";
import { formatKg, formatUsd } from "@lib/format";
import { CLIENT_STATUS_META, SOLICITUD_STATUS_META } from "@lib/status";
import { createSolicitudDrawerStore, useState } from "@stores/index";

type FilterStatus = "Todas" | SolicitudStatus;

interface Props {
  initialSolicitudes: SolicitudResumen[];
  clientes: ClienteResumen[];
  rutas: Ruta[];
}

const FILTER_OPTIONS: FilterStatus[] = [
  "Todas",
  "Abierta",
  "Cotizada",
  "Consolidada",
  "Rechazada",
];

export default function SolicitudesView(props: Props) {
  const [solicitudes, setSolicitudes] = createSignal<SolicitudResumen[]>(
    () => props.initialSolicitudes,
  );
  const [statusFilter, setStatusFilter] = createSignal<FilterStatus>("Todas");
  const [query, setQuery] = createSignal("");
  const createDrawerOpen = useState(createSolicitudDrawerStore);

  const counts = createMemo(() => {
    const all = solicitudes();
    return {
      Todas: all.length,
      Abierta: all.filter((s) => s.estado === "Abierta").length,
      Cotizada: all.filter((s) => s.estado === "Cotizada").length,
      Consolidada: all.filter((s) => s.estado === "Consolidada").length,
      Rechazada: all.filter((s) => s.estado === "Rechazada").length,
    };
  });

  const filterItems = createMemo<FilterOption<FilterStatus>[]>(() =>
    FILTER_OPTIONS.map((status) => ({
      value: status,
      label: status,
      count: counts()[status],
    })),
  );

  const filtered = createMemo(() => {
    const activeStatus = statusFilter();
    const q = query().trim().toLowerCase();

    return solicitudes().filter((item) => {
      if (activeStatus !== "Todas" && item.estado !== activeStatus) {
        return false;
      }
      if (!q) return true;
      return (
        item.codigo.toLowerCase().includes(q) ||
        item.clienteNombre.toLowerCase().includes(q) ||
        item.rutaCodigo.toLowerCase().includes(q)
      );
    });
  });

  const handleCreated = (nueva: SolicitudResumen) => {
    setSolicitudes((prev) => [nueva, ...prev]);
  };

  return (
    <section class="lc-stack">
      <FilterToolbar
        options={filterItems()}
        activeValue={statusFilter()}
        onSelect={setStatusFilter}
        query={query()}
        onQueryChange={setQuery}
        searchPlaceholder="Buscar por código, cliente o ruta..."
        ariaLabel="Filtros por estado de solicitud"
      />

      <article
        class="no-elevate border small-round no-padding surface-container-lowest"
        style={{ overflow: "hidden" }}
      >
        <table class="lc-table">
          <colgroup>
            <col style={{ width: "13%" }} />
            <col style={{ width: "28%" }} />
            <col style={{ width: "17%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: "20%" }} />
          </colgroup>
          <thead>
            <tr>
              <th>Código</th>
              <th>Cliente / Ruta</th>
              <th>Carga (Kg / bulto)</th>
              <th>PPI</th>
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
                      icon="inbox"
                      title="No se encontraron solicitudes con los filtros actuales."
                    />
                  </td>
                </tr>
              }
            >
              <For each={filtered()}>
                {(item) => {
                  const statusMeta = SOLICITUD_STATUS_META[item.estado];
                  const clientMeta = CLIENT_STATUS_META[item.clienteEstado];
                  const routeMeta = `${item.rutaCodigo} · ${item.modalidad} · ${
                    item.tipoOperacion === "Importacion"
                      ? "Importación"
                      : "Exportación"
                  }`;
                  const loadText = `${formatKg(item.pesoKg)} kg · ${item.bultos} bultos`;
                  const ppiText =
                    item.ppiUsd !== null
                      ? formatUsd(item.ppiUsd)
                      : "Por cotizar";

                  return (
                    <tr>
                      <td>
                        <span
                          class="bold primary-text lc-truncate"
                          title={item.codigo}
                        >
                          {item.codigo}
                        </span>
                      </td>

                      <td>
                        <div
                          class="row small-space"
                          style={{ "min-inline-size": "0" }}
                        >
                          <span
                            class="bold lc-truncate"
                            title={item.clienteNombre}
                          >
                            {item.clienteNombre}
                          </span>
                          <Show when={item.clienteEstado !== "Activo"}>
                            <StatusChip
                              label={clientMeta.label}
                              toneClass={clientMeta.toneClass}
                              size="sm"
                              title={`Estado comercial del cliente: ${item.clienteEstado}`}
                            />
                          </Show>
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

                      <td>
                        <span class="bold lc-truncate" title={ppiText}>
                          {ppiText}
                        </span>
                      </td>

                      <td style={{ "white-space": "nowrap" }}>
                        <StatusChip
                          label={statusMeta.label}
                          toneClass={statusMeta.toneClass}
                        />
                      </td>

                      <td>
                        <div class="lc-actions-cell">
                          <a
                            href={`/solicitudes/${item.id}`}
                            class="button border small small-round"
                          >
                            <span>Revisar</span>
                          </a>
                          <Show when={item.estado === "Consolidada"}>
                            <a
                              href={
                                item.envioId
                                  ? `/envios/${item.envioId}`
                                  : "/envios"
                              }
                              class="button primary small small-round"
                            >
                              <span>Ver envío</span>
                            </a>
                          </Show>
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

      <CrearSolicitudDrawer
        open={createDrawerOpen()}
        onClose={() => createSolicitudDrawerStore.set(false)}
        clientes={props.clientes}
        rutas={props.rutas}
        onCreated={handleCreated}
      />
    </section>
  );
}
