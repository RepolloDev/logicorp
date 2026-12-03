import { Show } from "solid-js";

export interface StatusChipProps {
  label: string;
  toneClass: string;
  icon?: string;
  size?: "sm" | "md";
  title?: string;
}

/**
 * Etiqueta de estado nativa de BeerCSS v5 basada en `.badge.none` + helpers M3.
 */
export default function StatusChip(props: StatusChipProps) {
  return (
    <span
      class={`badge none small-round no-margin ${props.size === "sm" ? "small" : ""} ${props.toneClass}`}
      title={props.title ?? props.label}
    >
      <Show when={props.icon}>
        {(ic) => <i class="tiny">{ic()}</i>}
      </Show>
      <span>{props.label}</span>
    </span>
  );
}
