import { apiRequest, buildQueryString } from "@api/client";
import type {
  AlmacenColas,
  BahiaAlmacen,
  BahiaPayload,
  CheckInPayload,
  CheckInResponse,
  CheckOutPayload,
  CheckOutResponse,
  ResolverCuarentenaPayload,
  ResolverCuarentenaResponse,
} from "@api/tipos";

export const almacenApi = {
  listarBahias(params?: { recinto?: string }): Promise<BahiaAlmacen[]> {
    const qs = buildQueryString(params);
    if (qs) return apiRequest<BahiaAlmacen[]>(`/almacen/bahias/?${qs}`);
    return apiRequest<BahiaAlmacen[]>("/almacen/bahias/");
  },

  crearBahia(payload: BahiaPayload): Promise<BahiaAlmacen> {
    return apiRequest<BahiaAlmacen>("/almacen/bahias/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  actualizarBahia(id: number, payload: Partial<BahiaPayload>): Promise<BahiaAlmacen> {
    return apiRequest<BahiaAlmacen>(`/almacen/bahias/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  eliminarBahia(id: number): Promise<void> {
    return apiRequest<void>(`/almacen/bahias/${id}/`, {
      method: "DELETE",
    });
  },

  obtenerColas(): Promise<AlmacenColas> {
    return apiRequest<AlmacenColas>("/almacen/colas/");
  },

  checkIn(payload: CheckInPayload): Promise<CheckInResponse> {
    return apiRequest<CheckInResponse>("/almacen/check-in/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  resolverCuarentena(
    envioId: number,
    payload: ResolverCuarentenaPayload,
  ): Promise<ResolverCuarentenaResponse> {
    return apiRequest<ResolverCuarentenaResponse>(
      `/almacen/cuarentena/${envioId}/resolver/`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  },

  checkOut(payload: CheckOutPayload): Promise<CheckOutResponse> {
    const form = new FormData();
    form.append("id_envio", String(payload.id_envio));
    if (payload.id_bahia !== undefined && payload.id_bahia !== null) {
      form.append("id_bahia", String(payload.id_bahia));
    }
    form.append("receptor_entrega", payload.receptor_entrega);
    form.append("comprobante_entrega", payload.comprobante_entrega);
    if (payload.observaciones) {
      form.append("observaciones", payload.observaciones);
    }
    return apiRequest<CheckOutResponse>("/almacen/check-out/", {
      method: "POST",
      body: form,
    });
  },
};
