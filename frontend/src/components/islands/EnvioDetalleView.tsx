import { createMemo, createSignal, Match, Show, Switch } from "solid-js";
import TabAduana from "@components/envios/TabAduana";
import TabAlmacenPod from "@components/envios/TabAlmacenPod";
import TabDocumentosFinanzas from "@components/envios/TabDocumentosFinanzas";
import TabTimeline from "@components/envios/TabTimeline";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import FacturaServicioTemplate from "@components/print/FacturaServicioTemplate";
import PrintPreviewModal from "@components/ui/PrintPreviewModal";
import ReasonModal from "@components/ui/ReasonModal";
import StatusChip from "@components/ui/StatusChip";
import { DataClientError, dataMiddleware } from "@data/index";
import type { EnvioDetalle, Geocerca } from "@data/types";
import { formatDateTime, formatKg } from "@lib/format";
import {
  CLIENT_STATUS_META,
  ENVIO_STATUS_META,
  VIAJE_STATUS_META,
} from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

type TabId = "timeline" | "aduana" | "finanzas" | "almacen";
type StateAction = "pausar" | "reanudar" | "cancelar";

interface Props {
  initialEnvio: EnvioDetalle;
  geocercas: Geocerca[];
}

export default function EnvioDetalleView(props: Props) {
  const user = useState(sessionStore);
  const [envio, setEnvio] = createSignal<EnvioDetalle>(
    () => props.initialEnvio,
  );
  const [activeTab, setActiveTab] = createSignal<TabId>("timeline");

  const [stateAction, setStateAction] = createSignal<StateAction | null>(null);
  const [motivo, setMotivo] = createSignal("");
  const [actionError, setActionError] = createSignal<string | null>(null);
  const [actionBusy, setActionBusy] = createSignal(false);

  const [invoicePreviewOpen, setInvoicePreviewOpen] = createSignal(false);

  const canOperate = createMemo(() =>
    ["admin", "operador_interno"].includes(user().rol),
  );

  const canGenerateInvoice = createMemo(
    () =>
      envio().estado === "EntregadoPOD" ||
      envio().factura.estadoCobro !== "Preliminar",
  );

  const invoiceNumber = createMemo(
    () => envio().factura.numeroFactura ?? `FAC-${envio().codigo}`,
  );

  const statusMeta = createMemo(() => ENVIO_STATUS_META[envio().estado]);

  // Se permite pausar en Registrado o VerificadoOrigen (siempre antes de iniciar viaje)
  const canPause = createMemo(
    () =>
      canOperate() &&
      (envio().estado === "Registrado" ||
        envio().estado === "VerificadoOrigen") &&
      envio().viaje?.estado !== "En Ruta",
  );
  const canResume = createMemo(
    () => canOperate() && envio().estado === "EnPausa",
  );
  const canCancel = createMemo(
    () =>
      canOperate() &&
      envio().estado !== "EntregadoPOD" &&
      envio().estado !== "Cancelado",
  );

  const openActionModal = (action: StateAction) => {
    setStateAction(action);
    setMotivo("");
    setActionError(null);
  };

  const handleConfirmAction = async (motivoText: string) => {
    const action = stateAction();
    if (!action) return;
    setActionError(null);

    if (!motivoText.trim()) {
      setActionError("Debes indicar un motivo obligatorio.");
      return;
    }

    setActionBusy(true);
    try {
      const updated =
        action === "pausar"
          ? await dataMiddleware.envios.pausar(envio().id, motivoText)
          : action === "reanudar"
            ? await dataMiddleware.envios.reanudar(envio().id, motivoText)
            : await dataMiddleware.envios.cancelar(envio().id, motivoText);

      setEnvio(updated);
      setStateAction(null);
      setMotivo("");
      notify(
        action === "pausar"
          ? `Envío ${updated.codigo} pausado.`
          : action === "reanudar"
            ? `Envío ${updated.codigo} reanudado.`
            : `Envío ${updated.codigo} cancelado.`,
        "primary",
      );
    } catch (err) {
      setActionError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo completar la acción.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const actionModalCopy = createMemo(() => {
    switch (stateAction()) {
      case "pausar":
        return {
          title: `Pausar envío ${envio().codigo}`,
          subtitle:
            "El envío pasará a En pausa antes de iniciar el viaje y no podrá despacharse hasta reanudarlo.",
          cta: "Confirmar pausa",
          tone: "primary" as const,
        };
      case "reanudar":
        return {
          title: `Reanudar envío ${envio().codigo}`,
          subtitle:
            "El envío recuperará su estado operativo previo para continuar el flujo.",
          cta: "Confirmar reanudación",
          tone: "primary" as const,
        };
      case "cancelar":
        return {
          title: `Cancelar envío ${envio().codigo}`,
          subtitle:
            "Esta acción libera viaje/bahía asignados y cierra el envío en auditoría.",
          cta: "Confirmar cancelación",
          tone: "error" as const,
        };
      default:
        return { title: "", subtitle: "", cta: "", tone: "primary" as const };
    }
  });

  return (
    <div class="lc-stack">
      {/* Barra superior de estado y acciones contextuales */}
      <article class="no-elevate border small-round padding surface-container-lowest">
        <div
          class="row small-space wrap"
          style={{ "justify-content": "space-between", "align-items": "center" }}
        >
          <div class="row small-space wrap" style={{ "align-items": "center" }}>
            <StatusChip
              label={statusMeta().label}
              toneClass={statusMeta().toneClass}
            />
            <span class="small-text" style={{ opacity: "0.75" }}>
              Creado el {formatDateTime(envio().fechaCreacion)}
            </span>
            <Show when={!canOperate()}>
              <StatusChip
                label="Solo lectura"
                toneClass="surface-container-highest"
                size="sm"
              />
            </Show>
          </div>

          <div class="row small-space wrap">
            <Show when={canGenerateInvoice()}>
              <button
                type="button"
                class="primary small small-round no-margin"
                onClick={() => setInvoicePreviewOpen(true)}
              >
                <i>receipt_long</i>
                <span>Generar factura (PDF)</span>
              </button>
            </Show>

            <Show when={envio().solicitudId}>
              {(solId) => (
                <a
                  href={`/solicitudes/${solId()}`}
                  class="button border small small-round no-margin"
                >
                  <i>request_quote</i>
                  <span>
                    Ver Solicitud ({envio().solicitudCodigo ?? "Acuerdo"})
                  </span>
                </a>
              )}
            </Show>

            <Show when={envio().viaje}>
              {(v) => (
                <a
                  href={`/viajes/${v().id}`}
                  class="button border small small-round no-margin"
                >
                  <i>route</i>
                  <span>Ver viaje ({v().codigo})</span>
                </a>
              )}
            </Show>

            <Show when={canPause()}>
              <button
                type="button"
                class="border small small-round no-margin"
                onClick={() => openActionModal("pausar")}
              >
                <i>pause_circle</i>
                <span>Pausar</span>
              </button>
            </Show>

            <Show when={canResume()}>
              <button
                type="button"
                class="primary small small-round no-margin"
                onClick={() => openActionModal("reanudar")}
              >
                <i>play_circle</i>
                <span>Reanudar</span>
              </button>
            </Show>

            <Show when={canCancel()}>
              <button
                type="button"
                class="border error-border error-text small small-round no-margin"
                onClick={() => openActionModal("cancelar")}
              >
                <i>cancel</i>
                <span>Cancelar</span>
              </button>
            </Show>
          </div>
        </div>
      </article>

      {/* 3 tarjetas de resumen: Cliente · Carga y ruta · Viaje asignado */}
      <div class="grid" style={{ "align-items": "stretch" }}>
        <div class="s4">
          <article
            class="no-elevate border small-round padding surface-container-lowest"
            style={{ "block-size": "100%" }}
          >
            <div class="row small-space">
              <span class="max small-text bold primary-text">CLIENTE</span>
              <Show when={envio().cliente}>
                {(cli) => {
                  const meta = CLIENT_STATUS_META[cli().estado];
                  return (
                    <StatusChip
                      label={meta.label}
                      toneClass={meta.toneClass}
                      size="sm"
                    />
                  );
                }}
              </Show>
            </div>
            <div class="tiny-space" />
            <div class="bold lc-truncate" title={envio().clienteNombre}>
              {envio().clienteNombre}
            </div>
            <Show
              when={envio().cliente}
              fallback={
                <div
                  class="small-text"
                  style={{ opacity: "0.72", "margin-block-start": "0.25rem" }}
                >
                  Cliente registrado en orden comercial
                </div>
              }
            >
              {(cli) => (
                <div
                  class="lc-stack small-text"
                  style={{
                    gap: "0.25rem",
                    "margin-block-start": "0.35rem",
                    opacity: "0.85",
                  }}
                >
                  <div>NIT / RUT: {cli().nitRut}</div>
                  <div>
                    Tel:{" "}
                    <a href={`tel:${cli().telefono}`} class="primary-text">
                      {cli().telefono}
                    </a>
                  </div>
                  <div class="lc-truncate" title={cli().correoContacto}>
                    {cli().correoContacto}
                  </div>
                </div>
              )}
            </Show>
          </article>
        </div>

        <div class="s4">
          <article
            class="no-elevate border small-round padding surface-container-lowest"
            style={{ "block-size": "100%" }}
          >
            <span class="small-text bold primary-text">CARGA Y RUTA</span>
            <div class="tiny-space" />
            <div
              class="bold lc-truncate"
              title={
                envio().ruta
                  ? `${envio().ruta!.codigo} · ${envio().ruta!.nombre}`
                  : envio().rutaCodigo
              }
            >
              {envio().ruta
                ? `${envio().ruta!.codigo} · ${envio().ruta!.nombre}`
                : envio().rutaCodigo}
            </div>
            <div
              class="lc-stack small-text"
              style={{
                gap: "0.25rem",
                "margin-block-start": "0.35rem",
                opacity: "0.85",
              }}
            >
              <div>
                {envio().tipoOperacion === "Importacion"
                  ? "Importación"
                  : "Exportación"}{" "}
                ·{" "}
                {envio().modalidad === "FCL"
                  ? "Camión completo exclusivo (FCL)"
                  : "Carga compartida consolidada (LCL)"}
              </div>
              <div>
                Peso bruto:{" "}
                <strong>{formatKg(envio().pesoKg, true)} kg</strong> ·{" "}
                <strong>{envio().bultos} bultos</strong>
              </div>
              <Show when={envio().ruta}>
                {(r) => (
                  <div
                    class="lc-truncate"
                    style={{ opacity: "0.75" }}
                    title={`${r().origen} a ${r().destino}`}
                  >
                    {r().origen} a {r().destino}
                  </div>
                )}
              </Show>
            </div>
          </article>
        </div>

        <div class="s4">
          <article
            class="no-elevate border small-round padding surface-container-lowest"
            style={{ "block-size": "100%" }}
          >
            <div class="row small-space">
              <span class="max small-text bold primary-text">
                VIAJE ASIGNADO
              </span>
              <Show when={envio().viaje}>
                {(v) => {
                  const meta = VIAJE_STATUS_META[v().estado];
                  return (
                    <StatusChip
                      label={meta.label}
                      toneClass={meta.toneClass}
                      size="sm"
                    />
                  );
                }}
              </Show>
            </div>
            <div class="tiny-space" />

            <Show
              when={envio().viaje}
              fallback={
                <div
                  class="lc-stack"
                  style={{ gap: "0.5rem", "margin-block-start": "0.25rem" }}
                >
                  <div class="small-text" style={{ opacity: "0.78" }}>
                    Sin viaje asignado todavía.
                  </div>
                  <div>
                    <a
                      href="/viajes"
                      class="button border small small-round no-margin"
                    >
                      <i>route</i>
                      <span>Ir a Viajes</span>
                    </a>
                  </div>
                </div>
              }
            >
              {(v) => (
                <div
                  class="lc-stack small-text"
                  style={{ gap: "0.3rem", opacity: "0.9" }}
                >
                  <div class="bold" style={{ "font-size": "0.9375rem" }}>
                    {v().codigo} · Camión {v().camionPlaca}
                  </div>
                  <div>Conductor: {v().conductorNombre}</div>
                  <div>
                    CRT: <strong>{v().nroCrt}</strong> · MIC/DTA:{" "}
                    <strong>{v().nroMicDta}</strong>
                  </div>
                  <div style={{ "margin-block-start": "0.35rem" }}>
                    <a
                      href={`/viajes/${v().id}`}
                      class="button border small small-round no-margin"
                    >
                      <i>route</i>
                      <span>Ver viaje</span>
                    </a>
                  </div>
                </div>
              )}
            </Show>
          </article>
        </div>
      </div>

      {/* Mapa interactivo de posición del envío */}
      <LogisticsLiveMap
        id={`envio-map-${envio().id}`}
        title="Mapa en vivo del envío"
        height="340px"
        rutas={envio().ruta ? [envio().ruta!] : []}
        geocercas={props.geocercas}
        viajes={envio().viaje ? [envio().viaje!] : []}
        fallbackRuta={envio().ruta}
        envioEstado={envio().estado}
      />

      {/* Navegación por 4 pestañas BeerCSS */}
      <article class="no-elevate border small-round no-padding surface-container-lowest">
        <div class="tabs left-align" role="tablist">
          <a
            role="tab"
            class={{ active: activeTab() === "timeline" }}
            aria-selected={activeTab() === "timeline" ? "true" : "false"}
            onClick={() => setActiveTab("timeline")}
          >
            <i>timeline</i>
            <span>Timeline de hitos ({envio().hitos.length})</span>
          </a>
          <a
            role="tab"
            class={{ active: activeTab() === "aduana" }}
            aria-selected={activeTab() === "aduana" ? "true" : "false"}
            onClick={() => setActiveTab("aduana")}
          >
            <i>gavel</i>
            <span>Expediente aduanero</span>
          </a>
          <a
            role="tab"
            class={{ active: activeTab() === "finanzas" }}
            aria-selected={activeTab() === "finanzas" ? "true" : "false"}
            onClick={() => setActiveTab("finanzas")}
          >
            <i>receipt_long</i>
            <span>
              Documentos y finanzas (
              {envio().documentos.length + envio().gastos.length})
            </span>
          </a>
          <a
            role="tab"
            class={{ active: activeTab() === "almacen" }}
            aria-selected={activeTab() === "almacen" ? "true" : "false"}
            onClick={() => setActiveTab("almacen")}
          >
            <i>warehouse</i>
            <span>Almacén y POD ({envio().movimientosAlmacen.length})</span>
          </a>
        </div>
      </article>

      {/* Contenido de la pestaña activa */}
      <Switch>
        <Match when={activeTab() === "timeline"}>
          <TabTimeline
            envio={envio()}
            canOperate={canOperate()}
            onUpdated={(u) => setEnvio(u)}
          />
        </Match>
        <Match when={activeTab() === "aduana"}>
          <TabAduana
            envio={envio()}
            canOperate={canOperate()}
            onUpdated={(u) => setEnvio(u)}
          />
        </Match>
        <Match when={activeTab() === "finanzas"}>
          <TabDocumentosFinanzas
            envio={envio()}
            canOperate={canOperate()}
            userRole={user().rol}
            onUpdated={(u) => setEnvio(u)}
            onOpenFacturaPdf={() => setInvoicePreviewOpen(true)}
          />
        </Match>
        <Match when={activeTab() === "almacen"}>
          <TabAlmacenPod envio={envio()} />
        </Match>
      </Switch>

      {/* Modal compartido para Pausar / Reanudar / Cancelar */}
      <ReasonModal
        open={Boolean(stateAction())}
        onClose={() => setStateAction(null)}
        onSubmit={handleConfirmAction}
        formId="form-envio-estado"
        title={actionModalCopy().title}
        subtitle={actionModalCopy().subtitle}
        motivo={motivo()}
        onMotivoChange={setMotivo}
        confirmLabel={actionModalCopy().cta}
        confirmTone={actionModalCopy().tone}
        cancelLabel="Cerrar"
        busy={actionBusy()}
        error={actionError()}
      />

      {/* Modal de vista previa y portal de impresión para Factura */}
      <Show when={canGenerateInvoice()}>
        <PrintPreviewModal
          open={invoicePreviewOpen()}
          onClose={() => setInvoicePreviewOpen(false)}
          title={`Factura · ${invoiceNumber()}`}
          subtitle="Formato compacto media carta (5.5 × 8.5 in) listo para imprimir o guardar en PDF"
          renderDocument={() => <FacturaServicioTemplate envio={envio()} />}
        />
      </Show>
    </div>
  );
}
