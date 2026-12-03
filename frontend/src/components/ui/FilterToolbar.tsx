import { For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";

export interface FilterOption<T extends string = string> {
  value: T;
  label: string;
  count?: number;
  icon?: string;
}

interface Props<T extends string = string> {
  options?: FilterOption<T>[];
  activeValue?: T;
  onSelect?: (value: T) => void;
  query?: string;
  onQueryChange?: (q: string) => void;
  searchPlaceholder?: string;
  ariaLabel?: string;
  extra?: JSX.Element;
}

/**
 * Barra uniforme de filtros (chips BeerCSS nativos) + buscador + controles opcionales.
 */
export default function FilterToolbar<T extends string = string>(
  props: Props<T>,
) {
  const hasOptions = () => Boolean(props.options && props.options.length > 0);
  const hasExtra = () => Boolean(props.extra);

  const renderChips = () => (
    <nav
      class="wrap small-space"
      style={{ margin: "0" }}
      aria-label={props.ariaLabel ?? "Filtros"}
    >
      <For each={props.options}>
        {(opt) => {
          const isActive = () => props.activeValue === opt.value;
          return (
            <button
              type="button"
              class={{
                chip: true,
                small: true,
                "small-round": true,
                "no-margin": true,
                fill: isActive(),
                active: isActive(),
                border: !isActive(),
              }}
              aria-pressed={isActive() ? "true" : "false"}
              onClick={() => props.onSelect?.(opt.value)}
            >
              <Show when={opt.icon}>{(ic) => <i>{ic()}</i>}</Show>
              <span>
                {opt.label}
                {opt.count !== undefined ? ` (${opt.count})` : ""}
              </span>
            </button>
          );
        }}
      </For>
    </nav>
  );

  return (
    <article class="no-elevate border small-round padding surface-container-lowest">
      <Show
        when={hasExtra()}
        fallback={
          <div
            style={{
              display: "flex",
              "flex-wrap": "wrap",
              "align-items": "center",
              "justify-content": "space-between",
              gap: "0.75rem",
            }}
          >
            <Show when={hasOptions()}>{renderChips()}</Show>

            <Show when={props.onQueryChange}>
              <div
                class="field prefix border small small-round no-margin"
                style={{
                  flex: "0 1 24rem",
                  "inline-size": "min(24rem, 100%)",
                  "min-inline-size": "min(100%, 18rem)",
                  "margin-inline-start": "auto",
                }}
              >
                <i>search</i>
                <input
                  type="search"
                  placeholder={props.searchPlaceholder ?? "Buscar..."}
                  value={props.query ?? ""}
                  onInput={(e) => props.onQueryChange?.(e.currentTarget.value)}
                />
              </div>
            </Show>
          </div>
        }
      >
        <div
          style={{
            display: "flex",
            "flex-direction": "column",
            gap: "0.75rem",
          }}
        >
          <Show when={hasOptions()}>{renderChips()}</Show>

          <div
            style={{
              display: "flex",
              "flex-wrap": "wrap",
              "align-items": "center",
              gap: "0.75rem",
            }}
          >
            <Show when={props.onQueryChange}>
              <div
                class="field prefix border small small-round no-margin"
                style={{
                  flex: "1 1 20rem",
                  "min-inline-size": "min(100%, 18rem)",
                }}
              >
                <i>search</i>
                <input
                  type="search"
                  placeholder={props.searchPlaceholder ?? "Buscar..."}
                  value={props.query ?? ""}
                  onInput={(e) => props.onQueryChange?.(e.currentTarget.value)}
                />
              </div>
            </Show>

            {props.extra}
          </div>
        </div>
      </Show>
    </article>
  );
}
