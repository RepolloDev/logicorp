import { DATA_SOURCE, DataClientError, djangoRequest } from "@data/client";
import {
  mockDb,
  mockDelay,
  pushAudit,
  getOrBuildMockDetalle,
  syncEnvioSummaryFromDetail,
} from "@data/mockDb";
import type {
  ActualizarFacturaPayload,
  CrearEnvioDirectoPayload,
  EnvioDetalle,
  EnvioResumen,
  GuardarDocumentoPayload,
  GuardarGastoPayload,
  GuardarHitoPayload,
  GuardarTramiteAduanaPayload,
} from "@data/types";

export const enviosService = {
  async list(): Promise<EnvioResumen[]> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<EnvioResumen[]>("/envios/");
    }
    await mockDelay();
    return structuredClone(mockDb.envios);
  },

  async crear(payload: CrearEnvioDirectoPayload): Promise<EnvioResumen> {
    if (DATA_SOURCE === "django") {
      const body = new FormData();
      body.set("id_cliente", String(payload.id_cliente));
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
      return djangoRequest<EnvioResumen>("/envios/", {
        method: "POST",
        body,
      });
    }
    await mockDelay(140);
    const cliente = mockDb.clientes.find((c) => c.id === payload.id_cliente);
    const ruta = mockDb.rutas.find((r) => r.id === payload.id_ruta);
    if (!cliente || !ruta) {
      throw new DataClientError("Cliente o ruta no válidos.", 400);
    }
    if (cliente.estado !== "Activo") {
      throw new DataClientError(
        "No se puede registrar un envío directo: el cliente no está en estado Activo.",
        422,
      );
    }

    const nextEnvioId =
      mockDb.envios.reduce((max, e) => Math.max(max, e.id), 0) + 1;
    const envioCodigo = `LGC-2026-${String(nextEnvioId).padStart(4, "0")}`;
    const nextSolNum = mockDb.solicitudes.length + 1;
    const nowIso = new Date().toISOString();

    // Creación atómica de solicitud consolidada + envío registrado
    mockDb.solicitudes.unshift({
      id: 100 + nextSolNum,
      codigo: `SOL-2026-${String(nextSolNum).padStart(3, "0")}`,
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
      contratoNombre:
        payload.contratoFile?.name ?? payload.contratoNombre ?? null,
      estado: "Consolidada",
      envioId: nextEnvioId,
      envioCodigo,
      fechaCreacion: nowIso,
    });

    const nuevoEnvio: EnvioResumen = {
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
      fechaCreacion: nowIso,
    };
    mockDb.envios.unshift(nuevoEnvio);
    return structuredClone(nuevoEnvio);
  },

  async getById(idOrCode: string | number): Promise<EnvioDetalle | null> {
    if (DATA_SOURCE === "django") {
      try {
        return await djangoRequest<EnvioDetalle>(
          `/envios/${encodeURIComponent(String(idOrCode))}/`,
        );
      } catch (err) {
        if (err instanceof DataClientError && err.status === 404) {
          return null;
        }
        throw err;
      }
    }
    await mockDelay(40);
    const detail = getOrBuildMockDetalle(idOrCode);
    return detail ? structuredClone(detail) : null;
  },

  async pausar(id: number, motivo: string): Promise<EnvioDetalle> {
    const clean = motivo.trim();
    if (!clean) {
      throw new DataClientError("Ingresa el motivo de pausa.", 400);
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<EnvioDetalle>(`/envios/${id}/pausar/`, {
        method: "POST",
        body: JSON.stringify({ motivo: clean }),
      });
    }
    await mockDelay(100);
    const detail = getOrBuildMockDetalle(id);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);
    if (
      detail.estado !== "Registrado" &&
      detail.estado !== "VerificadoOrigen"
    ) {
      throw new DataClientError(
        "Solo se puede pausar un envío antes de iniciar el viaje (Registrado o Verificado en origen).",
        422,
      );
    }
    if (detail.viaje && detail.viaje.estado === "En Ruta") {
      throw new DataClientError(
        "No se puede pausar un envío cuyo viaje ya inició ruta.",
        422,
      );
    }
    // Si estaba en un viaje Programado, desvincularlo antes de pausar
    if (detail.viajeCodigo) {
      const trip = mockDb.viajes.find(
        (v) => v.codigo === detail.viajeCodigo && v.estado === "Programado",
      );
      if (trip) {
        trip.envioIds = trip.envioIds.filter((eid) => eid !== detail.id);
        trip.cantidadEnvios = trip.envioIds.length;
        trip.cargaKg = trip.envioIds.reduce((sum, eid) => {
          const e = mockDb.envios.find((x) => x.id === eid);
          return sum + (e?.pesoKg ?? 0);
        }, 0);
      }
      detail.viaje = null;
      detail.viajeCodigo = null;
    }

    detail.estadoPrevioPausa = detail.estado;
    detail.estado = "EnPausa";
    detail.hitos.unshift({
      id: Date.now(),
      modulo: "Comercial",
      descripcion: `Envío pausado. Motivo: ${clean}`,
      visibleCliente: true,
      origen: "Automatico",
      autor: mockDb.currentUser.nombre,
      fechaHora: new Date().toISOString(),
    });
    syncEnvioSummaryFromDetail(detail);
    pushAudit(
      "Envio",
      detail.codigo,
      "PAUSAR_ENVIO",
      `Envío ${detail.codigo} pasado de ${detail.estadoPrevioPausa} a EnPausa.`,
      clean,
    );
    return structuredClone(detail);
  },

  async reanudar(id: number, motivo: string): Promise<EnvioDetalle> {
    const clean = motivo.trim();
    if (!clean) {
      throw new DataClientError("Ingresa el motivo de reanudación.", 400);
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<EnvioDetalle>(`/envios/${id}/reanudar/`, {
        method: "POST",
        body: JSON.stringify({ motivo: clean }),
      });
    }
    await mockDelay(100);
    const detail = getOrBuildMockDetalle(id);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);
    if (detail.estado !== "EnPausa") {
      throw new DataClientError(
        "Solo se puede reanudar un envío en estado En pausa.",
        422,
      );
    }
    const restoredState = detail.estadoPrevioPausa ?? "Registrado";
    detail.estado = restoredState;
    detail.estadoPrevioPausa = null;
    detail.hitos.unshift({
      id: Date.now(),
      modulo: "Comercial",
      descripcion: `Envío reanudado a ${restoredState === "VerificadoOrigen" ? "Verificado en origen" : "Registrado"}. Motivo: ${clean}`,
      visibleCliente: true,
      origen: "Automatico",
      autor: mockDb.currentUser.nombre,
      fechaHora: new Date().toISOString(),
    });
    syncEnvioSummaryFromDetail(detail);
    pushAudit(
      "Envio",
      detail.codigo,
      "REANUDAR_ENVIO",
      `Envío ${detail.codigo} reanudado a ${restoredState}.`,
      clean,
    );
    return structuredClone(detail);
  },

  async cancelar(id: number, motivo: string): Promise<EnvioDetalle> {
    const clean = motivo.trim();
    if (!clean) {
      throw new DataClientError("Ingresa el motivo de cancelación.", 400);
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<EnvioDetalle>(`/envios/${id}/cancelar/`, {
        method: "POST",
        body: JSON.stringify({ motivo: clean }),
      });
    }
    await mockDelay(120);
    const detail = getOrBuildMockDetalle(id);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);
    if (detail.estado === "EntregadoPOD" || detail.estado === "Cancelado") {
      throw new DataClientError(
        `No se puede cancelar un envío en estado ${detail.estado}.`,
        422,
      );
    }
    if (detail.viajeCodigo) {
      const trip = mockDb.viajes.find(
        (v) => v.codigo === detail.viajeCodigo && v.estado === "Programado",
      );
      if (trip) {
        trip.envioIds = trip.envioIds.filter((eid) => eid !== detail.id);
        trip.cantidadEnvios = trip.envioIds.length;
        trip.cargaKg = trip.envioIds.reduce((sum, eid) => {
          const e = mockDb.envios.find((x) => x.id === eid);
          return sum + (e?.pesoKg ?? 0);
        }, 0);
      }
    }
    const bahia = mockDb.bahias.find((b) => b.envioCodigo === detail.codigo);
    if (bahia) {
      bahia.estado = "Libre";
      bahia.envioId = null;
      bahia.envioCodigo = null;
      bahia.envioEstado = null;
      bahia.clienteNombre = null;
      bahia.resumenCarga = null;
      bahia.motivoCuarentena = null;
    }
    detail.estado = "Cancelado";
    detail.viaje = null;
    detail.viajeCodigo = null;
    detail.hitos.unshift({
      id: Date.now(),
      modulo: "Comercial",
      descripcion: `Envío cancelado. Motivo: ${clean}`,
      visibleCliente: true,
      origen: "Automatico",
      autor: mockDb.currentUser.nombre,
      fechaHora: new Date().toISOString(),
    });
    syncEnvioSummaryFromDetail(detail);
    pushAudit(
      "Envio",
      detail.codigo,
      "CANCELAR_ENVIO",
      `Envío ${detail.codigo} cancelado.`,
      clean,
    );
    return structuredClone(detail);
  },

  async agregarHito(
    id: number,
    payload: GuardarHitoPayload,
  ): Promise<EnvioDetalle> {
    const desc = payload.descripcion.trim();
    if (!desc) {
      throw new DataClientError(
        "Escribe una descripción para el hito.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<EnvioDetalle>(`/envios/${id}/hitos/`, {
        method: "POST",
        body: JSON.stringify({ ...payload, descripcion: desc }),
      });
    }
    await mockDelay(80);
    const detail = getOrBuildMockDetalle(id);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);
    detail.hitos.unshift({
      id: Date.now(),
      modulo: payload.modulo,
      descripcion: desc,
      visibleCliente: payload.visible_cliente,
      origen: "Manual",
      autor: mockDb.currentUser.nombre,
      fechaHora: new Date().toISOString(),
    });
    return structuredClone(detail);
  },

  async guardarAduana(
    id: number,
    payload: GuardarTramiteAduanaPayload,
  ): Promise<EnvioDetalle> {
    if (
      payload.estado === "Liberado / Levante" &&
      !payload.archivoFile &&
      !payload.archivoNombre
    ) {
      throw new DataClientError(
        "Debes adjuntar el documento PDF de levante para marcar Liberado / Levante.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      const body = new FormData();
      body.set("aduana", payload.aduana);
      body.set("tipo_documento", payload.tipo_documento);
      body.set("nro_documento", payload.nro_documento);
      body.set("canal", payload.canal);
      body.set("estado", payload.estado);
      if (payload.archivoFile) body.set("archivo_pdf", payload.archivoFile);
      return djangoRequest<EnvioDetalle>(`/envios/${id}/aduana/`, {
        method: "PUT",
        body,
      });
    }
    await mockDelay(110);
    const detail = getOrBuildMockDetalle(id);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);
    const nowIso = new Date().toISOString();
    const prevFecha = detail.tramiteAduanero?.fechaIngreso ?? nowIso;

    detail.tramiteAduanero = {
      aduana: payload.aduana,
      tipoDocumento: payload.tipo_documento,
      nroDocumento: payload.nro_documento.trim(),
      canal: payload.canal,
      estado: payload.estado,
      fechaIngreso: prevFecha,
      horasEnTramite: detail.tramiteAduanero?.horasEnTramite ?? 1,
      archivoNombre:
        payload.archivoFile?.name ??
        payload.archivoNombre ??
        detail.tramiteAduanero?.archivoNombre ??
        null,
    };
    detail.canalAduana = payload.canal;

    if (payload.estado === "Liberado / Levante") {
      detail.estado = "LiberadoAduana";
    } else if (
      payload.canal === "Amarillo" ||
      payload.canal === "Rojo" ||
      payload.estado === "Observado"
    ) {
      detail.estado = "RetenidoAduana";
    } else {
      detail.estado = "EnAduana";
    }

    detail.hitos.unshift({
      id: Date.now(),
      modulo: "Aduanas",
      descripcion: `Trámite ${payload.tipo_documento} ${payload.nro_documento.trim()} en ${payload.aduana} actualizado: Canal ${payload.canal} · ${payload.estado}.`,
      visibleCliente: true,
      origen: "Automatico",
      autor: mockDb.currentUser.nombre,
      fechaHora: nowIso,
    });
    syncEnvioSummaryFromDetail(detail);
    pushAudit(
      "TramiteAduanero",
      detail.codigo,
      "ACTUALIZAR_ADUANA",
      `${payload.tipo_documento} ${payload.nro_documento.trim()} actualizado a Canal ${payload.canal} (${payload.estado}).`,
    );
    return structuredClone(detail);
  },

  async guardarDocumento(
    envioId: number,
    payload: GuardarDocumentoPayload,
  ): Promise<EnvioDetalle> {
    if (DATA_SOURCE === "django") {
      const body = new FormData();
      body.set("tipo", payload.tipo);
      body.set("nombre_archivo", payload.nombre_archivo);
      body.set("visible_cliente", String(payload.visible_cliente));
      if (payload.archivoFile) body.set("archivo_pdf", payload.archivoFile);
      const path = payload.id
        ? `/documentos/${payload.id}/`
        : `/envios/${envioId}/documentos/`;
      return djangoRequest<EnvioDetalle>(path, {
        method: payload.id ? "PATCH" : "POST",
        body,
      });
    }
    await mockDelay(90);
    const detail = getOrBuildMockDetalle(envioId);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);
    if (detail.estado === "EntregadoPOD" || detail.estado === "Cancelado") {
      throw new DataClientError(
        "No se pueden modificar documentos en un envío cerrado.",
        409,
      );
    }

    if (payload.id) {
      const existing = detail.documentos.find((d) => d.id === payload.id);
      if (!existing) {
        throw new DataClientError("Documento no encontrado.", 404);
      }
      existing.tipo = payload.tipo;
      existing.nombreArchivo = payload.nombre_archivo.trim();
      existing.visibleCliente = payload.visible_cliente;
      if (payload.archivoFile) existing.archivoReal = payload.archivoFile.name;
    } else {
      const fileName = payload.archivoFile?.name ?? payload.archivoReal;
      if (!fileName) {
        throw new DataClientError("Adjunta un archivo PDF o imagen.", 400);
      }
      detail.documentos.unshift({
        id: Date.now(),
        tipo: payload.tipo,
        nombreArchivo: payload.nombre_archivo.trim() || fileName,
        archivoReal: fileName,
        visibleCliente: payload.visible_cliente,
        fechaSubida: new Date().toISOString(),
      });
    }
    return structuredClone(detail);
  },

  async eliminarDocumento(
    envioId: number,
    docId: number,
  ): Promise<EnvioDetalle> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<EnvioDetalle>(`/documentos/${docId}/`, {
        method: "DELETE",
      });
    }
    await mockDelay(80);
    const detail = getOrBuildMockDetalle(envioId);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);
    if (detail.estado === "EntregadoPOD" || detail.estado === "Cancelado") {
      throw new DataClientError(
        "No se pueden eliminar documentos en un envío cerrado.",
        409,
      );
    }
    detail.documentos = detail.documentos.filter((d) => d.id !== docId);
    return structuredClone(detail);
  },

  async guardarGasto(
    envioId: number,
    payload: GuardarGastoPayload,
  ): Promise<EnvioDetalle> {
    if (!(payload.monto_usd > 0)) {
      throw new DataClientError("El monto debe ser mayor a cero.", 400);
    }
    if (
      payload.es_facturable_cliente &&
      !payload.archivoFile &&
      !payload.archivoRespaldo
    ) {
      throw new DataClientError(
        "Los gastos facturables al cliente requieren archivo de respaldo adjunto.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      const body = new FormData();
      body.set("concepto", payload.concepto);
      body.set("monto_usd", String(payload.monto_usd));
      body.set(
        "es_facturable_cliente",
        String(payload.es_facturable_cliente),
      );
      if (payload.archivoFile) {
        body.set("archivo_respaldo", payload.archivoFile);
      }
      const path = payload.id
        ? `/gastos/${payload.id}/`
        : `/envios/${envioId}/gastos/`;
      return djangoRequest<EnvioDetalle>(path, {
        method: payload.id ? "PATCH" : "POST",
        body,
      });
    }
    await mockDelay(90);
    const detail = getOrBuildMockDetalle(envioId);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);
    if (
      detail.factura.estadoCobro === "Pagada" ||
      detail.factura.estadoCobro === "Anulada"
    ) {
      throw new DataClientError(
        "No se pueden modificar gastos cuando la factura está Pagada o Anulada.",
        409,
      );
    }

    if (payload.id) {
      const existing = detail.gastos.find((g) => g.id === payload.id);
      if (!existing) throw new DataClientError("Gasto no encontrado.", 404);
      existing.concepto = payload.concepto.trim();
      existing.montoUsd = payload.monto_usd;
      existing.esFacturableCliente = payload.es_facturable_cliente;
      if (payload.archivoFile) {
        existing.archivoRespaldo = payload.archivoFile.name;
      } else if (payload.archivoRespaldo !== undefined) {
        existing.archivoRespaldo = payload.archivoRespaldo;
      }
    } else {
      detail.gastos.unshift({
        id: Date.now(),
        concepto: payload.concepto.trim(),
        montoUsd: payload.monto_usd,
        esFacturableCliente: payload.es_facturable_cliente,
        archivoRespaldo:
          payload.archivoFile?.name ?? payload.archivoRespaldo ?? null,
        fechaHora: new Date().toISOString(),
      });
    }
    return structuredClone(detail);
  },

  async eliminarGasto(
    envioId: number,
    gastoId: number,
  ): Promise<EnvioDetalle> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<EnvioDetalle>(`/gastos/${gastoId}/`, {
        method: "DELETE",
      });
    }
    await mockDelay(80);
    const detail = getOrBuildMockDetalle(envioId);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);
    if (
      detail.factura.estadoCobro === "Pagada" ||
      detail.factura.estadoCobro === "Anulada"
    ) {
      throw new DataClientError(
        "No se pueden eliminar gastos cuando la factura está Pagada o Anulada.",
        409,
      );
    }
    detail.gastos = detail.gastos.filter((g) => g.id !== gastoId);
    return structuredClone(detail);
  },

  async actualizarFactura(
    envioId: number,
    payload: ActualizarFacturaPayload,
  ): Promise<EnvioDetalle> {
    if (
      (payload.estado_cobro === "Anulada" ||
        payload.estado_cobro === "Emitida") &&
      !payload.motivo?.trim()
    ) {
      throw new DataClientError(
        "Debes ingresar un motivo obligatorio para esta acción de factura.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<EnvioDetalle>(
        `/facturas/${envioId}/estado/`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        },
      );
    }
    await mockDelay(100);
    const detail = getOrBuildMockDetalle(envioId);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);
    if (detail.factura.estadoCobro === "Preliminar") {
      throw new DataClientError(
        "La factura aún no ha sido emitida (requiere cierre Entregado POD).",
        409,
      );
    }
    detail.factura.estadoCobro = payload.estado_cobro;
    if (payload.referencia_pago !== undefined) {
      detail.factura.referenciaPago = payload.referencia_pago.trim();
    }
    if (payload.motivo !== undefined) {
      detail.factura.motivoEstado = payload.motivo.trim();
    }
    detail.hitos.unshift({
      id: Date.now(),
      modulo: "Finanzas",
      descripcion:
        payload.estado_cobro === "Pagada"
          ? `Factura ${detail.factura.numeroFactura} marcada como Pagada${payload.referencia_pago ? ` (Ref: ${payload.referencia_pago.trim()})` : ""}.`
          : payload.estado_cobro === "Anulada"
            ? `Factura ${detail.factura.numeroFactura} anulada. Motivo: ${payload.motivo?.trim()}`
            : `Factura ${detail.factura.numeroFactura} reabierta a Emitida. Motivo: ${payload.motivo?.trim()}`,
      visibleCliente: payload.estado_cobro !== "Emitida",
      origen: "Automatico",
      autor: mockDb.currentUser.nombre,
      fechaHora: new Date().toISOString(),
    });
    pushAudit(
      "Factura",
      detail.factura.numeroFactura ?? detail.codigo,
      payload.estado_cobro === "Pagada"
        ? "PAGAR_FACTURA"
        : payload.estado_cobro === "Anulada"
          ? "ANULAR_FACTURA"
          : "REABRIR_FACTURA",
      `Estado de cobro actualizado a ${payload.estado_cobro}.`,
      payload.motivo?.trim() || payload.referencia_pago?.trim() || "",
    );
    return structuredClone(detail);
  },
};
