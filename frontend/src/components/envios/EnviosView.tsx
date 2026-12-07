import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import {
  api,
  ApiError,
  type Cliente,
  type EnvioExpediente,
  type EnvioResumen,
  type EstadoEnvio,
  type Ruta,
} from "@api/index";
import CrearEnvioDirectoDrawer from "@components/envios/CrearEnvioDirectoDrawer";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import FilterToolbar, {
  type FilterOption,
} from "@components/ui/FilterToolbar";
import StatusChip from "@components/ui/StatusChip";
import { formatKg } from "@lib/format";
import {
  ENVIO_STATUS_META,
  ENVIO_STATUS_ORDER,
  getCanalMeta,
} from "@lib/status";
import { createEnvioDrawerStore, useState } from "@stores/index";

type StatusFilter = "Todos" | EstadoEnvio;
type CanalFilter =
  | "Todos"
  | "Pendiente"
  | "Verde"
  | "Amarillo"
  | "Rojo"
  | "SinTramite";

interface Props {
  initialEnvios?: EnvioResumen[];
  clientes?: Cliente[];
  rutas?: Ruta[];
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
    props.initialEnvios ?? [],
  );
  const [clientes, setClientes] = createSignal<Cliente[]>(props.clientes ?? []);
  const [rutas, setRutas] = createSignal<Ruta[]>(props.rutas ?? []);
  const [loading, setLoading] = createSignal(!props.initialEnvios);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [statusFilter, setStatusFilter] = createSignal<StatusFilter>("Todos");
  const [canalFilter, setCanalFilter] = createSignal<CanalFilter>("Todos");
  const [query, setQuery] = createSignal("");
  const drawerOpen = useState(createEnvioDrawerStore);

  onSettled(() => {
    void (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [enviosList, cliList, rutaList] = await Promise.all([
          api.envios.listar(),
          api.catalogos.clientes.listar().catch(() => [] as Cliente[]),
          api.catalogos.rutas.listar().catch(() => [] as Ruta[]),
        ]);
        setEnvios(enviosList);
        setClientes(cliList);
        setRutas(rutaList);
      } catch (err) {
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "No se pudieron cargar las órdenes de envío.",
        );
      } finally {
        setLoading(false);
      }
    })();
  });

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
        if (activeCanal === "SinTramite" && item.canal_aduana !== null) {
          return false;
        }
        if (activeCanal !== "SinTramite" && item.canal_aduana !== activeCanal) {
          return false;
        }
      }
      if (!q) return true;
      return (
        item.codigo_seguimiento.toLowerCase().includes(q) ||
        item.cliente_nombre.toLowerCase().includes(q) ||
        item.ruta_codigo.toLowerCase().includes(q) ||
        (item.viaje_codigo?.toLowerCase().includes(q) ?? false)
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

  const handleCreated = (expediente: EnvioExpediente) => {
    const resumen: EnvioResumen = {
      id_envio: expediente.envio.id_envio,
      codigo_seguimiento: expediente.envio.codigo_seguimiento,
      id_cliente: expediente.envio.id_cliente,
      cliente_nombre: expediente.envio.cliente_nombre,
      id_ruta: expediente.envio.id_ruta,
      ruta_codigo: expediente.ruta.codigo,
      origen: expediente.ruta.origen,
      destino: expediente.ruta.destino,
      id_viaje: expediente.viaje?.id_viaje ?? null,
      viaje_codigo: expediente.viaje?.codigo ?? null,
      tipo_operacion: expediente.envio.tipo_operacion,
      modalidad: expediente.envio.modalidad,
      peso_kg: expediente.envio.peso_kg,
      cantidad_bultos: expediente.envio.cantidad_bultos,
      estado: expediente.envio.estado,
      estado_previo_pausa: expediente.envio.estado_previo_pausa,
      canal_aduana: expediente.tramite_aduanero?.canal ?? null,
      estado_tramite_aduana: expediente.tramite_aduanero?.estado ?? null,
      horas_en_tramite: null,
      estado_cobro: expediente.factura?.estado_cobro ?? null,
      total_final_usd: expediente.factura?.total_final_usd ?? null,
      fecha_creacion: expediente.envio.fecha_creacion,
    };
    setEnvios((prev) => [resumen, ...prev]);
  };

  return (
    <section class="lc-stack">
      <Show when={loadError()}>
        {(msg) => <AlertBanner tone="error" message={msg()} />}
      </Show>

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
              when={!loading() && filtered().length > 0}
              fallback={
                <tr>
                  <td colspan={6}>
                    <EmptyState
                      compact
                      icon={loading() ? "hourglass_top" : "local_shipping"}
                      title={
                        loading()
                          ? "Cargando órdenes de envío..."
                          : "No se encontraron envíos con los filtros actuales."
                      }
                      action={
                        <Show when={!loading() && hasActiveFilters()}>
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
                  const canalMeta = getCanalMeta(item.canal_aduana);
                  const opLabel =
                    item.tipo_operacion === "Importacion"
                      ? "Importación"
                      : "Exportación";
                  const routeMeta = `${item.ruta_codigo} · ${item.modalidad} · ${opLabel}`;
                  const loadText = `${formatKg(item.peso_kg)} kg · ${item.cantidad_bultos} bultos`;

                  return (
                    <tr>
                      <td>
                        <div
                          class="bold primary-text lc-truncate"
                          title={item.codigo_seguimiento}
                        >
                          {item.codigo_seguimiento}
                        </div>
                        <div
                          class="small-text lc-truncate"
                          style={{
                            opacity: "0.72",
                            "margin-block-start": "0.15rem",
                          }}
                          title={
                            item.viaje_codigo
                              ? `Viaje asignado: ${item.viaje_codigo}`
                              : "Sin viaje asignado"
                          }
                        >
                          {item.viaje_codigo
                            ? `Viaje ${item.viaje_codigo}`
                            : "Sin viaje"}
                        </div>
                      </td>

                      <td>
                        <div
                          class="bold lc-truncate"
                          title={item.cliente_nombre}
                        >
                          {item.cliente_nombre}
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
                            href={`/envios/${item.id_envio}`}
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
        clientes={clientes()}
        rutas={rutas()}
        onCreated={handleCreated}
      />
    </section>
  );
}
