from django.db import models
from django.utils import timezone

from logicorp.models.tables.usuario import Usuario


class RegistroAuditoria(models.Model):
    id_auditoria = models.BigAutoField(primary_key=True, db_column="id_auditoria")
    usuario = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        db_column="id_usuario",
        null=True,
        blank=True,
        related_name="registros_auditoria",
    )
    entidad = models.CharField(max_length=60)
    id_registro = models.CharField(max_length=60)
    accion = models.CharField(max_length=60)
    detalle_cambio = models.TextField()
    motivo = models.TextField(null=True, blank=True)
    fecha_hora = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "registro_auditoria"
        ordering = ["-fecha_hora", "-id_auditoria"]
        verbose_name = "Registro de auditoría"
        verbose_name_plural = "Registros de auditoría"
        indexes = [
            models.Index(fields=["entidad", "id_registro"], name="idx_auditoria_entidad"),
            models.Index(fields=["-fecha_hora"], name="idx_auditoria_fecha"),
        ]

    def __str__(self) -> str:
        return f"[{self.accion}] {self.entidad} #{self.id_registro}"
