import { createEffect, createMemo, createSignal, Show } from "solid-js";
import {
  api,
  ApiError,
  descargarArchivo,
  verArchivo,
  type CanalAduana,
  type EnvioExpediente,
  type EstadoTramiteAduana,
  type TipoDocumentoAduana,
} from "@api/index";
import AlertBanner from "@components/ui/AlertBanner";
import PdfDropzone from "@components/ui/PdfDropzone";
import { formatDateTime } from "@lib/format";
import { notify } from "@stores/index";

interface Props {
  expediente: EnvioExpediente;
  canOperate: boolean;
  onReload: () => Promise<void>;
}

const ADUANAS_COMUNES = [
  "Frontera Tambo Quemado / Chungará",
  "Frontera Pisiga / Colchane",
  "Frontera Avaroa / Ollagüe",
  "Aduana Interior La Paz (El Alto)",
  "Aduana Interior Oruro (Pasto Grande)",
  "Aduana Interior Santa Cruz (Parque Industrial)",
];

function filenameFromPath(path: string | null | undefined): string | null {
  if (!path) return null;
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

export default function TabAduana(props: Props) {
  const [aduana, setAduana] = createSignal(
    props.expediente.tramite_aduanero?.aduana ?? ADUANAS_COMUNES[0],
  );
  const [tipoDoc, setTipoDoc] = createSignal<TipoDocumentoAduana>(
    props.expediente.tramite_aduanero?.tipo_documento ??
      (props.expediente.envio.tipo_operacion === "Exportacion" ? "DEX" : "DIM"),
  );
  const [nroDoc, setNroDoc] = createSignal(
    props.expediente.tramite_aduanero?.nro_documento ?? "",
  );
  const [canal, setCanal] = createSignal<CanalAduana>(
    props.expediente.tramite_aduanero?.canal ?? "Pendiente",
  );
  const [estadoTramite, setEstadoTramite] = createSignal<EstadoTramiteAduana>(
    props.expediente.tramite_aduanero?.estado ?? "En Transito Aduanero",
  );
  const [archivoFile, setArchivoFile] = createSignal<File | null>(null);
  const [archivoNombre, setArchivoNombre] = createSignal<string | null>(
    filenameFromPath(props.expediente.tramite_aduanero?.ruta_archivo),
  );
  const [saving, setSaving] = createSignal(false);
  const [downloading, setDownloading] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  createEffect(
    () => props.expediente.tramite_aduanero,
    (t) => {
      if (!t) return;
      setAduana(t.aduana);
      setTipoDoc(t.tipo_documento);
      setNroDoc(t.nro_documento);
      setCanal(t.canal);
      setEstadoTramite(t.estado);
      setArchivoNombre(filenameFromPath(t.ruta_archivo));
    },
  );

  // Regla de disponibilidad por estado del envío en el expediente aduanero
  const blockedPreTransit = createMemo(() =>
    ["Registrado", "VerificadoOrigen", "EnPausa"].includes(
      props.expediente.envio.estado,
    ),
  );

  const readOnlyPostCustoms = createMemo(() =>
    [
      "LiberadoAduana",
      "EnAlmacen",
      "Cuarentena",
      "EntregadoPOD",
      "Cancelado",
    ].includes(props.expediente.envio.estado),
  );

  const editable = createMemo(
    () => props.canOperate && !blockedPreTransit() && !readOnlyPostCustoms(),
  );

  const demoraAlerta = createMemo(() => {
    const t = props.expediente.tramite_aduanero;
    if (!t || t.estado === "Liberado / Levante") return null;
    const ingresoMs = new Date(t.fecha_ingreso).getTime();
    if (Number.isNaN(ingresoMs)) return null;
    const horasEnTramite = Math.max(
      0,
      Math.floor((Date.now() - ingresoMs) / 3_600_000),
    );
    if ((t.canal === "Rojo" || t.estado === "Observado") && horasEnTramite > 48) {
      return `Demora crítica en aduana: ${horasEnTramite} horas en Canal ${t.canal} / ${t.estado} (umbral > 48 h).`;
    }
    if (t.canal === "Amarillo" && horasEnTramite > 24) {
      return `Demora en aforo documental: ${horasEnTramite} horas en Canal Amarillo (umbral > 24 h).`;
    }
    return null;
  });

  const handleViewLevante = async () => {
    const t = props.expediente.tramite_aduanero;
    if (!t || !t.ruta_archivo) return;
    setDownloading(true);
    try {
      await verArchivo(
        "aduana",
        t.id_tramite,
        filenameFromPath(t.ruta_archivo) ?? `${t.tipo_documento}-${t.nro_documento}.pdf`,
      );
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : "No se pudo abrir el documento aduanero.",
        "error",
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadLevante = async () => {
    const t = props.expediente.tramite_aduanero;
    if (!t || !t.ruta_archivo) return;
    setDownloading(true);
    try {
      await descargarArchivo(
        "aduana",
        t.id_tramite,
        filenameFromPath(t.ruta_archivo) ?? `${t.tipo_documento}-${t.nro_documento}.pdf`,
      );
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : "No se pudo descargar el documento aduanero.",
        "error",
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (!editable()) return;
    setError(null);

    if (!nroDoc().trim()) {
      setError("Ingresa el número de documento aduanero.");
      return;
    }

    if (
      estadoTramite() === "Liberado / Levante" &&
      !archivoFile() &&
      !archivoNombre()
    ) {
      setError(
        "Para marcar el trámite como Liberado / Levante debes adjuntar el archivo PDF de respaldo.",
      );
      return;
    }

    setSaving(true);
    try {
      await api.envios.guardarAduana(props.expediente.envio.id_envio, {
        aduana: aduana(),
        tipo_documento: tipoDoc(),
        nro_documento: nroDoc().trim(),
        canal: canal(),
        estado: estadoTramite(),
        archivo_pdf: archivoFile(),
      });
      await props.onReload();
      setArchivoFile(null);
      notify("Expediente aduanero actualizado correctamente.", "primary");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo guardar el trámite aduanero.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div class="lc-stack">
      <Show when={blockedPreTransit()}>
        <AlertBanner
          tone="neutral"
          icon="info"
          title="Expediente aduanero disponible al iniciar tránsito"
        >
          <div class="small-text" style={{ opacity: "0.82" }}>
            El envío aún no ha iniciado su viaje internacional (estado actual:{" "}
            {props.expediente.envio.estado}). Una vez asignado e iniciado el viaje en{" "}
            <a href="/viajes" class="primary-text bold">
              Viajes
            </a>
            , podrás registrar el trámite aduanero aquí.
          </div>
        </AlertBanner>
      </Show>

      <Show when={demoraAlerta()}>
        {(msg) => (
          <AlertBanner
            tone="error"
            icon="schedule"
            title="Alerta de demora aduanera"
            message={msg()}
          />
        )}
      </Show>

      <Show when={readOnlyPostCustoms() && props.expediente.tramite_aduanero}>
        <AlertBanner
          tone="primary"
          icon="verified"
          message="Trámite aduanero cerrado en modo solo lectura (levante registrado o envío en etapa posterior)."
        />
      </Show>

      <Show when={error()}>
        {(msg) => <AlertBanner tone="error" message={msg()} />}
      </Show>

      <article class="no-elevate border small-round padding surface-container-lowest">
        <div class="row small-space" style={{ "margin-block-end": "0.85rem" }}>
          <div class="max">
            <h6 class="no-margin bold">Ficha de trámite aduanero</h6>
            <Show when={props.expediente.tramite_aduanero}>
              {(t) => (
                <div class="small-text" style={{ opacity: "0.75" }}>
                  Fecha de ingreso automática: {formatDateTime(t().fecha_ingreso)}
                </div>
              )}
            </Show>
          </div>
          <Show when={props.expediente.tramite_aduanero?.ruta_archivo}>
            <div class="row small-space">
              <button
                type="button"
                class="primary small small-round no-margin"
                disabled={downloading()}
                onClick={() => void handleViewLevante()}
              >
                <i>visibility</i>
                <span>Ver PDF</span>
              </button>
              <button
                type="button"
                class="border small small-round no-margin"
                disabled={downloading()}
                onClick={() => void handleDownloadLevante()}
              >
                <i>download</i>
                <span>
                  {downloading() ? "Cargando..." : "Descargar"}
                </span>
              </button>
            </div>
          </Show>
        </div>

        <form class="lc-form-stack" onSubmit={(e) => void handleSubmit(e)}>
          <div class="grid">
            <div class="s6">
              <div class="field label suffix border small-round no-margin">
                <select
                  id="aduana-recinto"
                  disabled={!editable()}
                  value={aduana()}
                  onChange={(e) => setAduana(e.currentTarget.value)}
                >
                  {ADUANAS_COMUNES.map((item) => (
                    <option value={item}>{item}</option>
                  ))}
                </select>
                <label for="aduana-recinto" class="active">
                  Recinto / Frontera aduanera *
                </label>
                <i>arrow_drop_down</i>
              </div>
            </div>

            <div class="s6">
              <div class="field label suffix border small-round no-margin">
                <select
                  id="aduana-tipo-doc"
                  disabled={!editable()}
                  value={tipoDoc()}
                  onChange={(e) =>
                    setTipoDoc(e.currentTarget.value as TipoDocumentoAduana)
                  }
                >
                  <option value="DIM">
                    Declaración de Mercancías de Importación (DIM)
                  </option>
                  <option value="DEX">
                    Declaración de Exportación (DEX)
                  </option>
                </select>
                <label for="aduana-tipo-doc" class="active">
                  Tipo de documento *
                </label>
                <i>arrow_drop_down</i>
              </div>
            </div>
          </div>

          <div class="grid">
            <div class="s4">
              <div class="field label border small-round no-margin">
                <input
                  id="aduana-nro-doc"
                  type="text"
                  placeholder=" "
                  required
                  disabled={!editable()}
                  class={{ active: Boolean(nroDoc()) }}
                  value={nroDoc()}
                  onInput={(e) => setNroDoc(e.currentTarget.value)}
                />
                <label
                  for="aduana-nro-doc"
                  class={{ active: Boolean(nroDoc()) }}
                >
                  N.º de documento *
                </label>
              </div>
            </div>

            <div class="s4">
              <div class="field label suffix border small-round no-margin">
                <select
                  id="aduana-canal"
                  disabled={!editable()}
                  value={canal()}
                  onChange={(e) =>
                    setCanal(e.currentTarget.value as CanalAduana)
                  }
                >
                  <option value="Pendiente">Pendiente (sin sorteo)</option>
                  <option value="Verde">Canal Verde (levante directo)</option>
                  <option value="Amarillo">
                    Canal Amarillo (aforo documental)
                  </option>
                  <option value="Rojo">Canal Rojo (aforo físico)</option>
                </select>
                <label for="aduana-canal" class="active">
                  Canal asignado *
                </label>
                <i>arrow_drop_down</i>
              </div>
            </div>

            <div class="s4">
              <div class="field label suffix border small-round no-margin">
                <select
                  id="aduana-estado"
                  disabled={!editable()}
                  value={estadoTramite()}
                  onChange={(e) =>
                    setEstadoTramite(
                      e.currentTarget.value as EstadoTramiteAduana,
                    )
                  }
                >
                  <option value="En Transito Aduanero">
                    En Tránsito Aduanero
                  </option>
                  <option value="En Recinto">En Recinto</option>
                  <option value="Observado">Observado</option>
                  <option value="Liberado / Levante">Liberado / Levante</option>
                </select>
                <label for="aduana-estado" class="active">
                  Estado del trámite *
                </label>
                <i>arrow_drop_down</i>
              </div>
            </div>
          </div>

          <div>
            <div class="bold small-text" style={{ "margin-block-end": "0.4rem" }}>
              Respaldo PDF de trámite / levante aduanero
            </div>
            <PdfDropzone
              label="Arrastra el PDF de levante o documento aduanero aquí"
              helper="Obligatorio para marcar el trámite como Liberado / Levante (PDF, máx. 5 MB)"
              file={archivoFile()}
              existingFileName={archivoNombre()}
              accept=".pdf,application/pdf"
              maxSizeMb={5}
              disabled={!editable()}
              onChange={(file) => {
                setArchivoFile(file);
                if (file) setArchivoNombre(file.name);
              }}
              onClearExisting={() => setArchivoNombre(null)}
            />
          </div>

          <Show when={editable()}>
            <div class="row" style={{ "justify-content": "flex-end" }}>
              <button
                type="submit"
                class="primary small-round no-margin"
                disabled={saving()}
              >
                <i>save</i>
                <span>{saving() ? "Guardando..." : "Guardar trámite"}</span>
              </button>
            </div>
          </Show>
        </form>
      </article>
    </div>
  );
}
