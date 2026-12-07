import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import FilterToolbar, { type FilterOption } from "@components/ui/FilterToolbar";
import KpiStrip, { type KpiItem } from "@components/ui/KpiStrip";
import RightDrawer from "@components/ui/RightDrawer";
import StatusChip from "@components/ui/StatusChip";
import {
  ApiError,
  api,
  type Cliente,
  type EstadoCliente,
} from "@api/index";
import { CLIENT_STATUS_META } from "@lib/status";
import { catalogDrawerStore, notify, useState } from "@stores/index";

interface Props {
  initialClientes?: Cliente[];
}

type StatusFilter = "Todos" | EstadoCliente;

const STATUS_FILTERS: StatusFilter[] = ["Todos", "Activo", "Pausado", "Baja"];

export default function ClientesView(props: Props) {
  const activeDrawer = useState(catalogDrawerStore);
  const [clientes, setClientes] = createSignal<Cliente[]>(
    () => props.initialClientes ?? [],
  );
  const [loading, setLoading] = createSignal(
    () => (props.initialClientes?.length ?? 0) === 0,
  );
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [statusFilter, setStatusFilter] = createSignal<StatusFilter>("Todos");
  const [query, setQuery] = createSignal("");

  onSettled(() => {
    void (async () => {
      setLoadError(null);
      try {
        const data = await api.catalogos.clientes.listar();
        setClientes(data);
      } catch (err) {
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "No se pudieron cargar los clientes.",
        );
      } finally {
        setLoading(false);
      }
    })();
  });

  // Campos del drawer de creación
  const [razonSocial, setRazonSocial] = createSignal("");
  const [nitRut, setNitRut] = createSignal("");
  const [telefono, setTelefono] = createSignal("");
  const [correo, setCorreo] = createSignal("");
  const [direccion, setDireccion] = createSignal("");
  const [formError, setFormError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  const drawerOpen = createMemo(() => activeDrawer() === "cliente");

  const counts = createMemo(() => {
    const list = clientes();
    return {
      Todos: list.length,
      Activo: list.filter((c) => c.estado === "Activo").length,
      Pausado: list.filter((c) => c.estado === "Pausado").length,
      Baja: list.filter((c) => c.estado === "Baja").length,
    };
  });

  const kpiItems = createMemo<KpiItem[]>(() => [
    {
      label: "Clientes activos",
      value: counts().Activo,
      valueClass: "primary-text",
    },
    {
      label: "En pausa comercial",
      value: counts().Pausado,
    },
    {
      label: "Dados de baja",
      value: counts().Baja,
    },
  ]);

  const filterOptions = createMemo<FilterOption<StatusFilter>[]>(() =>
    STATUS_FILTERS.map((st) => ({
      value: st,
      label: st,
      count: counts()[st],
    })),
  );

  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase();
    const st = statusFilter();
    return clientes().filter((c) => {
      if (st !== "Todos" && c.estado !== st) return false;
      if (!q) return true;
      return `${c.razon_social} ${c.nit_rut} ${c.telefono ?? ""} ${c.correo_contacto ?? ""} ${c.direccion ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  });

  const resetForm = () => {
    setRazonSocial("");
    setNitRut("");
    setTelefono("");
    setCorreo("");
    setDireccion("");
    setFormError(null);
  };

  const closeDrawer = () => {
    catalogDrawerStore.set(null);
    resetForm();
  };

  const handleCreate = async (event: SubmitEvent) => {
    event.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const created = await api.catalogos.clientes.crear({
        razon_social: razonSocial(),
        nit_rut: nitRut(),
        telefono: telefono(),
        correo_contacto: correo(),
        direccion: direccion(),
      });
      setClientes((prev) => [created, ...prev]);
      closeDrawer();
      notify(`Cliente ${created.razon_social} registrado.`, "primary");
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "No se pudo registrar el cliente.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div class="lc-stack">
      <Show when={loadError()}>
        {(err) => <AlertBanner tone="error" message={err()} />}
      </Show>

      <KpiStrip columns={3} items={kpiItems()} />

      <FilterToolbar<StatusFilter>
        options={filterOptions()}
        activeValue={statusFilter()}
        onSelect={setStatusFilter}
        query={query()}
        onQueryChange={setQuery}
        searchPlaceholder="Buscar empresa, NIT o correo..."
        ariaLabel="Filtrar clientes por estado"
      />

      <article class="no-elevate border small-round no-padding surface-container-lowest">
        <Show
          when={!loading() && filtered().length > 0}
          fallback={
            <EmptyState
              icon="groups"
              title={
                loading()
                  ? "Cargando clientes..."
                  : "No hay clientes que coincidan con el filtro"
              }
              description={
                loading()
                  ? "Obteniendo catálogo comercial desde el servidor."
                  : "Ajusta la búsqueda o registra un nuevo cliente desde el botón superior."
              }
            />
          }
        >
          <table class="lc-table">
            <thead>
              <tr>
                <th style={{ width: "34%" }}>Empresa / Razón Social</th>
                <th style={{ width: "14%" }}>NIT / RUT</th>
                <th style={{ width: "26%" }}>Contacto</th>
                <th style={{ width: "12%" }}>Estado</th>
                <th style={{ width: "14%", "text-align": "right" }}>Acción</th>
              </tr>
            </thead>
            <tbody>
              <For each={filtered()}>
                {(cli) => (
                  <tr>
                    <td>
                      <div class="bold">{cli.razon_social}</div>
                      <div class="small-text" style={{ opacity: "0.72" }}>
                        {cli.direccion || "Sin dirección registrada"}
                      </div>
                    </td>
                    <td class="bold">{cli.nit_rut}</td>
                    <td>
                      <div class="small-text">{cli.telefono || "-"}</div>
                      <div class="small-text" style={{ opacity: "0.72" }}>
                        {cli.correo_contacto || "-"}
                      </div>
                    </td>
                    <td>
                      <StatusChip {...CLIENT_STATUS_META[cli.estado]} />
                    </td>
                    <td style={{ "text-align": "right" }}>
                      <a
                        href={`/catalogos/clientes/${cli.id_cliente}`}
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

      <RightDrawer
        open={drawerOpen()}
        onClose={closeDrawer}
        title="Nuevo cliente"
        subtitle="Registra una empresa cliente en el catálogo comercial"
        width="34rem"
        footer={
          <>
            <button
              type="button"
              class="border small-round"
              disabled={saving()}
              onClick={closeDrawer}
            >
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              form="form-nuevo-cliente"
              class="primary small-round"
              disabled={saving()}
            >
              <i>save</i>
              <span>{saving() ? "Guardando..." : "Guardar cliente"}</span>
            </button>
          </>
        }
      >
        <form
          id="form-nuevo-cliente"
          class="lc-form-stack"
          onSubmit={(e) => void handleCreate(e)}
        >
          <Show when={formError()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <div class="field label prefix border small-round no-margin">
            <i>business</i>
            <input
              id="new-cli-razon"
              type="text"
              placeholder=" "
              required
              class={{ active: Boolean(razonSocial()) }}
              value={razonSocial()}
              onInput={(e) => setRazonSocial(e.currentTarget.value)}
            />
            <label
              for="new-cli-razon"
              class={{ active: Boolean(razonSocial()) }}
            >
              Razón social *
            </label>
          </div>

          <div class="field label prefix border small-round no-margin">
            <i>badge</i>
            <input
              id="new-cli-nit"
              type="text"
              placeholder=" "
              required
              class={{ active: Boolean(nitRut()) }}
              value={nitRut()}
              onInput={(e) => setNitRut(e.currentTarget.value)}
            />
            <label for="new-cli-nit" class={{ active: Boolean(nitRut()) }}>
              NIT / RUT único *
            </label>
          </div>

          <div class="grid">
            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>call</i>
                <input
                  id="new-cli-tel"
                  type="tel"
                  placeholder=" "
                  required
                  class={{ active: Boolean(telefono()) }}
                  value={telefono()}
                  onInput={(e) => setTelefono(e.currentTarget.value)}
                />
                <label
                  for="new-cli-tel"
                  class={{ active: Boolean(telefono()) }}
                >
                  Teléfono *
                </label>
              </div>
            </div>
            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>mail</i>
                <input
                  id="new-cli-email"
                  type="email"
                  placeholder=" "
                  required
                  class={{ active: Boolean(correo()) }}
                  value={correo()}
                  onInput={(e) => setCorreo(e.currentTarget.value)}
                />
                <label
                  for="new-cli-email"
                  class={{ active: Boolean(correo()) }}
                >
                  Correo contacto *
                </label>
              </div>
            </div>
          </div>

          <div class="field label prefix border small-round no-margin">
            <i>location_on</i>
            <input
              id="new-cli-dir"
              type="text"
              placeholder=" "
              class={{ active: Boolean(direccion()) }}
              value={direccion()}
              onInput={(e) => setDireccion(e.currentTarget.value)}
            />
            <label for="new-cli-dir" class={{ active: Boolean(direccion()) }}>
              Dirección comercial
            </label>
          </div>
        </form>
      </RightDrawer>
    </div>
  );
}
