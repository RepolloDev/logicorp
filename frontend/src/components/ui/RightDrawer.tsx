import { createSignal, onSettled, Show } from "solid-js";
import { Portal, type JSX } from "@solidjs/web";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  width?: string;
  footer?: JSX.Element;
  children: JSX.Element;
}

export default function RightDrawer(props: Props) {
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
            right: true,
            "lc-drawer": true,
            "no-elevate": true,
            active: props.open,
          }}
          style={{
            "inline-size": props.width ?? "40rem",
            "max-inline-size": "92vw",
          }}
          aria-label={props.title}
        >
          <div class="lc-drawer-header">
            <div class="row small-space">
              <div class="max" style={{ "min-inline-size": "0" }}>
                <h5 class="no-margin bold">{props.title}</h5>
                <Show when={props.subtitle}>
                  {(sub) => (
                    <p class="small-text no-margin" style={{ opacity: "0.75" }}>
                      {sub()}
                    </p>
                  )}
                </Show>
              </div>
              <button
                type="button"
                class="circle transparent small"
                aria-label="Cerrar panel"
                onClick={() => props.onClose()}
              >
                <i>close</i>
              </button>
            </div>
          </div>

          <div class="lc-drawer-body">{props.children}</div>

          <Show when={props.footer}>
            <div class="lc-drawer-footer">{props.footer}</div>
          </Show>
        </dialog>
      </Portal>
    </Show>
  );
}
