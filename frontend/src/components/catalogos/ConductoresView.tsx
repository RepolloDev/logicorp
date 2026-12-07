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
  type Conductor,
  type TipoVinculacion,
} from "@api/index";
import { catalogDrawerStore, notify, useState } from "@stores/index";

interface Props {
  initialConductores?: Conductor[];
}

type AvailFilter = "Todos" | "Disponible" | "En servicio";
const FILTERS: AvailFilter[] = ["Todos", "Disponible", "En servicio"];

function conductorAvailabilityBadge(cond: Conductor): {
  label: string;
  toneClass: string;
} {
  if (cond.disponible) {
    return { label: "Disponible", toneClass: "primary-container" };
  }
  if (cond.en_ruta) {
    return { label: "En Ruta", toneClass: "blue2 black-text" };
  }
  return { label: "Programado", toneClass: "amber2 black-text" };
}

export default function ConductoresView(props: Props) {
  const activeDrawer = useState(catalogDrawerStore);
  const [conductores, setConductores] = createSignal<Conductor[]>(
    () => props.initialConductores ?? [],
  );
  const [loading, setLoading] = createSignal(
    () => (props.initialConductores?.length ?? 0) === 0,
  );
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [filter, setFilter] = createSignal<AvailFilter>("Todos");
  const [query, setQuery] = createSignal("");

  onSettled(() => {
    void (async () => {
      setLoadError(null);
      try {
        const data = await api.catalogos.conductores.listar();
        setConductores(data);
      } catch (err) {
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "No se pudieron cargar los conductores.",
        );
      } finally {
        setLoading(false);
      }
    })();
  });

  // Drawer de creación
  const [nombre, setNombre] = createSignal("");
  const [licencia, setLicencia] = createSignal("");
  const [telefono, setTelefono] = createSignal("");
  const [vinculacion, setVinculacion] = createSignal<TipoVinculacion>("Propio");
  const [formError, setFormError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  const drawerOpen = createMemo(() => activeDrawer() === "conductor");

  const counts = createMemo(() => {
    const list = conductores();
    return {
      Todos: list.length,
      Disponible: list.filter((c) => c.disponible).length,
      "En servicio": list.filter((c) => !c.disponible).length,
    };
  });

  const kpiItems = createMemo<KpiItem[]>(() => [
    {
      label: "Total conductores",
      value: counts().Todos,
    },
    {
      label: "Disponibles",
      value: counts().Disponible,
      valueClass: "primary-text",
    },
    {
      label: "Asignados en servicio",
      value: counts()["En servicio"],
    },
  ]);

  const filterOptions = createMemo<FilterOption<AvailFilter>[]>(() =>
    FILTERS.map((flt) => ({
      value: flt,
      label: flt,
      count: counts()[flt],
    })),
  );

  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase();
    const flt = filter();
    return conductores().filter((c) => {
      if (flt === "Disponible" && !c.disponible) return false;
      if (flt === "En servicio" && c.disponible) return false;
      if (!q) return true;
      return `${c.nombre_completo} ${c.licencia} ${c.telefono} ${c.tipo_vinculacion ?? "Propio"}`
        .toLowerCase()
        .includes(q);
    });
  });

  const closeDrawer = () => {
    catalogDrawerStore.set(null);
    setNombre("");
    setLicencia("");
    setTelefono("");
    setVinculacion("Propio");
    setFormError(null);
  };

  const handleCreate = async (event: SubmitEvent) => {
    event.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const created = await api.catalogos.conductores.crear({
        nombre_completo: nombre(),
        licencia: licencia(),
        telefono: telefono(),
        tipo_vinculacion: vinculacion(),
      });
      setConductores((prev) => [created, ...prev]);
      closeDrawer();
      notify(`Conductor ${created.nombre_completo} registrado.`, "primary");
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "No se pudo registrar el conductor.",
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

      <FilterToolbar<AvailFilter>
        options={filterOptions()}
        activeValue={filter()}
        onSelect={setFilter}
        query={query()}
        onQueryChange={setQuery}
        searchPlaceholder="Buscar nombre, licencia o teléfono..."
        ariaLabel="Filtrar conductores por disponibilidad"
      />

      <article class="no-elevate border small-round no-padding surface-container-lowest">
        <Show
          when={!loading() && filtered().length > 0}
          fallback={
            <EmptyState
              icon="badge"
              title={
                loading()
                  ? "Cargando conductores..."
                  : "No hay conductores que coincidan"
              }
              description={
                loading()
                  ? "Obteniendo nómina de choferes desde el servidor."
                  : "Ajusta el filtro o registra un nuevo conductor."
              }
            />
          }
        >
          <table class="lc-table">
            <thead>
              <tr>
                <th style={{ width: "24%" }}>Nombre completo</th>
                <th style={{ width: "20%" }}>Licencia</th>
                <th style={{ width: "16%" }}>Teléfono</th>
                <th style={{ width: "12%" }}>Vinculación</th>
                <th style={{ width: "14%" }}>Disponibilidad</th>
                <th style={{ width: "14%", "text-align": "right" }}>Acción</th>
              </tr>
            </thead>
            <tbody>
              <For each={filtered()}>
                {(cond) => (
                  <tr>
                    <td class="bold">{cond.nombre_completo}</td>
                    <td>{cond.licencia}</td>
                    <td>{cond.telefono || "-"}</td>
                    <td>
                      <StatusChip
                        size="sm"
                        label={cond.tipo_vinculacion ?? "Propio"}
                        toneClass="surface-container-highest"
                      />
                    </td>
                    <td>
                      <StatusChip {...conductorAvailabilityBadge(cond)} />
                    </td>
                    <td style={{ "text-align": "right" }}>
                      <a
                        href={`/catalogos/conductores/${cond.id_conductor}`}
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
        title="Nuevo conductor"
        subtitle="Registra un chofer habilitado para transporte internacional"
        width="32rem"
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
              form="form-nuevo-conductor"
              class="primary small-round"
              disabled={saving()}
            >
              <i>save</i>
              <span>{saving() ? "Guardando..." : "Guardar conductor"}</span>
            </button>
          </>
        }
      >
        <form
          id="form-nuevo-conductor"
          class="lc-form-stack"
          onSubmit={(e) => void handleCreate(e)}
        >
          <Show when={formError()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <div class="field label prefix border small-round no-margin">
            <i>person</i>
            <input
              id="new-cond-nombre"
              type="text"
              placeholder=" "
              required
              class={{ active: Boolean(nombre()) }}
              value={nombre()}
              onInput={(e) => setNombre(e.currentTarget.value)}
            />
            <label for="new-cond-nombre" class={{ active: Boolean(nombre()) }}>
              Nombre completo *
            </label>
          </div>

          <div class="field label prefix border small-round no-margin">
            <i>badge</i>
            <input
              id="new-cond-lic"
              type="text"
              placeholder=" "
              required
              class={{ active: Boolean(licencia()) }}
              value={licencia()}
              onInput={(e) => setLicencia(e.currentTarget.value)}
            />
            <label for="new-cond-lic" class={{ active: Boolean(licencia()) }}>
              Licencia única (ej. Cat. C · 4829102) *
            </label>
          </div>

          <div class="grid">
            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>call</i>
                <input
                  id="new-cond-tel"
                  type="tel"
                  placeholder=" "
                  required
                  class={{ active: Boolean(telefono()) }}
                  value={telefono()}
                  onInput={(e) => setTelefono(e.currentTarget.value)}
                />
                <label
                  for="new-cond-tel"
                  class={{ active: Boolean(telefono()) }}
                >
                  Teléfono *
                </label>
              </div>
            </div>
            <div class="s6">
              <div class="field label prefix suffix border small-round no-margin">
                <i>work</i>
                <select
                  id="new-cond-vinc"
                  value={vinculacion()}
                  onChange={(e) =>
                    setVinculacion(e.currentTarget.value as TipoVinculacion)
                  }
                >
                  <option value="Propio">Propio</option>
                  <option value="Agregado">Agregado</option>
                </select>
                <label for="new-cond-vinc" class="active">
                  Vinculación *
                </label>
                <i>arrow_drop_down</i>
              </div>
            </div>
          </div>

          <AlertBanner
            tone="neutral"
            icon="info"
            message="La disponibilidad se calcula automáticamente a partir de los viajes activos o programados del conductor."
          />
        </form>
      </RightDrawer>
    </div>
  );
}
