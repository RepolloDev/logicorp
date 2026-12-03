import { DATA_SOURCE, djangoRequest } from "@data/client";
import {
  mockDb,
  mockDelay,
  computeDynamicFinancialKpis,
} from "@data/mockDb";
import type {
  TableroResumen,
} from "@data/types";

export const tableroService = {
  async getResumen(): Promise<TableroResumen> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<TableroResumen>("/tablero/");
    }
    await mockDelay();
    const alertasActivas = mockDb.alertas.filter((a) => !a.resuelta);

    return {
      kpisOperativos: {
        enTransito: mockDb.envios.filter(
          (e) => e.estado === "EnTransito" || e.estado === "EnAduana",
        ).length,
        retenidosAduana: mockDb.envios.filter(
          (e) => e.estado === "RetenidoAduana",
        ).length,
        almacenCuarentena: mockDb.envios.filter(
          (e) => e.estado === "EnAlmacen" || e.estado === "Cuarentena",
        ).length,
        entregadosPod: mockDb.envios.filter(
          (e) => e.estado === "EntregadoPOD",
        ).length,
      },
      kpisFinancieros: computeDynamicFinancialKpis(),
      viajesEnRuta: structuredClone(
        mockDb.viajes.filter((v) => v.estado === "En Ruta"),
      ),
      alertasActivas: structuredClone(alertasActivas),
    };
  },
};
