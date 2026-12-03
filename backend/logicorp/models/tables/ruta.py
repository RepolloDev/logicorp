from decimal import Decimal

from django.db import models
from django.db.models import Q

from logicorp.models.triggers import crear_trigger_auditoria


class Ruta(models.Model):
    id_ruta = models.BigAutoField(primary_key=True, db_column="id_ruta")
    codigo = models.CharField(max_length=30, unique=True)
    nombre = models.CharField(max_length=180)
    distancia_km = models.DecimalField(max_digits=8, decimal_places=2)
    tarifa_base_usd = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        db_table = "ruta"
        ordering = ["codigo"]
        verbose_name = "Ruta"
        verbose_name_plural = "Rutas"
        constraints = [
            models.CheckConstraint(
                condition=Q(distancia_km__gt=Decimal("0")),
                name="chk_ruta_distancia_positiva",
            ),
            models.CheckConstraint(
                condition=Q(tarifa_base_usd__gte=Decimal("0")),
                name="chk_ruta_tarifa_no_negativa",
            ),
        ]
        triggers = [
            crear_trigger_auditoria("ruta", "id_ruta", "codigo"),
        ]

    def __str__(self) -> str:
        return f"{self.codigo} · {self.nombre}"
