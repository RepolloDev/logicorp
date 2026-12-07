"""Serializers de entrada y salida sanitizada del Portal Cliente en `snake_case`."""

from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from api.core.serializers import iso, num
from logicorp.models import ModalidadCarga, TipoOperacion
from logicorp.storage import validar_archivo_subido


# --------------------------------------------------------------------------------------
# Salida (estrictamente sanitizada: nunca expone pi_usd, costos internos ni márgenes)
# --------------------------------------------------------------------------------------

def serializar_perfil_cliente(c) -> dict:
    return {
        "id_cliente": c.id_cliente,
        "razon_social": c.razon_social,
        "nit_rut": c.nit_rut,
        "telefono": c.telefono,
        "correo_contacto": c.correo_contacto,
        "direccion": c.direccion,
        "estado": c.estado,
        "creado_en": iso(c.creado_en),
    }


def serializar_cliente_envio(e) -> dict:
    """`e` es una fila de VistaClienteEnvios (`v_cliente_envios`)."""
    return {
        "id_envio": e.id_envio,
        "id_cliente": e.id_cliente,
        "codigo_seguimiento": e.codigo_seguimiento,
        "ruta_codigo": e.ruta_codigo,
        "origen": e.origen,
        "destino": e.destino,
        "tipo_operacion": e.tipo_operacion,
        "modalidad": e.modalidad,
        "peso_kg": num(e.peso_kg, 0),
        "cantidad_bultos": e.cantidad_bultos,
        "estado": e.estado,
        "canal_aduana": e.canal_aduana,
        "estado_tramite_aduana": e.estado_tramite_aduana,
        "numero_factura": e.numero_factura,
        "estado_cobro": e.estado_cobro,
        "precio_acordado_usd": num(e.precio_acordado_usd),
        "total_imprevistos_facturables_usd": num(e.total_imprevistos_facturables_usd),
        "total_final_usd": num(e.total_final_usd),
        "entregado": e.entregado,
        "receptor_entrega": e.receptor_entrega,
        "fecha_entrega": iso(e.fecha_entrega),
        "fecha_creacion": iso(e.fecha_creacion),
    }


def serializar_cliente_viaje(v, envio_ids_cliente) -> dict:
    """`v` es una fila de VistaViajesResumen (`v_viajes_resumen`), limitada a envíos del cliente."""
    return {
        "id_viaje": v.id_viaje,
        "codigo": v.codigo,
        "estado": v.estado,
        "modalidad": v.modalidad,
        "nro_crt": v.nro_crt,
        "nro_mic_dta": v.nro_mic_dta,
        "fecha_salida": iso(v.fecha_salida),
        "id_ruta": v.id_ruta,
        "ruta_codigo": v.ruta_codigo,
        "ruta_nombre": v.ruta_nombre,
        "camion_placa": v.camion_placa,
        "conductor_nombre": v.conductor_nombre,
        "envio_ids": list(envio_ids_cliente),
        "ultima_latitud": num(v.ultima_latitud),
        "ultima_longitud": num(v.ultima_longitud),
        "ultima_velocidad_kmh": num(v.ultima_velocidad_kmh),
        "progreso_ruta_pct": num(v.progreso_ruta_pct),
        "desvio_km": num(v.desvio_km),
        "eta_horas": num(v.eta_horas),
        "geocerca_actual_codigo": v.geocerca_actual_codigo,
        "geocerca_actual_nombre": v.geocerca_actual_nombre,
        "ultima_marca_tiempo": iso(v.ultima_marca_tiempo),
    }


def serializar_cliente_solicitud(s) -> dict:
    """`s` es SolicitudServicio con select_related('ruta'). Nunca incluye `pi_usd`."""
    return {
        "id_solicitud": s.id_solicitud,
        "id_cliente": s.cliente_id,
        "id_ruta": s.ruta_id,
        "ruta_codigo": s.ruta.codigo if s.ruta_id else None,
        "ruta_nombre": s.ruta.nombre if s.ruta_id else None,
        "codigo": s.codigo,
        "tipo_operacion": s.tipo_operacion,
        "modalidad": s.modalidad,
        "peso_kg": num(s.peso_kg, 0),
        "cantidad_bultos": s.cantidad_bultos,
        "ppi_usd": num(s.ppi_usd),
        "notas_acuerdo": s.notas_acuerdo,
        "motivo_rechazo": s.motivo_rechazo,
        "estado": s.estado,
        "fecha_creacion": iso(s.fecha_creacion),
    }


def serializar_ruta_cliente(r) -> dict:
    """`r` es una fila de VistaRutasDetalle (`v_rutas_detalle`)."""
    return {
        "id_ruta": r.id_ruta,
        "codigo": r.codigo,
        "nombre": r.nombre,
        "origen": r.origen,
        "destino": r.destino,
        "distancia_km": num(r.distancia_km, 0),
        "cantidad_nodos": r.cantidad_nodos,
        "nodos_codigos": list(r.nodos_codigos or []),
        "puntos_ruta_json": r.puntos_ruta_json or [],
    }


def serializar_tramite_aduanero_cliente(t) -> dict | None:
    if t is None:
        return None
    return {
        "id_tramite": t.id_tramite,
        "id_envio": t.envio_id,
        "aduana": t.aduana,
        "tipo_documento": t.tipo_documento,
        "nro_documento": t.nro_documento,
        "canal": t.canal,
        "estado": t.estado,
        "ruta_archivo": t.ruta_archivo.url if t.ruta_archivo else None,
        "observaciones": t.observaciones,
        "fecha_ingreso": iso(t.fecha_ingreso),
    }


def serializar_hito_cliente(h) -> dict:
    return {
        "id_hito": h.id_hito,
        "id_envio": h.envio_id,
        "modulo": h.modulo,
        "origen_hito": h.origen_hito,
        "descripcion": h.descripcion,
        "visible_cliente": h.visible_cliente,
        "fecha_hora": iso(h.fecha_hora),
    }


def serializar_documento_cliente(d) -> dict:
    return {
        "id_documento": d.id_documento,
        "id_envio": d.envio_id,
        "tipo": d.tipo,
        "nombre_archivo": d.nombre_archivo,
        "ruta_archivo": d.ruta_archivo.url if d.ruta_archivo else None,
        "visible_cliente": d.visible_cliente,
        "fecha_subida": iso(d.fecha_subida),
    }


def serializar_gasto_cliente(g) -> dict:
    """Solo se invoca sobre gastos con `es_facturable_cliente=True`."""
    return {
        "id_gasto": g.id_gasto,
        "id_envio": g.envio_id,
        "concepto": g.concepto,
        "monto_usd": num(g.monto_usd, 0),
        "es_facturable_cliente": g.es_facturable_cliente,
        "ruta_respaldo": g.ruta_respaldo.url if g.ruta_respaldo else None,
        "fecha_hora": iso(g.fecha_hora),
    }


def serializar_movimiento_almacen_cliente(m) -> dict:
    return {
        "id_movimiento": m.id_movimiento,
        "id_envio": m.envio_id,
        "tipo_movimiento": m.tipo_movimiento,
        "peso_bascula_kg": num(m.peso_bascula_kg),
        "bultos_recibidos": m.bultos_recibidos,
        "precinto_intacto": m.precinto_intacto,
        "receptor_entrega": m.receptor_entrega,
        "ruta_comprobante_entrega": (
            m.ruta_comprobante_entrega.url if m.ruta_comprobante_entrega else None
        ),
        "fecha_hora": iso(m.fecha_hora),
    }


# --------------------------------------------------------------------------------------
# Entrada
# --------------------------------------------------------------------------------------

class CrearSolicitudClienteSerializer(serializers.Serializer):
    id_ruta = serializers.IntegerField(min_value=1)
    tipo_operacion = serializers.ChoiceField(choices=TipoOperacion.choices)
    modalidad = serializers.ChoiceField(choices=ModalidadCarga.choices)
    peso_kg = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.01"),
    )
    cantidad_bultos = serializers.IntegerField(min_value=1)
    notas_acuerdo = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        default=None,
    )


class ActualizarSolicitudClienteSerializer(serializers.Serializer):
    id_ruta = serializers.IntegerField(min_value=1, required=False)
    tipo_operacion = serializers.ChoiceField(choices=TipoOperacion.choices, required=False)
    modalidad = serializers.ChoiceField(choices=ModalidadCarga.choices, required=False)
    peso_kg = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.01"),
        required=False,
    )
    cantidad_bultos = serializers.IntegerField(min_value=1, required=False)
    notas_acuerdo = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
    )


class SubirDocumentoClienteSerializer(serializers.Serializer):
    nombre_archivo = serializers.CharField(max_length=180)
    archivo_pdf = serializers.FileField()

    def validate_archivo_pdf(self, archivo):
        try:
            validar_archivo_subido(archivo, solo_pdf=True)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return archivo
