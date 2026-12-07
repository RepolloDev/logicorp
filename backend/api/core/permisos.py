"""
Atajos de permisos por rol, apoyados en autenticacion.permissions.RolPermitido.

Uso en una vista:
    permission_classes = [con_roles(RolUsuario.ADMIN, RolUsuario.OPERADOR_INTERNO)]
"""

from api.auth.permissions import RolPermitido
from logicorp.models import RolUsuario

ADMIN = RolUsuario.ADMIN
OPERADOR_INTERNO = RolUsuario.OPERADOR_INTERNO
OPERADOR_ALMACEN = RolUsuario.OPERADOR_ALMACEN
GERENTE = RolUsuario.GERENTE
CLIENTE = RolUsuario.CLIENTE

# Quienes pueden ver datos internos (todos menos el cliente)
PERSONAL_INTERNO = (ADMIN, OPERADOR_INTERNO, OPERADOR_ALMACEN, GERENTE)
# Quienes pueden ver cifras financieras
VE_FINANZAS = (ADMIN, GERENTE)


def con_roles(*roles):
    """Crea una clase de permiso que solo deja pasar a los roles indicados."""

    class _PermisoPorRol(RolPermitido):
        roles_permitidos = tuple(roles)

    return _PermisoPorRol
