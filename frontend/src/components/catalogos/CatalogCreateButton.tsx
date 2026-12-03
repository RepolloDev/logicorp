import { createMemo, Show } from "solid-js";
import type { UserRole } from "@data/types";
import {
  type CatalogDrawerKind,
  catalogDrawerStore,
  sessionStore,
  useState,
} from "@stores/index";

interface Props {
  kind: CatalogDrawerKind;
  label: string;
  icon?: string;
  variant?: "primary" | "border";
  roles: UserRole[];
}

export default function CatalogCreateButton(props: Props) {
  const user = useState(sessionStore);
  const canCreate = createMemo(() => props.roles.includes(user().rol));

  return (
    <Show when={canCreate()}>
      <button
        type="button"
        class={
          props.variant === "border"
            ? "border small-round"
            : "primary small-round"
        }
        onClick={() => catalogDrawerStore.set(props.kind)}
      >
        <i>{props.icon ?? "add"}</i>
        <span>{props.label}</span>
      </button>
    </Show>
  );
}
