import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import {
  api,
  ApiError,
  type Camion,
  type Conductor,
  type EnvioResumen,
  type Geocerca,
  type ModalidadCarga,
  type Ruta,
  type ViajeResumen,
} from "@api/index";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import AlertBanner from "@components/ui/AlertBanner";
import ConfirmModal from "@components/ui/ConfirmModal";
import EmptyState from "@components/ui/EmptyState";
import ReasonModal from "@components/ui/ReasonModal";
import RouteSelector from "@components/ui/RouteSelector";
import StatusChip from "@components/ui/StatusChip";
import CapacidadBar from "@components/viajes/CapacidadBar";
import { formatDateTime, formatKg, openDatePicker } from "@lib/format";
import { VIAJE_STATUS_META } from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  viajeId: string;
  initialViaje?: ViajeResumen;
  rutas?: Ruta[];
  geocercas?: Geocerca[];
  initialCamiones?: Camion[];
  conductores?: Conductor[];
  initialEnvios?: EnvioResumen[];
}

function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function DetalleViajeView(props: Props) {
  const user = useState(sessionStore);
  const [viaje, setViaje] = createSignal<ViajeResumen | null>(
    () => props.initialViaje ?? null,
  );
  const [rutas, setRutas] = createSignal<Ruta[]>(() => props.rutas ?? []);
  const [geocercas, setGeocercas] = createSignal<Geocerca[]>(
    () => props.geocercas ?? [],
  );
  const [camiones, setCamiones] = createSignal<Camion[]>(
    () => props.initialCamiones ?? [],
  );
  const [conductores, setConductores] = createSignal<Conductor[]>(
    () => props.conductores ?? [],
  );
  const [envios, setEnvios] = createSignal<EnvioResumen[]>(
    () => props.initialEnvios ?? [],
  );
  const [loading, setLoading] = createSignal(() => !props.initialViaje);
  const [notFound, setNotFound] = createSignal(false);

  const [rutaId, setRutaId] = createSignal<number | null>(
    () => props.initialViaje?.id_ruta ?? null,
  );
  const [tipoViaje, setTipoViaje] = createSignal<ModalidadCarga>(
    () => props.initialViaje?.modalidad ?? "LCL",
  );
  const [camionId, setCamionId] = createSignal<number>(
    () => props.initialViaje?.id_camion ?? 0,
  );
  let fechaInputRef: HTMLInputElement | undefined;
  const [conductorId, setConductorId] = createSignal<number>(
    () => props.initialViaje?.id_conductor ?? 0,
  );
  const [nroCrt, setNroCrt] = createSignal(
    () => props.initialViaje?.nro_crt ?? "",
  );
  const [nroMicDta, setNroMicDta] = createSignal(
    () => props.initialViaje?.nro_mic_dta ?? "",
  );
  const [fechaSalida, setFechaSalida] = createSignal(() =>
    toDatetimeLocal(props.initialViaje?.fecha_salida),
  );
  const [selectedEnvioIds, setSelectedEnvioIds] = createSignal<number[]>(() =>
    props.initialViaje ? [...props.initialViaje.envio_ids] : [],
  );

  const [error, setError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);
  const [starting, setStarting] = createSignal(false);

  const [cancelOpen, setCancelOpen] = createSignal(false);
  const [cancelMotivo, setCancelMotivo] = createSignal("");
  const [cancelError, setCancelError] = createSignal<string | null>(null);
  const [cancelling, setCancelling] = createSignal(false);

  const [finishOpen, setFinishOpen] = createSignal(false);
  const [finishing, setFinishing] = createSignal(false);

  const applyViajeToForm = (v: ViajeResumen) => {
    setViaje(v);
    setRutaId(v.id_ruta);
    setTipoViaje(v.modalidad);
    setCamionId(v.id_camion);
    setConductorId(v.id_conductor);
    setNroCrt(v.nro_crt);
    setNroMicDta(v.nro_mic_dta);
    setFechaSalida(toDatetimeLocal(v.fecha_salida));
    setSelectedEnvioIds([...v.envio_ids]);
  };

  onSettled(() => {
    const idNum = Number(props.viajeId);
    if (!Number.isFinite(idNum) || idNum <= 0) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    void Promise.all([
      api.viajes.obtener(idNum),
      api.catalogos.rutas.listar(),
      api.catalogos.geocercas.listar(),
      api.catalogos.camiones.listar(),
      api.catalogos.conductores.listar(),
      api.envios.listar(),
    ])
      .then(([v, r, g, c, d, e]) => {
        applyViajeToForm(v);
        setRutas(r);
        setGeocercas(g);
        setCamiones(c);
        setConductores(d);
        setEnvios(e);
        setNotFound(false);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setError(
            err instanceof ApiError
              ? err.message
              : "No se pudo cargar el detalle del viaje.",
          );
        }
      })
      .finally(() => {
        setLoading(false);
      });
  });

  const canOperate = createMemo(() => {
    const current = user();
    return Boolean(current && ["admin", "operador_interno"].includes(current.rol));
  });
  const isEditable = createMemo(() => {
    const v = viaje();
    return Boolean(v && canOperate() && v.estado === "Programado");
  });

  const selectableTrucks = createMemo(() => {
    const v = viaje();
    if (!v) return [];
    return camiones().filter(
      (c) => c.id_camion === v.id_camion || c.estado === "Disponible",
    );
  });

  const selectableDrivers = createMemo(() => {
    const v = viaje();
    if (!v) return [];
    return conductores().filter(
      (d) => d.id_conductor === v.id_conductor || d.disponible,
    );
  });

  const currentRoute = createMemo(() => {
    const v = viaje();
    if (!v) return null;
    const id = isEditable() ? rutaId() : v.id_ruta;
    return rutas().find((r) => r.id_ruta === id) ?? null;
  });

  const routeEnvios = createMemo(() => {
    const v = viaje();
    if (!v) return [];
    const activeRuta = currentRoute();
    const rutaCode = activeRuta?.codigo ?? v.ruta_codigo;
    const mode = tipoViaje();
    const sameRouteAndMode = rutaCode === v.ruta_codigo && mode === v.modalidad;
    const currentSet = new Set(sameRouteAndMode ? v.envio_ids : []);
    return envios().filter(
      (e) =>
        currentSet.has(e.id_envio) ||
        (e.ruta_codigo === rutaCode &&
          e.modalidad === mode &&
          e.estado === "VerificadoOrigen" &&
          !e.viaje_codigo &&
          e.id_viaje === null),
    );
  });

  const enviosABordo = createMemo(() => {
    const v = viaje();
    if (!v) return [];
    const ids = new Set(isEditable() ? selectedEnvioIds() : v.envio_ids);
    return envios().filter((e) => ids.has(e.id_envio));
  });

  const activeMode = createMemo<ModalidadCarga>(() => {
    const v = viaje();
    if (!v) return tipoViaje();
    return isEditable() ? tipoViaje() : v.modalidad;
  });

  const currentTruck = createMemo(() => {
    const v = viaje();
    if (!v) return null;
    const id = isEditable() ? camionId() : v.id_camion;
    return camiones().find((c) => c.id_camion === id) ?? null;
  });

  const currentDriver = createMemo(() => {
    const v = viaje();
    if (!v) return null;
    const id = isEditable() ? conductorId() : v.id_conductor;
    return conductores().find((d) => d.id_conductor === id) ?? null;
  });

  const capacidadKg = createMemo(
    () => currentTruck()?.capacidad_kg ?? viaje()?.capacidad_kg ?? 0,
  );
  const cargaTotalKg = createMemo(() => {
    const v = viaje();
    if (!v) return 0;
    return isEditable()
      ? enviosABordo().reduce((sum, e) => sum + e.peso_kg, 0)
      : v.carga_kg;
  });
  const overCapacity = createMemo(
    () => capacidadKg() > 0 && cargaTotalKg() > capacidadKg(),
  );

  const isEnvioDisabled = (envio: EnvioResumen) => {
    if (!isEditable()) return true;
    if (selectedEnvioIds().includes(envio.id_envio)) return false;
    return tipoViaje() === "FCL" && selectedEnvioIds().length >= 1;
  };

  const toggleEnvio = (envio: EnvioResumen) => {
    if (isEnvioDisabled(envio)) return;
    setSelectedEnvioIds((prev) =>
      prev.includes(envio.id_envio)
        ? prev.filter((id) => id !== envio.id_envio)
        : tipoViaje() === "FCL"
          ? [envio.id_envio]
          : [...prev, envio.id_envio],
    );
  };

  const syncAll = async (updated: ViajeResumen) => {
    applyViajeToForm(updated);
    const [nextCamiones, nextConductores, nextEnvios] = await Promise.all([
      api.catalogos.camiones.listar(),
      api.catalogos.conductores.listar(),
      api.envios.listar(),
    ]);
    setCamiones(nextCamiones);
    setConductores(nextConductores);
    setEnvios(nextEnvios);
  };

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    const v = viaje();
    if (!v || !isEditable()) return;
    setError(null);
    if (rutaId() === null) {
      setError("Selecciona el origen y destino de la ruta.");
      return;
    }
    if (selectedEnvioIds().length === 0) {
      setError("El viaje debe tener al menos un envío asignado.");
      return;
    }
    if (overCapacity()) {
      setError("La carga excede la capacidad vehicular del camión.");
      return;
    }

    setSaving(true);
    try {
      const updated = await api.viajes.actualizar(v.id_viaje, {
        id_ruta: rutaId()!,
        id_camion: camionId(),
        id_conductor: conductorId(),
        modalidad: tipoViaje(),
        envio_ids: selectedEnvioIds(),
        nro_crt: nroCrt().trim(),
        nro_mic_dta: nroMicDta().trim(),
        fecha_salida: fechaSalida(),
      });
      await syncAll(updated);
      notify(`Cambios del viaje ${updated.codigo} guardados.`, "primary");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudieron guardar los cambios.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStartRoute = async () => {
    const v = viaje();
    if (
      !v ||
      !isEditable() ||
      rutaId() === null ||
      overCapacity() ||
      selectedEnvioIds().length === 0
    ) {
      return;
    }
    setError(null);
    setStarting(true);
    try {
      await api.viajes.actualizar(v.id_viaje, {
        id_ruta: rutaId()!,
        id_camion: camionId(),
        id_conductor: conductorId(),
        modalidad: tipoViaje(),
        envio_ids: selectedEnvioIds(),
        nro_crt: nroCrt().trim(),
        nro_mic_dta: nroMicDta().trim(),
        fecha_salida: fechaSalida(),
      });
      const started = await api.viajes.iniciar(v.id_viaje);
      await syncAll(started);
      notify(
        `Viaje ${started.codigo} iniciado. Unidad y envíos ahora En tránsito.`,
        "primary",
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo iniciar la ruta.",
      );
    } finally {
      setStarting(false);
    }
  };

  const handleConfirmFinish = async () => {
    const v = viaje();
    if (!v) return;
    setFinishing(true);
    try {
      const finished = await api.viajes.finalizar(v.id_viaje);
      await syncAll(finished);
      setFinishOpen(false);
      notify(
        `Viaje ${finished.codigo} finalizado. Camión ${finished.camion_placa} liberado a Disponible.`,
        "primary",
      );
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : "No se pudo finalizar el viaje.",
        "error",
      );
    } finally {
      setFinishing(false);
    }
  };

  const handleConfirmCancel = async (motivo: string) => {
    const v = viaje();
    if (!v) return;
    setCancelError(null);
    if (!motivo.trim()) {
      setCancelError("Debes ingresar un motivo de cancelación.");
      return;
    }
    setCancelling(true);
    try {
      const cancelled = await api.viajes.cancelar(v.id_viaje, motivo.trim());
      await syncAll(cancelled);
      setCancelOpen(false);
      setCancelMotivo("");
      notify(
        `Viaje ${cancelled.codigo} cancelado. Los envíos volvieron a cola disponible.`,
        "primary",
      );
    } catch (err) {
      setCancelError(
        err instanceof ApiError
          ? err.message
          : "No se pudo cancelar el viaje.",
      );
    } finally {
      setCancelling(false);
    }
  };

  const busy = createMemo(
    () => saving() || starting() || finishing() || cancelling(),
  );

  return (
    <Show
      when={!loading()}
      fallback={
        <article class="no-elevate border small-round padding surface-container-lowest">
          <div class="center-align small-text">Cargando detalle del viaje...</div>
        </article>
      }
    >
      <Show
        when={!notFound() && viaje()}
        fallback={
          <article class="no-elevate border small-round padding surface-container-lowest">
            <EmptyState
              icon="search_off"
              title="No encontramos el viaje solicitado"
              description="Verifica el código del viaje o regresa al listado de programación."
              action={
                <a href="/viajes" class="button primary small-round">
                  <i>arrow_back</i>
                  <span>Ir a viajes</span>
                </a>
              }
            />
          </article>
        }
      >
        {(v) => {
          const statusMeta = () => VIAJE_STATUS_META[v().estado];
          const hasGps = () =>
            v().ultima_latitud !== null && v().ultima_longitud !== null;

          return (
            <div
              style={{ display: "flex", "flex-direction": "column", gap: "1rem" }}
            >
              {/* Banners por estado */}
              <Show when={v().estado === "Cancelado"}>
                <AlertBanner
                  tone="error"
                  icon="block"
                  title="Viaje cancelado"
                  message="Todos los envíos fueron devueltos a cola sin viaje asignado."
                />
              </Show>

              <Show when={v().estado === "Finalizado"}>
                <AlertBanner
                  tone="primary"
                  icon="verified"
                  message={`Viaje finalizado. La unidad ${v().camion_placa} fue liberada a estado Disponible.`}
                />
              </Show>

              <Show when={error()}>
                {(msg) => <AlertBanner tone="error" message={msg()} />}
              </Show>

              {/* Layout 2 columnas: s8 principal + s4 lateral */}
              <div class="grid" style={{ "align-items": "start" }}>
                {/* Columna izquierda */}
                <div class="s8">
                  <form
                    id="form-detalle-viaje-page"
                    onSubmit={(e) => void handleSave(e)}
                    style={{
                      display: "flex",
                      "flex-direction": "column",
                      gap: "1rem",
                    }}
                  >
                    {/* Card 1: Unidad, conductor y documentos */}
                    <article class="no-elevate border small-round padding surface-container-lowest">
                      <div
                        class="row small-space"
                        style={{ "margin-block-end": "1rem" }}
                      >
                        <div class="max">
                          <div class="bold">
                            {v().codigo} · Asignación y documentos de tránsito
                          </div>
                          <div class="small-text" style={{ opacity: "0.75" }}>
                            {isEditable()
                              ? "Viaje en estado Programado: puedes editar ruta, unidad, conductor, documentos y envíos asignados."
                              : `${v().ruta_codigo} · ${v().ruta_nombre}`}
                          </div>
                        </div>
                        <StatusChip
                          label={statusMeta().label}
                          toneClass={statusMeta().toneClass}
                        />
                      </div>

                      <div
                        style={{
                          display: "flex",
                          "flex-direction": "column",
                          gap: "0.85rem",
                        }}
                      >
                        {/* Ruta y tipo de viaje (editables en Programado) */}
                        <Show when={isEditable()}>
                          <RouteSelector
                            rutas={rutas()}
                            geocercas={geocercas()}
                            selectedRutaId={rutaId()}
                            showMapPreview={false}
                            onSelect={(next) => {
                              const nextId = next?.id_ruta ?? null;
                              setRutaId(nextId);
                              if (
                                nextId === v().id_ruta &&
                                tipoViaje() === v().modalidad
                              ) {
                                setSelectedEnvioIds([...v().envio_ids]);
                              } else {
                                setSelectedEnvioIds([]);
                              }
                            }}
                          />
                        </Show>

                        <div class="field label prefix suffix border small-round no-margin">
                          <i>inventory_2</i>
                          <select
                            id="page-viaje-tipo"
                            disabled={!isEditable()}
                            value={tipoViaje()}
                            onChange={(e) => {
                              const nextMode = e.currentTarget
                                .value as ModalidadCarga;
                              setTipoViaje(nextMode);
                              if (
                                rutaId() === v().id_ruta &&
                                nextMode === v().modalidad
                              ) {
                                setSelectedEnvioIds([...v().envio_ids]);
                              } else {
                                setSelectedEnvioIds([]);
                              }
                            }}
                          >
                            <option value="LCL">
                              Transporte compartido consolidado (LCL)
                            </option>
                            <option value="FCL">
                              Transporte completo exclusivo (FCL)
                            </option>
                          </select>
                          <label for="page-viaje-tipo" class="active">
                            Tipo de viaje *
                          </label>
                          <i>arrow_drop_down</i>
                        </div>

                        <div class="grid">
                          <div class="s6">
                            <div class="field label prefix suffix border small-round no-margin">
                              <i>local_shipping</i>
                              <select
                                id="page-viaje-camion"
                                disabled={!isEditable()}
                                value={String(camionId())}
                                onChange={(e) =>
                                  setCamionId(Number(e.currentTarget.value))
                                }
                              >
                                <For each={selectableTrucks()}>
                                  {(truck) => (
                                    <option value={String(truck.id_camion)}>
                                      {truck.placa} · {truck.tipo_unidad} (
                                      {formatKg(truck.capacidad_kg)} kg)
                                    </option>
                                  )}
                                </For>
                              </select>
                              <label for="page-viaje-camion" class="active">
                                Camión asignado *
                              </label>
                              <i>arrow_drop_down</i>
                            </div>
                          </div>

                          <div class="s6">
                            <div class="field label prefix suffix border small-round no-margin">
                              <i>person</i>
                              <select
                                id="page-viaje-conductor"
                                disabled={!isEditable()}
                                value={String(conductorId())}
                                onChange={(e) =>
                                  setConductorId(Number(e.currentTarget.value))
                                }
                              >
                                <For each={selectableDrivers()}>
                                  {(driver) => (
                                    <option value={String(driver.id_conductor)}>
                                      {driver.nombre_completo} ·{" "}
                                      {driver.licencia}
                                    </option>
                                  )}
                                </For>
                              </select>
                              <label for="page-viaje-conductor" class="active">
                                Conductor *
                              </label>
                              <i>arrow_drop_down</i>
                            </div>
                          </div>
                        </div>

                        <div class="grid">
                          <div class="s6">
                            <div class="field label prefix border small-round no-margin">
                              <i>description</i>
                              <input
                                id="page-viaje-crt"
                                type="text"
                                placeholder=" "
                                required
                                disabled={!isEditable()}
                                class={{ active: Boolean(nroCrt()) }}
                                value={nroCrt()}
                                onInput={(e) => setNroCrt(e.currentTarget.value)}
                              />
                              <label
                                for="page-viaje-crt"
                                class={{ active: Boolean(nroCrt()) }}
                              >
                                N.º CRT *
                              </label>
                            </div>
                          </div>

                          <div class="s6">
                            <div class="field label prefix border small-round no-margin">
                              <i>assignment</i>
                              <input
                                id="page-viaje-mic"
                                type="text"
                                placeholder=" "
                                required
                                disabled={!isEditable()}
                                class={{ active: Boolean(nroMicDta()) }}
                                value={nroMicDta()}
                                onInput={(e) =>
                                  setNroMicDta(e.currentTarget.value)
                                }
                              />
                              <label
                                for="page-viaje-mic"
                                class={{ active: Boolean(nroMicDta()) }}
                              >
                                N.º MIC/DTA *
                              </label>
                            </div>
                          </div>
                        </div>

                        <div class="field label prefix suffix border small-round no-margin">
                          <i>schedule</i>
                          <input
                            ref={fechaInputRef}
                            id="page-viaje-salida"
                            type="datetime-local"
                            placeholder=" "
                            required
                            disabled={!isEditable()}
                            class={{ active: Boolean(fechaSalida()) }}
                            value={fechaSalida()}
                            onInput={(e) =>
                              setFechaSalida(e.currentTarget.value)
                            }
                          />
                          <label
                            for="page-viaje-salida"
                            class={{ active: Boolean(fechaSalida()) }}
                          >
                            Fecha y hora de salida *
                          </label>
                          <Show when={isEditable()}>
                            <a
                              role="button"
                              tabindex="0"
                              title="Abrir calendario"
                              aria-label="Abrir calendario"
                              onClick={(e) => {
                                e.preventDefault();
                                openDatePicker(fechaInputRef);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  openDatePicker(fechaInputRef);
                                }
                              }}
                            >
                              <i>calendar_month</i>
                            </a>
                          </Show>
                        </div>

                        <CapacidadBar
                          cargaKg={cargaTotalKg()}
                          capacidadKg={capacidadKg()}
                        />
                      </div>
                    </article>

                    {/* Card 2: Envíos a bordo / checklist editable */}
                    <article class="no-elevate border small-round padding surface-container-lowest">
                      <div
                        class="row small-space"
                        style={{ "margin-block-end": "0.75rem" }}
                      >
                        <div class="max">
                          <div class="bold">
                            {isEditable()
                              ? `Envíos asignados (${selectedEnvioIds().length}) y disponibles en ruta (${routeEnvios().length})`
                              : `Envíos asignados al viaje (${enviosABordo().length})`}
                          </div>
                          <Show when={isEditable()}>
                            <div class="small-text" style={{ opacity: "0.75" }}>
                              Marca o desmarca envíos para ajustar la carga, o
                              pulsa Ver envío para abrir el detalle completo.
                            </div>
                          </Show>
                        </div>
                        <StatusChip
                          label={
                            activeMode() === "FCL"
                              ? "Camión exclusivo (FCL)"
                              : "Consolidado (LCL)"
                          }
                          toneClass="primary-container"
                          size="sm"
                        />
                      </div>

                      <Show
                        when={isEditable()}
                        fallback={
                          <Show
                            when={enviosABordo().length > 0}
                            fallback={
                              <article class="no-elevate border small-round surface-container-low no-margin">
                                <EmptyState
                                  compact
                                  icon="inventory_2"
                                  title="Este viaje no tiene envíos asociados."
                                />
                              </article>
                            }
                          >
                            <div
                              style={{
                                display: "flex",
                                "flex-direction": "column",
                                gap: "0.55rem",
                              }}
                            >
                              <For each={enviosABordo()}>
                                {(envio) => (
                                  <div
                                    class="border small-round small-padding surface-container-low"
                                    style={{
                                      display: "flex",
                                      "align-items": "center",
                                      gap: "0.75rem",
                                    }}
                                  >
                                    <i
                                      class="primary-text"
                                      style={{ "flex-shrink": "0" }}
                                    >
                                      inventory_2
                                    </i>
                                    <div
                                      style={{
                                        flex: "1 1 auto",
                                        "min-inline-size": "0",
                                      }}
                                    >
                                      <div class="row small-space">
                                        <span class="bold small-text primary-text">
                                          {envio.codigo_seguimiento}
                                        </span>
                                        <StatusChip
                                          label={envio.modalidad}
                                          toneClass="secondary-container"
                                          size="sm"
                                        />
                                        <StatusChip
                                          label="Asignado"
                                          toneClass="primary-container"
                                          size="sm"
                                        />
                                      </div>
                                      <div
                                        class="small-text lc-truncate"
                                        style={{ opacity: "0.78" }}
                                      >
                                        {envio.cliente_nombre} ·{" "}
                                        {envio.cantidad_bultos} bultos
                                      </div>
                                    </div>
                                    <div
                                      style={{
                                        display: "flex",
                                        "align-items": "center",
                                        gap: "0.75rem",
                                        "margin-inline-start": "auto",
                                        "flex-shrink": "0",
                                      }}
                                    >
                                      <span
                                        class="bold small-text"
                                        style={{ "white-space": "nowrap" }}
                                      >
                                        {formatKg(envio.peso_kg)} kg
                                      </span>
                                      <a
                                        href={`/envios/${envio.id_envio}`}
                                        class="button border small small-round no-margin"
                                        style={{ "flex-shrink": "0" }}
                                      >
                                        <i>visibility</i>
                                        <span>Ver envío</span>
                                      </a>
                                    </div>
                                  </div>
                                )}
                              </For>
                            </div>
                          </Show>
                        }
                      >
                        <Show
                          when={routeEnvios().length > 0}
                          fallback={
                            <article class="no-elevate border small-round surface-container-low no-margin">
                              <EmptyState
                                compact
                                icon="inventory_2"
                                title="No hay envíos disponibles para esta ruta y modalidad."
                              />
                            </article>
                          }
                        >
                          <div
                            style={{
                              display: "flex",
                              "flex-direction": "column",
                              gap: "0.55rem",
                            }}
                          >
                            <For each={routeEnvios()}>
                              {(envio) => {
                                const checked = () =>
                                  selectedEnvioIds().includes(envio.id_envio);
                                const disabled = () => isEnvioDisabled(envio);
                                return (
                                  <div
                                    class={{
                                      border: true,
                                      "primary-border": checked(),
                                      "small-round": true,
                                      "small-padding": true,
                                      "surface-container-low": true,
                                    }}
                                    style={{
                                      display: "flex",
                                      "align-items": "center",
                                      gap: "0.75rem",
                                      opacity: disabled() ? "0.52" : "1",
                                    }}
                                  >
                                    <label
                                      class="checkbox"
                                      style={{ "flex-shrink": "0" }}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked()}
                                        disabled={disabled()}
                                        onChange={() => toggleEnvio(envio)}
                                      />
                                      <span />
                                    </label>
                                    <div
                                      style={{
                                        flex: "1 1 auto",
                                        "min-inline-size": "0",
                                        cursor: disabled()
                                          ? "not-allowed"
                                          : "pointer",
                                      }}
                                      onClick={() => toggleEnvio(envio)}
                                    >
                                      <div class="row small-space">
                                        <span class="bold small-text primary-text">
                                          {envio.codigo_seguimiento}
                                        </span>
                                        <StatusChip
                                          label={envio.modalidad}
                                          toneClass="secondary-container"
                                          size="sm"
                                        />
                                        <Show when={checked()}>
                                          <StatusChip
                                            label="Asignado"
                                            toneClass="primary-container"
                                            size="sm"
                                          />
                                        </Show>
                                      </div>
                                      <div
                                        class="small-text lc-truncate"
                                        style={{ opacity: "0.8" }}
                                      >
                                        {envio.cliente_nombre} ·{" "}
                                        {envio.cantidad_bultos} bultos
                                      </div>
                                    </div>
                                    <div
                                      style={{
                                        display: "flex",
                                        "align-items": "center",
                                        gap: "0.75rem",
                                        "margin-inline-start": "auto",
                                        "flex-shrink": "0",
                                      }}
                                    >
                                      <span
                                        class="bold small-text"
                                        style={{ "white-space": "nowrap" }}
                                      >
                                        {formatKg(envio.peso_kg)} kg
                                      </span>
                                      <a
                                        href={`/envios/${envio.id_envio}`}
                                        class="button border small small-round no-margin"
                                        style={{ "flex-shrink": "0" }}
                                      >
                                        <i>visibility</i>
                                        <span>Ver envío</span>
                                      </a>
                                    </div>
                                  </div>
                                );
                              }}
                            </For>
                          </div>
                        </Show>
                      </Show>
                    </article>

                    {/* Mapa interactivo de posición y recorrido del viaje */}
                    <LogisticsLiveMap
                      id={`viaje-map-${v().id_viaje}`}
                      title="Mapa en vivo del viaje"
                      height="360px"
                      rutas={rutas()}
                      geocercas={geocercas()}
                      viajes={[
                        {
                          ...v(),
                          id_ruta: currentRoute()?.id_ruta ?? v().id_ruta,
                          ruta_codigo:
                            currentRoute()?.codigo ?? v().ruta_codigo,
                          ruta_nombre:
                            currentRoute()?.nombre ?? v().ruta_nombre,
                        },
                      ]}
                    />

                    {/* Barra de acciones según estado */}
                    <Show
                      when={
                        (v().estado === "Programado" && canOperate()) ||
                        v().estado === "En Ruta"
                      }
                    >
                      <article class="no-elevate border small-round padding surface-container-lowest">
                        <Show when={v().estado === "Programado" && canOperate()}>
                          <div
                            class="row small-space"
                            style={{
                              "justify-content": "space-between",
                              "flex-wrap": "wrap",
                            }}
                          >
                            <button
                              type="button"
                              class="border error-border error-text small-round"
                              disabled={busy()}
                              onClick={() => {
                                setCancelError(null);
                                setCancelMotivo("");
                                setCancelOpen(true);
                              }}
                            >
                              <i>cancel</i>
                              <span>Cancelar viaje</span>
                            </button>

                            <div class="row small-space">
                              <button
                                type="submit"
                                class="border small-round"
                                disabled={
                                  busy() ||
                                  overCapacity() ||
                                  selectedEnvioIds().length === 0
                                }
                              >
                                <i>save</i>
                                <span>
                                  {saving()
                                    ? "Guardando..."
                                    : "Guardar cambios"}
                                </span>
                              </button>

                              <button
                                type="button"
                                class="primary small-round"
                                disabled={
                                  busy() ||
                                  overCapacity() ||
                                  selectedEnvioIds().length === 0
                                }
                                onClick={() => void handleStartRoute()}
                              >
                                <i>play_arrow</i>
                                <span>
                                  {starting()
                                    ? "Iniciando ruta..."
                                    : "Iniciar ruta"}
                                </span>
                              </button>
                            </div>
                          </div>
                        </Show>

                        <Show when={v().estado === "En Ruta"}>
                          <div
                            class="row small-space"
                            style={{
                              "justify-content": "space-between",
                              "flex-wrap": "wrap",
                            }}
                          >
                            <a
                              href="/tablero"
                              class="button border small-round"
                            >
                              <i>map</i>
                              <span>Ver en mapa</span>
                            </a>
                            <Show when={canOperate()}>
                              <button
                                type="button"
                                class="primary small-round"
                                disabled={busy()}
                                onClick={() => setFinishOpen(true)}
                              >
                                <i>flag</i>
                                <span>Finalizar viaje</span>
                              </button>
                            </Show>
                          </div>
                        </Show>
                      </article>
                    </Show>
                  </form>
                </div>

                {/* Columna derecha: ruta, telemetría y unidad */}
                <div
                  class="s4"
                  style={{
                    display: "flex",
                    "flex-direction": "column",
                    gap: "1rem",
                    position: "sticky",
                    "inset-block-start": "1rem",
                  }}
                >
                  {/* Corredor logístico */}
                  <article class="no-elevate border small-round padding surface-container-lowest">
                    <span class="small-text bold primary-text">
                      RUTA ASIGNADA
                    </span>
                    <div class="tiny-space" />
                    <div class="bold">
                      {currentRoute()
                        ? `${currentRoute()!.codigo} · ${currentRoute()!.nombre}`
                        : `${v().ruta_codigo} · ${v().ruta_nombre}`}
                    </div>
                    <Show when={currentRoute()}>
                      {(r) => (
                        <div
                          class="small-text"
                          style={{
                            display: "flex",
                            "flex-direction": "column",
                            gap: "0.3rem",
                            "margin-block-start": "0.5rem",
                            opacity: "0.85",
                          }}
                        >
                          <div>
                            <strong>Origen:</strong> {r().origen}
                          </div>
                          <div>
                            <strong>Destino:</strong> {r().destino}
                          </div>
                          <div>
                            <strong>Distancia:</strong>{" "}
                            {Math.round(r().distancia_km)} km ·{" "}
                            {r().nodos_codigos.length} puntos de control
                          </div>
                        </div>
                      )}
                    </Show>
                  </article>

                  {/* Unidad y conductor */}
                  <article class="no-elevate border small-round padding surface-container-lowest">
                    <span class="small-text bold primary-text">
                      UNIDAD Y CONDUCTOR
                    </span>
                    <div class="tiny-space" />
                    <div
                      class="small-text"
                      style={{
                        display: "flex",
                        "flex-direction": "column",
                        gap: "0.35rem",
                      }}
                    >
                      <div>
                        <strong>Camión:</strong>{" "}
                        {currentTruck()?.placa ?? v().camion_placa}{" "}
                        {currentTruck()
                          ? `(${currentTruck()!.tipo_unidad})`
                          : ""}
                      </div>
                      <div>
                        <strong>Capacidad máxima:</strong>{" "}
                        {formatKg(capacidadKg())} kg
                      </div>
                      <div>
                        <strong>Conductor:</strong>{" "}
                        {currentDriver()?.nombre_completo ??
                          v().conductor_nombre}
                      </div>
                      <Show when={currentDriver()}>
                        {(drv) => (
                          <>
                            <div>
                              <strong>Licencia:</strong> {drv().licencia}
                            </div>
                            <div>
                              <strong>Teléfono:</strong>{" "}
                              <a
                                href={`tel:${drv().telefono}`}
                                class="primary-text"
                              >
                                {drv().telefono}
                              </a>
                            </div>
                          </>
                        )}
                      </Show>
                    </div>
                  </article>

                  {/* Último reporte GPS */}
                  <Show when={hasGps()}>
                    <article class="no-elevate border small-round padding surface-container-lowest">
                      <div class="row small-space">
                        <i class="primary-text">satellite_alt</i>
                        <span class="small-text bold primary-text">
                          TELEMETRÍA GPS
                        </span>
                      </div>
                      <div class="tiny-space" />
                      <div
                        class="small-text"
                        style={{
                          display: "flex",
                          "flex-direction": "column",
                          gap: "0.25rem",
                        }}
                      >
                        <div>
                          Velocidad:{" "}
                          <strong>{v().ultima_velocidad_kmh ?? 0} km/h</strong>
                        </div>
                        <Show when={v().geocerca_actual_nombre}>
                          {(geo) => (
                            <div>
                              Zona: <strong>{geo()}</strong>
                            </div>
                          )}
                        </Show>
                        <div style={{ opacity: "0.78" }}>
                          Último reporte:{" "}
                          {formatDateTime(v().ultima_marca_tiempo)}
                        </div>
                        <div style={{ opacity: "0.68" }}>
                          {v().ultima_latitud!.toFixed(4)},{" "}
                          {v().ultima_longitud!.toFixed(4)}
                        </div>
                      </div>
                    </article>
                  </Show>
                </div>
              </div>

              {/* Modal Cancelar Viaje */}
              <ReasonModal
                open={cancelOpen()}
                onClose={() => setCancelOpen(false)}
                onSubmit={handleConfirmCancel}
                formId="form-page-cancelar-viaje"
                title={`Cancelar viaje ${v().codigo}`}
                subtitle="Los envíos asignados quedarán disponibles nuevamente sin viaje."
                motivo={cancelMotivo()}
                onMotivoChange={setCancelMotivo}
                motivoLabel="Motivo de cancelación *"
                confirmLabel="Confirmar cancelación"
                confirmIcon="cancel"
                confirmTone="error"
                cancelLabel="Volver"
                busy={cancelling()}
                busyLabel="Cancelando..."
                error={cancelError()}
              />

              {/* Modal Finalizar Viaje */}
              <ConfirmModal
                open={finishOpen()}
                onClose={() => setFinishOpen(false)}
                onConfirm={handleConfirmFinish}
                title={`Finalizar viaje ${v().codigo}`}
                subtitle="Se cerrará el viaje y el camión volverá a estado Disponible."
                confirmLabel="Finalizar viaje"
                confirmIcon="flag"
                confirmTone="primary"
                busy={finishing()}
                busyLabel="Finalizando..."
                width="28rem"
              >
                <p class="small-text no-margin">
                  ¿Confirmas el arribo y cierre operativo del viaje{" "}
                  <strong>{v().codigo}</strong> con la unidad{" "}
                  <strong>{v().camion_placa}</strong>? El camión quedará libre
                  para nuevas programaciones.
                </p>
              </ConfirmModal>
            </div>
          );
        }}
      </Show>
    </Show>
  );
}
