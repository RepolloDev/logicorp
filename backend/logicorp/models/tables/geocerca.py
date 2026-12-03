from decimal import Decimal

from django.db import models
from django.db.models import Q

from logicorp.models.enums import TipoZonaGeocerca
from logicorp.models.triggers import crear_trigger_auditoria


class Geocerca(models.Model):
    id_geocerca = models.BigAutoField(primary_key=True, db_column="id_geocerca")
    codigo = models.CharField(max_length=30, unique=True)
    nombre_zona = models.CharField(max_length=150)
    tipo_zona = models.CharField(max_length=20, choices=TipoZonaGeocerca.choices)
    ciudad_pais = models.CharField(max_length=100)
    categoria_operativa = models.CharField(max_length=120, null=True, blank=True)
    latitud_centro = models.DecimalField(max_digits=9, decimal_places=6)
    longitud_centro = models.DecimalField(max_digits=9, decimal_places=6)
    radio_metros = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        db_table = "geocerca"
        ordering = ["codigo"]
        verbose_name = "Geocerca"
        verbose_name_plural = "Geocercas"
        constraints = [
            models.CheckConstraint(
                condition=Q(latitud_centro__gte=Decimal("-90")) & Q(latitud_centro__lte=Decimal("90")),
                name="chk_geocerca_latitud_rango",
            ),
            models.CheckConstraint(
                condition=Q(longitud_centro__gte=Decimal("-180")) & Q(longitud_centro__lte=Decimal("180")),
                name="chk_geocerca_longitud_rango",
            ),
            models.CheckConstraint(
                condition=Q(radio_metros__gte=Decimal("50")),
                name="chk_geocerca_radio_minimo",
            ),
        ]
        triggers = [
            crear_trigger_auditoria("geocerca", "id_geocerca", "codigo"),
        ]

    def __str__(self) -> str:
        return f"{self.codigo} · {self.nombre_zona}"
