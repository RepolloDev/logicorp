from decimal import Decimal

from django.db import models
from django.db.models import Q
from django.utils import timezone

from logicorp.models.enums import EstadoSolicitud, ModalidadCarga, TipoOperacion
from logicorp.models.tables.cliente import Cliente
from logicorp.models.tables.ruta import Ruta
from logicorp.models.tables.usuario import Usuario
from logicorp.models.triggers import (
    TRG_SOLICITUD_GENERAR_CODIGO,
    TRG_SOLICITUD_VALIDAR_CONSOLIDACION,
    crear_trigger_auditoria,
)


class SolicitudServicio(models.Model):
    id_solicitud = models.BigAutoField(primary_key=True, db_column="id_solicitud")
    cliente = models.ForeignKey(
        Cliente,
        on_delete=models.RESTRICT,
        db_column="id_cliente",
        related_name="solicitudes",
    )
    ruta = models.ForeignKey(
        Ruta,
        on_delete=models.RESTRICT,
        db_column="id_ruta",
        related_name="solicitudes",
    )
    creado_por = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        db_column="creado_por",
        null=True,
        blank=True,
        related_name="solicitudes_creadas",
    )
    codigo = models.CharField(max_length=30, unique=True, blank=True, default="")
    tipo_operacion = models.CharField(max_length=20, choices=TipoOperacion.choices)
    modalidad = models.CharField(max_length=10, choices=ModalidadCarga.choices)
    peso_kg = models.DecimalField(max_digits=10, decimal_places=2)
    cantidad_bultos = models.PositiveIntegerField()
    ppi_usd = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    pi_usd = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    notas_acuerdo = models.TextField(null=True, blank=True)
    motivo_rechazo = models.TextField(null=True, blank=True)
    estado = models.CharField(
        max_length=20,
        choices=EstadoSolicitud.choices,
        default=EstadoSolicitud.ABIERTA,
    )
    fecha_creacion = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "solicitud_servicio"
        ordering = ["-fecha_creacion", "-id_solicitud"]
        verbose_name = "Solicitud de servicio"
        verbose_name_plural = "Solicitudes de servicio"
        constraints = [
            models.CheckConstraint(
                condition=Q(peso_kg__gt=Decimal("0")),
                name="chk_solicitud_peso_positivo",
            ),
            models.CheckConstraint(
                condition=Q(cantidad_bultos__gt=0),
                name="chk_solicitud_bultos_positivos",
            ),
            models.CheckConstraint(
                condition=Q(ppi_usd__isnull=True) | Q(ppi_usd__gte=Decimal("0")),
                name="chk_solicitud_ppi_no_negativo",
            ),
            models.CheckConstraint(
                condition=Q(pi_usd__isnull=True) | Q(pi_usd__gte=Decimal("0")),
                name="chk_solicitud_pi_no_negativo",
            ),
        ]
        triggers = [
            TRG_SOLICITUD_GENERAR_CODIGO,
            TRG_SOLICITUD_VALIDAR_CONSOLIDACION,
            crear_trigger_auditoria("solicitud_servicio", "id_solicitud", "codigo", "estado"),
        ]

    def __str__(self) -> str:
        return f"{self.codigo or 'SOL-PEND'} ({self.estado})"
