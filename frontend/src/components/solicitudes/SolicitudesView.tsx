import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import {
  api,
  ApiError,
  type Cliente,
  type EstadoSolicitud,
  type Ruta,
  type Solicitud,
} from "@api/index";
import CrearSolicitudDrawer from "@components/solicitudes/CrearSolicitudDrawer";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import FilterToolbar, {
  type FilterOption,
} from "@components/ui/FilterToolbar";
import StatusChip from "@components/ui/StatusChip";
import { formatKg, formatUsd } from "@lib/format";
import { CLIENT_STATUS_META, SOLICITUD_STATUS_META } from "@lib/status";
import { createSolicitudDrawerStore, useState } from "@stores/index";

type FilterStatus = "Todas" | EstadoSolicitud;

interface Props {
  initialSolicitudes?: Solicitud[];
  clientes?: Cliente[];
  rutas?: Ruta[];
}

const FILTER_OPTIONS: FilterStatus[] = [
  "Todas",
  "Abierta",
  "Cotizada",
  "Consolidada",
  "Rechazada",
];

export default function SolicitudesView(props: Props) {
  const [solicitudes, setSolicitudes] = createSignal<Solicitud[]>(
    props.initialSolicitudes ?? [],
  );
  const [clientes, setClientes] = createSignal<Cliente[]>(props.clientes ?? []);
  const [rutas, setRutas] = createSignal<Ruta[]>(props.rutas ?? []);
  const [loading, setLoading] = createSignal(!props.initialSolicitudes);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [statusFilter, setStatusFilter] = createSignal<FilterStatus>("Todas");
  const [query, setQuery] = createSignal("");
  const createDrawerOpen = useState(createSolicitudDrawerStore);

  onSettled(() => {
    void (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [solList, cliList, rutaList] = await Promise.all([
          api.solicitudes.listar(),
          api.catalogos.clientes.listar().catch(() => [] as Cliente[]),
          api.catalogos.rutas.listar().catch(() => [] as Ruta[]),
        ]);
        setSolicitudes(solList);
        setClientes(cliList);
        setRutas(rutaList);
      } catch (err) {
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "No se pudieron cargar las solicitudes comerciales.",
        );
      } finally {
        setLoading(false);
      }
    })();
  });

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
        item.cliente_nombre.toLowerCase().includes(q) ||
        item.ruta_codigo.toLowerCase().includes(q)
      );
    });
  });

  const handleCreated = (nueva: Solicitud) => {
    setSolicitudes((prev) => [nueva, ...prev]);
  };

  return (
    <section class="lc-stack">
      <Show when={loadError()}>
        {(msg) => <AlertBanner tone="error" message={msg()} />}
      </Show>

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
              when={!loading() && filtered().length > 0}
              fallback={
                <tr>
                  <td colspan={6}>
                    <EmptyState
                      compact
                      icon={loading() ? "hourglass_top" : "inbox"}
                      title={
                        loading()
                          ? "Cargando solicitudes..."
                          : "No se encontraron solicitudes con los filtros actuales."
                      }
                    />
                  </td>
                </tr>
              }
            >
              <For each={filtered()}>
                {(item) => {
                  const statusMeta = SOLICITUD_STATUS_META[item.estado];
                  const clientMeta = CLIENT_STATUS_META[item.cliente_estado];
                  const routeMeta = `${item.ruta_codigo} · ${item.modalidad} · ${
                    item.tipo_operacion === "Importacion"
                      ? "Importación"
                      : "Exportación"
                  }`;
                  const loadText = `${formatKg(item.peso_kg)} kg · ${item.cantidad_bultos} bultos`;
                  const ppiText =
                    item.ppi_usd !== null
                      ? formatUsd(item.ppi_usd)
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
                            title={item.cliente_nombre}
                          >
                            {item.cliente_nombre}
                          </span>
                          <Show when={item.cliente_estado !== "Activo"}>
                            <StatusChip
                              label={clientMeta.label}
                              toneClass={clientMeta.toneClass}
                              size="sm"
                              title={`Estado comercial del cliente: ${item.cliente_estado}`}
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
                            href={`/solicitudes/${item.id_solicitud}`}
                            class="button border small small-round"
                          >
                            <span>Revisar</span>
                          </a>
                          <Show when={item.estado === "Consolidada"}>
                            <a
                              href={
                                item.id_envio
                                  ? `/envios/${item.id_envio}`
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
        clientes={clientes()}
        rutas={rutas()}
        onCreated={handleCreated}
      />
    </section>
  );
}
