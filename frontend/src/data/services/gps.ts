import { DATA_SOURCE, DataClientError, djangoRequest } from "@data/client";
import {
  mockDb,
  mockDelay,
  getOrBuildMockDetalle,
} from "@data/mockDb";
import type {
  AlertaResumen,
  Geocerca,
  GpsViajeActivo,
  TelemetriaGpsPayload,
  TelemetriaGpsResult,
} from "@data/types";

export const gpsService = {
  async viajesActivos(): Promise<GpsViajeActivo[]> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<GpsViajeActivo[]>("/gps/viajes-activos/");
    }
    await mockDelay(60);
    const geoByCode = new Map(mockDb.geocercas.map((g) => [g.codigo, g]));
    return mockDb.viajes
      .filter((v) => v.estado === "En Ruta")
      .map((v) => {
        const ruta =
          mockDb.rutas.find((r) => r.id === v.rutaId) ?? mockDb.rutas[0];
        const envios = mockDb.envios.filter((e) => v.envioIds.includes(e.id));
        const geocercasCorredor = ruta.nodosCodigos
          .map((code) => geoByCode.get(code))
          .filter((g): g is Geocerca => Boolean(g));
        const alertasAbiertas = mockDb.alertas.filter(
          (a) =>
            !a.resuelta &&
            (a.viajeId === v.id ||
              a.referencia === v.codigo ||
              (a.envioId !== undefined &&
                a.envioId !== null &&
                v.envioIds.includes(a.envioId))),
        );
        return structuredClone({
          viaje: v,
          ruta,
          envios,
          geocercasCorredor,
          alertasAbiertas,
        });
      });
  },

  async enviarTelemetria(
    payload: TelemetriaGpsPayload,
  ): Promise<TelemetriaGpsResult> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<TelemetriaGpsResult>("/gps/telemetria/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }
    await mockDelay(90);

    const viaje = mockDb.viajes.find((v) => v.id === payload.id_viaje);
    if (!viaje) {
      throw new DataClientError("Viaje no encontrado.", 404);
    }
    if (viaje.estado !== "En Ruta") {
      throw new DataClientError(
        `El viaje ${viaje.codigo} está en estado ${viaje.estado}. Inicia el viaje en el módulo de Viajes para simular telemetría GPS.`,
        409,
      );
    }
    if (
      !Number.isFinite(payload.latitud) ||
      !Number.isFinite(payload.longitud) ||
      payload.latitud < -90 ||
      payload.latitud > 90 ||
      payload.longitud < -180 ||
      payload.longitud > 180
    ) {
      throw new DataClientError("Coordenadas GPS fuera de rango válido.", 400);
    }
    if (!Number.isFinite(payload.velocidad_kmh) || payload.velocidad_kmh < 0) {
      throw new DataClientError("La velocidad debe ser mayor o igual a 0 km/h.", 400);
    }

    const ruta =
      mockDb.rutas.find((r) => r.id === viaje.rutaId) ?? mockDb.rutas[0];
    const nowIso = new Date().toISOString();

    const haversineKm = (
      lat1: number,
      lng1: number,
      lat2: number,
      lng2: number,
    ): number => {
      const toRad = (deg: number) => (deg * Math.PI) / 180;
      const dLat = toRad(lat2 - lat1);
      const dLng = toRad(lng2 - lng1);
      const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) *
          Math.cos(toRad(lat2)) *
          Math.sin(dLng / 2) ** 2;
      return 2 * 6371 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
    };

    // 1. Detectar geocerca por radio (Haversine contra todas las geocercas)
    let geocercaDetectada: Geocerca | null = null;
    let bestMatchDistM = Number.POSITIVE_INFINITY;
    let nearestGeo: Geocerca | null = null;
    let nearestDistM = Number.POSITIVE_INFINITY;

    for (const geo of mockDb.geocercas) {
      const distM =
        haversineKm(payload.latitud, payload.longitud, geo.lat, geo.lng) *
        1000;
      if (distM < nearestDistM) {
        nearestDistM = distM;
        nearestGeo = geo;
      }
      if (distM <= geo.radioMetros && distM < bestMatchDistM) {
        bestMatchDistM = distM;
        geocercaDetectada = geo;
      }
    }

    // 2. Proyección sobre polilínea del corredor: progreso %, distancia restante y desvío
    const coords = ruta.coordenadas;
    let progresoPct = 0;
    let desvioKm = 0;
    if (coords.length >= 2) {
      const segLens: number[] = [];
      let totalLen = 0;
      for (let i = 0; i < coords.length - 1; i += 1) {
        const d = haversineKm(
          coords[i][1],
          coords[i][0],
          coords[i + 1][1],
          coords[i + 1][0],
        );
        segLens.push(d);
        totalLen += d;
      }

      let bestDist = Number.POSITIVE_INFINITY;
      let bestAlong = 0;
      let accum = 0;

      for (let i = 0; i < coords.length - 1; i += 1) {
        const [ax, ay] = coords[i];
        const [bx, by] = coords[i + 1];
        const dx = bx - ax;
        const dy = by - ay;
        const lenSq = dx * dx + dy * dy;
        const t =
          lenSq > 0
            ? Math.max(
                0,
                Math.min(
                  1,
                  ((payload.longitud - ax) * dx +
                    (payload.latitud - ay) * dy) /
                    lenSq,
                ),
              )
            : 0;
        const projLng = ax + t * dx;
        const projLat = ay + t * dy;
        const dKm = haversineKm(
          payload.latitud,
          payload.longitud,
          projLat,
          projLng,
        );
        if (dKm < bestDist) {
          bestDist = dKm;
          bestAlong = accum + t * segLens[i];
        }
        accum += segLens[i];
      }

      desvioKm = Math.round(bestDist * 10) / 10;
      progresoPct =
        totalLen > 0
          ? Math.max(0, Math.min(100, Math.round((bestAlong / totalLen) * 100)))
          : 0;
    }

    const distanciaRestanteKm = Math.max(
      0,
      Math.round(ruta.distanciaKm * (1 - progresoPct / 100) * 10) / 10,
    );
    const etaHoras =
      payload.velocidad_kmh > 0
        ? Math.round((distanciaRestanteKm / payload.velocidad_kmh) * 10) / 10
        : null;

    // 3. Evaluar transición de geocerca (ENTRADA / SALIDA / PERMANENCIA)
    const prevGeoName = viaje.ultimaPosicion?.geocercaActual ?? null;
    const nextGeoName = geocercaDetectada?.nombre ?? null;
    let eventoGeocerca: TelemetriaGpsResult["eventoGeocerca"] = "NINGUNO";
    if (nextGeoName && nextGeoName !== prevGeoName) {
      eventoGeocerca = "ENTRADA";
    } else if (!nextGeoName && prevGeoName) {
      eventoGeocerca = "SALIDA";
    } else if (nextGeoName && nextGeoName === prevGeoName) {
      eventoGeocerca = "PERMANENCIA";
    }

    viaje.ultimaPosicion = {
      lat: Number(payload.latitud.toFixed(5)),
      lng: Number(payload.longitud.toFixed(5)),
      velocidadKmh: Math.round(payload.velocidad_kmh),
      actualizadoHace: "Ahora mismo",
      geocercaActual: nextGeoName ?? undefined,
    };

    const enviosViaje = mockDb.envios.filter((e) =>
      viaje.envioIds.includes(e.id),
    );
    const hitosGenerados: string[] = [];
    const alertasGeneradas: AlertaResumen[] = [];

    const pushHitoToEnvios = (
      modulo: "GPS" | "Aduanas",
      descripcion: string,
      visibleCliente = true,
    ) => {
      hitosGenerados.push(`[${modulo}] ${descripcion}`);
      for (const env of enviosViaje) {
        const detail = getOrBuildMockDetalle(env.id);
        if (!detail) continue;
        detail.hitos.unshift({
          id: Date.now() + env.id + Math.floor(Math.random() * 1000),
          modulo,
          descripcion,
          visibleCliente,
          origen: "Automatico",
          autor: "Motor GPS / Geocercas",
          fechaHora: nowIso,
        });
      }
    };

    const createAlertIfMissing = (
      tipo: AlertaResumen["tipo"],
      severidad: AlertaResumen["severidad"],
      titulo: string,
      detalle: string,
    ) => {
      const exists = mockDb.alertas.some(
        (a) =>
          !a.resuelta &&
          a.tipo === tipo &&
          (a.viajeId === viaje.id || a.referencia === viaje.codigo),
      );
      if (exists) return;
      const nextId =
        mockDb.alertas.reduce((max, a) => Math.max(max, a.id), 500) + 1;
      const alerta: AlertaResumen = {
        id: nextId,
        tipo,
        severidad,
        titulo,
        detalle,
        referencia: viaje.codigo,
        viajeId: viaje.id,
        envioId: enviosViaje[0]?.id ?? null,
        rutaCodigo: ruta.codigo,
        tiempoRelativo: "Ahora mismo",
        fechaHora: nowIso,
        lat: payload.latitud,
        lng: payload.longitud,
        resuelta: false,
      };
      mockDb.alertas.unshift(alerta);
      alertasGeneradas.push(alerta);
    };

    if (eventoGeocerca === "ENTRADA" && geocercaDetectada) {
      pushHitoToEnvios(
        "GPS",
        `Ingreso automático a geocerca ${geocercaDetectada.codigo} (${geocercaDetectada.nombre} · ${geocercaDetectada.tipo}).`,
      );
    } else if (eventoGeocerca === "SALIDA" && prevGeoName) {
      pushHitoToEnvios(
        "GPS",
        `Salida automática de geocerca ${prevGeoName}. Unidad en tránsito a ${Math.round(payload.velocidad_kmh)} km/h.`,
      );
    }

    // 4. Reconocimiento automático de geocercas de Aduana / Frontera
    const esGeocercaAduana = Boolean(
      geocercaDetectada &&
        (geocercaDetectada.tipo === "Frontera" ||
          geocercaDetectada.codigo.startsWith("ADU-") ||
          geocercaDetectada.nombre.toLowerCase().includes("aduana")),
    );

    let aduanaActivada: string | null = null;

    if (esGeocercaAduana && geocercaDetectada) {
      const canalElegido = payload.canal_aduana_simulado;
      const esRecintoInterior =
        geocercaDetectada.codigo.startsWith("ADU-") ||
        geocercaDetectada.tipo !== "Frontera";

      for (const env of enviosViaje) {
        if (env.estado === "EntregadoPOD" || env.estado === "Cancelado") {
          continue;
        }
        const detail = getOrBuildMockDetalle(env.id);
        if (!detail) continue;

        const nextCanal =
          canalElegido ?? detail.tramiteAduanero?.canal ?? "Pendiente";
        let nextTramiteEstado:
          | "En Transito Aduanero"
          | "En Recinto"
          | "Observado"
          | "Liberado / Levante" = esRecintoInterior
          ? "En Recinto"
          : "En Transito Aduanero";
        let nextEnvioEstado = env.estado;

        if (canalElegido === "Verde") {
          nextTramiteEstado = "Liberado / Levante";
          nextEnvioEstado = "LiberadoAduana";
        } else if (canalElegido === "Amarillo" || canalElegido === "Rojo") {
          nextTramiteEstado = "Observado";
          nextEnvioEstado = "RetenidoAduana";
        } else if (
          env.estado === "EnTransito" ||
          env.estado === "VerificadoOrigen" ||
          env.estado === "Registrado"
        ) {
          nextEnvioEstado = "EnAduana";
        }

        env.estado = nextEnvioEstado;
        env.canalAduana = nextCanal;
        detail.estado = nextEnvioEstado;
        detail.canalAduana = nextCanal;

        detail.tramiteAduanero = {
          aduana: geocercaDetectada.nombre,
          tipoDocumento:
            detail.tramiteAduanero?.tipoDocumento ??
            (env.tipoOperacion === "Exportacion" ? "DEX" : "DIM"),
          nroDocumento:
            detail.tramiteAduanero?.nroDocumento ||
            `${env.tipoOperacion === "Exportacion" ? "DEX" : "DIM"}-2026-${String(env.id).padStart(4, "0")}`,
          canal: nextCanal,
          estado: nextTramiteEstado,
          fechaIngreso: detail.tramiteAduanero?.fechaIngreso ?? nowIso,
          horasEnTramite: detail.tramiteAduanero?.horasEnTramite ?? 1,
          archivoNombre:
            canalElegido === "Verde"
              ? detail.tramiteAduanero?.archivoNombre ||
                `levante_${env.codigo.toLowerCase()}.pdf`
              : (detail.tramiteAduanero?.archivoNombre ?? null),
        };
      }

      if (canalElegido) {
        aduanaActivada = `${geocercaDetectada.nombre}: canal ${canalElegido} asignado (${canalElegido === "Verde" ? "LiberadoAduana" : canalElegido === "Pendiente" ? "EnAduana" : "RetenidoAduana"})`;
        pushHitoToEnvios(
          "Aduanas",
          `Geocerca aduanera ${geocercaDetectada.codigo}: estado actualizado con canal ${canalElegido}.`,
        );
      } else if (eventoGeocerca === "ENTRADA") {
        aduanaActivada = `${geocercaDetectada.nombre}: ingreso aduanero detectado (EnAduana)`;
        pushHitoToEnvios(
          "Aduanas",
          `Control aduanero activado por geocerca ${geocercaDetectada.codigo} (${esRecintoInterior ? "En Recinto" : "En Tránsito Aduanero"}).`,
        );
      }

      if (payload.simular_demora_aduana || canalElegido === "Rojo") {
        createAlertIfMissing(
          "DemoraAduana",
          canalElegido === "Rojo" ? "Alta" : "Media",
          `Demora aduanera en ${geocercaDetectada.nombre}`,
          `Unidad ${viaje.camionPlaca} (${viaje.codigo}) con retención en ${geocercaDetectada.codigo}.`,
        );
      }
    }

    // 5. Reconocimiento de arribo a almacén destino
    const lastCode = ruta.nodosCodigos[ruta.nodosCodigos.length - 1];
    if (
      eventoGeocerca === "ENTRADA" &&
      geocercaDetectada &&
      geocercaDetectada.tipo === "Almacen" &&
      geocercaDetectada.codigo === lastCode
    ) {
      pushHitoToEnvios(
        "GPS",
        `Arribo al recinto destino ${geocercaDetectada.nombre}. Carga lista para recepción en Almacén CFS.`,
      );
    }

    // 6. Alertas automáticas por detención prolongada y desvío o bloqueo vial
    if (
      payload.velocidad_kmh === 0 &&
      (payload.duracion_detencion_min ?? 0) >= 30
    ) {
      const mins = Math.round(payload.duracion_detencion_min ?? 45);
      createAlertIfMissing(
        "DetencionProlongada",
        "Alta",
        `Detención prolongada (${mins} min) · ${viaje.codigo}`,
        `Camión ${viaje.camionPlaca} detenido a 0 km/h en (${payload.latitud.toFixed(4)}, ${payload.longitud.toFixed(4)}).`,
      );
      pushHitoToEnvios(
        "GPS",
        `Alerta automática: unidad detenida ${mins} min fuera de programación.`,
      );
    }

    if (payload.simular_bloqueo_vial || desvioKm >= 15) {
      createAlertIfMissing(
        "BloqueoVial",
        "Alta",
        payload.simular_bloqueo_vial
          ? `Bloqueo vial reportado en corredor ${ruta.codigo}`
          : `Desvío de ruta (${desvioKm} km) · ${viaje.codigo}`,
        `Unidad ${viaje.camionPlaca} a ${desvioKm} km del corredor autorizado (${payload.latitud.toFixed(4)}, ${payload.longitud.toFixed(4)}).`,
      );
      pushHitoToEnvios(
        "GPS",
        payload.simular_bloqueo_vial
          ? `Alerta automática: bloqueo vial detectado en ruta ${ruta.codigo}.`
          : `Alerta automática: desvío de ${desvioKm} km respecto al corredor ${ruta.codigo}.`,
      );
    }

    const alertasAbiertas = mockDb.alertas.filter(
      (a) =>
        !a.resuelta &&
        (a.viajeId === viaje.id ||
          a.referencia === viaje.codigo ||
          (a.envioId !== undefined &&
            a.envioId !== null &&
            viaje.envioIds.includes(a.envioId))),
    );

    return structuredClone({
      timestamp: nowIso,
      viaje,
      envios: enviosViaje,
      alertasAbiertas,
      latitud: payload.latitud,
      longitud: payload.longitud,
      velocidadKmh: Math.round(payload.velocidad_kmh),
      geocercaDetectada,
      distanciaGeocercaMasCercanaM: Number.isFinite(nearestDistM)
        ? Math.round(nearestDistM)
        : null,
      geocercaMasCercana: nearestGeo?.nombre ?? null,
      eventoGeocerca,
      esGeocercaAduana,
      aduanaActivada,
      alertasGeneradas,
      hitosGenerados,
      progresoPct,
      distanciaRestanteKm,
      etaHoras,
      desvioKm,
    });
  },
};
