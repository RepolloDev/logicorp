import {
  createMemo,
  createSignal,
  Match,
  onSettled,
  Show,
  Switch,
} from "solid-js";
import {
  api,
  ApiError,
  type Cliente,
  type EnvioExpediente,
  type Geocerca,
  type ViajeResumen,
} from "@api/index";
import TabAduana from "@components/envios/TabAduana";
import TabAlmacenPod from "@components/envios/TabAlmacenPod";
import TabDocumentosFinanzas from "@components/envios/TabDocumentosFinanzas";
import TabTimeline from "@components/envios/TabTimeline";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import FacturaServicioTemplate from "@components/print/FacturaServicioTemplate";
import EmptyState from "@components/ui/EmptyState";
import PrintPreviewModal from "@components/ui/PrintPreviewModal";
import ReasonModal from "@components/ui/ReasonModal";
import StatusChip from "@components/ui/StatusChip";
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
  envioId?: string | number;
  initialExpediente?: EnvioExpediente;
  geocercas?: Geocerca[];
}

export default function EnvioDetalleView(props: Props) {
  const user = useState(sessionStore);
  const [expediente, setExpediente] = createSignal<EnvioExpediente | null>(
    props.initialExpediente ?? null,
  );
  const [geocercas, setGeocercas] = createSignal<Geocerca[]>(
    props.geocercas ?? [],
  );
  const [cliente, setCliente] = createSignal<Cliente | null>(null);
  const [viajeMapa, setViajeMapa] = createSignal<ViajeResumen | null>(null);
  const [loading, setLoading] = createSignal(!props.initialExpediente);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [activeTab, setActiveTab] = createSignal<TabId>("timeline");

  const [stateAction, setStateAction] = createSignal<StateAction | null>(null);
  const [motivo, setMotivo] = createSignal("");
  const [actionError, setActionError] = createSignal<string | null>(null);
  const [actionBusy, setActionBusy] = createSignal(false);

  const [invoicePreviewOpen, setInvoicePreviewOpen] = createSignal(false);

  const loadAuxiliares = async (exp: EnvioExpediente) => {
    const [cli, viajeRes] = await Promise.all([
      api.catalogos.clientes.obtener(exp.envio.id_cliente).catch(() => null),
      exp.viaje
        ? api.viajes.obtener(exp.viaje.id_viaje).catch(() => null)
        : Promise.resolve(null),
    ]);
    setCliente(cli);
    setViajeMapa(viajeRes);
  };

  const reloadExpediente = async () => {
    const id = expediente()?.envio.id_envio ?? props.envioId;
    if (!id) return;
    const fresh = await api.envios.obtener(id);
    setExpediente(fresh);
    if (fresh.viaje) {
      const viajeRes = await api.viajes
        .obtener(fresh.viaje.id_viaje)
        .catch(() => null);
      setViajeMapa(viajeRes);
    } else {
      setViajeMapa(null);
    }
  };

  onSettled(() => {
    if (props.initialExpediente) {
      void loadAuxiliares(props.initialExpediente);
      return;
    }
    const raw = String(props.envioId ?? "").trim();
    if (!raw) {
      setLoadError("Identificador de envío no válido.");
      setLoading(false);
      return;
    }

    void (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [exp, geoList] = await Promise.all([
          api.envios.obtener(raw),
          api.catalogos.geocercas.listar().catch(() => [] as Geocerca[]),
        ]);
        setExpediente(exp);
        setGeocercas(geoList);
        await loadAuxiliares(exp);
      } catch (err) {
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "No se pudo cargar el expediente del envío.",
        );
      } finally {
        setLoading(false);
      }
    })();
  });

  const canOperate = createMemo(() => {
    const rol = user()?.rol;
    return Boolean(rol && ["admin", "operador_interno"].includes(rol));
  });

  const canGenerateInvoice = createMemo(() => {
    const exp = expediente();
    if (!exp) return false;
    return (
      exp.envio.estado === "EntregadoPOD" ||
      (exp.factura !== null && exp.factura.estado_cobro !== "Preliminar")
    );
  });

  const invoiceNumber = createMemo(() => {
    const exp = expediente();
    if (!exp) return "";
    return (
      exp.factura?.numero_factura ?? `FAC-${exp.envio.codigo_seguimiento}`
    );
  });

  const statusMeta = createMemo(() =>
    ENVIO_STATUS_META[expediente()?.envio.estado ?? "Registrado"],
  );

  // Se permite pausar en Registrado o VerificadoOrigen (siempre antes de iniciar viaje)
  const canPause = createMemo(() => {
    const exp = expediente();
    if (!exp) return false;
    return (
      canOperate() &&
      (exp.envio.estado === "Registrado" ||
        exp.envio.estado === "VerificadoOrigen") &&
      exp.viaje?.estado !== "En Ruta"
    );
  });
  const canResume = createMemo(
    () => canOperate() && expediente()?.envio.estado === "EnPausa",
  );
  const canCancel = createMemo(() => {
    const exp = expediente();
    if (!exp) return false;
    return (
      canOperate() &&
      exp.envio.estado !== "EntregadoPOD" &&
      exp.envio.estado !== "Cancelado"
    );
  });

  const openActionModal = (action: StateAction) => {
    setStateAction(action);
    setMotivo("");
    setActionError(null);
  };

  const handleConfirmAction = async (motivoText: string) => {
    const action = stateAction();
    const exp = expediente();
    if (!action || !exp) return;
    setActionError(null);

    if (!motivoText.trim()) {
      setActionError("Debes indicar un motivo obligatorio.");
      return;
    }

    setActionBusy(true);
    try {
      const updated =
        action === "pausar"
          ? await api.envios.pausar(exp.envio.id_envio, motivoText)
          : action === "reanudar"
            ? await api.envios.reanudar(exp.envio.id_envio, motivoText)
            : await api.envios.cancelar(exp.envio.id_envio, motivoText);

      await reloadExpediente();
      setStateAction(null);
      setMotivo("");
      notify(
        action === "pausar"
          ? `Envío ${updated.codigo_seguimiento} pausado.`
          : action === "reanudar"
            ? `Envío ${updated.codigo_seguimiento} reanudado.`
            : `Envío ${updated.codigo_seguimiento} cancelado.`,
        "primary",
      );
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "No se pudo completar la acción.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const actionModalCopy = createMemo(() => {
    const codigo = expediente()?.envio.codigo_seguimiento ?? "";
    switch (stateAction()) {
      case "pausar":
        return {
          title: `Pausar envío ${codigo}`,
          subtitle:
            "El envío pasará a En pausa antes de iniciar el viaje y no podrá despacharse hasta reanudarlo.",
          cta: "Confirmar pausa",
          tone: "primary" as const,
        };
      case "reanudar":
        return {
          title: `Reanudar envío ${codigo}`,
          subtitle:
            "El envío recuperará su estado operativo previo para continuar el flujo.",
          cta: "Confirmar reanudación",
          tone: "primary" as const,
        };
      case "cancelar":
        return {
          title: `Cancelar envío ${codigo}`,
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
    <Show
      when={!loading() && expediente()}
      fallback={
        <article class="no-elevate border small-round padding surface-container-lowest">
          <EmptyState
            icon={loading() ? "hourglass_top" : "search_off"}
            title={
              loading()
                ? "Cargando expediente del envío..."
                : (loadError() ?? "No encontramos el envío solicitado")
            }
            description={
              loading()
                ? "Consultando seguimiento, aduana, documentos y finanzas."
                : "Verifica el código de seguimiento o regresa al listado de envíos."
            }
            action={
              !loading() ? (
                <a href="/envios" class="button primary small-round">
                  <span>Ir a envíos</span>
                </a>
              ) : undefined
            }
          />
        </article>
      }
    >
      {(exp) => (
        <div class="lc-stack">
          {/* Barra superior de estado y acciones contextuales */}
          <article class="no-elevate border small-round padding surface-container-lowest">
            <div
              class="row small-space wrap"
              style={{ "justify-content": "space-between", "align-items": "center" }}
            >
              <div class="row small-space wrap" style={{ "align-items": "center" }}>
                <span class="bold primary-text">
                  {exp().envio.codigo_seguimiento}
                </span>
                <StatusChip
                  label={statusMeta().label}
                  toneClass={statusMeta().toneClass}
                />
                <span class="small-text" style={{ opacity: "0.75" }}>
                  Creado el {formatDateTime(exp().envio.fecha_creacion)}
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

                <Show when={exp().envio.id_solicitud}>
                  {(solId) => (
                    <a
                      href={`/solicitudes/${solId()}`}
                      class="button border small small-round no-margin"
                    >
                      <i>request_quote</i>
                      <span>
                        Ver Solicitud ({exp().envio.solicitud_codigo ?? "Acuerdo"})
                      </span>
                    </a>
                  )}
                </Show>

                <Show when={exp().viaje}>
                  {(v) => (
                    <a
                      href={`/viajes/${v().id_viaje}`}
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
                  <StatusChip
                    label={
                      CLIENT_STATUS_META[
                        cliente()?.estado ?? exp().envio.cliente_estado
                      ].label
                    }
                    toneClass={
                      CLIENT_STATUS_META[
                        cliente()?.estado ?? exp().envio.cliente_estado
                      ].toneClass
                    }
                    size="sm"
                  />
                </div>
                <div class="tiny-space" />
                <div
                  class="bold lc-truncate"
                  title={exp().envio.cliente_nombre}
                >
                  {exp().envio.cliente_nombre}
                </div>
                <Show
                  when={cliente()}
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
                      <div>NIT / RUT: {cli().nit_rut}</div>
                      <Show when={cli().telefono}>
                        <div>
                          Tel:{" "}
                          <a
                            href={`tel:${cli().telefono}`}
                            class="primary-text"
                          >
                            {cli().telefono}
                          </a>
                        </div>
                      </Show>
                      <Show when={cli().correo_contacto}>
                        <div
                          class="lc-truncate"
                          title={cli().correo_contacto ?? ""}
                        >
                          {cli().correo_contacto}
                        </div>
                      </Show>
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
                  title={`${exp().ruta.codigo} · ${exp().ruta.nombre}`}
                >
                  {`${exp().ruta.codigo} · ${exp().ruta.nombre}`}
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
                    {exp().envio.tipo_operacion === "Importacion"
                      ? "Importación"
                      : "Exportación"}{" "}
                    ·{" "}
                    {exp().envio.modalidad === "FCL"
                      ? "Camión completo exclusivo (FCL)"
                      : "Carga compartida consolidada (LCL)"}
                  </div>
                  <div>
                    Peso bruto:{" "}
                    <strong>{formatKg(exp().envio.peso_kg, true)} kg</strong> ·{" "}
                    <strong>{exp().envio.cantidad_bultos} bultos</strong>
                  </div>
                  <div
                    class="lc-truncate"
                    style={{ opacity: "0.75" }}
                    title={`${exp().ruta.origen} a ${exp().ruta.destino}`}
                  >
                    {exp().ruta.origen} a {exp().ruta.destino}
                  </div>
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
                  <Show when={exp().viaje}>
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
                  when={exp().viaje}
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
                        {v().codigo} · Camión {v().camion_placa}
                      </div>
                      <div>Conductor: {v().conductor_nombre}</div>
                      <div>
                        CRT: <strong>{v().nro_crt}</strong> · MIC/DTA:{" "}
                        <strong>{v().nro_mic_dta}</strong>
                      </div>
                      <div style={{ "margin-block-start": "0.35rem" }}>
                        <a
                          href={`/viajes/${v().id_viaje}`}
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
            id={`envio-map-${exp().envio.id_envio}`}
            title="Mapa en vivo del envío"
            height="340px"
            rutas={[exp().ruta]}
            geocercas={geocercas()}
            viajes={viajeMapa() ? [viajeMapa()!] : []}
            fallbackRuta={exp().ruta}
            envioEstado={exp().envio.estado}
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
                <span>Timeline de hitos ({exp().hitos.length})</span>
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
                  {exp().documentos.length + exp().gastos.length})
                </span>
              </a>
              <a
                role="tab"
                class={{ active: activeTab() === "almacen" }}
                aria-selected={activeTab() === "almacen" ? "true" : "false"}
                onClick={() => setActiveTab("almacen")}
              >
                <i>warehouse</i>
                <span>Almacén y POD ({exp().movimientos_almacen.length})</span>
              </a>
            </div>
          </article>

          {/* Contenido de la pestaña activa */}
          <Switch>
            <Match when={activeTab() === "timeline"}>
              <TabTimeline
                expediente={exp()}
                canOperate={canOperate()}
                onReload={reloadExpediente}
              />
            </Match>
            <Match when={activeTab() === "aduana"}>
              <TabAduana
                expediente={exp()}
                canOperate={canOperate()}
                onReload={reloadExpediente}
              />
            </Match>
            <Match when={activeTab() === "finanzas"}>
              <TabDocumentosFinanzas
                expediente={exp()}
                canOperate={canOperate()}
                userRole={user()?.rol}
                onReload={reloadExpediente}
                onOpenFacturaPdf={() => setInvoicePreviewOpen(true)}
              />
            </Match>
            <Match when={activeTab() === "almacen"}>
              <TabAlmacenPod expediente={exp()} />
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
              renderDocument={() => (
                <FacturaServicioTemplate
                  expediente={exp()}
                  cliente={cliente()}
                />
              )}
            />
          </Show>
        </div>
      )}
    </Show>
  );
}
