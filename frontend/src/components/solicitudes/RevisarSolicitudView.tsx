import { createMemo, createSignal, onSettled, Show } from "solid-js";
import {
  api,
  ApiError,
  descargarArchivo,
  verArchivo,
  type Cliente,
  type ModalidadCarga,
  type Ruta,
  type Solicitud,
  type TipoOperacion,
} from "@api/index";
import ContratoServicioTemplate, {
  type ContratoTemplateData,
} from "@components/print/ContratoServicioTemplate";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import PdfDropzone from "@components/ui/PdfDropzone";
import PrintPreviewModal from "@components/ui/PrintPreviewModal";
import ReasonModal from "@components/ui/ReasonModal";
import RouteSelector from "@components/ui/RouteSelector";
import StatusChip from "@components/ui/StatusChip";
import { formatDateTime, formatUsd, suggestTariff } from "@lib/format";
import { CLIENT_STATUS_META, SOLICITUD_STATUS_META } from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  solicitudId?: string | number;
  initialSolicitud?: Solicitud;
  cliente?: Cliente | null;
  rutas?: Ruta[];
}

export default function RevisarSolicitudView(props: Props) {
  const user = useState(sessionStore);
  const [solicitud, setSolicitud] = createSignal<Solicitud | null>(
    props.initialSolicitud ?? null,
  );
  const [cliente, setCliente] = createSignal<Cliente | null>(
    props.cliente ?? null,
  );
  const [rutas, setRutas] = createSignal<Ruta[]>(props.rutas ?? []);
  const [loading, setLoading] = createSignal(!props.initialSolicitud);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [envioCodigoCreado, setEnvioCodigoCreado] = createSignal<string | null>(
    null,
  );

  const [rutaId, setRutaId] = createSignal<number | null>(
    props.initialSolicitud?.id_ruta ?? null,
  );
  const [tipoOperacion, setTipoOperacion] = createSignal<TipoOperacion>(
    props.initialSolicitud?.tipo_operacion ?? "Importacion",
  );
  const [modalidad, setModalidad] = createSignal<ModalidadCarga>(
    props.initialSolicitud?.modalidad ?? "FCL",
  );
  const [pesoKg, setPesoKg] = createSignal(
    props.initialSolicitud ? String(props.initialSolicitud.peso_kg) : "",
  );
  const [bultos, setBultos] = createSignal(
    props.initialSolicitud
      ? String(props.initialSolicitud.cantidad_bultos)
      : "",
  );
  const [ppiUsd, setPpiUsd] = createSignal(
    props.initialSolicitud && props.initialSolicitud.ppi_usd !== null
      ? String(props.initialSolicitud.ppi_usd)
      : "",
  );
  const [piUsd, setPiUsd] = createSignal(
    props.initialSolicitud && props.initialSolicitud.pi_usd !== null
      ? String(props.initialSolicitud.pi_usd)
      : "",
  );
  const [notas, setNotas] = createSignal(
    props.initialSolicitud?.notas_acuerdo ?? "",
  );
  const [contratoFile, setContratoFile] = createSignal<File | null>(null);
  const [contratoNombre, setContratoNombre] = createSignal<string | null>(
    props.initialSolicitud?.contrato_documento?.nombre_archivo ?? null,
  );
  const [contratoBusy, setContratoBusy] = createSignal(false);

  const [formError, setFormError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);
  const [consolidating, setConsolidating] = createSignal(false);

  const [rejectOpen, setRejectOpen] = createSignal(false);
  const [rejectReason, setRejectReason] = createSignal("");
  const [rejectError, setRejectError] = createSignal<string | null>(null);
  const [rejecting, setRejecting] = createSignal(false);
  const [contractPreviewOpen, setContractPreviewOpen] = createSignal(false);

  const hydrateFromSolicitud = (sol: Solicitud) => {
    setSolicitud(sol);
    setRutaId(sol.id_ruta);
    setTipoOperacion(sol.tipo_operacion);
    setModalidad(sol.modalidad);
    setPesoKg(String(sol.peso_kg));
    setBultos(String(sol.cantidad_bultos));
    setPpiUsd(sol.ppi_usd !== null ? String(sol.ppi_usd) : "");
    setPiUsd(sol.pi_usd !== null ? String(sol.pi_usd) : "");
    setNotas(sol.notas_acuerdo ?? "");
    if (sol.contrato_documento?.nombre_archivo) {
      setContratoNombre(sol.contrato_documento.nombre_archivo);
    }
  };

  const contratoDoc = createMemo(
    () => solicitud()?.contrato_documento ?? null,
  );

  const handleOpenContrato = async (inline: boolean) => {
    const doc = contratoDoc();
    if (!doc) return;
    setContratoBusy(true);
    try {
      if (inline) {
        await verArchivo("documento", doc.id_documento, doc.nombre_archivo);
      } else {
        await descargarArchivo("documento", doc.id_documento, doc.nombre_archivo);
      }
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : "No se pudo abrir el contrato PDF.",
        "error",
      );
    } finally {
      setContratoBusy(false);
    }
  };

  onSettled(() => {
    if (props.initialSolicitud) return;
    const numericId = Number(props.solicitudId ?? "");
    if (!Number.isFinite(numericId) || numericId <= 0) {
      setLoadError("Identificador de solicitud no válido.");
      setLoading(false);
      return;
    }

    void (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [sol, rutaList] = await Promise.all([
          api.solicitudes.obtener(numericId),
          api.catalogos.rutas.listar().catch(() => [] as Ruta[]),
        ]);
        hydrateFromSolicitud(sol);
        setRutas(rutaList);
        const cli = await api.catalogos.clientes
          .obtener(sol.id_cliente)
          .catch(() => null);
        setCliente(cli);
      } catch (err) {
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "No se pudo cargar la solicitud comercial.",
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

  const isLocked = createMemo(() => {
    const sol = solicitud();
    if (!sol) return true;
    return (
      sol.estado === "Consolidada" ||
      sol.estado === "Rechazada" ||
      !canOperate()
    );
  });

  const clientStatus = createMemo(
    () => cliente()?.estado ?? solicitud()?.cliente_estado ?? "Activo",
  );
  const clientPaused = createMemo(() => clientStatus() !== "Activo");

  const selectedRoute = createMemo(
    () => rutas().find((r) => r.id_ruta === rutaId()) ?? null,
  );

  const marginSummary = createMemo(() => {
    const ppi = Number(ppiUsd());
    const pi = Number(piUsd());
    const validPpi = Number.isFinite(ppi) && ppiUsd().trim() !== "" ? ppi : 0;
    const validPi = Number.isFinite(pi) && piUsd().trim() !== "" ? pi : 0;
    const diff = validPpi - validPi;
    const pct = validPpi > 0 ? (diff / validPpi) * 100 : 0;
    return { ppi: validPpi, pi: validPi, diff, pct };
  });

  const busy = createMemo(() => saving() || consolidating() || rejecting());

  const contractData = createMemo<ContratoTemplateData>(() => {
    const sol = solicitud();
    return {
      codigo_solicitud: sol?.codigo ?? "",
      cliente_nombre: sol?.cliente_nombre ?? "",
      cliente: cliente(),
      ruta: selectedRoute(),
      ruta_codigo_fallback: sol?.ruta_codigo ?? "",
      tipo_operacion: tipoOperacion(),
      modalidad: modalidad(),
      peso_kg: Number(pesoKg()) || (sol?.peso_kg ?? 0),
      cantidad_bultos: Number(bultos()) || (sol?.cantidad_bultos ?? 0),
      ppi_usd: Number(ppiUsd()) || 0,
      notas_acuerdo: notas(),
    };
  });

  const handleSuggestTariff = () => {
    const ruta = selectedRoute();
    if (!ruta) return;
    const { ppi, pi } = suggestTariff(
      ruta.tarifa_base_usd,
      modalidad(),
      Number(pesoKg()) || 12000,
    );
    setPpiUsd(ppi.toFixed(2));
    setPiUsd(pi.toFixed(2));
    notify("Tarifa sugerida aplicada desde la ruta seleccionada.", "primary");
  };

  const buildValidatedPayload = () => {
    setFormError(null);
    const selectedId = rutaId();
    if (selectedId === null) {
      setFormError("Selecciona el origen y destino para asignar una ruta.");
      return null;
    }
    const pesoNum = Number(pesoKg());
    const bultosNum = Number(bultos());
    const ppiNum = Number(ppiUsd());
    const piNum = Number(piUsd());

    if (!(pesoNum > 0) || !(bultosNum > 0)) {
      setFormError(
        "El peso bruto y la cantidad de bultos deben ser mayores a cero.",
      );
      return null;
    }
    if (ppiUsd().trim() === "" || !Number.isFinite(ppiNum) || ppiNum < 0) {
      setFormError("Ingresa un precio acordado (USD) válido.");
      return null;
    }
    if (piUsd().trim() === "" || !Number.isFinite(piNum) || piNum < 0) {
      setFormError("Ingresa un costo interno (USD) válido.");
      return null;
    }

    return {
      id_ruta: selectedId,
      tipo_operacion: tipoOperacion(),
      modalidad: modalidad(),
      peso_kg: pesoNum,
      cantidad_bultos: bultosNum,
      ppi_usd: ppiNum,
      pi_usd: piNum,
      notas_acuerdo: notas().trim(),
    };
  };

  const handleSaveQuote = async (event: SubmitEvent) => {
    event.preventDefault();
    const current = solicitud();
    if (!current || isLocked()) return;
    const payload = buildValidatedPayload();
    if (!payload) return;

    setSaving(true);
    try {
      const updated = await api.solicitudes.actualizar(
        current.id_solicitud,
        payload,
      );
      hydrateFromSolicitud(updated);
      notify(
        `Cotización de ${updated.codigo} guardada (estado: ${updated.estado}).`,
        "primary",
      );
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "No se pudo guardar la cotización. Intenta nuevamente.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConsolidate = async () => {
    const current = solicitud();
    if (!current || isLocked() || clientPaused()) return;
    const payload = buildValidatedPayload();
    if (!payload) return;

    setConsolidating(true);
    try {
      // Guardar primero los cambios de ruta/carga/tarifas en la solicitud
      await api.solicitudes.actualizar(current.id_solicitud, payload);
      const consolidated = await api.solicitudes.consolidar(
        current.id_solicitud,
        {
          precio_acordado_usd: payload.ppi_usd,
          costo_interno_base_usd: payload.pi_usd,
          notas_acuerdo: payload.notas_acuerdo,
          contrato_pdf: contratoFile(),
        },
      );
      hydrateFromSolicitud(consolidated.solicitud);
      setEnvioCodigoCreado(consolidated.envio.codigo_seguimiento);
      setContratoFile(null);
      notify(
        `Solicitud consolidada en el envío ${consolidated.envio.codigo_seguimiento}.`,
        "primary",
      );
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "No se pudo consolidar la solicitud en un envío.",
      );
    } finally {
      setConsolidating(false);
    }
  };

  const handleConfirmReject = async (motivoText: string) => {
    const current = solicitud();
    if (!current) return;
    setRejectError(null);
    const motivo = motivoText.trim();
    if (!motivo) {
      setRejectError("Debes ingresar el motivo del rechazo.");
      return;
    }

    setRejecting(true);
    try {
      const rejected = await api.solicitudes.rechazar(
        current.id_solicitud,
        motivo,
      );
      hydrateFromSolicitud(rejected);
      setRejectOpen(false);
      setRejectReason("");
      notify(`Solicitud ${rejected.codigo} rechazada.`, "primary");
    } catch (err) {
      setRejectError(
        err instanceof ApiError
          ? err.message
          : "No se pudo rechazar la solicitud.",
      );
    } finally {
      setRejecting(false);
    }
  };

  const statusMeta = createMemo(() =>
    SOLICITUD_STATUS_META[solicitud()?.estado ?? "Abierta"],
  );
  const clientMeta = createMemo(() => CLIENT_STATUS_META[clientStatus()]);

  return (
    <Show
      when={!loading() && solicitud()}
      fallback={
        <article class="no-elevate border small-round padding surface-container-lowest">
          <EmptyState
            icon={loading() ? "hourglass_top" : "search_off"}
            title={
              loading()
                ? "Cargando solicitud comercial..."
                : (loadError() ?? "No encontramos la solicitud solicitada")
            }
            description={
              loading()
                ? "Obteniendo datos del acuerdo y ruta desde el servidor."
                : "Verifica el identificador o regresa al listado de solicitudes comerciales."
            }
            action={
              !loading() ? (
                <a href="/solicitudes" class="button primary small-round">
                  <span>Ir a solicitudes</span>
                </a>
              ) : undefined
            }
          />
        </article>
      }
    >
      {(sol) => (
        <div class="lc-stack">
          <Show when={clientPaused() && sol().estado !== "Consolidada"}>
            <AlertBanner
              tone="error"
              icon="warning"
              title={`Cliente en estado ${clientStatus()} (bloqueo de consolidación)`}
              message="Puedes editar y guardar la cotización o rechazar la solicitud, pero no se puede consolidar en envío hasta reactivar la cuenta del cliente en Catálogos."
            />
          </Show>

          <Show when={sol().estado === "Consolidada"}>
            <AlertBanner
              tone="primary"
              icon="verified"
              title={`Solicitud consolidada en el envío ${
                envioCodigoCreado() ??
                (sol().id_envio ? `#${sol().id_envio}` : "registrado")
              }`}
              message="El precio acordado y el costo interno quedaron congelados para la facturación del envío. Esta ficha se muestra en modo solo lectura."
              action={
                <a
                  href={
                    sol().id_envio ? `/envios/${sol().id_envio}` : "/envios"
                  }
                  class="button primary small small-round no-margin"
                >
                  <i>local_shipping</i>
                  <span>Ver envío</span>
                </a>
              }
            />
          </Show>

          <Show when={sol().estado === "Rechazada"}>
            <AlertBanner
              tone="neutral"
              icon="block"
              title="Solicitud rechazada"
              message={`Motivo registrado: ${sol().motivo_rechazo || "Sin motivo especificado."}`}
            />
          </Show>

          <Show
            when={
              !canOperate() &&
              sol().estado !== "Consolidada" &&
              sol().estado !== "Rechazada"
            }
          >
            <AlertBanner
              tone="neutral"
              icon="visibility"
              message="Vista en modo solo lectura para tu rol actual."
            />
          </Show>

          <Show when={formError()}>
            {(msg) => <AlertBanner tone="error" message={msg()} />}
          </Show>

          <div class="grid" style={{ "align-items": "start" }}>
            <div class="s8">
              <form
                id="form-revisar-solicitud"
                class="lc-stack"
                onSubmit={(e) => void handleSaveQuote(e)}
              >
                {/* Card 1: Datos de la solicitud y ruta */}
                <article class="no-elevate border small-round padding surface-container-lowest">
                  <div class="row small-space">
                    <div class="max">
                      <h6 class="no-margin bold">
                        Datos de solicitud · {sol().codigo}
                      </h6>
                      <div class="small-text" style={{ opacity: "0.75" }}>
                        Registrada el {formatDateTime(sol().fecha_creacion)}
                      </div>
                    </div>
                    <StatusChip
                      label={statusMeta().label}
                      toneClass={statusMeta().toneClass}
                    />
                  </div>

                  <div class="small-space" />

                  <Show
                    when={!isLocked()}
                    fallback={
                      <article class="no-elevate border small-round small-padding surface-container-low">
                        <div class="row small-space">
                          <i class="primary-text">alt_route</i>
                          <div class="max" style={{ "min-inline-size": "0" }}>
                            <div class="bold small-text">
                              {selectedRoute()
                                ? `${selectedRoute()!.codigo} · ${selectedRoute()!.nombre}`
                                : sol().ruta_codigo}
                            </div>
                            <Show when={selectedRoute()}>
                              {(r) => (
                                <div
                                  class="small-text"
                                  style={{ opacity: "0.78" }}
                                >
                                  {r().origen} a {r().destino} ·{" "}
                                  {Math.round(r().distancia_km)} km
                                </div>
                              )}
                            </Show>
                          </div>
                        </div>
                      </article>
                    }
                  >
                    <RouteSelector
                      rutas={rutas()}
                      selectedRutaId={rutaId()}
                      onSelect={(ruta) => setRutaId(ruta?.id_ruta ?? null)}
                    />
                  </Show>

              <div class="small-space" />

              <div class="grid">
                <div class="s6">
                  <div class="field label prefix suffix border small-round no-margin">
                    <i>sync_alt</i>
                    <select
                      id="rev-operacion"
                      name="tipo_operacion"
                      required
                      disabled={isLocked()}
                      value={tipoOperacion()}
                      onChange={(e) =>
                        setTipoOperacion(e.currentTarget.value as TipoOperacion)
                      }
                    >
                      <option value="Importacion">Importación</option>
                      <option value="Exportacion">Exportación</option>
                    </select>
                    <label for="rev-operacion" class="active">
                      Tipo de operación *
                    </label>
                    <i>arrow_drop_down</i>
                  </div>
                </div>

                <div class="s6">
                  <div class="field label prefix suffix border small-round no-margin">
                    <i>inventory_2</i>
                    <select
                      id="rev-modalidad"
                      name="modalidad"
                      required
                      disabled={isLocked()}
                      value={modalidad()}
                      onChange={(e) =>
                        setModalidad(e.currentTarget.value as ModalidadCarga)
                      }
                    >
                      <option value="FCL">Camión completo exclusivo</option>
                      <option value="LCL">Carga compartida consolidada</option>
                    </select>
                    <label for="rev-modalidad" class="active">
                      Modalidad de carga *
                    </label>
                    <i>arrow_drop_down</i>
                  </div>
                </div>
              </div>

              <div class="small-space" />

              <div class="grid">
                <div class="s6">
                  <div class="field label prefix border small-round no-margin">
                    <i>scale</i>
                    <input
                      id="rev-peso"
                      name="peso_kg"
                      type="number"
                      placeholder=" "
                      required
                      disabled={isLocked()}
                      min={1}
                      max={45000}
                      step="0.01"
                      inputmode="decimal"
                      class={{ active: Boolean(pesoKg()) }}
                      value={pesoKg()}
                      onInput={(e) => setPesoKg(e.currentTarget.value)}
                    />
                    <label
                      for="rev-peso"
                      class={{ active: Boolean(pesoKg()) }}
                    >
                      Peso bruto (kg) *
                    </label>
                  </div>
                </div>

                <div class="s6">
                  <div class="field label prefix border small-round no-margin">
                    <i>widgets</i>
                    <input
                      id="rev-bultos"
                      name="cantidad_bultos"
                      type="number"
                      placeholder=" "
                      required
                      disabled={isLocked()}
                      min={1}
                      max={500}
                      step={1}
                      inputmode="numeric"
                      class={{ active: Boolean(bultos()) }}
                      value={bultos()}
                      onInput={(e) => setBultos(e.currentTarget.value)}
                    />
                    <label
                      for="rev-bultos"
                      class={{ active: Boolean(bultos()) }}
                    >
                      Cantidad de bultos *
                    </label>
                  </div>
                </div>
              </div>
            </article>

            {/* Card 2: Cotización, notas y contrato */}
            <article class="no-elevate border small-round padding surface-container-lowest">
              <div class="row small-space">
                <h6 class="max no-margin bold">
                  Cotización y respaldo documental
                </h6>
                <Show when={!isLocked()}>
                  <button
                    type="button"
                    class="border small small-round no-margin"
                    disabled={rutaId() === null || busy()}
                    onClick={handleSuggestTariff}
                  >
                    <i>calculate</i>
                    <span>Sugerir tarifa</span>
                  </button>
                </Show>
              </div>

              <div class="small-space" />

              <div class="grid">
                <div class="s6">
                  <div class="field label prefix border small-round no-margin">
                    <i>attach_money</i>
                    <input
                      id="rev-ppi"
                      name="ppi_usd"
                      type="number"
                      placeholder=" "
                      required
                      disabled={isLocked()}
                      min={0}
                      step="0.01"
                      inputmode="decimal"
                      class={{ active: Boolean(ppiUsd()) }}
                      value={ppiUsd()}
                      onInput={(e) => setPpiUsd(e.currentTarget.value)}
                    />
                    <label
                      for="rev-ppi"
                      class={{ active: Boolean(ppiUsd()) }}
                    >
                      Precio acordado (USD) *
                    </label>
                  </div>
                </div>

                <div class="s6">
                  <div class="field label prefix border small-round no-margin">
                    <i>payments</i>
                    <input
                      id="rev-pi"
                      name="pi_usd"
                      type="number"
                      placeholder=" "
                      required
                      disabled={isLocked()}
                      min={0}
                      step="0.01"
                      inputmode="decimal"
                      class={{ active: Boolean(piUsd()) }}
                      value={piUsd()}
                      onInput={(e) => setPiUsd(e.currentTarget.value)}
                    />
                    <label for="rev-pi" class={{ active: Boolean(piUsd()) }}>
                      Costo interno (USD) *
                    </label>
                    <span class="helper">Oculto al cliente</span>
                  </div>
                </div>
              </div>

              <div class="small-space" />

              <div class="field textarea label border small-round no-margin">
                <textarea
                  id="rev-notas"
                  name="notas_acuerdo"
                  placeholder=" "
                  rows={3}
                  maxlength={500}
                  disabled={isLocked()}
                  class={{ active: Boolean(notas()) }}
                  value={notas()}
                  onInput={(e) => setNotas(e.currentTarget.value)}
                />
                <label
                  for="rev-notas"
                  class={{ active: Boolean(notas()) }}
                >
                  Notas del acuerdo comercial
                </label>
              </div>

              <div class="small-space" />

              <div class="lc-stack" style={{ gap: "0.55rem" }}>
                <div class="row small-space">
                  <div class="max bold small-text">
                    Contrato firmado (PDF opcional al consolidar)
                  </div>
                  <Show when={contratoDoc()?.ruta_archivo}>
                    <div class="row small-space">
                      <button
                        type="button"
                        class="primary small small-round no-margin"
                        disabled={contratoBusy()}
                        onClick={() => void handleOpenContrato(true)}
                      >
                        <i>visibility</i>
                        <span>Ver contrato PDF</span>
                      </button>
                      <button
                        type="button"
                        class="border small small-round no-margin"
                        disabled={contratoBusy()}
                        onClick={() => void handleOpenContrato(false)}
                      >
                        <i>download</i>
                        <span>Descargar</span>
                      </button>
                    </div>
                  </Show>
                  <Show when={!isLocked()}>
                    <button
                      type="button"
                      class="border small small-round no-margin"
                      onClick={() => setContractPreviewOpen(true)}
                    >
                      <i>print</i>
                      <span>Generar contrato (PDF)</span>
                    </button>
                  </Show>
                </div>

                <PdfDropzone
                  label="Arrastra el contrato firmado en PDF aquí"
                  helper="o haz clic para seleccionar desde tu equipo (PDF, máx. 5 MB)"
                  file={contratoFile()}
                  existingFileName={contratoNombre()}
                  accept=".pdf,application/pdf"
                  maxSizeMb={5}
                  disabled={isLocked()}
                  onChange={(file) => {
                    setContratoFile(file);
                    if (file) setContratoNombre(file.name);
                  }}
                  onClearExisting={() => setContratoNombre(null)}
                />
              </div>
            </article>

            {/* Barra de acciones operativas */}
            <Show when={!isLocked()}>
              <article class="no-elevate border small-round padding surface-container-lowest">
                <div
                  class="row small-space wrap"
                  style={{ "justify-content": "space-between" }}
                >
                  <button
                    type="button"
                    class="border error-border error-text small-round no-margin"
                    disabled={busy()}
                    onClick={() => {
                      setRejectError(null);
                      setRejectOpen(true);
                    }}
                  >
                    <i>cancel</i>
                    <span>Rechazar solicitud</span>
                  </button>

                  <div class="row small-space">
                    <button
                      type="submit"
                      class="border small-round no-margin"
                      disabled={busy()}
                    >
                      <i>save</i>
                      <span>
                        {saving() ? "Guardando..." : "Guardar cotización"}
                      </span>
                    </button>

                    <button
                      type="button"
                      class="primary small-round no-margin"
                      disabled={busy() || clientPaused()}
                      title={
                        clientPaused()
                          ? "Bloqueado: el cliente debe estar Activo para consolidar"
                          : "Congelar cotización y generar orden de envío"
                      }
                      onClick={() => void handleConsolidate()}
                    >
                      <i>task_alt</i>
                      <span>
                        {consolidating()
                          ? "Consolidando..."
                          : "Consolidar en envío"}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            </Show>
          </form>
        </div>

        {/* Columna derecha: contexto de cliente, margen y estado */}
        <div
          class="s4 lc-stack"
          style={{ position: "sticky", "inset-block-start": "1rem" }}
        >
          <article class="no-elevate border small-round padding surface-container-lowest">
            <div class="row small-space">
              <span class="max small-text bold primary-text">
                CONTACTO DEL CLIENTE
              </span>
              <StatusChip
                label={clientMeta().label}
                toneClass={clientMeta().toneClass}
                size="sm"
              />
            </div>

            <div class="small-space" />

            <div class="bold">
              {cliente()?.razon_social ?? sol().cliente_nombre}
            </div>
            <Show when={cliente()}>
              {(cli) => (
                <div
                  class="lc-stack small-text"
                  style={{ gap: "0.45rem", "margin-block-start": "0.65rem" }}
                >
                  <div class="row small-space">
                    <i class="small" style={{ opacity: "0.7" }}>
                      badge
                    </i>
                    <span>NIT / RUT: {cli().nit_rut}</span>
                  </div>
                  <Show when={cli().telefono}>
                    <div class="row small-space">
                      <i class="small" style={{ opacity: "0.7" }}>
                        call
                      </i>
                      <a href={`tel:${cli().telefono}`} class="primary-text">
                        {cli().telefono}
                      </a>
                    </div>
                  </Show>
                  <Show when={cli().correo_contacto}>
                    <div class="row small-space">
                      <i class="small" style={{ opacity: "0.7" }}>
                        mail
                      </i>
                      <a
                        href={`mailto:${cli().correo_contacto}`}
                        class="primary-text lc-truncate"
                        title={cli().correo_contacto ?? ""}
                      >
                        {cli().correo_contacto}
                      </a>
                    </div>
                  </Show>
                  <Show when={cli().direccion}>
                    <div class="row small-space">
                      <i class="small" style={{ opacity: "0.7" }}>
                        location_on
                      </i>
                      <span style={{ opacity: "0.85" }}>{cli().direccion}</span>
                    </div>
                  </Show>
                </div>
              )}
            </Show>
          </article>

          <article class="no-elevate border small-round padding surface-container-lowest">
            <h6 class="no-margin bold">Resumen financiero</h6>
            <div class="small-space" />
            <div class="lc-stack" style={{ gap: "0.5rem" }}>
              <div class="row small-space">
                <span class="max small-text" style={{ opacity: "0.8" }}>
                  Precio acordado (PPI)
                </span>
                <span class="bold">{formatUsd(marginSummary().ppi)}</span>
              </div>
              <div class="row small-space">
                <span class="max small-text" style={{ opacity: "0.8" }}>
                  Costo interno (PI)
                </span>
                <span class="bold">{formatUsd(marginSummary().pi)}</span>
              </div>
              <hr />
              <div class="row small-space">
                <span class="max small-text bold">Margen estimado</span>
                <span
                  class={{
                    bold: true,
                    "primary-text": marginSummary().diff >= 0,
                    "error-text": marginSummary().diff < 0,
                  }}
                >
                  {formatUsd(marginSummary().diff)} (
                  {marginSummary().pct.toFixed(1)}%)
                </span>
              </div>
            </div>
          </article>

          <article class="no-elevate border small-round padding surface-container-lowest">
            <h6 class="no-margin bold">Ciclo de la solicitud</h6>
            <div class="small-space" />
            <div class="lc-stack small-text" style={{ gap: "0.55rem" }}>
              <div class="row small-space">
                <i class="small primary-text">check_circle</i>
                <span class="max">1. Solicitud registrada (Abierta)</span>
              </div>
              <div class="row small-space">
                <i
                  class={`small ${sol().estado !== "Abierta" ? "primary-text" : ""}`}
                  style={{
                    opacity: sol().estado !== "Abierta" ? "1" : "0.4",
                  }}
                >
                  {sol().estado !== "Abierta"
                    ? "check_circle"
                    : "radio_button_unchecked"}
                </i>
                <span class="max">2. Tarifa y acuerdo (Cotizada)</span>
              </div>
              <div class="row small-space">
                <i
                  class={`small ${
                    sol().estado === "Consolidada"
                      ? "primary-text"
                      : sol().estado === "Rechazada"
                        ? "error-text"
                        : ""
                  }`}
                  style={{
                    opacity:
                      sol().estado === "Consolidada" ||
                      sol().estado === "Rechazada"
                        ? "1"
                        : "0.4",
                  }}
                >
                  {sol().estado === "Consolidada"
                    ? "check_circle"
                    : sol().estado === "Rechazada"
                      ? "cancel"
                      : "radio_button_unchecked"}
                </i>
                <span class="max">
                  {sol().estado === "Rechazada"
                    ? "3. Cierre: Solicitud rechazada"
                    : "3. Cierre: Consolidada en envío"}
                </span>
              </div>
            </div>
          </article>
        </div>
      </div>

      <ReasonModal
        open={rejectOpen()}
        onClose={() => setRejectOpen(false)}
        onSubmit={handleConfirmReject}
        formId="form-rechazar-solicitud"
        title={`Rechazar ${sol().codigo}`}
        subtitle="Esta acción cierra la solicitud comercial y registra el motivo en auditoría."
        motivo={rejectReason()}
        onMotivoChange={setRejectReason}
        motivoLabel="Motivo del rechazo *"
        maxLength={400}
        confirmLabel="Confirmar rechazo"
        confirmIcon="cancel"
        confirmTone="error"
        busy={rejecting()}
        busyLabel="Rechazando..."
        error={rejectError()}
      />

      <Show when={!isLocked()}>
        <PrintPreviewModal
          open={contractPreviewOpen()}
          onClose={() => setContractPreviewOpen(false)}
          title={`Contrato comercial · CTR-${sol().codigo}`}
          subtitle="Formato US-Letter (8.5 × 11 in) listo para imprimir o guardar como PDF"
          width="min(980px, 94vw)"
          height="92dvh"
          renderDocument={() => (
            <ContratoServicioTemplate data={contractData()} />
          )}
        />
      </Show>
        </div>
      )}
    </Show>
  );
}
