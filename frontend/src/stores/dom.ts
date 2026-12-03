import type { SimpleMapState, SimpleState } from "@stores/createStore";

type Subscribable<T> = Pick<SimpleState<T>, "subscribe"> | Pick<SimpleMapState<any>, "subscribe">;

/**
 * Sincroniza el texto de un elemento del DOM con cualquier store.
 */
export function bindText<T>(
  state: Subscribable<T>,
  target: string | Element | null,
  format: (value: T) => string = (value) => String(value),
): () => void {
  const element =
    typeof target === "string" ? document.querySelector(target) : target;

  if (!element) return () => {};

  return state.subscribe((value) => {
    element.textContent = format(value);
  });
}
