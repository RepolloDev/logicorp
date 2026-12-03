export type UserRole =
  | "admin"
  | "gerente"
  | "operador_interno"
  | "operador_almacen"
  | "cliente";

export type Modality = "FCL" | "LCL";

export type ClientStatus = "Activo" | "Pausado" | "Baja";

export type SolicitudStatus =
  | "Abierta"
  | "Cotizada"
  | "Consolidada"
  | "Rechazada";

export type EnvioStatus =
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

export type ViajeStatus = "Programado" | "En Ruta" | "Finalizado" | "Cancelado";

export type BahiaStatus = "Libre" | "Ocupada" | "Cuarentena";

export type TipoAlerta =
  | "DemoraAduana"
  | "DetencionProlongada"
  | "BloqueoVial"
  | "CuarentenaAlmacen";

export type AlertaSeverity = "Baja" | "Media" | "Alta";

export interface SessionUser {
  id: number;
  email: string;
  nombre: string;
  rol: UserRole;
  clienteId?: number | null;
}

export interface LoginPayload {
  correo: string;
  password: string;
}

export interface RegisterClientPayload {
  nombre: string;
  correo: string;
  password: string;
  razon_social: string;
  nit_rut: string;
  telefono: string;
  direccion?: string;
}

export interface AuthResponse {
  user: SessionUser;
  redirect_to: string;
  access?: string;
  refresh?: string;
}

export type TipoZonaGeocerca = "Puerto" | "Frontera" | "Almacen" | "Control";

export interface RutaWaypoint {
  nombre: string;
  lat: number;
  lng: number;
}

export interface Ruta {
  id: number;
  codigo: string;
  nombre: string;
  origen: string;
  destino: string;
  distanciaKm: number;
  tarifaBaseUsd: number;
  nodosCodigos: string[];
  coordenadas: [number, number][];
  waypointsJson?: RutaWaypoint[];
}

export interface Geocerca {
  id: number;
  codigo: string;
  nombre: string;
  tipo: TipoZonaGeocerca;
  ciudadPais: string;
  categoriaDoc: string;
  lat: number;
  lng: number;
  radioMetros: number;
}

export type TipoOperacion = "Importacion" | "Exportacion";

export type CanalAduana = "Pendiente" | "Verde" | "Amarillo" | "Rojo" | null;

export interface ClienteResumen {
  id: number;
  razonSocial: string;
  nitRut: string;
  telefono: string;
  correoContacto: string;
  direccion: string;
  estado: ClientStatus;
}

export interface CrearSolicitudPayload {
  id_cliente: number;
  id_ruta: number;
  tipo_operacion: TipoOperacion;
  modalidad: Modality;
  peso_kg: number;
  cantidad_bultos: number;
  ppi_usd: number;
  pi_usd: number;
  notas_acuerdo: string;
}

export interface ActualizarSolicitudPayload {
  id_ruta: number;
  tipo_operacion: TipoOperacion;
  modalidad: Modality;
  peso_kg: number;
  cantidad_bultos: number;
  ppi_usd: number;
  pi_usd: number;
  notas_acuerdo: string;
}

export interface ConsolidarSolicitudPayload extends ActualizarSolicitudPayload {
  contratoNombre?: string | null;
  contratoFile?: File | null;
}

export interface SolicitudResumen {
  id: number;
  codigo: string;
  clienteId: number;
  clienteNombre: string;
  clienteEstado: ClientStatus;
  rutaId: number;
  rutaCodigo: string;
  tipoOperacion: TipoOperacion;
  modalidad: Modality;
  pesoKg: number;
  bultos: number;
  ppiUsd: number | null;
  piUsd: number | null;
  notasAcuerdo: string;
  motivoRechazo: string;
  contratoNombre?: string | null;
  estado: SolicitudStatus;
  envioId: number | null;
  envioCodigo: string | null;
  fechaCreacion: string;
}

export interface CrearEnvioDirectoPayload extends CrearSolicitudPayload {
  contratoFile?: File | null;
  contratoNombre?: string | null;
}

export interface EnvioResumen {
  id: number;
  codigo: string;
  clienteNombre: string;
  rutaCodigo: string;
  tipoOperacion: TipoOperacion;
  modalidad: Modality;
  pesoKg: number;
  bultos: number;
  estado: EnvioStatus;
  canalAduana: CanalAduana;
  viajeCodigo: string | null;
  fechaCreacion: string;
}

export type ModuloHito =
  | "Comercial"
  | "Transporte"
  | "GPS"
  | "Aduanas"
  | "Almacen"
  | "Finanzas";

export interface HitoSeguimiento {
  id: number;
  modulo: ModuloHito;
  descripcion: string;
  visibleCliente: boolean;
  origen: "Automatico" | "Manual";
  autor: string;
  fechaHora: string;
}

export type TipoDocumentoAduana = "DAM" | "DIM" | "DEX" | "PRM";
export type EstadoTramiteAduana =
  | "En Transito Aduanero"
  | "En Recinto"
  | "Observado"
  | "Liberado / Levante";

export interface TramiteAduanero {
  aduana: string;
  tipoDocumento: TipoDocumentoAduana;
  nroDocumento: string;
  canal: Exclude<CanalAduana, null>;
  estado: EstadoTramiteAduana;
  fechaIngreso: string;
  horasEnTramite: number;
  archivoNombre: string | null;
}

export type TipoDocumentoEnvio = "contrato" | "doc_cliente" | "otro";

export interface DocumentoEnvio {
  id: number;
  tipo: TipoDocumentoEnvio;
  nombreArchivo: string;
  archivoReal: string;
  visibleCliente: boolean;
  fechaSubida: string;
}

export interface GastoImprevisto {
  id: number;
  concepto: string;
  montoUsd: number;
  esFacturableCliente: boolean;
  archivoRespaldo: string | null;
  fechaHora: string;
}

export type EstadoCobroFactura =
  | "Preliminar"
  | "Emitida"
  | "Pagada"
  | "Anulada";

export interface FacturaResumen {
  id: number | null;
  numeroFactura: string | null;
  estadoCobro: EstadoCobroFactura;
  precioAcordadoUsd: number;
  costoInternoUsd: number;
  referenciaPago: string;
  motivoEstado: string;
  fechaEmision: string | null;
}

export type TipoMovimientoAlmacen =
  | "Check-in Origen"
  | "Salida a Ruta"
  | "Check-in Destino"
  | "Check-out POD";

export interface MovimientoAlmacen {
  id: number;
  tipo: TipoMovimientoAlmacen;
  recinto: string;
  bahiaCodigo: string;
  pesoBasculaKg: number;
  bultosRecibidos: number;
  precintoIntacto: boolean;
  fechaHora: string;
  observaciones: string;
}

export interface PodEntrega {
  entregado: boolean;
  receptor: string | null;
  fechaHora: string | null;
  archivoNombre: string | null;
}

export interface EnvioDetalle extends EnvioResumen {
  cliente: ClienteResumen | null;
  ruta: Ruta | null;
  viaje: ViajeResumen | null;
  solicitudId: number | null;
  solicitudCodigo: string | null;
  ppiUsd: number;
  piUsd: number;
  estadoPrevioPausa?: "Registrado" | "VerificadoOrigen" | null;
  hitos: HitoSeguimiento[];
  tramiteAduanero: TramiteAduanero | null;
  documentos: DocumentoEnvio[];
  gastos: GastoImprevisto[];
  factura: FacturaResumen;
  movimientosAlmacen: MovimientoAlmacen[];
  pod: PodEntrega;
}

export interface GuardarHitoPayload {
  modulo: ModuloHito;
  descripcion: string;
  visible_cliente: boolean;
}

export interface GuardarTramiteAduanaPayload {
  aduana: string;
  tipo_documento: TipoDocumentoAduana;
  nro_documento: string;
  canal: Exclude<CanalAduana, null>;
  estado: EstadoTramiteAduana;
  archivoFile?: File | null;
  archivoNombre?: string | null;
}

export interface GuardarDocumentoPayload {
  id?: number;
  tipo: TipoDocumentoEnvio;
  nombre_archivo: string;
  visible_cliente: boolean;
  archivoFile?: File | null;
  archivoReal?: string | null;
}

export interface GuardarGastoPayload {
  id?: number;
  concepto: string;
  monto_usd: number;
  es_facturable_cliente: boolean;
  archivoFile?: File | null;
  archivoRespaldo?: string | null;
}

export interface ActualizarFacturaPayload {
  estado_cobro: "Pagada" | "Anulada" | "Emitida";
  referencia_pago?: string;
  motivo?: string;
}

export type CamionStatus = "Disponible" | "En Ruta" | "Mantenimiento";

export interface CamionResumen {
  id: number;
  placa: string;
  tipoUnidad: string;
  capacidadKg: number;
  estado: CamionStatus;
}

export type TipoVinculacion = "Propio" | "Agregado";

export interface ConductorResumen {
  id: number;
  nombre: string;
  licencia: string;
  telefono: string;
  tipoVinculacion: TipoVinculacion;
  disponible: boolean;
  enRuta?: boolean;
}

export interface UsuarioResumen {
  id: number;
  nombre: string;
  email: string;
  rol: UserRole;
  clienteId: number | null;
  clienteNombre: string | null;
  activo: boolean;
  fechaCreacion: string;
}

export interface RegistroAuditoria {
  id: number;
  usuarioNombre: string;
  usuarioEmail: string;
  usuarioRol: UserRole;
  entidad: string;
  entidadId: string;
  accion: string;
  detalle: string;
  motivo: string;
  fechaHora: string;
}

export interface GuardarClientePayload {
  razon_social: string;
  nit_rut: string;
  telefono: string;
  correo_contacto: string;
  direccion: string;
}

export interface CambiarEstadoClientePayload {
  estado: ClientStatus;
  motivo: string;
}

export interface GuardarCamionPayload {
  placa: string;
  tipo_unidad: string;
  capacidad_kg: number;
  estado: CamionStatus;
}

export interface GuardarConductorPayload {
  nombre: string;
  licencia: string;
  telefono: string;
  tipo_vinculacion: TipoVinculacion;
}

export interface GuardarRutaPayload {
  codigo: string;
  nombre: string;
  origen: string;
  destino: string;
  distancia_km: number;
  tarifa_base_usd: number;
  nodos_codigos: string[];
  waypoints_json?: RutaWaypoint[];
}

export interface GuardarGeocercaPayload {
  codigo: string;
  nombre: string;
  tipo: TipoZonaGeocerca;
  ciudad_pais: string;
  categoria_doc: string;
  lat: number;
  lng: number;
  radio_metros: number;
}

export interface GuardarUsuarioPayload {
  nombre: string;
  correo: string;
  rol: UserRole;
  cliente_id: number | null;
  activo: boolean;
  password?: string;
}

export interface ResetPasswordPayload {
  password_temporal?: string;
}

export interface FiltroAuditoriaParams {
  q?: string;
  entidad?: string;
  accion?: string;
  desde?: string;
  hasta?: string;
}

export interface ViajeResumen {
  id: number;
  codigo: string;
  rutaId: number;
  rutaCodigo: string;
  rutaNombre: string;
  camionId: number;
  camionPlaca: string;
  capacidadKg: number;
  cargaKg: number;
  conductorId: number;
  conductorNombre: string;
  nroCrt: string;
  nroMicDta: string;
  fechaSalida: string;
  modalidad: Modality;
  cantidadEnvios: number;
  envioIds: number[];
  estado: ViajeStatus;
  motivoCancelacion?: string;
  ultimaPosicion?: {
    lat: number;
    lng: number;
    velocidadKmh: number;
    actualizadoHace: string;
    geocercaActual?: string;
  };
}

export interface ProgramarViajePayload {
  id_ruta: number;
  id_camion: number;
  id_conductor: number;
  envio_ids: number[];
  nro_crt: string;
  nro_mic_dta: string;
  fecha_salida: string;
}

export interface EditarViajePayload {
  id_ruta?: number;
  id_camion: number;
  id_conductor: number;
  envio_ids: number[];
  nro_crt: string;
  nro_mic_dta: string;
  fecha_salida: string;
}

export interface BahiaResumen {
  id: number;
  codigo: string;
  recinto: string;
  estado: BahiaStatus;
  envioId?: number | null;
  envioCodigo: string | null;
  envioEstado: EnvioStatus | null;
  clienteNombre: string | null;
  resumenCarga: string | null;
  motivoCuarentena: string | null;
  tramiteAduanaEstado?: EstadoTramiteAduana | null;
  levantado?: boolean;
}

export interface AlmacenColas {
  recepcionOrigen: EnvioResumen[];
  arribosDestino: EnvioResumen[];
}

export interface GuardarBahiaPayload {
  recinto: string;
  codigo: string;
}

export interface RegistrarCheckInPayload {
  id_envio: number;
  id_bahia: number;
  etapa: "origen" | "destino";
  peso_bascula_kg: number;
  bultos_recibidos: number;
  precinto_intacto: boolean;
  observaciones?: string;
}

export interface ResolverCuarentenaPayload {
  resolucion: "liberar" | "cancelar";
  motivo: string;
}

export interface RegistrarCheckOutPodPayload {
  id_envio: number;
  receptor_pod: string;
  comprobante_pod?: File | null;
  comprobante_nombre?: string;
}

export interface ClienteSolicitudPayload {
  id_ruta: number;
  tipo_operacion: TipoOperacion;
  modalidad: Modality;
  peso_kg: number;
  cantidad_bultos: number;
  notas_acuerdo?: string;
}

/** Solicitud sanitizada para el Portal Cliente (sin costo interno PI) */
export type ClienteSolicitudResumen = Omit<SolicitudResumen, "piUsd">;

/** Factura sanitizada para el Portal Cliente (sin costo interno ni margen neto) */
export interface ClienteFacturaResumen {
  id: number | null;
  numeroFactura: string | null;
  estadoCobro: EstadoCobroFactura;
  precioAcordadoUsd: number;
  totalImprevistosUsd: number;
  totalFinalUsd: number;
  referenciaPago: string;
  motivoEstado: string;
  fechaEmision: string | null;
}

/** Detalle de envío sanitizado para el Portal Cliente (sin datos internos) */
export interface ClienteEnvioDetalle extends EnvioResumen {
  cliente: ClienteResumen | null;
  ruta: Ruta | null;
  viaje: ViajeResumen | null;
  solicitudId: number | null;
  solicitudCodigo: string | null;
  ppiUsd: number;
  hitos: HitoSeguimiento[];
  tramiteAduanero: TramiteAduanero | null;
  documentos: DocumentoEnvio[];
  gastosFacturables: GastoImprevisto[];
  factura: ClienteFacturaResumen;
  pod: PodEntrega;
}

export interface ClienteSubirDocumentoPayload {
  nombre_archivo: string;
  archivoFile?: File | null;
  archivoReal?: string | null;
}

export interface AlertaResumen {
  id: number;
  tipo: TipoAlerta;
  severidad: AlertaSeverity;
  titulo: string;
  detalle: string;
  referencia: string;
  envioId?: number | null;
  viajeId?: number | null;
  rutaCodigo?: string;
  tiempoRelativo: string;
  fechaHora: string;
  lat?: number;
  lng?: number;
  resuelta: boolean;
}

export interface TableroResumen {
  kpisOperativos: {
    enTransito: number;
    retenidosAduana: number;
    almacenCuarentena: number;
    entregadosPod: number;
  };
  kpisFinancieros: {
    facturadoTotalUsd: number;
    imprevistosFacturablesUsd: number;
    costosInternosUsd: number;
    margenNetoUsd: number;
  };
  viajesEnRuta: ViajeResumen[];
  alertasActivas: AlertaResumen[];
}

export interface TelemetriaGpsPayload {
  id_viaje: number;
  latitud: number;
  longitud: number;
  velocidad_kmh: number;
  duracion_detencion_min?: number;
  simular_bloqueo_vial?: boolean;
  simular_demora_aduana?: boolean;
  canal_aduana_simulado?: CanalAduana;
}

export interface GpsViajeActivo {
  viaje: ViajeResumen;
  ruta: Ruta;
  envios: EnvioResumen[];
  geocercasCorredor: Geocerca[];
  alertasAbiertas: AlertaResumen[];
}

export interface TelemetriaGpsResult {
  timestamp: string;
  viaje: ViajeResumen;
  envios: EnvioResumen[];
  alertasAbiertas: AlertaResumen[];
  latitud: number;
  longitud: number;
  velocidadKmh: number;
  geocercaDetectada: Geocerca | null;
  distanciaGeocercaMasCercanaM: number | null;
  geocercaMasCercana: string | null;
  eventoGeocerca: "ENTRADA" | "SALIDA" | "PERMANENCIA" | "NINGUNO";
  esGeocercaAduana: boolean;
  aduanaActivada: string | null;
  alertasGeneradas: AlertaResumen[];
  hitosGenerados: string[];
  progresoPct: number;
  distanciaRestanteKm: number;
  etaHoras: number | null;
  desvioKm: number;
}
