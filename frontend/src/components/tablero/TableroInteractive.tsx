import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import {
  type Alerta,
  ApiError,
  api,
  type Geocerca,
  type KpisOperativos,
  type Ruta,
  type TableroResumen,
  type ViajeResumen,
} from "@api/index";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import KpiStrip, { type KpiItem } from "@components/ui/KpiStrip";
import Modal from "@components/ui/Modal";
import ReasonModal from "@components/ui/ReasonModal";
import StatusChip from "@components/ui/StatusChip";
import { formatUsd } from "@lib/format";
import type {
  LogisticsMapHandle,
  MapMarker,
  MapMarkerAction,
} from "@lib/map/index";
import { ALERTA_SEVERITY_META, ALERTA_TIPO_LABELS } from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

interface TripModalInfo {
  codigo: string;
  ruta: string;
  camion: string;
  conductor: string;
  documentos: string;
  carga: string;
  velocidad: string;
  actualizado: string;
}

interface Props {
  finanzas?: TableroResumen["kpis_financieros"];
  rutas?: Ruta[];
  geocercas?: Geocerca[];
  viajesEnRuta?: ViajeResumen[];
  initialAlerts?: Alerta[];
}

const EMPTY_OPERATIVOS: KpisOperativos = {
  en_transito: 0,
  retenidos_aduana: 0,
  almacen_cuarentena: 0,
  entregados_pod: 0,
  alertas_activas: 0,
};

export default function TableroInteractive(props: Props) {
  const user = useState(sessionStore);

  const [kpisOperativos, setKpisOperativos] = createSignal<KpisOperativos>(
    EMPTY_OPERATIVOS,
  );
  const [finanzas, setFinanzas] = createSignal<
    TableroResumen["kpis_financieros"]
  >(() => props.finanzas ?? null);
  const [rutas, setRutas] = createSignal<Ruta[]>(() => props.rutas ?? []);
  const [geocercas, setGeocercas] = createSignal<Geocerca[]>(
    () => props.geocercas ?? [],
  );
  const [viajesEnRuta, setViajesEnRuta] = createSignal<ViajeResumen[]>(
    () => props.viajesEnRuta ?? [],
  );
  const [alerts, setAlerts] = createSignal<Alerta[]>(
    () => props.initialAlerts ?? [],
  );
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const canSeeFinance = createMemo(
    () =>
      Boolean(finanzas()) &&
      (user()?.rol === "gerente" || user()?.rol === "admin"),
  );
  const canResolveAlerts = createMemo(() => {
    const rol = user()?.rol;
    return rol === "admin" || rol === "operador_interno";
  });

  const [selectedTrip, setSelectedTrip] = createSignal<TripModalInfo | null>(
    null,
  );
  const [etaByTrip, setEtaByTrip] = createSignal<
    Record<string, { distanceKm: number; durationHours: number }>
  >({});

  // Modal con motivo obligatorio para resolver alerta auditado
  const [resolveTarget, setResolveTarget] = createSignal<Alerta | null>(null);
  const [resolveMotivo, setResolveMotivo] = createSignal("");
  const [resolveError, setResolveError] = createSignal<string | null>(null);
  const [resolving, setResolving] = createSignal(false);

  let mapHandle: LogisticsMapHandle | undefined;

  const loadData = async () => {
    setLoadError(null);
    try {
      const [resumen, nextRutas, nextGeocercas] = await Promise.all([
        api.tablero.obtenerResumen(),
        api.catalogos.rutas.listar(),
        api.catalogos.geocercas.listar(),
      ]);
      setKpisOperativos(resumen.kpis_operativos);
      setFinanzas(resumen.kpis_financieros);
      setViajesEnRuta(resumen.viajes_en_ruta);
      setAlerts(resumen.alertas_activas);
      setRutas(nextRutas);
      setGeocercas(nextGeocercas);
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : "No se pudo cargar el tablero operativo.",
      );
    } finally {
      setLoading(false);
    }
  };

  onSettled(() => {
    void loadData();
  });

  const operationalCards = createMemo(() => {
    const ops = kpisOperativos();
    return [
      {
        title: "En tránsito",
        value: loading() ? "—" : ops.en_transito,
        description: "Envíos activos en carretera Bolivia - Chile",
        icon: "local_shipping",
        iconToneClass: "primary-container",
        valueClass: "",
        actionLabel: "Ver viajes",
        actionHref: "/viajes",
      },
      {
        title: "Retenidos en aduana",
        value: loading() ? "—" : ops.retenidos_aduana,
        description: "En aforo o espera de levante fronterizo",
        icon: "gavel",
        iconToneClass: "error-container",
        valueClass: "error-text",
        actionLabel: "Revisar envíos",
        actionHref: "/envios",
      },
      {
        title: "Almacén / Cuarentena",
        value: loading() ? "—" : ops.almacen_cuarentena,
        description: "Cargas en bahías CFS o revisión de ingreso",
        icon: "warehouse",
        iconToneClass: "secondary-container",
        valueClass: "",
        actionLabel: "Ir a almacén",
        actionHref: "/almacen",
      },
      {
        title: "Entregados POD",
        value: loading() ? "—" : ops.entregados_pod,
        description: "Despachos cerrados con comprobante firmado",
        icon: "task_alt",
        iconToneClass: "tertiary-container",
        valueClass: "",
        actionLabel: "Ver historial",
        actionHref: "/envios",
      },
    ];
  });

  const financialKpis = createMemo<KpiItem[]>(() => {
    const fin = finanzas();
    if (!fin) return [];
    return [
      {
        label: "Facturado total (USD)",
        value: formatUsd(fin.facturado_total_usd),
        description: "Ingresos consolidados en facturas emitidas y pagadas",
        icon: "receipt_long",
        iconToneClass: "surface-container",
      },
      {
        label: "Imprevistos facturables",
        value: formatUsd(fin.imprevistos_facturables_usd),
        description: "Gastos extra trasladados al cliente con respaldo",
        icon: "add_card",
        iconToneClass: "tertiary-container",
      },
      {
        label: "Costos internos (USD)",
        value: formatUsd(fin.costos_internos_usd),
        description: "Costo operativo base más imprevistos internos",
        icon: "payments",
        iconToneClass: "secondary-container",
      },
      {
        label: "Margen neto total",
        value: `${fin.margen_neto_usd >= 0 ? "+" : ""}${formatUsd(fin.margen_neto_usd)}`,
        description: "Resultado neto después de costos internos",
        icon: "trending_up",
        iconToneClass: "primary-container",
        valueClass: fin.margen_neto_usd >= 0 ? "primary-text" : "error-text",
      },
    ];
  });

  const handleMarkerAction = (marker: MapMarker, action: MapMarkerAction) => {
    if (action.id !== "ver-detalle" || !marker.meta) return;
    setSelectedTrip(marker.meta as unknown as TripModalInfo);
  };

  const openResolveModal = (alerta: Alerta) => {
    setResolveTarget(alerta);
    setResolveMotivo("");
    setResolveError(null);
  };

  const handleConfirmResolveAlert = async (motivo: string) => {
    const target = resolveTarget();
    if (!target) return;
    setResolveError(null);
    if (!motivo.trim()) {
      setResolveError("Debes ingresar un motivo de resolución para auditoría.");
      return;
    }

    setResolving(true);
    try {
      await api.tablero.resolverAlerta(target.id_alerta, motivo);
      setAlerts((prev) =>
        prev.filter((a) => a.id_alerta !== target.id_alerta),
      );
      setResolveTarget(null);
      setResolveMotivo("");
      notify("Alerta marcada como resuelta y registrada en auditoría.", "primary");
    } catch (err) {
      setResolveError(
        err instanceof ApiError
          ? err.message
          : "No se pudo resolver la alerta.",
      );
    } finally {
      setResolving(false);
    }
  };

  const handleFocusAlert = (alerta: Alerta) => {
    if (alerta.latitud !== null && alerta.longitud !== null) {
      mapHandle?.flyTo(alerta.longitud, alerta.latitud, 10);
    }
  };

  const selectedEta = createMemo(() => {
    const trip = selectedTrip();
    if (!trip) return null;
    return etaByTrip()[trip.codigo] ?? null;
  });

  return (
    <>
      <Show when={loadError()}>
        {(err) => (
          <>
            <AlertBanner tone="error" message={err()} />
            <div class="small-space" />
          </>
        )}
      </Show>

      <section class="grid" aria-label="Indicadores operativos">
        <For each={operationalCards()}>
          {(card) => (
            <div class="s3">
              <article
                class="no-elevate border small-round padding surface-container-lowest"
                style={{
                  display: "flex",
                  "flex-direction": "column",
                  gap: "0.75rem",
                  "block-size": "100%",
                }}
              >
                <div class="row small-space top-align">
                  <div
                    class={`small-round small-padding ${card.iconToneClass}`}
                    style={{
                      display: "inline-flex",
                      "align-items": "center",
                      "justify-content": "center",
                      "flex-shrink": "0",
                    }}
                    aria-hidden="true"
                  >
                    <i>{card.icon}</i>
                  </div>
                  <div class="max" style={{ "min-inline-size": "0" }}>
                    <div class="small-text bold">{card.title}</div>
                  </div>
                </div>

                <div>
                  <h4
                    class={`bold ${card.valueClass}`}
                    style={{ margin: "0", "line-height": "1.15" }}
                  >
                    {card.value}
                  </h4>
                  <p
                    class="small-text"
                    style={{ margin: "0.25rem 0 0", opacity: "0.8" }}
                  >
                    {card.description}
                  </p>
                </div>

                <div
                  style={{
                    "margin-block-start": "auto",
                    "padding-block-start": "0.5rem",
                    "border-block-start":
                      "0.0625rem solid var(--outline-variant)",
                    "border-radius": "0",
                  }}
                >
                  <a
                    href={card.actionHref}
                    class="button transparent small small-round no-margin"
                  >
                    <span>{card.actionLabel}</span>
                    <i>arrow_forward</i>
                  </a>
                </div>
              </article>
            </div>
          )}
        </For>
      </section>

      <Show when={canSeeFinance()}>
        <section aria-label="Indicadores financieros">
          <hr class="medium-margin" />
          <KpiStrip items={financialKpis()} columns={4} />
        </section>
      </Show>

      <div class="medium-space" />

      <section class="grid" style={{ "align-items": "stretch" }}>
        <div class="s8">
          <LogisticsLiveMap
            id="tablero-live-map"
            title="Mapa en vivo"
            height="560px"
            rutas={rutas()}
            geocercas={geocercas()}
            viajes={viajesEnRuta()}
            showTripPopupActions={true}
            onReady={(handle) => {
              mapHandle = handle;
            }}
            onMarkerAction={handleMarkerAction}
            onEtaSolved={(code, eta) => {
              setEtaByTrip((prev) => ({ ...prev, [code]: eta }));
            }}
          />
        </div>

        <div class="s4" style={{ position: "relative", "min-block-size": "100%" }}>
          <article
            class="no-elevate border small-round padding surface-container-lowest"
            style={{
              position: "absolute",
              inset: "0",
              display: "flex",
              "flex-direction": "column",
              overflow: "hidden",
            }}
          >
            <header
              class="transparent no-padding"
              style={{ "flex-shrink": "0" }}
            >
              <nav>
                <div class="max">
                  <h5 class="no-margin">Alertas Activas</h5>
                </div>
                <StatusChip
                  label={`${alerts().length} abiertas`}
                  toneClass={
                    alerts().length > 0 ? "error-container" : "primary-container"
                  }
                  size="sm"
                />
              </nav>
            </header>

            <div class="small-space" style={{ "flex-shrink": "0" }} />

            <div
              class="lc-stack"
              style={{
                flex: "1 1 0",
                "min-block-size": "0",
                "overflow-y": "auto",
                gap: "0.75rem",
                "padding-inline-end": "0.25rem",
              }}
            >
              <Show
                when={alerts().length > 0}
                fallback={
                  <EmptyState
                    compact
                    icon="check_circle"
                    title="No hay alertas activas pendientes."
                  />
                }
              >
                <For each={alerts()}>
                  {(alerta) => {
                    const sev = ALERTA_SEVERITY_META[alerta.severidad];
                    const referencia =
                      alerta.codigo_referencia ??
                      alerta.ruta_codigo ??
                      (alerta.id_envio
                        ? `ENV-${alerta.id_envio}`
                        : `ALT-${alerta.id_alerta}`);
                    const destinoHref = alerta.id_envio
                      ? `/envios/${alerta.id_envio}`
                      : alerta.id_viaje
                        ? `/viajes/${alerta.id_viaje}`
                        : null;
                    const destinoLabel = alerta.id_envio
                      ? "Ver envío"
                      : "Ver viaje";
                    return (
                      <article class="no-elevate border small-round padding surface-container-low">
                        <div class="row small-space">
                          <StatusChip
                            label={sev.label}
                            toneClass={sev.toneClass}
                            size="sm"
                          />
                          <div class="max bold lc-truncate">
                            {alerta.titulo ||
                              ALERTA_TIPO_LABELS[alerta.tipo_alerta]}
                          </div>
                        </div>

                        <div class="small-space" />

                        <div class="row small-space">
                          <span class="max bold small-text">
                            {referencia}
                          </span>
                          <span class="small-text" style={{ opacity: "0.75" }}>
                            {alerta.tiempo_relativo ?? ""}
                          </span>
                        </div>

                        <p
                          class="small-text"
                          style={{ margin: "0.35rem 0 0.75rem", opacity: "0.85" }}
                        >
                          {alerta.mensaje}
                        </p>

                        <div class="row small-space wrap">
                          <Show
                            when={
                              alerta.latitud !== null &&
                              alerta.longitud !== null
                            }
                          >
                            <button
                              type="button"
                              class="border small small-round no-margin"
                              onClick={() => handleFocusAlert(alerta)}
                            >
                              <i>my_location</i>
                              <span>Ver en mapa</span>
                            </button>
                          </Show>
                          <Show when={destinoHref}>
                            {(href) => (
                              <a
                                href={href()}
                                class="button primary small small-round no-margin"
                              >
                                <span>{destinoLabel}</span>
                              </a>
                            )}
                          </Show>
                          <Show when={canResolveAlerts()}>
                            <button
                              type="button"
                              class="transparent small small-round no-margin"
                              title="Marcar alerta como resuelta"
                              aria-label="Resolver alerta"
                              onClick={() => openResolveModal(alerta)}
                            >
                              <i>check</i>
                              <span>Resolver</span>
                            </button>
                          </Show>
                        </div>
                      </article>
                    );
                  }}
                </For>
              </Show>
            </div>
          </article>
        </div>
      </section>

      <ReasonModal
        open={Boolean(resolveTarget())}
        onClose={() => setResolveTarget(null)}
        onSubmit={handleConfirmResolveAlert}
        formId="form-resolver-alerta"
        title={
          resolveTarget()
            ? `Resolver alerta · ${resolveTarget()!.codigo_referencia ?? resolveTarget()!.ruta_codigo ?? `ALT-${resolveTarget()!.id_alerta}`}`
            : "Resolver alerta"
        }
        subtitle={resolveTarget()?.titulo}
        motivo={resolveMotivo()}
        onMotivoChange={setResolveMotivo}
        motivoLabel="Motivo o acción tomada (auditoría) *"
        confirmLabel="Confirmar resolución"
        confirmIcon="check_circle"
        confirmTone="primary"
        busy={resolving()}
        error={resolveError()}
      />

      <Modal
        open={Boolean(selectedTrip())}
        onClose={() => setSelectedTrip(null)}
        title={
          selectedTrip() ? `Viaje ${selectedTrip()!.codigo}` : "Detalle de viaje"
        }
        subtitle={selectedTrip()?.ruta}
        width="36rem"
        footer={
          <>
            <button
              type="button"
              class="border small small-round"
              onClick={() => setSelectedTrip(null)}
            >
              <span>Cerrar</span>
            </button>
            <a href="/viajes" class="button primary small small-round">
              <i>route</i>
              <span>Ir a viajes</span>
            </a>
          </>
        }
      >
        <Show when={selectedTrip()}>
          {(trip) => (
            <div class="grid">
              <div class="s6">
                <div class="small-text" style={{ opacity: "0.75" }}>
                  Ruta
                </div>
                <div class="bold">{trip().ruta}</div>
              </div>
              <div class="s6">
                <div class="small-text" style={{ opacity: "0.75" }}>
                  Camión
                </div>
                <div class="bold">{trip().camion}</div>
              </div>
              <div class="s6">
                <div class="small-text" style={{ opacity: "0.75" }}>
                  Conductor
                </div>
                <div class="bold">{trip().conductor}</div>
              </div>
              <div class="s6">
                <div class="small-text" style={{ opacity: "0.75" }}>
                  Documentos
                </div>
                <div class="bold">{trip().documentos}</div>
              </div>
              <div class="s6">
                <div class="small-text" style={{ opacity: "0.75" }}>
                  Carga asignada
                </div>
                <div class="bold">{trip().carga}</div>
              </div>
              <div class="s6">
                <div class="small-text" style={{ opacity: "0.75" }}>
                  Último reporte GPS
                </div>
                <div class="bold">
                  {trip().velocidad} ({trip().actualizado})
                </div>
              </div>
              <div class="s12">
                <div class="small-text" style={{ opacity: "0.75" }}>
                  Tramo restante estimado
                </div>
                <div class="bold primary-text">
                  {selectedEta()
                    ? `${selectedEta()!.distanceKm} km · ~${selectedEta()!.durationHours} h de conducción`
                    : "Calculando ruta..."}
                </div>
              </div>
            </div>
          )}
        </Show>
      </Modal>
    </>
  );
}
