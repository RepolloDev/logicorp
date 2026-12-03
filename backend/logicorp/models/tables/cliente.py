from django.db import models
from django.utils import timezone

from logicorp.models.enums import EstadoCliente
from logicorp.models.triggers import crear_trigger_auditoria


class Cliente(models.Model):
    id_cliente = models.BigAutoField(primary_key=True, db_column="id_cliente")
    razon_social = models.CharField(max_length=150)
    nit_rut = models.CharField(max_length=30, unique=True)
    telefono = models.CharField(max_length=30, null=True, blank=True)
    correo_contacto = models.EmailField(max_length=150, null=True, blank=True)
    direccion = models.CharField(max_length=255, null=True, blank=True)
    estado = models.CharField(
        max_length=20,
        choices=EstadoCliente.choices,
        default=EstadoCliente.ACTIVO,
    )
    creado_en = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "cliente"
        ordering = ["razon_social"]
        verbose_name = "Cliente"
        verbose_name_plural = "Clientes"
        triggers = [
            crear_trigger_auditoria("cliente", "id_cliente", "nit_rut", "estado"),
        ]

    def __str__(self) -> str:
        return f"{self.razon_social} ({self.nit_rut})"
