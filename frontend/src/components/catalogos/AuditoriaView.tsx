import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { ApiError, api, type RegistroAuditoria } from "@api/index";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import Modal from "@components/ui/Modal";
import StatusChip from "@components/ui/StatusChip";
import { formatDateTime, openDatePicker } from "@lib/format";

interface Props {
  initialRegistros?: RegistroAuditoria[];
}

export default function AuditoriaView(props: Props) {
  const [registros, setRegistros] = createSignal<RegistroAuditoria[]>(
    () => props.initialRegistros ?? [],
  );
  const [loading, setLoading] = createSignal(
    () => (props.initialRegistros?.length ?? 0) === 0,
  );
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [query, setQuery] = createSignal("");
  const [entidad, setEntidad] = createSignal("");
  const [desde, setDesde] = createSignal("");
  const [hasta, setHasta] = createSignal("");
  const [selected, setSelected] = createSignal<RegistroAuditoria | null>(null);

  let desdeRef: HTMLInputElement | undefined;
  let hastaRef: HTMLInputElement | undefined;

  onSettled(() => {
    void (async () => {
      setLoadError(null);
      try {
        const data = await api.catalogos.auditoria.listar();
        setRegistros(data);
      } catch (err) {
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "No se pudo cargar el registro de auditoría.",
        );
      } finally {
        setLoading(false);
      }
    })();
  });

  const entidades = createMemo(() => {
    const set = new Set<string>();
    for (const r of registros()) set.add(r.entidad);
    return Array.from(set).sort();
  });

  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase();
    const ent = entidad();
    const d1 = desde();
    const d2 = hasta();
    return registros().filter((r) => {
      if (ent && r.entidad !== ent) return false;
      if (d1 && r.fecha_hora.slice(0, 10) < d1) return false;
      if (d2 && r.fecha_hora.slice(0, 10) > d2) return false;
      if (!q) return true;
      return `${r.usuario_nombre ?? ""} ${r.usuario_correo ?? ""} ${r.entidad} ${r.id_registro} ${r.accion} ${r.detalle_cambio} ${r.motivo ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  });

  const clearFilters = () => {
    setQuery("");
    setEntidad("");
    setDesde("");
    setHasta("");
  };

  return (
    <div class="lc-stack">
      <Show when={loadError()}>
        {(err) => <AlertBanner tone="error" message={err()} />}
      </Show>

      <article class="no-elevate border small-round padding surface-container-lowest">
        <div
          style={{
            display: "grid",
            "grid-template-columns":
              "minmax(16rem, 1.8fr) minmax(10.5rem, 1fr) minmax(10.5rem, 0.95fr) minmax(10.5rem, 0.95fr) auto",
            gap: "0.75rem",
            "align-items": "center",
          }}
        >
          <div class="field label prefix border small small-round no-margin">
            <i>search</i>
            <input
              id="aud-q"
              type="search"
              placeholder=" "
              class={{ active: Boolean(query()) }}
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
            />
            <label for="aud-q" class={{ active: Boolean(query()) }}>
              Buscar usuario, acción o detalle
            </label>
          </div>

          <div class="field label prefix suffix border small small-round no-margin">
            <i>category</i>
            <select
              id="aud-ent"
              value={entidad()}
              onChange={(e) => setEntidad(e.currentTarget.value)}
            >
              <option value="">Todas las entidades</option>
              <For each={entidades()}>
                {(e) => <option value={e}>{e}</option>}
              </For>
            </select>
            <label for="aud-ent" class="active">
              Entidad
            </label>
            <i>arrow_drop_down</i>
          </div>

          <div class="field label suffix border small small-round no-margin">
            <input
              ref={desdeRef}
              id="aud-desde"
              type="date"
              placeholder=" "
              class={{ active: Boolean(desde()) }}
              value={desde()}
              onInput={(e) => setDesde(e.currentTarget.value)}
            />
            <label for="aud-desde" class="active">
              Desde
            </label>
            <a
              role="button"
              tabindex="0"
              title="Seleccionar fecha inicial"
              onClick={(e) => {
                e.preventDefault();
                openDatePicker(desdeRef);
              }}
            >
              <i>calendar_month</i>
            </a>
          </div>

          <div class="field label suffix border small small-round no-margin">
            <input
              ref={hastaRef}
              id="aud-hasta"
              type="date"
              placeholder=" "
              class={{ active: Boolean(hasta()) }}
              value={hasta()}
              onInput={(e) => setHasta(e.currentTarget.value)}
            />
            <label for="aud-hasta" class="active">
              Hasta
            </label>
            <a
              role="button"
              tabindex="0"
              title="Seleccionar fecha final"
              onClick={(e) => {
                e.preventDefault();
                openDatePicker(hastaRef);
              }}
            >
              <i>calendar_month</i>
            </a>
          </div>

          <button
            type="button"
            class="border small-round"
            style={{
              margin: "0",
              "block-size": "2.5rem",
              "padding-inline": "0.85rem",
            }}
            title="Limpiar filtros"
            onClick={clearFilters}
          >
            <i>filter_alt_off</i>
            <span>Limpiar</span>
          </button>
        </div>
      </article>

      <article class="no-elevate border small-round no-padding surface-container-lowest">
        <Show
          when={!loading() && filtered().length > 0}
          fallback={
            <EmptyState
              icon="history"
              title={
                loading()
                  ? "Cargando registros de auditoría..."
                  : "Sin registros de auditoría para este filtro"
              }
              description={
                loading()
                  ? "Obteniendo eventos desde el servidor."
                  : "La bitácora es inmutable y registra cambios críticos de clientes, flota, envíos, viajes y usuarios."
              }
            />
          }
        >
          <table class="lc-table">
            <thead>
              <tr>
                <th style={{ width: "16%" }}>Fecha y hora</th>
                <th style={{ width: "15%" }}>Usuario</th>
                <th style={{ width: "14%" }}>Entidad</th>
                <th style={{ width: "16%" }}>Acción</th>
                <th style={{ width: "29%" }}>Detalle</th>
                <th style={{ width: "10%", "text-align": "right" }}>Ver</th>
              </tr>
            </thead>
            <tbody>
              <For each={filtered()}>
                {(reg) => (
                  <tr>
                    <td class="small-text" style={{ "white-space": "nowrap" }}>
                      {formatDateTime(reg.fecha_hora)}
                    </td>
                    <td>
                      <div class="bold small-text">
                        {reg.usuario_nombre ?? "Sistema"}
                      </div>
                      <div class="small-text" style={{ opacity: "0.7" }}>
                        {reg.usuario_correo ?? "Automático"}
                      </div>
                    </td>
                    <td>
                      <StatusChip
                        size="sm"
                        label={`${reg.entidad} · ${reg.id_registro}`}
                        toneClass="surface-container-highest"
                      />
                    </td>
                    <td>
                      <StatusChip
                        size="sm"
                        label={reg.accion}
                        toneClass="primary-container"
                      />
                    </td>
                    <td class="small-text">{reg.detalle_cambio}</td>
                    <td style={{ "text-align": "right" }}>
                      <button
                        type="button"
                        class="border small small-round"
                        style={{ margin: "0" }}
                        onClick={() => setSelected(reg)}
                      >
                        <i>visibility</i>
                        <span>Ver</span>
                      </button>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </Show>
      </article>

      <Modal
        open={Boolean(selected())}
        onClose={() => setSelected(null)}
        title={
          selected()
            ? `Auditoría #${selected()!.id_auditoria} · ${selected()!.accion}`
            : "Registro de auditoría"
        }
        subtitle="Registro inmutable de solo lectura"
        width="34rem"
        footer={
          <button
            type="button"
            class="primary small small-round"
            onClick={() => setSelected(null)}
          >
            <span>Cerrar</span>
          </button>
        }
      >
        <Show when={selected()}>
          {(reg) => (
            <div
              style={{
                display: "grid",
                "grid-template-columns": "1fr 1fr",
                gap: "0.75rem",
              }}
            >
              <div>
                <div class="small-text" style={{ opacity: "0.72" }}>
                  Fecha y hora
                </div>
                <div class="bold">{formatDateTime(reg().fecha_hora)}</div>
              </div>
              <div>
                <div class="small-text" style={{ opacity: "0.72" }}>
                  Responsable
                </div>
                <div class="bold">
                  {reg().usuario_nombre ?? "Sistema"}
                </div>
                <div class="small-text" style={{ opacity: "0.7" }}>
                  {reg().usuario_correo ?? "Automático"}
                </div>
              </div>
              <div>
                <div class="small-text" style={{ opacity: "0.72" }}>
                  Entidad
                </div>
                <div class="bold">
                  {reg().entidad} · {reg().id_registro}
                </div>
              </div>
              <div>
                <div class="small-text" style={{ opacity: "0.72" }}>
                  Acción registrada
                </div>
                <div class="bold primary-text">{reg().accion}</div>
              </div>
              <div style={{ "grid-column": "1 / -1" }}>
                <div class="small-text" style={{ opacity: "0.72" }}>
                  Detalle del evento
                </div>
                <div>{reg().detalle_cambio}</div>
              </div>
              <Show when={reg().motivo}>
                <div style={{ "grid-column": "1 / -1" }}>
                  <div class="small-text" style={{ opacity: "0.72" }}>
                    Motivo consignado
                  </div>
                  <article class="no-elevate border small-round small-padding surface-container-low">
                    <span class="small-text">{reg().motivo}</span>
                  </article>
                </div>
              </Show>
            </div>
          )}
        </Show>
      </Modal>
    </div>
  );
}
