import { createMemo, For, Show } from "solid-js";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import EmptyState from "@components/ui/EmptyState";
import KpiStrip, { type KpiItem } from "@components/ui/KpiStrip";
import StatusChip from "@components/ui/StatusChip";
import type {
  ClienteResumen,
  ClienteSolicitudResumen,
  EnvioResumen,
  Geocerca,
  Ruta,
  ViajeResumen,
} from "@data/types";
import { formatKg } from "@lib/format";
import type { LogisticsMapHandle } from "@lib/map/index";
import { ENVIO_STATUS_META } from "@lib/status";

interface Props {
  perfil: ClienteResumen;
  solicitudes: ClienteSolicitudResumen[];
  envios: EnvioResumen[];
  viajesCliente: ViajeResumen[];
  rutas: Ruta[];
  geocercas: Geocerca[];
}

export default function ClienteTableroView(props: Props) {
  let mapHandle: LogisticsMapHandle | undefined;

  const kpiItems = createMemo<KpiItem[]>(() => [
    {
      label: "En tránsito / aduana",
      value: props.envios.filter((e) =>
        ["EnTransito", "EnAduana", "RetenidoAduana", "LiberadoAduana"].includes(
          e.estado,
        ),
      ).length,
      valueClass: "primary-text",
    },
    {
      label: "En almacén / origen",
      value: props.envios.filter((e) =>
        ["Registrado", "VerificadoOrigen", "EnAlmacen", "EnPausa"].includes(
          e.estado,
        ),
      ).length,
    },
    {
      label: "Entregados (POD)",
      value: props.envios.filter((e) => e.estado === "EntregadoPOD").length,
      valueClass: "primary-text",
    },
    {
      label: "Solicitudes abiertas",
      value: props.solicitudes.filter((s) => s.estado === "Abierta").length,
    },
  ]);

  const activeEnvios = createMemo(() =>
    props.envios.filter(
      (e) => e.estado !== "EntregadoPOD" && e.estado !== "Cancelado",
    ),
  );

  const fallbackRoute = createMemo(() => {
    if (props.viajesCliente.length > 0) return null;
    const first = activeEnvios()[0];
    if (!first) return null;
    return props.rutas.find((r) => r.codigo === first.rutaCodigo) ?? null;
  });

  const focusShipmentOnMap = (envio: EnvioResumen) => {
    if (envio.viajeCodigo) {
      const trip = props.viajesCliente.find(
        (v) => v.codigo === envio.viajeCodigo,
      );
      if (trip?.ultimaPosicion) {
        mapHandle?.flyTo(trip.ultimaPosicion.lng, trip.ultimaPosicion.lat, 10);
        return;
      }
    }
    const ruta = props.rutas.find((r) => r.codigo === envio.rutaCodigo);
    if (ruta && ruta.coordenadas.length > 0) {
      const [lng, lat] = ruta.coordenadas[0];
      mapHandle?.flyTo(lng, lat, 9);
    }
  };

  return (
    <div class="lc-stack">
      {/* Métricas simples de resumen */}
      <KpiStrip items={kpiItems()} columns={4} />

      {/* Mapa en vivo con todos sus envíos + panel lateral */}
      <div class="grid" style={{ "align-items": "stretch" }}>
        <div class="s8">
          <LogisticsLiveMap
            id="cliente-tablero-map"
            title="Mapa en vivo de mis envíos"
            subtitle={`Ubicación y corredores activos de ${props.perfil.razonSocial}`}
            height="540px"
            rutas={props.rutas}
            geocercas={props.geocercas}
            viajes={props.viajesCliente}
            fallbackRuta={fallbackRoute()}
            onReady={(handle) => {
              mapHandle = handle;
            }}
          />
        </div>

        <div
          class="s4"
          style={{ position: "relative", "min-block-size": "100%" }}
        >
          <article
            class="no-elevate border small-round padding surface-container-lowest no-margin"
            style={{
              position: "absolute",
              inset: "0",
              display: "flex",
              "flex-direction": "column",
              overflow: "hidden",
            }}
          >
            <div
              class="row small-space"
              style={{
                "justify-content": "space-between",
                "flex-shrink": "0",
              }}
            >
              <h6 class="no-margin bold">Envíos en curso</h6>
              <span class="small-text bold primary-text">
                {activeEnvios().length} activos
              </span>
            </div>

            <div class="small-space" style={{ "flex-shrink": "0" }} />

            <div
              style={{
                flex: "1 1 0",
                "min-block-size": "0",
                "overflow-y": "auto",
                display: "flex",
                "flex-direction": "column",
                gap: "0.65rem",
                "padding-inline-end": "0.2rem",
              }}
            >
              <Show
                when={activeEnvios().length > 0}
                fallback={
                  <EmptyState
                    compact
                    icon="check_circle"
                    title="No tienes envíos activos en este momento."
                  />
                }
              >
                <For each={activeEnvios()}>
                  {(envio) => {
                    const meta = ENVIO_STATUS_META[envio.estado];
                    return (
                      <article class="no-elevate border small-round small-padding surface-container-low no-margin">
                        <div
                          class="row small-space"
                          style={{ "justify-content": "space-between" }}
                        >
                          <span class="bold small-text">{envio.codigo}</span>
                          <StatusChip
                            label={meta.label}
                            toneClass={meta.toneClass}
                            size="sm"
                          />
                        </div>
                        <div
                          class="small-text"
                          style={{
                            opacity: "0.78",
                            "margin-block": "0.3rem 0.55rem",
                          }}
                        >
                          {envio.rutaCodigo} · {formatKg(envio.pesoKg, true)} kg
                          {" · "}
                          {envio.bultos} bultos ({envio.modalidad})
                        </div>
                        <div class="row small-space">
                          <button
                            type="button"
                            class="border small small-round no-margin"
                            onClick={() => focusShipmentOnMap(envio)}
                          >
                            <i>my_location</i>
                            <span>Ubicar</span>
                          </button>
                          <a
                            href={`/cliente/envios/${envio.id}`}
                            class="button primary small small-round no-margin"
                          >
                            <i>visibility</i>
                            <span>Ver detalle</span>
                          </a>
                        </div>
                      </article>
                    );
                  }}
                </For>
              </Show>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
