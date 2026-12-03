import { createMemo, createSignal, For, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import ConfirmModal from "@components/ui/ConfirmModal";
import EmptyState from "@components/ui/EmptyState";
import Modal from "@components/ui/Modal";
import PdfDropzone from "@components/ui/PdfDropzone";
import ReasonModal from "@components/ui/ReasonModal";
import StatusChip from "@components/ui/StatusChip";
import { DataClientError, dataMiddleware } from "@data/index";
import type {
  DocumentoEnvio,
  EnvioDetalle,
  GastoImprevisto,
  TipoDocumentoEnvio,
  UserRole,
} from "@data/types";
import { formatDateTime, formatUsd } from "@lib/format";
import { FACTURA_STATUS_META, TIPO_DOC_LABELS } from "@lib/status";
import { notify } from "@stores/index";

interface Props {
  envio: EnvioDetalle;
  canOperate: boolean;
  userRole: UserRole;
  onUpdated: (updated: EnvioDetalle) => void;
  onOpenFacturaPdf?: () => void;
}

export default function TabDocumentosFinanzas(props: Props) {
  const docsLocked = createMemo(
    () =>
      !props.canOperate ||
      props.envio.estado === "EntregadoPOD" ||
      props.envio.estado === "Cancelado",
  );

  const gastosLocked = createMemo(
    () =>
      !props.canOperate ||
      props.envio.factura.estadoCobro === "Pagada" ||
      props.envio.factura.estadoCobro === "Anulada",
  );

  const isAdmin = createMemo(() => props.userRole === "admin");

  const totals = createMemo(() => {
    const ppi = props.envio.factura.precioAcordadoUsd;
    const pi = props.envio.factura.costoInternoUsd;
    const imprevistosFacturables = props.envio.gastos
      .filter((g) => g.esFacturableCliente)
      .reduce((sum, g) => sum + g.montoUsd, 0);
    const gastosInternos = props.envio.gastos
      .filter((g) => !g.esFacturableCliente)
      .reduce((sum, g) => sum + g.montoUsd, 0);
    const totalFinal = ppi + imprevistosFacturables;
    const costoTotal = pi + gastosInternos;
    const margenNeto = totalFinal - costoTotal;
    return {
      ppi,
      imprevistosFacturables,
      totalFinal,
      costoTotal,
      margenNeto,
    };
  });

  // Modal Documento (crear / editar)
  const [docModalOpen, setDocModalOpen] = createSignal(false);
  const [editingDocId, setEditingDocId] = createSignal<number | undefined>(
    undefined,
  );
  const [docTipo, setDocTipo] = createSignal<TipoDocumentoEnvio>("doc_cliente");
  const [docNombre, setDocNombre] = createSignal("");
  const [docVisible, setDocVisible] = createSignal(true);
  const [docFile, setDocFile] = createSignal<File | null>(null);
  const [docExistingFile, setDocExistingFile] = createSignal<string | null>(
    null,
  );
  const [docError, setDocError] = createSignal<string | null>(null);
  const [docSaving, setDocSaving] = createSignal(false);

  // Modal Gasto (crear / editar)
  const [gastoModalOpen, setGastoModalOpen] = createSignal(false);
  const [editingGastoId, setEditingGastoId] = createSignal<number | undefined>(
    undefined,
  );
  const [gastoConcepto, setGastoConcepto] = createSignal("");
  const [gastoMonto, setGastoMonto] = createSignal("");
  const [gastoFacturable, setGastoFacturable] = createSignal(true);
  const [gastoFile, setGastoFile] = createSignal<File | null>(null);
  const [gastoExistingFile, setGastoExistingFile] = createSignal<string | null>(
    null,
  );
  const [gastoError, setGastoError] = createSignal<string | null>(null);
  const [gastoSaving, setGastoSaving] = createSignal(false);

  // Modal Eliminar
  const [deleteTarget, setDeleteTarget] = createSignal<
    { kind: "doc" | "gasto"; id: number; label: string } | null
  >(null);
  const [deleting, setDeleting] = createSignal(false);

  // Modales Factura (Pagar / Anular / Reabrir)
  const [payOpen, setPayOpen] = createSignal(false);
  const [payRef, setPayRef] = createSignal("");
  const [facturaReasonAction, setFacturaReasonAction] = createSignal<
    "Anulada" | "Emitida" | null
  >(null);
  const [facturaMotivo, setFacturaMotivo] = createSignal("");
  const [facturaError, setFacturaError] = createSignal<string | null>(null);
  const [facturaSaving, setFacturaSaving] = createSignal(false);

  const openCreateDoc = () => {
    setEditingDocId(undefined);
    setDocTipo("doc_cliente");
    setDocNombre("");
    setDocVisible(true);
    setDocFile(null);
    setDocExistingFile(null);
    setDocError(null);
    setDocModalOpen(true);
  };

  const openEditDoc = (doc: DocumentoEnvio) => {
    setEditingDocId(doc.id);
    setDocTipo(doc.tipo);
    setDocNombre(doc.nombreArchivo);
    setDocVisible(doc.visibleCliente);
    setDocFile(null);
    setDocExistingFile(doc.archivoReal);
    setDocError(null);
    setDocModalOpen(true);
  };

  const handleSaveDoc = async (event: SubmitEvent) => {
    event.preventDefault();
    setDocError(null);
    if (!docNombre().trim()) {
      setDocError("Ingresa un nombre descriptivo para el documento.");
      return;
    }
    if (!editingDocId() && !docFile()) {
      setDocError("Adjunta un archivo PDF o imagen.");
      return;
    }

    setDocSaving(true);
    try {
      const updated = await dataMiddleware.envios.guardarDocumento(
        props.envio.id,
        {
          id: editingDocId(),
          tipo: docTipo(),
          nombre_archivo: docNombre().trim(),
          visible_cliente: docVisible(),
          archivoFile: docFile(),
          archivoReal: docExistingFile(),
        },
      );
      props.onUpdated(updated);
      setDocModalOpen(false);
      notify(
        editingDocId()
          ? "Documento actualizado correctamente."
          : "Documento adjuntado al envío.",
        "primary",
      );
    } catch (err) {
      setDocError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo guardar el documento.",
      );
    } finally {
      setDocSaving(false);
    }
  };

  const openCreateGasto = () => {
    setEditingGastoId(undefined);
    setGastoConcepto("");
    setGastoMonto("");
    setGastoFacturable(true);
    setGastoFile(null);
    setGastoExistingFile(null);
    setGastoError(null);
    setGastoModalOpen(true);
  };

  const openEditGasto = (gasto: GastoImprevisto) => {
    setEditingGastoId(gasto.id);
    setGastoConcepto(gasto.concepto);
    setGastoMonto(String(gasto.montoUsd));
    setGastoFacturable(gasto.esFacturableCliente);
    setGastoFile(null);
    setGastoExistingFile(gasto.archivoRespaldo);
    setGastoError(null);
    setGastoModalOpen(true);
  };

  const handleSaveGasto = async (event: SubmitEvent) => {
    event.preventDefault();
    setGastoError(null);
    const monto = Number(gastoMonto());
    if (!gastoConcepto().trim()) {
      setGastoError("Ingresa el concepto del gasto.");
      return;
    }
    if (!(monto > 0)) {
      setGastoError("El monto en USD debe ser mayor a cero.");
      return;
    }
    if (gastoFacturable() && !gastoFile() && !gastoExistingFile()) {
      setGastoError(
        "Debes adjuntar un archivo de respaldo para gastos facturables al cliente.",
      );
      return;
    }

    setGastoSaving(true);
    try {
      const updated = await dataMiddleware.envios.guardarGasto(props.envio.id, {
        id: editingGastoId(),
        concepto: gastoConcepto().trim(),
        monto_usd: monto,
        es_facturable_cliente: gastoFacturable(),
        archivoFile: gastoFile(),
        archivoRespaldo: gastoExistingFile(),
      });
      props.onUpdated(updated);
      setGastoModalOpen(false);
      notify(
        editingGastoId()
          ? "Gasto actualizado y totales recalculados."
          : "Gasto registrado en el expediente.",
        "primary",
      );
    } catch (err) {
      setGastoError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo guardar el gasto.",
      );
    } finally {
      setGastoSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    const target = deleteTarget();
    if (!target) return;
    setDeleting(true);
    try {
      const updated =
        target.kind === "doc"
          ? await dataMiddleware.envios.eliminarDocumento(
              props.envio.id,
              target.id,
            )
          : await dataMiddleware.envios.eliminarGasto(
              props.envio.id,
              target.id,
            );
      props.onUpdated(updated);
      setDeleteTarget(null);
      notify(
        target.kind === "doc" ? "Documento eliminado." : "Gasto eliminado.",
        "primary",
      );
    } catch (err) {
      notify(
        err instanceof DataClientError
          ? err.message
          : "No se pudo eliminar el registro.",
        "error",
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmPay = async (event: SubmitEvent) => {
    event.preventDefault();
    setFacturaError(null);
    setFacturaSaving(true);
    try {
      const updated = await dataMiddleware.envios.actualizarFactura(
        props.envio.id,
        {
          estado_cobro: "Pagada",
          referencia_pago: payRef().trim(),
        },
      );
      props.onUpdated(updated);
      setPayOpen(false);
      setPayRef("");
      notify("Factura marcada como Pagada.", "primary");
    } catch (err) {
      setFacturaError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo confirmar el pago.",
      );
    } finally {
      setFacturaSaving(false);
    }
  };

  const handleConfirmFacturaReason = async (motivoText: string) => {
    const action = facturaReasonAction();
    if (!action) return;
    setFacturaError(null);
    if (!motivoText.trim()) {
      setFacturaError("El motivo es obligatorio para auditoría.");
      return;
    }

    setFacturaSaving(true);
    try {
      const updated = await dataMiddleware.envios.actualizarFactura(
        props.envio.id,
        {
          estado_cobro: action,
          motivo: motivoText.trim(),
        },
      );
      props.onUpdated(updated);
      setFacturaReasonAction(null);
      setFacturaMotivo("");
      notify(
        action === "Anulada"
          ? "Factura anulada correctamente."
          : "Factura reabierta a estado Emitida.",
        "primary",
      );
    } catch (err) {
      setFacturaError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo actualizar el estado de la factura.",
      );
    } finally {
      setFacturaSaving(false);
    }
  };

  const facturaBadge = createMemo(
    () => FACTURA_STATUS_META[props.envio.factura.estadoCobro],
  );

  return (
    <div class="lc-stack">
      <div class="grid" style={{ "align-items": "stretch" }}>
        {/* Columna izquierda: Documentos PDF */}
        <div class="s6">
          <article
            class="no-elevate border small-round padding surface-container-lowest"
            style={{ "block-size": "100%" }}
          >
            <div class="row small-space" style={{ "margin-block-end": "0.85rem" }}>
              <div class="max">
                <h6 class="no-margin bold">Documentos PDF</h6>
                <div class="small-text" style={{ opacity: "0.72" }}>
                  {props.envio.documentos.length} archivos en expediente
                </div>
              </div>
              <Show when={!docsLocked()}>
                <button
                  type="button"
                  class="border small small-round no-margin"
                  onClick={openCreateDoc}
                >
                  <i>upload_file</i>
                  <span>Agregar</span>
                </button>
              </Show>
            </div>

            <Show
              when={props.envio.documentos.length > 0}
              fallback={
                <EmptyState
                  compact
                  icon="folder_open"
                  title="Sin documentos adjuntos todavía."
                />
              }
            >
              <div class="lc-stack" style={{ gap: "0.65rem" }}>
                <For each={props.envio.documentos}>
                  {(doc) => (
                    <article class="no-elevate border small-round small-padding surface-container-low">
                      <div class="row small-space">
                        <i class="primary-text" style={{ "flex-shrink": "0" }}>
                          picture_as_pdf
                        </i>
                        <div class="max" style={{ "min-inline-size": "0" }}>
                          <div
                            class="bold small-text lc-truncate"
                            title={doc.nombreArchivo}
                          >
                            {doc.nombreArchivo}
                          </div>
                          <div
                            class="row small-space wrap"
                            style={{
                              "align-items": "center",
                              "margin-block-start": "0.2rem",
                            }}
                          >
                            <StatusChip
                              label={TIPO_DOC_LABELS[doc.tipo]}
                              toneClass="primary-container"
                              size="sm"
                            />
                            <StatusChip
                              label={doc.visibleCliente ? "Público" : "Interno"}
                              toneClass={
                                doc.visibleCliente
                                  ? "secondary-container"
                                  : "surface-container-highest"
                              }
                              size="sm"
                            />
                            <span
                              class="small-text"
                              style={{ opacity: "0.68" }}
                            >
                              {formatDateTime(doc.fechaSubida)}
                            </span>
                          </div>
                        </div>

                        <div
                          class="row no-space"
                          style={{ "flex-shrink": "0", gap: "0.15rem" }}
                        >
                          <button
                            type="button"
                            class="circle transparent small"
                            title={`Descargar ${doc.archivoReal}`}
                            aria-label={`Descargar ${doc.nombreArchivo}`}
                            onClick={() =>
                              notify(
                                `Descargando ${doc.archivoReal}...`,
                                "primary",
                              )
                            }
                          >
                            <i>download</i>
                          </button>
                          <Show when={!docsLocked()}>
                            <button
                              type="button"
                              class="circle transparent small"
                              title="Editar documento"
                              aria-label="Editar documento"
                              onClick={() => openEditDoc(doc)}
                            >
                              <i>edit</i>
                            </button>
                            <button
                              type="button"
                              class="circle transparent small error-text"
                              title="Eliminar documento"
                              aria-label="Eliminar documento"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: "doc",
                                  id: doc.id,
                                  label: doc.nombreArchivo,
                                })
                              }
                            >
                              <i>delete</i>
                            </button>
                          </Show>
                        </div>
                      </div>
                    </article>
                  )}
                </For>
              </div>
            </Show>
          </article>
        </div>

        {/* Columna derecha: Gastos e imprevistos */}
        <div class="s6">
          <article
            class="no-elevate border small-round padding surface-container-lowest"
            style={{ "block-size": "100%" }}
          >
            <div class="row small-space" style={{ "margin-block-end": "0.85rem" }}>
              <div class="max">
                <h6 class="no-margin bold">Gastos e imprevistos</h6>
                <div class="small-text" style={{ opacity: "0.72" }}>
                  {props.envio.gastos.length} registros cargados
                </div>
              </div>
              <Show when={!gastosLocked()}>
                <button
                  type="button"
                  class="border small small-round no-margin"
                  onClick={openCreateGasto}
                >
                  <i>add</i>
                  <span>Agregar</span>
                </button>
              </Show>
            </div>

            <Show
              when={props.envio.gastos.length > 0}
              fallback={
                <EmptyState
                  compact
                  icon="payments"
                  title="No se registraron gastos imprevistos en este envío."
                />
              }
            >
              <div class="lc-stack" style={{ gap: "0.65rem" }}>
                <For each={props.envio.gastos}>
                  {(gasto) => (
                    <article class="no-elevate border small-round small-padding surface-container-low">
                      <div class="row small-space">
                        <div class="max" style={{ "min-inline-size": "0" }}>
                          <div
                            class="bold small-text lc-truncate"
                            title={gasto.concepto}
                          >
                            {gasto.concepto}
                          </div>
                          <div
                            class="row small-space wrap"
                            style={{
                              "align-items": "center",
                              "margin-block-start": "0.2rem",
                            }}
                          >
                            <StatusChip
                              label={
                                gasto.esFacturableCliente
                                  ? "Facturable"
                                  : "Interno"
                              }
                              toneClass={
                                gasto.esFacturableCliente
                                  ? "primary-container"
                                  : "surface-container-highest"
                              }
                              size="sm"
                            />
                            <Show when={gasto.archivoRespaldo}>
                              {(file) => (
                                <button
                                  type="button"
                                  class="chip small transparent no-margin primary-text"
                                  title={`Respaldo: ${file()}`}
                                  onClick={() =>
                                    notify(
                                      `Descargando respaldo ${file()}...`,
                                      "primary",
                                    )
                                  }
                                >
                                  <i class="tiny">attach_file</i>
                                  <span>Respaldo</span>
                                </button>
                              )}
                            </Show>
                            <span
                              class="small-text"
                              style={{ opacity: "0.68" }}
                            >
                              {formatDateTime(gasto.fechaHora)}
                            </span>
                          </div>
                        </div>

                        <div
                          class="bold"
                          style={{ "white-space": "nowrap", "flex-shrink": "0" }}
                        >
                          {formatUsd(gasto.montoUsd)}
                        </div>

                        <Show when={!gastosLocked()}>
                          <div
                            class="row no-space"
                            style={{ "flex-shrink": "0", gap: "0.15rem" }}
                          >
                            <button
                              type="button"
                              class="circle transparent small"
                              title="Editar gasto"
                              aria-label="Editar gasto"
                              onClick={() => openEditGasto(gasto)}
                            >
                              <i>edit</i>
                            </button>
                            <button
                              type="button"
                              class="circle transparent small error-text"
                              title="Eliminar gasto"
                              aria-label="Eliminar gasto"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: "gasto",
                                  id: gasto.id,
                                  label: gasto.concepto,
                                })
                              }
                            >
                              <i>delete</i>
                            </button>
                          </div>
                        </Show>
                      </div>
                    </article>
                  )}
                </For>
              </div>
            </Show>
          </article>
        </div>
      </div>

      {/* Tarjeta inferior ancha: Factura */}
      <article class="no-elevate border small-round padding surface-container-lowest">
        <div
          class="row small-space wrap"
          style={{ "margin-block-end": "1rem" }}
        >
          <div class="max" style={{ "min-inline-size": "14rem" }}>
            <div class="row small-space">
              <h6 class="no-margin bold">
                {props.envio.factura.numeroFactura
                  ? `Factura ${props.envio.factura.numeroFactura}`
                  : "Factura (vista previa preliminar)"}
              </h6>
              <StatusChip
                label={facturaBadge().label}
                toneClass={facturaBadge().toneClass}
              />
            </div>
            <div class="small-text" style={{ opacity: "0.75" }}>
              {props.envio.factura.estadoCobro === "Preliminar"
                ? "La factura se emite automáticamente al completar el Check-out + POD en Almacén."
                : props.envio.factura.referenciaPago
                  ? `Referencia de pago: ${props.envio.factura.referenciaPago}`
                  : props.envio.factura.motivoEstado
                    ? `Motivo registrado: ${props.envio.factura.motivoEstado}`
                    : `Emitida el ${formatDateTime(props.envio.factura.fechaEmision)}`}
            </div>
          </div>

          <div class="row small-space wrap">
            <Show
              when={
                props.onOpenFacturaPdf &&
                (props.envio.estado === "EntregadoPOD" ||
                  props.envio.factura.estadoCobro !== "Preliminar")
              }
            >
              <button
                type="button"
                class="border small small-round no-margin"
                onClick={() => props.onOpenFacturaPdf?.()}
              >
                <i>receipt_long</i>
                <span>Generar factura (PDF)</span>
              </button>
            </Show>

            <Show when={props.canOperate}>
              <Show when={props.envio.factura.estadoCobro === "Emitida"}>
                <button
                  type="button"
                  class="primary small small-round no-margin"
                  onClick={() => {
                    setFacturaError(null);
                    setPayRef("");
                    setPayOpen(true);
                  }}
                >
                  <i>payments</i>
                  <span>Marcar Pagada</span>
                </button>
                <button
                  type="button"
                  class="border error-border error-text small small-round no-margin"
                  onClick={() => {
                    setFacturaError(null);
                    setFacturaMotivo("");
                    setFacturaReasonAction("Anulada");
                  }}
                >
                  <i>block</i>
                  <span>Anular</span>
                </button>
              </Show>

              <Show
                when={
                  isAdmin() &&
                  (props.envio.factura.estadoCobro === "Pagada" ||
                    props.envio.factura.estadoCobro === "Anulada")
                }
              >
                <button
                  type="button"
                  class="border small small-round no-margin"
                  onClick={() => {
                    setFacturaError(null);
                    setFacturaMotivo("");
                    setFacturaReasonAction("Emitida");
                  }}
                >
                  <i>replay</i>
                  <span>Reabrir a Emitida</span>
                </button>
              </Show>
            </Show>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            "grid-template-columns": "repeat(5, minmax(0, 1fr))",
            gap: "0.75rem",
          }}
        >
          <article class="no-elevate border small-round small-padding surface-container-low no-margin">
            <div class="small-text" style={{ opacity: "0.75" }}>
              Acordado (PPI)
            </div>
            <div class="bold" style={{ "font-size": "1.1rem" }}>
              {formatUsd(totals().ppi)}
            </div>
          </article>
          <article class="no-elevate border small-round small-padding surface-container-low no-margin">
            <div class="small-text" style={{ opacity: "0.75" }}>
              Imprevistos
            </div>
            <div class="bold" style={{ "font-size": "1.1rem" }}>
              {formatUsd(totals().imprevistosFacturables)}
            </div>
          </article>
          <article class="no-elevate border small-round small-padding primary-container no-margin">
            <div class="small-text" style={{ opacity: "0.85" }}>
              Total Final
            </div>
            <div class="bold" style={{ "font-size": "1.1rem" }}>
              {formatUsd(totals().totalFinal)}
            </div>
          </article>
          <article class="no-elevate border small-round small-padding surface-container-low no-margin">
            <div class="small-text" style={{ opacity: "0.75" }}>
              Costo Interno *
            </div>
            <div class="bold" style={{ "font-size": "1.1rem" }}>
              {formatUsd(totals().costoTotal)}
            </div>
          </article>
          <article class="no-elevate border small-round small-padding surface-container-low no-margin">
            <div class="small-text" style={{ opacity: "0.75" }}>
              Margen Neto *
            </div>
            <div
              class={{
                bold: true,
                "primary-text": totals().margenNeto >= 0,
                "error-text": totals().margenNeto < 0,
              }}
              style={{ "font-size": "1.1rem" }}
            >
              {formatUsd(totals().margenNeto)}
            </div>
          </article>
        </div>
        <div
          class="small-text"
          style={{ opacity: "0.68", "margin-block-start": "0.5rem" }}
        >
          * Los campos Costo Interno y Margen Neto son de uso interno y permanecen
          ocultos para el cliente.
        </div>
      </article>

      {/* Modal 1: Subir / Editar Documento */}
      <Modal
        open={docModalOpen()}
        onClose={() => setDocModalOpen(false)}
        title={editingDocId() ? "Editar documento" : "Agregar documento PDF"}
        subtitle="Expediente documental del envío"
        width="34rem"
        footer={
          <>
            <button
              type="button"
              class="border small small-round"
              disabled={docSaving()}
              onClick={() => setDocModalOpen(false)}
            >
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              form="form-doc-envio"
              class="primary small small-round"
              disabled={docSaving()}
            >
              <i>save</i>
              <span>{docSaving() ? "Guardando..." : "Guardar documento"}</span>
            </button>
          </>
        }
      >
        <form
          id="form-doc-envio"
          class="lc-form-stack"
          onSubmit={(e) => void handleSaveDoc(e)}
        >
          <Show when={docError()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <div class="field label suffix border small-round no-margin">
            <select
              id="doc-tipo"
              value={docTipo()}
              onChange={(e) =>
                setDocTipo(e.currentTarget.value as TipoDocumentoEnvio)
              }
            >
              <option value="contrato">Contrato</option>
              <option value="doc_cliente">Documento del cliente</option>
              <option value="otro">Otro respaldo</option>
            </select>
            <label for="doc-tipo" class="active">
              Tipo de documento *
            </label>
            <i>arrow_drop_down</i>
          </div>

          <div class="field label border small-round no-margin">
            <input
              id="doc-nombre"
              type="text"
              placeholder=" "
              required
              class={{ active: Boolean(docNombre()) }}
              value={docNombre()}
              onInput={(e) => setDocNombre(e.currentTarget.value)}
            />
            <label for="doc-nombre" class={{ active: Boolean(docNombre()) }}>
              Nombre descriptivo *
            </label>
          </div>

          <PdfDropzone
            label="Arrastra el PDF o imagen aquí"
            helper={
              editingDocId()
                ? "Opcional al editar si deseas conservar el archivo actual (máx. 5 MB)"
                : "PDF o imagen (máx. 5 MB)"
            }
            file={docFile()}
            existingFileName={docExistingFile()}
            accept=".pdf,application/pdf,image/*"
            maxSizeMb={5}
            onChange={(file) => setDocFile(file)}
            onClearExisting={() => setDocExistingFile(null)}
          />

          <div class="lc-switch-row">
            <label class="switch">
              <input
                id="doc-visible-cliente"
                type="checkbox"
                checked={docVisible()}
                onChange={(e) => setDocVisible(e.currentTarget.checked)}
              />
              <span />
            </label>
            <label
              for="doc-visible-cliente"
              class="small-text"
              style={{ cursor: "pointer" }}
            >
              Visible en el portal del cliente
            </label>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Registrar / Editar Gasto */}
      <Modal
        open={gastoModalOpen()}
        onClose={() => setGastoModalOpen(false)}
        title={
          editingGastoId()
            ? "Editar gasto / imprevisto"
            : "Registrar gasto e imprevisto"
        }
        subtitle="Los gastos facturables requieren respaldo documental adjunto"
        width="34rem"
        footer={
          <>
            <button
              type="button"
              class="border small small-round"
              disabled={gastoSaving()}
              onClick={() => setGastoModalOpen(false)}
            >
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              form="form-gasto-envio"
              class="primary small small-round"
              disabled={gastoSaving()}
            >
              <i>save</i>
              <span>{gastoSaving() ? "Guardando..." : "Guardar gasto"}</span>
            </button>
          </>
        }
      >
        <form
          id="form-gasto-envio"
          class="lc-form-stack"
          onSubmit={(e) => void handleSaveGasto(e)}
        >
          <Show when={gastoError()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <div class="field label border small-round no-margin">
            <input
              id="gasto-concepto"
              type="text"
              placeholder=" "
              required
              class={{ active: Boolean(gastoConcepto()) }}
              value={gastoConcepto()}
              onInput={(e) => setGastoConcepto(e.currentTarget.value)}
            />
            <label
              for="gasto-concepto"
              class={{ active: Boolean(gastoConcepto()) }}
            >
              Concepto del gasto *
            </label>
          </div>

          <div class="field label border small-round no-margin">
            <input
              id="gasto-monto"
              type="number"
              placeholder=" "
              required
              min={0.01}
              step="0.01"
              inputmode="decimal"
              class={{ active: Boolean(gastoMonto()) }}
              value={gastoMonto()}
              onInput={(e) => setGastoMonto(e.currentTarget.value)}
            />
            <label
              for="gasto-monto"
              class={{ active: Boolean(gastoMonto()) }}
            >
              Monto (USD) *
            </label>
          </div>

          <div class="lc-switch-row">
            <label class="switch">
              <input
                id="gasto-facturable-cliente"
                type="checkbox"
                checked={gastoFacturable()}
                onChange={(e) => setGastoFacturable(e.currentTarget.checked)}
              />
              <span />
            </label>
            <label
              for="gasto-facturable-cliente"
              class="small-text"
              style={{ cursor: "pointer" }}
            >
              Facturable al cliente (exige archivo de respaldo)
            </label>
          </div>

          <PdfDropzone
            label={
              gastoFacturable()
                ? "Arrastra el respaldo obligatorio (PDF o imagen)"
                : "Arrastra el respaldo opcional (PDF o imagen)"
            }
            helper="Comprobante de estadía, aduana o servicio (máx. 5 MB)"
            file={gastoFile()}
            existingFileName={gastoExistingFile()}
            accept=".pdf,application/pdf,image/*"
            maxSizeMb={5}
            onChange={(file) => setGastoFile(file)}
            onClearExisting={() => setGastoExistingFile(null)}
          />
        </form>
      </Modal>

      {/* Modal 3: Confirmación Eliminar */}
      <ConfirmModal
        open={Boolean(deleteTarget())}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Confirmar eliminación"
        subtitle="Esta acción quedará registrada en auditoría"
        confirmLabel="Eliminar"
        confirmIcon="delete"
        confirmTone="error"
        busy={deleting()}
        busyLabel="Eliminando..."
        width="28rem"
      >
        <p class="small-text no-margin">
          ¿Seguro que deseas eliminar <strong>{deleteTarget()?.label}</strong>?{" "}
          {deleteTarget()?.kind === "gasto"
            ? "Los totales de la factura se recalcularán automáticamente."
            : "El archivo dejará de mostrarse en el expediente."}
        </p>
      </ConfirmModal>

      {/* Modal 4: Confirmar pago de factura */}
      <Modal
        open={payOpen()}
        onClose={() => setPayOpen(false)}
        title="Confirmar pago de factura"
        subtitle={
          props.envio.factura.numeroFactura
            ? `Factura ${props.envio.factura.numeroFactura}`
            : undefined
        }
        width="30rem"
        footer={
          <>
            <button
              type="button"
              class="border small small-round"
              disabled={facturaSaving()}
              onClick={() => setPayOpen(false)}
            >
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              form="form-pagar-factura"
              class="primary small small-round"
              disabled={facturaSaving()}
            >
              <i>check_circle</i>
              <span>{facturaSaving() ? "Confirmando..." : "Confirmar pago"}</span>
            </button>
          </>
        }
      >
        <form
          id="form-pagar-factura"
          class="lc-form-stack"
          onSubmit={(e) => void handleConfirmPay(e)}
        >
          <Show when={facturaError()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <article class="no-elevate border small-round small-padding primary-container no-margin">
            <div class="small-text">Total final a cobrar</div>
            <div class="bold" style={{ "font-size": "1.25rem" }}>
              {formatUsd(totals().totalFinal)}
            </div>
          </article>

          <div class="field label border small-round no-margin">
            <input
              id="factura-ref-pago"
              type="text"
              placeholder=" "
              class={{ active: Boolean(payRef()) }}
              value={payRef()}
              onInput={(e) => setPayRef(e.currentTarget.value)}
            />
            <label
              for="factura-ref-pago"
              class={{ active: Boolean(payRef()) }}
            >
              Referencia de transferencia / recibo (opcional)
            </label>
          </div>

          <div class="small-text" style={{ opacity: "0.78" }}>
            Al marcar la factura como Pagada se congelará la edición y eliminación
            de gastos imprevistos.
          </div>
        </form>
      </Modal>

      {/* Modal 5: Anular o Reabrir Factura */}
      <ReasonModal
        open={Boolean(facturaReasonAction())}
        onClose={() => setFacturaReasonAction(null)}
        onSubmit={handleConfirmFacturaReason}
        formId="form-motivo-factura"
        title={
          facturaReasonAction() === "Anulada"
            ? "Anular factura"
            : "Reabrir factura a Emitida"
        }
        subtitle="Motivo obligatorio para registro de auditoría"
        motivo={facturaMotivo()}
        onMotivoChange={setFacturaMotivo}
        motivoLabel="Motivo de auditoría *"
        confirmLabel={
          facturaReasonAction() === "Anulada"
            ? "Confirmar anulación"
            : "Reabrir a Emitida"
        }
        confirmTone={
          facturaReasonAction() === "Anulada" ? "error" : "primary"
        }
        busy={facturaSaving()}
        busyLabel="Guardando..."
        error={facturaError()}
      />
    </div>
  );
}
