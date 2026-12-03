import { Show } from "solid-js";
import { formatKg } from "@lib/format";

interface Props {
  cargaKg: number;
  capacidadKg: number;
  compact?: boolean;
}

/**
 * Indicador de capacidad vehicular basado en `<progress>` nativo de BeerCSS v5.
 */
export default function CapacidadBar(props: Props) {
  const pct = () =>
    props.capacidadKg > 0
      ? Math.round((props.cargaKg / props.capacidadKg) * 100)
      : 0;
  const clampedPct = () => Math.min(100, Math.max(0, pct()));
  const exceeded = () =>
    props.capacidadKg > 0 && props.cargaKg > props.capacidadKg;
  const excessKg = () => Math.max(0, props.cargaKg - props.capacidadKg);

  return (
    <Show
      when={!props.compact}
      fallback={
        <div
          style={{
            display: "flex",
            "flex-direction": "column",
            gap: "0.3rem",
          }}
        >
          <div
            style={{
              display: "flex",
              "align-items": "baseline",
              "justify-content": "space-between",
              gap: "0.5rem",
            }}
          >
            <span class="small-text lc-truncate">
              <strong>{formatKg(props.cargaKg)}</strong> /{" "}
              {formatKg(props.capacidadKg)} kg
            </span>
            <span
              class={{
                "small-text": true,
                bold: true,
                "error-text": exceeded(),
                "primary-text": !exceeded(),
              }}
              style={{ "flex-shrink": "0" }}
            >
              {pct()}%
            </span>
          </div>
          <progress
            class={{
              small: true,
              "error-text": exceeded(),
              "primary-text": !exceeded(),
            }}
            value={clampedPct()}
            max={100}
            aria-label={`Capacidad vehicular ${pct()}%`}
          />
        </div>
      }
    >
      <article
        class={{
          "no-elevate": true,
          border: true,
          "small-round": true,
          "small-padding": true,
          "no-margin": true,
          "error-container": exceeded(),
          "surface-container-low": !exceeded(),
        }}
      >
        <div
          style={{
            display: "flex",
            "flex-direction": "column",
            gap: "0.45rem",
          }}
        >
          <div
            style={{
              display: "flex",
              "align-items": "baseline",
              "justify-content": "space-between",
              gap: "0.75rem",
              "flex-wrap": "wrap",
            }}
          >
            <span class="small-text bold">Capacidad vehicular</span>
            <span
              class={{
                "small-text": true,
                bold: true,
                "error-text": exceeded(),
                "primary-text": !exceeded(),
              }}
            >
              {formatKg(props.cargaKg)} / {formatKg(props.capacidadKg)} kg (
              {pct()}%)
            </span>
          </div>

          <progress
            class={{
              small: true,
              "error-text": exceeded(),
              "primary-text": !exceeded(),
            }}
            value={clampedPct()}
            max={100}
            aria-label={`Capacidad vehicular ${pct()}%`}
          />

          <Show when={exceeded()}>
            <div class="small-text error-text bold row small-space no-margin">
              <i class="small">warning</i>
              <span>
                Excede la capacidad del camión por +{formatKg(excessKg())} kg.
                Retira envíos o cambia a un camión de mayor capacidad.
              </span>
            </div>
          </Show>
        </div>
      </article>
    </Show>
  );
}
