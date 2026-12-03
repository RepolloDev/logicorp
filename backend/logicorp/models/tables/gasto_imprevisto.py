from decimal import Decimal

from django.db import models
from django.db.models import Q
from django.utils import timezone

from logicorp.models.tables.envio import Envio
from logicorp.models.tables.usuario import Usuario
from logicorp.models.triggers import TRG_GASTO_VALIDAR_RESPALDO
from logicorp.storage import ruta_respaldo_gasto, validar_archivo_subido


class GastoImprevisto(models.Model):
    id_gasto = models.BigAutoField(primary_key=True, db_column="id_gasto")
    envio = models.ForeignKey(
        Envio,
        on_delete=models.CASCADE,
        db_column="id_envio",
        related_name="gastos",
    )
    registrado_por = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        db_column="registrado_por",
        null=True,
        blank=True,
        related_name="gastos_registrados",
    )
    concepto = models.CharField(max_length=200)
    monto_usd = models.DecimalField(max_digits=12, decimal_places=2)
    es_facturable_cliente = models.BooleanField(default=False)
    ruta_respaldo = models.FileField(
        upload_to=ruta_respaldo_gasto,
        max_length=500,
        null=True,
        blank=True,
        validators=[validar_archivo_subido],
    )
    fecha_hora = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "gasto_imprevisto"
        ordering = ["-fecha_hora", "-id_gasto"]
        verbose_name = "Gasto imprevisto"
        verbose_name_plural = "Gastos imprevistos"
        constraints = [
            models.CheckConstraint(
                condition=Q(monto_usd__gt=Decimal("0")),
                name="chk_gasto_monto_positivo",
            ),
        ]
        triggers = [
            TRG_GASTO_VALIDAR_RESPALDO,
        ]

    def __str__(self) -> str:
        return f"{self.concepto} (${self.monto_usd})"
