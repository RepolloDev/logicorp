import ky, { HTTPError, type Options as KyOptions } from "ky";

export type DataSourceMode = "mock" | "django";

export class DataClientError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload?: unknown) {
    super(message);
    this.name = "DataClientError";
    this.status = status;
    this.payload = payload;
  }
}

export const DATA_SOURCE: DataSourceMode =
  import.meta.env.PUBLIC_DATA_SOURCE === "django" ? "django" : "mock";

export const AUTH_SOURCE: DataSourceMode =
  import.meta.env.PUBLIC_AUTH_SOURCE === "mock" ? "mock" : "django";

export const API_BASE_URL = (
  import.meta.env.PUBLIC_API_BASE_URL || "http://localhost:8000/api"
).replace(/\/$/, "");

const ACCESS_TOKEN_KEY = "logicorp.jwt.access";
const REFRESH_TOKEN_KEY = "logicorp.jwt.refresh";

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setAuthTokens(tokens: {
  access?: string | null;
  refresh?: string | null;
}): void {
  if (typeof window === "undefined") return;
  if (tokens.access) {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, tokens.access);
  }
  if (tokens.refresh) {
    window.localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh);
  }
}

export function clearAuthTokens(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
}

let pendingRefresh: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refresh = getRefreshToken();
  if (!refresh) return null;
  if (pendingRefresh) return pendingRefresh;

  pendingRefresh = (async () => {
    try {
      const res = await ky
        .post(`${API_BASE_URL}/auth/refresh/`, {
          json: { refresh },
          timeout: 10000,
          retry: 0,
        })
        .json<{ access?: string; refresh?: string }>();
      if (res.access) {
        setAuthTokens(res);
        return res.access;
      }
      clearAuthTokens();
      return null;
    } catch {
      clearAuthTokens();
      return null;
    } finally {
      pendingRefresh = null;
    }
  })();

  return pendingRefresh;
}

/**
 * Instancia central de `ky` para el backend Django REST Framework (JWT SimpleJWT).
 * Funciona tanto en Astro SSR como en islas SolidJS 2.0.
 */
export const apiClient = ky.create({
  prefix: API_BASE_URL,
  timeout: 15000,
  retry: {
    limit: 2,
    methods: ["get"],
    statusCodes: [408, 429, 502, 503, 504],
  },
  hooks: {
    beforeRequest: [
      ({ request }) => {
        const token = getAccessToken();
        if (token && !request.headers.has("Authorization")) {
          request.headers.set("Authorization", `Bearer ${token}`);
        }
      },
    ],
    afterResponse: [
      async ({ request, response }) => {
        if (response.status !== 401) return response;
        if (request.headers.get("X-Auth-Retried") === "1") return response;
        if (
          request.url.includes("/auth/login/") ||
          request.url.includes("/auth/refresh/")
        ) {
          return response;
        }
        const nextAccess = await refreshAccessToken();
        if (!nextAccess) return response;

        const retriedHeaders = new Headers(request.headers);
        retriedHeaders.set("Authorization", `Bearer ${nextAccess}`);
        retriedHeaders.set("X-Auth-Retried", "1");
        return ky(request, { headers: retriedHeaders, retry: 0 });
      },
    ],
  },
});

/**
 * Ejecuta peticiones HTTP hacia Django normalizando rutas, headers, FormData y errores DRF.
 */
export async function djangoRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const cleanPath = path.replace(/^\/+/, "");
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;

  if (!isFormData && options.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const kyOpts: KyOptions = {
    method,
    headers,
    body: options.body,
    signal: options.signal ?? undefined,
  };

  try {
    const response = await apiClient(cleanPath, kyOpts);
    if (response.status === 204) {
      return undefined as T;
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      return (await response.json()) as T;
    }
    return (await response.text()) as unknown as T;
  } catch (err) {
    if (err instanceof HTTPError) {
      const contentType = err.response.headers.get("content-type") ?? "";
      let body: unknown = null;
      try {
        body = contentType.includes("application/json")
          ? await err.response.json()
          : await err.response.text();
      } catch {
        body = null;
      }
      let message = `Error HTTP ${err.response.status}`;
      if (typeof body === "object" && body !== null) {
        if ("detail" in body) {
          message = String((body as { detail: unknown }).detail);
        } else {
          const firstEntry = Object.entries(body as Record<string, unknown>)[0];
          if (firstEntry) {
            const [field, val] = firstEntry;
            const text = Array.isArray(val) ? String(val[0]) : String(val);
            message = `${field}: ${text}`;
          }
        }
      }
      throw new DataClientError(message, err.response.status, body);
    }
    throw new DataClientError(
      err instanceof Error ? err.message : "Error de conexión con el servidor",
      0,
    );
  }
}
