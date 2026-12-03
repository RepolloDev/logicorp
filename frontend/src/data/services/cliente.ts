import { DATA_SOURCE, DataClientError, djangoRequest } from "@data/client";
import {
  mockDb,
  mockDelay,
  pushAudit,
  getOrBuildMockDetalle,
  resolveClientContext,
  sanitizeSolicitudForClient,
  sanitizeEnvioDetalleForClient,
} from "@data/mockDb";
import type {
  ClienteEnvioDetalle,
  ClienteResumen,
  ClienteSolicitudPayload,
  ClienteSolicitudResumen,
  ClienteSubirDocumentoPayload,
  EnvioResumen,
  SolicitudResumen,
  ViajeResumen,
} from "@data/types";

export const clienteService = {
  async perfil(clienteId?: number | null): Promise<ClienteResumen> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ClienteResumen>("/cliente/perfil/");
    }
    await mockDelay(20);
    return structuredClone(resolveClientContext(clienteId));
  },

  async solicitudes(
    clienteId?: number | null,
  ): Promise<ClienteSolicitudResumen[]> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ClienteSolicitudResumen[]>("/cliente/solicitudes/");
    }
    await mockDelay(40);
    const cli = resolveClientContext(clienteId);
    return mockDb.solicitudes
      .filter((s) => s.clienteId === cli.id)
      .map(sanitizeSolicitudForClient);
  },

  async crearSolicitud(
    payload: ClienteSolicitudPayload,
    clienteId?: number | null,
  ): Promise<ClienteSolicitudResumen> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ClienteSolicitudResumen>("/cliente/solicitudes/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }
    await mockDelay(110);
    const cli = resolveClientContext(clienteId);
    if (cli.estado !== "Activo") {
      throw new DataClientError(
        `No puedes registrar nuevas solicitudes porque tu cuenta comercial se encuentra en estado ${cli.estado}. Contacta a LogiCorp para regularizarla.`,
        422,
      );
    }
    const ruta = mockDb.rutas.find((r) => r.id === payload.id_ruta);
    if (!ruta) {
      throw new DataClientError("Selecciona una ruta válida.", 400);
    }
    if (!(payload.peso_kg > 0) || !(payload.cantidad_bultos > 0)) {
      throw new DataClientError(
        "Peso bruto y cantidad de bultos deben ser mayores a cero.",
        400,
      );
    }

    // Tarifa sugerida según modalidad y peso
    const factorModalidad = payload.modalidad === "FCL" ? 1 : 0.65;
    const ppiSugerido = Math.round(
      Math.max(450, ruta.tarifaBaseUsd * factorModalidad),
    );
    const piSugerido = Math.round(ppiSugerido * 0.72);

    const nextId =
      mockDb.solicitudes.reduce((max, s) => Math.max(max, s.id), 100) + 1;
    const seq = String(mockDb.solicitudes.length + 1).padStart(3, "0");
    const created: SolicitudResumen = {
      id: nextId,
      codigo: `SOL-2026-${seq}`,
      clienteId: cli.id,
      clienteNombre: cli.razonSocial,
      clienteEstado: cli.estado,
      rutaId: ruta.id,
      rutaCodigo: ruta.codigo,
      tipoOperacion: payload.tipo_operacion,
      modalidad: payload.modalidad,
      pesoKg: payload.peso_kg,
      bultos: payload.cantidad_bultos,
      ppiUsd: ppiSugerido,
      piUsd: piSugerido,
      notasAcuerdo: payload.notas_acuerdo?.trim() ?? "",
      motivoRechazo: "",
      contratoNombre: null,
      estado: "Abierta",
      envioId: null,
      envioCodigo: null,
      fechaCreacion: new Date().toISOString(),
    };
    mockDb.solicitudes.unshift(created);
    pushAudit(
      "Solicitud",
      created.codigo,
      "CREAR_SOLICITUD_CLIENTE",
      `Solicitud ${created.codigo} registrada por cliente ${cli.razonSocial} (${ruta.codigo}, ${created.modalidad}).`,
    );
    return sanitizeSolicitudForClient(created);
  },

  async editarSolicitud(
    id: number,
    payload: ClienteSolicitudPayload,
    clienteId?: number | null,
  ): Promise<ClienteSolicitudResumen> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ClienteSolicitudResumen>(
        `/cliente/solicitudes/${id}/`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        },
      );
    }
    await mockDelay(100);
    const cli = resolveClientContext(clienteId);
    const target = mockDb.solicitudes.find((s) => s.id === id);
    if (!target) throw new DataClientError("Solicitud no encontrada.", 404);
    if (target.clienteId !== cli.id) {
      throw new DataClientError("No tienes permiso sobre esta solicitud.", 403);
    }
    if (target.estado !== "Abierta") {
      throw new DataClientError(
        "Solo se pueden editar solicitudes en estado Abierta.",
        409,
      );
    }
    const ruta = mockDb.rutas.find((r) => r.id === payload.id_ruta);
    if (!ruta) throw new DataClientError("Selecciona una ruta válida.", 400);

    const factorModalidad = payload.modalidad === "FCL" ? 1 : 0.65;
    const ppiSugerido = Math.round(
      Math.max(450, ruta.tarifaBaseUsd * factorModalidad),
    );
    target.rutaId = ruta.id;
    target.rutaCodigo = ruta.codigo;
    target.tipoOperacion = payload.tipo_operacion;
    target.modalidad = payload.modalidad;
    target.pesoKg = payload.peso_kg;
    target.bultos = payload.cantidad_bultos;
    target.ppiUsd = ppiSugerido;
    target.piUsd = Math.round(ppiSugerido * 0.72);
    target.notasAcuerdo = payload.notas_acuerdo?.trim() ?? "";

    pushAudit(
      "Solicitud",
      target.codigo,
      "EDITAR_SOLICITUD_CLIENTE",
      `Solicitud ${target.codigo} actualizada por ${cli.razonSocial}.`,
    );
    return sanitizeSolicitudForClient(target);
  },

  async eliminarSolicitud(
    id: number,
    clienteId?: number | null,
  ): Promise<{ ok: boolean }> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<{ ok: boolean }>(`/cliente/solicitudes/${id}/`, {
        method: "DELETE",
      });
    }
    await mockDelay(90);
    const cli = resolveClientContext(clienteId);
    const target = mockDb.solicitudes.find((s) => s.id === id);
    if (!target) throw new DataClientError("Solicitud no encontrada.", 404);
    if (target.clienteId !== cli.id) {
      throw new DataClientError("No tienes permiso sobre esta solicitud.", 403);
    }
    if (target.estado !== "Abierta") {
      throw new DataClientError(
        "Solo se pueden cancelar solicitudes en estado Abierta.",
        409,
      );
    }
    mockDb.solicitudes = mockDb.solicitudes.filter((s) => s.id !== id);
    pushAudit(
      "Solicitud",
      target.codigo,
      "ELIMINAR_SOLICITUD_CLIENTE",
      `Solicitud abierta ${target.codigo} cancelada por ${cli.razonSocial}.`,
    );
    return { ok: true };
  },

  async envios(clienteId?: number | null): Promise<EnvioResumen[]> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<EnvioResumen[]>("/cliente/envios/");
    }
    await mockDelay(40);
    const cli = resolveClientContext(clienteId);
    return structuredClone(
      mockDb.envios.filter((e) => e.clienteNombre === cli.razonSocial),
    );
  },

  async viajesActivos(clienteId?: number | null): Promise<ViajeResumen[]> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ViajeResumen[]>("/cliente/viajes-activos/");
    }
    await mockDelay(40);
    const cli = resolveClientContext(clienteId);
    const clientEnvioIds = new Set(
      mockDb.envios
        .filter((e) => e.clienteNombre === cli.razonSocial)
        .map((e) => e.id),
    );
    const clientViajeCodes = new Set(
      mockDb.envios
        .filter(
          (e) => e.clienteNombre === cli.razonSocial && Boolean(e.viajeCodigo),
        )
        .map((e) => e.viajeCodigo!),
    );
    return structuredClone(
      mockDb.viajes.filter(
        (v) =>
          (v.estado === "En Ruta" || v.estado === "Programado") &&
          (v.envioIds.some((id) => clientEnvioIds.has(id)) ||
            clientViajeCodes.has(v.codigo)),
      ),
    );
  },

  async getEnvioById(
    idOrCode: string | number,
    clienteId?: number | null,
  ): Promise<ClienteEnvioDetalle | null> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ClienteEnvioDetalle>(`/cliente/envios/${idOrCode}/`);
    }
    await mockDelay(40);
    const detail = getOrBuildMockDetalle(idOrCode);
    if (!detail) return null;
    const cli = resolveClientContext(clienteId);
    if (detail.clienteNombre !== cli.razonSocial) {
      return null;
    }
    return sanitizeEnvioDetalleForClient(detail);
  },

  async subirDocumento(
    envioId: number,
    payload: ClienteSubirDocumentoPayload,
    clienteId?: number | null,
  ): Promise<ClienteEnvioDetalle> {
    const nombre = payload.nombre_archivo.trim();
    const archivo =
      payload.archivoFile?.name || payload.archivoReal?.trim() || "";
    if (!nombre || !archivo) {
      throw new DataClientError(
        "Ingresa el nombre y adjunta un archivo PDF.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      const body = new FormData();
      body.append("nombre_archivo", nombre);
      if (payload.archivoFile) body.append("archivo_pdf", payload.archivoFile);
      return djangoRequest<ClienteEnvioDetalle>(
        `/cliente/envios/${envioId}/documentos/`,
        { method: "POST", body },
      );
    }
    await mockDelay(100);
    const detail = getOrBuildMockDetalle(envioId);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);
    const cli = resolveClientContext(clienteId);
    if (detail.clienteNombre !== cli.razonSocial) {
      throw new DataClientError("No tienes permiso sobre este envío.", 403);
    }
    if (detail.estado === "EntregadoPOD" || detail.estado === "Cancelado") {
      throw new DataClientError(
        "No se pueden subir documentos en un envío cerrado.",
        409,
      );
    }
    const nextDocId =
      detail.documentos.reduce((max, d) => Math.max(max, d.id), 0) + 1;
    detail.documentos.unshift({
      id: nextDocId,
      tipo: "doc_cliente",
      nombreArchivo: nombre,
      archivoReal: archivo,
      visibleCliente: true,
      fechaSubida: new Date().toISOString(),
    });
    detail.hitos.unshift({
      id: Date.now(),
      modulo: "Comercial",
      descripcion: `El cliente adjuntó el documento "${nombre}" (${archivo}).`,
      visibleCliente: true,
      origen: "Automatico",
      autor: cli.razonSocial,
      fechaHora: new Date().toISOString(),
    });
    return sanitizeEnvioDetalleForClient(detail);
  },
};
