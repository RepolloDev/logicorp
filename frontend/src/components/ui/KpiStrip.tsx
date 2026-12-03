import { For, Show } from "solid-js";

export interface KpiItem {
  label: string;
  value: string | number;
  description?: string;
  icon?: string;
  iconToneClass?: string;
  valueClass?: string;
}

interface Props {
  items: KpiItem[];
  columns?: 2 | 3 | 4;
}

/**
 * Grilla uniforme de tarjetas KPI usando BeerCSS `.grid` + `<article>`.
 */
export default function KpiStrip(props: Props) {
  const colClass = () => {
    const cols = props.columns ?? (props.items.length === 3 ? 3 : 4);
    if (cols === 2) return "s6";
    if (cols === 3) return "s4";
    return "s3";
  };

  return (
    <div class="grid" style={{ "align-items": "stretch" }}>
      <For each={props.items}>
        {(item) => (
          <div class={colClass()}>
            <article
              class="no-elevate border small-round padding surface-container-lowest"
              style={{
                display: "flex",
                "flex-direction": "column",
                gap: item.icon ? "0.65rem" : "0.2rem",
                "block-size": "100%",
              }}
            >
              <Show
                when={item.icon}
                fallback={
                  <div class="small-text" style={{ opacity: "0.75" }}>
                    {item.label}
                  </div>
                }
              >
                {(ic) => (
                  <div class="row small-space top-align">
                    <div
                      class={`small-round small-padding ${item.iconToneClass ?? "surface-container"}`}
                      style={{
                        display: "inline-flex",
                        "align-items": "center",
                        "justify-content": "center",
                        "flex-shrink": "0",
                      }}
                      aria-hidden="true"
                    >
                      <i>{ic()}</i>
                    </div>
                    <div class="max small-text bold">{item.label}</div>
                  </div>
                )}
              </Show>

              <div>
                <h4
                  class={`no-margin bold ${item.valueClass ?? ""}`}
                  style={{ "line-height": "1.15" }}
                >
                  {item.value}
                </h4>
                <Show when={item.description}>
                  {(desc) => (
                    <p
                      class="small-text no-margin"
                      style={{ opacity: "0.78", "margin-block-start": "0.25rem" }}
                    >
                      {desc()}
                    </p>
                  )}
                </Show>
              </div>
            </article>
          </div>
        )}
      </For>
    </div>
  );
}
