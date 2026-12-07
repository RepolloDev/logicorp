import { createMemo, createSignal, For, Show } from "solid-js";
import type { Cliente } from "@api/index";
import AlertBanner from "@components/ui/AlertBanner";
import StatusChip from "@components/ui/StatusChip";
import { CLIENT_STATUS_META } from "@lib/status";

interface Props {
  clientes: Cliente[];
  selectedClientId: number | null;
  onSelect: (client: Cliente | null) => void;
  inputId?: string;
  label?: string;
  warningMessage?: string;
}

/**
 * Selector buscable de cliente con tarjeta de resumen y validación comercial (Activo / Pausado / Baja).
 */
export default function ClientSelector(props: Props) {
  const [query, setQuery] = createSignal("");
  const [open, setOpen] = createSignal(false);
  let inputRef: HTMLInputElement | undefined;

  const selectedClient = createMemo(
    () => props.clientes.find((c) => c.id_cliente === props.selectedClientId) ?? null,
  );

  const filteredClients = createMemo(() => {
    const term = query().trim().toLowerCase();
    if (!term) return props.clientes;
    return props.clientes.filter(
      (c) =>
        c.razon_social.toLowerCase().includes(term) ||
        c.nit_rut.toLowerCase().includes(term) ||
        (c.correo_contacto ?? "").toLowerCase().includes(term),
    );
  });

  const displayValue = () => {
    if (open()) return query();
    const sel = selectedClient();
    return sel ? `${sel.razon_social} · NIT ${sel.nit_rut}` : query();
  };

  const selectClient = (cli: Cliente) => {
    props.onSelect(cli);
    setQuery("");
    setOpen(false);
    queueMicrotask(() => inputRef?.blur());
  };

  const clearClient = () => {
    props.onSelect(null);
    setQuery("");
    setOpen(true);
    queueMicrotask(() => inputRef?.focus());
  };

  const id = () => props.inputId ?? "lc-client-selector";

  return (
    <div class="lc-stack-sm">
      <div
        class="field label prefix suffix border small-round no-margin"
        style={{ position: "relative" }}
      >
        <i>business</i>
        <input
          ref={inputRef}
          id={id()}
          type="text"
          autocomplete="off"
          placeholder=" "
          class={{ active: open() || Boolean(displayValue()) }}
          value={displayValue()}
          onFocus={() => {
            setQuery("");
            setOpen(true);
          }}
          onClick={() => {
            if (!open()) {
              setQuery("");
              setOpen(true);
            }
          }}
          onBlur={() => setOpen(false)}
          onInput={(e) => {
            setQuery(e.currentTarget.value);
            if (props.selectedClientId !== null) props.onSelect(null);
            setOpen(true);
          }}
        />
        <label for={id()} class={{ active: open() || Boolean(displayValue()) }}>
          {props.label ?? "Cliente (busca por razón social o NIT) *"}
        </label>
        <Show when={selectedClient() || query()} fallback={<i>search</i>}>
          <a
            role="button"
            class="front"
            tabindex={0}
            aria-label="Limpiar cliente"
            title="Cambiar cliente"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              clearClient();
            }}
          >
            <i>close</i>
          </a>
        </Show>

        <Show when={open()}>
          <menu
            class="no-elevate small-round active"
            role="listbox"
            onClick={(e) => e.stopPropagation()}
          >
            <Show
              when={filteredClients().length > 0}
              fallback={
                <li
                  class="small-text"
                  style={{ opacity: "0.7", "pointer-events": "none" }}
                >
                  Sin clientes coincidentes
                </li>
              }
            >
              <For each={filteredClients()}>
                {(cli) => {
                  const meta = CLIENT_STATUS_META[cli.estado];
                  return (
                    <li
                      role="option"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        selectClient(cli);
                      }}
                    >
                      <div
                        class="lc-between"
                        style={{
                          "inline-size": "100%",
                          "flex-wrap": "nowrap",
                        }}
                      >
                        <div class="max" style={{ "min-inline-size": "0" }}>
                          <div class="bold small-text lc-truncate">
                            {cli.razon_social}
                          </div>
                          <div
                            class="small-text lc-truncate"
                            style={{ opacity: "0.72" }}
                          >
                            NIT {cli.nit_rut}
                            {cli.telefono ? ` · ${cli.telefono}` : ""}
                          </div>
                        </div>
                        <StatusChip
                          label={meta.label}
                          toneClass={meta.toneClass}
                          size="sm"
                        />
                      </div>
                    </li>
                  );
                }}
              </For>
            </Show>
          </menu>
        </Show>
      </div>

      {/* Tarjeta de resumen del cliente seleccionado */}
      <Show when={selectedClient()}>
        {(cli) => {
          const meta = () => CLIENT_STATUS_META[cli().estado];
          return (
            <article class="no-elevate border small-round small-padding surface-container-low">
              <div
                style={{
                  display: "flex",
                  "align-items": "center",
                  "justify-content": "space-between",
                  "flex-wrap": "nowrap",
                  gap: "var(--lc-space-3)",
                }}
              >
                <div
                  class="lc-inline"
                  style={{ "min-inline-size": "0", flex: "1 1 0" }}
                >
                  <i
                    class="primary-text"
                    style={{
                      "font-size": "var(--lc-icon-md)",
                      "flex-shrink": "0",
                    }}
                  >
                    apartment
                  </i>
                  <div class="max" style={{ "min-inline-size": "0" }}>
                    <div
                      class="lc-inline"
                      style={{ "flex-wrap": "wrap", gap: "var(--lc-space-2)" }}
                    >
                      <span class="bold small-text lc-truncate">
                        {cli().razon_social}
                      </span>
                      <StatusChip
                        label={meta().label}
                        toneClass={meta().toneClass}
                        size="sm"
                      />
                    </div>
                    <div
                      class="small-text lc-truncate"
                      style={{ opacity: "0.78" }}
                    >
                      NIT {cli().nit_rut}
                      {cli().telefono ? ` · ${cli().telefono}` : ""}
                      {cli().correo_contacto ? ` · ${cli().correo_contacto}` : ""}
                    </div>
                    <Show when={cli().direccion}>
                      <div
                        class="small-text lc-truncate"
                        style={{ opacity: "0.68" }}
                      >
                        {cli().direccion}
                      </div>
                    </Show>
                  </div>
                </div>
                <button
                  type="button"
                  class="circle transparent small no-margin"
                  style={{ "flex-shrink": "0" }}
                  title="Cambiar cliente"
                  aria-label="Cambiar cliente"
                  onClick={clearClient}
                >
                  <i>close</i>
                </button>
              </div>
            </article>
          );
        }}
      </Show>

      <Show when={selectedClient() && selectedClient()!.estado !== "Activo"}>
        <AlertBanner
          tone="error"
          icon="block"
          title={`Cliente en estado ${selectedClient()!.estado}`}
          message={
            props.warningMessage ??
            "No se permite consolidar solicitudes ni registrar envíos para clientes pausados o dados de baja."
          }
        />
      </Show>
    </div>
  );
}
