import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";

interface Props {
  icon?: string;
  title: string;
  description?: string;
  compact?: boolean;
  action?: JSX.Element;
}

/**
 * Estado vacío uniforme para tablas, tarjetas y listas en BeerCSS v5.
 */
export default function EmptyState(props: Props) {
  return (
    <div
      class={props.compact ? "center-align padding" : "center-align large-padding"}
    >
      <Show when={props.icon}>
        {(ic) => (
          <i class={props.compact ? "large primary-text" : "extra primary-text"}>
            {ic()}
          </i>
        )}
      </Show>
      <Show
        when={!props.compact}
        fallback={
          <div class="small-text bold" style={{ opacity: "0.8" }}>
            {props.title}
          </div>
        }
      >
        <h6 class="bold">{props.title}</h6>
      </Show>
      <Show when={props.description}>
        {(desc) => (
          <p
            class="small-text no-margin"
            style={{ opacity: "0.75", "margin-block-start": "0.25rem" }}
          >
            {desc()}
          </p>
        )}
      </Show>
      <Show when={props.action}>
        <div class="small-space" />
        <div>{props.action}</div>
      </Show>
    </div>
  );
}
