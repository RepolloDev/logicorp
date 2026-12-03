import { createMemo, createSignal, For, Show } from "solid-js";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import AlertBanner from "@components/ui/AlertBanner";
import ConfirmModal from "@components/ui/ConfirmModal";
import EmptyState from "@components/ui/EmptyState";
import ReasonModal from "@components/ui/ReasonModal";
import RouteSelector from "@components/ui/RouteSelector";
import StatusChip from "@components/ui/StatusChip";
import CapacidadBar from "@components/viajes/CapacidadBar";
import { DataClientError, dataMiddleware } from "@data/index";
import type {
  CamionResumen,
  ConductorResumen,
  EnvioResumen,
  Geocerca,
  Modality,
  Ruta,
  ViajeResumen,
} from "@data/types";
import { formatKg, openDatePicker } from "@lib/format";
import { VIAJE_STATUS_META } from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  initialViaje: ViajeResumen;
  rutas: Ruta[];
  geocercas: Geocerca[];
  initialCamiones: CamionResumen[];
  conductores: ConductorResumen[];
  initialEnvios: EnvioResumen[];
}

export default function DetalleViajeView(props: Props) {
  const user = useState(sessionStore);
  const [viaje, setViaje] = createSignal<ViajeResumen>(
    () => props.initialViaje,
  );
  const [camiones, setCamiones] = createSignal<CamionResumen[]>(
    () => props.initialCamiones,
  );
  const [envios, setEnvios] = createSignal<EnvioResumen[]>(
    () => props.initialEnvios,
  );

  const [rutaId, setRutaId] = createSignal<number | null>(
    () => props.initialViaje.rutaId,
  );
  const [tipoViaje, setTipoViaje] = createSignal<Modality>(
    () => props.initialViaje.modalidad,
  );
  const [camionId, setCamionId] = createSignal<number>(
    () => props.initialViaje.camionId,
  );
  let fechaInputRef: HTMLInputElement | undefined;
  const [conductorId, setConductorId] = createSignal<number>(
    () => props.initialViaje.conductorId,
  );
  const [nroCrt, setNroCrt] = createSignal(() => props.initialViaje.nroCrt);
  const [nroMicDta, setNroMicDta] = createSignal(
    () => props.initialViaje.nroMicDta,
  );
  const [fechaSalida, setFechaSalida] = createSignal(
    () => props.initialViaje.fechaSalida,
  );
  const [selectedEnvioIds, setSelectedEnvioIds] = createSignal<number[]>(() => [
    ...props.initialViaje.envioIds,
  ]);

  const [error, setError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);
  const [starting, setStarting] = createSignal(false);

  const [cancelOpen, setCancelOpen] = createSignal(false);
  const [cancelMotivo, setCancelMotivo] = createSignal("");
  const [cancelError, setCancelError] = createSignal<string | null>(null);
  const [cancelling, setCancelling] = createSignal(false);

  const [finishOpen, setFinishOpen] = createSignal(false);
  const [finishing, setFinishing] = createSignal(false);

  const canOperate = createMemo(() =>
    ["admin", "operador_interno"].includes(user().rol),
  );
  const isEditable = createMemo(
    () => canOperate() && viaje().estado === "Programado",
  );

  const selectableTrucks = createMemo(() => {
    const v = viaje();
    return camiones().filter(
      (c) => c.id === v.camionId || c.estado === "Disponible",
    );
  });

  const selectableDrivers = createMemo(() => {
    const v = viaje();
    return props.conductores.filter(
      (d) => d.id === v.conductorId || d.disponible,
    );
  });

  const currentRoute = createMemo(() => {
    const id = isEditable() ? rutaId() : viaje().rutaId;
    return props.rutas.find((r) => r.id === id) ?? null;
  });

  const routeEnvios = createMemo(() => {
    const v = viaje();
    const activeRuta = currentRoute();
    const rutaCode = activeRuta?.codigo ?? v.rutaCodigo;
    const mode = tipoViaje();
    const sameRouteAndMode = rutaCode === v.rutaCodigo && mode === v.modalidad;
    const currentSet = new Set(sameRouteAndMode ? v.envioIds : []);
    return envios().filter(
      (e) =>
        currentSet.has(e.id) ||
        (e.rutaCodigo === rutaCode &&
          e.modalidad === mode &&
          e.estado === "VerificadoOrigen" &&
          !e.viajeCodigo),
    );
  });

  const enviosABordo = createMemo(() => {
    const ids = new Set(isEditable() ? selectedEnvioIds() : viaje().envioIds);
    return envios().filter((e) => ids.has(e.id));
  });

  const activeMode = createMemo<Modality>(() =>
    isEditable() ? tipoViaje() : viaje().modalidad,
  );

  const currentTruck = createMemo(() => {
    const id = isEditable() ? camionId() : viaje().camionId;
    return camiones().find((c) => c.id === id) ?? null;
  });

  const currentDriver = createMemo(() => {
    const id = isEditable() ? conductorId() : viaje().conductorId;
    return props.conductores.find((d) => d.id === id) ?? null;
  });

  const capacidadKg = createMemo(
    () => currentTruck()?.capacidadKg ?? viaje().capacidadKg,
  );
  const cargaTotalKg = createMemo(() =>
    isEditable()
      ? enviosABordo().reduce((sum, e) => sum + e.pesoKg, 0)
      : viaje().cargaKg,
  );
  const overCapacity = createMemo(
    () => capacidadKg() > 0 && cargaTotalKg() > capacidadKg(),
  );

  const isEnvioDisabled = (envio: EnvioResumen) => {
    if (!isEditable()) return true;
    if (selectedEnvioIds().includes(envio.id)) return false;
    return tipoViaje() === "FCL" && selectedEnvioIds().length >= 1;
  };

  const toggleEnvio = (envio: EnvioResumen) => {
    if (isEnvioDisabled(envio)) return;
    setSelectedEnvioIds((prev) =>
      prev.includes(envio.id)
        ? prev.filter((id) => id !== envio.id)
        : tipoViaje() === "FCL"
          ? [envio.id]
          : [...prev, envio.id],
    );
  };

  const syncAll = async (updated: ViajeResumen) => {
    setViaje(updated);
    setRutaId(updated.rutaId);
    setTipoViaje(updated.modalidad);
    setCamionId(updated.camionId);
    setConductorId(updated.conductorId);
    setNroCrt(updated.nroCrt);
    setNroMicDta(updated.nroMicDta);
    setFechaSalida(updated.fechaSalida);
    setSelectedEnvioIds([...updated.envioIds]);
    const [nextCamiones, nextEnvios] = await Promise.all([
      dataMiddleware.catalogos.camiones(),
      dataMiddleware.envios.list(),
    ]);
    setCamiones(nextCamiones);
    setEnvios(nextEnvios);
  };

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    if (!isEditable()) return;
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
      const updated = await dataMiddleware.viajes.editar(viaje().id, {
        id_ruta: rutaId()!,
        id_camion: camionId(),
        id_conductor: conductorId(),
        envio_ids: selectedEnvioIds(),
        nro_crt: nroCrt().trim(),
        nro_mic_dta: nroMicDta().trim(),
        fecha_salida: fechaSalida(),
      });
      await syncAll(updated);
      notify(`Cambios del viaje ${updated.codigo} guardados.`, "primary");
    } catch (err) {
      setError(
        err instanceof DataClientError
          ? err.message
          : "No se pudieron guardar los cambios.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStartRoute = async () => {
    if (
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
      await dataMiddleware.viajes.editar(viaje().id, {
        id_ruta: rutaId()!,
        id_camion: camionId(),
        id_conductor: conductorId(),
        envio_ids: selectedEnvioIds(),
        nro_crt: nroCrt().trim(),
        nro_mic_dta: nroMicDta().trim(),
        fecha_salida: fechaSalida(),
      });
      const started = await dataMiddleware.viajes.iniciar(viaje().id);
      await syncAll(started);
      notify(
        `Viaje ${started.codigo} iniciado. Unidad y envíos ahora En tránsito.`,
        "primary",
      );
    } catch (err) {
      setError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo iniciar la ruta.",
      );
    } finally {
      setStarting(false);
    }
  };

  const handleConfirmFinish = async () => {
    setFinishing(true);
    try {
      const finished = await dataMiddleware.viajes.finalizar(viaje().id);
      await syncAll(finished);
      setFinishOpen(false);
      notify(
        `Viaje ${finished.codigo} finalizado. Camión ${finished.camionPlaca} liberado a Disponible.`,
        "primary",
      );
    } catch (err) {
      notify(
        err instanceof DataClientError
          ? err.message
          : "No se pudo finalizar el viaje.",
        "error",
      );
    } finally {
      setFinishing(false);
    }
  };

  const handleConfirmCancel = async (motivo: string) => {
    setCancelError(null);
    if (!motivo.trim()) {
      setCancelError("Debes ingresar un motivo de cancelación.");
      return;
    }
    setCancelling(true);
    try {
      const cancelled = await dataMiddleware.viajes.cancelar(
        viaje().id,
        motivo.trim(),
      );
      await syncAll(cancelled);
      setCancelOpen(false);
      setCancelMotivo("");
      notify(
        `Viaje ${cancelled.codigo} cancelado. Los envíos volvieron a cola disponible.`,
        "primary",
      );
    } catch (err) {
      setCancelError(
        err instanceof DataClientError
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
  const statusMeta = createMemo(() => VIAJE_STATUS_META[viaje().estado]);

  return (
    <div style={{ display: "flex", "flex-direction": "column", gap: "1rem" }}>
      {/* Banners por estado */}
      <Show when={viaje().estado === "Cancelado"}>
        <AlertBanner
          tone="error"
          icon="block"
          title="Viaje cancelado"
          message={`Motivo registrado: ${viaje().motivoCancelacion || "Sin motivo especificado."}`}
        >
          <div
            class="small-text"
            style={{ opacity: "0.85", "margin-block-start": "0.15rem" }}
          >
            Todos los envíos fueron devueltos a cola sin viaje asignado.
          </div>
        </AlertBanner>
      </Show>

      <Show when={viaje().estado === "Finalizado"}>
        <AlertBanner
          tone="primary"
          icon="verified"
          message={`Viaje finalizado. La unidad ${viaje().camionPlaca} fue liberada a estado Disponible.`}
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
            style={{ display: "flex", "flex-direction": "column", gap: "1rem" }}
          >
            {/* Card 1: Unidad, conductor y documentos */}
            <article class="no-elevate border small-round padding surface-container-lowest">
              <div class="row small-space" style={{ "margin-block-end": "1rem" }}>
                <div class="max">
                  <div class="bold">Asignación y documentos de tránsito</div>
                  <div class="small-text" style={{ opacity: "0.75" }}>
                    {isEditable()
                      ? "Viaje en estado Programado: puedes editar ruta, unidad, conductor, documentos y envíos asignados."
                      : `${viaje().rutaCodigo} · ${viaje().rutaNombre}`}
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
                    rutas={props.rutas}
                    geocercas={props.geocercas}
                    selectedRutaId={rutaId()}
                    showMapPreview={false}
                    onSelect={(next) => {
                      const nextId = next?.id ?? null;
                      setRutaId(nextId);
                      if (
                        nextId === viaje().rutaId &&
                        tipoViaje() === viaje().modalidad
                      ) {
                        setSelectedEnvioIds([...viaje().envioIds]);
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
                      const nextMode = e.currentTarget.value as Modality;
                      setTipoViaje(nextMode);
                      if (
                        rutaId() === viaje().rutaId &&
                        nextMode === viaje().modalidad
                      ) {
                        setSelectedEnvioIds([...viaje().envioIds]);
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
                            <option value={String(truck.id)}>
                              {truck.placa} · {truck.tipoUnidad} (
                              {formatKg(truck.capacidadKg)} kg)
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
                            <option value={String(driver.id)}>
                              {driver.nombre} · {driver.licencia}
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
                        onInput={(e) => setNroMicDta(e.currentTarget.value)}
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
                    onInput={(e) => setFechaSalida(e.currentTarget.value)}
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
                      Marca o desmarca envíos para ajustar la carga, o pulsa Ver
                      envío para abrir el detalle completo.
                    </div>
                  </Show>
                </div>
                <Show when={activeMode()}>
                  {(mode) => (
                    <StatusChip
                      label={
                        mode() === "FCL"
                          ? "Camión exclusivo (FCL)"
                          : "Consolidado (LCL)"
                      }
                      toneClass="primary-container"
                      size="sm"
                    />
                  )}
                </Show>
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
                                  {envio.codigo}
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
                                {envio.clienteNombre} · {envio.bultos} bultos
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
                                {formatKg(envio.pesoKg)} kg
                              </span>
                              <a
                                href={`/envios/${envio.id}`}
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
                          selectedEnvioIds().includes(envio.id);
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
                                cursor: disabled() ? "not-allowed" : "pointer",
                              }}
                              onClick={() => toggleEnvio(envio)}
                            >
                              <div class="row small-space">
                                <span class="bold small-text primary-text">
                                  {envio.codigo}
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
                                {envio.clienteNombre} · {envio.bultos} bultos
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
                                {formatKg(envio.pesoKg)} kg
                              </span>
                              <a
                                href={`/envios/${envio.id}`}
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
              id={`viaje-map-${viaje().id}`}
              title="Mapa en vivo del viaje"
              height="360px"
              rutas={props.rutas}
              geocercas={props.geocercas}
              viajes={[
                {
                  ...viaje(),
                  rutaId: currentRoute()?.id ?? viaje().rutaId,
                  rutaCodigo: currentRoute()?.codigo ?? viaje().rutaCodigo,
                  rutaNombre: currentRoute()?.nombre ?? viaje().rutaNombre,
                },
              ]}
            />

            {/* Barra de acciones según estado */}
            <Show
              when={
                (viaje().estado === "Programado" && canOperate()) ||
                viaje().estado === "En Ruta"
              }
            >
              <article class="no-elevate border small-round padding surface-container-lowest">
                <Show when={viaje().estado === "Programado" && canOperate()}>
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
                          {saving() ? "Guardando..." : "Guardar cambios"}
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
                          {starting() ? "Iniciando ruta..." : "Iniciar ruta"}
                        </span>
                      </button>
                    </div>
                  </div>
                </Show>

                <Show when={viaje().estado === "En Ruta"}>
                  <div
                    class="row small-space"
                    style={{
                      "justify-content": "space-between",
                      "flex-wrap": "wrap",
                    }}
                  >
                    <a href="/tablero" class="button border small-round">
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
            <span class="small-text bold primary-text">RUTA ASIGNADA</span>
            <div class="tiny-space" />
            <div class="bold">
              {currentRoute()
                ? `${currentRoute()!.codigo} · ${currentRoute()!.nombre}`
                : `${viaje().rutaCodigo} · ${viaje().rutaNombre}`}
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
                    <strong>Distancia:</strong> {Math.round(r().distanciaKm)} km
                    · {r().nodosCodigos.length} puntos de control
                  </div>
                </div>
              )}
            </Show>
          </article>

          {/* Unidad y conductor */}
          <article class="no-elevate border small-round padding surface-container-lowest">
            <span class="small-text bold primary-text">UNIDAD Y CONDUCTOR</span>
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
                {currentTruck()?.placa ?? viaje().camionPlaca}{" "}
                {currentTruck() ? `(${currentTruck()!.tipoUnidad})` : ""}
              </div>
              <div>
                <strong>Capacidad máxima:</strong> {formatKg(capacidadKg())} kg
              </div>
              <div>
                <strong>Conductor:</strong>{" "}
                {currentDriver()?.nombre ?? viaje().conductorNombre}
              </div>
              <Show when={currentDriver()}>
                {(drv) => (
                  <>
                    <div>
                      <strong>Licencia:</strong> {drv().licencia}
                    </div>
                    <div>
                      <strong>Teléfono:</strong>{" "}
                      <a href={`tel:${drv().telefono}`} class="primary-text">
                        {drv().telefono}
                      </a>
                    </div>
                  </>
                )}
              </Show>
            </div>
          </article>

          {/* Último reporte GPS */}
          <Show when={viaje().ultimaPosicion}>
            {(pos) => (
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
                    Velocidad: <strong>{pos().velocidadKmh} km/h</strong>
                  </div>
                  <div style={{ opacity: "0.78" }}>
                    Último reporte: {pos().actualizadoHace}
                  </div>
                  <div style={{ opacity: "0.68" }}>
                    {pos().lat.toFixed(4)}, {pos().lng.toFixed(4)}
                  </div>
                </div>
              </article>
            )}
          </Show>
        </div>
      </div>

      {/* Modal Cancelar Viaje */}
      <ReasonModal
        open={cancelOpen()}
        onClose={() => setCancelOpen(false)}
        onSubmit={handleConfirmCancel}
        formId="form-page-cancelar-viaje"
        title={`Cancelar viaje ${viaje().codigo}`}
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
        title={`Finalizar viaje ${viaje().codigo}`}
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
          <strong>{viaje().codigo}</strong> con la unidad{" "}
          <strong>{viaje().camionPlaca}</strong>? El camión quedará libre para
          nuevas programaciones.
        </p>
      </ConfirmModal>
    </div>
  );
}
