import { createMemo, Show } from "solid-js";
import {
  createEnvioDrawerStore,
  sessionStore,
  useState,
} from "@stores/index";

export default function NuevoEnvioButton() {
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
        onClick={() => createEnvioDrawerStore.set(true)}
      >
        <i>add</i>
        <span>Nuevo envío directo</span>
      </button>
    </Show>
  );
}
