import { DATA_SOURCE, DataClientError, djangoRequest } from "@data/client";
import {
  mockDb,
  mockDelay,
  pushAudit,
} from "@data/mockDb";
import type {
  AlertaResumen,
} from "@data/types";

export const alertasService = {
  async resolver(id: number, motivo: string): Promise<AlertaResumen | null> {
    const clean = motivo.trim();
    if (!clean) {
      throw new DataClientError(
        "Debes ingresar el motivo de resolución de la alerta para auditoría.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<AlertaResumen>(`/alertas/${id}/resolver/`, {
        method: "PATCH",
        body: JSON.stringify({ motivo: clean }),
      });
    }
    await mockDelay();
    const target = mockDb.alertas.find((a) => a.id === id);
    if (!target) return null;
    target.resuelta = true;
    pushAudit(
      "Alerta",
      target.referencia,
      "RESOLVER_ALERTA",
      `Alerta "${target.titulo}" (${target.tipo}) marcada como resuelta.`,
      clean,
    );
    return structuredClone(target);
  },
};
