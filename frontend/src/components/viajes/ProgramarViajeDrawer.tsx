import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import {
  api,
  ApiError,
  type Camion,
  type Conductor,
  type EnvioResumen,
  type ModalidadCarga,
  type Ruta,
  type ViajeResumen,
} from "@api/index";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import RightDrawer from "@components/ui/RightDrawer";
import RouteSelector from "@components/ui/RouteSelector";
import StatusChip from "@components/ui/StatusChip";
import CapacidadBar from "@components/viajes/CapacidadBar";
import { formatKg, openDatePicker } from "@lib/format";
import { notify } from "@stores/index";

interface Props {
  open: boolean;
  onClose: () => void;
  rutas: Ruta[];
  camiones: Camion[];
  conductores: Conductor[];
  envios: EnvioResumen[];
  onCreated: (viaje: ViajeResumen) => void;
}

export default function ProgramarViajeDrawer(props: Props) {
  const availableTrucks = createMemo(() =>
    props.camiones.filter((c) => c.estado === "Disponible"),
  );
  const availableDrivers = createMemo(() =>
    props.conductores.filter((d) => d.disponible),
  );

  const [rutaId, setRutaId] = createSignal<number | null>(null);
  const [tipoViaje, setTipoViaje] = createSignal<ModalidadCarga>("LCL");
  const [camionId, setCamionId] = createSignal<number>(
    () => props.camiones.find((c) => c.estado === "Disponible")?.id_camion ?? 0,
  );
  const [conductorId, setConductorId] = createSignal<number>(
    () => props.conductores.find((d) => d.disponible)?.id_conductor ?? 0,
  );
  const [selectedEnvioIds, setSelectedEnvioIds] = createSignal<number[]>([]);
  const [nroCrt, setNroCrt] = createSignal("");
  const [nroMicDta, setNroMicDta] = createSignal("");
  const [fechaSalida, setFechaSalida] = createSignal("2026-12-04T06:00");
  const [error, setError] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);

  let fechaInputRef: HTMLInputElement | undefined;

  // Asegura selección válida cuando los catálogos cargan asincrónicamente
  createEffect(
    () => availableTrucks(),
    (trucks) => {
      if (
        trucks.length > 0 &&
        !trucks.some((t) => t.id_camion === camionId())
      ) {
        setCamionId(trucks[0].id_camion);
      }
    },
  );

  createEffect(
    () => availableDrivers(),
    (drivers) => {
      if (
        drivers.length > 0 &&
        !drivers.some((d) => d.id_conductor === conductorId())
      ) {
        setConductorId(drivers[0].id_conductor);
      }
    },
  );

  const selectedRoute = createMemo(
    () => props.rutas.find((r) => r.id_ruta === rutaId()) ?? null,
  );

  const selectedTruck = createMemo(
    () => props.camiones.find((c) => c.id_camion === camionId()) ?? null,
  );

  // Envíos en VerificadoOrigen sin viaje, filtrados por ruta Y por tipo de viaje (FCL / LCL)
  const eligibleEnvios = createMemo(() => {
    const ruta = selectedRoute();
    if (!ruta) return [];
    const mode = tipoViaje();
    return props.envios.filter(
      (e) =>
        e.ruta_codigo === ruta.codigo &&
        e.modalidad === mode &&
        e.estado === "VerificadoOrigen" &&
        !e.viaje_codigo &&
        e.id_viaje === null,
    );
  });

  const selectedEnvios = createMemo(() => {
    const ids = new Set(selectedEnvioIds());
    return eligibleEnvios().filter((e) => ids.has(e.id_envio));
  });

  const cargaTotalKg = createMemo(() =>
    selectedEnvios().reduce((sum, e) => sum + e.peso_kg, 0),
  );

  const capacidadKg = createMemo(() => selectedTruck()?.capacidad_kg ?? 0);
  const overCapacity = createMemo(
    () => capacidadKg() > 0 && cargaTotalKg() > capacidadKg(),
  );

  const isEnvioDisabled = (envio: EnvioResumen) => {
    const isChecked = selectedEnvioIds().includes(envio.id_envio);
    if (isChecked) return false;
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

  const resetForm = () => {
    setRutaId(null);
    setTipoViaje("LCL");
    setSelectedEnvioIds([]);
    setNroCrt("");
    setNroMicDta("");
    setFechaSalida("2026-12-04T06:00");
    setError(null);
  };

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    setError(null);

    const rId = rutaId();
    if (rId === null) {
      setError("Selecciona el origen y destino de la ruta.");
      return;
    }
    if (!selectedTruck()) {
      setError("Selecciona un camión disponible.");
      return;
    }
    if (!conductorId()) {
      setError("Selecciona un conductor disponible.");
      return;
    }
    if (selectedEnvioIds().length === 0) {
      setError("Marca al menos un envío verificado en origen para el viaje.");
      return;
    }
    if (overCapacity()) {
      setError("La carga seleccionada supera la capacidad del camión.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.viajes.crear({
        id_ruta: rId,
        id_camion: selectedTruck()!.id_camion,
        id_conductor: conductorId(),
        modalidad: tipoViaje(),
        envio_ids: selectedEnvioIds(),
        nro_crt: nroCrt().trim(),
        nro_mic_dta: nroMicDta().trim(),
        fecha_salida: fechaSalida(),
      });
      props.onCreated(created);
      notify(`Viaje ${created.codigo} programado correctamente.`, "primary");
      resetForm();
      props.onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo programar el viaje.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <RightDrawer
      open={props.open}
      onClose={props.onClose}
      title="Programar Viaje"
      subtitle="Asigna ruta, tipo de transporte, unidad y envíos verificados en origen"
      width="44rem"
      footer={
        <div class="row small-space">
          <button
            type="button"
            class="border small-round"
            style={{ flex: "1" }}
            disabled={submitting()}
            onClick={props.onClose}
          >
            <span>Cancelar</span>
          </button>
          <button
            type="submit"
            form="form-programar-viaje"
            class="primary small-round"
            style={{ flex: "1.4" }}
            disabled={
              submitting() ||
              overCapacity() ||
              availableTrucks().length === 0 ||
              selectedEnvioIds().length === 0
            }
          >
            <i>route</i>
            <span>{submitting() ? "Guardando..." : "Guardar viaje"}</span>
          </button>
        </div>
      }
    >
      <form
        id="form-programar-viaje"
        onSubmit={(e) => void handleSubmit(e)}
        style={{ display: "flex", "flex-direction": "column", gap: "1.1rem" }}
      >
        <Show when={error()}>
          {(msg) => <AlertBanner tone="error" message={msg()} />}
        </Show>

        <Show when={availableTrucks().length === 0}>
          <AlertBanner
            tone="error"
            icon="local_shipping"
            message="No hay camiones en estado Disponible en este momento."
          />
        </Show>

        {/* Ruta y tipo de viaje */}
        <div
          style={{ display: "flex", "flex-direction": "column", gap: "0.75rem" }}
        >
          <div class="bold">Ruta y tipo de viaje</div>
          <RouteSelector
            rutas={props.rutas}
            selectedRutaId={rutaId()}
            onSelect={(ruta) => {
              setRutaId(ruta?.id_ruta ?? null);
              setSelectedEnvioIds([]);
            }}
          />

          <div class="field label prefix suffix border small-round no-margin">
            <i>inventory_2</i>
            <select
              id="viaje-tipo"
              required
              value={tipoViaje()}
              onChange={(e) => {
                setTipoViaje(e.currentTarget.value as ModalidadCarga);
                setSelectedEnvioIds([]);
              }}
            >
              <option value="LCL">
                Transporte compartido consolidado (LCL)
              </option>
              <option value="FCL">Transporte completo exclusivo (FCL)</option>
            </select>
            <label for="viaje-tipo" class="active">
              Tipo de viaje *
            </label>
            <i>arrow_drop_down</i>
          </div>
        </div>

        {/* Camión y Conductor */}
        <div
          style={{ display: "flex", "flex-direction": "column", gap: "0.75rem" }}
        >
          <div class="bold">Unidad y conductor</div>

          <div class="field label prefix suffix border small-round no-margin">
            <i>local_shipping</i>
            <select
              id="viaje-camion"
              required
              disabled={availableTrucks().length === 0}
              value={String(camionId())}
              onChange={(e) => setCamionId(Number(e.currentTarget.value))}
            >
              <For each={availableTrucks()}>
                {(truck) => (
                  <option value={String(truck.id_camion)}>
                    {truck.placa} · {truck.tipo_unidad} (
                    {formatKg(truck.capacidad_kg)} kg)
                  </option>
                )}
              </For>
            </select>
            <label for="viaje-camion" class="active">
              Camión disponible *
            </label>
            <i>arrow_drop_down</i>
          </div>

          <div class="field label prefix suffix border small-round no-margin">
            <i>person</i>
            <select
              id="viaje-conductor"
              required
              disabled={availableDrivers().length === 0}
              value={String(conductorId())}
              onChange={(e) => setConductorId(Number(e.currentTarget.value))}
            >
              <For each={availableDrivers()}>
                {(driver) => (
                  <option value={String(driver.id_conductor)}>
                    {driver.nombre_completo} · {driver.licencia}
                  </option>
                )}
              </For>
            </select>
            <label for="viaje-conductor" class="active">
              Conductor disponible *
            </label>
            <i>arrow_drop_down</i>
          </div>
        </div>

        {/* Checklist de envíos filtrados por ruta y tipo de viaje */}
        <div>
          <div class="row small-space">
            <div class="max bold">
              Envíos{" "}
              {tipoViaje() === "FCL" ? "completos (FCL)" : "compartidos (LCL)"}{" "}
              disponibles ({eligibleEnvios().length})
            </div>
            <StatusChip
              label={
                tipoViaje() === "FCL"
                  ? "Máximo 1 envío exclusivo"
                  : "Consolidación múltiple"
              }
              toneClass="primary-container"
              size="sm"
            />
          </div>
          <div
            class="small-text"
            style={{ opacity: "0.75", margin: "0.2rem 0 0.6rem" }}
          >
            Solo se muestran envíos verificados en origen que coinciden con el
            tipo de viaje seleccionado.
          </div>

          <Show
            when={selectedRoute()}
            fallback={
              <article class="no-elevate border small-round surface-container-low no-margin">
                <EmptyState
                  compact
                  icon="route"
                  title="Selecciona el origen y destino de la ruta para listar los envíos disponibles."
                />
              </article>
            }
          >
            <Show
              when={eligibleEnvios().length > 0}
              fallback={
                <article class="no-elevate border small-round surface-container-low no-margin">
                  <EmptyState
                    compact
                    icon="inventory_2"
                    title={`No hay envíos ${tipoViaje() === "FCL" ? "completos (FCL)" : "compartidos (LCL)"} disponibles sin viaje para esta ruta.`}
                  />
                </article>
              }
            >
              <div
                style={{
                  display: "flex",
                  "flex-direction": "column",
                  gap: "0.5rem",
                }}
              >
                <For each={eligibleEnvios()}>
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
                          cursor: disabled() ? "not-allowed" : "pointer",
                          opacity: disabled() ? "0.48" : "1",
                        }}
                        onClick={() => toggleEnvio(envio)}
                      >
                        <label
                          class="checkbox"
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
                        <div class="max" style={{ "min-inline-size": "0" }}>
                          <div class="row small-space">
                            <span class="bold small-text primary-text">
                              {envio.codigo_seguimiento}
                            </span>
                            <StatusChip
                              label={envio.modalidad}
                              toneClass="secondary-container"
                              size="sm"
                            />
                          </div>
                          <div
                            class="small-text lc-truncate"
                            style={{ opacity: "0.8" }}
                          >
                            {envio.cliente_nombre} · {envio.cantidad_bultos}{" "}
                            bultos
                          </div>
                        </div>
                        <div
                          class="bold small-text"
                          style={{ "white-space": "nowrap" }}
                        >
                          {formatKg(envio.peso_kg)} kg
                        </div>
                      </div>
                    );
                  }}
                </For>
              </div>
            </Show>
          </Show>
        </div>

        {/* Barra de capacidad vehicular en vivo */}
        <Show when={selectedTruck()}>
          <CapacidadBar cargaKg={cargaTotalKg()} capacidadKg={capacidadKg()} />
        </Show>

        {/* Documentación de tránsito */}
        <div
          style={{ display: "flex", "flex-direction": "column", gap: "0.75rem" }}
        >
          <div class="bold">Documentos de tránsito internacional</div>

          <div class="grid">
            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>description</i>
                <input
                  id="viaje-crt"
                  type="text"
                  placeholder=" "
                  required
                  class={{ active: Boolean(nroCrt()) }}
                  value={nroCrt()}
                  onInput={(e) => setNroCrt(e.currentTarget.value)}
                />
                <label for="viaje-crt" class={{ active: Boolean(nroCrt()) }}>
                  N.º CRT *
                </label>
              </div>
            </div>

            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>assignment</i>
                <input
                  id="viaje-mic"
                  type="text"
                  placeholder=" "
                  required
                  class={{ active: Boolean(nroMicDta()) }}
                  value={nroMicDta()}
                  onInput={(e) => setNroMicDta(e.currentTarget.value)}
                />
                <label for="viaje-mic" class={{ active: Boolean(nroMicDta()) }}>
                  N.º MIC/DTA *
                </label>
              </div>
            </div>
          </div>

          <div class="field label prefix suffix border small-round no-margin">
            <i>schedule</i>
            <input
              ref={fechaInputRef}
              id="viaje-salida"
              type="datetime-local"
              placeholder=" "
              required
              class={{ active: Boolean(fechaSalida()) }}
              value={fechaSalida()}
              onInput={(e) => setFechaSalida(e.currentTarget.value)}
            />
            <label
              for="viaje-salida"
              class={{ active: Boolean(fechaSalida()) }}
            >
              Fecha y hora de salida *
            </label>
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
          </div>
        </div>
      </form>
    </RightDrawer>
  );
}
