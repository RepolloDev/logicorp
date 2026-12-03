from django.contrib.auth.hashers import check_password, make_password
from django.db import models
from django.db.models import Q
from django.utils import timezone

from logicorp.models.enums import RolUsuario
from logicorp.models.tables.cliente import Cliente
from logicorp.models.triggers import crear_trigger_auditoria


class Usuario(models.Model):
    id_usuario = models.BigAutoField(primary_key=True, db_column="id_usuario")
    cliente = models.ForeignKey(
        Cliente,
        on_delete=models.RESTRICT,
        db_column="id_cliente",
        null=True,
        blank=True,
        related_name="usuarios",
    )
    nombre = models.CharField(max_length=150)
    correo = models.EmailField(max_length=150, unique=True)
    clave_hash = models.CharField(max_length=255)
    rol = models.CharField(max_length=30, choices=RolUsuario.choices)
    activo = models.BooleanField(default=True)
    creado_en = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "usuario"
        ordering = ["nombre"]
        verbose_name = "Usuario"
        verbose_name_plural = "Usuarios"
        constraints = [
            models.CheckConstraint(
                condition=(
                    Q(rol=RolUsuario.CLIENTE, cliente__isnull=False)
                    | (~Q(rol=RolUsuario.CLIENTE) & Q(cliente__isnull=True))
                ),
                name="chk_usuario_rol_cliente_coherente",
            ),
        ]
        triggers = [
            crear_trigger_auditoria("usuario", "id_usuario", "correo", "activo"),
        ]

    @property
    def id(self) -> int | None:
        return self.id_usuario

    @property
    def is_authenticated(self) -> bool:
        return True

    @property
    def is_anonymous(self) -> bool:
        return False

    @property
    def is_active(self) -> bool:
        return self.activo

    def set_password(self, raw_password: str) -> None:
        self.clave_hash = make_password(raw_password)

    def check_password(self, raw_password: str) -> bool:
        return check_password(raw_password, self.clave_hash)

    def __str__(self) -> str:
        return f"{self.nombre} <{self.correo}> ({self.rol})"
