import { createMemo, createSignal, For, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import ConfirmModal from "@components/ui/ConfirmModal";
import EmptyState from "@components/ui/EmptyState";
import FilterToolbar, { type FilterOption } from "@components/ui/FilterToolbar";
import RightDrawer from "@components/ui/RightDrawer";
import RouteSelector from "@components/ui/RouteSelector";
import StatusChip from "@components/ui/StatusChip";
import { DataClientError, dataMiddleware } from "@data/index";
import type {
  ClienteResumen,
  ClienteSolicitudResumen,
  Modality,
  Ruta,
  SolicitudStatus,
  TipoOperacion,
} from "@data/types";
import { formatKg, formatUsd } from "@lib/format";
import { SOLICITUD_STATUS_META } from "@lib/status";
import {
  catalogDrawerStore,
  notify,
  sessionStore,
  useState,
} from "@stores/index";

interface Props {
  perfil: ClienteResumen;
  initialSolicitudes: ClienteSolicitudResumen[];
  rutas: Ruta[];
}

type SolicitudFilter = "Todas" | SolicitudStatus;

const SOLICITUD_FILTERS: SolicitudFilter[] = [
  "Todas",
  "Abierta",
  "Cotizada",
  "Consolidada",
  "Rechazada",
];

export default function ClienteSolicitudesView(props: Props) {
  const user = useState(sessionStore);
  const activeDrawer = useState(catalogDrawerStore);

  const [solicitudes, setSolicitudes] = createSignal<ClienteSolicitudResumen[]>(
    () => props.initialSolicitudes,
  );
  const [filter, setFilter] = createSignal<SolicitudFilter>("Todas");
  const [query, setQuery] = createSignal("");

  // Drawer Crear / Editar solicitud abierta
  const [editingSol, setEditingSol] =
    createSignal<ClienteSolicitudResumen | null>(null);
  const [rutaId, setRutaId] = createSignal<number | null>(
    () => props.rutas[0]?.id ?? null,
  );
  const [tipoOp, setTipoOp] = createSignal<TipoOperacion>("Importacion");
  const [modalidad, setModalidad] = createSignal<Modality>("FCL");
  const [pesoKg, setPesoKg] = createSignal("15000");
  const [bultos, setBultos] = createSignal("20");
  const [notas, setNotas] = createSignal("");
  const [formError, setFormError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  // Modal cancelar solicitud abierta
  const [deleteTarget, setDeleteTarget] =
    createSignal<ClienteSolicitudResumen | null>(null);
  const [deleting, setDeleting] = createSignal(false);
  const [deleteError, setDeleteError] = createSignal<string | null>(null);

  const isAccountBlocked = createMemo(() => props.perfil.estado !== "Activo");
  const isCreateBlocked = createMemo(
    () => !editingSol() && isAccountBlocked(),
  );

  const drawerOpen = createMemo(
    () => activeDrawer() === "cliente_solicitud" || Boolean(editingSol()),
  );

  const selectedRoute = createMemo(
    () => props.rutas.find((r) => r.id === rutaId()) ?? null,
  );

  const estimatedPpi = createMemo(() => {
    const r = selectedRoute();
    if (!r) return 0;
    return Math.round(
      Math.max(450, r.tarifaBaseUsd * (modalidad() === "FCL" ? 1 : 0.65)),
    );
  });

  const counts = createMemo(() => {
    const list = solicitudes();
    return {
      Todas: list.length,
      Abierta: list.filter((s) => s.estado === "Abierta").length,
      Cotizada: list.filter((s) => s.estado === "Cotizada").length,
      Consolidada: list.filter((s) => s.estado === "Consolidada").length,
      Rechazada: list.filter((s) => s.estado === "Rechazada").length,
    };
  });

  const filterOptions = createMemo<FilterOption<SolicitudFilter>[]>(() =>
    SOLICITUD_FILTERS.map((flt) => ({
      value: flt,
      label: flt,
      count: counts()[flt],
    })),
  );

  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase();
    const flt = filter();
    return solicitudes().filter((s) => {
      if (flt !== "Todas" && s.estado !== flt) return false;
      if (!q) return true;
      return `${s.codigo} ${s.rutaCodigo} ${s.estado} ${s.modalidad}`
        .toLowerCase()
        .includes(q);
    });
  });

  const resetDrawer = () => {
    setEditingSol(null);
    setRutaId(props.rutas[0]?.id ?? null);
    setTipoOp("Importacion");
    setModalidad("FCL");
    setPesoKg("15000");
    setBultos("20");
    setNotas("");
    setFormError(null);
  };

  const closeDrawer = () => {
    catalogDrawerStore.set(null);
    resetDrawer();
  };

  const openEdit = (sol: ClienteSolicitudResumen) => {
    setEditingSol(sol);
    setRutaId(sol.rutaId);
    setTipoOp(sol.tipoOperacion);
    setModalidad(sol.modalidad);
    setPesoKg(String(sol.pesoKg));
    setBultos(String(sol.bultos));
    setNotas(sol.notasAcuerdo);
    setFormError(null);
  };

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    setFormError(null);
    if (isCreateBlocked()) {
      setFormError(
        `No puedes registrar nuevas solicitudes porque tu cuenta comercial se encuentra en estado ${props.perfil.estado}.`,
      );
      return;
    }
    const rid = rutaId();
    if (!rid) {
      setFormError("Selecciona origen y destino para definir el corredor.");
      return;
    }
    setSaving(true);
    try {
      const edit = editingSol();
      const cid = user().clienteId ?? props.perfil.id;
      if (edit) {
        const updated = await dataMiddleware.cliente.editarSolicitud(
          edit.id,
          {
            id_ruta: rid,
            tipo_operacion: tipoOp(),
            modalidad: modalidad(),
            peso_kg: Number(pesoKg()),
            cantidad_bultos: Number(bultos()),
            notas_acuerdo: notas(),
          },
          cid,
        );
        setSolicitudes((prev) =>
          prev.map((s) => (s.id === updated.id ? updated : s)),
        );
        notify(`Solicitud ${updated.codigo} actualizada.`, "primary");
      } else {
        const created = await dataMiddleware.cliente.crearSolicitud(
          {
            id_ruta: rid,
            tipo_operacion: tipoOp(),
            modalidad: modalidad(),
            peso_kg: Number(pesoKg()),
            cantidad_bultos: Number(bultos()),
            notas_acuerdo: notas(),
          },
          cid,
        );
        setSolicitudes((prev) => [created, ...prev]);
        notify(
          `Solicitud ${created.codigo} enviada. Un asesor te contactará pronto.`,
          "primary",
          4200,
        );
      }
      closeDrawer();
    } catch (err) {
      setFormError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo guardar la solicitud.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    const target = deleteTarget();
    if (!target) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      const cid = user().clienteId ?? props.perfil.id;
      await dataMiddleware.cliente.eliminarSolicitud(target.id, cid);
      setSolicitudes((prev) => prev.filter((s) => s.id !== target.id));
      setDeleteTarget(null);
      notify(`Solicitud ${target.codigo} cancelada.`, "primary");
    } catch (err) {
      const msg =
        err instanceof DataClientError
          ? err.message
          : "No se pudo cancelar la solicitud.";
      setDeleteError(msg);
      notify(msg, "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div class="lc-stack">
      {/* Aviso y bloqueo comercial */}
      <Show when={isAccountBlocked()}>
        <AlertBanner
          tone="error"
          icon="block"
          title={`Cuenta comercial en estado ${props.perfil.estado}`}
          message={`No puedes registrar ni enviar nuevas solicitudes de servicio mientras tu cuenta esté en estado ${props.perfil.estado}. Contacta a tu asesor comercial de LogiCorp para regularizarla.`}
        />
      </Show>

      {/* Barra de filtros + búsqueda */}
      <FilterToolbar
        options={filterOptions()}
        activeValue={filter()}
        onSelect={setFilter}
        query={query()}
        onQueryChange={setQuery}
        searchPlaceholder="Buscar código o corredor..."
        ariaLabel="Filtrar solicitudes por estado"
      />

      {/* Tabla de solicitudes */}
      <article class="no-elevate border small-round no-padding surface-container-lowest">
        <Show
          when={filtered().length > 0}
          fallback={
            <EmptyState
              icon="request_quote"
              title="No hay solicitudes con ese filtro"
              description={
                isAccountBlocked()
                  ? `Tu cuenta se encuentra en estado ${props.perfil.estado}, por lo que no puedes crear nuevas solicitudes hasta regularizarla.`
                  : "Usa el botón Nueva solicitud para cotizar tu próximo transporte internacional."
              }
            />
          }
        >
          <table class="lc-table">
            <thead>
              <tr>
                <th style={{ width: "16%" }}>Solicitud</th>
                <th style={{ width: "26%" }}>Corredor y carga</th>
                <th style={{ width: "16%" }}>Tarifa ref. (USD)</th>
                <th style={{ width: "16%" }}>Estado</th>
                <th style={{ width: "26%", "text-align": "right" }}>
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody>
              <For each={filtered()}>
                {(sol) => {
                  const statusMeta = SOLICITUD_STATUS_META[sol.estado];
                  return (
                    <tr>
                      <td>
                        <div class="bold">{sol.codigo}</div>
                        <div class="small-text" style={{ opacity: "0.72" }}>
                          {sol.tipoOperacion === "Importacion"
                            ? "Importación"
                            : "Exportación"}{" "}
                          · {sol.modalidad}
                        </div>
                      </td>
                      <td>
                        <div class="bold small-text">{sol.rutaCodigo}</div>
                        <div class="small-text" style={{ opacity: "0.75" }}>
                          {formatKg(sol.pesoKg, true)} kg · {sol.bultos} bultos
                        </div>
                      </td>
                      <td class="bold primary-text">
                        {sol.ppiUsd !== null
                          ? formatUsd(sol.ppiUsd)
                          : "Por cotizar"}
                      </td>
                      <td>
                        <StatusChip
                          label={statusMeta.label}
                          toneClass={statusMeta.toneClass}
                          size="sm"
                        />
                        <Show when={sol.motivoRechazo}>
                          <div
                            class="small-text error-text"
                            style={{ "margin-block-start": "0.2rem" }}
                          >
                            {sol.motivoRechazo}
                          </div>
                        </Show>
                      </td>
                      <td style={{ "text-align": "right" }}>
                        <div
                          class="row small-space"
                          style={{ "justify-content": "flex-end" }}
                        >
                          <Show when={sol.estado === "Abierta"}>
                            <button
                              type="button"
                              class="border small small-round no-margin"
                              onClick={() => openEdit(sol)}
                            >
                              <i>edit</i>
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              class="border error-border error-text small small-round no-margin"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(sol);
                              }}
                            >
                              <i>delete</i>
                              <span>Cancelar</span>
                            </button>
                          </Show>
                          <Show when={sol.envioId}>
                            {(eid) => (
                              <a
                                href={`/cliente/envios/${eid()}`}
                                class="button primary small small-round no-margin"
                              >
                                <i>local_shipping</i>
                                <span>Ver envío</span>
                              </a>
                            )}
                          </Show>
                        </div>
                      </td>
                    </tr>
                  );
                }}
              </For>
            </tbody>
          </table>
        </Show>
      </article>

      {/* Drawer: Nueva / Editar Solicitud */}
      <RightDrawer
        open={drawerOpen()}
        onClose={closeDrawer}
        title={
          editingSol()
            ? `Editar solicitud ${editingSol()!.codigo}`
            : "Nueva solicitud de servicio"
        }
        subtitle={`Un asesor comercial se contactará a ${props.perfil.telefono} para confirmar el acuerdo`}
        width="42rem"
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
              form="form-cliente-solicitud"
              class="primary small-round"
              disabled={saving() || isCreateBlocked()}
            >
              <i>{isCreateBlocked() ? "block" : "send"}</i>
              <span>
                {saving()
                  ? "Enviando..."
                  : editingSol()
                    ? "Guardar cambios"
                    : "Enviar solicitud"}
              </span>
            </button>
          </>
        }
      >
        <form
          id="form-cliente-solicitud"
          class="lc-form-stack"
          onSubmit={(e) => void handleSave(e)}
        >
          <Show when={isCreateBlocked()}>
            <AlertBanner
              tone="error"
              icon="block"
              title={`Creación bloqueada · Cuenta ${props.perfil.estado}`}
              message={`No es posible registrar nuevas solicitudes mientras tu cuenta esté en estado ${props.perfil.estado}. Contacta a LogiCorp para reactivarla.`}
            />
          </Show>

          <Show when={formError()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <div
            aria-disabled={isCreateBlocked() ? "true" : undefined}
            style={{
              "pointer-events": isCreateBlocked() ? "none" : undefined,
              opacity: isCreateBlocked() ? "0.6" : undefined,
            }}
          >
            <RouteSelector
              rutas={props.rutas}
              selectedRutaId={rutaId()}
              onSelect={(r) => setRutaId(r?.id ?? null)}
            />
          </div>

          <div class="grid">
            <div class="s6">
              <div class="field label prefix suffix border small-round no-margin">
                <i>swap_horiz</i>
                <select
                  id="cli-sol-op"
                  value={tipoOp()}
                  disabled={isCreateBlocked()}
                  onChange={(e) =>
                    setTipoOp(e.currentTarget.value as TipoOperacion)
                  }
                >
                  <option value="Importacion">Importación</option>
                  <option value="Exportacion">Exportación</option>
                </select>
                <label for="cli-sol-op" class="active">
                  Tipo de operación *
                </label>
                <i>arrow_drop_down</i>
              </div>
            </div>
            <div class="s6">
              <div class="field label prefix suffix border small-round no-margin">
                <i>local_shipping</i>
                <select
                  id="cli-sol-mod"
                  value={modalidad()}
                  disabled={isCreateBlocked()}
                  onChange={(e) =>
                    setModalidad(e.currentTarget.value as Modality)
                  }
                >
                  <option value="FCL">Camión completo (FCL)</option>
                  <option value="LCL">Carga compartida (LCL)</option>
                </select>
                <label for="cli-sol-mod" class="active">
                  Modalidad *
                </label>
                <i>arrow_drop_down</i>
              </div>
            </div>
          </div>

          <div class="grid">
            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>scale</i>
                <input
                  id="cli-sol-peso"
                  type="number"
                  min={100}
                  step={50}
                  placeholder=" "
                  required
                  disabled={isCreateBlocked()}
                  class={{ active: Boolean(pesoKg()) }}
                  value={pesoKg()}
                  onInput={(e) => setPesoKg(e.currentTarget.value)}
                />
                <label
                  for="cli-sol-peso"
                  class={{ active: Boolean(pesoKg()) }}
                >
                  Peso bruto estimado (kg) *
                </label>
              </div>
            </div>
            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>inventory_2</i>
                <input
                  id="cli-sol-bultos"
                  type="number"
                  min={1}
                  step={1}
                  placeholder=" "
                  required
                  disabled={isCreateBlocked()}
                  class={{ active: Boolean(bultos()) }}
                  value={bultos()}
                  onInput={(e) => setBultos(e.currentTarget.value)}
                />
                <label
                  for="cli-sol-bultos"
                  class={{ active: Boolean(bultos()) }}
                >
                  Cantidad de bultos *
                </label>
              </div>
            </div>
          </div>

          <div class="field textarea label border small-round no-margin">
            <textarea
              id="cli-sol-notas"
              placeholder=" "
              rows={3}
              disabled={isCreateBlocked()}
              class={{ active: Boolean(notas()) }}
              value={notas()}
              onInput={(e) => setNotas(e.currentTarget.value)}
            />
            <label for="cli-sol-notas" class={{ active: Boolean(notas()) }}>
              Comentarios o requerimientos especiales (opcional)
            </label>
          </div>

          <Show when={estimatedPpi() > 0}>
            <AlertBanner
              tone="primary"
              icon="payments"
              title="Tarifa referencial estimada"
              message="Sujeta a confirmación con tu asesor comercial LogiCorp"
              action={
                <div class="bold" style={{ "font-size": "1.15rem" }}>
                  {formatUsd(estimatedPpi())}
                </div>
              }
            />
          </Show>
        </form>
      </RightDrawer>

      {/* Modal confirmar cancelación de solicitud abierta */}
      <ConfirmModal
        open={Boolean(deleteTarget())}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={handleConfirmDelete}
        title={`Cancelar solicitud ${deleteTarget()?.codigo ?? ""}`}
        subtitle="Solo es posible cancelar solicitudes que aún no fueron cotizadas ni consolidadas."
        confirmLabel="Cancelar solicitud"
        confirmIcon="delete"
        confirmTone="error"
        cancelLabel="Volver"
        busy={deleting()}
        busyLabel="Cancelando..."
        error={deleteError()}
        width="28rem"
      >
        <p class="small-text no-margin">
          ¿Confirmas cancelar la solicitud{" "}
          <strong>{deleteTarget()?.codigo}</strong>?
        </p>
      </ConfirmModal>
    </div>
  );
}
