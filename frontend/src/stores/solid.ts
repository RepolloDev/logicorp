import { createSignal, onSettled, type Accessor } from "solid-js";
import type { SimpleMapState, SimpleState } from "@stores/createStore";

/**
 * Conecta cualquier SimpleState (atom) o SimpleMapState (map) de Nanostores
 * a una señal reactiva nativa de SolidJS 2.0 (SSR-safe con limpieza automática).
 */
export function useState<T>(state: SimpleState<T>): Accessor<T>;
export function useState<T extends Record<string, unknown>>(
  state: SimpleMapState<T>,
): Accessor<T>;
export function useState<T>(
  state: SimpleState<T> | SimpleMapState<Record<string, unknown>>,
): Accessor<T> {
  // Usa el valor inicial SSR durante la hidratación para evitar desajustes
  // entre islas que hidratan en distinto orden; luego sincroniza en onSettled.
  const [value, setValue] = createSignal<T>(
    state.getInitial() as Exclude<T, Function>,
  );

  onSettled(() => {
    state.hydratePersisted();
    return state.subscribe((next) => {
      setValue(() => next as T);
    });
  });

  return value;
}
