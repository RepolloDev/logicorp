from django.db import models
from django.utils import timezone

from logicorp.models.enums import TipoDocumentoEnvio
from logicorp.models.tables.envio import Envio
from logicorp.models.tables.usuario import Usuario
from logicorp.storage import ruta_documento_envio, validar_archivo_subido


class DocumentoEnvio(models.Model):
    id_documento = models.BigAutoField(primary_key=True, db_column="id_documento")
    envio = models.ForeignKey(
        Envio,
        on_delete=models.CASCADE,
        db_column="id_envio",
        related_name="documentos",
    )
    subido_por = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        db_column="subido_por",
        null=True,
        blank=True,
        related_name="documentos_subidos",
    )
    tipo = models.CharField(max_length=20, choices=TipoDocumentoEnvio.choices)
    nombre_archivo = models.CharField(max_length=180)
    ruta_archivo = models.FileField(
        upload_to=ruta_documento_envio,
        max_length=500,
        validators=[validar_archivo_subido],
    )
    visible_cliente = models.BooleanField(default=True)
    fecha_subida = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "documento_envio"
        ordering = ["-fecha_subida", "-id_documento"]
        verbose_name = "Documento de envío"
        verbose_name_plural = "Documentos de envío"

    def __str__(self) -> str:
        return f"{self.nombre_archivo} ({self.tipo})"
