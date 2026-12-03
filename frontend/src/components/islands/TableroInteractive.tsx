import { createMemo, createSignal, For, Show } from "solid-js";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import EmptyState from "@components/ui/EmptyState";
import KpiStrip, { type KpiItem } from "@components/ui/KpiStrip";
import Modal from "@components/ui/Modal";
import ReasonModal from "@components/ui/ReasonModal";
import StatusChip from "@components/ui/StatusChip";
import { DataClientError, dataMiddleware } from "@data/index";
import type {
  AlertaResumen,
  Geocerca,
  Ruta,
  TableroResumen,
  ViajeResumen,
} from "@data/types";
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
  finanzas: TableroResumen["kpisFinancieros"];
  rutas: Ruta[];
  geocercas: Geocerca[];
  viajesEnRuta: ViajeResumen[];
  initialAlerts: AlertaResumen[];
}

export default function TableroInteractive(props: Props) {
  const user = useState(sessionStore);
  const canSeeFinance = createMemo(
    () => user().rol === "gerente" || user().rol === "admin",
  );
  const canResolveAlerts = createMemo(() =>
    ["admin", "operador_interno"].includes(user().rol),
  );

  const [alerts, setAlerts] = createSignal<AlertaResumen[]>(
    () => props.initialAlerts,
  );
  const [selectedTrip, setSelectedTrip] = createSignal<TripModalInfo | null>(
    null,
  );
  const [etaByTrip, setEtaByTrip] = createSignal<
    Record<string, { distanceKm: number; durationHours: number }>
  >({});

  // Modal con motivo obligatorio para resolver alerta auditado
  const [resolveTarget, setResolveTarget] =
    createSignal<AlertaResumen | null>(null);
  const [resolveMotivo, setResolveMotivo] = createSignal("");
  const [resolveError, setResolveError] = createSignal<string | null>(null);
  const [resolving, setResolving] = createSignal(false);

  let mapHandle: LogisticsMapHandle | undefined;

  const financialKpis = createMemo<KpiItem[]>(() => [
    {
      label: "Facturado total (USD)",
      value: formatUsd(props.finanzas.facturadoTotalUsd),
      description: "Ingresos consolidados en facturas emitidas y pagadas",
      icon: "receipt_long",
      iconToneClass: "surface-container",
    },
    {
      label: "Imprevistos facturables",
      value: formatUsd(props.finanzas.imprevistosFacturablesUsd),
      description: "Gastos extra trasladados al cliente con respaldo",
      icon: "add_card",
      iconToneClass: "tertiary-container",
    },
    {
      label: "Costos internos (USD)",
      value: formatUsd(props.finanzas.costosInternosUsd),
      description: "Costo operativo base más imprevistos internos",
      icon: "payments",
      iconToneClass: "secondary-container",
    },
    {
      label: "Margen neto total",
      value: `${props.finanzas.margenNetoUsd >= 0 ? "+" : ""}${formatUsd(props.finanzas.margenNetoUsd)}`,
      description: "Resultado neto después de costos internos",
      icon: "trending_up",
      iconToneClass: "primary-container",
      valueClass:
        props.finanzas.margenNetoUsd >= 0 ? "primary-text" : "error-text",
    },
  ]);

  const handleMarkerAction = (marker: MapMarker, action: MapMarkerAction) => {
    if (action.id !== "ver-detalle" || !marker.meta) return;
    setSelectedTrip(marker.meta as unknown as TripModalInfo);
  };

  const openResolveModal = (alerta: AlertaResumen) => {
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
      await dataMiddleware.alertas.resolver(target.id, motivo);
      setAlerts((prev) => prev.filter((a) => a.id !== target.id));
      setResolveTarget(null);
      setResolveMotivo("");
      notify("Alerta marcada como resuelta y registrada en auditoría.", "primary");
    } catch (err) {
      setResolveError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo resolver la alerta.",
      );
    } finally {
      setResolving(false);
    }
  };

  const handleFocusAlert = (alerta: AlertaResumen) => {
    if (alerta.lat !== undefined && alerta.lng !== undefined) {
      mapHandle?.flyTo(alerta.lng, alerta.lat, 10);
    }
  };

  const selectedEta = createMemo(() => {
    const trip = selectedTrip();
    if (!trip) return null;
    return etaByTrip()[trip.codigo] ?? null;
  });

  return (
    <>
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
            rutas={props.rutas}
            geocercas={props.geocercas}
            viajes={props.viajesEnRuta}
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
                    const envioHref = alerta.envioId
                      ? `/envios/${alerta.envioId}`
                      : `/envios/${encodeURIComponent(alerta.referencia)}`;
                    return (
                      <article class="no-elevate border small-round padding surface-container-low">
                        <div class="row small-space">
                          <StatusChip
                            label={sev.label}
                            toneClass={sev.toneClass}
                            size="sm"
                          />
                          <div class="max bold lc-truncate">
                            {alerta.titulo || ALERTA_TIPO_LABELS[alerta.tipo]}
                          </div>
                        </div>

                        <div class="small-space" />

                        <div class="row small-space">
                          <span class="max bold small-text">
                            {alerta.referencia}
                          </span>
                          <span class="small-text" style={{ opacity: "0.75" }}>
                            {alerta.tiempoRelativo}
                          </span>
                        </div>

                        <p
                          class="small-text"
                          style={{ margin: "0.35rem 0 0.75rem", opacity: "0.85" }}
                        >
                          {alerta.detalle}
                        </p>

                        <div class="row small-space wrap">
                          <Show
                            when={
                              alerta.lat !== undefined && alerta.lng !== undefined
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
                          <a
                            href={envioHref}
                            class="button primary small small-round no-margin"
                          >
                            <span>Ver envío</span>
                          </a>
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
            ? `Resolver alerta · ${resolveTarget()!.referencia}`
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
