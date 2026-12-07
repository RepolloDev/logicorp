import type { SessionUser } from "@api/index";
import { createState } from "@stores/createStore";

export const sessionStore = createState<SessionUser | null>(null, {
  persistKey: "logicorp:session",
});

export function clearSession(): void {
  sessionStore.set(null);
}
