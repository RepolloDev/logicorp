import { apiRequest, buildQueryString } from "@api/client";
import type {
  ClienteEnvio,
  ClienteEnvioDetalle,
  ClienteSolicitud,
  ClienteSolicitudActualizarPayload,
  ClienteSolicitudCrearPayload,
  ClienteTablero,
  ClienteViaje,
  EstadoEnvio,
} from "@api/tipos";

export const clienteApi = {
  obtenerTablero(): Promise<ClienteTablero> {
    return apiRequest<ClienteTablero>("/cliente/tablero/");
  },

  listarViajesActivos(): Promise<ClienteViaje[]> {
    return apiRequest<ClienteViaje[]>("/cliente/viajes-activos/");
  },

  listarSolicitudes(): Promise<ClienteSolicitud[]> {
    return apiRequest<ClienteSolicitud[]>("/cliente/solicitudes/");
  },

  crearSolicitud(payload: ClienteSolicitudCrearPayload): Promise<ClienteSolicitud> {
    return apiRequest<ClienteSolicitud>("/cliente/solicitudes/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  actualizarSolicitud(
    id: number,
    payload: ClienteSolicitudActualizarPayload,
  ): Promise<ClienteSolicitud> {
    return apiRequest<ClienteSolicitud>(`/cliente/solicitudes/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  eliminarSolicitud(id: number): Promise<void> {
    return apiRequest<void>(`/cliente/solicitudes/${id}/`, {
      method: "DELETE",
    });
  },

  listarEnvios(params?: { estado?: EstadoEnvio | ""; q?: string }): Promise<ClienteEnvio[]> {
    const qs = buildQueryString(params);
    if (qs) return apiRequest<ClienteEnvio[]>(`/cliente/envios/?${qs}`);
    return apiRequest<ClienteEnvio[]>("/cliente/envios/");
  },

  obtenerEnvio(idOCodigo: number | string): Promise<ClienteEnvioDetalle> {
    return apiRequest<ClienteEnvioDetalle>(
      `/cliente/envios/${encodeURIComponent(String(idOCodigo))}/`,
    );
  },

  subirDocumento(
    envioId: number,
    payload: { nombre_archivo: string; archivo_pdf: File },
  ): Promise<ClienteEnvioDetalle> {
    const form = new FormData();
    form.append("nombre_archivo", payload.nombre_archivo);
    form.append("archivo_pdf", payload.archivo_pdf);
    return apiRequest<ClienteEnvioDetalle>(`/cliente/envios/${envioId}/documentos/`, {
      method: "POST",
      body: form,
    });
  },
};
