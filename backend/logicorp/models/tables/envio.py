from decimal import Decimal

from django.db import models
from django.db.models import Q
from django.utils import timezone

from logicorp.models.enums import EstadoEnvio, ModalidadCarga, TipoOperacion
from logicorp.models.tables.cliente import Cliente
from logicorp.models.tables.ruta import Ruta
from logicorp.models.tables.solicitud_servicio import SolicitudServicio
from logicorp.models.tables.viaje import Viaje
from logicorp.models.triggers import (
    TRG_ENVIO_GENERAR_CODIGO,
    TRG_ENVIO_VALIDAR_REGLAS,
    crear_trigger_auditoria,
)


class Envio(models.Model):
    id_envio = models.BigAutoField(primary_key=True, db_column="id_envio")
    cliente = models.ForeignKey(
        Cliente,
        on_delete=models.RESTRICT,
        db_column="id_cliente",
        related_name="envios",
    )
    solicitud = models.OneToOneField(
        SolicitudServicio,
        on_delete=models.SET_NULL,
        db_column="id_solicitud",
        null=True,
        blank=True,
        related_name="envio",
    )
    ruta = models.ForeignKey(
        Ruta,
        on_delete=models.RESTRICT,
        db_column="id_ruta",
        related_name="envios",
    )
    viaje = models.ForeignKey(
        Viaje,
        on_delete=models.SET_NULL,
        db_column="id_viaje",
        null=True,
        blank=True,
        related_name="envios",
    )
    codigo_seguimiento = models.CharField(max_length=30, unique=True, blank=True, default="")
    tipo_operacion = models.CharField(max_length=20, choices=TipoOperacion.choices)
    modalidad = models.CharField(max_length=10, choices=ModalidadCarga.choices)
    peso_kg = models.DecimalField(max_digits=10, decimal_places=2)
    cantidad_bultos = models.PositiveIntegerField()
    estado = models.CharField(
        max_length=25,
        choices=EstadoEnvio.choices,
        default=EstadoEnvio.REGISTRADO,
    )
    estado_previo_pausa = models.CharField(
        max_length=25,
        choices=EstadoEnvio.choices,
        null=True,
        blank=True,
    )
    fecha_creacion = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "envio"
        ordering = ["-fecha_creacion", "-id_envio"]
        verbose_name = "Envío"
        verbose_name_plural = "Envíos"
        indexes = [
            models.Index(fields=["estado"], name="idx_envio_estado"),
            models.Index(fields=["viaje"], name="idx_envio_viaje"),
            models.Index(fields=["cliente", "estado"], name="idx_envio_cliente_estado"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(peso_kg__gt=Decimal("0")),
                name="chk_envio_peso_positivo",
            ),
            models.CheckConstraint(
                condition=Q(cantidad_bultos__gt=0),
                name="chk_envio_bultos_positivos",
            ),
            models.CheckConstraint(
                condition=(
                    Q(estado_previo_pausa__isnull=True)
                    | Q(estado_previo_pausa__in=[EstadoEnvio.REGISTRADO, EstadoEnvio.VERIFICADO_ORIGEN])
                ),
                name="chk_envio_estado_previo_pausa_valido",
            ),
        ]
        triggers = [
            TRG_ENVIO_GENERAR_CODIGO,
            TRG_ENVIO_VALIDAR_REGLAS,
            crear_trigger_auditoria("envio", "id_envio", "codigo_seguimiento", "estado"),
        ]

    def __str__(self) -> str:
        return f"{self.codigo_seguimiento or 'LGC-PEND'} ({self.estado})"
