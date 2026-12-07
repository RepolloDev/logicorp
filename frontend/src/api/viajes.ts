import { apiRequest, buildQueryString } from "@api/client";
import type {
  EstadoViaje,
  ModalidadCarga,
  ViajeCrearPayload,
  ViajeEditarPayload,
  ViajeResumen,
} from "@api/tipos";

export const viajesApi = {
  listar(params?: {
    estado?: EstadoViaje | "";
    id_ruta?: number | "";
    modalidad?: ModalidadCarga | "";
  }): Promise<ViajeResumen[]> {
    const qs = buildQueryString(params);
    if (qs) return apiRequest<ViajeResumen[]>(`/viajes/?${qs}`);
    return apiRequest<ViajeResumen[]>("/viajes/");
  },

  obtener(id: number): Promise<ViajeResumen> {
    return apiRequest<ViajeResumen>(`/viajes/${id}/`);
  },

  crear(payload: ViajeCrearPayload): Promise<ViajeResumen> {
    return apiRequest<ViajeResumen>("/viajes/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  actualizar(id: number, payload: ViajeEditarPayload): Promise<ViajeResumen> {
    return apiRequest<ViajeResumen>(`/viajes/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  iniciar(id: number): Promise<ViajeResumen> {
    return apiRequest<ViajeResumen>(`/viajes/${id}/iniciar/`, {
      method: "POST",
    });
  },

  finalizar(id: number): Promise<ViajeResumen> {
    return apiRequest<ViajeResumen>(`/viajes/${id}/finalizar/`, {
      method: "POST",
    });
  },

  cancelar(id: number, motivo: string): Promise<ViajeResumen> {
    return apiRequest<ViajeResumen>(`/viajes/${id}/cancelar/`, {
      method: "POST",
      body: JSON.stringify({ motivo }),
    });
  },
};
