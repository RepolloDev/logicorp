import { DEFAULT_DEMO_USER, DEMO_USERS } from "@data/mocks/session";
import type { SessionUser, UserRole } from "@data/types";
import { createState } from "@stores/createStore";

export const sessionStore = createState<SessionUser>(DEFAULT_DEMO_USER, {
  persistKey: "logicorp:session",
});

export function switchDemoRole(role: UserRole): SessionUser {
  const nextUser = structuredClone(DEMO_USERS[role]);
  sessionStore.set(nextUser);
  return nextUser;
}
