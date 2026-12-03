import { For, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import StatusChip from "@components/ui/StatusChip";
import type { EnvioDetalle } from "@data/types";
import { formatDateTime, formatKg } from "@lib/format";
import { notify } from "@stores/index";

interface Props {
  envio: EnvioDetalle;
}

export default function TabAlmacenPod(props: Props) {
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
                label={props.envio.pod.entregado ? "Entregado" : "Pendiente"}
                toneClass={
                  props.envio.pod.entregado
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
              {props.envio.pod.entregado
                ? `Receptor: ${props.envio.pod.receptor} · Entregado el ${formatDateTime(props.envio.pod.fechaHora)}`
                : "La Prueba de Entrega estará disponible cuando se complete el Check-out en almacén destino."}
            </div>
          </div>

          <button
            type="button"
            class={
              props.envio.pod.entregado
                ? "primary small small-round no-margin"
                : "border small small-round no-margin"
            }
            disabled={!props.envio.pod.entregado}
            onClick={() =>
              notify(
                `Descargando ${props.envio.pod.archivoNombre ?? "POD.pdf"}...`,
                "primary",
              )
            }
          >
            <i>download</i>
            <span>Descargar POD (PDF)</span>
          </button>
        </div>
      </article>

      {/* Historial de movimientos físicos en almacén */}
      <article class="no-elevate border small-round padding surface-container-lowest">
        <div class="row small-space" style={{ "margin-block-end": "0.85rem" }}>
          <h6 class="max no-margin bold">Historial de movimientos CFS</h6>
          <span class="small-text" style={{ opacity: "0.72" }}>
            {props.envio.movimientosAlmacen.length} registros
          </span>
        </div>

        <Show
          when={props.envio.movimientosAlmacen.length > 0}
          fallback={
            <EmptyState
              compact
              icon="warehouse"
              title="Aún no se registraron ingresos ni salidas en almacenes CFS."
            />
          }
        >
          <div class="lc-stack" style={{ gap: "0.7rem" }}>
            <For each={props.envio.movimientosAlmacen}>
              {(mov) => {
                const isAnomaly = !mov.precintoIntacto;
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
                        label={mov.tipo}
                        toneClass={
                          isAnomaly
                            ? "error-container"
                            : mov.tipo === "Salida a Ruta"
                              ? "blue2 black-text"
                              : "primary-container"
                        }
                        size="sm"
                      />
                      <span class="bold small-text">
                        {mov.recinto} · Bahía {mov.bahiaCodigo}
                      </span>
                      <span
                        class="small-text"
                        style={{
                          "margin-inline-start": "auto",
                          opacity: "0.72",
                        }}
                      >
                        {formatDateTime(mov.fechaHora)}
                      </span>
                    </div>

                    <div
                      class="row small-space wrap small-text"
                      style={{ gap: "1.15rem", opacity: "0.85" }}
                    >
                      <span>
                        Peso báscula:{" "}
                        <strong>{formatKg(mov.pesoBasculaKg, true)} kg</strong>{" "}
                        (decl. {formatKg(props.envio.pesoKg, true)} kg)
                      </span>
                      <span>
                        Bultos recibidos:{" "}
                        <strong>{mov.bultosRecibidos}</strong> (decl.{" "}
                        {props.envio.bultos})
                      </span>
                      <span>
                        Precinto:{" "}
                        <strong
                          class={
                            mov.precintoIntacto ? "primary-text" : "error-text"
                          }
                        >
                          {mov.precintoIntacto ? "Intacto" : "Observado / Roto"}
                        </strong>
                      </span>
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
