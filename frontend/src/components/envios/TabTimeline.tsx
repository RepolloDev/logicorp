import { createSignal, For, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import TimelineList from "@components/ui/TimelineList";
import { DataClientError, dataMiddleware } from "@data/index";
import type { EnvioDetalle, ModuloHito } from "@data/types";
import { MODULO_HITO_META } from "@lib/status";
import { notify } from "@stores/index";

interface Props {
  envio: EnvioDetalle;
  canOperate: boolean;
  onUpdated: (updated: EnvioDetalle) => void;
}

const MODULO_OPTIONS: ModuloHito[] = [
  "Comercial",
  "Transporte",
  "GPS",
  "Aduanas",
  "Almacen",
  "Finanzas",
];

export default function TabTimeline(props: Props) {
  const [modulo, setModulo] = createSignal<ModuloHito>("Comercial");
  const [descripcion, setDescripcion] = createSignal("");
  const [visibleCliente, setVisibleCliente] = createSignal(true);
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const allowAdd = () =>
    props.canOperate && props.envio.estado !== "Cancelado";

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    setError(null);
    const text = descripcion().trim();
    if (!text) {
      setError("Escribe una observación antes de registrar el hito.");
      return;
    }

    setSaving(true);
    try {
      const updated = await dataMiddleware.envios.agregarHito(props.envio.id, {
        modulo: modulo(),
        descripcion: text,
        visible_cliente: visibleCliente(),
      });
      props.onUpdated(updated);
      setDescripcion("");
      notify("Observación agregada al historial del envío.", "primary");
    } catch (err) {
      setError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo registrar la observación.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div class="lc-stack">
      <Show when={allowAdd()}>
        <article class="no-elevate border small-round padding surface-container-lowest">
          <div class="small-text bold" style={{ "margin-block-end": "0.65rem" }}>
            Agregar observación manual al seguimiento
          </div>

          <Show when={error()}>
            {(msg) => (
              <>
                <AlertBanner tone="error" message={msg()} />
                <div class="small-space" />
              </>
            )}
          </Show>

          <form
            class="row small-space wrap"
            style={{ "align-items": "center" }}
            onSubmit={(e) => void handleSubmit(e)}
          >
            <div
              class="field label suffix border small-round no-margin"
              style={{ "inline-size": "11.5rem", "flex-shrink": "0" }}
            >
              <select
                id="hito-modulo"
                value={modulo()}
                onChange={(e) =>
                  setModulo(e.currentTarget.value as ModuloHito)
                }
              >
                <For each={MODULO_OPTIONS}>
                  {(mod) => (
                    <option value={mod}>{MODULO_HITO_META[mod].label}</option>
                  )}
                </For>
              </select>
              <label for="hito-modulo" class="active">
                Módulo
              </label>
              <i>arrow_drop_down</i>
            </div>

            <div
              class="field label border small-round no-margin"
              style={{ flex: "1 1 18rem" }}
            >
              <input
                id="hito-descripcion"
                type="text"
                placeholder=" "
                required
                maxlength={320}
                class={{ active: Boolean(descripcion()) }}
                value={descripcion()}
                onInput={(e) => setDescripcion(e.currentTarget.value)}
              />
              <label
                for="hito-descripcion"
                class={{ active: Boolean(descripcion()) }}
              >
                Agregar nota u observación manual...
              </label>
            </div>

            <div
              class="lc-switch-row"
              style={{ "flex-shrink": "0", "margin-inline": "0.25rem" }}
            >
              <label class="switch">
                <input
                  id="hito-visible-cliente"
                  type="checkbox"
                  checked={visibleCliente()}
                  onChange={(e) => setVisibleCliente(e.currentTarget.checked)}
                />
                <span />
              </label>
              <label
                for="hito-visible-cliente"
                class="small-text"
                style={{ cursor: "pointer", "white-space": "nowrap" }}
              >
                Visible al cliente
              </label>
            </div>

            <button
              type="submit"
              class="primary small-round no-margin"
              style={{ "flex-shrink": "0" }}
              disabled={saving()}
            >
              <i>add_comment</i>
              <span>{saving() ? "Guardando..." : "Agregar"}</span>
            </button>
          </form>
        </article>
      </Show>

      <article class="no-elevate border small-round padding surface-container-lowest">
        <div class="row small-space" style={{ "margin-block-end": "0.85rem" }}>
          <h6 class="max no-margin bold">Historial de seguimiento</h6>
          <span class="small-text" style={{ opacity: "0.72" }}>
            {props.envio.hitos.length} eventos registrados
          </span>
        </div>

        <TimelineList hitos={props.envio.hitos} showInternalMeta />
      </article>
    </div>
  );
}
