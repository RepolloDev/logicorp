import { DATA_SOURCE, DataClientError, djangoRequest } from "@data/client";
import {
  mockDb,
  mockDelay,
  pushAudit,
  getOrBuildMockDetalle,
  syncEnvioSummaryFromDetail,
} from "@data/mockDb";
import type {
  EditarViajePayload,
  EnvioResumen,
  ProgramarViajePayload,
  ViajeResumen,
} from "@data/types";

export const viajesService = {
  async list(): Promise<ViajeResumen[]> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ViajeResumen[]>("/viajes/");
    }
    await mockDelay();
    return structuredClone(mockDb.viajes);
  },

  async getById(idOrCode: string | number): Promise<ViajeResumen | null> {
    if (DATA_SOURCE === "django") {
      try {
        return await djangoRequest<ViajeResumen>(
          `/viajes/${encodeURIComponent(String(idOrCode))}/`,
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
    const found = mockDb.viajes.find(
      (v) =>
        (Number.isFinite(numericId) && v.id === numericId) ||
        v.codigo.toLowerCase() === raw.toLowerCase(),
    );
    return found ? structuredClone(found) : null;
  },

  async crear(payload: ProgramarViajePayload): Promise<ViajeResumen> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ViajeResumen>("/viajes/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }
    await mockDelay(120);
    const ruta = mockDb.rutas.find((r) => r.id === payload.id_ruta);
    const camion = mockDb.camiones.find((c) => c.id === payload.id_camion);
    const conductor = mockDb.conductores.find(
      (d) => d.id === payload.id_conductor,
    );
    if (!ruta || !camion || !conductor) {
      throw new DataClientError("Ruta, camión o conductor no válidos.", 400);
    }
    if (camion.estado !== "Disponible") {
      throw new DataClientError(
        `El camión ${camion.placa} no está disponible (${camion.estado}).`,
        422,
      );
    }
    if (payload.envio_ids.length === 0) {
      throw new DataClientError(
        "Selecciona al menos un envío para programar el viaje.",
        400,
      );
    }

    const envios = payload.envio_ids
      .map((eid) => mockDb.envios.find((e) => e.id === eid))
      .filter((e): e is EnvioResumen => Boolean(e));

    const hasFcl = envios.some((e) => e.modalidad === "FCL");
    if (hasFcl && envios.length > 1) {
      throw new DataClientError(
        "Un envío FCL requiere camión exclusivo y no puede agruparse con otros envíos.",
        422,
      );
    }
    const cargaTotal = envios.reduce((sum, e) => sum + e.pesoKg, 0);
    if (cargaTotal > camion.capacidadKg) {
      throw new DataClientError(
        `La carga total (${cargaTotal.toLocaleString("en-US")} kg) excede la capacidad del camión (${camion.capacidadKg.toLocaleString("en-US")} kg).`,
        422,
      );
    }

    const nextId =
      mockDb.viajes.reduce((max, v) => Math.max(max, v.id), 0) + 1;
    const codigo = `VJ-${String(nextId).padStart(2, "0")}`;

    const nuevo: ViajeResumen = {
      id: nextId,
      codigo,
      rutaId: ruta.id,
      rutaCodigo: ruta.codigo,
      rutaNombre: ruta.nombre,
      camionId: camion.id,
      camionPlaca: camion.placa,
      capacidadKg: camion.capacidadKg,
      cargaKg: cargaTotal,
      conductorId: conductor.id,
      conductorNombre: conductor.nombre,
      nroCrt: payload.nro_crt.trim(),
      nroMicDta: payload.nro_mic_dta.trim(),
      fechaSalida: payload.fecha_salida,
      modalidad: hasFcl ? "FCL" : "LCL",
      cantidadEnvios: envios.length,
      envioIds: envios.map((e) => e.id),
      estado: "Programado",
    };

    for (const e of envios) {
      e.viajeCodigo = codigo;
    }
    mockDb.viajes.unshift(nuevo);
    return structuredClone(nuevo);
  },

  async editar(
    id: number,
    payload: EditarViajePayload,
  ): Promise<ViajeResumen> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ViajeResumen>(`/viajes/${id}/`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    }
    await mockDelay(110);
    const viaje = mockDb.viajes.find((v) => v.id === id);
    if (!viaje) throw new DataClientError("Viaje no encontrado.", 404);
    if (viaje.estado !== "Programado") {
      throw new DataClientError(
        `Solo se pueden editar viajes en estado Programado (actual: ${viaje.estado}).`,
        409,
      );
    }

    const camion = mockDb.camiones.find((c) => c.id === payload.id_camion);
    const conductor = mockDb.conductores.find(
      (d) => d.id === payload.id_conductor,
    );
    if (!camion || !conductor) {
      throw new DataClientError("Camión o conductor no válidos.", 400);
    }
    if (payload.envio_ids.length === 0) {
      throw new DataClientError(
        "El viaje debe tener al menos un envío asignado.",
        400,
      );
    }

    const envios = payload.envio_ids
      .map((eid) => mockDb.envios.find((e) => e.id === eid))
      .filter((e): e is EnvioResumen => Boolean(e));

    const hasFcl = envios.some((e) => e.modalidad === "FCL");
    if (hasFcl && envios.length > 1) {
      throw new DataClientError(
        "Un envío FCL requiere camión exclusivo (no se puede mezclar con LCL).",
        422,
      );
    }

    const cargaTotal = envios.reduce((sum, e) => sum + e.pesoKg, 0);
    if (cargaTotal > camion.capacidadKg) {
      throw new DataClientError(
        `Exceso de peso vehicular: ${cargaTotal.toLocaleString("en-US")} / ${camion.capacidadKg.toLocaleString("en-US")} kg.`,
        422,
      );
    }

    // Desvincular envíos anteriores y asignar los nuevos
    for (const prevId of viaje.envioIds) {
      const prev = mockDb.envios.find((e) => e.id === prevId);
      if (prev && prev.viajeCodigo === viaje.codigo) prev.viajeCodigo = null;
    }
    for (const e of envios) {
      e.viajeCodigo = viaje.codigo;
    }

    if (payload.id_ruta !== undefined && payload.id_ruta !== viaje.rutaId) {
      const nuevaRuta = mockDb.rutas.find((r) => r.id === payload.id_ruta);
      if (!nuevaRuta) {
        throw new DataClientError("La ruta seleccionada no existe.", 400);
      }
      viaje.rutaId = nuevaRuta.id;
      viaje.rutaCodigo = nuevaRuta.codigo;
      viaje.rutaNombre = nuevaRuta.nombre;
    }

    viaje.camionId = camion.id;
    viaje.camionPlaca = camion.placa;
    viaje.capacidadKg = camion.capacidadKg;
    viaje.cargaKg = cargaTotal;
    viaje.conductorId = conductor.id;
    viaje.conductorNombre = conductor.nombre;
    viaje.nroCrt = payload.nro_crt.trim();
    viaje.nroMicDta = payload.nro_mic_dta.trim();
    viaje.fechaSalida = payload.fecha_salida;
    viaje.modalidad = hasFcl ? "FCL" : "LCL";
    viaje.cantidadEnvios = envios.length;
    viaje.envioIds = envios.map((e) => e.id);

    return structuredClone(viaje);
  },

  async iniciar(id: number): Promise<ViajeResumen> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ViajeResumen>(`/viajes/${id}/iniciar/`, {
        method: "POST",
      });
    }
    await mockDelay(120);
    const viaje = mockDb.viajes.find((v) => v.id === id);
    if (!viaje) throw new DataClientError("Viaje no encontrado.", 404);
    if (viaje.estado !== "Programado") {
      throw new DataClientError(
        "Solo se puede iniciar un viaje en estado Programado.",
        409,
      );
    }
    if (viaje.cargaKg > viaje.capacidadKg) {
      throw new DataClientError(
        "No se puede iniciar: la carga excede la capacidad del camión.",
        422,
      );
    }

    viaje.estado = "En Ruta";
    const camion = mockDb.camiones.find((c) => c.id === viaje.camionId);
    if (camion) camion.estado = "En Ruta";

    const ruta = mockDb.rutas.find((r) => r.id === viaje.rutaId);
    const firstCoord = ruta?.coordenadas[0];
    if (firstCoord) {
      viaje.ultimaPosicion = {
        lng: firstCoord[0],
        lat: firstCoord[1],
        velocidadKmh: 45,
        actualizadoHace: "hace unos segundos",
      };
    }

    const nowIso = new Date().toISOString();
    for (const eid of viaje.envioIds) {
      const envio = mockDb.envios.find((e) => e.id === eid);
      if (envio) envio.estado = "EnTransito";

      const detail = getOrBuildMockDetalle(eid);
      if (detail) {
        detail.estado = "EnTransito";
        detail.viaje = structuredClone(viaje);
        detail.viajeCodigo = viaje.codigo;

        // Libera automáticamente la bahía de origen y registra movimiento Salida a Ruta (diccionario-datos.md §3.17)
        const bahia = mockDb.bahias.find(
          (b) => b.envioCodigo === detail.codigo && b.estado === "Ocupada",
        );
        if (bahia) {
          detail.movimientosAlmacen.push({
            id: Date.now() + eid,
            tipo: "Salida a Ruta",
            recinto: bahia.recinto,
            bahiaCodigo: bahia.codigo,
            pesoBasculaKg: detail.pesoKg,
            bultosRecibidos: detail.bultos,
            precintoIntacto: true,
            fechaHora: nowIso,
            observaciones: `Salida a ruta automática con viaje ${viaje.codigo} (Camión ${viaje.camionPlaca}). Bahía ${bahia.codigo} liberada.`,
          });
          bahia.estado = "Libre";
          bahia.envioId = null;
          bahia.envioCodigo = null;
          bahia.envioEstado = null;
          bahia.clienteNombre = null;
          bahia.resumenCarga = null;
          bahia.motivoCuarentena = null;
        }

        detail.hitos.unshift({
          id: Date.now() + 100 + eid,
          modulo: "Transporte",
          descripcion: `Viaje ${viaje.codigo} iniciado en ruta ${viaje.rutaCodigo} (Camión ${viaje.camionPlaca}, Conductor ${viaje.conductorNombre}).`,
          visibleCliente: true,
          origen: "Automatico",
          autor: mockDb.currentUser.nombre,
          fechaHora: nowIso,
        });
        syncEnvioSummaryFromDetail(detail);
      }
    }

    pushAudit(
      "Viaje",
      viaje.codigo,
      "INICIAR_VIAJE",
      `Viaje ${viaje.codigo} (${viaje.camionPlaca} · ${viaje.rutaCodigo}) iniciado en ruta con ${viaje.cantidadEnvios} envío(s).`,
    );
    return structuredClone(viaje);
  },

  async finalizar(id: number): Promise<ViajeResumen> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ViajeResumen>(`/viajes/${id}/finalizar/`, {
        method: "POST",
      });
    }
    await mockDelay(110);
    const viaje = mockDb.viajes.find((v) => v.id === id);
    if (!viaje) throw new DataClientError("Viaje no encontrado.", 404);
    if (viaje.estado !== "En Ruta") {
      throw new DataClientError(
        "Solo se puede finalizar un viaje en estado En Ruta.",
        409,
      );
    }
    viaje.estado = "Finalizado";
    const camion = mockDb.camiones.find((c) => c.id === viaje.camionId);
    if (camion) camion.estado = "Disponible";
    pushAudit(
      "Viaje",
      viaje.codigo,
      "FINALIZAR_VIAJE",
      `Viaje ${viaje.codigo} finalizado; camión ${viaje.camionPlaca} y conductor ${viaje.conductorNombre} liberados.`,
    );
    return structuredClone(viaje);
  },

  async cancelar(id: number, motivo: string): Promise<ViajeResumen> {
    const clean = motivo.trim();
    if (!clean) {
      throw new DataClientError(
        "Debes ingresar el motivo de cancelación.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<ViajeResumen>(`/viajes/${id}/cancelar/`, {
        method: "POST",
        body: JSON.stringify({ motivo: clean }),
      });
    }
    await mockDelay(110);
    const viaje = mockDb.viajes.find((v) => v.id === id);
    if (!viaje) throw new DataClientError("Viaje no encontrado.", 404);
    if (viaje.estado !== "Programado") {
      throw new DataClientError(
        "Solo se puede cancelar un viaje antes de iniciar ruta (Programado).",
        409,
      );
    }
    for (const eid of viaje.envioIds) {
      const envio = mockDb.envios.find((e) => e.id === eid);
      if (envio && envio.viajeCodigo === viaje.codigo) {
        envio.viajeCodigo = null;
      }
    }
    viaje.estado = "Cancelado";
    viaje.motivoCancelacion = clean;
    viaje.envioIds = [];
    viaje.cantidadEnvios = 0;
    viaje.cargaKg = 0;
    return structuredClone(viaje);
  },
};
