import { createMemo, createSignal, For, Show } from "solid-js";
import {
  ApiError,
  descargarArchivo,
  verArchivo,
  type EnvioExpediente,
} from "@api/index";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import StatusChip from "@components/ui/StatusChip";
import { formatDateTime, formatKg } from "@lib/format";
import { notify } from "@stores/index";

interface Props {
  expediente: EnvioExpediente;
}

export default function TabAlmacenPod(props: Props) {
  const [downloadingPod, setDownloadingPod] = createSignal(false);

  const podMov = createMemo(
    () =>
      props.expediente.movimientos_almacen.find(
        (m) => m.tipo_movimiento === "Check-out POD",
      ) ?? null,
  );

  const entregado = createMemo(
    () => Boolean(podMov()) || props.expediente.envio.estado === "EntregadoPOD",
  );

  const handleViewPod = async () => {
    const mov = podMov();
    if (!mov || !mov.ruta_comprobante_entrega) return;
    setDownloadingPod(true);
    try {
      await verArchivo(
        "pod",
        mov.id_movimiento,
        `POD-${props.expediente.envio.codigo_seguimiento}.pdf`,
      );
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : "No se pudo abrir el comprobante POD.",
        "error",
      );
    } finally {
      setDownloadingPod(false);
    }
  };

  const handleDownloadPod = async () => {
    const mov = podMov();
    if (!mov || !mov.ruta_comprobante_entrega) return;
    setDownloadingPod(true);
    try {
      await descargarArchivo(
        "pod",
        mov.id_movimiento,
        `POD-${props.expediente.envio.codigo_seguimiento}.pdf`,
      );
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : "No se pudo descargar el comprobante POD.",
        "error",
      );
    } finally {
      setDownloadingPod(false);
    }
  };

  return (
    <div class="lc-stack">
      <AlertBanner tone="neutral" icon="warehouse">
        <div class="small-text">
          Esta pestaña es de <strong>solo lectura</strong>. Los registros
          físicos de recepción, cuarentena y entrega POD se realizan desde el
          módulo de{" "}
          <a href="/almacen" class="primary-text bold">
            Almacén CFS
          </a>
          .
        </div>
      </AlertBanner>

      {/* Tarjeta de Prueba de Entrega (POD) */}
      <article class="no-elevate border small-round padding surface-container-lowest">
        <div class="row small-space wrap">
          <div class="max">
            <div class="row small-space">
              <h6 class="no-margin bold">Prueba de Entrega (POD)</h6>
              <StatusChip
                label={entregado() ? "Entregado" : "Pendiente"}
                toneClass={
                  entregado()
                    ? "primary-container"
                    : "surface-container-highest"
                }
                size="sm"
              />
            </div>
            <div
              class="small-text"
              style={{ opacity: "0.78", "margin-block-start": "0.25rem" }}
            >
              {entregado()
                ? `Receptor: ${podMov()?.receptor_entrega ?? "Confirmado"} · Entregado el ${formatDateTime(podMov()?.fecha_hora)}`
                : "La Prueba de Entrega estará disponible cuando se complete el Check-out en almacén destino."}
            </div>
          </div>

          <div class="row small-space">
            <button
              type="button"
              class={
                podMov()?.ruta_comprobante_entrega
                  ? "primary small small-round no-margin"
                  : "border small small-round no-margin"
              }
              disabled={!podMov()?.ruta_comprobante_entrega || downloadingPod()}
              onClick={() => void handleViewPod()}
            >
              <i>visibility</i>
              <span>Ver POD</span>
            </button>
            <button
              type="button"
              class="border small small-round no-margin"
              disabled={!podMov()?.ruta_comprobante_entrega || downloadingPod()}
              onClick={() => void handleDownloadPod()}
            >
              <i>download</i>
              <span>
                {downloadingPod() ? "Cargando..." : "Descargar"}
              </span>
            </button>
          </div>
        </div>
      </article>

      {/* Historial de movimientos físicos en almacén */}
      <article class="no-elevate border small-round padding surface-container-lowest">
        <div class="row small-space" style={{ "margin-block-end": "0.85rem" }}>
          <h6 class="max no-margin bold">Historial de movimientos CFS</h6>
          <span class="small-text" style={{ opacity: "0.72" }}>
            {props.expediente.movimientos_almacen.length} registros
          </span>
        </div>

        <Show
          when={props.expediente.movimientos_almacen.length > 0}
          fallback={
            <EmptyState
              compact
              icon="warehouse"
              title="Aún no se registraron ingresos ni salidas en almacenes CFS."
            />
          }
        >
          <div class="lc-stack" style={{ gap: "0.7rem" }}>
            <For each={props.expediente.movimientos_almacen}>
              {(mov) => {
                const isAnomaly = mov.precinto_intacto === false;
                return (
                  <article class="no-elevate border small-round small-padding surface-container-low">
                    <div
                      class="row small-space wrap"
                      style={{
                        "align-items": "center",
                        "margin-block-end": "0.4rem",
                      }}
                    >
                      <StatusChip
                        label={mov.tipo_movimiento}
                        toneClass={
                          isAnomaly
                            ? "error-container"
                            : mov.tipo_movimiento === "Salida a Ruta"
                              ? "blue2 black-text"
                              : "primary-container"
                        }
                        size="sm"
                      />
                      <span class="bold small-text">
                        {mov.recinto_cfs ?? "Almacén CFS"}
                        {mov.codigo_bahia ? ` · Bahía ${mov.codigo_bahia}` : ""}
                      </span>
                      <span
                        class="small-text"
                        style={{
                          "margin-inline-start": "auto",
                          opacity: "0.72",
                        }}
                      >
                        {formatDateTime(mov.fecha_hora)}
                      </span>
                    </div>

                    <div
                      class="row small-space wrap small-text"
                      style={{ gap: "1.15rem", opacity: "0.85" }}
                    >
                      <Show when={mov.peso_bascula_kg !== null}>
                        <span>
                          Peso báscula:{" "}
                          <strong>
                            {formatKg(mov.peso_bascula_kg!, true)} kg
                          </strong>{" "}
                          (decl.{" "}
                          {formatKg(props.expediente.envio.peso_kg, true)} kg)
                        </span>
                      </Show>
                      <Show when={mov.bultos_recibidos !== null}>
                        <span>
                          Bultos recibidos:{" "}
                          <strong>{mov.bultos_recibidos}</strong> (decl.{" "}
                          {props.expediente.envio.cantidad_bultos})
                        </span>
                      </Show>
                      <Show when={mov.precinto_intacto !== null}>
                        <span>
                          Precinto:{" "}
                          <strong
                            class={
                              mov.precinto_intacto
                                ? "primary-text"
                                : "error-text"
                            }
                          >
                            {mov.precinto_intacto
                              ? "Intacto"
                              : "Observado / Roto"}
                          </strong>
                        </span>
                      </Show>
                    </div>

                    <Show when={mov.observaciones}>
                      <div
                        class="small-text"
                        style={{
                          opacity: "0.78",
                          "margin-block-start": "0.35rem",
                        }}
                      >
                        {mov.observaciones}
                      </div>
                    </Show>
                  </article>
                );
              }}
            </For>
          </div>
        </Show>
      </article>
    </div>
  );
}
