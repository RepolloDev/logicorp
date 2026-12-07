import { createMemo, createSignal, For, Show } from "solid-js";
import {
  api,
  ApiError,
  descargarArchivo,
  verArchivo,
  type DocumentoEnvio,
  type EnvioExpediente,
  type GastoImprevisto,
  type RolUsuario,
  type TipoDocumentoEnvio,
} from "@api/index";
import AlertBanner from "@components/ui/AlertBanner";
import ConfirmModal from "@components/ui/ConfirmModal";
import EmptyState from "@components/ui/EmptyState";
import Modal from "@components/ui/Modal";
import PdfDropzone from "@components/ui/PdfDropzone";
import ReasonModal from "@components/ui/ReasonModal";
import StatusChip from "@components/ui/StatusChip";
import { formatDateTime, formatUsd } from "@lib/format";
import { FACTURA_STATUS_META, TIPO_DOC_LABELS } from "@lib/status";
import { notify } from "@stores/index";

interface Props {
  expediente: EnvioExpediente;
  canOperate: boolean;
  userRole: RolUsuario | undefined;
  onReload: () => Promise<void>;
  onOpenFacturaPdf?: () => void;
}

function filenameFromPath(path: string | null | undefined): string | null {
  if (!path) return null;
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

export default function TabDocumentosFinanzas(props: Props) {
  const envio = () => props.expediente.envio;
  const factura = () => props.expediente.factura;
  const estadoCobro = () => factura()?.estado_cobro ?? "Preliminar";

  const docsLocked = createMemo(
    () =>
      !props.canOperate ||
      envio().estado === "EntregadoPOD" ||
      envio().estado === "Cancelado",
  );

  const gastosLocked = createMemo(
    () =>
      !props.canOperate ||
      estadoCobro() === "Pagada" ||
      estadoCobro() === "Anulada",
  );

  const isAdmin = createMemo(() => props.userRole === "admin");

  const totals = createMemo(() => {
    const f = factura();
    const ppi = Number(f?.precio_acordado_usd ?? 0);
    const pi = Number(f?.costo_interno_base_usd ?? 0);
    const imprevistosFacturables =
      f?.total_imprevistos_facturables_usd !== undefined
        ? Number(f.total_imprevistos_facturables_usd)
        : props.expediente.gastos
            .filter((g) => g.es_facturable_cliente)
            .reduce((sum, g) => sum + Number(g.monto_usd), 0);
    const gastosInternos =
      f?.total_gastos_internos_usd !== undefined
        ? Number(f.total_gastos_internos_usd)
        : props.expediente.gastos
            .filter((g) => !g.es_facturable_cliente)
            .reduce((sum, g) => sum + Number(g.monto_usd), 0);
    const totalFinal =
      f?.total_final_usd !== undefined
        ? Number(f.total_final_usd)
        : ppi + imprevistosFacturables;
    const costoTotal =
      f?.costo_interno_total_usd !== undefined
        ? Number(f.costo_interno_total_usd)
        : pi + gastosInternos;
    const margenNeto =
      f?.margen_neto_usd !== undefined
        ? Number(f.margen_neto_usd)
        : totalFinal - costoTotal;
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
    setEditingDocId(doc.id_documento);
    setDocTipo(doc.tipo);
    setDocNombre(doc.nombre_archivo);
    setDocVisible(doc.visible_cliente);
    setDocFile(null);
    setDocExistingFile(filenameFromPath(doc.ruta_archivo));
    setDocError(null);
    setDocModalOpen(true);
  };

  const handleViewDocumento = async (doc: DocumentoEnvio) => {
    try {
      await verArchivo("documento", doc.id_documento, doc.nombre_archivo);
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : "No se pudo abrir el documento.",
        "error",
      );
    }
  };

  const handleDownloadDocumento = async (doc: DocumentoEnvio) => {
    try {
      await descargarArchivo("documento", doc.id_documento, doc.nombre_archivo);
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : "No se pudo descargar el documento.",
        "error",
      );
    }
  };

  const handleViewGasto = async (gasto: GastoImprevisto) => {
    try {
      await verArchivo(
        "gasto",
        gasto.id_gasto,
        filenameFromPath(gasto.ruta_respaldo) ??
          `respaldo-gasto-${gasto.id_gasto}.pdf`,
      );
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : "No se pudo abrir el respaldo del gasto.",
        "error",
      );
    }
  };

  const handleDownloadGasto = async (gasto: GastoImprevisto) => {
    try {
      await descargarArchivo(
        "gasto",
        gasto.id_gasto,
        filenameFromPath(gasto.ruta_respaldo) ??
          `respaldo-gasto-${gasto.id_gasto}.pdf`,
      );
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : "No se pudo descargar el respaldo del gasto.",
        "error",
      );
    }
  };

  const handleSaveDoc = async (event: SubmitEvent) => {
    event.preventDefault();
    setDocError(null);
    if (!docNombre().trim()) {
      setDocError("Ingresa un nombre descriptivo para el documento.");
      return;
    }
    const docId = editingDocId();
    const file = docFile();
    if (!docId && !file) {
      setDocError("Adjunta un archivo PDF o imagen.");
      return;
    }

    setDocSaving(true);
    try {
      if (docId) {
        await api.envios.actualizarDocumento(docId, {
          tipo: docTipo(),
          nombre_archivo: docNombre().trim(),
          visible_cliente: docVisible(),
          archivo_pdf: file,
        });
      } else if (file) {
        await api.envios.subirDocumento(envio().id_envio, {
          tipo: docTipo(),
          nombre_archivo: docNombre().trim(),
          visible_cliente: docVisible(),
          archivo_pdf: file,
        });
      }
      await props.onReload();
      setDocModalOpen(false);
      notify(
        docId
          ? "Documento actualizado correctamente."
          : "Documento adjuntado al envío.",
        "primary",
      );
    } catch (err) {
      setDocError(
        err instanceof ApiError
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
    setEditingGastoId(gasto.id_gasto);
    setGastoConcepto(gasto.concepto);
    setGastoMonto(String(gasto.monto_usd));
    setGastoFacturable(gasto.es_facturable_cliente);
    setGastoFile(null);
    setGastoExistingFile(filenameFromPath(gasto.ruta_respaldo));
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

    const gastoId = editingGastoId();
    setGastoSaving(true);
    try {
      if (gastoId) {
        await api.envios.actualizarGasto(gastoId, {
          concepto: gastoConcepto().trim(),
          monto_usd: monto,
          es_facturable_cliente: gastoFacturable(),
          archivo_respaldo: gastoFile(),
        });
      } else {
        await api.envios.crearGasto(envio().id_envio, {
          concepto: gastoConcepto().trim(),
          monto_usd: monto,
          es_facturable_cliente: gastoFacturable(),
          archivo_respaldo: gastoFile(),
        });
      }
      await props.onReload();
      setGastoModalOpen(false);
      notify(
        gastoId
          ? "Gasto actualizado y totales recalculados."
          : "Gasto registrado en el expediente.",
        "primary",
      );
    } catch (err) {
      setGastoError(
        err instanceof ApiError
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
      if (target.kind === "doc") {
        await api.envios.eliminarDocumento(target.id);
      } else {
        await api.envios.eliminarGasto(target.id);
      }
      await props.onReload();
      setDeleteTarget(null);
      notify(
        target.kind === "doc" ? "Documento eliminado." : "Gasto eliminado.",
        "primary",
      );
    } catch (err) {
      notify(
        err instanceof ApiError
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
      await api.envios.cambiarEstadoFactura(envio().id_envio, {
        estado_cobro: "Pagada",
        referencia_pago: payRef().trim() || null,
      });
      await props.onReload();
      setPayOpen(false);
      setPayRef("");
      notify("Factura marcada como Pagada.", "primary");
    } catch (err) {
      setFacturaError(
        err instanceof ApiError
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
      await api.envios.cambiarEstadoFactura(envio().id_envio, {
        estado_cobro: action,
        motivo: motivoText.trim(),
      });
      await props.onReload();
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
        err instanceof ApiError
          ? err.message
          : "No se pudo actualizar el estado de la factura.",
      );
    } finally {
      setFacturaSaving(false);
    }
  };

  const facturaBadge = createMemo(
    () => FACTURA_STATUS_META[estadoCobro()],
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
                  {props.expediente.documentos.length} archivos en expediente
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
              when={props.expediente.documentos.length > 0}
              fallback={
                <EmptyState
                  compact
                  icon="folder_open"
                  title="Sin documentos adjuntos todavía."
                />
              }
            >
              <div class="lc-stack" style={{ gap: "0.65rem" }}>
                <For each={props.expediente.documentos}>
                  {(doc) => (
                    <article class="no-elevate border small-round small-padding surface-container-low">
                      <div class="row small-space">
                        <i class="primary-text" style={{ "flex-shrink": "0" }}>
                          picture_as_pdf
                        </i>
                        <div class="max" style={{ "min-inline-size": "0" }}>
                          <div
                            class="bold small-text lc-truncate"
                            title={doc.nombre_archivo}
                          >
                            {doc.nombre_archivo}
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
                              label={doc.visible_cliente ? "Público" : "Interno"}
                              toneClass={
                                doc.visible_cliente
                                  ? "secondary-container"
                                  : "surface-container-highest"
                              }
                              size="sm"
                            />
                            <span
                              class="small-text"
                              style={{ opacity: "0.68" }}
                            >
                              {formatDateTime(doc.fecha_subida)}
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
                            title={`Ver ${doc.nombre_archivo}`}
                            aria-label={`Ver ${doc.nombre_archivo}`}
                            disabled={!doc.ruta_archivo}
                            onClick={() => void handleViewDocumento(doc)}
                          >
                            <i>visibility</i>
                          </button>
                          <button
                            type="button"
                            class="circle transparent small"
                            title={`Descargar ${doc.nombre_archivo}`}
                            aria-label={`Descargar ${doc.nombre_archivo}`}
                            disabled={!doc.ruta_archivo}
                            onClick={() => void handleDownloadDocumento(doc)}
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
                                  id: doc.id_documento,
                                  label: doc.nombre_archivo,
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
                  {props.expediente.gastos.length} registros cargados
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
              when={props.expediente.gastos.length > 0}
              fallback={
                <EmptyState
                  compact
                  icon="payments"
                  title="No se registraron gastos imprevistos en este envío."
                />
              }
            >
              <div class="lc-stack" style={{ gap: "0.65rem" }}>
                <For each={props.expediente.gastos}>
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
                                gasto.es_facturable_cliente
                                  ? "Facturable"
                                  : "Interno"
                              }
                              toneClass={
                                gasto.es_facturable_cliente
                                  ? "primary-container"
                                  : "surface-container-highest"
                              }
                              size="sm"
                            />
                            <Show when={gasto.ruta_respaldo}>
                              {(file) => (
                                <>
                                  <button
                                    type="button"
                                    class="chip small transparent no-margin primary-text"
                                    title={`Ver respaldo: ${filenameFromPath(file())}`}
                                    onClick={() => void handleViewGasto(gasto)}
                                  >
                                    <i class="tiny">visibility</i>
                                    <span>Ver respaldo</span>
                                  </button>
                                  <button
                                    type="button"
                                    class="circle transparent small no-margin"
                                    title={`Descargar respaldo: ${filenameFromPath(file())}`}
                                    aria-label="Descargar respaldo"
                                    onClick={() => void handleDownloadGasto(gasto)}
                                  >
                                    <i class="tiny">download</i>
                                  </button>
                                </>
                              )}
                            </Show>
                            <span
                              class="small-text"
                              style={{ opacity: "0.68" }}
                            >
                              {formatDateTime(gasto.fecha_hora)}
                            </span>
                          </div>
                        </div>

                        <div
                          class="bold"
                          style={{ "white-space": "nowrap", "flex-shrink": "0" }}
                        >
                          {formatUsd(gasto.monto_usd)}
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
                                  id: gasto.id_gasto,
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
                {factura()?.numero_factura
                  ? `Factura ${factura()!.numero_factura}`
                  : "Factura (vista previa preliminar)"}
              </h6>
              <StatusChip
                label={facturaBadge().label}
                toneClass={facturaBadge().toneClass}
              />
            </div>
            <div class="small-text" style={{ opacity: "0.75" }}>
              {estadoCobro() === "Preliminar"
                ? "La factura se emite automáticamente al completar el Check-out + POD en Almacén."
                : factura()?.referencia_pago
                  ? `Referencia de pago: ${factura()!.referencia_pago}`
                  : factura()?.motivo_estado
                    ? `Motivo registrado: ${factura()!.motivo_estado}`
                    : `Emitida el ${formatDateTime(factura()?.fecha_emision)}`}
            </div>
          </div>

          <div class="row small-space wrap">
            <Show
              when={
                props.onOpenFacturaPdf &&
                (envio().estado === "EntregadoPOD" ||
                  estadoCobro() !== "Preliminar")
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
              <Show when={estadoCobro() === "Emitida"}>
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
                  (estadoCobro() === "Pagada" || estadoCobro() === "Anulada")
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
          factura()?.numero_factura
            ? `Factura ${factura()!.numero_factura}`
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
