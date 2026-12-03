import { DATA_SOURCE, DataClientError, djangoRequest } from "@data/client";
import {
  mockDb,
  mockDelay,
  pushAudit,
  buildCoordsFromNodeCodes,
  buildWaypointsFromNodeCodes,
  hydrateConductorAvailability,
} from "@data/mockDb";
import type {
  CambiarEstadoClientePayload,
  CamionResumen,
  ClienteResumen,
  ConductorResumen,
  FiltroAuditoriaParams,
  Geocerca,
  GuardarCamionPayload,
  GuardarClientePayload,
  GuardarConductorPayload,
  GuardarGeocercaPayload,
  GuardarRutaPayload,
  GuardarUsuarioPayload,
  RegistroAuditoria,
  ResetPasswordPayload,
  Ruta,
  UsuarioResumen,
} from "@data/types";

export const catalogosService = {
  async clientes(q?: string): Promise<ClienteResumen[]> {
    if (DATA_SOURCE === "django") {
      const query = q ? `?q=${encodeURIComponent(q)}` : "";
      const res = await djangoRequest<{ clientes: ClienteResumen[] }>(
        `/catalogos/clientes/${query}`,
      );
      return res.clientes;
    }
    await mockDelay(40);
    const term = (q ?? "").trim().toLowerCase();
    const rows = term
      ? mockDb.clientes.filter(
          (c) =>
            c.razonSocial.toLowerCase().includes(term) ||
            c.nitRut.toLowerCase().includes(term),
        )
      : mockDb.clientes;
    return structuredClone(rows);
  },

  async getClienteById(id: number): Promise<ClienteResumen | null> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ClienteResumen>(`/clientes/${id}/`);
    }
    await mockDelay(30);
    const found = mockDb.clientes.find((c) => c.id === id);
    return found ? structuredClone(found) : null;
  },

  async crearCliente(payload: GuardarClientePayload): Promise<ClienteResumen> {
    const razon = payload.razon_social.trim();
    const nit = payload.nit_rut.trim();
    if (!razon || !nit) {
      throw new DataClientError(
        "Razón social y NIT/RUT son obligatorios.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<ClienteResumen>("/clientes/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }
    await mockDelay(100);
    if (
      mockDb.clientes.some(
        (c) => c.nitRut.toLowerCase() === nit.toLowerCase(),
      )
    ) {
      throw new DataClientError(
        `Ya existe un cliente registrado con NIT/RUT ${nit}.`,
        409,
      );
    }
    const nextId =
      mockDb.clientes.reduce((max, c) => Math.max(max, c.id), 100) + 1;
    const created: ClienteResumen = {
      id: nextId,
      razonSocial: razon,
      nitRut: nit,
      telefono: payload.telefono.trim(),
      correoContacto: payload.correo_contacto.trim().toLowerCase(),
      direccion: payload.direccion.trim(),
      estado: "Activo",
    };
    mockDb.clientes.unshift(created);
    pushAudit(
      "Cliente",
      `CLI-${created.id}`,
      "CREAR_CLIENTE",
      `Cliente ${created.razonSocial} (NIT ${created.nitRut}) registrado.`,
    );
    return structuredClone(created);
  },

  async actualizarCliente(
    id: number,
    payload: GuardarClientePayload,
  ): Promise<ClienteResumen> {
    const razon = payload.razon_social.trim();
    const nit = payload.nit_rut.trim();
    if (!razon || !nit) {
      throw new DataClientError(
        "Razón social y NIT/RUT son obligatorios.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<ClienteResumen>(`/clientes/${id}/`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    }
    await mockDelay(100);
    const target = mockDb.clientes.find((c) => c.id === id);
    if (!target) throw new DataClientError("Cliente no encontrado.", 404);
    if (
      mockDb.clientes.some(
        (c) => c.id !== id && c.nitRut.toLowerCase() === nit.toLowerCase(),
      )
    ) {
      throw new DataClientError(
        `Otro cliente ya utiliza el NIT/RUT ${nit}.`,
        409,
      );
    }
    target.razonSocial = razon;
    target.nitRut = nit;
    target.telefono = payload.telefono.trim();
    target.correoContacto = payload.correo_contacto.trim().toLowerCase();
    target.direccion = payload.direccion.trim();
    pushAudit(
      "Cliente",
      `CLI-${target.id}`,
      "ACTUALIZAR_CLIENTE",
      `Datos comerciales de ${target.razonSocial} actualizados.`,
    );
    return structuredClone(target);
  },

  async cambiarEstadoCliente(
    id: number,
    payload: CambiarEstadoClientePayload,
  ): Promise<ClienteResumen> {
    const motivo = payload.motivo.trim();
    if (!motivo) {
      throw new DataClientError(
        "Debes ingresar el motivo del cambio de estado.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<ClienteResumen>(`/clientes/${id}/estado/`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    }
    await mockDelay(100);
    const target = mockDb.clientes.find((c) => c.id === id);
    if (!target) throw new DataClientError("Cliente no encontrado.", 404);
    const prev = target.estado;
    target.estado = payload.estado;
    for (const sol of mockDb.solicitudes) {
      if (sol.clienteId === id) {
        sol.clienteEstado = payload.estado;
      }
    }
    const actionMap = {
      Activo: "ACTIVAR_CLIENTE",
      Pausado: "PAUSAR_CLIENTE",
      Baja: "BAJA_CLIENTE",
    } as const;
    pushAudit(
      "Cliente",
      `CLI-${target.id}`,
      actionMap[payload.estado],
      `Estado de ${target.razonSocial} cambiado de ${prev} a ${payload.estado}.`,
      motivo,
    );
    return structuredClone(target);
  },

  async eliminarCliente(id: number): Promise<{ ok: boolean }> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<{ ok: boolean }>(`/clientes/${id}/`, {
        method: "DELETE",
      });
    }
    await mockDelay(100);
    const target = mockDb.clientes.find((c) => c.id === id);
    if (!target) throw new DataClientError("Cliente no encontrado.", 404);
    const hasHistory =
      mockDb.envios.some((e) => e.clienteNombre === target.razonSocial) ||
      mockDb.solicitudes.some((s) => s.clienteId === id);
    if (hasHistory) {
      throw new DataClientError(
        "No se puede eliminar un cliente con solicitudes o envíos históricos. Utiliza 'Dar de baja'.",
        409,
      );
    }
    mockDb.clientes = mockDb.clientes.filter((c) => c.id !== id);
    pushAudit(
      "Cliente",
      `CLI-${id}`,
      "ELIMINAR_CLIENTE",
      `Cliente ${target.razonSocial} eliminado del catálogo.`,
    );
    return { ok: true };
  },

  async camiones(): Promise<CamionResumen[]> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<CamionResumen[]>("/camiones/");
    }
    await mockDelay(40);
    return structuredClone(mockDb.camiones);
  },

  async getCamionById(id: number): Promise<CamionResumen | null> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<CamionResumen>(`/camiones/${id}/`);
    }
    await mockDelay(30);
    const found = mockDb.camiones.find((c) => c.id === id);
    return found ? structuredClone(found) : null;
  },

  async crearCamion(payload: GuardarCamionPayload): Promise<CamionResumen> {
    const placa = payload.placa.trim().toUpperCase();
    const tipoUnidad = payload.tipo_unidad.trim();
    if (!placa || !tipoUnidad || !(payload.capacidad_kg > 0)) {
      throw new DataClientError(
        "Placa, tipo de unidad y capacidad mayor a 0 son obligatorios.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<CamionResumen>("/camiones/", {
        method: "POST",
        body: JSON.stringify({ ...payload, placa, tipo_unidad: tipoUnidad }),
      });
    }
    await mockDelay(100);
    if (
      mockDb.camiones.some(
        (c) => c.placa.toUpperCase() === placa,
      )
    ) {
      throw new DataClientError(
        `Ya existe un camión registrado con la placa ${placa}.`,
        409,
      );
    }
    const nextId =
      mockDb.camiones.reduce((max, c) => Math.max(max, c.id), 0) + 1;
    const created: CamionResumen = {
      id: nextId,
      placa,
      tipoUnidad,
      capacidadKg: Math.round(payload.capacidad_kg),
      estado: payload.estado,
    };
    mockDb.camiones.unshift(created);
    pushAudit(
      "Camion",
      created.placa,
      "CREAR_CAMION",
      `Unidad ${created.placa} (${created.tipoUnidad}, ${created.capacidadKg} kg) incorporada a flota.`,
    );
    return structuredClone(created);
  },

  async actualizarCamion(
    id: number,
    payload: GuardarCamionPayload,
  ): Promise<CamionResumen> {
    const placa = payload.placa.trim().toUpperCase();
    const tipoUnidad = payload.tipo_unidad.trim();
    if (!placa || !tipoUnidad || !(payload.capacidad_kg > 0)) {
      throw new DataClientError(
        "Placa, tipo de unidad y capacidad mayor a 0 son obligatorios.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<CamionResumen>(`/camiones/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({ ...payload, placa, tipo_unidad: tipoUnidad }),
      });
    }
    await mockDelay(100);
    const target = mockDb.camiones.find((c) => c.id === id);
    if (!target) throw new DataClientError("Camión no encontrado.", 404);
    if (target.estado === "En Ruta") {
      throw new DataClientError(
        "No se puede modificar un camión mientras se encuentra En Ruta. Sus datos están en solo lectura hasta finalizar el viaje.",
        409,
      );
    }
    if (
      mockDb.camiones.some(
        (c) => c.id !== id && c.placa.toUpperCase() === placa,
      )
    ) {
      throw new DataClientError(
        `Otra unidad ya tiene la placa ${placa}.`,
        409,
      );
    }
    target.placa = placa;
    target.tipoUnidad = tipoUnidad;
    target.capacidadKg = Math.round(payload.capacidad_kg);
    target.estado = payload.estado;
    pushAudit(
      "Camion",
      target.placa,
      "ACTUALIZAR_CAMION",
      `Unidad ${target.placa} actualizada (${target.tipoUnidad}, ${target.capacidadKg} kg, ${target.estado}).`,
    );
    return structuredClone(target);
  },

  async eliminarCamion(id: number): Promise<{ ok: boolean }> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<{ ok: boolean }>(`/camiones/${id}/`, {
        method: "DELETE",
      });
    }
    await mockDelay(100);
    const target = mockDb.camiones.find((c) => c.id === id);
    if (!target) throw new DataClientError("Camión no encontrado.", 404);
    if (target.estado === "En Ruta") {
      throw new DataClientError(
        "No se puede eliminar un camión que se encuentra En Ruta.",
        409,
      );
    }
    const usedInTrip = mockDb.viajes.some(
      (v) => v.camionId === id && v.estado !== "Cancelado",
    );
    if (usedInTrip) {
      throw new DataClientError(
        "No se puede eliminar: la unidad tiene viajes asociados en historial.",
        409,
      );
    }
    mockDb.camiones = mockDb.camiones.filter((c) => c.id !== id);
    pushAudit(
      "Camion",
      target.placa,
      "ELIMINAR_CAMION",
      `Unidad ${target.placa} (${target.tipoUnidad}) eliminada de la flota.`,
    );
    return { ok: true };
  },

  async conductores(): Promise<ConductorResumen[]> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ConductorResumen[]>("/conductores/");
    }
    await mockDelay(40);
    return structuredClone(
      mockDb.conductores.map(hydrateConductorAvailability),
    );
  },

  async getConductorById(id: number): Promise<ConductorResumen | null> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<ConductorResumen>(`/conductores/${id}/`);
    }
    await mockDelay(30);
    const found = mockDb.conductores.find((c) => c.id === id);
    return found ? structuredClone(hydrateConductorAvailability(found)) : null;
  },

  async crearConductor(
    payload: GuardarConductorPayload,
  ): Promise<ConductorResumen> {
    const nombre = payload.nombre.trim();
    const licencia = payload.licencia.trim();
    if (!nombre || !licencia) {
      throw new DataClientError(
        "Nombre completo y licencia son obligatorios.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<ConductorResumen>("/conductores/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }
    await mockDelay(100);
    if (
      mockDb.conductores.some(
        (c) => c.licencia.toLowerCase() === licencia.toLowerCase(),
      )
    ) {
      throw new DataClientError(
        `Ya existe un conductor con licencia ${licencia}.`,
        409,
      );
    }
    const nextId =
      mockDb.conductores.reduce((max, c) => Math.max(max, c.id), 0) + 1;
    const created: ConductorResumen = {
      id: nextId,
      nombre,
      licencia,
      telefono: payload.telefono.trim(),
      disponible: true,
      enRuta: false,
      tipoVinculacion: payload.tipo_vinculacion,
    };
    mockDb.conductores.unshift(created);
    pushAudit(
      "Conductor",
      `COND-${created.id}`,
      "CREAR_CONDUCTOR",
      `Conductor ${created.nombre} (${created.licencia}) registrado.`,
    );
    return structuredClone(hydrateConductorAvailability(created));
  },

  async actualizarConductor(
    id: number,
    payload: GuardarConductorPayload,
  ): Promise<ConductorResumen> {
    const nombre = payload.nombre.trim();
    const licencia = payload.licencia.trim();
    if (!nombre || !licencia) {
      throw new DataClientError(
        "Nombre completo y licencia son obligatorios.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<ConductorResumen>(`/conductores/${id}/`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    }
    await mockDelay(100);
    const target = mockDb.conductores.find((c) => c.id === id);
    if (!target) throw new DataClientError("Conductor no encontrado.", 404);
    const hydrated = hydrateConductorAvailability(target);
    if (hydrated.enRuta) {
      throw new DataClientError(
        "No se puede modificar un conductor mientras se encuentra asignado a un viaje En Ruta.",
        409,
      );
    }
    if (
      mockDb.conductores.some(
        (c) =>
          c.id !== id && c.licencia.toLowerCase() === licencia.toLowerCase(),
      )
    ) {
      throw new DataClientError(
        `Otro conductor ya tiene registrada la licencia ${licencia}.`,
        409,
      );
    }
    target.nombre = nombre;
    target.licencia = licencia;
    target.telefono = payload.telefono.trim();
    target.tipoVinculacion = payload.tipo_vinculacion;
    pushAudit(
      "Conductor",
      `COND-${target.id}`,
      "ACTUALIZAR_CONDUCTOR",
      `Ficha de conductor ${target.nombre} (${target.licencia}) actualizada.`,
    );
    return structuredClone(hydrateConductorAvailability(target));
  },

  async eliminarConductor(id: number): Promise<{ ok: boolean }> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<{ ok: boolean }>(`/conductores/${id}/`, {
        method: "DELETE",
      });
    }
    await mockDelay(100);
    const target = mockDb.conductores.find((c) => c.id === id);
    if (!target) throw new DataClientError("Conductor no encontrado.", 404);
    const activeTrip = mockDb.viajes.find(
      (v) =>
        v.conductorId === id &&
        (v.estado === "En Ruta" || v.estado === "Programado"),
    );
    if (activeTrip) {
      throw new DataClientError(
        `No se puede eliminar: el conductor está asignado al viaje ${activeTrip.codigo}.`,
        409,
      );
    }
    mockDb.conductores = mockDb.conductores.filter((c) => c.id !== id);
    pushAudit(
      "Conductor",
      `COND-${id}`,
      "ELIMINAR_CONDUCTOR",
      `Conductor ${target.nombre} eliminado del catálogo.`,
    );
    return { ok: true };
  },

  async getRutaById(id: number): Promise<Ruta | null> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<Ruta>(`/rutas/${id}/`);
    }
    await mockDelay(30);
    const found = mockDb.rutas.find((r) => r.id === id);
    return found ? structuredClone(found) : null;
  },

  async crearRuta(payload: GuardarRutaPayload): Promise<Ruta> {
    const codigo = payload.codigo.trim().toUpperCase();
    const nombre = payload.nombre.trim();
    const origen = payload.origen.trim();
    const destino = payload.destino.trim();
    if (!codigo || !nombre || !origen || !destino) {
      throw new DataClientError(
        "Código, nombre, origen y destino son obligatorios.",
        400,
      );
    }
    if (payload.nodos_codigos.length < 2) {
      throw new DataClientError(
        "Selecciona al menos 2 nodos geocerca (origen y destino) para trazar la ruta.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      const waypoints_json =
        payload.waypoints_json ??
        buildWaypointsFromNodeCodes(payload.nodos_codigos);
      return djangoRequest<Ruta>("/rutas/", {
        method: "POST",
        body: JSON.stringify({ ...payload, codigo, waypoints_json }),
      });
    }
    await mockDelay(100);
    if (mockDb.rutas.some((r) => r.codigo.toUpperCase() === codigo)) {
      throw new DataClientError(
        `Ya existe un corredor con el código ${codigo}.`,
        409,
      );
    }
    const nextId =
      mockDb.rutas.reduce((max, r) => Math.max(max, r.id), 0) + 1;
    const created: Ruta = {
      id: nextId,
      codigo,
      nombre,
      origen,
      destino,
      distanciaKm: Math.max(1, Number(payload.distancia_km)),
      tarifaBaseUsd: Math.max(0, Number(payload.tarifa_base_usd)),
      nodosCodigos: [...payload.nodos_codigos],
      coordenadas: buildCoordsFromNodeCodes(payload.nodos_codigos),
      waypointsJson: buildWaypointsFromNodeCodes(payload.nodos_codigos),
    };
    mockDb.rutas.unshift(created);
    pushAudit(
      "Ruta",
      created.codigo,
      "CREAR_RUTA",
      `Corredor ${created.codigo} (${created.origen} -> ${created.destino}) creado.`,
    );
    return structuredClone(created);
  },

  async actualizarRuta(
    id: number,
    payload: GuardarRutaPayload,
  ): Promise<Ruta> {
    const codigo = payload.codigo.trim().toUpperCase();
    const nombre = payload.nombre.trim();
    const origen = payload.origen.trim();
    const destino = payload.destino.trim();
    if (!codigo || !nombre || !origen || !destino) {
      throw new DataClientError(
        "Código, nombre, origen y destino son obligatorios.",
        400,
      );
    }
    if (payload.nodos_codigos.length < 2) {
      throw new DataClientError(
        "La ruta debe incluir al menos 2 nodos geocerca.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      const waypoints_json =
        payload.waypoints_json ??
        buildWaypointsFromNodeCodes(payload.nodos_codigos);
      return djangoRequest<Ruta>(`/rutas/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({ ...payload, codigo, waypoints_json }),
      });
    }
    await mockDelay(100);
    const target = mockDb.rutas.find((r) => r.id === id);
    if (!target) throw new DataClientError("Ruta no encontrada.", 404);
    if (
      mockDb.rutas.some(
        (r) => r.id !== id && r.codigo.toUpperCase() === codigo,
      )
    ) {
      throw new DataClientError(
        `Otro corredor ya usa el código ${codigo}.`,
        409,
      );
    }
    target.codigo = codigo;
    target.nombre = nombre;
    target.origen = origen;
    target.destino = destino;
    target.distanciaKm = Math.max(1, Number(payload.distancia_km));
    target.tarifaBaseUsd = Math.max(0, Number(payload.tarifa_base_usd));
    target.nodosCodigos = [...payload.nodos_codigos];
    target.coordenadas = buildCoordsFromNodeCodes(payload.nodos_codigos);
    target.waypointsJson = buildWaypointsFromNodeCodes(payload.nodos_codigos);
    pushAudit(
      "Ruta",
      target.codigo,
      "ACTUALIZAR_RUTA",
      `Corredor ${target.codigo} actualizado (tarifa base USD ${target.tarifaBaseUsd}, ${target.distanciaKm} km).`,
    );
    return structuredClone(target);
  },

  async eliminarRuta(id: number): Promise<{ ok: boolean }> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<{ ok: boolean }>(`/rutas/${id}/`, {
        method: "DELETE",
      });
    }
    await mockDelay(100);
    const target = mockDb.rutas.find((r) => r.id === id);
    if (!target) throw new DataClientError("Ruta no encontrada.", 404);
    const inUse =
      mockDb.viajes.some((v) => v.rutaId === id) ||
      mockDb.envios.some((e) => e.rutaCodigo === target.codigo);
    if (inUse) {
      throw new DataClientError(
        "No se puede eliminar la ruta porque está vinculada a envíos o viajes.",
        409,
      );
    }
    mockDb.rutas = mockDb.rutas.filter((r) => r.id !== id);
    pushAudit(
      "Ruta",
      target.codigo,
      "ELIMINAR_RUTA",
      `Corredor ${target.codigo} (${target.nombre}) eliminado.`,
    );
    return { ok: true };
  },

  async getGeocercaById(id: number): Promise<Geocerca | null> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<Geocerca>(`/geocercas/${id}/`);
    }
    await mockDelay(30);
    const found = mockDb.geocercas.find((g) => g.id === id);
    return found ? structuredClone(found) : null;
  },

  async crearGeocerca(payload: GuardarGeocercaPayload): Promise<Geocerca> {
    const codigo = payload.codigo.trim().toUpperCase();
    const nombre = payload.nombre.trim();
    if (!codigo || !nombre || !(payload.radio_metros >= 100)) {
      throw new DataClientError(
        "Código, nombre y radio mínimo de 100 metros son obligatorios.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<Geocerca>("/geocercas/", {
        method: "POST",
        body: JSON.stringify({ ...payload, codigo }),
      });
    }
    await mockDelay(100);
    if (mockDb.geocercas.some((g) => g.codigo.toUpperCase() === codigo)) {
      throw new DataClientError(
        `Ya existe una geocerca con el código ${codigo}.`,
        409,
      );
    }
    const nextId =
      mockDb.geocercas.reduce((max, g) => Math.max(max, g.id), 0) + 1;
    const created: Geocerca = {
      id: nextId,
      codigo,
      nombre,
      tipo: payload.tipo,
      ciudadPais: payload.ciudad_pais.trim(),
      categoriaDoc: payload.categoria_doc.trim(),
      lat: Number(payload.lat),
      lng: Number(payload.lng),
      radioMetros: Math.round(payload.radio_metros),
    };
    mockDb.geocercas.unshift(created);
    pushAudit(
      "Geocerca",
      created.codigo,
      "CREAR_GEOCERCA",
      `Geocerca ${created.codigo} (${created.nombre}, ${created.radioMetros} m) creada.`,
    );
    return structuredClone(created);
  },

  async actualizarGeocerca(
    id: number,
    payload: GuardarGeocercaPayload,
  ): Promise<Geocerca> {
    const codigo = payload.codigo.trim().toUpperCase();
    const nombre = payload.nombre.trim();
    if (!codigo || !nombre || !(payload.radio_metros >= 100)) {
      throw new DataClientError(
        "Código, nombre y radio mínimo de 100 metros son obligatorios.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<Geocerca>(`/geocercas/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({ ...payload, codigo }),
      });
    }
    await mockDelay(100);
    const target = mockDb.geocercas.find((g) => g.id === id);
    if (!target) throw new DataClientError("Geocerca no encontrada.", 404);
    if (
      mockDb.geocercas.some(
        (g) => g.id !== id && g.codigo.toUpperCase() === codigo,
      )
    ) {
      throw new DataClientError(
        `Otra geocerca ya utiliza el código ${codigo}.`,
        409,
      );
    }
    const prevCode = target.codigo;
    target.codigo = codigo;
    target.nombre = nombre;
    target.tipo = payload.tipo;
    target.ciudadPais = payload.ciudad_pais.trim();
    target.categoriaDoc = payload.categoria_doc.trim();
    target.lat = Number(payload.lat);
    target.lng = Number(payload.lng);
    target.radioMetros = Math.round(payload.radio_metros);

    // Re-sincroniza rutas que incluyen esta geocerca
    for (const ruta of mockDb.rutas) {
      if (ruta.nodosCodigos.includes(prevCode)) {
        ruta.nodosCodigos = ruta.nodosCodigos.map((c) =>
          c === prevCode ? codigo : c,
        );
        ruta.coordenadas = buildCoordsFromNodeCodes(ruta.nodosCodigos);
        ruta.waypointsJson = buildWaypointsFromNodeCodes(ruta.nodosCodigos);
      }
    }

    pushAudit(
      "Geocerca",
      target.codigo,
      "ACTUALIZAR_GEOCERCA",
      `Geocerca ${target.codigo} (${target.nombre}) actualizada.`,
    );
    return structuredClone(target);
  },

  async eliminarGeocerca(id: number): Promise<{ ok: boolean }> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<{ ok: boolean }>(`/geocercas/${id}/`, {
        method: "DELETE",
      });
    }
    await mockDelay(100);
    const target = mockDb.geocercas.find((g) => g.id === id);
    if (!target) throw new DataClientError("Geocerca no encontrada.", 404);
    const usedRoute = mockDb.rutas.find((r) =>
      r.nodosCodigos.includes(target.codigo),
    );
    if (usedRoute) {
      throw new DataClientError(
        `No se puede eliminar: forma parte del corredor ${usedRoute.codigo}.`,
        409,
      );
    }
    mockDb.geocercas = mockDb.geocercas.filter((g) => g.id !== id);
    pushAudit(
      "Geocerca",
      target.codigo,
      "ELIMINAR_GEOCERCA",
      `Geocerca ${target.codigo} (${target.nombre}) eliminada.`,
    );
    return { ok: true };
  },

  async usuarios(): Promise<UsuarioResumen[]> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<UsuarioResumen[]>("/usuarios/");
    }
    await mockDelay(40);
    return structuredClone(mockDb.usuarios);
  },

  async getUsuarioById(id: number): Promise<UsuarioResumen | null> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<UsuarioResumen>(`/usuarios/${id}/`);
    }
    await mockDelay(30);
    const found = mockDb.usuarios.find((u) => u.id === id);
    return found ? structuredClone(found) : null;
  },

  async crearUsuario(payload: GuardarUsuarioPayload): Promise<UsuarioResumen> {
    const nombre = payload.nombre.trim();
    const email = payload.correo.trim().toLowerCase();
    if (!nombre || !email) {
      throw new DataClientError(
        "Nombre y correo electrónico son obligatorios.",
        400,
      );
    }
    if (payload.rol === "cliente" && !payload.cliente_id) {
      throw new DataClientError(
        "Debes vincular una empresa cliente para cuentas con rol Cliente.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<UsuarioResumen>("/usuarios/", {
        method: "POST",
        body: JSON.stringify({ ...payload, correo: email }),
      });
    }
    await mockDelay(100);
    if (mockDb.usuarios.some((u) => u.email.toLowerCase() === email)) {
      throw new DataClientError(
        `Ya existe un usuario registrado con el correo ${email}.`,
        409,
      );
    }
    const nextId =
      mockDb.usuarios.reduce((max, u) => Math.max(max, u.id), 0) + 1;
    const linkedClient = payload.cliente_id
      ? mockDb.clientes.find((c) => c.id === payload.cliente_id) ?? null
      : null;
    const created: UsuarioResumen = {
      id: nextId,
      nombre,
      email,
      rol: payload.rol,
      clienteId: payload.rol === "cliente" ? (linkedClient?.id ?? null) : null,
      clienteNombre:
        payload.rol === "cliente" ? (linkedClient?.razonSocial ?? null) : null,
      activo: payload.activo,
      fechaCreacion: new Date().toISOString(),
    };
    mockDb.usuarios.unshift(created);
    mockDb.registeredUsers.push({
      user: {
        id: created.id,
        email: created.email,
        nombre: created.nombre,
        rol: created.rol,
        clienteId: created.clienteId,
      },
      password: payload.password?.trim() || "demo1234",
      nitRut: linkedClient?.nitRut ?? null,
    });
    pushAudit(
      "Usuario",
      `USR-${created.id}`,
      "CREAR_USUARIO",
      `Cuenta ${created.email} creada con rol ${created.rol}.`,
    );
    return structuredClone(created);
  },

  async actualizarUsuario(
    id: number,
    payload: GuardarUsuarioPayload,
  ): Promise<UsuarioResumen> {
    const nombre = payload.nombre.trim();
    const email = payload.correo.trim().toLowerCase();
    if (!nombre || !email) {
      throw new DataClientError(
        "Nombre y correo electrónico son obligatorios.",
        400,
      );
    }
    if (payload.rol === "cliente" && !payload.cliente_id) {
      throw new DataClientError(
        "Debes vincular una empresa cliente para cuentas con rol Cliente.",
        400,
      );
    }
    if (DATA_SOURCE === "django") {
      return djangoRequest<UsuarioResumen>(`/usuarios/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({ ...payload, correo: email }),
      });
    }
    await mockDelay(100);
    const target = mockDb.usuarios.find((u) => u.id === id);
    if (!target) throw new DataClientError("Usuario no encontrado.", 404);
    if (
      mockDb.usuarios.some(
        (u) => u.id !== id && u.email.toLowerCase() === email,
      )
    ) {
      throw new DataClientError(
        `Otro usuario ya utiliza el correo ${email}.`,
        409,
      );
    }
    const linkedClient = payload.cliente_id
      ? mockDb.clientes.find((c) => c.id === payload.cliente_id) ?? null
      : null;
    target.nombre = nombre;
    target.email = email;
    target.rol = payload.rol;
    target.clienteId =
      payload.rol === "cliente" ? (linkedClient?.id ?? null) : null;
    target.clienteNombre =
      payload.rol === "cliente" ? (linkedClient?.razonSocial ?? null) : null;
    target.activo = payload.activo;
    pushAudit(
      "Usuario",
      `USR-${target.id}`,
      payload.activo ? "ACTUALIZAR_USUARIO" : "DESACTIVAR_USUARIO",
      `Cuenta ${target.email} actualizada (rol: ${target.rol}, activo: ${target.activo ? "Sí" : "No"}).`,
    );
    return structuredClone(target);
  },

  async resetearPasswordUsuario(
    id: number,
    payload?: ResetPasswordPayload,
  ): Promise<{ ok: boolean; passwordTemporal: string; origen: string }> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<{
        ok: boolean;
        passwordTemporal: string;
        origen: string;
      }>(`/usuarios/${id}/reset-password/`, {
        method: "POST",
        body: JSON.stringify(payload ?? {}),
      });
    }
    await mockDelay(100);
    const target = mockDb.usuarios.find((u) => u.id === id);
    if (!target) throw new DataClientError("Usuario no encontrado.", 404);

    const linkedClient = target.clienteId
      ? mockDb.clientes.find((c) => c.id === target.clienteId) ?? null
      : null;
    const customPass = payload?.password_temporal?.trim();
    if (customPass && customPass.length < 6) {
      throw new DataClientError(
        "La clave temporal debe tener al menos 6 caracteres.",
        400,
      );
    }
    const passwordTemporal = linkedClient?.nitRut
      ? linkedClient.nitRut
      : customPass || "LogiCorp2026";
    const origen = linkedClient?.nitRut
      ? `NIT/RUT de ${linkedClient.razonSocial}`
      : customPass
        ? "Clave temporal definida por administrador"
        : "Clave temporal estándar (usuario interno sin NIT/RUT)";

    const authEntry = mockDb.registeredUsers.find(
      (r) =>
        r.user.id === target.id ||
        r.user.email.toLowerCase() === target.email.toLowerCase(),
    );
    if (authEntry) {
      authEntry.password = passwordTemporal;
    } else {
      mockDb.registeredUsers.push({
        user: {
          id: target.id,
          email: target.email,
          nombre: target.nombre,
          rol: target.rol,
          clienteId: target.clienteId,
        },
        password: passwordTemporal,
        nitRut: linkedClient?.nitRut ?? null,
      });
    }

    pushAudit(
      "Usuario",
      `USR-${target.id}`,
      "RESETEAR_PASSWORD",
      `Contraseña de ${target.email} restablecida (${origen}).`,
    );
    return { ok: true, passwordTemporal, origen };
  },

  async eliminarUsuario(id: number): Promise<{ ok: boolean }> {
    if (DATA_SOURCE === "django") {
      return djangoRequest<{ ok: boolean }>(`/usuarios/${id}/`, {
        method: "DELETE",
      });
    }
    await mockDelay(100);
    const target = mockDb.usuarios.find((u) => u.id === id);
    if (!target) throw new DataClientError("Usuario no encontrado.", 404);
    if (target.id === mockDb.currentUser.id) {
      throw new DataClientError(
        "No puedes eliminar tu propia cuenta activa.",
        409,
      );
    }
    if (
      target.rol === "admin" &&
      mockDb.usuarios.filter((u) => u.rol === "admin" && u.activo).length <= 1
    ) {
      throw new DataClientError(
        "Debe permanecer al menos un administrador activo en el sistema.",
        409,
      );
    }
    mockDb.usuarios = mockDb.usuarios.filter((u) => u.id !== id);
    pushAudit(
      "Usuario",
      `USR-${id}`,
      "ELIMINAR_USUARIO",
      `Cuenta ${target.email} eliminada del sistema.`,
    );
    return { ok: true };
  },

  async auditoria(
    filters: FiltroAuditoriaParams = {},
  ): Promise<RegistroAuditoria[]> {
    if (DATA_SOURCE === "django") {
      const params = new URLSearchParams();
      if (filters.q) params.set("q", filters.q);
      if (filters.entidad) params.set("entidad", filters.entidad);
      if (filters.accion) params.set("accion", filters.accion);
      if (filters.desde) params.set("desde", filters.desde);
      if (filters.hasta) params.set("hasta", filters.hasta);
      const qs = params.toString();
      return djangoRequest<RegistroAuditoria[]>(
        `/auditoria/${qs ? `?${qs}` : ""}`,
      );
    }
    await mockDelay(40);
    const q = (filters.q ?? "").trim().toLowerCase();
    const rows = mockDb.auditoria.filter((r) => {
      if (filters.entidad && r.entidad !== filters.entidad) return false;
      if (filters.accion && r.accion !== filters.accion) return false;
      if (filters.desde && r.fechaHora.slice(0, 10) < filters.desde) {
        return false;
      }
      if (filters.hasta && r.fechaHora.slice(0, 10) > filters.hasta) {
        return false;
      }
      if (
        q &&
        !`${r.usuarioNombre} ${r.usuarioEmail} ${r.entidad} ${r.entidadId} ${r.accion} ${r.detalle} ${r.motivo}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return structuredClone(rows);
  },
};
