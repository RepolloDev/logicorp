import { createMemo, createSignal, For, Show } from "solid-js";
import EmptyState from "@components/ui/EmptyState";
import FilterToolbar, { type FilterOption } from "@components/ui/FilterToolbar";
import StatusChip from "@components/ui/StatusChip";
import type { EnvioResumen } from "@data/types";
import { formatKg } from "@lib/format";
import { ENVIO_STATUS_META } from "@lib/status";

interface Props {
  initialEnvios: EnvioResumen[];
}

type EnvioFilter = "Todos" | "En curso" | "Aduana" | "Almacén" | "Entregado";

const ENVIO_FILTERS: EnvioFilter[] = [
  "Todos",
  "En curso",
  "Aduana",
  "Almacén",
  "Entregado",
];

function matchesEnvioFilter(e: EnvioResumen, flt: EnvioFilter): boolean {
  if (flt === "Todos") return true;
  if (flt === "En curso") {
    return ["Registrado", "VerificadoOrigen", "EnPausa", "EnTransito"].includes(
      e.estado,
    );
  }
  if (flt === "Aduana") {
    return ["EnAduana", "RetenidoAduana", "LiberadoAduana"].includes(e.estado);
  }
  if (flt === "Almacén") {
    return ["EnAlmacen", "Cuarentena"].includes(e.estado);
  }
  return e.estado === "EntregadoPOD";
}

export default function ClienteEnviosView(props: Props) {
  const [filter, setFilter] = createSignal<EnvioFilter>("Todos");
  const [query, setQuery] = createSignal("");

  const filterOptions = createMemo<FilterOption<EnvioFilter>[]>(() =>
    ENVIO_FILTERS.map((flt) => ({
      value: flt,
      label: flt,
      count: props.initialEnvios.filter((e) => matchesEnvioFilter(e, flt))
        .length,
    })),
  );

  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase();
    const flt = filter();
    return props.initialEnvios.filter((e) => {
      if (!matchesEnvioFilter(e, flt)) return false;
      if (!q) return true;
      return `${e.codigo} ${e.rutaCodigo} ${e.estado} ${e.modalidad} ${e.viajeCodigo ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  });

  return (
    <div class="lc-stack">
      {/* Barra de filtros + búsqueda */}
      <FilterToolbar
        options={filterOptions()}
        activeValue={filter()}
        onSelect={setFilter}
        query={query()}
        onQueryChange={setQuery}
        searchPlaceholder="Buscar tracking o corredor..."
        ariaLabel="Filtrar envíos por etapa"
      />

      {/* Tabla de envíos */}
      <article class="no-elevate border small-round no-padding surface-container-lowest">
        <Show
          when={filtered().length > 0}
          fallback={
            <EmptyState
              icon="inventory_2"
              title="No hay envíos que coincidan con el filtro"
            />
          }
        >
          <table class="lc-table">
            <thead>
              <tr>
                <th style={{ width: "18%" }}>Tracking</th>
                <th style={{ width: "26%" }}>Corredor y carga</th>
                <th style={{ width: "18%" }}>Estado actual</th>
                <th style={{ width: "18%" }}>Aduana / POD</th>
                <th style={{ width: "20%", "text-align": "right" }}>
                  Seguimiento
                </th>
              </tr>
            </thead>
            <tbody>
              <For each={filtered()}>
                {(envio) => {
                  const meta = ENVIO_STATUS_META[envio.estado];
                  const delivered = envio.estado === "EntregadoPOD";
                  return (
                    <tr>
                      <td>
                        <div class="bold">{envio.codigo}</div>
                        <div class="small-text" style={{ opacity: "0.72" }}>
                          {envio.tipoOperacion === "Importacion"
                            ? "Importación"
                            : "Exportación"}{" "}
                          · {envio.modalidad}
                        </div>
                      </td>
                      <td>
                        <div class="bold small-text">{envio.rutaCodigo}</div>
                        <div class="small-text" style={{ opacity: "0.75" }}>
                          {formatKg(envio.pesoKg, true)} kg · {envio.bultos}{" "}
                          bultos
                        </div>
                      </td>
                      <td>
                        <StatusChip
                          label={meta.label}
                          toneClass={meta.toneClass}
                          size="sm"
                        />
                      </td>
                      <td class="small-text">
                        {delivered ? (
                          <span class="bold primary-text">
                            POD y Factura listos
                          </span>
                        ) : envio.canalAduana ? (
                          `Canal ${envio.canalAduana}`
                        ) : (
                          "En preparación"
                        )}
                      </td>
                      <td style={{ "text-align": "right" }}>
                        <a
                          href={`/cliente/envios/${envio.id}`}
                          class="button primary small small-round no-margin"
                        >
                          <i>my_location</i>
                          <span>Ver seguimiento</span>
                        </a>
                      </td>
                    </tr>
                  );
                }}
              </For>
            </tbody>
          </table>
        </Show>
      </article>
    </div>
  );
}
