"""Serializers de entrada y salida para el módulo de solicitudes comerciales."""

from decimal import Decimal

from django.core.exceptions import ObjectDoesNotExist, ValidationError as DjangoValidationError
from rest_framework import serializers

from api.core.serializers import iso, num
from logicorp.models import (
    Cliente,
    EstadoSolicitud,
    ModalidadCarga,
    Ruta,
    TipoDocumentoEnvio,
    TipoOperacion,
)
from logicorp.storage import validar_archivo_subido

ESTADOS_EDITABLES_SOLICITUD = (
    (EstadoSolicitud.ABIERTA, EstadoSolicitud.ABIERTA.label),
    (EstadoSolicitud.COTIZADA, EstadoSolicitud.COTIZADA.label),
)


def serializar_solicitud(s) -> dict:
    contrato = None
    try:
        envio = s.envio
        id_envio = envio.id_envio
        contrato = (
            envio.documentos.filter(tipo=TipoDocumentoEnvio.CONTRATO)
            .order_by("-id_documento")
            .first()
        )
    except ObjectDoesNotExist:
        id_envio = None

    return {
        "id_solicitud": s.id_solicitud,
        "codigo": s.codigo,
        "id_cliente": s.cliente_id,
        "cliente_nombre": s.cliente.razon_social,
        "cliente_estado": s.cliente.estado,
        "id_ruta": s.ruta_id,
        "ruta_codigo": s.ruta.codigo,
        "ruta_nombre": s.ruta.nombre,
        "creado_por": s.creado_por_id,
        "creado_por_nombre": s.creado_por.nombre if s.creado_por else None,
        "tipo_operacion": s.tipo_operacion,
        "modalidad": s.modalidad,
        "peso_kg": num(s.peso_kg),
        "cantidad_bultos": s.cantidad_bultos,
        "ppi_usd": num(s.ppi_usd),
        "pi_usd": num(s.pi_usd),
        "notas_acuerdo": s.notas_acuerdo,
        "motivo_rechazo": s.motivo_rechazo,
        "estado": s.estado,
        "fecha_creacion": iso(s.fecha_creacion),
        "id_envio": id_envio,
        "contrato_documento": (
            {
                "id_documento": contrato.id_documento,
                "nombre_archivo": contrato.nombre_archivo,
                "ruta_archivo": contrato.ruta_archivo.name if contrato.ruta_archivo else None,
            }
            if contrato is not None
            else None
        ),
    }


class SolicitudCrearSerializer(serializers.Serializer):
    id_cliente = serializers.IntegerField(min_value=1)
    id_ruta = serializers.IntegerField(min_value=1)
    tipo_operacion = serializers.ChoiceField(choices=TipoOperacion.choices)
    modalidad = serializers.ChoiceField(choices=ModalidadCarga.choices)
    peso_kg = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.01"))
    cantidad_bultos = serializers.IntegerField(min_value=1)
    ppi_usd = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0"), required=False, allow_null=True
    )
    pi_usd = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0"), required=False, allow_null=True
    )
    notas_acuerdo = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    estado = serializers.ChoiceField(
        choices=ESTADOS_EDITABLES_SOLICITUD,
        required=False,
        default=EstadoSolicitud.ABIERTA,
    )

    def validate_id_cliente(self, value: int) -> int:
        if not Cliente.objects.filter(pk=value).exists():
            raise serializers.ValidationError("El cliente indicado no existe.")
        return value

    def validate_id_ruta(self, value: int) -> int:
        if not Ruta.objects.filter(pk=value).exists():
            raise serializers.ValidationError("La ruta indicada no existe.")
        return value


class SolicitudActualizarSerializer(serializers.Serializer):
    id_ruta = serializers.IntegerField(min_value=1, required=False)
    tipo_operacion = serializers.ChoiceField(choices=TipoOperacion.choices, required=False)
    modalidad = serializers.ChoiceField(choices=ModalidadCarga.choices, required=False)
    peso_kg = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.01"), required=False
    )
    cantidad_bultos = serializers.IntegerField(min_value=1, required=False)
    ppi_usd = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0"), required=False, allow_null=True
    )
    pi_usd = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0"), required=False, allow_null=True
    )
    notas_acuerdo = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    estado = serializers.ChoiceField(choices=ESTADOS_EDITABLES_SOLICITUD, required=False)

    def validate_id_ruta(self, value: int) -> int:
        if not Ruta.objects.filter(pk=value).exists():
            raise serializers.ValidationError("La ruta indicada no existe.")
        return value


class ConsolidarSolicitudSerializer(serializers.Serializer):
    precio_acordado_usd = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0"), required=False, allow_null=True
    )
    costo_interno_base_usd = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0"), required=False, allow_null=True
    )
    notas_acuerdo = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    contrato_pdf = serializers.FileField(required=False, allow_null=True)
    motivo = serializers.CharField(max_length=500, required=False, allow_blank=True, allow_null=True)

    def validate_contrato_pdf(self, archivo):
        if archivo is None:
            return None
        try:
            validar_archivo_subido(archivo, solo_pdf=True)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages[0]) from exc
        return archivo
