import { createMemo, Show } from "solid-js";
import {
  createViajeDrawerStore,
  sessionStore,
  useState,
} from "@stores/index";

export default function NuevoViajeButton() {
  const user = useState(sessionStore);
  const canCreate = createMemo(() =>
    ["admin", "operador_interno"].includes(user().rol),
  );

  return (
    <Show when={canCreate()}>
      <button
        type="button"
        class="primary small-round"
        onClick={() => createViajeDrawerStore.set(true)}
      >
        <i>add</i>
        <span>Programar viaje</span>
      </button>
    </Show>
  );
}
