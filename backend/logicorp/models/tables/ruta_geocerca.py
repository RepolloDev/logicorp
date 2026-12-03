from django.db import models
from django.db.models import Q

from logicorp.models.tables.geocerca import Geocerca
from logicorp.models.tables.ruta import Ruta


class RutaGeocerca(models.Model):
    id_ruta_geocerca = models.BigAutoField(primary_key=True, db_column="id_ruta_geocerca")
    ruta = models.ForeignKey(
        Ruta,
        on_delete=models.CASCADE,
        db_column="id_ruta",
        related_name="nodos",
    )
    geocerca = models.ForeignKey(
        Geocerca,
        on_delete=models.RESTRICT,
        db_column="id_geocerca",
        related_name="rutas_asociadas",
    )
    orden = models.PositiveIntegerField()

    class Meta:
        db_table = "ruta_geocerca"
        ordering = ["ruta", "orden"]
        verbose_name = "Nodo de ruta"
        verbose_name_plural = "Nodos de ruta"
        constraints = [
            models.UniqueConstraint(
                fields=["ruta", "geocerca"],
                name="uq_ruta_geocerca_par",
            ),
            models.UniqueConstraint(
                fields=["ruta", "orden"],
                name="uq_ruta_geocerca_orden",
            ),
            models.CheckConstraint(
                condition=Q(orden__gte=1),
                name="chk_ruta_geocerca_orden_minimo",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.ruta.codigo} #{self.orden}: {self.geocerca.codigo}"
