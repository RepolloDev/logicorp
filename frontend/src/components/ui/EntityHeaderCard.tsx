import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";

interface Props {
  title: string;
  subtitle?: string;
  badges?: JSX.Element;
  actions?: JSX.Element;
  banner?: JSX.Element;
}

/**
 * Cabecera estándar de páginas de detalle (título, badges de estado, acciones y banner contextual).
 */
export default function EntityHeaderCard(props: Props) {
  return (
    <article class="no-elevate border small-round padding surface-container-lowest">
      <div
        class="row small-space wrap"
        style={{ "justify-content": "space-between", "align-items": "center" }}
      >
        <div style={{ "min-inline-size": "0" }}>
          <div class="row small-space wrap" style={{ "align-items": "center" }}>
            <h5 class="no-margin bold">{props.title}</h5>
            {props.badges}
          </div>
          <Show when={props.subtitle}>
            {(sub) => (
              <div
                class="small-text"
                style={{ opacity: "0.75", "margin-block-start": "0.15rem" }}
              >
                {sub()}
              </div>
            )}
          </Show>
        </div>

        <Show when={props.actions}>
          <div
            class="row small-space wrap"
            style={{ "align-items": "center", "flex-shrink": "0" }}
          >
            {props.actions}
          </div>
        </Show>
      </div>

      <Show when={props.banner}>
        <div class="small-space" />
        {props.banner}
      </Show>
    </article>
  );
}
