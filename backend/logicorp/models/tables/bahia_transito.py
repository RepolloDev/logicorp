from django.db import models

from logicorp.models.enums import EstadoBahia


class BahiaTransito(models.Model):
    id_bahia = models.BigAutoField(primary_key=True, db_column="id_bahia")
    recinto_cfs = models.CharField(max_length=150)
    codigo_bahia = models.CharField(max_length=30)
    estado = models.CharField(
        max_length=20,
        choices=EstadoBahia.choices,
        default=EstadoBahia.LIBRE,
    )

    class Meta:
        db_table = "bahia_transito"
        ordering = ["recinto_cfs", "codigo_bahia"]
        verbose_name = "Bahía de tránsito"
        verbose_name_plural = "Bahías de tránsito"
        constraints = [
            models.UniqueConstraint(
                fields=["recinto_cfs", "codigo_bahia"],
                name="uq_bahia_recinto_codigo",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.recinto_cfs} · {self.codigo_bahia} ({self.estado})"
