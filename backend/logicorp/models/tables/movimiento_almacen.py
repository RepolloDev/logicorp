from decimal import Decimal

from django.db import models
from django.db.models import Q
from django.utils import timezone

from logicorp.models.enums import TipoMovimientoAlmacen
from logicorp.models.tables.bahia_transito import BahiaTransito
from logicorp.models.tables.envio import Envio
from logicorp.models.tables.usuario import Usuario
from logicorp.models.triggers import (
    TRG_MOVIMIENTO_ALMACEN_APLICAR,
    TRG_MOVIMIENTO_ALMACEN_VALIDAR,
)
from logicorp.storage import ruta_comprobante_pod, validar_archivo_subido


class MovimientoAlmacen(models.Model):
    id_movimiento = models.BigAutoField(primary_key=True, db_column="id_movimiento")
    envio = models.ForeignKey(
        Envio,
        on_delete=models.RESTRICT,
        db_column="id_envio",
        related_name="movimientos_almacen",
    )
    bahia = models.ForeignKey(
        BahiaTransito,
        on_delete=models.RESTRICT,
        db_column="id_bahia",
        null=True,
        blank=True,
        related_name="movimientos",
    )
    registrado_por = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        db_column="registrado_por",
        null=True,
        blank=True,
        related_name="movimientos_almacen_registrados",
    )
    tipo_movimiento = models.CharField(max_length=30, choices=TipoMovimientoAlmacen.choices)
    peso_bascula_kg = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    bultos_recibidos = models.PositiveIntegerField(null=True, blank=True)
    precinto_intacto = models.BooleanField(null=True, blank=True)
    ruta_comprobante_entrega = models.FileField(
        upload_to=ruta_comprobante_pod,
        max_length=500,
        null=True,
        blank=True,
        validators=[validar_archivo_subido],
    )
    receptor_entrega = models.CharField(max_length=150, null=True, blank=True)
    observaciones = models.TextField(null=True, blank=True)
    fecha_hora = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "movimiento_almacen"
        ordering = ["-fecha_hora", "-id_movimiento"]
        verbose_name = "Movimiento de almacén"
        verbose_name_plural = "Movimientos de almacén"
        indexes = [
            models.Index(fields=["bahia", "-fecha_hora"], name="idx_mov_almacen_bahia_fecha"),
            models.Index(fields=["envio", "-fecha_hora"], name="idx_mov_almacen_envio_fecha"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(peso_bascula_kg__isnull=True) | Q(peso_bascula_kg__gt=Decimal("0")),
                name="chk_mov_almacen_peso_positivo",
            ),
            models.CheckConstraint(
                condition=Q(bultos_recibidos__isnull=True) | Q(bultos_recibidos__gt=0),
                name="chk_mov_almacen_bultos_positivos",
            ),
        ]
        triggers = [
            TRG_MOVIMIENTO_ALMACEN_VALIDAR,
            TRG_MOVIMIENTO_ALMACEN_APLICAR,
        ]

    def __str__(self) -> str:
        return f"{self.tipo_movimiento} · envío #{self.envio_id}"
