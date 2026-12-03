from decimal import Decimal

from django.db import models
from django.db.models import Q
from django.utils import timezone

from logicorp.models.tables.geocerca import Geocerca
from logicorp.models.tables.viaje import Viaje
from logicorp.models.triggers import (
    TRG_PUNTO_GPS_DETECTAR_GEOCERCA,
    TRG_PUNTO_GPS_PROCESAR_TELEMETRIA,
)


class PuntoGps(models.Model):
    id_punto = models.BigAutoField(primary_key=True, db_column="id_punto")
    viaje = models.ForeignKey(
        Viaje,
        on_delete=models.CASCADE,
        db_column="id_viaje",
        related_name="puntos_gps",
    )
    geocerca = models.ForeignKey(
        Geocerca,
        on_delete=models.SET_NULL,
        db_column="id_geocerca",
        null=True,
        blank=True,
        related_name="puntos_gps",
    )
    latitud = models.DecimalField(max_digits=9, decimal_places=6)
    longitud = models.DecimalField(max_digits=9, decimal_places=6)
    velocidad_kmh = models.DecimalField(max_digits=6, decimal_places=2)
    progreso_ruta_pct = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    desvio_km = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    marca_tiempo = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "punto_gps"
        ordering = ["-marca_tiempo", "-id_punto"]
        verbose_name = "Punto GPS"
        verbose_name_plural = "Puntos GPS"
        indexes = [
            models.Index(fields=["viaje", "-marca_tiempo"], name="idx_punto_gps_viaje_tiempo"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(latitud__gte=Decimal("-90")) & Q(latitud__lte=Decimal("90")),
                name="chk_gps_latitud_rango",
            ),
            models.CheckConstraint(
                condition=Q(longitud__gte=Decimal("-180")) & Q(longitud__lte=Decimal("180")),
                name="chk_gps_longitud_rango",
            ),
            models.CheckConstraint(
                condition=Q(velocidad_kmh__gte=Decimal("0")),
                name="chk_gps_velocidad_no_negativa",
            ),
            models.CheckConstraint(
                condition=(
                    Q(progreso_ruta_pct__isnull=True)
                    | (Q(progreso_ruta_pct__gte=Decimal("0")) & Q(progreso_ruta_pct__lte=Decimal("100")))
                ),
                name="chk_gps_progreso_rango",
            ),
            models.CheckConstraint(
                condition=Q(desvio_km__isnull=True) | Q(desvio_km__gte=Decimal("0")),
                name="chk_gps_desvio_no_negativo",
            ),
        ]
        triggers = [
            TRG_PUNTO_GPS_DETECTAR_GEOCERCA,
            TRG_PUNTO_GPS_PROCESAR_TELEMETRIA,
        ]

    def __str__(self) -> str:
        return f"Viaje #{self.viaje_id} ({self.latitud}, {self.longitud})"
