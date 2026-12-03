import { createSignal, onSettled, Show } from "solid-js";
import { Portal, type JSX } from "@solidjs/web";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  width?: string;
  height?: string;
  bodyClass?: string;
  headerActions?: JSX.Element;
  footer?: JSX.Element;
  children: JSX.Element;
}

export default function Modal(props: Props) {
  const [mounted, setMounted] = createSignal(false);

  onSettled(() => {
    setMounted(true);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && props.open) {
        props.onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const portalMount = () =>
    document.getElementById("lc-portal-root") ?? document.body;

  return (
    <Show when={mounted()}>
      <Portal mount={portalMount()}>
        <div
          class={{ overlay: true, active: props.open }}
          style={{ "z-index": "190" }}
          onClick={() => props.onClose()}
        />

        <dialog
          class={{
            "lc-modal": true,
            "no-elevate": true,
            "small-round": true,
            active: props.open,
          }}
          style={{
            "inline-size": props.width ?? "32rem",
            "max-inline-size": "94vw",
            "block-size": props.height ?? "auto",
            "max-block-size": "92dvh",
          }}
          aria-label={props.title}
        >
          <div class="lc-modal-header">
            <div class="lc-modal-title-group">
              <h6 class="no-margin bold lc-truncate" title={props.title}>
                {props.title}
              </h6>
              <Show when={props.subtitle}>
                {(sub) => (
                  <div
                    class="small-text lc-truncate"
                    style={{ opacity: "0.75", "margin-block-start": "0.15rem" }}
                    title={sub()}
                  >
                    {sub()}
                  </div>
                )}
              </Show>
            </div>

            <div class="lc-modal-actions">
              {props.headerActions}
              <button
                type="button"
                class="circle transparent small"
                aria-label="Cerrar modal"
                onClick={() => props.onClose()}
              >
                <i>close</i>
              </button>
            </div>
          </div>

          <div class={`lc-modal-body ${props.bodyClass ?? ""}`}>
            {props.children}
          </div>

          <Show when={props.footer}>
            <div class="lc-modal-footer">{props.footer}</div>
          </Show>
        </dialog>
      </Portal>
    </Show>
  );
}
