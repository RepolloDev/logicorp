import { Show } from "solid-js";
import type { RolUsuario } from "@api/index";
import { sessionStore, useState } from "@stores/index";

interface Props {
  label: string;
  icon: string;
  href: string;
  allowedRoles: RolUsuario[];
}

export default function RoleActionLink(props: Props) {
  const user = useState(sessionStore);

  return (
    <Show when={user() && props.allowedRoles.includes(user()!.rol)}>
      <a href={props.href} class="button primary small-round">
        <i>{props.icon}</i>
        <span>{props.label}</span>
      </a>
    </Show>
  );
}
