import { buildInitialEnvioDetalle } from "@data/mocks/envioDetalles";
import {
  MOCK_ALERTAS,
  MOCK_AUDITORIA,
  MOCK_BAHIAS,
  MOCK_CAMIONES,
  MOCK_CLIENTES,
  MOCK_CONDUCTORES,
  MOCK_ENVIOS,
  MOCK_GEOCERCAS,
  MOCK_RUTAS,
  MOCK_SOLICITUDES,
  MOCK_USUARIOS,
  MOCK_VIAJES,
} from "@data/mocks/logistics";
import { DEFAULT_DEMO_USER, DEMO_USERS } from "@data/mocks/session";
import type {
  ClienteEnvioDetalle,
  ClienteResumen,
  ClienteSolicitudResumen,
  ConductorResumen,
  EnvioDetalle,
  RutaWaypoint,
  SessionUser,
  SolicitudResumen,
  TableroResumen,
  UserRole,
} from "@data/types";

function createInitialMockDb() {
  return {
    currentUser: structuredClone(DEFAULT_DEMO_USER) as SessionUser,
    registeredUsers: Object.values(DEMO_USERS).map((u) => ({
      user: structuredClone(u),
      password: "demo1234",
      nitRut: u.rol === "cliente" ? "1028459021" : null,
    })),
    rutas: structuredClone(MOCK_RUTAS),
    geocercas: structuredClone(MOCK_GEOCERCAS),
    clientes: structuredClone(MOCK_CLIENTES),
    camiones: structuredClone(MOCK_CAMIONES),
    conductores: structuredClone(MOCK_CONDUCTORES),
    solicitudes: structuredClone(MOCK_SOLICITUDES),
    envios: structuredClone(MOCK_ENVIOS),
    envioDetalles: new Map<number, EnvioDetalle>(),
    viajes: structuredClone(MOCK_VIAJES),
    bahias: structuredClone(MOCK_BAHIAS),
    alertas: structuredClone(MOCK_ALERTAS),
    usuarios: structuredClone(MOCK_USUARIOS),
    auditoria: structuredClone(MOCK_AUDITORIA),
  };
}

export type MockDatabase = ReturnType<typeof createInitialMockDb>;

const GLOBAL_DB_KEY = "__LOGICORP_MOCK_DB__";
const g = globalThis as Record<string, unknown>;

/**
 * Instancia única de base de datos mock compartida entre servicios en el proceso actual.
 */
export const mockDb: MockDatabase =
  (g[GLOBAL_DB_KEY] as MockDatabase | undefined) ??
  (() => {
    const db = createInitialMockDb();
    g[GLOBAL_DB_KEY] = db;
    return db;
  })();

export async function mockDelay(ms = 80): Promise<void> {
  if (typeof window === "undefined" || ms <= 0) return;
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export function pushAudit(
  entidad: string,
  entidadId: string,
  accion: string,
  detalle: string,
  motivo = "",
): void {
  const nextId =
    mockDb.auditoria.reduce((max, r) => Math.max(max, r.id), 0) + 1;
  mockDb.auditoria.unshift({
    id: nextId,
    usuarioNombre: mockDb.currentUser.nombre,
    usuarioEmail: mockDb.currentUser.email,
    usuarioRol: mockDb.currentUser.rol,
    entidad,
    entidadId,
    accion,
    detalle,
    motivo: motivo.trim(),
    fechaHora: new Date().toISOString(),
  });
}

export function buildCoordsFromNodeCodes(codes: string[]): [number, number][] {
  const coords: [number, number][] = [];
  for (const code of codes) {
    const geo = mockDb.geocercas.find((gItem) => gItem.codigo === code);
    if (geo) {
      coords.push([geo.lng, geo.lat]);
    }
  }
  return coords;
}

export function buildWaypointsFromNodeCodes(codes: string[]): RutaWaypoint[] {
  const points: RutaWaypoint[] = [];
  for (const code of codes) {
    const geo = mockDb.geocercas.find((gItem) => gItem.codigo === code);
    if (geo) {
      points.push({ nombre: geo.nombre, lat: geo.lat, lng: geo.lng });
    }
  }
  return points;
}

export function hydrateConductorAvailability(
  conductor: ConductorResumen,
): ConductorResumen {
  const enRuta = mockDb.viajes.some(
    (v) => v.conductorId === conductor.id && v.estado === "En Ruta",
  );
  const programado = mockDb.viajes.some(
    (v) => v.conductorId === conductor.id && v.estado === "Programado",
  );
  return {
    ...conductor,
    enRuta,
    disponible: !enRuta && !programado,
  };
}

export function computeDynamicFinancialKpis(): TableroResumen["kpisFinancieros"] {
  let facturadoTotalUsd = 0;
  let imprevistosFacturablesUsd = 0;
  let costosInternosUsd = 0;

  for (const envio of mockDb.envios) {
    const detail = getOrBuildMockDetalle(envio.id);
    if (!detail) continue;
    if (
      detail.factura.estadoCobro !== "Emitida" &&
      detail.factura.estadoCobro !== "Pagada"
    ) {
      continue;
    }
    const impFact = detail.gastos
      .filter((item) => item.esFacturableCliente)
      .reduce((sum, item) => sum + item.montoUsd, 0);
    const impInt = detail.gastos
      .filter((item) => !item.esFacturableCliente)
      .reduce((sum, item) => sum + item.montoUsd, 0);

    const totalFactura = detail.factura.precioAcordadoUsd + impFact;
    const costoTotal = detail.factura.costoInternoUsd + impInt;

    facturadoTotalUsd += totalFactura;
    imprevistosFacturablesUsd += impFact;
    costosInternosUsd += costoTotal;
  }

  return {
    facturadoTotalUsd,
    imprevistosFacturablesUsd,
    costosInternosUsd,
    margenNetoUsd: facturadoTotalUsd - costosInternosUsd,
  };
}

export function getOrBuildMockDetalle(
  idOrCode: string | number,
): EnvioDetalle | null {
  const raw = String(idOrCode).trim();
  const numericId = Number(raw);
  const envio = mockDb.envios.find(
    (e) =>
      (Number.isFinite(numericId) && e.id === numericId) ||
      e.codigo.toLowerCase() === raw.toLowerCase(),
  );
  if (!envio) return null;

  let detail = mockDb.envioDetalles.get(envio.id);
  if (!detail) {
    detail = buildInitialEnvioDetalle(envio, {
      clientes: mockDb.clientes,
      rutas: mockDb.rutas,
      viajes: mockDb.viajes,
      solicitudes: mockDb.solicitudes,
    });
    mockDb.envioDetalles.set(envio.id, detail);
  }
  return detail;
}

export function syncEnvioSummaryFromDetail(detail: EnvioDetalle): void {
  const summary = mockDb.envios.find((e) => e.id === detail.id);
  if (summary) {
    summary.estado = detail.estado;
    summary.canalAduana = detail.canalAduana;
    summary.viajeCodigo = detail.viajeCodigo;
  }
}

export function defaultRedirectForRole(rol: UserRole): string {
  if (rol === "cliente") return "/cliente";
  if (rol === "operador_almacen") return "/almacen";
  return "/tablero";
}

export function resolveClientContext(
  explicitClienteId?: number | null,
): ClienteResumen {
  const targetId =
    explicitClienteId ??
    (mockDb.currentUser.rol === "cliente"
      ? mockDb.currentUser.clienteId
      : null) ??
    101;
  return mockDb.clientes.find((c) => c.id === targetId) ?? mockDb.clientes[0];
}

export function sanitizeSolicitudForClient(
  s: SolicitudResumen,
): ClienteSolicitudResumen {
  const { piUsd: _hidden, ...clean } = structuredClone(s);
  return clean;
}

export function sanitizeEnvioDetalleForClient(
  detail: EnvioDetalle,
): ClienteEnvioDetalle {
  const gastosFacturables = detail.gastos.filter(
    (item) => item.esFacturableCliente,
  );
  const totalImprevistosUsd = gastosFacturables.reduce(
    (sum, item) => sum + item.montoUsd,
    0,
  );
  const precioAcordadoUsd = detail.factura.precioAcordadoUsd;
  return structuredClone({
    id: detail.id,
    codigo: detail.codigo,
    clienteNombre: detail.clienteNombre,
    rutaCodigo: detail.rutaCodigo,
    tipoOperacion: detail.tipoOperacion,
    modalidad: detail.modalidad,
    pesoKg: detail.pesoKg,
    bultos: detail.bultos,
    estado: detail.estado,
    canalAduana: detail.canalAduana,
    viajeCodigo: detail.viajeCodigo,
    fechaCreacion: detail.fechaCreacion,
    cliente: detail.cliente,
    ruta: detail.ruta,
    viaje: detail.viaje,
    solicitudId: detail.solicitudId,
    solicitudCodigo: detail.solicitudCodigo,
    ppiUsd: detail.ppiUsd,
    hitos: detail.hitos.filter((h) => h.visibleCliente),
    tramiteAduanero: detail.tramiteAduanero,
    documentos: detail.documentos.filter((d) => d.visibleCliente),
    gastosFacturables,
    factura: {
      id: detail.factura.id,
      numeroFactura: detail.factura.numeroFactura,
      estadoCobro: detail.factura.estadoCobro,
      precioAcordadoUsd,
      totalImprevistosUsd,
      totalFinalUsd: precioAcordadoUsd + totalImprevistosUsd,
      referenciaPago: detail.factura.referenciaPago,
      motivoEstado: detail.factura.motivoEstado,
      fechaEmision: detail.factura.fechaEmision,
    },
    pod: detail.pod,
  });
}
