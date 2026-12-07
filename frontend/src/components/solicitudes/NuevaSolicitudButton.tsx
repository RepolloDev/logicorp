import { createMemo, Show } from "solid-js";
import {
  createSolicitudDrawerStore,
  sessionStore,
  useState,
} from "@stores/index";

export default function NuevaSolicitudButton() {
  const user = useState(sessionStore);
  const canCreate = createMemo(() => {
    const rol = user()?.rol;
    return Boolean(rol && ["admin", "operador_interno"].includes(rol));
  });

  return (
    <Show when={canCreate()}>
      <button
        type="button"
        class="primary small-round"
        onClick={() => createSolicitudDrawerStore.set(true)}
      >
        <i>add</i>
        <span>Nueva Solicitud</span>
      </button>
    </Show>
  );
}
