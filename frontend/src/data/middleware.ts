import { API_BASE_URL, DATA_SOURCE, DataClientError } from "@data/client";
import type { DataSourceMode } from "@data/client";
import { alertasService } from "@data/services/alertas";
import { almacenService } from "@data/services/almacen";
import { authService } from "@data/services/auth";
import { catalogosService } from "@data/services/catalogos";
import { clienteService } from "@data/services/cliente";
import { enviosService } from "@data/services/envios";
import { gpsService } from "@data/services/gps";
import { rutasService } from "@data/services/rutas";
import { solicitudesService } from "@data/services/solicitudes";
import { tableroService } from "@data/services/tablero";
import { viajesService } from "@data/services/viajes";

export { API_BASE_URL, DATA_SOURCE, DataClientError };
export type { DataSourceMode };

/**
 * Fachada centralizada de acceso a datos de LogiCorp.
 * Conmuta entre modo mock en memoria y API Django mediante PUBLIC_DATA_SOURCE.
 */
export const dataMiddleware = {
  mode: DATA_SOURCE,
  apiBaseUrl: API_BASE_URL,
  auth: authService,
  tablero: tableroService,
  rutas: rutasService,
  catalogos: catalogosService,
  solicitudes: solicitudesService,
  envios: enviosService,
  viajes: viajesService,
  almacen: almacenService,
  alertas: alertasService,
  cliente: clienteService,
  gps: gpsService,
};
