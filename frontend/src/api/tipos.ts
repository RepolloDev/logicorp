/**
 * Tipos de dominio y contratos HTTP en `snake_case` exacto, alineados 1:1 con
 * los serializers reales de `/backend/api/` y los enums de PostgreSQL.
 */

export type RolUsuario =
  | "admin"
  | "operador_interno"
  | "operador_almacen"
  | "gerente"
  | "cliente";

export const ROL_LABELS: Record<RolUsuario, string> = {
  admin: "Administrador",
  operador_interno: "Operador Interno",
  operador_almacen: "Operador Almacén",
  gerente: "Gerente",
  cliente: "Cliente",
};

export type EstadoCliente = "Activo" | "Pausado" | "Baja";
export type TipoOperacion = "Importacion" | "Exportacion";
export type ModalidadCarga = "FCL" | "LCL";
export type EstadoSolicitud = "Abierta" | "Cotizada" | "Consolidada" | "Rechazada";

export type EstadoEnvio =
  | "Registrado"
  | "VerificadoOrigen"
  | "EnPausa"
  | "EnTransito"
  | "EnAduana"
  | "RetenidoAduana"
  | "LiberadoAduana"
  | "EnAlmacen"
  | "Cuarentena"
  | "EntregadoPOD"
  | "Cancelado";

export type EstadoCamion = "Disponible" | "En Ruta" | "Mantenimiento";
export type TipoVinculacion = "Propio" | "Agregado";
export type EstadoViaje = "Programado" | "En Ruta" | "Finalizado" | "Cancelado";
export type TipoZonaGeocerca = "Puerto" | "Frontera" | "Almacen" | "Control";
export type TipoDocumentoAduana = "DIM" | "DEX";
export type CanalAduana = "Pendiente" | "Verde" | "Amarillo" | "Rojo";

export type EstadoTramiteAduana =
  | "En Transito Aduanero"
  | "En Recinto"
  | "Observado"
  | "Liberado / Levante";

export type TipoDocumentoEnvio = "contrato" | "doc_cliente" | "otro";
export type EstadoCobroFactura = "Preliminar" | "Emitida" | "Pagada" | "Anulada";
export type EstadoBahia = "Libre" | "Ocupada" | "Cuarentena";

export type TipoMovimientoAlmacen =
  | "Check-in Origen"
  | "Salida a Ruta"
  | "Check-in Destino"
  | "Check-out POD";

export type ModuloHito =
  | "Comercial"
  | "Transporte"
  | "GPS"
  | "Aduanas"
  | "Almacen"
  | "Finanzas";

export type OrigenHito = "Automatico" | "Manual";

export type TipoAlerta =
  | "DemoraAduana"
  | "DetencionProlongada"
  | "BloqueoVial"
  | "CuarentenaAlmacen";

export type SeveridadAlerta = "Baja" | "Media" | "Alta";

export type EntidadArchivo = "documento" | "gasto" | "aduana" | "pod";

// -----------------------------------------------------------------------------
// Auth
// -----------------------------------------------------------------------------

export interface SessionUser {
  id_usuario: number;
  nombre: string;
  correo: string;
  rol: RolUsuario;
  id_cliente: number | null;
}

export interface LoginPayload {
  correo: string;
  password: string;
}

export interface RegisterClientePayload {
  razon_social: string;
  nit_rut: string;
  telefono?: string;
  direccion?: string;
  nombre: string;
  correo: string;
  password: string;
}

export interface AuthResponse {
  access: string;
  refresh: string;
  user: SessionUser;
  redirect_to: string;
}

export interface RefreshResponse {
  access: string;
  refresh?: string;
}

// -----------------------------------------------------------------------------
// Tablero y Alertas
// -----------------------------------------------------------------------------

export interface Alerta {
  id_alerta: number;
  id_envio: number | null;
  id_viaje: number | null;
  tipo_alerta: TipoAlerta;
  severidad: SeveridadAlerta;
  titulo: string;
  mensaje: string;
  ruta_codigo?: string | null;
  codigo_referencia?: string | null;
  tiempo_relativo?: string;
  latitud: number | null;
  longitud: number | null;
  resuelta: boolean;
  motivo_resolucion: string | null;
  resuelta_en: string | null;
  fecha_hora: string;
}

export interface KpisOperativos {
  en_transito: number;
  retenidos_aduana: number;
  almacen_cuarentena: number;
  entregados_pod: number;
  alertas_activas: number;
}

export interface KpisFinancieros {
  facturado_total_usd: number;
  imprevistos_facturables_usd: number;
  costos_internos_usd: number;
  margen_neto_usd: number;
}

export interface TableroResumen {
  kpis_operativos: KpisOperativos;
  kpis_financieros: KpisFinancieros | null;
  viajes_en_ruta: ViajeResumen[];
  alertas_activas: Alerta[];
}

// -----------------------------------------------------------------------------
// Catálogos
// -----------------------------------------------------------------------------

export interface Cliente {
  id_cliente: number;
  razon_social: string;
  nit_rut: string;
  telefono: string | null;
  correo_contacto: string | null;
  direccion: string | null;
  estado: EstadoCliente;
  creado_en: string;
}

export interface ClientePayload {
  razon_social: string;
  nit_rut: string;
  telefono?: string | null;
  correo_contacto?: string | null;
  direccion?: string | null;
  estado?: EstadoCliente;
}

export interface Camion {
  id_camion: number;
  placa: string;
  tipo_unidad: string;
  capacidad_kg: number;
  estado: EstadoCamion;
}

export interface CamionPayload {
  placa: string;
  tipo_unidad: string;
  capacidad_kg: number;
  estado?: EstadoCamion;
}

export interface Conductor {
  id_conductor: number;
  nombre_completo: string;
  licencia: string;
  telefono: string;
  tipo_vinculacion: TipoVinculacion;
  en_ruta: boolean;
  en_programado: boolean;
  disponible: boolean;
}

export interface ConductorPayload {
  nombre_completo: string;
  licencia: string;
  telefono: string;
  tipo_vinculacion?: TipoVinculacion;
}

export interface PuntoRuta {
  codigo: string;
  nombre: string;
  tipo: TipoZonaGeocerca;
  lat: number;
  lng: number;
}

export interface Ruta {
  id_ruta: number;
  codigo: string;
  nombre: string;
  origen: string;
  destino: string;
  distancia_km: number;
  tarifa_base_usd: number;
  cantidad_nodos: number;
  nodos_codigos: string[];
  puntos_ruta_json: PuntoRuta[];
}

export interface RutaPayload {
  codigo: string;
  nombre: string;
  distancia_km: number;
  tarifa_base_usd: number;
  nodos_codigos: string[];
}

export interface Geocerca {
  id_geocerca: number;
  codigo: string;
  nombre_zona: string;
  tipo_zona: TipoZonaGeocerca;
  ciudad_pais: string;
  categoria_operativa: string | null;
  latitud_centro: number;
  longitud_centro: number;
  radio_metros: number;
}

export interface GeocercaPayload {
  codigo: string;
  nombre_zona: string;
  tipo_zona: TipoZonaGeocerca;
  ciudad_pais: string;
  categoria_operativa?: string | null;
  latitud_centro: number;
  longitud_centro: number;
  radio_metros: number;
}

export interface Usuario {
  id_usuario: number;
  id_cliente: number | null;
  cliente_razon_social: string | null;
  nombre: string;
  correo: string;
  rol: RolUsuario;
  activo: boolean;
  creado_en: string;
}

export interface UsuarioPayload {
  nombre: string;
  correo: string;
  rol: RolUsuario;
  id_cliente?: number | null;
  activo?: boolean;
  password?: string;
}

export interface ResetPasswordResponse {
  id_usuario: number;
  correo: string;
  password_temporal: string;
  detail: string;
}

export interface RegistroAuditoria {
  id_auditoria: number;
  id_usuario: number | null;
  usuario_nombre: string | null;
  usuario_correo: string | null;
  entidad: string;
  id_registro: string;
  accion: string;
  detalle_cambio: string;
  motivo: string | null;
  fecha_hora: string;
}

// -----------------------------------------------------------------------------
// Solicitudes
// -----------------------------------------------------------------------------

export interface Solicitud {
  id_solicitud: number;
  codigo: string;
  id_cliente: number;
  cliente_nombre: string;
  cliente_estado: EstadoCliente;
  id_ruta: number;
  ruta_codigo: string;
  ruta_nombre: string;
  creado_por: number | null;
  creado_por_nombre: string | null;
  tipo_operacion: TipoOperacion;
  modalidad: ModalidadCarga;
  peso_kg: number;
  cantidad_bultos: number;
  ppi_usd: number | null;
  pi_usd: number | null;
  notas_acuerdo: string | null;
  motivo_rechazo: string | null;
  estado: EstadoSolicitud;
  fecha_creacion: string;
  id_envio: number | null;
  contrato_documento?: {
    id_documento: number;
    nombre_archivo: string;
    ruta_archivo: string | null;
  } | null;
}

export interface SolicitudCrearPayload {
  id_cliente: number;
  id_ruta: number;
  tipo_operacion: TipoOperacion;
  modalidad: ModalidadCarga;
  peso_kg: number;
  cantidad_bultos: number;
  ppi_usd?: number | null;
  pi_usd?: number | null;
  notas_acuerdo?: string | null;
  estado?: "Abierta" | "Cotizada";
}

export interface SolicitudActualizarPayload {
  id_ruta?: number;
  tipo_operacion?: TipoOperacion;
  modalidad?: ModalidadCarga;
  peso_kg?: number;
  cantidad_bultos?: number;
  ppi_usd?: number | null;
  pi_usd?: number | null;
  notas_acuerdo?: string | null;
  estado?: "Abierta" | "Cotizada";
}

export interface ConsolidarSolicitudPayload {
  precio_acordado_usd?: number | null;
  costo_interno_base_usd?: number | null;
  notas_acuerdo?: string | null;
  contrato_pdf?: File | null;
  motivo?: string | null;
}

export interface ConsolidarSolicitudResponse extends EnvioExpediente {
  solicitud: Solicitud;
}

// -----------------------------------------------------------------------------
// Envíos y Expediente
// -----------------------------------------------------------------------------

export interface EnvioResumen {
  id_envio: number;
  codigo_seguimiento: string;
  id_cliente: number;
  cliente_nombre: string;
  id_ruta: number;
  ruta_codigo: string;
  origen: string;
  destino: string;
  id_viaje: number | null;
  viaje_codigo: string | null;
  tipo_operacion: TipoOperacion;
  modalidad: ModalidadCarga;
  peso_kg: number;
  cantidad_bultos: number;
  estado: EstadoEnvio;
  estado_previo_pausa: EstadoEnvio | null;
  canal_aduana: CanalAduana | null;
  estado_tramite_aduana: EstadoTramiteAduana | null;
  horas_en_tramite: number | null;
  estado_cobro: EstadoCobroFactura | null;
  total_final_usd: number | null;
  fecha_creacion: string;
}

export interface EnvioDetalle {
  id_envio: number;
  codigo_seguimiento: string;
  id_cliente: number;
  cliente_nombre: string;
  cliente_estado: EstadoCliente;
  id_solicitud: number | null;
  solicitud_codigo: string | null;
  id_ruta: number;
  id_viaje: number | null;
  tipo_operacion: TipoOperacion;
  modalidad: ModalidadCarga;
  peso_kg: number;
  cantidad_bultos: number;
  estado: EstadoEnvio;
  estado_previo_pausa: EstadoEnvio | null;
  fecha_creacion: string;
}

export interface ViajeEnvio {
  id_viaje: number;
  codigo: string;
  id_ruta: number;
  id_camion: number;
  camion_placa: string;
  id_conductor: number;
  conductor_nombre: string;
  modalidad: ModalidadCarga;
  nro_crt: string;
  nro_mic_dta: string;
  fecha_salida: string;
  motivo_cancelacion: string | null;
  estado: EstadoViaje;
}

export interface TramiteAduanero {
  id_tramite: number;
  id_envio: number;
  aduana: string;
  tipo_documento: TipoDocumentoAduana;
  nro_documento: string;
  canal: CanalAduana;
  estado: EstadoTramiteAduana;
  ruta_archivo: string | null;
  observaciones: string | null;
  fecha_ingreso: string;
}

export interface DocumentoEnvio {
  id_documento: number;
  id_envio: number;
  subido_por?: number | null;
  subido_por_nombre?: string | null;
  tipo: TipoDocumentoEnvio;
  nombre_archivo: string;
  ruta_archivo: string | null;
  visible_cliente: boolean;
  fecha_subida: string;
}

export interface GastoImprevisto {
  id_gasto: number;
  id_envio: number;
  registrado_por?: number | null;
  registrado_por_nombre?: string | null;
  concepto: string;
  monto_usd: number;
  es_facturable_cliente: boolean;
  ruta_respaldo: string | null;
  fecha_hora: string;
}

export interface FacturaResumen {
  id_factura: number;
  id_envio: number;
  codigo_seguimiento: string;
  id_cliente: number;
  numero_factura: string | null;
  estado_cobro: EstadoCobroFactura;
  precio_acordado_usd: number;
  total_imprevistos_facturables_usd: number;
  total_final_usd: number;
  costo_interno_base_usd: number;
  total_gastos_internos_usd: number;
  costo_interno_total_usd: number;
  margen_neto_usd: number;
  referencia_pago: string | null;
  motivo_estado: string | null;
  fecha_emision: string | null;
}

export interface MovimientoAlmacen {
  id_movimiento: number;
  id_envio: number;
  id_bahia?: number | null;
  recinto_cfs?: string | null;
  codigo_bahia?: string | null;
  registrado_por?: number | null;
  registrado_por_nombre?: string | null;
  tipo_movimiento: TipoMovimientoAlmacen;
  peso_bascula_kg: number | null;
  bultos_recibidos: number | null;
  precinto_intacto: boolean | null;
  ruta_comprobante_entrega: string | null;
  receptor_entrega: string | null;
  observaciones?: string | null;
  fecha_hora: string;
}

export interface HitoSeguimiento {
  id_hito: number;
  id_envio: number;
  id_usuario?: number | null;
  usuario_nombre?: string | null;
  modulo: ModuloHito;
  origen_hito: OrigenHito;
  descripcion: string;
  visible_cliente: boolean;
  fecha_hora: string;
}

export interface EnvioExpediente {
  envio: EnvioDetalle;
  ruta: Ruta;
  viaje: ViajeEnvio | null;
  tramite_aduanero: TramiteAduanero | null;
  documentos: DocumentoEnvio[];
  gastos: GastoImprevisto[];
  factura: FacturaResumen | null;
  movimientos_almacen: MovimientoAlmacen[];
  hitos: HitoSeguimiento[];
}

export interface EnvioCrearPayload {
  id_cliente: number;
  id_ruta: number;
  tipo_operacion: TipoOperacion;
  modalidad: ModalidadCarga;
  peso_kg: number;
  cantidad_bultos: number;
  precio_acordado_usd: number;
  costo_interno_base_usd: number;
  contrato_pdf?: File | null;
  motivo?: string | null;
}

export interface HitoCrearPayload {
  modulo: ModuloHito;
  descripcion: string;
  visible_cliente?: boolean;
}

export interface AduanaPutPayload {
  aduana: string;
  tipo_documento: TipoDocumentoAduana;
  nro_documento: string;
  canal: CanalAduana;
  estado: EstadoTramiteAduana;
  observaciones?: string | null;
  archivo_pdf?: File | null;
}

export interface DocumentoCrearPayload {
  tipo: TipoDocumentoEnvio;
  nombre_archivo?: string;
  visible_cliente?: boolean;
  archivo_pdf: File;
}

export interface DocumentoActualizarPayload {
  tipo?: TipoDocumentoEnvio;
  nombre_archivo?: string;
  visible_cliente?: boolean;
  archivo_pdf?: File | null;
}

export interface GastoCrearPayload {
  concepto: string;
  monto_usd: number;
  es_facturable_cliente?: boolean;
  archivo_respaldo?: File | null;
}

export interface GastoActualizarPayload {
  concepto?: string;
  monto_usd?: number;
  es_facturable_cliente?: boolean;
  archivo_respaldo?: File | null;
}

export interface FacturaEstadoPayload {
  estado_cobro: EstadoCobroFactura;
  referencia_pago?: string | null;
  motivo?: string | null;
}

// -----------------------------------------------------------------------------
// Viajes
// -----------------------------------------------------------------------------

export interface ViajeResumen {
  id_viaje: number;
  codigo: string;
  estado: EstadoViaje;
  modalidad: ModalidadCarga;
  nro_crt: string;
  nro_mic_dta: string;
  fecha_salida: string;
  id_ruta: number;
  ruta_codigo: string;
  ruta_nombre: string;
  id_camion: number;
  camion_placa: string;
  capacidad_kg: number;
  id_conductor: number;
  conductor_nombre: string;
  carga_kg: number;
  cantidad_envios: number;
  porcentaje_capacidad: number;
  ultima_latitud: number | null;
  ultima_longitud: number | null;
  ultima_velocidad_kmh: number | null;
  progreso_ruta_pct: number | null;
  desvio_km: number | null;
  eta_horas: number | null;
  geocerca_actual_codigo: string | null;
  geocerca_actual_nombre: string | null;
  ultima_marca_tiempo: string | null;
  envio_ids: number[];
}

export interface ViajeCrearPayload {
  id_ruta: number;
  id_camion: number;
  id_conductor: number;
  modalidad: ModalidadCarga;
  nro_crt: string;
  nro_mic_dta: string;
  fecha_salida: string;
  envio_ids?: number[];
}

export interface ViajeEditarPayload {
  id_ruta?: number;
  id_camion?: number;
  id_conductor?: number;
  modalidad?: ModalidadCarga;
  nro_crt?: string;
  nro_mic_dta?: string;
  fecha_salida?: string;
  envio_ids?: number[];
}

// -----------------------------------------------------------------------------
// Almacén CFS
// -----------------------------------------------------------------------------

export interface BahiaAlmacen {
  id_bahia: number;
  recinto_cfs: string;
  codigo_bahia: string;
  estado: EstadoBahia;
  id_envio: number | null;
  codigo_seguimiento: string | null;
  envio_estado: EstadoEnvio | null;
  cliente_nombre: string | null;
  peso_kg: number | null;
  cantidad_bultos: number | null;
  tramite_aduana_estado: EstadoTramiteAduana | null;
  levantado: boolean;
  motivo_cuarentena: string | null;
  ultimo_movimiento_en: string | null;
}

export interface BahiaPayload {
  recinto_cfs: string;
  codigo_bahia: string;
}

export interface ColaAlmacenItem {
  etapa_cola: "origen" | "destino";
  id_envio: number;
  codigo_seguimiento: string;
  cliente_nombre: string;
  ruta_codigo: string;
  destino: string;
  peso_kg: number;
  cantidad_bultos: number;
  estado: EstadoEnvio;
  canal_aduana: CanalAduana | null;
}

export interface AlmacenColas {
  recepcion_origen: ColaAlmacenItem[];
  arribos_destino: ColaAlmacenItem[];
}

export interface CheckInPayload {
  id_envio: number;
  id_bahia: number;
  tipo_movimiento: "Check-in Origen" | "Check-in Destino";
  peso_bascula_kg: number;
  bultos_recibidos: number;
  precinto_intacto: boolean;
  observaciones?: string | null;
}

export interface CheckInResponse {
  bahia: BahiaAlmacen;
  envio: EnvioResumen;
  cuarentena: boolean;
  movimiento: MovimientoAlmacen;
}

export interface ResolverCuarentenaPayload {
  resolucion: "liberar" | "cancelar";
  motivo: string;
}

export interface ResolverCuarentenaResponse {
  envio: EnvioResumen;
  bahia: BahiaAlmacen | null;
  resolucion: "liberar" | "cancelar";
}

export interface CheckOutPayload {
  id_envio: number;
  id_bahia?: number | null;
  receptor_entrega: string;
  comprobante_entrega: File;
  observaciones?: string | null;
}

export interface CheckOutResponse {
  envio: EnvioResumen;
  bahia: BahiaAlmacen | null;
  factura: FacturaResumen | null;
}

// -----------------------------------------------------------------------------
// Portal Cliente (sanitizado)
// -----------------------------------------------------------------------------

export interface ClienteKpis {
  total_envios: number;
  en_transito: number;
  en_aduana: number;
  en_almacen: number;
  entregados_pod: number;
  viajes_activos: number;
  solicitudes_abiertas: number;
  total_facturado_usd: number;
}

export interface ClienteEnvio {
  id_envio: number;
  id_cliente: number;
  codigo_seguimiento: string;
  ruta_codigo: string;
  origen: string;
  destino: string;
  tipo_operacion: TipoOperacion;
  modalidad: ModalidadCarga;
  peso_kg: number;
  cantidad_bultos: number;
  estado: EstadoEnvio;
  canal_aduana: CanalAduana | null;
  estado_tramite_aduana: EstadoTramiteAduana | null;
  numero_factura: string | null;
  estado_cobro: EstadoCobroFactura | null;
  precio_acordado_usd: number | null;
  total_imprevistos_facturables_usd: number | null;
  total_final_usd: number | null;
  entregado: boolean;
  receptor_entrega: string | null;
  fecha_entrega: string | null;
  fecha_creacion: string;
}

export interface ClienteViaje {
  id_viaje: number;
  codigo: string;
  estado: EstadoViaje;
  modalidad: ModalidadCarga;
  nro_crt: string;
  nro_mic_dta: string;
  fecha_salida: string;
  id_ruta: number;
  ruta_codigo: string;
  ruta_nombre: string;
  camion_placa: string;
  conductor_nombre: string;
  envio_ids: number[];
  ultima_latitud: number | null;
  ultima_longitud: number | null;
  ultima_velocidad_kmh: number | null;
  progreso_ruta_pct: number | null;
  desvio_km: number | null;
  eta_horas: number | null;
  geocerca_actual_codigo: string | null;
  geocerca_actual_nombre: string | null;
  ultima_marca_tiempo: string | null;
}

export interface ClienteSolicitud {
  id_solicitud: number;
  id_cliente: number;
  id_ruta: number;
  ruta_codigo: string | null;
  ruta_nombre: string | null;
  codigo: string;
  tipo_operacion: TipoOperacion;
  modalidad: ModalidadCarga;
  peso_kg: number;
  cantidad_bultos: number;
  ppi_usd: number | null;
  notas_acuerdo: string | null;
  motivo_rechazo: string | null;
  estado: EstadoSolicitud;
  fecha_creacion: string;
}

export interface ClienteSolicitudCrearPayload {
  id_ruta: number;
  tipo_operacion: TipoOperacion;
  modalidad: ModalidadCarga;
  peso_kg: number;
  cantidad_bultos: number;
  notas_acuerdo?: string | null;
}

export interface ClienteSolicitudActualizarPayload {
  id_ruta?: number;
  tipo_operacion?: TipoOperacion;
  modalidad?: ModalidadCarga;
  peso_kg?: number;
  cantidad_bultos?: number;
  notas_acuerdo?: string | null;
}

export interface RutaCliente {
  id_ruta: number;
  codigo: string;
  nombre: string;
  origen: string;
  destino: string;
  distancia_km: number;
  cantidad_nodos: number;
  nodos_codigos: string[];
  puntos_ruta_json: PuntoRuta[];
}

export interface ClienteTablero {
  perfil: Cliente;
  kpis: ClienteKpis;
  viajes_activos: ClienteViaje[];
  envios: ClienteEnvio[];
  solicitudes: ClienteSolicitud[];
}

export interface ClienteEnvioDetalle {
  envio: ClienteEnvio;
  ruta: RutaCliente;
  viaje: ClienteViaje | null;
  tramite_aduanero: TramiteAduanero | null;
  hitos: HitoSeguimiento[];
  documentos: DocumentoEnvio[];
  gastos: GastoImprevisto[];
  movimientos_almacen: MovimientoAlmacen[];
}

// -----------------------------------------------------------------------------
// GPS y Telemetría
// -----------------------------------------------------------------------------

export interface PuntoGps {
  id_punto: number;
  id_viaje: number;
  id_geocerca: number | null;
  geocerca_codigo: string | null;
  geocerca_nombre: string | null;
  latitud: number;
  longitud: number;
  velocidad_kmh: number;
  progreso_ruta_pct: number | null;
  desvio_km: number | null;
  marca_tiempo: string;
}

export interface ViajeActivoGps extends ViajeResumen {
  ruta: Ruta | null;
  envios: EnvioResumen[];
  ultimo_punto: PuntoGps | null;
  alertas_activas: Alerta[];
}

export interface TelemetriaPayload {
  id_viaje: number;
  latitud: number;
  longitud: number;
  velocidad_kmh: number;
  duracion_detencion_min?: number;
  simular_bloqueo_vial?: boolean;
  simular_demora_aduana?: boolean;
  canal_aduana_simulado?: CanalAduana | null;
}

export interface TelemetriaResponse {
  punto: PuntoGps;
  viaje: ViajeResumen;
  envios: EnvioResumen[];
  alertas_activas: Alerta[];
}
