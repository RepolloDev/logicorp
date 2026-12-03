from decimal import Decimal

from django.db import models
from django.db.models import Q

from logicorp.models.enums import EstadoCobroFactura
from logicorp.models.tables.envio import Envio
from logicorp.models.tables.usuario import Usuario
from logicorp.models.triggers import (
    TRG_FACTURA_GENERAR_NUMERO,
    crear_trigger_auditoria,
)


class Factura(models.Model):
    id_factura = models.BigAutoField(primary_key=True, db_column="id_factura")
    envio = models.OneToOneField(
        Envio,
        on_delete=models.RESTRICT,
        db_column="id_envio",
        related_name="factura",
    )
    emitida_por = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        db_column="emitida_por",
        null=True,
        blank=True,
        related_name="facturas_emitidas",
    )
    numero_factura = models.CharField(max_length=40, unique=True, null=True, blank=True)
    precio_acordado_usd = models.DecimalField(max_digits=12, decimal_places=2)
    costo_interno_base_usd = models.DecimalField(max_digits=12, decimal_places=2)
    estado_cobro = models.CharField(
        max_length=20,
        choices=EstadoCobroFactura.choices,
        default=EstadoCobroFactura.PRELIMINAR,
    )
    referencia_pago = models.CharField(max_length=120, null=True, blank=True)
    motivo_estado = models.TextField(null=True, blank=True)
    fecha_emision = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "factura"
        ordering = ["-id_factura"]
        verbose_name = "Factura"
        verbose_name_plural = "Facturas"
        constraints = [
            models.CheckConstraint(
                condition=Q(precio_acordado_usd__gte=Decimal("0")),
                name="chk_factura_precio_no_negativo",
            ),
            models.CheckConstraint(
                condition=Q(costo_interno_base_usd__gte=Decimal("0")),
                name="chk_factura_costo_no_negativo",
            ),
        ]
        triggers = [
            TRG_FACTURA_GENERAR_NUMERO,
            crear_trigger_auditoria("factura", "id_factura", "numero_factura", "estado_cobro"),
        ]

    def __str__(self) -> str:
        return f"{self.numero_factura or f'FAC-PREL-{self.id_factura}'} ({self.estado_cobro})"
