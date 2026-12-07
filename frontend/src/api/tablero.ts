import { apiRequest } from "@api/client";
import type { Alerta, TableroResumen } from "@api/tipos";

export const tableroApi = {
  obtenerResumen(): Promise<TableroResumen> {
    return apiRequest<TableroResumen>("/tablero/");
  },

  resolverAlerta(id: number, motivo: string): Promise<Alerta> {
    return apiRequest<Alerta>(`/alertas/${id}/resolver/`, {
      method: "PATCH",
      body: JSON.stringify({ motivo }),
    });
  },
};
