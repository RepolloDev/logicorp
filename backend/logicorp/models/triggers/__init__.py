from logicorp.models.triggers.auditoria import crear_trigger_auditoria
from logicorp.models.triggers.camion_bloquear_en_ruta import TRG_CAMION_BLOQUEAR_EN_RUTA
from logicorp.models.triggers.conductor_bloquear_en_ruta import TRG_CONDUCTOR_BLOQUEAR_EN_RUTA
from logicorp.models.triggers.envio_generar_codigo import TRG_ENVIO_GENERAR_CODIGO
from logicorp.models.triggers.envio_validar_reglas import TRG_ENVIO_VALIDAR_REGLAS
from logicorp.models.triggers.factura_generar_numero import TRG_FACTURA_GENERAR_NUMERO
from logicorp.models.triggers.gasto_validar_respaldo import TRG_GASTO_VALIDAR_RESPALDO
from logicorp.models.triggers.movimiento_almacen_aplicar import TRG_MOVIMIENTO_ALMACEN_APLICAR
from logicorp.models.triggers.movimiento_almacen_validar import TRG_MOVIMIENTO_ALMACEN_VALIDAR
from logicorp.models.triggers.punto_gps_detectar_geocerca import TRG_PUNTO_GPS_DETECTAR_GEOCERCA
from logicorp.models.triggers.punto_gps_procesar_telemetria import TRG_PUNTO_GPS_PROCESAR_TELEMETRIA
from logicorp.models.triggers.solicitud_generar_codigo import TRG_SOLICITUD_GENERAR_CODIGO
from logicorp.models.triggers.solicitud_validar_consolidacion import TRG_SOLICITUD_VALIDAR_CONSOLIDACION
from logicorp.models.triggers.tramite_aduanero_sincronizar import TRG_TRAMITE_ADUANERO_SINCRONIZAR
from logicorp.models.triggers.tramite_aduanero_validar import TRG_TRAMITE_ADUANERO_VALIDAR
from logicorp.models.triggers.viaje_generar_codigo import TRG_VIAJE_GENERAR_CODIGO
from logicorp.models.triggers.viaje_sincronizar_flota_envios import TRG_VIAJE_SINCRONIZAR_FLOTA_Y_ENVIOS

__all__ = [
    "TRG_CAMION_BLOQUEAR_EN_RUTA",
    "TRG_CONDUCTOR_BLOQUEAR_EN_RUTA",
    "TRG_ENVIO_GENERAR_CODIGO",
    "TRG_ENVIO_VALIDAR_REGLAS",
    "TRG_FACTURA_GENERAR_NUMERO",
    "TRG_GASTO_VALIDAR_RESPALDO",
    "TRG_MOVIMIENTO_ALMACEN_APLICAR",
    "TRG_MOVIMIENTO_ALMACEN_VALIDAR",
    "TRG_PUNTO_GPS_DETECTAR_GEOCERCA",
    "TRG_PUNTO_GPS_PROCESAR_TELEMETRIA",
    "TRG_SOLICITUD_GENERAR_CODIGO",
    "TRG_SOLICITUD_VALIDAR_CONSOLIDACION",
    "TRG_TRAMITE_ADUANERO_SINCRONIZAR",
    "TRG_TRAMITE_ADUANERO_VALIDAR",
    "TRG_VIAJE_GENERAR_CODIGO",
    "TRG_VIAJE_SINCRONIZAR_FLOTA_Y_ENVIOS",
    "crear_trigger_auditoria",
]
