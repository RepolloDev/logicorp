import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import AlertBanner from "@components/ui/AlertBanner";
import Modal from "@components/ui/Modal";

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (motivo: string) => void | Promise<void>;
  formId: string;
  title: string;
  subtitle?: string;
  motivo: string;
  onMotivoChange: (value: string) => void;
  motivoLabel?: string;
  minLength?: number;
  maxLength?: number;
  confirmLabel: string;
  confirmIcon?: string;
  confirmTone?: "primary" | "error";
  cancelLabel?: string;
  busy?: boolean;
  busyLabel?: string;
  error?: string | null;
  width?: string;
  extraContent?: JSX.Element;
}

/**
 * Modal estándar con textarea de motivo obligatorio para acciones auditadas.
 */
export default function ReasonModal(props: Props) {
  const tone = () => props.confirmTone ?? "primary";

  const handleSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    void props.onSubmit(props.motivo);
  };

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
            type="submit"
            form={props.formId}
            class={`${tone()} small small-round`}
            disabled={props.busy}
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
      <form
        id={props.formId}
        class="lc-form-stack"
        onSubmit={handleSubmit}
      >
        <Show when={props.error}>
          {(err) => <AlertBanner tone="error" message={err()} />}
        </Show>

        {props.extraContent}

        <div class="field textarea label border small-round no-margin">
          <textarea
            id={`${props.formId}-motivo`}
            placeholder=" "
            required
            minlength={props.minLength ?? 5}
            maxlength={props.maxLength ?? 350}
            rows={3}
            class={{ active: Boolean(props.motivo) }}
            value={props.motivo}
            onInput={(e) => props.onMotivoChange(e.currentTarget.value)}
          />
          <label
            for={`${props.formId}-motivo`}
            class={{ active: Boolean(props.motivo) }}
          >
            {props.motivoLabel ?? "Motivo obligatorio (auditoría) *"}
          </label>
        </div>
      </form>
    </Modal>
  );
}
