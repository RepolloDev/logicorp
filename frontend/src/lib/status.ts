import type {
  CanalAduana,
  EstadoBahia,
  EstadoCamion,
  EstadoCliente,
  EstadoCobroFactura,
  EstadoEnvio,
  EstadoSolicitud,
  EstadoViaje,
  ModuloHito,
  RolUsuario,
  SeveridadAlerta,
  TipoAlerta,
  TipoDocumentoEnvio,
  TipoZonaGeocerca,
} from "@api/index";

export interface BadgeMeta {
  label: string;
  toneClass: string;
  icon?: string;
}

export const ENVIO_STATUS_ORDER: EstadoEnvio[] = [
  "Registrado",
  "VerificadoOrigen",
  "EnPausa",
  "EnTransito",
  "EnAduana",
  "RetenidoAduana",
  "LiberadoAduana",
  "EnAlmacen",
  "Cuarentena",
  "EntregadoPOD",
  "Cancelado",
];

export const ENVIO_STATUS_META: Record<EstadoEnvio, BadgeMeta> = {
  Registrado: {
    label: "Registrado",
    toneClass: "surface-container-highest",
  },
  VerificadoOrigen: {
    label: "Verificado en origen",
    toneClass: "tertiary-container",
  },
  EnPausa: {
    label: "En pausa",
    toneClass: "amber2 black-text",
  },
  EnTransito: {
    label: "En tránsito",
    toneClass: "blue2 black-text",
  },
  EnAduana: {
    label: "En aduana",
    toneClass: "amber2 black-text",
  },
  RetenidoAduana: {
    label: "Retenido en aduana",
    toneClass: "error-container",
  },
  LiberadoAduana: {
    label: "Liberado de aduana",
    toneClass: "secondary-container",
  },
  EnAlmacen: {
    label: "En almacén",
    toneClass: "indigo2 black-text",
  },
  Cuarentena: {
    label: "Cuarentena",
    toneClass: "error-container",
  },
  EntregadoPOD: {
    label: "Entregado (POD)",
    toneClass: "primary-container",
  },
  Cancelado: {
    label: "Cancelado",
    toneClass: "surface-container-highest",
  },
};

export const SOLICITUD_STATUS_META: Record<EstadoSolicitud, BadgeMeta> = {
  Abierta: {
    label: "Abierta",
    toneClass: "blue2 black-text",
  },
  Cotizada: {
    label: "Cotizada",
    toneClass: "amber2 black-text",
  },
  Consolidada: {
    label: "Consolidada",
    toneClass: "primary-container",
  },
  Rechazada: {
    label: "Rechazada",
    toneClass: "error-container",
  },
};

export const VIAJE_STATUS_META: Record<EstadoViaje, BadgeMeta> = {
  Programado: {
    label: "Programado",
    toneClass: "blue2 black-text",
  },
  "En Ruta": {
    label: "En Ruta",
    toneClass: "primary-container",
  },
  Finalizado: {
    label: "Finalizado",
    toneClass: "surface-container-highest",
  },
  Cancelado: {
    label: "Cancelado",
    toneClass: "error-container",
  },
};

export const CLIENT_STATUS_META: Record<EstadoCliente, BadgeMeta> = {
  Activo: {
    label: "Activo",
    toneClass: "primary-container",
  },
  Pausado: {
    label: "Pausado",
    toneClass: "amber2 black-text",
  },
  Baja: {
    label: "Baja",
    toneClass: "error-container",
  },
};

export const CAMION_STATUS_META: Record<EstadoCamion, BadgeMeta> = {
  Disponible: {
    label: "Disponible",
    toneClass: "primary-container",
  },
  "En Ruta": {
    label: "En Ruta",
    toneClass: "blue2 black-text",
  },
  Mantenimiento: {
    label: "Mantenimiento",
    toneClass: "amber2 black-text",
  },
};

export const BAHIA_STATUS_META: Record<EstadoBahia, BadgeMeta> = {
  Libre: {
    label: "Libre",
    toneClass: "primary-container",
  },
  Ocupada: {
    label: "Ocupada",
    toneClass: "blue2 black-text",
  },
  Cuarentena: {
    label: "Cuarentena",
    toneClass: "error-container",
  },
};

export const FACTURA_STATUS_META: Record<EstadoCobroFactura, BadgeMeta> = {
  Preliminar: {
    label: "Preliminar",
    toneClass: "surface-container-highest",
  },
  Emitida: {
    label: "Emitida",
    toneClass: "blue2 black-text",
  },
  Pagada: {
    label: "Pagada",
    toneClass: "primary-container",
  },
  Anulada: {
    label: "Anulada",
    toneClass: "error-container",
  },
};

export const TIPO_ZONA_META: Record<TipoZonaGeocerca, BadgeMeta> = {
  Puerto: {
    label: "Puerto",
    toneClass: "blue2 black-text",
    icon: "directions_boat",
  },
  Frontera: {
    label: "Frontera",
    toneClass: "error-container",
    icon: "flag",
  },
  Almacen: {
    label: "Almacén",
    toneClass: "primary-container",
    icon: "warehouse",
  },
  Control: {
    label: "Control",
    toneClass: "amber2 black-text",
    icon: "radar",
  },
};

export const CANAL_ADUANA_META: Record<
  CanalAduana | "SinTramite",
  BadgeMeta
> = {
  Pendiente: {
    label: "Pendiente",
    toneClass: "surface-container-highest",
    icon: "schedule",
  },
  Verde: {
    label: "Verde",
    toneClass: "primary-container",
    icon: "check_circle",
  },
  Amarillo: {
    label: "Amarillo",
    toneClass: "amber2 black-text",
    icon: "warning",
  },
  Rojo: {
    label: "Rojo",
    toneClass: "error-container",
    icon: "gpp_maybe",
  },
  SinTramite: {
    label: "Sin trámite",
    toneClass: "surface-container",
    icon: "remove",
  },
};

export const USER_ROLE_META: Record<RolUsuario, BadgeMeta> = {
  admin: {
    label: "Administrador",
    toneClass: "primary-container",
  },
  gerente: {
    label: "Gerente",
    toneClass: "indigo2 black-text",
  },
  operador_interno: {
    label: "Operador Interno",
    toneClass: "blue2 black-text",
  },
  operador_almacen: {
    label: "Operador Almacén",
    toneClass: "amber2 black-text",
  },
  cliente: {
    label: "Cliente",
    toneClass: "secondary-container",
  },
};

export const MODULO_HITO_META: Record<
  ModuloHito,
  { label: string; icon: string }
> = {
  Comercial: { label: "Comercial", icon: "assignment" },
  Transporte: { label: "Transporte", icon: "local_shipping" },
  GPS: { label: "GPS", icon: "satellite_alt" },
  Aduanas: { label: "Aduanas", icon: "gavel" },
  Almacen: { label: "Almacén", icon: "warehouse" },
  Finanzas: { label: "Finanzas", icon: "receipt_long" },
};

export const TIPO_DOC_LABELS: Record<TipoDocumentoEnvio, string> = {
  contrato: "Contrato",
  doc_cliente: "Doc. Cliente",
  otro: "Otro",
};

export const ALERTA_TIPO_LABELS: Record<TipoAlerta, string> = {
  DemoraAduana: "Demora en Aduana",
  DetencionProlongada: "Detención Prolongada",
  BloqueoVial: "Bloqueo Vial",
  CuarentenaAlmacen: "Cuarentena en Almacén",
};

export const ALERTA_SEVERITY_META: Record<SeveridadAlerta, BadgeMeta> = {
  Alta: { label: "Alta", toneClass: "error-container" },
  Media: { label: "Media", toneClass: "amber2 black-text" },
  Baja: { label: "Baja", toneClass: "tertiary-container" },
};

export function getCanalMeta(canal: CanalAduana | null | undefined): BadgeMeta {
  if (!canal) return CANAL_ADUANA_META.SinTramite;
  return CANAL_ADUANA_META[canal];
}
