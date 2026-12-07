import { apiRequest } from "@api/client";
import type {
  TelemetriaPayload,
  TelemetriaResponse,
  ViajeActivoGps,
} from "@api/tipos";

export const gpsApi = {
  listarViajesActivos(): Promise<ViajeActivoGps[]> {
    return apiRequest<ViajeActivoGps[]>("/gps/viajes-activos/");
  },

  enviarTelemetria(payload: TelemetriaPayload): Promise<TelemetriaResponse> {
    return apiRequest<TelemetriaResponse>("/gps/telemetria/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};
