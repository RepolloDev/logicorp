"""Serializers de entrada y salida (snake_case exacto de PostgreSQL) para almacén CFS."""

from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from api.core.serializers import iso, num
from logicorp.models import BahiaTransito, Envio, TipoMovimientoAlmacen
from logicorp.storage import validar_archivo_subido


def serializar_bahia(b):
    """Serializa una fila de `v_almacen_bahias` (VistaAlmacenBahias)."""
    return {
        "id_bahia": b.id_bahia,
        "recinto_cfs": b.recinto_cfs,
        "codigo_bahia": b.codigo_bahia,
        "estado": b.estado,
        "id_envio": b.id_envio,
        "codigo_seguimiento": b.codigo_seguimiento,
        "envio_estado": b.envio_estado,
        "cliente_nombre": b.cliente_nombre,
        "peso_kg": num(b.peso_kg),
        "cantidad_bultos": b.cantidad_bultos,
        "tramite_aduana_estado": b.tramite_aduana_estado,
        "levantado": bool(b.levantado),
        "motivo_cuarentena": b.motivo_cuarentena,
        "ultimo_movimiento_en": iso(b.ultimo_movimiento_en),
    }


def serializar_cola_item(item):
    """Serializa una fila de `v_almacen_colas` (VistaAlmacenColas)."""
    return {
        "etapa_cola": item.etapa_cola,
        "id_envio": item.id_envio,
        "codigo_seguimiento": item.codigo_seguimiento,
        "cliente_nombre": item.cliente_nombre,
        "ruta_codigo": item.ruta_codigo,
        "destino": item.destino,
        "peso_kg": num(item.peso_kg, 0.0),
        "cantidad_bultos": item.cantidad_bultos,
        "estado": item.estado,
        "canal_aduana": item.canal_aduana,
    }


def serializar_envio_resumen(e):
    """Serializa una fila de `v_envios_resumen` (VistaEnviosResumen)."""
    return {
        "id_envio": e.id_envio,
        "codigo_seguimiento": e.codigo_seguimiento,
        "id_cliente": e.id_cliente,
        "cliente_nombre": e.cliente_nombre,
        "id_ruta": e.id_ruta,
        "ruta_codigo": e.ruta_codigo,
        "origen": e.origen,
        "destino": e.destino,
        "id_viaje": e.id_viaje,
        "viaje_codigo": e.viaje_codigo,
        "tipo_operacion": e.tipo_operacion,
        "modalidad": e.modalidad,
        "peso_kg": num(e.peso_kg, 0.0),
        "cantidad_bultos": e.cantidad_bultos,
        "estado": e.estado,
        "estado_previo_pausa": e.estado_previo_pausa,
        "canal_aduana": e.canal_aduana,
        "estado_tramite_aduana": e.estado_tramite_aduana,
        "horas_en_tramite": num(e.horas_en_tramite),
        "estado_cobro": e.estado_cobro,
        "total_final_usd": num(e.total_final_usd),
        "fecha_creacion": iso(e.fecha_creacion),
    }


def serializar_movimiento(m):
    """Serializa un registro de `movimiento_almacen`."""
    return {
        "id_movimiento": m.id_movimiento,
        "id_envio": m.envio_id,
        "id_bahia": m.bahia_id,
        "registrado_por": m.registrado_por_id,
        "tipo_movimiento": m.tipo_movimiento,
        "peso_bascula_kg": num(m.peso_bascula_kg),
        "bultos_recibidos": m.bultos_recibidos,
        "precinto_intacto": m.precinto_intacto,
        "ruta_comprobante_entrega": m.ruta_comprobante_entrega.name if m.ruta_comprobante_entrega else None,
        "receptor_entrega": m.receptor_entrega,
        "observaciones": m.observaciones,
        "fecha_hora": iso(m.fecha_hora),
    }


def serializar_factura_resumen(f):
    """Serializa una fila de `v_facturas_resumen` (VistaFacturasResumen)."""
    if f is None:
        return None
    return {
        "id_factura": f.id_factura,
        "id_envio": f.id_envio,
        "codigo_seguimiento": f.codigo_seguimiento,
        "id_cliente": f.id_cliente,
        "numero_factura": f.numero_factura,
        "estado_cobro": f.estado_cobro,
        "precio_acordado_usd": num(f.precio_acordado_usd, 0.0),
        "total_imprevistos_facturables_usd": num(f.total_imprevistos_facturables_usd, 0.0),
        "total_final_usd": num(f.total_final_usd, 0.0),
        "costo_interno_base_usd": num(f.costo_interno_base_usd, 0.0),
        "total_gastos_internos_usd": num(f.total_gastos_internos_usd, 0.0),
        "costo_interno_total_usd": num(f.costo_interno_total_usd, 0.0),
        "margen_neto_usd": num(f.margen_neto_usd, 0.0),
        "referencia_pago": f.referencia_pago,
        "motivo_estado": f.motivo_estado,
        "fecha_emision": iso(f.fecha_emision),
    }


class BahiaCrearEditarSerializer(serializers.Serializer):
    recinto_cfs = serializers.CharField(max_length=150)
    codigo_bahia = serializers.CharField(max_length=30)

    def validate_recinto_cfs(self, value):
        limpio = value.strip()
        if not limpio:
            raise serializers.ValidationError("Debes indicar el recinto CFS.")
        return limpio

    def validate_codigo_bahia(self, value):
        limpio = value.strip()
        if not limpio:
            raise serializers.ValidationError("Debes indicar el código de bahía.")
        return limpio


class CheckInSerializer(serializers.Serializer):
    id_envio = serializers.PrimaryKeyRelatedField(queryset=Envio.objects.all(), source="envio")
    id_bahia = serializers.PrimaryKeyRelatedField(
        queryset=BahiaTransito.objects.all(), source="bahia"
    )
    tipo_movimiento = serializers.ChoiceField(
        choices=[
            (TipoMovimientoAlmacen.CHECK_IN_ORIGEN, TipoMovimientoAlmacen.CHECK_IN_ORIGEN),
            (TipoMovimientoAlmacen.CHECK_IN_DESTINO, TipoMovimientoAlmacen.CHECK_IN_DESTINO),
        ]
    )
    peso_bascula_kg = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.01")
    )
    bultos_recibidos = serializers.IntegerField(min_value=1)
    precinto_intacto = serializers.BooleanField()
    observaciones = serializers.CharField(required=False, allow_blank=True, allow_null=True)


class ResolverCuarentenaSerializer(serializers.Serializer):
    resolucion = serializers.ChoiceField(choices=[("liberar", "liberar"), ("cancelar", "cancelar")])
    motivo = serializers.CharField(
        max_length=500,
        error_messages={
            "required": "Debes ingresar el motivo.",
            "blank": "Debes ingresar el motivo.",
            "null": "Debes ingresar el motivo.",
        },
    )


class CheckOutSerializer(serializers.Serializer):
    id_envio = serializers.PrimaryKeyRelatedField(queryset=Envio.objects.all(), source="envio")
    id_bahia = serializers.PrimaryKeyRelatedField(
        queryset=BahiaTransito.objects.all(),
        source="bahia",
        required=False,
        allow_null=True,
    )
    receptor_entrega = serializers.CharField(max_length=150)
    comprobante_entrega = serializers.FileField(required=True)
    observaciones = serializers.CharField(required=False, allow_blank=True, allow_null=True)

    def validate_receptor_entrega(self, value):
        limpio = value.strip()
        if not limpio:
            raise serializers.ValidationError("Debes indicar el receptor de la entrega.")
        return limpio

    def validate_comprobante_entrega(self, archivo):
        try:
            validar_archivo_subido(archivo)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages[0] if exc.messages else str(exc)) from exc
        return archivo
