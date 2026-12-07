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
  type Camion,
  type EstadoCamion,
} from "@api/index";
import { formatKg } from "@lib/format";
import { CAMION_STATUS_META } from "@lib/status";
import { catalogDrawerStore, notify, useState } from "@stores/index";

interface Props {
  initialCamiones?: Camion[];
}

type StatusFilter = "Todos" | EstadoCamion;
const STATUS_FILTERS: StatusFilter[] = [
  "Todos",
  "Disponible",
  "En Ruta",
  "Mantenimiento",
];

export default function CamionesView(props: Props) {
  const activeDrawer = useState(catalogDrawerStore);
  const [camiones, setCamiones] = createSignal<Camion[]>(
    () => props.initialCamiones ?? [],
  );
  const [loading, setLoading] = createSignal(
    () => (props.initialCamiones?.length ?? 0) === 0,
  );
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [statusFilter, setStatusFilter] = createSignal<StatusFilter>("Todos");
  const [query, setQuery] = createSignal("");

  onSettled(() => {
    void (async () => {
      setLoadError(null);
      try {
        const data = await api.catalogos.camiones.listar();
        setCamiones(data);
      } catch (err) {
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "No se pudieron cargar los camiones.",
        );
      } finally {
        setLoading(false);
      }
    })();
  });

  // Drawer de creación
  const [placa, setPlaca] = createSignal("");
  const [tipoUnidad, setTipoUnidad] = createSignal("");
  const [capacidadKg, setCapacidadKg] = createSignal("28000");
  const [estado, setEstado] = createSignal<EstadoCamion>("Disponible");
  const [formError, setFormError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  const drawerOpen = createMemo(() => activeDrawer() === "camion");

  const counts = createMemo(() => {
    const list = camiones();
    return {
      Todos: list.length,
      Disponible: list.filter((c) => c.estado === "Disponible").length,
      "En Ruta": list.filter((c) => c.estado === "En Ruta").length,
      Mantenimiento: list.filter((c) => c.estado === "Mantenimiento").length,
    };
  });

  const kpiItems = createMemo<KpiItem[]>(() => [
    {
      label: "Disponibles para despacho",
      value: counts().Disponible,
      valueClass: "primary-text",
    },
    {
      label: "En ruta actualmente",
      value: counts()["En Ruta"],
    },
    {
      label: "En mantenimiento",
      value: counts().Mantenimiento,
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
    return camiones().filter((c) => {
      if (st !== "Todos" && c.estado !== st) return false;
      if (!q) return true;
      return `${c.placa} ${c.tipo_unidad} ${c.estado} ${c.capacidad_kg}`
        .toLowerCase()
        .includes(q);
    });
  });

  const closeDrawer = () => {
    catalogDrawerStore.set(null);
    setPlaca("");
    setTipoUnidad("");
    setCapacidadKg("28000");
    setEstado("Disponible");
    setFormError(null);
  };

  const handleCreate = async (event: SubmitEvent) => {
    event.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const created = await api.catalogos.camiones.crear({
        placa: placa(),
        tipo_unidad: tipoUnidad(),
        capacidad_kg: Number(capacidadKg()),
        estado: estado(),
      });
      setCamiones((prev) => [created, ...prev]);
      closeDrawer();
      notify(`Camión ${created.placa} agregado a la flota.`, "primary");
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "No se pudo registrar el camión.",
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
        searchPlaceholder="Buscar placa o tipo de unidad..."
        ariaLabel="Filtrar camiones por estado"
      />

      <article class="no-elevate border small-round no-padding surface-container-lowest">
        <Show
          when={!loading() && filtered().length > 0}
          fallback={
            <EmptyState
              icon="local_shipping"
              title={
                loading()
                  ? "Cargando flota de camiones..."
                  : "No hay camiones que coincidan"
              }
              description={
                loading()
                  ? "Obteniendo catálogo de unidades desde el servidor."
                  : "Prueba otro filtro o registra una nueva unidad en la flota."
              }
            />
          }
        >
          <table class="lc-table">
            <thead>
              <tr>
                <th style={{ width: "16%" }}>Placa</th>
                <th style={{ width: "34%" }}>Tipo de unidad / carrocería</th>
                <th style={{ width: "20%" }}>Capacidad máx.</th>
                <th style={{ width: "15%" }}>Estado</th>
                <th style={{ width: "15%", "text-align": "right" }}>Acción</th>
              </tr>
            </thead>
            <tbody>
              <For each={filtered()}>
                {(camion) => (
                  <tr>
                    <td class="bold">{camion.placa}</td>
                    <td>{camion.tipo_unidad}</td>
                    <td>{formatKg(camion.capacidad_kg)} kg</td>
                    <td>
                      <StatusChip {...CAMION_STATUS_META[camion.estado]} />
                    </td>
                    <td style={{ "text-align": "right" }}>
                      <a
                        href={`/catalogos/camiones/${camion.id_camion}`}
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
        title="Nuevo camión"
        subtitle="Incorpora un tractocamión al catálogo de flota"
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
              form="form-nuevo-camion"
              class="primary small-round"
              disabled={saving()}
            >
              <i>save</i>
              <span>{saving() ? "Guardando..." : "Guardar camión"}</span>
            </button>
          </>
        }
      >
        <form
          id="form-nuevo-camion"
          class="lc-form-stack"
          onSubmit={(e) => void handleCreate(e)}
        >
          <Show when={formError()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <div class="field label prefix border small-round no-margin">
            <i>pin</i>
            <input
              id="new-cam-placa"
              type="text"
              placeholder=" "
              required
              class={{ active: Boolean(placa()) }}
              value={placa()}
              onInput={(e) => setPlaca(e.currentTarget.value)}
            />
            <label for="new-cam-placa" class={{ active: Boolean(placa()) }}>
              Placa única (ej. 4582-LPT) *
            </label>
          </div>

          <div class="field label prefix border small-round no-margin">
            <i>local_shipping</i>
            <input
              id="new-cam-tipo"
              type="text"
              placeholder="Furgón seco · Volvo FH 460"
              required
              class="active"
              value={tipoUnidad()}
              onInput={(e) => setTipoUnidad(e.currentTarget.value)}
            />
            <label for="new-cam-tipo" class="active">
              Tipo de unidad / carrocería *
            </label>
          </div>

          <div class="grid">
            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>scale</i>
                <input
                  id="new-cam-cap"
                  type="number"
                  min={1000}
                  step={500}
                  placeholder=" "
                  required
                  class={{ active: Boolean(capacidadKg()) }}
                  value={capacidadKg()}
                  onInput={(e) => setCapacidadKg(e.currentTarget.value)}
                />
                <label
                  for="new-cam-cap"
                  class={{ active: Boolean(capacidadKg()) }}
                >
                  Capacidad máx. (kg) *
                </label>
              </div>
            </div>
            <div class="s6">
              <div class="field label prefix suffix border small-round no-margin">
                <i>build_circle</i>
                <select
                  id="new-cam-estado"
                  value={estado()}
                  onChange={(e) =>
                    setEstado(e.currentTarget.value as EstadoCamion)
                  }
                >
                  <option value="Disponible">Disponible</option>
                  <option value="Mantenimiento">Mantenimiento</option>
                </select>
                <label for="new-cam-estado" class="active">
                  Estado inicial *
                </label>
                <i>arrow_drop_down</i>
              </div>
            </div>
          </div>
        </form>
      </RightDrawer>
    </div>
  );
}
