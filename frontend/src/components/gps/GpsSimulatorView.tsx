import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  onSettled,
  Show,
  Switch,
} from "solid-js";
import {
  api,
  ApiError,
  type CanalAduana,
  type Geocerca,
  type TelemetriaResponse,
  type ViajeActivoGps,
  type ViajeResumen,
} from "@api/index";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import KpiStrip, { type KpiItem } from "@components/ui/KpiStrip";
import StatusChip from "@components/ui/StatusChip";
import { formatShortDateTime } from "@lib/format";
import {
  ALERTA_SEVERITY_META,
  ENVIO_STATUS_META,
  getCanalMeta,
  TIPO_ZONA_META,
} from "@lib/status";
import { notify } from "@stores/index";

interface Props {
  initialViajes?: ViajeActivoGps[];
  geocercas?: Geocerca[];
}

type ActionTab = "aduana" | "incidentes" | "bitacora";

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function isCustomsGeofence(geo: Geocerca): boolean {
  return (
    geo.tipo_zona === "Frontera" ||
    geo.codigo.startsWith("ADU-") ||
    geo.nombre_zona.toLowerCase().includes("aduana")
  );
}

function getRutaCoords(entry: ViajeActivoGps): [number, number][] {
  return (entry.ruta?.puntos_ruta_json ?? []).map(
    (p) => [p.lng, p.lat] as [number, number],
  );
}

function interpolateAlongCoords(
  coords: [number, number][],
  pct: number,
): { lng: number; lat: number } | null {
  if (coords.length === 0) return null;
  if (coords.length === 1) return { lng: coords[0][0], lat: coords[0][1] };

  const clamped = Math.max(0, Math.min(100, pct)) / 100;
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const d = haversineKm(
      coords[i][1],
      coords[i][0],
      coords[i + 1][1],
      coords[i + 1][0],
    );
    segLens.push(d);
    total += d;
  }
  if (total <= 0) return { lng: coords[0][0], lat: coords[0][1] };

  const target = total * clamped;
  let accum = 0;
  for (let i = 0; i < segLens.length; i += 1) {
    const seg = segLens[i];
    if (accum + seg >= target || i === segLens.length - 1) {
      const localT =
        seg > 0 ? Math.max(0, Math.min(1, (target - accum) / seg)) : 0;
      const [lng1, lat1] = coords[i];
      const [lng2, lat2] = coords[i + 1];
      return {
        lng: Number((lng1 + (lng2 - lng1) * localT).toFixed(5)),
        lat: Number((lat1 + (lat2 - lat1) * localT).toFixed(5)),
      };
    }
    accum += seg;
  }
  const last = coords[coords.length - 1];
  return { lng: last[0], lat: last[1] };
}

function projectPointOnRoute(
  coords: [number, number][],
  totalRutaKm: number,
  lat: number,
  lng: number,
): { progresoPct: number; desvioKm: number; distanciaRestanteKm: number } {
  if (coords.length < 2) {
    return { progresoPct: 0, desvioKm: 0, distanciaRestanteKm: totalRutaKm };
  }
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const d = haversineKm(
      coords[i][1],
      coords[i][0],
      coords[i + 1][1],
      coords[i + 1][0],
    );
    segLens.push(d);
    total += d;
  }
  let bestDist = Number.POSITIVE_INFINITY;
  let bestAlong = 0;
  let accum = 0;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const [ax, ay] = coords[i];
    const [bx, by] = coords[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t =
      lenSq > 0
        ? Math.max(0, Math.min(1, ((lng - ax) * dx + (lat - ay) * dy) / lenSq))
        : 0;
    const dKm = haversineKm(lat, lng, ay + t * dy, ax + t * dx);
    if (dKm < bestDist) {
      bestDist = dKm;
      bestAlong = accum + t * segLens[i];
    }
    accum += segLens[i];
  }
  const progresoPct =
    total > 0
      ? Math.max(0, Math.min(100, Math.round((bestAlong / total) * 100)))
      : 0;
  const distanciaRestanteKm = Math.max(
    0,
    Math.round(totalRutaKm * (1 - progresoPct / 100) * 10) / 10,
  );
  return {
    progresoPct,
    desvioKm: Math.round(bestDist * 10) / 10,
    distanciaRestanteKm,
  };
}

export default function GpsSimulatorView(props: Props) {
  const [viajes, setViajes] = createSignal<ViajeActivoGps[]>(
    () => props.initialViajes ?? [],
  );
  const [geocercas, setGeocercas] = createSignal<Geocerca[]>(
    () => props.geocercas ?? [],
  );
  const [loading, setLoading] = createSignal(
    () => (props.initialViajes?.length ?? 0) === 0,
  );
  const [selectedViajeId, setSelectedViajeId] = createSignal<number>(
    () => props.initialViajes?.[0]?.id_viaje ?? 0,
  );

  const selectedEntry = createMemo<ViajeActivoGps | null>(
    () =>
      viajes().find((item) => item.id_viaje === selectedViajeId()) ??
      viajes()[0] ??
      null,
  );

  const [latStr, setLatStr] = createSignal("");
  const [lngStr, setLngStr] = createSignal("");
  const [speedStr, setSpeedStr] = createSignal("58");
  const [sliderPct, setSliderPct] = createSignal(0);
  const [activeTab, setActiveTab] = createSignal<ActionTab>("aduana");
  const [sending, setSending] = createSignal(false);
  const [autoPlaying, setAutoPlaying] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [history, setHistory] = createSignal<TelemetriaResponse[]>([]);

  let autoTimer: ReturnType<typeof setInterval> | undefined;

  onSettled(() => {
    void Promise.all([
      api.gps.listarViajesActivos(),
      api.catalogos.geocercas.listar(),
    ])
      .then(([activeTrips, geos]) => {
        setViajes(activeTrips);
        setGeocercas(geos);
        if (activeTrips.length > 0 && !selectedViajeId()) {
          setSelectedViajeId(activeTrips[0].id_viaje);
        }
      })
      .catch((err) => {
        setError(
          err instanceof ApiError
            ? err.message
            : "No se pudieron cargar los viajes activos para el simulador GPS.",
        );
      })
      .finally(() => {
        setLoading(false);
      });

    return () => {
      if (autoTimer) clearInterval(autoTimer);
    };
  });

  const geoByCode = createMemo(
    () => new Map(geocercas().map((g) => [g.codigo, g])),
  );

  const corridorGeocercas = createMemo<Geocerca[]>(() => {
    const entry = selectedEntry();
    const all = geocercas();
    if (!entry?.ruta) return all;
    const map = geoByCode();
    const matched = entry.ruta.nodos_codigos
      .map((code) => map.get(code))
      .filter((g): g is Geocerca => Boolean(g));
    return matched.length > 0 ? matched : all;
  });

  // Sincroniza coordenadas iniciales al cambiar de viaje seleccionado
  createEffect(
    () => selectedEntry()?.id_viaje ?? 0,
    () => {
      const entry = selectedEntry();
      if (!entry) return;
      const coords = getRutaCoords(entry);
      const fallback = coords[0];
      const lat =
        entry.ultimo_punto?.latitud ??
        entry.ultima_latitud ??
        fallback?.[1] ??
        -17.95;
      const lng =
        entry.ultimo_punto?.longitud ??
        entry.ultima_longitud ??
        fallback?.[0] ??
        -67.08;
      const speed =
        entry.ultimo_punto?.velocidad_kmh ??
        entry.ultima_velocidad_kmh ??
        58;
      setLatStr(lat.toFixed(5));
      setLngStr(lng.toFixed(5));
      setSpeedStr(String(Math.round(speed)));
      const proj = projectPointOnRoute(
        coords,
        entry.ruta?.distancia_km ?? 0,
        lat,
        lng,
      );
      setSliderPct(proj.progresoPct);
      setAutoPlaying(false);
      setError(null);
    },
  );

  const parsedLat = createMemo(() => {
    const n = Number(latStr());
    return Number.isFinite(n) ? n : null;
  });
  const parsedLng = createMemo(() => {
    const n = Number(lngStr());
    return Number.isFinite(n) ? n : null;
  });
  const parsedSpeed = createMemo(() => {
    const n = Number(speedStr());
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });

  // Cálculos en vivo sobre la posición actual del simulador
  const liveDiagnostics = createMemo(() => {
    const entry = selectedEntry();
    const lat = parsedLat();
    const lng = parsedLng();
    if (!entry || lat === null || lng === null) {
      return {
        progresoPct: 0,
        distanciaRestanteKm: 0,
        desvioKm: 0,
        etaHoras: null as number | null,
        geocercaActual: null as Geocerca | null,
        nearestGeo: null as Geocerca | null,
        nearestDistM: null as number | null,
        esAduana: false,
      };
    }

    const coords = getRutaCoords(entry);
    const proj = projectPointOnRoute(
      coords,
      entry.ruta?.distancia_km ?? 0,
      lat,
      lng,
    );
    const speed = parsedSpeed();
    const etaHoras =
      speed > 0
        ? Math.round((proj.distanciaRestanteKm / speed) * 10) / 10
        : null;

    let geocercaActual: Geocerca | null = null;
    let bestInM = Number.POSITIVE_INFINITY;
    let nearestGeo: Geocerca | null = null;
    let nearestDistM = Number.POSITIVE_INFINITY;

    for (const geo of geocercas()) {
      const distM =
        haversineKm(lat, lng, geo.latitud_centro, geo.longitud_centro) * 1000;
      if (distM < nearestDistM) {
        nearestDistM = distM;
        nearestGeo = geo;
      }
      if (distM <= geo.radio_metros && distM < bestInM) {
        bestInM = distM;
        geocercaActual = geo;
      }
    }

    return {
      progresoPct: proj.progresoPct,
      distanciaRestanteKm: proj.distanciaRestanteKm,
      desvioKm: proj.desvioKm,
      etaHoras,
      geocercaActual,
      nearestGeo,
      nearestDistM: Number.isFinite(nearestDistM)
        ? Math.round(nearestDistM)
        : null,
      esAduana: Boolean(geocercaActual && isCustomsGeofence(geocercaActual)),
    };
  });

  // Cambia automáticamente a la pestaña Aduana cuando el camión entra en una geocerca aduanera
  createEffect(
    () => liveDiagnostics().esAduana,
    (inCustoms) => {
      if (inCustoms) {
        setActiveTab("aduana");
      }
    },
  );

  const previewViaje = createMemo<ViajeResumen | null>(() => {
    const entry = selectedEntry();
    if (!entry) return null;
    const lat = parsedLat();
    const lng = parsedLng();
    const diag = liveDiagnostics();
    return {
      ...entry,
      ultima_latitud: lat !== null ? lat : entry.ultima_latitud,
      ultima_longitud: lng !== null ? lng : entry.ultima_longitud,
      ultima_velocidad_kmh: Math.round(parsedSpeed()),
      progreso_ruta_pct: diag.progresoPct,
      desvio_km: diag.desvioKm,
      eta_horas: diag.etaHoras,
      geocerca_actual_codigo:
        diag.geocercaActual?.codigo ?? entry.geocerca_actual_codigo,
      geocerca_actual_nombre:
        diag.geocercaActual?.nombre_zona ?? entry.geocerca_actual_nombre,
    };
  });

  const firstCustomsGeo = createMemo<Geocerca | null>(() => {
    return corridorGeocercas().find(isCustomsGeofence) ?? null;
  });

  const kpis = createMemo<KpiItem[]>(() => {
    const entry = selectedEntry();
    const diag = liveDiagnostics();
    const alertasCount = entry?.alertas_activas.length ?? 0;
    const geoLabel = diag.geocercaActual
      ? diag.geocercaActual.codigo
      : "Tramo libre";
    const geoSub = diag.geocercaActual
      ? `${diag.geocercaActual.nombre_zona} (${diag.geocercaActual.tipo_zona})`
      : diag.nearestGeo && diag.nearestDistM !== null
        ? `Más cercana: ${diag.nearestGeo.codigo} (${(diag.nearestDistM / 1000).toFixed(1)} km)`
        : "Fuera de geocerca";

    return [
      {
        label: "Progreso del corredor",
        value: `${diag.progresoPct}%`,
        tone: "primary",
        subtitle: `Restante: ${diag.distanciaRestanteKm} km`,
      },
      {
        label: "Velocidad y ETA",
        value: `${Math.round(parsedSpeed())} km/h`,
        tone: parsedSpeed() === 0 ? "warning" : "default",
        subtitle:
          diag.etaHoras !== null
            ? `ETA aprox. ${diag.etaHoras} h`
            : "Unidad detenida (sin ETA)",
      },
      {
        label: "Geocerca detectada",
        value: geoLabel,
        tone: diag.esAduana
          ? "warning"
          : diag.geocercaActual
            ? "primary"
            : "default",
        subtitle: geoSub,
      },
      {
        label: "Desvío y alertas",
        value: `${diag.desvioKm} km`,
        tone: diag.desvioKm >= 15 || alertasCount > 0 ? "error" : "default",
        subtitle:
          alertasCount === 1
            ? "1 alerta activa en el viaje"
            : `${alertasCount} alertas activas en el viaje`,
      },
    ];
  });

  const applyCoords = (lat: number, lng: number, nextSpeed?: number) => {
    const entry = selectedEntry();
    setLatStr(lat.toFixed(5));
    setLngStr(lng.toFixed(5));
    if (nextSpeed !== undefined) setSpeedStr(String(nextSpeed));
    if (entry) {
      const proj = projectPointOnRoute(
        getRutaCoords(entry),
        entry.ruta?.distancia_km ?? 0,
        lat,
        lng,
      );
      setSliderPct(proj.progresoPct);
    }
  };

  const handleSliderInput = (pct: number) => {
    const entry = selectedEntry();
    setSliderPct(pct);
    if (!entry) return;
    const pt = interpolateAlongCoords(getRutaCoords(entry), pct);
    if (pt) {
      setLatStr(pt.lat.toFixed(5));
      setLngStr(pt.lng.toFixed(5));
    }
  };

  const dispatchTelemetry = async (opts?: {
    lat?: number;
    lng?: number;
    speed?: number;
    duracionDetencionMin?: number;
    simularBloqueoVial?: boolean;
    simularDemoraAduana?: boolean;
    canalAduanaSimulado?: CanalAduana;
    silentToast?: boolean;
  }) => {
    const entry = selectedEntry();
    if (!entry) return;
    const lat = opts?.lat ?? parsedLat();
    const lng = opts?.lng ?? parsedLng();
    const speed = opts?.speed ?? parsedSpeed();
    if (lat === null || lng === null) {
      setError("Ingresa latitud y longitud válidas antes de enviar.");
      return;
    }

    const prevAlertIds = new Set(entry.alertas_activas.map((a) => a.id_alerta));

    setError(null);
    setSending(true);
    try {
      const result = await api.gps.enviarTelemetria({
        id_viaje: entry.id_viaje,
        latitud: lat,
        longitud: lng,
        velocidad_kmh: speed,
        duracion_detencion_min: opts?.duracionDetencionMin,
        simular_bloqueo_vial: opts?.simularBloqueoVial,
        simular_demora_aduana: opts?.simularDemoraAduana,
        canal_aduana_simulado: opts?.canalAduanaSimulado,
      });

      setViajes((prev) =>
        prev.map((item) =>
          item.id_viaje === entry.id_viaje
            ? {
                ...item,
                ...result.viaje,
                envios: result.envios,
                ultimo_punto: result.punto,
                alertas_activas: result.alertas_activas,
              }
            : item,
        ),
      );
      setHistory((prev) => [result, ...prev].slice(0, 25));

      if (!opts?.silentToast) {
        const newAlerts = result.alertas_activas.filter(
          (a) => !prevAlertIds.has(a.id_alerta),
        );
        if (newAlerts.length > 0) {
          notify(`Telemetría enviada: ${newAlerts[0].titulo}`, "error");
        } else if (result.punto.geocerca_codigo) {
          notify(
            `Punto GPS registrado en ${result.punto.geocerca_codigo} (${result.punto.geocerca_nombre ?? "geocerca"}).`,
            "primary",
          );
        } else {
          notify(
            `Punto GPS enviado para ${entry.codigo} (${Math.round(result.punto.progreso_ruta_pct ?? 0)}%).`,
            "primary",
          );
        }
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo procesar la telemetría GPS.",
      );
    } finally {
      setSending(false);
    }
  };

  createEffect(
    () => autoPlaying(),
    (playing) => {
      if (autoTimer) {
        clearInterval(autoTimer);
        autoTimer = undefined;
      }
      if (!playing) return;

      autoTimer = setInterval(() => {
        const entry = selectedEntry();
        if (!entry) {
          setAutoPlaying(false);
          return;
        }
        const nextPct = Math.min(100, sliderPct() + 6);
        handleSliderInput(nextPct);
        const pt = interpolateAlongCoords(getRutaCoords(entry), nextPct);
        if (pt) {
          const speed = Math.max(40, parsedSpeed());
          setSpeedStr(String(speed));
          void dispatchTelemetry({
            lat: pt.lat,
            lng: pt.lng,
            speed,
            silentToast: true,
          });
        }
        if (nextPct >= 100) {
          setAutoPlaying(false);
          notify(
            `Recorrido simulado completo para ${entry.codigo}.`,
            "primary",
          );
        }
      }, 2200);
    },
  );

  const jumpToGeofence = (geo: Geocerca, sendNow = false) => {
    setAutoPlaying(false);
    const nextSpeed = isCustomsGeofence(geo) ? 12 : 45;
    applyCoords(geo.latitud_centro, geo.longitud_centro, nextSpeed);
    if (isCustomsGeofence(geo)) {
      setActiveTab("aduana");
    }
    if (sendNow) {
      void dispatchTelemetry({
        lat: geo.latitud_centro,
        lng: geo.longitud_centro,
        speed: nextSpeed,
      });
    }
  };

  const simulateProlongedStop = () => {
    setAutoPlaying(false);
    setSpeedStr("0");
    setActiveTab("incidentes");
    void dispatchTelemetry({
      speed: 0,
      duracionDetencionMin: 45,
    });
  };

  const simulateOffRoute = () => {
    const lat = parsedLat();
    const lng = parsedLng();
    if (lat === null || lng === null) return;
    setAutoPlaying(false);
    setActiveTab("incidentes");
    const offsetLat = Number((lat + 0.18).toFixed(5));
    const offsetLng = Number((lng + 0.12).toFixed(5));
    applyCoords(offsetLat, offsetLng, 15);
    void dispatchTelemetry({
      lat: offsetLat,
      lng: offsetLng,
      speed: 15,
      simularBloqueoVial: true,
    });
  };

  const simulateCustomsChannel = (canal: CanalAduana) => {
    const diag = liveDiagnostics();
    const targetGeo = diag.esAduana ? diag.geocercaActual : firstCustomsGeo();
    if (!targetGeo) {
      setError("Esta ruta no tiene geocercas de frontera o aduana asignadas.");
      return;
    }
    setAutoPlaying(false);
    applyCoords(targetGeo.latitud_centro, targetGeo.longitud_centro, 0);
    void dispatchTelemetry({
      lat: targetGeo.latitud_centro,
      lng: targetGeo.longitud_centro,
      speed: 0,
      canalAduanaSimulado: canal,
      simularDemoraAduana: canal === "Rojo",
    });
  };

  return (
    <div class="lc-stack">
      <Show
        when={!loading()}
        fallback={
          <article class="no-elevate border small-round padding surface-container-lowest">
            <div class="center-align small-text">
              Cargando viajes activos en ruta...
            </div>
          </article>
        }
      >
        <Show
          when={selectedEntry()}
          fallback={
            <article class="no-elevate border small-round padding surface-container-lowest">
              <EmptyState
                icon="satellite_alt"
                title="No hay viajes activos en ruta para simular"
                description="Inicia un viaje programado en el módulo de Viajes para activar la telemetría GPS y la detección automática de geocercas."
                action={
                  <a href="/viajes" class="button primary small-round">
                    <i>route</i>
                    <span>Ir a Viajes</span>
                  </a>
                }
              />
            </article>
          }
        >
          {(entry) => (
            <>
              {/* Barra superior: selector de viaje y acciones rápidas */}
              <article class="no-elevate border small-round padding surface-container-lowest">
                <div class="lc-between">
                  <div
                    class="field label prefix suffix border small small-round no-margin"
                    style={{
                      flex: "1 1 22rem",
                      "max-inline-size": "32rem",
                    }}
                  >
                    <i>local_shipping</i>
                    <select
                      id="gps-viaje-selector"
                      value={String(entry().id_viaje)}
                      onChange={(e) =>
                        setSelectedViajeId(Number(e.currentTarget.value))
                      }
                    >
                      <For each={viajes()}>
                        {(item) => (
                          <option value={String(item.id_viaje)}>
                            {item.codigo} · {item.camion_placa} ·{" "}
                            {item.ruta_codigo} ({item.envios.length}{" "}
                            {item.envios.length === 1 ? "envío" : "envíos"})
                          </option>
                        )}
                      </For>
                    </select>
                    <label for="gps-viaje-selector" class="active">
                      Viaje activo en ruta ({viajes().length})
                    </label>
                    <i>arrow_drop_down</i>
                  </div>

                  <div class="lc-inline" style={{ "flex-wrap": "wrap" }}>
                    <StatusChip
                      label={entry().conductor_nombre}
                      toneClass="surface-container-highest"
                      icon="person"
                    />
                    <StatusChip
                      label={entry().modalidad}
                      toneClass="secondary-container"
                    />
                    <button
                      type="button"
                      class={
                        autoPlaying()
                          ? "error small small-round no-margin"
                          : "border small small-round no-margin"
                      }
                      onClick={() => setAutoPlaying((v) => !v)}
                    >
                      <i>{autoPlaying() ? "pause" : "play_arrow"}</i>
                      <span>
                        {autoPlaying() ? "Pausar auto-ruta" : "Auto-ruta"}
                      </span>
                    </button>
                    <a
                      href={`/viajes/${entry().id_viaje}`}
                      class="button border small small-round no-margin"
                    >
                      <i>route</i>
                      <span>Ver viaje</span>
                    </a>
                    <a
                      href="/tablero"
                      class="button border small small-round no-margin"
                    >
                      <i>dashboard</i>
                      <span>Tablero</span>
                    </a>
                  </div>
                </div>
              </article>

              {/* KPIs calculados en vivo */}
              <KpiStrip items={kpis()} columns={4} />

              <Show when={error()}>
                {(msg) => <AlertBanner tone="error" message={msg()} />}
              </Show>

              {/* Distribución equilibrada: 7 columnas mapa/corredor + 5 columnas controles/acciones */}
              <div class="grid" style={{ "align-items": "start" }}>
                {/* Columna izquierda: Mapa interactivo, saltos por geocerca y envíos */}
                <div class="s7">
                  <div class="lc-stack">
                    <LogisticsLiveMap
                      id="gps-sim-live-map"
                      title={`Telemetría · ${entry().codigo} (${entry().camion_placa})`}
                      subtitle="Haz clic en el mapa para mover el camión y recalcular geocercas y desvío"
                      height="410px"
                      rutas={entry().ruta ? [entry().ruta!] : []}
                      geocercas={corridorGeocercas()}
                      viajes={previewViaje() ? [previewViaje()!] : []}
                      onMapClick={(coords) => {
                        setAutoPlaying(false);
                        applyCoords(coords.lat, coords.lng);
                      }}
                    />

                    {/* Accesos rápidos a las geocercas del corredor */}
                    <article class="no-elevate border small-round padding surface-container-lowest">
                      <div
                        class="lc-between"
                        style={{ "margin-block-end": "var(--lc-space-2)" }}
                      >
                        <h6 class="no-margin bold">
                          Saltar a geocerca del corredor (
                          {corridorGeocercas().length})
                        </h6>
                        <span class="small-text" style={{ opacity: "0.72" }}>
                          Un clic posiciona y envía telemetría
                        </span>
                      </div>

                      <div class="lc-inline" style={{ "flex-wrap": "wrap" }}>
                        <For each={corridorGeocercas()}>
                          {(geo) => {
                            const isInside = () =>
                              liveDiagnostics().geocercaActual?.codigo ===
                              geo.codigo;
                            const aduana = isCustomsGeofence(geo);
                            return (
                              <button
                                type="button"
                                class={{
                                  chip: true,
                                  small: true,
                                  "small-round": true,
                                  "no-margin": true,
                                  fill: isInside(),
                                  primary: isInside(),
                                  border: !isInside(),
                                }}
                                title={`${geo.codigo} · ${geo.nombre_zona} · Radio ${geo.radio_metros} m`}
                                onClick={() => jumpToGeofence(geo, true)}
                              >
                                <i>
                                  {aduana
                                    ? "gavel"
                                    : geo.tipo_zona === "Puerto"
                                      ? "anchor"
                                      : geo.tipo_zona === "Almacen"
                                        ? "warehouse"
                                        : "location_on"}
                                </i>
                                <span>
                                  {geo.codigo} · {geo.tipo_zona}
                                </span>
                              </button>
                            );
                          }}
                        </For>
                      </div>
                    </article>

                    {/* Envíos del viaje en tiempo real */}
                    <article class="no-elevate border small-round padding surface-container-lowest">
                      <div class="lc-stack-sm">
                        <div class="lc-between">
                          <h6 class="no-margin bold">
                            Envíos del viaje ({entry().envios.length})
                          </h6>
                          <span class="small-text" style={{ opacity: "0.72" }}>
                            Estados actualizados al enviar telemetría
                          </span>
                        </div>

                        <For each={entry().envios}>
                          {(env) => {
                            const statusMeta = () =>
                              ENVIO_STATUS_META[env.estado];
                            const canalMeta = () =>
                              getCanalMeta(env.canal_aduana);
                            return (
                              <article class="no-elevate border small-round small-padding surface-container-low">
                                <div class="lc-between">
                                  <div
                                    class="max"
                                    style={{ "min-inline-size": "0" }}
                                  >
                                    <a
                                      href={`/envios/${env.id_envio}`}
                                      class="bold small-text primary-text"
                                    >
                                      {env.codigo_seguimiento}
                                    </a>
                                    <div
                                      class="small-text lc-truncate"
                                      style={{ opacity: "0.75" }}
                                    >
                                      {env.cliente_nombre} · {env.ruta_codigo}
                                    </div>
                                  </div>
                                  <div class="lc-inline">
                                    <StatusChip
                                      label={statusMeta().label}
                                      toneClass={statusMeta().toneClass}
                                      size="sm"
                                    />
                                    <Show when={env.canal_aduana}>
                                      <StatusChip
                                        label={canalMeta().label}
                                        toneClass={canalMeta().toneClass}
                                        size="sm"
                                      />
                                    </Show>
                                  </div>
                                </div>
                              </article>
                            );
                          }}
                        </For>
                      </div>
                    </article>
                  </div>
                </div>

                {/* Columna derecha: Emisor compacto + Panel unificado con pestañas */}
                <div class="s5">
                  <div class="lc-stack">
                    {/* 1. Emisor compacto de posición y velocidad */}
                    <article class="no-elevate border small-round padding surface-container-lowest">
                      <div class="lc-form-stack">
                        <div class="lc-between">
                          <h6 class="no-margin bold">Posición y movimiento</h6>
                          <span class="small-text bold primary-text">
                            {sliderPct()}% del recorrido
                          </span>
                        </div>

                        <div
                          class="slider"
                          style={{
                            "--_start": "0%",
                            "--_end": `${100 - sliderPct()}%`,
                            "--_value1": `'${sliderPct()}'`,
                            "--_value2": "'0'",
                            margin: "0",
                          }}
                        >
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={sliderPct()}
                            aria-label="Progreso sobre la ruta"
                            onInput={(e) => {
                              setAutoPlaying(false);
                              handleSliderInput(Number(e.currentTarget.value));
                            }}
                          />
                          <span />
                        </div>

                        <div class="grid">
                          <div class="s4">
                            <div class="field label border small small-round no-margin">
                              <input
                                id="gps-lat"
                                type="number"
                                step="0.00001"
                                placeholder=" "
                                class={{ active: Boolean(latStr()) }}
                                value={latStr()}
                                onInput={(e) => setLatStr(e.currentTarget.value)}
                              />
                              <label
                                for="gps-lat"
                                class={{ active: Boolean(latStr()) }}
                              >
                                Latitud
                              </label>
                            </div>
                          </div>
                          <div class="s4">
                            <div class="field label border small small-round no-margin">
                              <input
                                id="gps-lng"
                                type="number"
                                step="0.00001"
                                placeholder=" "
                                class={{ active: Boolean(lngStr()) }}
                                value={lngStr()}
                                onInput={(e) => setLngStr(e.currentTarget.value)}
                              />
                              <label
                                for="gps-lng"
                                class={{ active: Boolean(lngStr()) }}
                              >
                                Longitud
                              </label>
                            </div>
                          </div>
                          <div class="s4">
                            <div class="field label border small small-round no-margin">
                              <input
                                id="gps-speed"
                                type="number"
                                min={0}
                                max={140}
                                step={1}
                                placeholder=" "
                                class={{ active: Boolean(speedStr()) }}
                                value={speedStr()}
                                onInput={(e) =>
                                  setSpeedStr(e.currentTarget.value)
                                }
                              />
                              <label
                                for="gps-speed"
                                class={{ active: Boolean(speedStr()) }}
                              >
                                km/h
                              </label>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          class="primary small-round responsive no-margin"
                          disabled={sending()}
                          onClick={() => void dispatchTelemetry()}
                        >
                          <i>satellite_alt</i>
                          <span>
                            {sending() ? "Enviando..." : "Enviar punto GPS"}
                          </span>
                        </button>
                      </div>
                    </article>

                    {/* 2. Panel unificado de acciones: Aduana, Incidentes y Bitácora */}
                    <article class="no-elevate border small-round no-padding surface-container-lowest">
                      <div
                        class="tabs"
                        role="tablist"
                        aria-label="Acciones del simulador GPS"
                      >
                        <a
                          role="tab"
                          class={{ active: activeTab() === "aduana" }}
                          aria-selected={
                            activeTab() === "aduana" ? "true" : "false"
                          }
                          onClick={() => setActiveTab("aduana")}
                        >
                          <i>gavel</i>
                          <span>Aduana</span>
                        </a>
                        <a
                          role="tab"
                          class={{ active: activeTab() === "incidentes" }}
                          aria-selected={
                            activeTab() === "incidentes" ? "true" : "false"
                          }
                          onClick={() => setActiveTab("incidentes")}
                        >
                          <i>warning</i>
                          <span>
                            Incidentes
                            {entry().alertas_activas.length > 0
                              ? ` (${entry().alertas_activas.length})`
                              : ""}
                          </span>
                        </a>
                        <a
                          role="tab"
                          class={{ active: activeTab() === "bitacora" }}
                          aria-selected={
                            activeTab() === "bitacora" ? "true" : "false"
                          }
                          onClick={() => setActiveTab("bitacora")}
                        >
                          <i>sensors</i>
                          <span>Bitácora ({history().length})</span>
                        </a>
                      </div>

                      <div class="padding">
                        <Switch>
                          {/* Pestaña 1: Aduana */}
                          <Match when={activeTab() === "aduana"}>
                            <div class="lc-stack-sm">
                              <Show
                                when={
                                  liveDiagnostics().esAduana &&
                                  liveDiagnostics().geocercaActual
                                }
                                fallback={
                                  <>
                                    <AlertBanner
                                      tone="neutral"
                                      icon="gavel"
                                      message="Mueve el camión a una geocerca de Frontera o Aduana Interior para activar el reconocimiento automático de canales."
                                    />
                                    <Show when={firstCustomsGeo()}>
                                      {(geo) => (
                                        <button
                                          type="button"
                                          class="primary small small-round responsive no-margin"
                                          disabled={sending()}
                                          onClick={() =>
                                            jumpToGeofence(geo(), true)
                                          }
                                        >
                                          <i>gavel</i>
                                          <span>
                                            Ingresar a {geo().codigo} (
                                            {geo().tipo_zona})
                                          </span>
                                        </button>
                                      )}
                                    </Show>
                                  </>
                                }
                              >
                                {(geo) => (
                                  <>
                                    <AlertBanner
                                      tone="warning"
                                      icon="gavel"
                                      title={`En geocerca aduanera: ${geo().codigo}`}
                                      message={`${geo().nombre_zona} · Radio ${geo().radio_metros} m. Simula el canal asignado:`}
                                    />

                                    <div class="grid">
                                      <div class="s6">
                                        <button
                                          type="button"
                                          class="border small small-round responsive no-margin"
                                          disabled={sending()}
                                          onClick={() =>
                                            simulateCustomsChannel("Pendiente")
                                          }
                                        >
                                          <span>En aduana</span>
                                        </button>
                                      </div>
                                      <div class="s6">
                                        <button
                                          type="button"
                                          class="primary small small-round responsive no-margin"
                                          disabled={sending()}
                                          onClick={() =>
                                            simulateCustomsChannel("Verde")
                                          }
                                        >
                                          <span>Canal Verde</span>
                                        </button>
                                      </div>
                                      <div class="s6">
                                        <button
                                          type="button"
                                          class="border small small-round responsive no-margin"
                                          disabled={sending()}
                                          onClick={() =>
                                            simulateCustomsChannel("Amarillo")
                                          }
                                        >
                                          <span>Canal Amarillo</span>
                                        </button>
                                      </div>
                                      <div class="s6">
                                        <button
                                          type="button"
                                          class="error small small-round responsive no-margin"
                                          disabled={sending()}
                                          onClick={() =>
                                            simulateCustomsChannel("Rojo")
                                          }
                                        >
                                          <span>Canal Rojo</span>
                                        </button>
                                      </div>
                                    </div>
                                  </>
                                )}
                              </Show>
                            </div>
                          </Match>

                          {/* Pestaña 2: Incidentes */}
                          <Match when={activeTab() === "incidentes"}>
                            <div class="lc-stack-sm">
                              <div class="small-text" style={{ opacity: "0.75" }}>
                                Dispara alertas automáticas evaluadas por el
                                motor GPS sobre velocidad cero o desvío del
                                corredor.
                              </div>

                              <button
                                type="button"
                                class="border error-border error-text small small-round responsive no-margin"
                                disabled={sending()}
                                onClick={simulateProlongedStop}
                              >
                                <i>pause_circle</i>
                                <span>
                                  Detención prolongada (0 km/h · 45 min)
                                </span>
                              </button>

                              <button
                                type="button"
                                class="border error-border error-text small small-round responsive no-margin"
                                disabled={sending()}
                                onClick={simulateOffRoute}
                              >
                                <i>wrong_location</i>
                                <span>Desvío de corredor / Bloqueo vial</span>
                              </button>

                              <Show
                                when={entry().alertas_activas.length > 0}
                                fallback={
                                  <AlertBanner
                                    tone="primary"
                                    icon="check_circle"
                                    message="Sin alertas activas para este viaje."
                                  />
                                }
                              >
                                <div class="small-text bold error-text">
                                  Alertas activas (
                                  {entry().alertas_activas.length})
                                </div>
                                <For each={entry().alertas_activas}>
                                  {(alerta) => (
                                    <AlertBanner
                                      tone={
                                        alerta.severidad === "Alta"
                                          ? "error"
                                          : "warning"
                                      }
                                      title={alerta.titulo}
                                      message={alerta.mensaje}
                                      action={
                                        <StatusChip
                                          label={
                                            ALERTA_SEVERITY_META[
                                              alerta.severidad
                                            ].label
                                          }
                                          toneClass={
                                            ALERTA_SEVERITY_META[
                                              alerta.severidad
                                            ].toneClass
                                          }
                                          size="sm"
                                        />
                                      }
                                    />
                                  )}
                                </For>
                              </Show>
                            </div>
                          </Match>

                          {/* Pestaña 3: Bitácora en vivo */}
                          <Match when={activeTab() === "bitacora"}>
                            <div class="lc-stack-sm">
                              <Show when={history().length > 0}>
                                <div class="lc-between">
                                  <span
                                    class="small-text"
                                    style={{ opacity: "0.72" }}
                                  >
                                    Últimos {history().length} puntos procesados
                                  </span>
                                  <button
                                    type="button"
                                    class="border small small-round no-margin"
                                    onClick={() => setHistory([])}
                                  >
                                    <i>delete_sweep</i>
                                    <span>Limpiar</span>
                                  </button>
                                </div>
                              </Show>

                              <Show
                                when={history().length > 0}
                                fallback={
                                  <EmptyState
                                    compact
                                    icon="sensors"
                                    title="Sin puntos enviados aún"
                                    description="Usa el slider, el mapa o una geocerca y pulsa Enviar punto GPS."
                                  />
                                }
                              >
                                <div
                                  class="lc-stack-sm"
                                  style={{
                                    "max-block-size": "22rem",
                                    "overflow-y": "auto",
                                  }}
                                >
                                  <For each={history()}>
                                    {(row) => {
                                      const matchedGeo = () =>
                                        row.punto.geocerca_codigo
                                          ? geoByCode().get(
                                              row.punto.geocerca_codigo,
                                            ) ?? null
                                          : null;
                                      return (
                                        <article class="no-elevate border small-round small-padding surface-container-low">
                                          <div class="lc-between">
                                            <span class="bold small-text">
                                              {row.viaje.codigo} ·{" "}
                                              {Math.round(
                                                row.punto.velocidad_kmh,
                                              )}{" "}
                                              km/h ·{" "}
                                              {Math.round(
                                                row.punto.progreso_ruta_pct ?? 0,
                                              )}
                                              %
                                            </span>
                                            <span
                                              class="small-text"
                                              style={{ opacity: "0.7" }}
                                            >
                                              {formatShortDateTime(
                                                row.punto.marca_tiempo,
                                              )}
                                            </span>
                                          </div>

                                          <div
                                            class="small-text"
                                            style={{
                                              opacity: "0.75",
                                              "margin-block-start": "0.2rem",
                                            }}
                                          >
                                            {row.punto.latitud.toFixed(4)},{" "}
                                            {row.punto.longitud.toFixed(4)} ·
                                            Desvío{" "}
                                            {(row.punto.desvio_km ?? 0).toFixed(
                                              1,
                                            )}{" "}
                                            km
                                          </div>

                                          <div
                                            class="lc-inline"
                                            style={{
                                              "flex-wrap": "wrap",
                                              "margin-block-start": "0.35rem",
                                            }}
                                          >
                                            <Show
                                              when={row.punto.geocerca_codigo}
                                              fallback={
                                                <StatusChip
                                                  label="Tramo libre"
                                                  toneClass="surface-container-highest"
                                                  size="sm"
                                                />
                                              }
                                            >
                                              {(code) => (
                                                <StatusChip
                                                  label={`${code()}${row.punto.geocerca_nombre ? ` · ${row.punto.geocerca_nombre}` : ""}`}
                                                  toneClass={
                                                    matchedGeo()
                                                      ? TIPO_ZONA_META[
                                                          matchedGeo()!
                                                            .tipo_zona
                                                        ].toneClass
                                                      : "primary-container"
                                                  }
                                                  size="sm"
                                                />
                                              )}
                                            </Show>
                                          </div>

                                          <For each={row.alertas_activas}>
                                            {(al) => (
                                              <div
                                                class="small-text bold error-text"
                                                style={{
                                                  "margin-block-start": "0.3rem",
                                                }}
                                              >
                                                Alerta: {al.titulo}
                                              </div>
                                            )}
                                          </For>
                                        </article>
                                      );
                                    }}
                                  </For>
                                </div>
                              </Show>
                            </div>
                          </Match>
                        </Switch>
                      </div>
                    </article>
                  </div>
                </div>
              </div>
            </>
          )}
        </Show>
      </Show>
    </div>
  );
}
