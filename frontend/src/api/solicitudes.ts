import { apiRequest, buildQueryString } from "@api/client";
import type {
  ConsolidarSolicitudPayload,
  ConsolidarSolicitudResponse,
  EstadoSolicitud,
  Solicitud,
  SolicitudActualizarPayload,
  SolicitudCrearPayload,
} from "@api/tipos";

export const solicitudesApi = {
  listar(params?: { estado?: EstadoSolicitud | ""; q?: string }): Promise<Solicitud[]> {
    const qs = buildQueryString(params);
    if (qs) return apiRequest<Solicitud[]>(`/solicitudes/?${qs}`);
    return apiRequest<Solicitud[]>("/solicitudes/");
  },

  obtener(id: number): Promise<Solicitud> {
    return apiRequest<Solicitud>(`/solicitudes/${id}/`);
  },

  crear(payload: SolicitudCrearPayload): Promise<Solicitud> {
    return apiRequest<Solicitud>("/solicitudes/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  actualizar(id: number, payload: SolicitudActualizarPayload): Promise<Solicitud> {
    return apiRequest<Solicitud>(`/solicitudes/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  consolidar(
    id: number,
    payload: ConsolidarSolicitudPayload,
  ): Promise<ConsolidarSolicitudResponse> {
    if (payload.contrato_pdf instanceof File) {
      const form = new FormData();
      if (payload.precio_acordado_usd !== undefined && payload.precio_acordado_usd !== null) {
        form.append("precio_acordado_usd", String(payload.precio_acordado_usd));
      }
      if (
        payload.costo_interno_base_usd !== undefined &&
        payload.costo_interno_base_usd !== null
      ) {
        form.append("costo_interno_base_usd", String(payload.costo_interno_base_usd));
      }
      if (payload.notas_acuerdo !== undefined && payload.notas_acuerdo !== null) {
        form.append("notas_acuerdo", payload.notas_acuerdo);
      }
      if (payload.motivo) {
        form.append("motivo", payload.motivo);
      }
      form.append("contrato_pdf", payload.contrato_pdf);
      return apiRequest<ConsolidarSolicitudResponse>(`/solicitudes/${id}/consolidar/`, {
        method: "POST",
        body: form,
      });
    }

    const { contrato_pdf: _ignored, ...jsonBody } = payload;
    return apiRequest<ConsolidarSolicitudResponse>(`/solicitudes/${id}/consolidar/`, {
      method: "POST",
      body: JSON.stringify(jsonBody),
    });
  },

  rechazar(id: number, motivo: string): Promise<Solicitud> {
    return apiRequest<Solicitud>(`/solicitudes/${id}/rechazar/`, {
      method: "POST",
      body: JSON.stringify({ motivo }),
    });
  },
};
