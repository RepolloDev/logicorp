import ky, { HTTPError, type Options as KyOptions } from "ky";
import type { EntidadArchivo } from "@api/tipos";

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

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
 * Instancia central de `ky` para el backend Django REST Framework (JWT).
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
          request.url.includes("/auth/refresh/") ||
          request.url.includes("/auth/register/")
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

async function parseErrorResponse(response: Response): Promise<ApiError> {
  const contentType = response.headers.get("content-type") ?? "";
  let body: unknown = null;
  try {
    body = contentType.includes("application/json")
      ? await response.json()
      : await response.text();
  } catch {
    body = null;
  }

  let message = `Error HTTP ${response.status}`;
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
  } else if (typeof body === "string" && body.trim().length > 0) {
    message = body.trim();
  }
  return new ApiError(message, response.status, body);
}

/**
 * Ejecuta peticiones HTTP hacia Django normalizando rutas, headers, FormData y errores DRF `{detail}`.
 */
export async function apiRequest<T>(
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
      throw await parseErrorResponse(err.response);
    }
    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError(
      err instanceof Error ? err.message : "Error de conexión con el servidor",
      0,
    );
  }
}

export function buildQueryString(
  params?: Record<string, string | number | boolean | null | undefined>,
): string {
  if (!params) return "";
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  return search.toString();
}

/**
 * URL del endpoint protegido de descarga de archivos adjuntos.
 */
export function urlDescargaArchivo(entidad: EntidadArchivo, id: number): string {
  return `${API_BASE_URL}/archivos/descargar/?entidad=${encodeURIComponent(entidad)}&id=${encodeURIComponent(String(id))}`;
}

function inferExtensionFromContentType(contentType: string): string {
  const ct = contentType.toLowerCase();
  if (ct.includes("application/pdf")) return ".pdf";
  if (ct.includes("image/png")) return ".png";
  if (ct.includes("image/jpeg")) return ".jpg";
  if (ct.includes("image/webp")) return ".webp";
  return "";
}

async function obtenerArchivoProtegido(
  entidad: EntidadArchivo,
  id: number,
  options: { inline: boolean; nombreSugerido?: string },
): Promise<void> {
  const qs = buildQueryString({
    entidad,
    id,
    inline: options.inline ? "1" : undefined,
  });
  try {
    const response = await apiClient(`archivos/descargar/?${qs}`, {
      method: "GET",
    });
    const contentType = response.headers.get("content-type") ?? "";

    if (contentType.includes("application/json")) {
      const data = (await response.json()) as { url?: string };
      if (!data.url) {
        throw new ApiError("El servidor no devolvió una URL de descarga válida.", 500, data);
      }
      if (typeof window !== "undefined") {
        window.open(data.url, "_blank", "noopener,noreferrer");
      }
      return;
    }

    const bytes = await response.arrayBuffer();
    if (typeof window === "undefined") return;

    const mime = contentType.split(";")[0].trim() || "application/octet-stream";
    const blob = new Blob([bytes], { type: mime });
    const blobUrl = URL.createObjectURL(blob);

    if (options.inline) {
      const win = window.open(blobUrl, "_blank", "noopener,noreferrer");
      if (win) {
        setTimeout(() => URL.revokeObjectURL(blobUrl), 300_000);
        return;
      }
    }

    const disposition = response.headers.get("content-disposition") ?? "";
    const matchFilename = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(disposition);
    let filename =
      (matchFilename ? decodeURIComponent(matchFilename[1].replace(/"/g, "")) : null) ||
      options.nombreSugerido ||
      `${entidad}_${id}`;

    const ext = inferExtensionFromContentType(mime);
    if (ext && !filename.toLowerCase().endsWith(ext)) {
      filename = `${filename}${ext}`;
    }

    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = filename;
    anchor.rel = "noopener noreferrer";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  } catch (err) {
    if (err instanceof HTTPError) {
      throw await parseErrorResponse(err.response);
    }
    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError(
      err instanceof Error ? err.message : "No se pudo abrir el archivo.",
      0,
    );
  }
}

/**
 * Abre un archivo adjunto protegido (PDF o imagen) en una pestaña nueva del navegador.
 */
export async function verArchivo(
  entidad: EntidadArchivo,
  id: number,
  nombreSugerido?: string,
): Promise<void> {
  return obtenerArchivoProtegido(entidad, id, { inline: true, nombreSugerido });
}

/**
 * Descarga un archivo adjunto protegido mediante Bearer token.
 * Soporta respuesta JSON `{ url }` (almacenamiento Supabase/S3) y respuesta binaria directa (FileResponse).
 */
export async function descargarArchivo(
  entidad: EntidadArchivo,
  id: number,
  nombreSugerido?: string,
): Promise<void> {
  return obtenerArchivoProtegido(entidad, id, { inline: false, nombreSugerido });
}
