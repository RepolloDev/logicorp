from decimal import Decimal

from django.db import models
from django.db.models import Q

from logicorp.models.enums import EstadoCamion
from logicorp.models.triggers import (
    TRG_CAMION_BLOQUEAR_EN_RUTA,
    crear_trigger_auditoria,
)


class Camion(models.Model):
    id_camion = models.BigAutoField(primary_key=True, db_column="id_camion")
    placa = models.CharField(max_length=20, unique=True)
    tipo_unidad = models.CharField(max_length=120)
    capacidad_kg = models.DecimalField(max_digits=10, decimal_places=2)
    estado = models.CharField(
        max_length=20,
        choices=EstadoCamion.choices,
        default=EstadoCamion.DISPONIBLE,
    )

    class Meta:
        db_table = "camion"
        ordering = ["placa"]
        verbose_name = "Camión"
        verbose_name_plural = "Camiones"
        constraints = [
            models.CheckConstraint(
                condition=Q(capacidad_kg__gt=Decimal("0")),
                name="chk_camion_capacidad_positiva",
            ),
        ]
        triggers = [
            TRG_CAMION_BLOQUEAR_EN_RUTA,
            crear_trigger_auditoria("camion", "id_camion", "placa", "estado"),
        ]

    def __str__(self) -> str:
        return f"{self.placa} ({self.capacidad_kg} kg)"
