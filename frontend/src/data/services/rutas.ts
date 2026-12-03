import { DATA_SOURCE, djangoRequest } from "@data/client";
import {
  mockDb,
  mockDelay,
} from "@data/mockDb";
import type {
  Geocerca,
  Ruta,
} from "@data/types";

export const rutasService = {
  async list(): Promise<Ruta[]> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<Ruta[]>("/rutas/");
    }
    await mockDelay();
    return structuredClone(mockDb.rutas);
  },

  async geocercas(tipo?: string): Promise<Geocerca[]> {
    if (DATA_SOURCE === "django") {
      const query = tipo ? `?tipo=${encodeURIComponent(tipo)}` : "";
      return djangoRequest<Geocerca[]>(`/geocercas/${query}`);
    }
    await mockDelay();
    const rows = tipo
      ? mockDb.geocercas.filter((g) => g.tipo === tipo)
      : mockDb.geocercas;
    return structuredClone(rows);
  },
};
