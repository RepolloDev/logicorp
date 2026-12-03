import { createSignal, onSettled, Show } from "solid-js";
import { Portal, type JSX } from "@solidjs/web";
import Modal from "@components/ui/Modal";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  width?: string;
  height?: string;
  printLabel?: string;
  renderDocument: () => JSX.Element;
}

/**
 * Modal de vista previa documental + portal exclusivo `#lc-print-root` para impresión/PDF.
 */
export default function PrintPreviewModal(props: Props) {
  const [mounted, setMounted] = createSignal(false);

  onSettled(() => {
    setMounted(true);
  });

  return (
    <>
      <Modal
        open={props.open}
        onClose={props.onClose}
        title={props.title}
        subtitle={props.subtitle}
        width={props.width ?? "min(620px, 94vw)"}
        height={props.height ?? "min(86dvh, 720px)"}
        bodyClass="lc-modal-body-well"
        headerActions={
          <button
            type="button"
            class="primary small small-round"
            onClick={() => window.print()}
          >
            <i>print</i>
            <span>{props.printLabel ?? "Imprimir / Guardar PDF"}</span>
          </button>
        }
      >
        {props.renderDocument()}
      </Modal>

      <Show when={mounted()}>
        <Portal mount={document.getElementById("lc-print-root") ?? document.body}>
          <Show when={props.open}>{props.renderDocument()}</Show>
        </Portal>
      </Show>
    </>
  );
}
