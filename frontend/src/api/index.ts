import { almacenApi } from "@api/almacen";
import { authApi } from "@api/auth";
import { catalogosApi } from "@api/catalogos";
import { clienteApi } from "@api/cliente";
import { enviosApi } from "@api/envios";
import { gpsApi } from "@api/gps";
import { solicitudesApi } from "@api/solicitudes";
import { tableroApi } from "@api/tablero";
import { viajesApi } from "@api/viajes";

export {
  API_BASE_URL,
  ApiError,
  apiClient,
  apiRequest,
  buildQueryString,
  clearAuthTokens,
  descargarArchivo,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
  urlDescargaArchivo,
  verArchivo,
} from "@api/client";

export * from "@api/tipos";

export {
  almacenApi,
  authApi,
  catalogosApi,
  clienteApi,
  enviosApi,
  gpsApi,
  solicitudesApi,
  tableroApi,
  viajesApi,
};

export const api = {
  auth: authApi,
  tablero: tableroApi,
  catalogos: catalogosApi,
  solicitudes: solicitudesApi,
  envios: enviosApi,
  viajes: viajesApi,
  almacen: almacenApi,
  cliente: clienteApi,
  gps: gpsApi,
};
