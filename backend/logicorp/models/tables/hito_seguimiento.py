from django.db import models
from django.utils import timezone

from logicorp.models.enums import ModuloHito, OrigenHito
from logicorp.models.tables.envio import Envio
from logicorp.models.tables.usuario import Usuario


class HitoSeguimiento(models.Model):
    id_hito = models.BigAutoField(primary_key=True, db_column="id_hito")
    envio = models.ForeignKey(
        Envio,
        on_delete=models.CASCADE,
        db_column="id_envio",
        related_name="hitos",
    )
    usuario = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        db_column="id_usuario",
        null=True,
        blank=True,
        related_name="hitos_registrados",
    )
    modulo = models.CharField(max_length=20, choices=ModuloHito.choices)
    origen_hito = models.CharField(
        max_length=20,
        choices=OrigenHito.choices,
        default=OrigenHito.AUTOMATICO,
    )
    descripcion = models.TextField()
    visible_cliente = models.BooleanField(default=True)
    fecha_hora = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "hito_seguimiento"
        ordering = ["-fecha_hora", "-id_hito"]
        verbose_name = "Hito de seguimiento"
        verbose_name_plural = "Hitos de seguimiento"
        indexes = [
            models.Index(fields=["envio", "-fecha_hora"], name="idx_hito_envio_fecha"),
        ]

    def __str__(self) -> str:
        return f"[{self.modulo}] Envío #{self.envio_id}: {self.descripcion[:50]}"
