import Toastify from "toastify-js";
import { createState } from "@stores/createStore";

export type ToastTone = "default" | "primary" | "error";

export type CatalogDrawerKind =
  | "cliente"
  | "camion"
  | "conductor"
  | "ruta"
  | "geocerca"
  | "usuario"
  | "bahia"
  | "cliente_solicitud";

export const createSolicitudDrawerStore = createState<boolean>(false);
export const createEnvioDrawerStore = createState<boolean>(false);
export const createViajeDrawerStore = createState<boolean>(false);
export const catalogDrawerStore = createState<CatalogDrawerKind | null>(null);

const TONE_ICON: Record<ToastTone, string> = {
  default: "info",
  primary: "check_circle",
  error: "error",
};

const TONE_CLASS: Record<ToastTone, string> = {
  default: "",
  primary: "primary",
  error: "error",
};

/**
 * Muestra una notificación usando Toastify (cola, apilado y temporizador)
 * con el componente nativo `.snackbar` de BeerCSS v5.
 */
export function notify(
  message: string,
  tone: ToastTone = "default",
  durationMs = 3400,
): void {
  if (typeof document === "undefined") return;

  const node = document.createElement("div");
  node.className = `snackbar active small-round ${TONE_CLASS[tone]}`.trim();
  node.setAttribute("role", tone === "error" ? "alert" : "status");
  node.setAttribute("aria-live", "polite");

  const icon = document.createElement("i");
  icon.textContent = TONE_ICON[tone];

  const text = document.createElement("span");
  text.className = "max";
  text.textContent = message;

  node.append(icon, text);

  const instance = Toastify({
    node,
    duration: durationMs > 0 ? durationMs : -1,
    gravity: "bottom",
    position: "right",
    stopOnFocus: true,
    className: "lc-toast",
    offset: { x: 16, y: 16 },
    onClick: () => instance.hideToast(),
  });
  instance.showToast();
}
