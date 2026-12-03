import { DATA_SOURCE, DataClientError, djangoRequest } from "@data/client";
import {
  mockDb,
  mockDelay,
} from "@data/mockDb";
import type {
  ActualizarSolicitudPayload,
  ConsolidarSolicitudPayload,
  CrearSolicitudPayload,
  SolicitudResumen,
} from "@data/types";

export const solicitudesService = {
  async list(): Promise<SolicitudResumen[]> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<SolicitudResumen[]>("/solicitudes/");
    }
    await mockDelay();
    return structuredClone(mockDb.solicitudes);
  },

  async crear(payload: CrearSolicitudPayload): Promise<SolicitudResumen> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<SolicitudResumen>("/solicitudes/crear/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }
    await mockDelay(120);
    const cliente = mockDb.clientes.find((c) => c.id === payload.id_cliente);
    const ruta = mockDb.rutas.find((r) => r.id === payload.id_ruta);
    if (!cliente || !ruta) {
      throw new DataClientError("Cliente o ruta no válidos.", 400);
    }

    const nextNum = mockDb.solicitudes.length + 1;
    const nueva: SolicitudResumen = {
      id: 100 + nextNum,
      codigo: `SOL-2026-${String(nextNum).padStart(3, "0")}`,
      clienteId: cliente.id,
      clienteNombre: cliente.razonSocial,
      clienteEstado: cliente.estado,
      rutaId: ruta.id,
      rutaCodigo: ruta.codigo,
      tipoOperacion: payload.tipo_operacion,
      modalidad: payload.modalidad,
      pesoKg: payload.peso_kg,
      bultos: payload.cantidad_bultos,
      ppiUsd: payload.ppi_usd,
      piUsd: payload.pi_usd,
      notasAcuerdo: payload.notas_acuerdo,
      motivoRechazo: "",
      estado: "Cotizada",
      envioId: null,
      envioCodigo: null,
      fechaCreacion: new Date().toISOString(),
    };
    mockDb.solicitudes.unshift(nueva);
    return structuredClone(nueva);
  },

  async getById(idOrCode: string | number): Promise<SolicitudResumen | null> {
    if (DATA_SOURCE === "django") {
      try {
        return await djangoRequest<SolicitudResumen>(
          `/solicitudes/${encodeURIComponent(String(idOrCode))}/`,
        );
      } catch (err) {
        if (err instanceof DataClientError && err.status === 404) {
          return null;
        }
        throw err;
      }
    }
    await mockDelay(40);
    const raw = String(idOrCode).trim();
    const numericId = Number(raw);
    const found = mockDb.solicitudes.find(
      (s) =>
        (Number.isFinite(numericId) && s.id === numericId) ||
        s.codigo.toLowerCase() === raw.toLowerCase(),
    );
    return found ? structuredClone(found) : null;
  },

  async actualizar(
    id: number,
    payload: ActualizarSolicitudPayload,
  ): Promise<SolicitudResumen> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<SolicitudResumen>(`/solicitudes/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({ ...payload, estado: "Cotizada" }),
      });
    }
    await mockDelay(120);
    const target = mockDb.solicitudes.find((s) => s.id === id);
    if (!target) {
      throw new DataClientError("Solicitud no encontrada.", 404);
    }
    if (target.estado === "Consolidada" || target.estado === "Rechazada") {
      throw new DataClientError(
        `No se puede editar una solicitud en estado ${target.estado}.`,
        409,
      );
    }
    const ruta = mockDb.rutas.find((r) => r.id === payload.id_ruta);
    if (!ruta) {
      throw new DataClientError("La ruta seleccionada no existe.", 400);
    }

    target.rutaId = ruta.id;
    target.rutaCodigo = ruta.codigo;
    target.tipoOperacion = payload.tipo_operacion;
    target.modalidad = payload.modalidad;
    target.pesoKg = payload.peso_kg;
    target.bultos = payload.cantidad_bultos;
    target.ppiUsd = payload.ppi_usd;
    target.piUsd = payload.pi_usd;
    target.notasAcuerdo = payload.notas_acuerdo;
    target.estado = "Cotizada";

    return structuredClone(target);
  },

  async consolidar(
    id: number,
    payload: ConsolidarSolicitudPayload,
  ): Promise<SolicitudResumen> {
    if (DATA_SOURCE === "django") {
      const body = new FormData();
      body.set("id_ruta", String(payload.id_ruta));
      body.set("tipo_operacion", payload.tipo_operacion);
      body.set("modalidad", payload.modalidad);
      body.set("peso_kg", String(payload.peso_kg));
      body.set("cantidad_bultos", String(payload.cantidad_bultos));
      body.set("ppi_usd", String(payload.ppi_usd));
      body.set("pi_usd", String(payload.pi_usd));
      body.set("notas_acuerdo", payload.notas_acuerdo);
      if (payload.contratoFile) {
        body.set("contrato_pdf", payload.contratoFile);
      }
      return djangoRequest<SolicitudResumen>(
        `/solicitudes/${id}/consolidar/`,
        { method: "POST", body },
      );
    }
    await mockDelay(160);
    const target = mockDb.solicitudes.find((s) => s.id === id);
    if (!target) {
      throw new DataClientError("Solicitud no encontrada.", 404);
    }
    if (target.estado === "Consolidada" || target.estado === "Rechazada") {
      throw new DataClientError(
        `La solicitud ya está en estado ${target.estado}.`,
        409,
      );
    }
    const cliente = mockDb.clientes.find((c) => c.id === target.clienteId);
    if (!cliente || cliente.estado !== "Activo") {
      throw new DataClientError(
        "No se puede consolidar: el cliente no se encuentra en estado Activo.",
        422,
      );
    }
    const ruta = mockDb.rutas.find((r) => r.id === payload.id_ruta);
    if (!ruta) {
      throw new DataClientError("La ruta seleccionada no existe.", 400);
    }

    const nextEnvioId =
      mockDb.envios.reduce((max, e) => Math.max(max, e.id), 0) + 1;
    const envioCodigo = `LGC-2026-${String(nextEnvioId).padStart(4, "0")}`;

    mockDb.envios.unshift({
      id: nextEnvioId,
      codigo: envioCodigo,
      clienteNombre: cliente.razonSocial,
      rutaCodigo: ruta.codigo,
      tipoOperacion: payload.tipo_operacion,
      modalidad: payload.modalidad,
      pesoKg: payload.peso_kg,
      bultos: payload.cantidad_bultos,
      estado: "Registrado",
      canalAduana: null,
      viajeCodigo: null,
      fechaCreacion: new Date().toISOString(),
    });

    target.rutaId = ruta.id;
    target.rutaCodigo = ruta.codigo;
    target.tipoOperacion = payload.tipo_operacion;
    target.modalidad = payload.modalidad;
    target.pesoKg = payload.peso_kg;
    target.bultos = payload.cantidad_bultos;
    target.ppiUsd = payload.ppi_usd;
    target.piUsd = payload.pi_usd;
    target.notasAcuerdo = payload.notas_acuerdo;
    target.contratoNombre =
      payload.contratoFile?.name ?? payload.contratoNombre ?? target.contratoNombre ?? null;
    target.estado = "Consolidada";
    target.envioId = nextEnvioId;
    target.envioCodigo = envioCodigo;

    return structuredClone(target);
  },

  async rechazar(id: number, motivo: string): Promise<SolicitudResumen> {
    const cleanMotivo = motivo.trim();
    if (!cleanMotivo) {
      throw new DataClientError(
        "Debes indicar un motivo de rechazo obligatorio.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<SolicitudResumen>(`/solicitudes/${id}/rechazar/`, {
        method: "POST",
        body: JSON.stringify({ motivo: cleanMotivo }),
      });
    }
    await mockDelay(120);
    const target = mockDb.solicitudes.find((s) => s.id === id);
    if (!target) {
      throw new DataClientError("Solicitud no encontrada.", 404);
    }
    if (target.estado === "Consolidada") {
      throw new DataClientError(
        "No se puede rechazar una solicitud que ya fue consolidada en un envío.",
        409,
      );
    }
    target.estado = "Rechazada";
    target.motivoRechazo = cleanMotivo;
    return structuredClone(target);
  },
};
