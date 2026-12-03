import { DATA_SOURCE, DataClientError, djangoRequest } from "@data/client";
import {
  mockDb,
  mockDelay,
  pushAudit,
  getOrBuildMockDetalle,
  syncEnvioSummaryFromDetail,
} from "@data/mockDb";
import type {
  AlmacenColas,
  BahiaResumen,
  GuardarBahiaPayload,
  RegistrarCheckInPayload,
  RegistrarCheckOutPodPayload,
  ResolverCuarentenaPayload,
} from "@data/types";

export const almacenService = {
  async listBahias(recinto?: string): Promise<BahiaResumen[]> {
    if (DATA_SOURCE === "django") {
      const query = recinto ? `?recinto=${encodeURIComponent(recinto)}` : "";
      return djangoRequest<BahiaResumen[]>(`/almacen/bahias/${query}`);
    }
    await mockDelay(40);
    const rows = (
      recinto
        ? mockDb.bahias.filter((b) => b.recinto === recinto)
        : mockDb.bahias
    ).map((b) => {
      if (!b.envioCodigo) {
        return {
          ...b,
          envioId: null,
          tramiteAduanaEstado: null,
          levantado: false,
        };
      }
      const detail = getOrBuildMockDetalle(b.envioCodigo);
      const aduanaEstado = detail?.tramiteAduanero?.estado ?? null;
      return {
        ...b,
        envioId: detail?.id ?? null,
        envioEstado: detail?.estado ?? b.envioEstado,
        tramiteAduanaEstado: aduanaEstado,
        levantado: aduanaEstado === "Liberado / Levante",
      };
    });
    return structuredClone(rows);
  },

  async colas(): Promise<AlmacenColas> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<AlmacenColas>("/almacen/colas/");
    }
    await mockDelay(40);
    const recepcionOrigen = mockDb.envios.filter(
      (e) => e.estado === "Registrado",
    );
    const arribosDestino = mockDb.envios.filter(
      (e) => e.estado === "LiberadoAduana" || e.estado === "EnTransito",
    );
    return structuredClone({ recepcionOrigen, arribosDestino });
  },

  async crearBahia(payload: GuardarBahiaPayload): Promise<BahiaResumen> {
    const recinto = payload.recinto.trim();
    const codigo = payload.codigo.trim().toUpperCase();
    if (!recinto || !codigo) {
      throw new DataClientError(
        "Recinto CFS y código de bahía son obligatorios.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<BahiaResumen>("/almacen/bahias/", {
        method: "POST",
        body: JSON.stringify({ almacen_cfs: recinto, codigo_bahia: codigo }),
      });
    }
    await mockDelay(90);
    if (
      mockDb.bahias.some(
        (b) =>
          b.recinto.toLowerCase() === recinto.toLowerCase() &&
          b.codigo.toUpperCase() === codigo,
      )
    ) {
      throw new DataClientError(
        `Ya existe la bahía ${codigo} en ${recinto}.`,
        409,
      );
    }
    const nextId =
      mockDb.bahias.reduce((max, b) => Math.max(max, b.id), 0) + 1;
    const created: BahiaResumen = {
      id: nextId,
      codigo,
      recinto,
      estado: "Libre",
      envioId: null,
      envioCodigo: null,
      envioEstado: null,
      clienteNombre: null,
      resumenCarga: null,
      motivoCuarentena: null,
      tramiteAduanaEstado: null,
      levantado: false,
    };
    mockDb.bahias.push(created);
    pushAudit(
      "Almacen",
      `${recinto} · ${codigo}`,
      "CREAR_BAHIA",
      `Bahía ${codigo} creada en ${recinto}.`,
    );
    return structuredClone(created);
  },

  async editarBahia(
    id: number,
    payload: GuardarBahiaPayload,
  ): Promise<BahiaResumen> {
    const recinto = payload.recinto.trim();
    const codigo = payload.codigo.trim().toUpperCase();
    if (!recinto || !codigo) {
      throw new DataClientError(
        "Recinto CFS y código de bahía son obligatorios.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<BahiaResumen>(`/almacen/bahias/${id}/editar/`, {
        method: "POST",
        body: JSON.stringify({ almacen_cfs: recinto, codigo_bahia: codigo }),
      });
    }
    await mockDelay(90);
    const target = mockDb.bahias.find((b) => b.id === id);
    if (!target) throw new DataClientError("Bahía no encontrada.", 404);
    if (target.estado !== "Libre") {
      throw new DataClientError(
        "No se puede editar una bahía ocupada o en cuarentena.",
        409,
      );
    }
    if (
      mockDb.bahias.some(
        (b) =>
          b.id !== id &&
          b.recinto.toLowerCase() === recinto.toLowerCase() &&
          b.codigo.toUpperCase() === codigo,
      )
    ) {
      throw new DataClientError(
        `Otra bahía en ${recinto} ya usa el código ${codigo}.`,
        409,
      );
    }
    target.recinto = recinto;
    target.codigo = codigo;
    pushAudit(
      "Almacen",
      `${recinto} · ${codigo}`,
      "EDITAR_BAHIA",
      `Bahía #${id} actualizada a ${codigo} (${recinto}).`,
    );
    return structuredClone(target);
  },

  async eliminarBahia(id: number): Promise<{ ok: boolean }> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<{ ok: boolean }>(`/almacen/bahias/${id}/`, {
        method: "DELETE",
      });
    }
    await mockDelay(90);
    const target = mockDb.bahias.find((b) => b.id === id);
    if (!target) throw new DataClientError("Bahía no encontrada.", 404);
    if (target.estado !== "Libre") {
      throw new DataClientError(
        "No se puede eliminar una bahía que no esté Libre.",
        409,
      );
    }
    mockDb.bahias = mockDb.bahias.filter((b) => b.id !== id);
    pushAudit(
      "Almacen",
      `${target.recinto} · ${target.codigo}`,
      "ELIMINAR_BAHIA",
      `Bahía ${target.codigo} de ${target.recinto} eliminada.`,
    );
    return { ok: true };
  },

  async registrarCheckIn(
    payload: RegistrarCheckInPayload,
  ): Promise<{
    cuarentena: boolean;
    motivoCuarentena: string | null;
    bahia: BahiaResumen;
  }> {
    if (DATA_SOURCE === "django") {
      return djangoRequest("/almacen/check-in/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }
    await mockDelay(120);
    const detail = getOrBuildMockDetalle(payload.id_envio);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);

    const bahia = mockDb.bahias.find((b) => b.id === payload.id_bahia);
    if (!bahia) throw new DataClientError("Bahía no encontrada.", 404);
    if (bahia.estado !== "Libre") {
      throw new DataClientError(
        `La bahía ${bahia.codigo} no está disponible.`,
        409,
      );
    }

    if (payload.etapa === "origen" && detail.estado !== "Registrado") {
      throw new DataClientError(
        "Solo los envíos en estado Registrado admiten Check-in en Origen.",
        409,
      );
    }
    if (
      payload.etapa === "destino" &&
      detail.estado !== "LiberadoAduana" &&
      detail.estado !== "EnTransito"
    ) {
      throw new DataClientError(
        "Solo los envíos en tránsito o liberados de aduana admiten Check-in en Destino.",
        409,
      );
    }

    const diffRatio =
      detail.pesoKg > 0
        ? Math.abs(payload.peso_bascula_kg - detail.pesoKg) / detail.pesoKg
        : 0;
    const razones: string[] = [];
    if (!payload.precinto_intacto) {
      razones.push("embalaje o precinto observado/violado");
    }
    if (diffRatio > 0.05) {
      razones.push(
        `diferencia de peso báscula (${payload.peso_bascula_kg} kg vs ${detail.pesoKg} kg declarados)`,
      );
    }
    if (payload.bultos_recibidos !== detail.bultos) {
      razones.push(
        `discrepancia de bultos (${payload.bultos_recibidos} recibidos vs ${detail.bultos} declarados)`,
      );
    }

    const isQuarantine = razones.length > 0;
    const motivoCuarentena = isQuarantine
      ? `Anomalía detectada: ${razones.join("; ")}.`
      : null;
    const nowIso = new Date().toISOString();

    const movTipo =
      payload.etapa === "origen" ? "Check-in Origen" : "Check-in Destino";

    detail.movimientosAlmacen.push({
      id: Date.now(),
      tipo: movTipo,
      recinto: bahia.recinto,
      bahiaCodigo: bahia.codigo,
      pesoBasculaKg: payload.peso_bascula_kg,
      bultosRecibidos: payload.bultos_recibidos,
      precintoIntacto: payload.precinto_intacto,
      fechaHora: nowIso,
      observaciones:
        payload.observaciones?.trim() ||
        (motivoCuarentena ??
          `Recepción ${payload.etapa === "origen" ? "en origen" : "en destino"} conforme.`),
    });

    if (isQuarantine) {
      detail.estado = "Cuarentena";
      bahia.estado = "Cuarentena";
      bahia.motivoCuarentena = motivoCuarentena;

      const nextAlertId =
        mockDb.alertas.reduce((max, a) => Math.max(max, a.id), 0) + 1;
      mockDb.alertas.unshift({
        id: nextAlertId,
        tipo: "CuarentenaAlmacen",
        severidad: "Alta",
        titulo: "Cuarentena en Almacén",
        detalle: `${detail.codigo} derivado a bahía ${bahia.codigo} (${bahia.recinto}): ${motivoCuarentena}`,
        referencia: detail.codigo,
        envioId: detail.id,
        viajeId: detail.viaje?.id ?? null,
        rutaCodigo: detail.rutaCodigo,
        tiempoRelativo: "ahora",
        fechaHora: nowIso,
        resuelta: false,
      });
    } else {
      detail.estado =
        payload.etapa === "origen" ? "VerificadoOrigen" : "EnAlmacen";
      bahia.estado = "Ocupada";
      bahia.motivoCuarentena = null;
    }

    bahia.envioId = detail.id;
    bahia.envioCodigo = detail.codigo;
    bahia.envioEstado = detail.estado;
    bahia.clienteNombre = detail.clienteNombre;
    bahia.resumenCarga = `${payload.peso_bascula_kg.toLocaleString("en-US")} kg · ${payload.bultos_recibidos} bultos`;

    detail.hitos.unshift({
      id: Date.now() + 1,
      modulo: "Almacen",
      descripcion: isQuarantine
        ? `Derivado a Cuarentena en ${bahia.recinto} (${bahia.codigo}). ${motivoCuarentena}`
        : `${movTipo} completado en ${bahia.recinto} (bahía ${bahia.codigo}). Carga conforme.`,
      visibleCliente: !isQuarantine,
      origen: "Automatico",
      autor: mockDb.currentUser.nombre,
      fechaHora: nowIso,
    });

    syncEnvioSummaryFromDetail(detail);
    pushAudit(
      "Almacen",
      detail.codigo,
      isQuarantine ? "DERIVAR_CUARENTENA" : "CHECK_IN_ALMACEN",
      isQuarantine
        ? `${detail.codigo} derivado a cuarentena en ${bahia.codigo} (${bahia.recinto}).`
        : `${movTipo} para ${detail.codigo} en ${bahia.codigo} (${bahia.recinto}).`,
      motivoCuarentena ?? "",
    );

    return {
      cuarentena: isQuarantine,
      motivoCuarentena,
      bahia: structuredClone(bahia),
    };
  },

  async resolverCuarentena(
    envioId: number,
    payload: ResolverCuarentenaPayload,
  ): Promise<{ ok: boolean; nuevoEstado: string }> {
    const motivo = payload.motivo.trim();
    if (!motivo) {
      throw new DataClientError(
        "Debes ingresar el motivo de resolución para auditoría.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest(`/almacen/cuarentena/${envioId}/resolver/`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }
    await mockDelay(110);
    const detail = getOrBuildMockDetalle(envioId);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);
    if (detail.estado !== "Cuarentena") {
      throw new DataClientError(
        "Este envío no se encuentra en estado Cuarentena.",
        409,
      );
    }
    const bahia = mockDb.bahias.find((b) => b.envioCodigo === detail.codigo);
    const nowIso = new Date().toISOString();

    if (payload.resolucion === "liberar") {
      const hadTripOrCustoms =
        Boolean(detail.viajeCodigo) ||
        Boolean(detail.tramiteAduanero) ||
        detail.movimientosAlmacen.some((m) => m.tipo === "Check-in Destino");
      detail.estado = hadTripOrCustoms ? "EnAlmacen" : "VerificadoOrigen";
      if (bahia) {
        bahia.estado = "Ocupada";
        bahia.envioEstado = detail.estado;
        bahia.motivoCuarentena = null;
      }
    } else {
      detail.estado = "Cancelado";
      if (bahia) {
        bahia.estado = "Libre";
        bahia.envioId = null;
        bahia.envioCodigo = null;
        bahia.envioEstado = null;
        bahia.clienteNombre = null;
        bahia.resumenCarga = null;
        bahia.motivoCuarentena = null;
      }
    }

    for (const alerta of mockDb.alertas) {
      if (
        alerta.referencia === detail.codigo &&
        alerta.tipo === "CuarentenaAlmacen" &&
        !alerta.resuelta
      ) {
        alerta.resuelta = true;
      }
    }

    detail.hitos.unshift({
      id: Date.now(),
      modulo: "Almacen",
      descripcion:
        payload.resolucion === "liberar"
          ? `Cuarentena resuelta: carga liberada a ${detail.estado}. Motivo: ${motivo}`
          : `Cuarentena cerrada con cancelación del envío. Motivo: ${motivo}`,
      visibleCliente: true,
      origen: "Automatico",
      autor: mockDb.currentUser.nombre,
      fechaHora: nowIso,
    });

    syncEnvioSummaryFromDetail(detail);
    pushAudit(
      "Almacen",
      detail.codigo,
      "RESOLVER_CUARENTENA",
      `Cuarentena de ${detail.codigo} resuelta (${payload.resolucion} -> ${detail.estado}).`,
      motivo,
    );

    return { ok: true, nuevoEstado: detail.estado };
  },

  async registrarCheckOutPod(
    payload: RegistrarCheckOutPodPayload,
  ): Promise<{ ok: boolean; numeroFactura: string; envioCodigo: string }> {
    const receptor = payload.receptor_pod.trim();
    const archivo =
      payload.comprobante_pod?.name || payload.comprobante_nombre?.trim() || "";
    if (!receptor || !archivo) {
      throw new DataClientError(
        "Debes ingresar el receptor y adjuntar el comprobante POD firmado.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      const body = new FormData();
      body.append("id_envio", String(payload.id_envio));
      body.append("receptor_pod", receptor);
      if (payload.comprobante_pod) {
        body.append("comprobante_pod", payload.comprobante_pod);
      }
      return djangoRequest("/almacen/check-out/", {
        method: "POST",
        body,
      });
    }
    await mockDelay(130);
    const detail = getOrBuildMockDetalle(payload.id_envio);
    if (!detail) throw new DataClientError("Envío no encontrado.", 404);
    if (detail.estado !== "EnAlmacen") {
      throw new DataClientError(
        "Solo se puede ejecutar Check-out POD sobre envíos en estado EnAlmacen.",
        409,
      );
    }
    if (detail.tramiteAduanero?.estado !== "Liberado / Levante") {
      throw new DataClientError(
        "Entrega bloqueada: el envío requiere trámite aduanero en estado 'Liberado / Levante' antes de autorizar la entrega POD.",
        422,
      );
    }

    const bahia = mockDb.bahias.find((b) => b.envioCodigo === detail.codigo);
    const nowIso = new Date().toISOString();

    detail.movimientosAlmacen.push({
      id: Date.now(),
      tipo: "Check-out POD",
      recinto: bahia?.recinto ?? "CFS El Alto",
      bahiaCodigo: bahia?.codigo ?? "-",
      pesoBasculaKg: detail.pesoKg,
      bultosRecibidos: detail.bultos,
      precintoIntacto: true,
      fechaHora: nowIso,
      observaciones: `Entrega final confirmada a ${receptor} con POD ${archivo}.`,
    });

    detail.pod = {
      entregado: true,
      receptor,
      fechaHora: nowIso,
      archivoNombre: archivo,
    };
    detail.estado = "EntregadoPOD";

    const numeroFactura =
      detail.factura.numeroFactura ??
      `FAC-2026-${String(detail.id).padStart(4, "0")}`;
    detail.factura = {
      ...detail.factura,
      id: detail.factura.id ?? detail.id,
      numeroFactura,
      estadoCobro: "Emitida",
      fechaEmision: nowIso,
    };

    if (bahia) {
      bahia.estado = "Libre";
      bahia.envioId = null;
      bahia.envioCodigo = null;
      bahia.envioEstado = null;
      bahia.clienteNombre = null;
      bahia.resumenCarga = null;
      bahia.motivoCuarentena = null;
      bahia.tramiteAduanaEstado = null;
      bahia.levantado = false;
    }

    detail.hitos.unshift({
      id: Date.now() + 1,
      modulo: "Almacen",
      descripcion: `Check-out POD completado (receptor: ${receptor}). Factura ${numeroFactura} emitida automáticamente.`,
      visibleCliente: true,
      origen: "Automatico",
      autor: mockDb.currentUser.nombre,
      fechaHora: nowIso,
    });

    syncEnvioSummaryFromDetail(detail);
    pushAudit(
      "Almacen",
      detail.codigo,
      "CHECK_OUT_POD",
      `Entrega final POD registrada para ${detail.codigo} (receptor: ${receptor}) y factura ${numeroFactura} emitida.`,
    );

    return {
      ok: true,
      numeroFactura,
      envioCodigo: detail.codigo,
    };
  },
};
