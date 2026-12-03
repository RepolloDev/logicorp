import { createMemo, createSignal, For, Show } from "solid-js";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import FacturaServicioTemplate from "@components/print/FacturaServicioTemplate";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import EntityHeaderCard from "@components/ui/EntityHeaderCard";
import Modal from "@components/ui/Modal";
import PdfDropzone from "@components/ui/PdfDropzone";
import PrintPreviewModal from "@components/ui/PrintPreviewModal";
import StatusChip from "@components/ui/StatusChip";
import TimelineList from "@components/ui/TimelineList";
import { DataClientError, dataMiddleware } from "@data/index";
import type {
  ClienteEnvioDetalle,
  EnvioDetalle,
  Geocerca,
  TipoDocumentoEnvio,
} from "@data/types";
import { formatDateTime, formatKg, formatUsd } from "@lib/format";
import {
  ENVIO_STATUS_META,
  FACTURA_STATUS_META,
  TIPO_DOC_LABELS,
} from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  initialEnvio: ClienteEnvioDetalle;
  geocercas: Geocerca[];
}

const DOC_TONE_CLASS: Record<TipoDocumentoEnvio, string> = {
  contrato: "primary-container",
  doc_cliente: "secondary-container",
  otro: "surface-container-highest",
};

export default function ClienteEnvioDetalleView(props: Props) {
  const user = useState(sessionStore);
  const [envio, setEnvio] = createSignal<ClienteEnvioDetalle>(
    () => props.initialEnvio,
  );

  // Modal subir documento cliente
  const [uploadOpen, setUploadOpen] = createSignal(false);
  const [docNombre, setDocNombre] = createSignal("");
  const [docFile, setDocFile] = createSignal<File | null>(null);
  const [uploadError, setUploadError] = createSignal<string | null>(null);
  const [uploading, setUploading] = createSignal(false);

  // Modal factura compacta PDF
  const [invoiceOpen, setInvoiceOpen] = createSignal(false);

  const statusMeta = createMemo(() => ENVIO_STATUS_META[envio().estado]);
  const facturaMeta = createMemo(
    () => FACTURA_STATUS_META[envio().factura.estadoCobro],
  );
  const isClosed = createMemo(
    () => envio().estado === "EntregadoPOD" || envio().estado === "Cancelado",
  );
  const canPrintInvoice = createMemo(
    () =>
      envio().estado === "EntregadoPOD" ||
      envio().factura.estadoCobro !== "Preliminar",
  );

  const headerSubtitle = createMemo(() => {
    const e = envio();
    const routeLabel = e.ruta
      ? `${e.ruta.codigo} · ${e.ruta.nombre}`
      : e.rutaCodigo;
    const opLabel =
      e.tipoOperacion === "Importacion" ? "Importación" : "Exportación";
    return `${routeLabel} · ${opLabel} (${e.modalidad}) · ${formatKg(e.pesoKg, true)} kg · ${e.bultos} bultos`;
  });

  // Adaptador estrictamente sanitizado para reutilizar FacturaServicioTemplate (cero costos internos)
  const printableEnvio = createMemo<EnvioDetalle>(() => {
    const e = envio();
    return {
      ...e,
      piUsd: 0,
      gastos: e.gastosFacturables,
      movimientosAlmacen: [],
      factura: {
        ...e.factura,
        costoInternoUsd: 0,
      },
    };
  });

  const handleUploadDoc = async (event: SubmitEvent) => {
    event.preventDefault();
    setUploadError(null);
    if (!docNombre().trim() || !docFile()) {
      setUploadError(
        "Ingresa un nombre descriptivo y selecciona un archivo PDF.",
      );
      return;
    }
    setUploading(true);
    try {
      const updated = await dataMiddleware.cliente.subirDocumento(
        envio().id,
        {
          nombre_archivo: docNombre(),
          archivoFile: docFile(),
        },
        user().clienteId ?? envio().cliente?.id ?? null,
      );
      setEnvio(updated);
      setUploadOpen(false);
      setDocNombre("");
      setDocFile(null);
      notify("Documento adjuntado correctamente al envío.", "primary");
    } catch (err) {
      setUploadError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo subir el documento.",
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div class="lc-stack">
      {/* Cabecera de estado y acciones del cliente */}
      <EntityHeaderCard
        title={envio().codigo}
        subtitle={headerSubtitle()}
        badges={
          <StatusChip
            label={statusMeta().label}
            toneClass={statusMeta().toneClass}
            size="sm"
          />
        }
        actions={
          <>
            <button
              type="button"
              class="border small small-round no-margin"
              disabled={!envio().pod.entregado}
              title={
                envio().pod.entregado
                  ? `Descargar ${envio().pod.archivoNombre ?? "POD"}`
                  : "Disponible una vez completada la entrega final (POD)"
              }
              onClick={() =>
                notify(
                  `Descargando comprobante POD (${envio().pod.archivoNombre ?? "POD.pdf"})...`,
                  "primary",
                )
              }
            >
              <i>download</i>
              <span>Descargar POD</span>
            </button>

            <Show when={canPrintInvoice()}>
              <button
                type="button"
                class="primary small small-round no-margin"
                onClick={() => setInvoiceOpen(true)}
              >
                <i>receipt_long</i>
                <span>Ver factura (PDF)</span>
              </button>
            </Show>
          </>
        }
      />

      {/* Mapa en vivo del envío */}
      <LogisticsLiveMap
        id={`cliente-envio-map-${envio().id}`}
        title="Ubicación y recorrido en vivo"
        height="340px"
        rutas={envio().ruta ? [envio().ruta!] : []}
        geocercas={props.geocercas}
        viajes={envio().viaje ? [envio().viaje!] : []}
        fallbackRuta={envio().ruta}
        envioEstado={envio().estado}
      />

      {/* Dos columnas: Timeline + Finanzas cliente | POD + Documentos */}
      <div class="grid" style={{ "align-items": "start" }}>
        {/* Izquierda */}
        <div class="s7">
          <div class="lc-stack">
            {/* Timeline público */}
            <article class="no-elevate border small-round padding surface-container-lowest">
              <h6 class="no-margin bold">
                Seguimiento cronológico ({envio().hitos.length})
              </h6>
              <div class="small-space" />
              <TimelineList
                hitos={envio().hitos}
                emptyMessage="Aún no hay hitos públicos registrados."
              />
            </article>

            {/* Resumen de facturación al cliente (solo PPI + imprevistos facturables) */}
            <article class="no-elevate border small-round padding surface-container-lowest">
              <div
                class="row small-space wrap"
                style={{
                  "justify-content": "space-between",
                  "margin-block-end": "0.75rem",
                }}
              >
                <div>
                  <div
                    class="row small-space wrap"
                    style={{ "align-items": "center" }}
                  >
                    <h6 class="no-margin bold">
                      {envio().factura.numeroFactura
                        ? `Liquidación · ${envio().factura.numeroFactura}`
                        : "Resumen de tarifa acordada"}
                    </h6>
                    <StatusChip
                      label={facturaMeta().label}
                      toneClass={facturaMeta().toneClass}
                      size="sm"
                    />
                  </div>
                  <div class="small-text" style={{ opacity: "0.72" }}>
                    Estado de cobro del servicio
                  </div>
                </div>
                <Show when={canPrintInvoice()}>
                  <button
                    type="button"
                    class="border small small-round no-margin"
                    onClick={() => setInvoiceOpen(true)}
                  >
                    <i>print</i>
                    <span>Imprimir PDF</span>
                  </button>
                </Show>
              </div>

              <div class="grid">
                <div class="s4">
                  <article class="no-elevate border small-round small-padding surface-container-low no-margin">
                    <div class="small-text" style={{ opacity: "0.75" }}>
                      Flete acordado
                    </div>
                    <div class="bold" style={{ "font-size": "1.05rem" }}>
                      {formatUsd(envio().factura.precioAcordadoUsd)}
                    </div>
                  </article>
                </div>
                <div class="s4">
                  <article class="no-elevate border small-round small-padding surface-container-low no-margin">
                    <div class="small-text" style={{ opacity: "0.75" }}>
                      Imprevistos con respaldo
                    </div>
                    <div class="bold" style={{ "font-size": "1.05rem" }}>
                      {formatUsd(envio().factura.totalImprevistosUsd)}
                    </div>
                  </article>
                </div>
                <div class="s4">
                  <article class="no-elevate border small-round small-padding primary-container no-margin">
                    <div class="small-text" style={{ opacity: "0.85" }}>
                      Total a pagar
                    </div>
                    <div class="bold" style={{ "font-size": "1.05rem" }}>
                      {formatUsd(envio().factura.totalFinalUsd)}
                    </div>
                  </article>
                </div>
              </div>

              <Show when={envio().gastosFacturables.length > 0}>
                <div class="small-space" />
                <div
                  class="small-text bold"
                  style={{ "margin-block-end": "0.4rem" }}
                >
                  Detalle de imprevistos facturables
                </div>
                <div class="lc-stack" style={{ gap: "0.45rem" }}>
                  <For each={envio().gastosFacturables}>
                    {(gasto) => (
                      <div class="border small-round small-padding surface-container-low row small-space">
                        <div class="max">
                          <div class="small-text bold">{gasto.concepto}</div>
                          <Show when={gasto.archivoRespaldo}>
                            {(file) => (
                              <a
                                href="#respaldo"
                                class="small-text primary-text"
                                onClick={(e) => {
                                  e.preventDefault();
                                  notify(
                                    `Descargando respaldo ${file()}...`,
                                    "primary",
                                  );
                                }}
                              >
                                Descargar respaldo ({file()})
                              </a>
                            )}
                          </Show>
                        </div>
                        <div class="bold">{formatUsd(gasto.montoUsd)}</div>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </article>
          </div>
        </div>

        {/* Derecha */}
        <div class="s5">
          <div class="lc-stack">
            {/* Prueba de entrega (POD) */}
            <article class="no-elevate border small-round padding surface-container-lowest">
              <h6 class="no-margin bold">Prueba de Entrega (POD)</h6>
              <div class="small-space" />

              <Show
                when={envio().pod.entregado}
                fallback={
                  <AlertBanner
                    tone="neutral"
                    icon="hourglass_top"
                    message="El comprobante POD estará disponible aquí en cuanto se complete la entrega en almacén destino."
                  />
                }
              >
                <AlertBanner
                  tone="primary"
                  icon="verified"
                  title="Entrega confirmada"
                  action={
                    <button
                      type="button"
                      class="primary small small-round no-margin"
                      onClick={() =>
                        notify(
                          `Descargando ${envio().pod.archivoNombre ?? "POD.pdf"}...`,
                          "primary",
                        )
                      }
                    >
                      <i>download</i>
                      <span>Descargar POD</span>
                    </button>
                  }
                >
                  <div class="small-text">
                    Receptor: <strong>{envio().pod.receptor}</strong>
                  </div>
                  <div class="small-text">
                    Fecha: {formatDateTime(envio().pod.fechaHora)}
                  </div>
                </AlertBanner>
              </Show>
            </article>

            {/* Documentos visibles para el cliente */}
            <article class="no-elevate border small-round padding surface-container-lowest">
              <div
                class="row small-space"
                style={{
                  "justify-content": "space-between",
                  "margin-block-end": "0.75rem",
                }}
              >
                <h6 class="no-margin bold">
                  Documentos ({envio().documentos.length})
                </h6>
                <Show when={!isClosed()}>
                  <button
                    type="button"
                    class="border small small-round no-margin"
                    onClick={() => {
                      setUploadError(null);
                      setDocNombre("");
                      setDocFile(null);
                      setUploadOpen(true);
                    }}
                  >
                    <i>upload_file</i>
                    <span>Subir PDF</span>
                  </button>
                </Show>
              </div>

              <Show
                when={envio().documentos.length > 0}
                fallback={
                  <EmptyState
                    compact
                    icon="description"
                    title="No hay documentos cargados todavía."
                  />
                }
              >
                <div class="lc-stack" style={{ gap: "0.5rem" }}>
                  <For each={envio().documentos}>
                    {(doc) => (
                      <div class="border small-round small-padding surface-container-low row small-space">
                        <i class="primary-text">description</i>
                        <div class="max" style={{ "min-inline-size": "0" }}>
                          <div
                            class="row tiny-space wrap"
                            style={{ "align-items": "center" }}
                          >
                            <span class="small-text bold lc-truncate">
                              {doc.nombreArchivo}
                            </span>
                            <StatusChip
                              label={TIPO_DOC_LABELS[doc.tipo]}
                              toneClass={DOC_TONE_CLASS[doc.tipo]}
                              size="sm"
                            />
                          </div>
                          <div
                            class="small-text lc-truncate"
                            style={{ opacity: "0.72" }}
                          >
                            {doc.archivoReal}
                          </div>
                        </div>
                        <button
                          type="button"
                          class="circle transparent small no-margin"
                          title="Descargar documento"
                          onClick={() =>
                            notify(
                              `Descargando ${doc.archivoReal}...`,
                              "primary",
                            )
                          }
                        >
                          <i>download</i>
                        </button>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </article>
          </div>
        </div>
      </div>

      {/* Modal subir documento del cliente */}
      <Modal
        open={uploadOpen()}
        onClose={() => setUploadOpen(false)}
        title="Subir documento comercial"
        subtitle="Adjunta Packing List, factura comercial u otro respaldo en PDF"
        width="32rem"
        footer={
          <>
            <button
              type="button"
              class="border small small-round"
              disabled={uploading()}
              onClick={() => setUploadOpen(false)}
            >
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              form="form-cli-subir-doc"
              class="primary small small-round"
              disabled={uploading()}
            >
              <i>upload_file</i>
              <span>{uploading() ? "Subiendo..." : "Subir documento"}</span>
            </button>
          </>
        }
      >
        <form
          id="form-cli-subir-doc"
          class="lc-form-stack"
          onSubmit={(e) => void handleUploadDoc(e)}
        >
          <Show when={uploadError()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <div class="field label prefix border small-round no-margin">
            <i>description</i>
            <input
              id="cli-doc-nombre"
              type="text"
              placeholder=" "
              required
              class={{ active: Boolean(docNombre()) }}
              value={docNombre()}
              onInput={(e) => setDocNombre(e.currentTarget.value)}
            />
            <label
              for="cli-doc-nombre"
              class={{ active: Boolean(docNombre()) }}
            >
              Nombre descriptivo del documento *
            </label>
          </div>

          <PdfDropzone
            label="Arrastra tu archivo PDF aquí"
            helper="o haz clic para elegir desde tu equipo (PDF, máx. 5 MB)"
            file={docFile()}
            accept=".pdf,application/pdf"
            maxSizeMb={5}
            onChange={(file) => setDocFile(file)}
          />
        </form>
      </Modal>

      {/* Modal factura compacta PDF + portal de impresión */}
      <Show when={canPrintInvoice()}>
        <PrintPreviewModal
          open={invoiceOpen()}
          onClose={() => setInvoiceOpen(false)}
          title={`Factura · ${envio().factura.numeroFactura ?? `FAC-${envio().codigo}`}`}
          subtitle="Formato compacto media carta (5.5 × 8.5 in) listo para imprimir o guardar en PDF"
          renderDocument={() => (
            <FacturaServicioTemplate envio={printableEnvio()} />
          )}
        />
      </Show>
    </div>
  );
}
