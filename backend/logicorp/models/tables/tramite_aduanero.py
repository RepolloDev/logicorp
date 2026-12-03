from django.db import models
from django.utils import timezone

from logicorp.models.enums import CanalAduana, EstadoTramiteAduana, TipoDocumentoAduana
from logicorp.models.tables.envio import Envio
from logicorp.models.triggers import (
    TRG_TRAMITE_ADUANERO_SINCRONIZAR,
    TRG_TRAMITE_ADUANERO_VALIDAR,
)
from logicorp.storage import ruta_archivo_aduana, validar_archivo_subido


class TramiteAduanero(models.Model):
    id_tramite = models.BigAutoField(primary_key=True, db_column="id_tramite")
    envio = models.OneToOneField(
        Envio,
        on_delete=models.CASCADE,
        db_column="id_envio",
        related_name="tramite_aduanero",
    )
    aduana = models.CharField(max_length=150)
    tipo_documento = models.CharField(max_length=10, choices=TipoDocumentoAduana.choices)
    nro_documento = models.CharField(max_length=60)
    canal = models.CharField(
        max_length=20,
        choices=CanalAduana.choices,
        default=CanalAduana.PENDIENTE,
    )
    estado = models.CharField(
        max_length=30,
        choices=EstadoTramiteAduana.choices,
        default=EstadoTramiteAduana.EN_TRANSITO,
    )
    ruta_archivo = models.FileField(
        upload_to=ruta_archivo_aduana,
        max_length=500,
        null=True,
        blank=True,
        validators=[validar_archivo_subido],
    )
    observaciones = models.TextField(null=True, blank=True)
    fecha_ingreso = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "tramite_aduanero"
        ordering = ["-fecha_ingreso"]
        verbose_name = "Trámite aduanero"
        verbose_name_plural = "Trámites aduaneros"
        triggers = [
            TRG_TRAMITE_ADUANERO_VALIDAR,
            TRG_TRAMITE_ADUANERO_SINCRONIZAR,
        ]

    def __str__(self) -> str:
        return f"{self.nro_documento} ({self.canal} · {self.estado})"
