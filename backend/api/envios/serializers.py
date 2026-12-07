"""Serializers de entrada y salida para el módulo de envíos y su expediente."""

from decimal import Decimal

from django.core.exceptions import ObjectDoesNotExist, ValidationError as DjangoValidationError
from rest_framework import serializers

from api.core.serializers import iso, num
from logicorp.models import (
    CanalAduana,
    Cliente,
    Envio,
    EstadoCobroFactura,
    EstadoTramiteAduana,
    ModalidadCarga,
    ModuloHito,
    Ruta,
    TipoDocumentoAduana,
    TipoDocumentoEnvio,
    TipoOperacion,
    VistaFacturasResumen,
    VistaRutasDetalle,
)
from logicorp.storage import validar_archivo_subido


def _validar_archivo_drf(archivo, *, solo_pdf: bool = False):
    if archivo is None:
        return None
    try:
        validar_archivo_subido(archivo, solo_pdf=solo_pdf)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(exc.messages[0]) from exc
    return archivo


# --------------------------------------------------------------------------------------
# Serializers de salida (snake_case idéntico a PostgreSQL)
# --------------------------------------------------------------------------------------

def serializar_envio_resumen(v) -> dict:
    return {
        "id_envio": v.id_envio,
        "codigo_seguimiento": v.codigo_seguimiento,
        "id_cliente": v.id_cliente,
        "cliente_nombre": v.cliente_nombre,
        "id_ruta": v.id_ruta,
        "ruta_codigo": v.ruta_codigo,
        "origen": v.origen,
        "destino": v.destino,
        "id_viaje": v.id_viaje,
        "viaje_codigo": v.viaje_codigo,
        "tipo_operacion": v.tipo_operacion,
        "modalidad": v.modalidad,
        "peso_kg": num(v.peso_kg),
        "cantidad_bultos": v.cantidad_bultos,
        "estado": v.estado,
        "estado_previo_pausa": v.estado_previo_pausa,
        "canal_aduana": v.canal_aduana,
        "estado_tramite_aduana": v.estado_tramite_aduana,
        "horas_en_tramite": num(v.horas_en_tramite),
        "estado_cobro": v.estado_cobro,
        "total_final_usd": num(v.total_final_usd),
        "fecha_creacion": iso(v.fecha_creacion),
    }


def serializar_envio(e) -> dict:
    return {
        "id_envio": e.id_envio,
        "codigo_seguimiento": e.codigo_seguimiento,
        "id_cliente": e.cliente_id,
        "cliente_nombre": e.cliente.razon_social,
        "cliente_estado": e.cliente.estado,
        "id_solicitud": e.solicitud_id,
        "solicitud_codigo": e.solicitud.codigo if e.solicitud else None,
        "id_ruta": e.ruta_id,
        "id_viaje": e.viaje_id,
        "tipo_operacion": e.tipo_operacion,
        "modalidad": e.modalidad,
        "peso_kg": num(e.peso_kg),
        "cantidad_bultos": e.cantidad_bultos,
        "estado": e.estado,
        "estado_previo_pausa": e.estado_previo_pausa,
        "fecha_creacion": iso(e.fecha_creacion),
    }


def serializar_ruta_envio(ruta_detalle, ruta_fallback) -> dict:
    if ruta_detalle is not None:
        return {
            "id_ruta": ruta_detalle.id_ruta,
            "codigo": ruta_detalle.codigo,
            "nombre": ruta_detalle.nombre,
            "origen": ruta_detalle.origen,
            "destino": ruta_detalle.destino,
            "distancia_km": num(ruta_detalle.distancia_km),
            "tarifa_base_usd": num(ruta_detalle.tarifa_base_usd),
            "cantidad_nodos": ruta_detalle.cantidad_nodos,
            "nodos_codigos": list(ruta_detalle.nodos_codigos or []),
            "puntos_ruta_json": list(ruta_detalle.puntos_ruta_json or []),
        }
    return {
        "id_ruta": ruta_fallback.id_ruta,
        "codigo": ruta_fallback.codigo,
        "nombre": ruta_fallback.nombre,
        "origen": "",
        "destino": "",
        "distancia_km": num(ruta_fallback.distancia_km),
        "tarifa_base_usd": num(ruta_fallback.tarifa_base_usd),
        "cantidad_nodos": 0,
        "nodos_codigos": [],
        "puntos_ruta_json": [],
    }


def serializar_viaje_envio(v) -> dict | None:
    if v is None:
        return None
    return {
        "id_viaje": v.id_viaje,
        "codigo": v.codigo,
        "id_ruta": v.ruta_id,
        "id_camion": v.camion_id,
        "camion_placa": v.camion.placa,
        "id_conductor": v.conductor_id,
        "conductor_nombre": v.conductor.nombre_completo,
        "modalidad": v.modalidad,
        "nro_crt": v.nro_crt,
        "nro_mic_dta": v.nro_mic_dta,
        "fecha_salida": iso(v.fecha_salida),
        "motivo_cancelacion": v.motivo_cancelacion,
        "estado": v.estado,
    }


def serializar_tramite_aduana(ta) -> dict | None:
    if ta is None:
        return None
    return {
        "id_tramite": ta.id_tramite,
        "id_envio": ta.envio_id,
        "aduana": ta.aduana,
        "tipo_documento": ta.tipo_documento,
        "nro_documento": ta.nro_documento,
        "canal": ta.canal,
        "estado": ta.estado,
        "ruta_archivo": ta.ruta_archivo.name if ta.ruta_archivo else None,
        "observaciones": ta.observaciones,
        "fecha_ingreso": iso(ta.fecha_ingreso),
    }


def serializar_documento(d) -> dict:
    return {
        "id_documento": d.id_documento,
        "id_envio": d.envio_id,
        "subido_por": d.subido_por_id,
        "subido_por_nombre": d.subido_por.nombre if d.subido_por else None,
        "tipo": d.tipo,
        "nombre_archivo": d.nombre_archivo,
        "ruta_archivo": d.ruta_archivo.name if d.ruta_archivo else None,
        "visible_cliente": d.visible_cliente,
        "fecha_subida": iso(d.fecha_subida),
    }


def serializar_gasto(g) -> dict:
    return {
        "id_gasto": g.id_gasto,
        "id_envio": g.envio_id,
        "registrado_por": g.registrado_por_id,
        "registrado_por_nombre": g.registrado_por.nombre if g.registrado_por else None,
        "concepto": g.concepto,
        "monto_usd": num(g.monto_usd),
        "es_facturable_cliente": g.es_facturable_cliente,
        "ruta_respaldo": g.ruta_respaldo.name if g.ruta_respaldo else None,
        "fecha_hora": iso(g.fecha_hora),
    }


def serializar_factura_resumen(f) -> dict | None:
    if f is None:
        return None
    return {
        "id_factura": f.id_factura,
        "id_envio": f.id_envio,
        "codigo_seguimiento": f.codigo_seguimiento,
        "id_cliente": f.id_cliente,
        "numero_factura": f.numero_factura,
        "estado_cobro": f.estado_cobro,
        "precio_acordado_usd": num(f.precio_acordado_usd),
        "total_imprevistos_facturables_usd": num(f.total_imprevistos_facturables_usd),
        "total_final_usd": num(f.total_final_usd),
        "costo_interno_base_usd": num(f.costo_interno_base_usd),
        "total_gastos_internos_usd": num(f.total_gastos_internos_usd),
        "costo_interno_total_usd": num(f.costo_interno_total_usd),
        "margen_neto_usd": num(f.margen_neto_usd),
        "referencia_pago": f.referencia_pago,
        "motivo_estado": f.motivo_estado,
        "fecha_emision": iso(f.fecha_emision),
    }


def serializar_movimiento_almacen(m) -> dict:
    return {
        "id_movimiento": m.id_movimiento,
        "id_envio": m.envio_id,
        "id_bahia": m.bahia_id,
        "recinto_cfs": m.bahia.recinto_cfs if m.bahia else None,
        "codigo_bahia": m.bahia.codigo_bahia if m.bahia else None,
        "registrado_por": m.registrado_por_id,
        "registrado_por_nombre": m.registrado_por.nombre if m.registrado_por else None,
        "tipo_movimiento": m.tipo_movimiento,
        "peso_bascula_kg": num(m.peso_bascula_kg),
        "bultos_recibidos": m.bultos_recibidos,
        "precinto_intacto": m.precinto_intacto,
        "ruta_comprobante_entrega": (
            m.ruta_comprobante_entrega.name if m.ruta_comprobante_entrega else None
        ),
        "receptor_entrega": m.receptor_entrega,
        "observaciones": m.observaciones,
        "fecha_hora": iso(m.fecha_hora),
    }


def serializar_hito(h) -> dict:
    return {
        "id_hito": h.id_hito,
        "id_envio": h.envio_id,
        "id_usuario": h.usuario_id,
        "usuario_nombre": h.usuario.nombre if h.usuario else None,
        "modulo": h.modulo,
        "origen_hito": h.origen_hito,
        "descripcion": h.descripcion,
        "visible_cliente": h.visible_cliente,
        "fecha_hora": iso(h.fecha_hora),
    }


def serializar_expediente(envio_o_id) -> dict:
    qs = Envio.objects.select_related(
        "cliente",
        "solicitud",
        "ruta",
        "viaje__camion",
        "viaje__conductor",
        "tramite_aduanero",
    ).prefetch_related(
        "documentos__subido_por",
        "gastos__registrado_por",
        "movimientos_almacen__bahia",
        "movimientos_almacen__registrado_por",
        "hitos__usuario",
    )
    if isinstance(envio_o_id, Envio):
        envio = qs.get(pk=envio_o_id.pk)
    else:
        envio = qs.get(pk=envio_o_id)

    ruta_detalle = VistaRutasDetalle.objects.filter(id_ruta=envio.ruta_id).first()
    factura_resumen = VistaFacturasResumen.objects.filter(id_envio=envio.id_envio).first()
    try:
        tramite = envio.tramite_aduanero
    except ObjectDoesNotExist:
        tramite = None

    return {
        "envio": serializar_envio(envio),
        "ruta": serializar_ruta_envio(ruta_detalle, envio.ruta),
        "viaje": serializar_viaje_envio(envio.viaje),
        "tramite_aduanero": serializar_tramite_aduana(tramite),
        "documentos": [serializar_documento(d) for d in envio.documentos.all()],
        "gastos": [serializar_gasto(g) for g in envio.gastos.all()],
        "factura": serializar_factura_resumen(factura_resumen),
        "movimientos_almacen": [
            serializar_movimiento_almacen(m) for m in envio.movimientos_almacen.all()
        ],
        "hitos": [serializar_hito(h) for h in envio.hitos.all()],
    }


# --------------------------------------------------------------------------------------
# Serializers de entrada
# --------------------------------------------------------------------------------------

class EnvioCrearSerializer(serializers.Serializer):
    id_cliente = serializers.IntegerField(min_value=1)
    id_ruta = serializers.IntegerField(min_value=1)
    tipo_operacion = serializers.ChoiceField(choices=TipoOperacion.choices)
    modalidad = serializers.ChoiceField(choices=ModalidadCarga.choices)
    peso_kg = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.01"))
    cantidad_bultos = serializers.IntegerField(min_value=1)
    precio_acordado_usd = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0")
    )
    costo_interno_base_usd = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0")
    )
    contrato_pdf = serializers.FileField(required=False, allow_null=True)
    motivo = serializers.CharField(max_length=500, required=False, allow_blank=True, allow_null=True)

    def validate_id_cliente(self, value: int) -> int:
        if not Cliente.objects.filter(pk=value).exists():
            raise serializers.ValidationError("El cliente indicado no existe.")
        return value

    def validate_id_ruta(self, value: int) -> int:
        if not Ruta.objects.filter(pk=value).exists():
            raise serializers.ValidationError("La ruta indicada no existe.")
        return value

    def validate_contrato_pdf(self, archivo):
        return _validar_archivo_drf(archivo, solo_pdf=True)


class HitoCrearSerializer(serializers.Serializer):
    modulo = serializers.ChoiceField(choices=ModuloHito.choices)
    descripcion = serializers.CharField(max_length=1000)
    visible_cliente = serializers.BooleanField(required=False, default=True)


class AduanaPutSerializer(serializers.Serializer):
    aduana = serializers.CharField(max_length=150)
    tipo_documento = serializers.ChoiceField(choices=TipoDocumentoAduana.choices)
    nro_documento = serializers.CharField(max_length=60)
    canal = serializers.ChoiceField(choices=CanalAduana.choices)
    estado = serializers.ChoiceField(choices=EstadoTramiteAduana.choices)
    observaciones = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    archivo_pdf = serializers.FileField(required=False, allow_null=True)

    def validate_archivo_pdf(self, archivo):
        return _validar_archivo_drf(archivo, solo_pdf=True)


class DocumentoCrearSerializer(serializers.Serializer):
    tipo = serializers.ChoiceField(choices=TipoDocumentoEnvio.choices)
    nombre_archivo = serializers.CharField(max_length=180, required=False, allow_blank=True)
    visible_cliente = serializers.BooleanField(required=False, default=True)
    archivo_pdf = serializers.FileField()

    def validate_archivo_pdf(self, archivo):
        return _validar_archivo_drf(archivo, solo_pdf=False)


class DocumentoActualizarSerializer(serializers.Serializer):
    tipo = serializers.ChoiceField(choices=TipoDocumentoEnvio.choices, required=False)
    nombre_archivo = serializers.CharField(max_length=180, required=False)
    visible_cliente = serializers.BooleanField(required=False)
    archivo_pdf = serializers.FileField(required=False, allow_null=True)

    def validate_archivo_pdf(self, archivo):
        return _validar_archivo_drf(archivo, solo_pdf=False)


class GastoCrearSerializer(serializers.Serializer):
    concepto = serializers.CharField(max_length=200)
    monto_usd = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0.01")
    )
    es_facturable_cliente = serializers.BooleanField(required=False, default=False)
    archivo_respaldo = serializers.FileField(required=False, allow_null=True)

    def validate_archivo_respaldo(self, archivo):
        return _validar_archivo_drf(archivo, solo_pdf=False)


class GastoActualizarSerializer(serializers.Serializer):
    concepto = serializers.CharField(max_length=200, required=False)
    monto_usd = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0.01"), required=False
    )
    es_facturable_cliente = serializers.BooleanField(required=False)
    archivo_respaldo = serializers.FileField(required=False, allow_null=True)

    def validate_archivo_respaldo(self, archivo):
        return _validar_archivo_drf(archivo, solo_pdf=False)


class FacturaEstadoSerializer(serializers.Serializer):
    estado_cobro = serializers.ChoiceField(choices=EstadoCobroFactura.choices)
    referencia_pago = serializers.CharField(
        max_length=120, required=False, allow_blank=True, allow_null=True
    )
    motivo = serializers.CharField(max_length=500, required=False, allow_blank=True, allow_null=True)
