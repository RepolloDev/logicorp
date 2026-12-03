import {
  AUTH_SOURCE,
  clearAuthTokens,
  DataClientError,
  djangoRequest,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
} from "@data/client";
import {
  mockDb,
  mockDelay,
  defaultRedirectForRole,
} from "@data/mockDb";
import { DEMO_USERS } from "@data/mocks/session";
import type {
  AuthResponse,
  LoginPayload,
  RegisterClientPayload,
  SessionUser,
  UserRole,
} from "@data/types";

export const authService = {
  async me(): Promise<SessionUser> {
    if (AUTH_SOURCE === "django") {
      if (!getAccessToken() && !getRefreshToken()) {
        throw new DataClientError("Sesión no iniciada.", 401);
      }
      return djangoRequest<SessionUser>("/auth/me/");
    }
    await mockDelay(0);
    return structuredClone(mockDb.currentUser);
  },

  async login(payload: LoginPayload): Promise<AuthResponse> {
    if (AUTH_SOURCE === "django") {
      const res = await djangoRequest<AuthResponse>("/auth/login/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setAuthTokens({ access: res.access, refresh: res.refresh });
      return res;
    }
    await mockDelay(120);
    const email = payload.correo.trim().toLowerCase();
    const entry = mockDb.registeredUsers.find(
      (u) => u.user.email.toLowerCase() === email,
    );
    if (!entry || entry.password !== payload.password) {
      throw new DataClientError("El correo o contraseña están mal", 401);
    }
    mockDb.currentUser = structuredClone(entry.user);
    return {
      user: structuredClone(entry.user),
      redirect_to: defaultRedirectForRole(entry.user.rol),
    };
  },

  async register(payload: RegisterClientPayload): Promise<AuthResponse> {
    if (AUTH_SOURCE === "django") {
      const res = await djangoRequest<AuthResponse>("/auth/register/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setAuthTokens({ access: res.access, refresh: res.refresh });
      return res;
    }
    await mockDelay(150);
    const email = payload.correo.trim().toLowerCase();
    const nit = payload.nit_rut.trim();

    const emailExists = mockDb.registeredUsers.some(
      (u) => u.user.email.toLowerCase() === email,
    );
    const nitExists = mockDb.registeredUsers.some(
      (u) => u.nitRut && u.nitRut.toLowerCase() === nit.toLowerCase(),
    );
    if (emailExists || nitExists) {
      throw new DataClientError(
        "El correo o NIT/RUT ya está registrado",
        409,
      );
    }

    const nextId = mockDb.registeredUsers.length + 1;
    const newUser: SessionUser = {
      id: nextId,
      email,
      nombre: payload.nombre.trim(),
      rol: "cliente",
      clienteId: 100 + nextId,
    };
    mockDb.registeredUsers.push({
      user: newUser,
      password: payload.password,
      nitRut: nit,
    });
    mockDb.currentUser = structuredClone(newUser);
    return {
      user: structuredClone(newUser),
      redirect_to: defaultRedirectForRole(newUser.rol),
    };
  },

  async switchMockRole(role: UserRole): Promise<SessionUser> {
    mockDb.currentUser = structuredClone(DEMO_USERS[role]);
    return structuredClone(mockDb.currentUser);
  },

  async logout(): Promise<{ ok: boolean }> {
    if (AUTH_SOURCE === "django") {
      const refresh = getRefreshToken();
      try {
        if (getAccessToken()) {
          return await djangoRequest<{ ok: boolean }>("/auth/logout/", {
            method: "POST",
            body: JSON.stringify(refresh ? { refresh } : {}),
          });
        }
        return { ok: true };
      } catch {
        return { ok: true };
      } finally {
        clearAuthTokens();
      }
    }
    await mockDelay(60);
    return { ok: true };
  },
};
