"""
Clases de permiso basadas en los 5 roles de `logicorp.models.RolUsuario`.
"""

from rest_framework.permissions import BasePermission, SAFE_METHODS

from logicorp.models import RolUsuario


class RolPermitido(BasePermission):
    """Permite acceso cuando `request.user.rol` pertenece a `roles_permitidos`."""

    roles_permitidos: tuple[str, ...] = ()

    def has_permission(self, request, view) -> bool:
        user = getattr(request, "user", None)
        if not user or not getattr(user, "is_authenticated", False):
            return False
        roles = getattr(view, "roles_permitidos", self.roles_permitidos)
        return getattr(user, "rol", None) in roles


class EsAdmin(RolPermitido):
    roles_permitidos = (RolUsuario.ADMIN,)


class EsOperadorInterno(RolPermitido):
    roles_permitidos = (RolUsuario.ADMIN, RolUsuario.OPERADOR_INTERNO)


class EsOperadorAlmacen(RolPermitido):
    roles_permitidos = (RolUsuario.ADMIN, RolUsuario.OPERADOR_ALMACEN)


class EsCliente(RolPermitido):
    roles_permitidos = (RolUsuario.CLIENTE,)


class LecturaGerenteOEscrituraOperador(BasePermission):
    """Permite lectura a admin, operador_interno y gerente; escritura solo a admin y operador_interno."""

    def has_permission(self, request, view) -> bool:
        user = getattr(request, "user", None)
        if not user or not getattr(user, "is_authenticated", False):
            return False
        rol = getattr(user, "rol", None)
        if request.method in SAFE_METHODS:
            return rol in {RolUsuario.ADMIN, RolUsuario.OPERADOR_INTERNO, RolUsuario.GERENTE}
        return rol in {RolUsuario.ADMIN, RolUsuario.OPERADOR_INTERNO}
