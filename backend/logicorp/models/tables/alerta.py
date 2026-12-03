from django.db import models
from django.utils import timezone

from logicorp.models.enums import SeveridadAlerta, TipoAlerta
from logicorp.models.tables.envio import Envio
from logicorp.models.tables.usuario import Usuario
from logicorp.models.tables.viaje import Viaje
from logicorp.models.triggers import crear_trigger_auditoria


class Alerta(models.Model):
    id_alerta = models.BigAutoField(primary_key=True, db_column="id_alerta")
    envio = models.ForeignKey(
        Envio,
        on_delete=models.CASCADE,
        db_column="id_envio",
        null=True,
        blank=True,
        related_name="alertas",
    )
    viaje = models.ForeignKey(
        Viaje,
        on_delete=models.CASCADE,
        db_column="id_viaje",
        null=True,
        blank=True,
        related_name="alertas",
    )
    resuelta_por = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        db_column="resuelta_por",
        null=True,
        blank=True,
        related_name="alertas_resueltas",
    )
    tipo_alerta = models.CharField(max_length=30, choices=TipoAlerta.choices)
    severidad = models.CharField(max_length=15, choices=SeveridadAlerta.choices)
    titulo = models.CharField(max_length=180)
    mensaje = models.TextField()
    latitud = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitud = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    resuelta = models.BooleanField(default=False)
    motivo_resolucion = models.TextField(null=True, blank=True)
    resuelta_en = models.DateTimeField(null=True, blank=True)
    fecha_hora = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "alerta"
        ordering = ["resuelta", "-fecha_hora", "-id_alerta"]
        verbose_name = "Alerta"
        verbose_name_plural = "Alertas"
        indexes = [
            models.Index(fields=["resuelta", "-fecha_hora"], name="idx_alerta_resuelta_fecha"),
        ]
        triggers = [
            crear_trigger_auditoria("alerta", "id_alerta", None, "resuelta"),
        ]

    def __str__(self) -> str:
        estado = "Resuelta" if self.resuelta else "Activa"
        return f"[{self.severidad}] {self.titulo} ({estado})"
