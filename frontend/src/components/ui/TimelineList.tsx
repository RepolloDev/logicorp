import { For, Show } from "solid-js";
import type { HitoSeguimiento } from "@api/index";
import EmptyState from "@components/ui/EmptyState";
import StatusChip from "@components/ui/StatusChip";
import { formatDateTime } from "@lib/format";
import { MODULO_HITO_META } from "@lib/status";

interface Props {
  hitos: HitoSeguimiento[];
  showInternalMeta?: boolean;
  emptyMessage?: string;
}

/**
 * Línea de tiempo cronológica compartida entre el portal operativo y el portal cliente.
 */
export default function TimelineList(props: Props) {
  return (
    <Show
      when={props.hitos.length > 0}
      fallback={
        <EmptyState
          compact
          icon="timeline"
          title={props.emptyMessage ?? "Aún no hay hitos registrados para este envío."}
        />
      }
    >
      <div class="lc-stack" style={{ gap: "0.7rem" }}>
        <For each={props.hitos}>
          {(hito) => {
            const meta = MODULO_HITO_META[hito.modulo];
            return (
              <article class="no-elevate border small-round small-padding surface-container-low">
                <div
                  class="row small-space top-align"
                  style={{ "align-items": "flex-start" }}
                >
                  <div
                    class="small-round surface-container-lowest border primary-text"
                    style={{
                      "inline-size": "2.25rem",
                      "block-size": "2.25rem",
                      display: "inline-flex",
                      "align-items": "center",
                      "justify-content": "center",
                      "flex-shrink": "0",
                    }}
                  >
                    <i class="small">{meta.icon}</i>
                  </div>

                  <div class="max" style={{ "min-inline-size": "0" }}>
                    <div
                      class="row small-space wrap"
                      style={{
                        "align-items": "center",
                        "margin-block-end": "0.25rem",
                      }}
                    >
                      <StatusChip
                        label={meta.label}
                        toneClass="primary-container"
                        size="sm"
                      />
                      <Show when={props.showInternalMeta}>
                        <StatusChip
                          label={hito.visible_cliente ? "Público" : "Interno"}
                          toneClass={
                            hito.visible_cliente
                              ? "secondary-container"
                              : "surface-container-highest"
                          }
                          size="sm"
                        />
                        <span class="small-text" style={{ opacity: "0.7" }}>
                          {hito.origen_hito === "Automatico" ? "Automático" : "Manual"} ·{" "}
                          {hito.usuario_nombre ?? "Sistema"}
                        </span>
                      </Show>
                      <span
                        class="small-text"
                        style={{
                          "margin-inline-start": "auto",
                          opacity: "0.72",
                        }}
                      >
                        {formatDateTime(hito.fecha_hora)}
                      </span>
                    </div>

                    <div class="small-text" style={{ "line-height": "1.45" }}>
                      {hito.descripcion}
                    </div>
                  </div>
                </div>
              </article>
            );
          }}
        </For>
      </div>
    </Show>
  );
}
