from django.db import models

from logicorp.models.enums import TipoVinculacion
from logicorp.models.triggers import (
    TRG_CONDUCTOR_BLOQUEAR_EN_RUTA,
    crear_trigger_auditoria,
)


class Conductor(models.Model):
    id_conductor = models.BigAutoField(primary_key=True, db_column="id_conductor")
    nombre_completo = models.CharField(max_length=150)
    licencia = models.CharField(max_length=60, unique=True)
    telefono = models.CharField(max_length=30)
    tipo_vinculacion = models.CharField(
        max_length=20,
        choices=TipoVinculacion.choices,
        default=TipoVinculacion.PROPIO,
    )

    class Meta:
        db_table = "conductor"
        ordering = ["nombre_completo"]
        verbose_name = "Conductor"
        verbose_name_plural = "Conductores"
        triggers = [
            TRG_CONDUCTOR_BLOQUEAR_EN_RUTA,
            crear_trigger_auditoria("conductor", "id_conductor", "licencia"),
        ]

    def __str__(self) -> str:
        return f"{self.nombre_completo} ({self.licencia})"
