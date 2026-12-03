import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";

export type AlertTone = "error" | "primary" | "warning" | "info" | "neutral";

interface Props {
  tone?: AlertTone;
  icon?: string;
  title?: string;
  message?: string;
  children?: JSX.Element;
  action?: JSX.Element;
}

const TONE_CLASS: Record<AlertTone, string> = {
  error: "error-container",
  primary: "primary-container",
  warning: "amber2 black-text",
  info: "tertiary-container",
  neutral: "surface-container-low",
};

const DEFAULT_ICON: Record<AlertTone, string> = {
  error: "error",
  primary: "check_circle",
  warning: "warning",
  info: "info",
  neutral: "info",
};

/**
 * Banner contextual de avisos y errores construido con `<article>` nativo de BeerCSS v5.
 */
export default function AlertBanner(props: Props) {
  const tone = () => props.tone ?? "error";
  const icon = () => props.icon ?? DEFAULT_ICON[tone()];

  return (
    <article
      class={`no-elevate border small-round small-padding no-margin ${TONE_CLASS[tone()]}`}
      role={tone() === "error" ? "alert" : "status"}
    >
      <div
        class="lc-inline"
        style={{ gap: "var(--lc-space-3)", "align-items": "center" }}
      >
        <i style={{ "font-size": "var(--lc-icon-sm)", "flex-shrink": "0" }}>
          {icon()}
        </i>
        <div class="max" style={{ "min-inline-size": "0" }}>
          <Show when={props.title}>
            {(t) => <div class="bold small-text">{t()}</div>}
          </Show>
          <Show when={props.message}>
            {(m) => (
              <div class={props.title ? "small-text" : "small-text bold"}>
                {m()}
              </div>
            )}
          </Show>
          {props.children}
        </div>
        <Show when={props.action}>
          <div style={{ "flex-shrink": "0" }}>{props.action}</div>
        </Show>
      </div>
    </article>
  );
}
