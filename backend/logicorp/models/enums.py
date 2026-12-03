from django.db import models


class RolUsuario(models.TextChoices):
    ADMIN = "admin", "Administrador"
    OPERADOR_INTERNO = "operador_interno", "Operador interno"
    OPERADOR_ALMACEN = "operador_almacen", "Operador de almacén"
    GERENTE = "gerente", "Gerente"
    CLIENTE = "cliente", "Cliente"


class EstadoCliente(models.TextChoices):
    ACTIVO = "Activo", "Activo"
    PAUSADO = "Pausado", "Pausado"
    BAJA = "Baja", "Baja"


class TipoOperacion(models.TextChoices):
    IMPORTACION = "Importacion", "Importación"
    EXPORTACION = "Exportacion", "Exportación"


class ModalidadCarga(models.TextChoices):
    FCL = "FCL", "FCL (Contenedor completo)"
    LCL = "LCL", "LCL (Carga consolidada)"


class EstadoSolicitud(models.TextChoices):
    ABIERTA = "Abierta", "Abierta"
    COTIZADA = "Cotizada", "Cotizada"
    CONSOLIDADA = "Consolidada", "Consolidada"
    RECHAZADA = "Rechazada", "Rechazada"


class EstadoEnvio(models.TextChoices):
    REGISTRADO = "Registrado", "Registrado"
    VERIFICADO_ORIGEN = "VerificadoOrigen", "Verificado en origen"
    EN_PAUSA = "EnPausa", "En pausa"
    EN_TRANSITO = "EnTransito", "En tránsito"
    EN_ADUANA = "EnAduana", "En aduana"
    RETENIDO_ADUANA = "RetenidoAduana", "Retenido en aduana"
    LIBERADO_ADUANA = "LiberadoAduana", "Liberado aduana"
    EN_ALMACEN = "EnAlmacen", "En almacén"
    CUARENTENA = "Cuarentena", "Cuarentena"
    ENTREGADO_POD = "EntregadoPOD", "Entregado POD"
    CANCELADO = "Cancelado", "Cancelado"


class EstadoCamion(models.TextChoices):
    DISPONIBLE = "Disponible", "Disponible"
    EN_RUTA = "En Ruta", "En Ruta"
    MANTENIMIENTO = "Mantenimiento", "Mantenimiento"


class TipoVinculacion(models.TextChoices):
    PROPIO = "Propio", "Propio"
    AGREGADO = "Agregado", "Agregado"


class EstadoViaje(models.TextChoices):
    PROGRAMADO = "Programado", "Programado"
    EN_RUTA = "En Ruta", "En Ruta"
    FINALIZADO = "Finalizado", "Finalizado"
    CANCELADO = "Cancelado", "Cancelado"


class TipoZonaGeocerca(models.TextChoices):
    PUERTO = "Puerto", "Puerto"
    FRONTERA = "Frontera", "Frontera"
    ALMACEN = "Almacen", "Almacén"
    CONTROL = "Control", "Control"


class TipoDocumentoAduana(models.TextChoices):
    DIM = "DIM", "DIM (Importación)"
    DEX = "DEX", "DEX (Exportación)"


class CanalAduana(models.TextChoices):
    PENDIENTE = "Pendiente", "Pendiente"
    VERDE = "Verde", "Verde"
    AMARILLO = "Amarillo", "Amarillo"
    ROJO = "Rojo", "Rojo"


class EstadoTramiteAduana(models.TextChoices):
    EN_TRANSITO = "En Transito Aduanero", "En Tránsito Aduanero"
    EN_RECINTO = "En Recinto", "En Recinto"
    OBSERVADO = "Observado", "Observado"
    LIBERADO = "Liberado / Levante", "Liberado / Levante"


class TipoDocumentoEnvio(models.TextChoices):
    CONTRATO = "contrato", "Contrato"
    DOC_CLIENTE = "doc_cliente", "Documento del cliente"
    OTRO = "otro", "Otro"


class EstadoCobroFactura(models.TextChoices):
    PRELIMINAR = "Preliminar", "Preliminar"
    EMITIDA = "Emitida", "Emitida"
    PAGADA = "Pagada", "Pagada"
    ANULADA = "Anulada", "Anulada"


class EstadoBahia(models.TextChoices):
    LIBRE = "Libre", "Libre"
    OCUPADA = "Ocupada", "Ocupada"
    CUARENTENA = "Cuarentena", "Cuarentena"


class TipoMovimientoAlmacen(models.TextChoices):
    CHECK_IN_ORIGEN = "Check-in Origen", "Check-in Origen"
    SALIDA_A_RUTA = "Salida a Ruta", "Salida a Ruta"
    CHECK_IN_DESTINO = "Check-in Destino", "Check-in Destino"
    CHECK_OUT_POD = "Check-out POD", "Check-out POD"


class ModuloHito(models.TextChoices):
    COMERCIAL = "Comercial", "Comercial"
    TRANSPORTE = "Transporte", "Transporte"
    GPS = "GPS", "GPS"
    ADUANAS = "Aduanas", "Aduanas"
    ALMACEN = "Almacen", "Almacén"
    FINANZAS = "Finanzas", "Finanzas"


class OrigenHito(models.TextChoices):
    AUTOMATICO = "Automatico", "Automático"
    MANUAL = "Manual", "Manual"


class TipoAlerta(models.TextChoices):
    DEMORA_ADUANA = "DemoraAduana", "Demora en aduana"
    DETENCION_PROLONGADA = "DetencionProlongada", "Detención prolongada"
    BLOQUEO_VIAL = "BloqueoVial", "Bloqueo vial / Desvío"
    CUARENTENA_ALMACEN = "CuarentenaAlmacen", "Cuarentena en almacén"


class SeveridadAlerta(models.TextChoices):
    BAJA = "Baja", "Baja"
    MEDIA = "Media", "Media"
    ALTA = "Alta", "Alta"
