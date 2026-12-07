import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import {
  api,
  ApiError,
  descargarArchivo,
  verArchivo,
  type ClienteEnvioDetalle,
  type EntidadArchivo,
  type EstadoCobroFactura,
  type Geocerca,
  type TipoDocumentoEnvio,
} from "@api/index";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import EntityHeaderCard from "@components/ui/EntityHeaderCard";
import Modal from "@components/ui/Modal";
import PdfDropzone from "@components/ui/PdfDropzone";
import PrintPreviewModal from "@components/ui/PrintPreviewModal";
import StatusChip from "@components/ui/StatusChip";
import TimelineList from "@components/ui/TimelineList";
import {
  formatDateTime,
  formatKg,
  formatShortDateTime,
  formatUsd,
} from "@lib/format";
import {
  ENVIO_STATUS_META,
  FACTURA_STATUS_META,
  TIPO_DOC_LABELS,
} from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  envioId: string;
  initialEnvio?: ClienteEnvioDetalle;
  geocercas?: Geocerca[];
}

const DOC_TONE_CLASS: Record<TipoDocumentoEnvio, string> = {
  contrato: "primary-container",
  doc_cliente: "secondary-container",
  otro: "surface-container-highest",
};

export default function ClienteEnvioDetalleView(props: Props) {
  const user = useState(sessionStore);
  const [detalle, setDetalle] = createSignal<ClienteEnvioDetalle | null>(
    () => props.initialEnvio ?? null,
  );
  const [geocercas, setGeocercas] = createSignal<Geocerca[]>(
    () => props.geocercas ?? [],
  );
  const [loading, setLoading] = createSignal(() => !props.initialEnvio);
  const [notFound, setNotFound] = createSignal(false);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  // Modal subir documento cliente
  const [uploadOpen, setUploadOpen] = createSignal(false);
  const [docNombre, setDocNombre] = createSignal("");
  const [docFile, setDocFile] = createSignal<File | null>(null);
  const [uploadError, setUploadError] = createSignal<string | null>(null);
  const [uploading, setUploading] = createSignal(false);

  // Modal factura compacta PDF
  const [invoiceOpen, setInvoiceOpen] = createSignal(false);

  onSettled(() => {
    if (!props.envioId) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    void Promise.all([
      api.cliente.obtenerEnvio(props.envioId),
      api.catalogos.geocercas.listar().catch(() => [] as Geocerca[]),
    ])
      .then(([data, geos]) => {
        setDetalle(data);
        setGeocercas(geos);
        setNotFound(false);
      })
      .catch((err) => {
        if (err instanceof ApiError && (err.status === 404 || err.status === 403)) {
          setNotFound(true);
        } else {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "No se pudo cargar el detalle del envío.",
          );
        }
      })
      .finally(() => {
        setLoading(false);
      });
  });

  const handleView = async (
    entidad: EntidadArchivo,
    id: number,
    nombreSugerido?: string,
  ) => {
    try {
      await verArchivo(entidad, id, nombreSugerido);
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : "No se pudo abrir el archivo.",
        "error",
      );
    }
  };

  const handleDownload = async (
    entidad: EntidadArchivo,
    id: number,
    nombreSugerido?: string,
  ) => {
    try {
      await descargarArchivo(entidad, id, nombreSugerido);
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : "No se pudo descargar el archivo.",
        "error",
      );
    }
  };

  const handleUploadDoc = async (event: SubmitEvent) => {
    event.preventDefault();
    const d = detalle();
    if (!d) return;
    setUploadError(null);
    const file = docFile();
    if (!docNombre().trim() || !file) {
      setUploadError(
        "Ingresa un nombre descriptivo y selecciona un archivo PDF.",
      );
      return;
    }
    setUploading(true);
    try {
      const updated = await api.cliente.subirDocumento(d.envio.id_envio, {
        nombre_archivo: docNombre().trim(),
        archivo_pdf: file,
      });
      setDetalle(updated);
      setUploadOpen(false);
      setDocNombre("");
      setDocFile(null);
      notify("Documento adjuntado correctamente al envío.", "primary");
    } catch (err) {
      setUploadError(
        err instanceof ApiError
          ? err.message
          : "No se pudo subir el documento.",
      );
    } finally {
      setUploading(false);
    }
  };

  const podMovimiento = createMemo(() => {
    const d = detalle();
    if (!d) return null;
    return (
      d.movimientos_almacen.find(
        (m) => m.tipo_movimiento === "Check-out POD",
      ) ?? null
    );
  });

  return (
    <Show
      when={!loading()}
      fallback={
        <article class="no-elevate border small-round padding surface-container-lowest">
          <div class="center-align small-text">
            Cargando seguimiento del envío...
          </div>
        </article>
      }
    >
      <Show
        when={!notFound() && detalle()}
        fallback={
          <article class="no-elevate border small-round padding surface-container-lowest">
            <Show when={loadError()}>
              {(msg) => <AlertBanner tone="error" message={msg()} />}
            </Show>
            <EmptyState
              icon="inventory_2"
              title="Envío no encontrado"
              description="El envío solicitado no existe o no pertenece a tu cuenta empresarial."
              action={
                <a href="/cliente/envios" class="button primary small-round">
                  <i>arrow_back</i>
                  <span>Volver a mis envíos</span>
                </a>
              }
            />
          </article>
        }
      >
        {(d) => {
          const env = () => d().envio;
          const statusMeta = () => ENVIO_STATUS_META[env().estado];
          const estadoCobro = (): EstadoCobroFactura =>
            env().estado_cobro ?? "Preliminar";
          const facturaMeta = () => FACTURA_STATUS_META[estadoCobro()];
          const isClosed = () =>
            env().estado === "EntregadoPOD" || env().estado === "Cancelado";
          const canPrintInvoice = () =>
            env().estado === "EntregadoPOD" || estadoCobro() !== "Preliminar";
          const gastosFacturables = () =>
            d().gastos.filter((g) => g.es_facturable_cliente);
          const precioAcordado = () => env().precio_acordado_usd ?? 0;
          const totalImprevistos = () =>
            env().total_imprevistos_facturables_usd ??
            gastosFacturables().reduce((sum, g) => sum + g.monto_usd, 0);
          const totalFinal = () =>
            env().total_final_usd ?? precioAcordado() + totalImprevistos();

          const headerSubtitle = () => {
            const e = env();
            const routeLabel = d().ruta
              ? `${d().ruta.codigo} · ${d().ruta.nombre}`
              : e.ruta_codigo;
            const opLabel =
              e.tipo_operacion === "Importacion"
                ? "Importación"
                : "Exportación";
            return `${routeLabel} · ${opLabel} (${e.modalidad}) · ${formatKg(e.peso_kg, true)} kg · ${e.cantidad_bultos} bultos`;
          };

          const hasPodDownload = () =>
            Boolean(env().entregado && podMovimiento()?.id_movimiento);

          return (
            <div class="lc-stack">
              {/* Cabecera de estado y acciones del cliente */}
              <EntityHeaderCard
                title={env().codigo_seguimiento}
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
                      disabled={!hasPodDownload()}
                      title={
                        hasPodDownload()
                          ? "Descargar comprobante POD"
                          : "Disponible una vez completada la entrega final (POD)"
                      }
                      onClick={() => {
                        const mov = podMovimiento();
                        if (mov) {
                          void handleDownload(
                            "pod",
                            mov.id_movimiento,
                            `POD-${env().codigo_seguimiento}.pdf`,
                          );
                        }
                      }}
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
                id={`cliente-envio-map-${env().id_envio}`}
                title="Ubicación y recorrido en vivo"
                height="340px"
                rutas={d().ruta ? [d().ruta] : []}
                geocercas={geocercas()}
                viajes={d().viaje ? [d().viaje!] : []}
                fallbackRuta={d().ruta}
                envioEstado={env().estado}
              />

              {/* Dos columnas: Timeline + Finanzas cliente | POD + Documentos */}
              <div class="grid" style={{ "align-items": "start" }}>
                {/* Izquierda */}
                <div class="s7">
                  <div class="lc-stack">
                    {/* Timeline público */}
                    <article class="no-elevate border small-round padding surface-container-lowest">
                      <h6 class="no-margin bold">
                        Seguimiento cronológico ({d().hitos.length})
                      </h6>
                      <div class="small-space" />
                      <TimelineList
                        hitos={d().hitos}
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
                              {env().numero_factura
                                ? `Liquidación · ${env().numero_factura}`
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
                              {formatUsd(precioAcordado())}
                            </div>
                          </article>
                        </div>
                        <div class="s4">
                          <article class="no-elevate border small-round small-padding surface-container-low no-margin">
                            <div class="small-text" style={{ opacity: "0.75" }}>
                              Imprevistos con respaldo
                            </div>
                            <div class="bold" style={{ "font-size": "1.05rem" }}>
                              {formatUsd(totalImprevistos())}
                            </div>
                          </article>
                        </div>
                        <div class="s4">
                          <article class="no-elevate border small-round small-padding primary-container no-margin">
                            <div class="small-text" style={{ opacity: "0.85" }}>
                              Total a pagar
                            </div>
                            <div class="bold" style={{ "font-size": "1.05rem" }}>
                              {formatUsd(totalFinal())}
                            </div>
                          </article>
                        </div>
                      </div>

                      <Show when={gastosFacturables().length > 0}>
                        <div class="small-space" />
                        <div
                          class="small-text bold"
                          style={{ "margin-block-end": "0.4rem" }}
                        >
                          Detalle de imprevistos facturables
                        </div>
                        <div class="lc-stack" style={{ gap: "0.45rem" }}>
                          <For each={gastosFacturables()}>
                            {(gasto) => (
                              <div class="border small-round small-padding surface-container-low row small-space">
                                <div class="max">
                                  <div class="small-text bold">
                                    {gasto.concepto}
                                  </div>
                                  <Show when={gasto.ruta_respaldo}>
                                    <a
                                      href="#respaldo"
                                      class="small-text primary-text"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        void handleView(
                                          "gasto",
                                          gasto.id_gasto,
                                          `respaldo-${gasto.id_gasto}.pdf`,
                                        );
                                      }}
                                    >
                                      Ver respaldo
                                    </a>
                                  </Show>
                                </div>
                                <div class="bold">
                                  {formatUsd(gasto.monto_usd)}
                                </div>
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
                        when={env().entregado}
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
                            <Show when={podMovimiento()}>
                              {(mov) => (
                                <button
                                  type="button"
                                  class="primary small small-round no-margin"
                                  onClick={() =>
                                    void handleView(
                                      "pod",
                                      mov().id_movimiento,
                                      `POD-${env().codigo_seguimiento}.pdf`,
                                    )
                                  }
                                >
                                  <i>visibility</i>
                                  <span>Ver POD</span>
                                </button>
                              )}
                            </Show>
                          }
                        >
                          <div class="small-text">
                            Receptor:{" "}
                            <strong>
                              {env().receptor_entrega ??
                                podMovimiento()?.receptor_entrega ??
                                "Confirmado"}
                            </strong>
                          </div>
                          <div class="small-text">
                            Fecha:{" "}
                            {formatDateTime(
                              env().fecha_entrega ??
                                podMovimiento()?.fecha_hora,
                            )}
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
                          Documentos ({d().documentos.length})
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
                        when={d().documentos.length > 0}
                        fallback={
                          <EmptyState
                            compact
                            icon="description"
                            title="No hay documentos cargados todavía."
                          />
                        }
                      >
                        <div class="lc-stack" style={{ gap: "0.5rem" }}>
                          <For each={d().documentos}>
                            {(doc) => (
                              <div class="border small-round small-padding surface-container-low row small-space">
                                <i class="primary-text">description</i>
                                <div
                                  class="max"
                                  style={{ "min-inline-size": "0" }}
                                >
                                  <div
                                    class="row tiny-space wrap"
                                    style={{ "align-items": "center" }}
                                  >
                                    <span class="small-text bold lc-truncate">
                                      {doc.nombre_archivo}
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
                                    {formatDateTime(doc.fecha_subida)}
                                  </div>
                                </div>
                                <Show when={doc.ruta_archivo}>
                                  <div class="row no-space" style={{ gap: "0.15rem" }}>
                                    <button
                                      type="button"
                                      class="circle transparent small no-margin"
                                      title="Ver documento"
                                      onClick={() =>
                                        void handleView(
                                          "documento",
                                          doc.id_documento,
                                          doc.nombre_archivo,
                                        )
                                      }
                                    >
                                      <i>visibility</i>
                                    </button>
                                    <button
                                      type="button"
                                      class="circle transparent small no-margin"
                                      title="Descargar documento"
                                      onClick={() =>
                                        void handleDownload(
                                          "documento",
                                          doc.id_documento,
                                          doc.nombre_archivo,
                                        )
                                      }
                                    >
                                      <i>download</i>
                                    </button>
                                  </div>
                                </Show>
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
                      <span>
                        {uploading() ? "Subiendo..." : "Subir documento"}
                      </span>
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

              {/* Modal factura compacta PDF + portal de impresión (estrictamente sanitizada) */}
              <Show when={canPrintInvoice()}>
                <PrintPreviewModal
                  open={invoiceOpen()}
                  onClose={() => setInvoiceOpen(false)}
                  title={`Factura · ${env().numero_factura ?? `FAC-${env().codigo_seguimiento}`}`}
                  subtitle="Formato compacto media carta (5.5 × 8.5 in) listo para imprimir o guardar en PDF"
                  renderDocument={() => {
                    const numFac =
                      env().numero_factura ??
                      `FAC-${env().codigo_seguimiento}`;
                    const opText =
                      env().tipo_operacion === "Importacion"
                        ? "Importación"
                        : "Exportación";
                    return (
                      <div class="lc-invoice-sheet">
                        <div class="lc-invoice-header">
                          <div>
                            <div
                              style={{
                                "font-weight": "700",
                                "font-size": "9.5pt",
                                color: "#132118",
                              }}
                            >
                              LOGICORP INTERNATIONAL S.R.L.
                            </div>
                            <div style={{ "font-size": "7.2pt", color: "#4b554e" }}>
                              NIT 1029384756 · CFS El Alto, La Paz ·
                              cobranzas@logicorp.bo
                            </div>
                          </div>
                          <div style={{ "text-align": "right" }}>
                            <div
                              style={{
                                "font-size": "7pt",
                                "font-weight": "700",
                                color: "#1b6d3c",
                                "text-transform": "uppercase",
                              }}
                            >
                              Factura
                            </div>
                            <div
                              style={{ "font-weight": "700", "font-size": "9.5pt" }}
                            >
                              {numFac}
                            </div>
                            <div style={{ "font-size": "7.2pt", color: "#4b554e" }}>
                              Estado: <strong>{estadoCobro()}</strong>
                            </div>
                          </div>
                        </div>

                        <div class="lc-invoice-grid">
                          <div>
                            <div
                              style={{
                                "font-size": "6.8pt",
                                color: "#556158",
                                "font-weight": "600",
                              }}
                            >
                              CLIENTE
                            </div>
                            <div style={{ "font-weight": "700", color: "#132118" }}>
                              {user()?.nombre ?? "Cliente LogiCorp"}
                            </div>
                            <div style={{ color: "#4b554e" }}>
                              {user()?.correo ?? ""}
                            </div>
                          </div>
                          <div>
                            <div
                              style={{
                                "font-size": "6.8pt",
                                color: "#556158",
                                "font-weight": "600",
                              }}
                            >
                              REFERENCIA
                            </div>
                            <div>
                              <strong>Envío:</strong> {env().codigo_seguimiento}
                            </div>
                            <div style={{ color: "#4b554e" }}>
                              Fecha: {formatShortDateTime(env().fecha_creacion)}
                            </div>
                          </div>
                          <div>
                            <div
                              style={{
                                "font-size": "6.8pt",
                                color: "#556158",
                                "font-weight": "600",
                              }}
                            >
                              RUTA Y MODALIDAD
                            </div>
                            <div>
                              {d().ruta.codigo} · {d().ruta.nombre}
                            </div>
                            <div style={{ color: "#4b554e" }}>
                              {opText} · {env().modalidad} ·{" "}
                              {formatKg(env().peso_kg, true)} kg (
                              {env().cantidad_bultos} bultos)
                            </div>
                          </div>
                          <div>
                            <div
                              style={{
                                "font-size": "6.8pt",
                                color: "#556158",
                                "font-weight": "600",
                              }}
                            >
                              ENTREGA (POD)
                            </div>
                            <Show
                              when={env().entregado}
                              fallback={
                                <div style={{ color: "#4b554e" }}>
                                  Pendiente de entrega
                                </div>
                              }
                            >
                              <div>{env().receptor_entrega ?? "Confirmada"}</div>
                              <div style={{ color: "#4b554e" }}>
                                {formatShortDateTime(env().fecha_entrega)}
                              </div>
                            </Show>
                          </div>
                        </div>

                        <table class="lc-invoice-table">
                          <thead>
                            <tr>
                              <th style={{ "text-align": "left" }}>Concepto</th>
                              <th style={{ width: "28%", "text-align": "right" }}>
                                Importe (USD)
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td>
                                <div style={{ "font-weight": "600" }}>
                                  Flete internacional ({env().modalidad}):{" "}
                                  {d().ruta.codigo}
                                </div>
                                <div
                                  style={{ "font-size": "7.2pt", color: "#556158" }}
                                >
                                  Tarifa acordada
                                  {d().viaje
                                    ? ` · Viaje ${d().viaje!.codigo} (${d().viaje!.nro_crt})`
                                    : ""}
                                </div>
                              </td>
                              <td
                                style={{
                                  "text-align": "right",
                                  "font-weight": "600",
                                }}
                              >
                                {formatUsd(precioAcordado())}
                              </td>
                            </tr>
                            <For each={gastosFacturables()}>
                              {(gasto) => (
                                <tr>
                                  <td>{gasto.concepto}</td>
                                  <td
                                    style={{
                                      "text-align": "right",
                                      "font-weight": "600",
                                    }}
                                  >
                                    {formatUsd(gasto.monto_usd)}
                                  </td>
                                </tr>
                              )}
                            </For>
                          </tbody>
                        </table>

                        <div class="lc-invoice-totals">
                          <div class="lc-invoice-total-row">
                            <span style={{ color: "#4b554e" }}>
                              Subtotal flete
                            </span>
                            <span>{formatUsd(precioAcordado())}</span>
                          </div>
                          <Show when={totalImprevistos() > 0}>
                            <div class="lc-invoice-total-row">
                              <span style={{ color: "#4b554e" }}>
                                Imprevistos facturables
                              </span>
                              <span>{formatUsd(totalImprevistos())}</span>
                            </div>
                          </Show>
                          <div class="lc-invoice-total-row lc-invoice-total-final">
                            <span>TOTAL (USD)</span>
                            <span style={{ color: "#1b6d3c" }}>
                              {formatUsd(totalFinal())}
                            </span>
                          </div>
                        </div>

                        <div class="lc-invoice-footer">
                          <span>
                            Comprobante generado dinámicamente · No requiere firma
                          </span>
                          <span>
                            {numFac} · {env().codigo_seguimiento}
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
              </Show>
            </div>
          );
        }}
      </Show>
    </Show>
  );
}
