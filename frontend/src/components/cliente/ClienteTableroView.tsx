import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import {
  api,
  ApiError,
  type Cliente,
  type ClienteEnvio,
  type ClienteSolicitud,
  type ClienteViaje,
  type Geocerca,
  type Ruta,
} from "@api/index";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import KpiStrip, { type KpiItem } from "@components/ui/KpiStrip";
import StatusChip from "@components/ui/StatusChip";
import { formatKg, formatUsd } from "@lib/format";
import type { LogisticsMapHandle } from "@lib/map/index";
import { ENVIO_STATUS_META, SOLICITUD_STATUS_META } from "@lib/status";

interface Props {
  perfil?: Cliente | null;
  solicitudes?: ClienteSolicitud[];
  envios?: ClienteEnvio[];
  viajesCliente?: ClienteViaje[];
  rutas?: Ruta[];
  geocercas?: Geocerca[];
}

export default function ClienteTableroView(props: Props) {
  let mapHandle: LogisticsMapHandle | undefined;

  const [perfil, setPerfil] = createSignal<Cliente | null>(
    props.perfil ?? null,
  );
  const [solicitudes, setSolicitudes] = createSignal<ClienteSolicitud[]>(
    props.solicitudes ?? [],
  );
  const [envios, setEnvios] = createSignal<ClienteEnvio[]>(
    props.envios ?? [],
  );
  const [viajesCliente, setViajesCliente] = createSignal<ClienteViaje[]>(
    props.viajesCliente ?? [],
  );
  const [rutas, setRutas] = createSignal<Ruta[]>(props.rutas ?? []);
  const [geocercas, setGeocercas] = createSignal<Geocerca[]>(
    props.geocercas ?? [],
  );
  const [loading, setLoading] = createSignal(!props.perfil);
  const [error, setError] = createSignal<string | null>(null);

  onSettled(() => {
    void Promise.all([
      api.cliente.obtenerTablero(),
      api.catalogos.rutas.listar().catch(() => [] as Ruta[]),
      api.catalogos.geocercas.listar().catch(() => [] as Geocerca[]),
    ])
      .then(([tablero, rts, geos]) => {
        setPerfil(tablero.perfil);
        setEnvios(tablero.envios);
        setViajesCliente(tablero.viajes_activos);
        setSolicitudes(tablero.solicitudes);
        setRutas(rts);
        setGeocercas(geos);
      })
      .catch((err) => {
        setError(
          err instanceof ApiError
            ? err.message
            : "No se pudo cargar tu tablero de envíos.",
        );
      })
      .finally(() => {
        setLoading(false);
      });
  });

  const kpiItems = createMemo<KpiItem[]>(() => [
    {
      label: "En tránsito / aduana",
      value: envios().filter((e) =>
        ["EnTransito", "EnAduana", "RetenidoAduana", "LiberadoAduana"].includes(
          e.estado,
        ),
      ).length,
      valueClass: "primary-text",
    },
    {
      label: "En almacén / origen",
      value: envios().filter((e) =>
        ["Registrado", "VerificadoOrigen", "EnAlmacen", "EnPausa"].includes(
          e.estado,
        ),
      ).length,
    },
    {
      label: "Entregados (POD)",
      value: envios().filter((e) => e.estado === "EntregadoPOD").length,
      valueClass: "primary-text",
    },
    {
      label: "Solicitudes abiertas",
      value: solicitudes().filter((s) => s.estado === "Abierta").length,
    },
  ]);

  const activeEnvios = createMemo(() =>
    envios().filter(
      (e) => e.estado !== "EntregadoPOD" && e.estado !== "Cancelado",
    ),
  );

  const recentSolicitudes = createMemo(() => solicitudes().slice(0, 5));

  const fallbackRoute = createMemo(() => {
    if (viajesCliente().length > 0) return null;
    const first = activeEnvios()[0];
    if (!first) return null;
    return rutas().find((r) => r.codigo === first.ruta_codigo) ?? null;
  });

  const focusShipmentOnMap = (envio: ClienteEnvio) => {
    const trip = viajesCliente().find((v) =>
      v.envio_ids.includes(envio.id_envio),
    );
    if (
      trip &&
      trip.ultima_latitud !== null &&
      trip.ultima_longitud !== null
    ) {
      mapHandle?.flyTo(trip.ultima_longitud, trip.ultima_latitud, 10);
      return;
    }
    const ruta = rutas().find((r) => r.codigo === envio.ruta_codigo);
    if (ruta && ruta.puntos_ruta_json.length > 0) {
      const firstPt = ruta.puntos_ruta_json[0];
      mapHandle?.flyTo(firstPt.lng, firstPt.lat, 9);
    }
  };

  return (
    <div class="lc-stack">
      <Show when={error()}>
        {(msg) => <AlertBanner tone="error" message={msg()} />}
      </Show>

      {/* Métricas simples de resumen */}
      <KpiStrip items={kpiItems()} columns={4} />

      {/* Mapa en vivo con todos sus envíos + panel lateral */}
      <div class="grid" style={{ "align-items": "stretch" }}>
        <div class="s8">
          <LogisticsLiveMap
            id="cliente-tablero-map"
            title="Mapa en vivo de mis envíos"
            subtitle={
              perfil()
                ? `Ubicación y corredores activos de ${perfil()!.razon_social}`
                : "Ubicación y corredores activos"
            }
            height="540px"
            rutas={rutas()}
            geocercas={geocercas()}
            viajes={viajesCliente()}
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
                when={!loading()}
                fallback={
                  <div class="padding center-align small-text">
                    Cargando envíos...
                  </div>
                }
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
                            <span class="bold small-text">
                              {envio.codigo_seguimiento}
                            </span>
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
                            {envio.ruta_codigo} · {formatKg(envio.peso_kg, true)}{" "}
                            kg · {envio.cantidad_bultos} bultos (
                            {envio.modalidad})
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
                              href={`/cliente/envios/${envio.id_envio}`}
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
              </Show>
            </div>
          </article>
        </div>
      </div>

      {/* Solicitudes recientes del cliente */}
      <article class="no-elevate border small-round padding surface-container-lowest no-margin">
        <div
          class="row small-space"
          style={{ "justify-content": "space-between" }}
        >
          <div>
            <h6 class="no-margin bold">Mis solicitudes recientes</h6>
            <div class="small-text" style={{ opacity: "0.75" }}>
              Solicitudes enviadas y cotizaciones en revisión
            </div>
          </div>
          <a
            href="/cliente/solicitudes"
            class="button border small small-round no-margin"
          >
            <i>request_quote</i>
            <span>Ver todas ({solicitudes().length})</span>
          </a>
        </div>

        <div class="small-space" />

        <Show
          when={!loading()}
          fallback={
            <div class="padding center-align small-text">
              Cargando solicitudes...
            </div>
          }
        >
          <Show
            when={recentSolicitudes().length > 0}
            fallback={
              <EmptyState
                compact
                icon="request_quote"
                title="Todavía no registraste solicitudes de servicio."
              />
            }
          >
            <table class="lc-table">
              <thead>
                <tr>
                  <th style={{ width: "18%" }}>Solicitud</th>
                  <th style={{ width: "34%" }}>Corredor y carga</th>
                  <th style={{ width: "18%" }}>Tarifa ref. (USD)</th>
                  <th style={{ width: "16%" }}>Estado</th>
                  <th style={{ width: "14%", "text-align": "right" }}>
                    Detalle
                  </th>
                </tr>
              </thead>
              <tbody>
                <For each={recentSolicitudes()}>
                  {(sol) => {
                    const meta = SOLICITUD_STATUS_META[sol.estado];
                    return (
                      <tr>
                        <td>
                          <div class="bold">{sol.codigo}</div>
                          <div class="small-text" style={{ opacity: "0.72" }}>
                            {sol.tipo_operacion === "Importacion"
                              ? "Importación"
                              : "Exportación"}{" "}
                            · {sol.modalidad}
                          </div>
                        </td>
                        <td>
                          <div class="bold small-text">
                            {sol.ruta_codigo ?? `Ruta #${sol.id_ruta}`}
                          </div>
                          <div class="small-text" style={{ opacity: "0.75" }}>
                            {formatKg(sol.peso_kg, true)} kg ·{" "}
                            {sol.cantidad_bultos} bultos
                          </div>
                        </td>
                        <td class="bold primary-text">
                          {sol.ppi_usd !== null
                            ? formatUsd(sol.ppi_usd)
                            : "Por cotizar"}
                        </td>
                        <td>
                          <StatusChip
                            label={meta.label}
                            toneClass={meta.toneClass}
                            size="sm"
                          />
                        </td>
                        <td style={{ "text-align": "right" }}>
                          <a
                            href="/cliente/solicitudes"
                            class="button border small small-round no-margin"
                          >
                            <span>Gestionar</span>
                          </a>
                        </td>
                      </tr>
                    );
                  }}
                </For>
              </tbody>
            </table>
          </Show>
        </Show>
      </article>
    </div>
  );
}
