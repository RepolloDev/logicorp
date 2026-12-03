import { createSignal, Show } from "solid-js";

interface Props {
  label?: string;
  helper?: string;
  file: File | null;
  existingFileName?: string | null;
  accept?: string;
  maxSizeMb?: number;
  disabled?: boolean;
  onChange: (file: File | null) => void;
  onClearExisting?: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function PdfDropzone(props: Props) {
  const [dragging, setDragging] = createSignal(false);
  const [localError, setLocalError] = createSignal<string | null>(null);
  let inputRef: HTMLInputElement | undefined;

  const maxSizeMb = () => props.maxSizeMb ?? 5;
  const accept = () => props.accept ?? ".pdf,application/pdf";

  const hasFile = () => Boolean(props.file || props.existingFileName);
  const displayName = () => props.file?.name ?? props.existingFileName ?? "";

  const validateAndPick = (candidate: File | null | undefined) => {
    setLocalError(null);
    if (!candidate) return;

    const isPdf =
      candidate.type === "application/pdf" ||
      candidate.name.toLowerCase().endsWith(".pdf");
    const allowImages = accept().includes("image");
    const isImage = allowImages && candidate.type.startsWith("image/");

    if (!isPdf && !isImage) {
      setLocalError("Solo se permiten documentos en formato PDF.");
      return;
    }

    const maxBytes = maxSizeMb() * 1024 * 1024;
    if (candidate.size > maxBytes) {
      setLocalError(
        `El archivo supera el límite máximo de ${maxSizeMb()} MB.`,
      );
      return;
    }

    props.onChange(candidate);
  };

  const openPicker = () => {
    if (props.disabled) return;
    inputRef?.click();
  };

  const handleDragOver = (event: DragEvent) => {
    if (props.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    if (!dragging()) setDragging(true);
  };

  const handleDragLeave = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
  };

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    if (props.disabled) return;
    const dropped = event.dataTransfer?.files?.[0];
    validateAndPick(dropped);
  };

  const handleClear = (event: MouseEvent) => {
    event.stopPropagation();
    setLocalError(null);
    if (inputRef) inputRef.value = "";
    props.onChange(null);
    props.onClearExisting?.();
  };

  return (
    <div style={{ display: "flex", "flex-direction": "column", gap: "0.45rem" }}>
      <input
        ref={inputRef}
        type="file"
        accept={accept()}
        disabled={props.disabled}
        style={{ display: "none" }}
        onChange={(e) => {
          const picked = e.currentTarget.files?.[0];
          validateAndPick(picked);
        }}
      />

      <Show
        when={!hasFile()}
        fallback={
          <div
            class={{
              "lc-dropzone": true,
              "is-dragging": dragging(),
              "is-disabled": Boolean(props.disabled),
            }}
            style={{
              "text-align": "left",
              padding: "0.875rem 1rem",
              "border-style": "solid",
              "background-color": "var(--surface-container-low)",
            }}
            onDragOver={handleDragOver}
            onDragEnter={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={openPicker}
          >
            <div class="row small-space">
              <div
                class="lc-dropzone-icon"
                style={{
                  margin: "0",
                  "flex-shrink": "0",
                  "background-color": "var(--primary-container)",
                  "border-color": "transparent",
                }}
              >
                <i>picture_as_pdf</i>
              </div>

              <div class="max" style={{ "min-inline-size": "0" }}>
                <div class="bold small-text lc-truncate" title={displayName()}>
                  {displayName()}
                </div>
                <div class="small-text" style={{ opacity: "0.75" }}>
                  {props.file
                    ? `PDF listo para adjuntar · ${formatBytes(props.file.size)}`
                    : "Contrato PDF registrado"}
                  {!props.disabled && " · Arrastra otro archivo para reemplazar"}
                </div>
              </div>

              <Show when={!props.disabled}>
                <div class="row small-space" style={{ "flex-shrink": "0" }}>
                  <button
                    type="button"
                    class="border small small-round"
                    onClick={(e) => {
                      e.stopPropagation();
                      openPicker();
                    }}
                  >
                    <i>swap_horiz</i>
                    <span>Reemplazar</span>
                  </button>
                  <button
                    type="button"
                    class="circle transparent small"
                    title="Quitar archivo"
                    aria-label="Quitar archivo"
                    onClick={handleClear}
                  >
                    <i>close</i>
                  </button>
                </div>
              </Show>
            </div>
          </div>
        }
      >
        <div
          class={{
            "lc-dropzone": true,
            "is-dragging": dragging(),
            "is-disabled": Boolean(props.disabled),
          }}
          role="button"
          tabindex={props.disabled ? -1 : 0}
          aria-label={props.label ?? "Subir contrato PDF"}
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openPicker();
            }
          }}
          onDragOver={handleDragOver}
          onDragEnter={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div class="lc-dropzone-icon">
            <i>{dragging() ? "file_download" : "upload_file"}</i>
          </div>

          <div class="bold small-text">
            {dragging()
              ? "Suelta el archivo PDF aquí"
              : props.disabled
                ? "Sin contrato PDF adjunto"
                : (props.label ?? "Arrastra tu contrato firmado en PDF aquí")}
          </div>

          <Show when={!props.disabled}>
            <div
              class="small-text"
              style={{ opacity: "0.75", "margin-block-start": "0.2rem" }}
            >
              {props.helper ??
                `o haz clic para seleccionar desde tu equipo (PDF, máx. ${maxSizeMb()} MB)`}
            </div>
          </Show>
        </div>
      </Show>

      <Show when={localError()}>
        {(msg) => (
          <div class="small-text error-text row small-space">
            <i style={{ "font-size": "1rem" }}>error</i>
            <span>{msg()}</span>
          </div>
        )}
      </Show>
    </div>
  );
}
