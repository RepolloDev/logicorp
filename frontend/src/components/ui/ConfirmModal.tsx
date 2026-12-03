import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import AlertBanner from "@components/ui/AlertBanner";
import Modal from "@components/ui/Modal";

interface Props {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  subtitle?: string;
  confirmLabel: string;
  confirmIcon?: string;
  confirmTone?: "primary" | "error";
  cancelLabel?: string;
  busy?: boolean;
  busyLabel?: string;
  error?: string | null;
  width?: string;
  children: JSX.Element;
}

/**
 * Modal de confirmación reutilizable sobre BeerCSS `<dialog>`.
 */
export default function ConfirmModal(props: Props) {
  const tone = () => props.confirmTone ?? "error";

  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={props.title}
      subtitle={props.subtitle}
      width={props.width ?? "30rem"}
      footer={
        <>
          <button
            type="button"
            class="border small small-round"
            disabled={props.busy}
            onClick={() => props.onClose()}
          >
            <span>{props.cancelLabel ?? "Cancelar"}</span>
          </button>
          <button
            type="button"
            class={`${tone()} small small-round`}
            disabled={props.busy}
            onClick={() => void props.onConfirm()}
          >
            <Show when={props.confirmIcon}>
              {(ic) => <i>{ic()}</i>}
            </Show>
            <span>
              {props.busy
                ? (props.busyLabel ?? "Procesando...")
                : props.confirmLabel}
            </span>
          </button>
        </>
      }
    >
      <div class="lc-form-stack">
        <Show when={props.error}>
          {(err) => <AlertBanner tone="error" message={err()} />}
        </Show>
        {props.children}
      </div>
    </Modal>
  );
}
