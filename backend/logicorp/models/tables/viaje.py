from django.db import models

from logicorp.models.enums import EstadoViaje, ModalidadCarga
from logicorp.models.tables.camion import Camion
from logicorp.models.tables.conductor import Conductor
from logicorp.models.tables.ruta import Ruta
from logicorp.models.triggers import (
    TRG_VIAJE_GENERAR_CODIGO,
    TRG_VIAJE_SINCRONIZAR_FLOTA_Y_ENVIOS,
    crear_trigger_auditoria,
)


class Viaje(models.Model):
    id_viaje = models.BigAutoField(primary_key=True, db_column="id_viaje")
    ruta = models.ForeignKey(
        Ruta,
        on_delete=models.RESTRICT,
        db_column="id_ruta",
        related_name="viajes",
    )
    camion = models.ForeignKey(
        Camion,
        on_delete=models.RESTRICT,
        db_column="id_camion",
        related_name="viajes",
    )
    conductor = models.ForeignKey(
        Conductor,
        on_delete=models.RESTRICT,
        db_column="id_conductor",
        related_name="viajes",
    )
    codigo = models.CharField(max_length=30, unique=True, blank=True, default="")
    modalidad = models.CharField(max_length=10, choices=ModalidadCarga.choices)
    nro_crt = models.CharField(max_length=60)
    nro_mic_dta = models.CharField(max_length=60)
    fecha_salida = models.DateTimeField()
    motivo_cancelacion = models.TextField(null=True, blank=True)
    estado = models.CharField(
        max_length=20,
        choices=EstadoViaje.choices,
        default=EstadoViaje.PROGRAMADO,
    )

    class Meta:
        db_table = "viaje"
        ordering = ["-fecha_salida", "-id_viaje"]
        verbose_name = "Viaje"
        verbose_name_plural = "Viajes"
        indexes = [
            models.Index(fields=["estado"], name="idx_viaje_estado"),
            models.Index(fields=["conductor", "estado"], name="idx_viaje_conductor_estado"),
        ]
        triggers = [
            TRG_VIAJE_GENERAR_CODIGO,
            TRG_VIAJE_SINCRONIZAR_FLOTA_Y_ENVIOS,
            crear_trigger_auditoria("viaje", "id_viaje", "codigo", "estado"),
        ]

    def __str__(self) -> str:
        return f"{self.codigo or 'VJ-PEND'} ({self.estado})"
