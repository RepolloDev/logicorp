import {
  apiRequest,
  clearAuthTokens,
  getRefreshToken,
  setAuthTokens,
} from "@api/client";
import type {
  AuthResponse,
  LoginPayload,
  RefreshResponse,
  RegisterClientePayload,
  SessionUser,
} from "@api/tipos";

export const authApi = {
  async login(payload: LoginPayload): Promise<AuthResponse> {
    const res = await apiRequest<AuthResponse>("/auth/login/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setAuthTokens({ access: res.access, refresh: res.refresh });
    return res;
  },

  async register(payload: RegisterClientePayload): Promise<AuthResponse> {
    const res = await apiRequest<AuthResponse>("/auth/register/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setAuthTokens({ access: res.access, refresh: res.refresh });
    return res;
  },

  async refresh(refreshToken?: string): Promise<RefreshResponse> {
    const refresh = refreshToken ?? getRefreshToken() ?? "";
    const res = await apiRequest<RefreshResponse>("/auth/refresh/", {
      method: "POST",
      body: JSON.stringify({ refresh }),
    });
    setAuthTokens(res);
    return res;
  },

  me(): Promise<SessionUser> {
    return apiRequest<SessionUser>("/auth/me/");
  },

  async logout(): Promise<{ ok: boolean }> {
    const refresh = getRefreshToken();
    try {
      return await apiRequest<{ ok: boolean }>("/auth/logout/", {
        method: "POST",
        body: JSON.stringify(refresh ? { refresh } : {}),
      });
    } catch {
      return { ok: true };
    } finally {
      clearAuthTokens();
    }
  },
};
