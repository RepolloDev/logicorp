"""
Seed de usuarios de LogiCorp para los 5 roles del sistema.
Usa el hash PBKDF2 de Django (`make_password`) y dispara el trigger
`auditoria_usuario` y el constraint `chk_usuario_rol_cliente_coherente` de PostgreSQL.
"""

from django.contrib.auth.hashers import make_password

from logicorp.middleware import contexto_auditoria
from logicorp.models import Cliente, EstadoCliente, RolUsuario, Usuario

CLAVE_DEMO_DEFAULT = "demo1234"

CLIENTES_DEMO_USUARIOS = {
    "andina": {
        "razon_social": "Andina Import S.R.L.",
        "nit_rut": "1028459021",
        "telefono": "+591 71234567",
        "correo_contacto": "logistica@andinaimport.bo",
        "direccion": "Av. 6 de Marzo #420, El Alto",
    },
    "ferreind": {
        "razon_social": "Ferretería Industrial Cochabamba Ltda.",
        "nit_rut": "5120934018",
        "telefono": "+591 70741288",
        "correo_contacto": "compras@ferreindcbba.bo",
        "direccion": "Av. Blanco Galindo Km 6, Cochabamba",
    },
}


def _asegurar_clientes_vinculados(clientes: dict[str, Cliente] | None) -> dict[str, Cliente]:
    if clientes is not None:
        return clientes

    resueltos: dict[str, Cliente] = {}
    for clave, datos in CLIENTES_DEMO_USUARIOS.items():
        cli, _ = Cliente.objects.get_or_create(
            nit_rut=datos["nit_rut"],
            defaults={
                "razon_social": datos["razon_social"],
                "telefono": datos["telefono"],
                "correo_contacto": datos["correo_contacto"],
                "direccion": datos["direccion"],
                "estado": EstadoCliente.ACTIVO,
            },
        )
        resueltos[clave] = cli
    return resueltos


def poblar_usuarios(
    clientes: dict[str, Cliente] | None = None,
    *,
    clave_demo: str = CLAVE_DEMO_DEFAULT,
) -> dict[str, Usuario]:
    """Crea o actualiza de forma idempotente las 7 cuentas demo (5 roles) con contraseña hasheada."""
    clientes_ref = _asegurar_clientes_vinculados(clientes)
    clave_hash = make_password(clave_demo)

    definiciones = (
        ("admin", "Ana Morales", "admin@logicorp.bo", RolUsuario.ADMIN, None, True),
        ("operador", "Pepito Paredes", "operador@logicorp.bo", RolUsuario.OPERADOR_INTERNO, None, True),
        ("almacen", "Carla Mendoza", "almacen@logicorp.bo", RolUsuario.OPERADOR_ALMACEN, None, True),
        ("gerente", "Roberto Salazar", "gerencia@logicorp.bo", RolUsuario.GERENTE, None, True),
        (
            "cliente_andina",
            "Andina Import S.R.L.",
            "logistica@andinaimport.bo",
            RolUsuario.CLIENTE,
            clientes_ref["andina"],
            True,
        ),
        (
            "cliente_ferreind",
            "Diego Vargas",
            "compras@ferreindcbba.bo",
            RolUsuario.CLIENTE,
            clientes_ref["ferreind"],
            True,
        ),
        (
            "operador_inactivo",
            "Valeria Torrico",
            "operaciones2@logicorp.bo",
            RolUsuario.OPERADOR_INTERNO,
            None,
            False,
        ),
    )

    usuarios: dict[str, Usuario] = {}
    with contexto_auditoria(motivo="Seed inicial de usuarios y roles"):
        for clave, nombre, correo, rol, cliente, activo in definiciones:
            usuario, _ = Usuario.objects.update_or_create(
                correo=correo,
                defaults={
                    "nombre": nombre,
                    "clave_hash": clave_hash,
                    "rol": rol,
                    "cliente": cliente,
                    "activo": activo,
                },
            )
            usuarios[clave] = usuario

    return usuarios
