from contextlib import contextmanager

from django.db import connection, transaction


def fijar_usuario_auditoria(usuario_id: int | None = None, motivo: str | None = None) -> None:
    """Actualiza las variables locales de PostgreSQL dentro de una transacción abierta."""
    if not connection.in_atomic_block:
        return
    with connection.cursor() as cursor:
        if usuario_id is not None:
            cursor.execute("SELECT set_config('logicorp.usuario_id', %s, true);", [str(usuario_id)])
        if motivo is not None:
            cursor.execute("SELECT set_config('logicorp.motivo', %s, true);", [motivo.strip()])


@contextmanager
def contexto_auditoria(usuario_id: int | None = None, motivo: str = ""):
    """Fija variables de sesión PostgreSQL por transacción para los triggers de auditoría."""
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT set_config('logicorp.usuario_id', %s, true), "
                "set_config('logicorp.motivo', %s, true);",
                ["" if usuario_id is None else str(usuario_id), (motivo or "").strip()],
            )
        yield


class AuditoriaContextMiddleware:
    """Envuelve peticiones de escritura en transacción y registra el motivo en PostgreSQL."""

    WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.method not in self.WRITE_METHODS:
            return self.get_response(request)

        user = getattr(request, "user", None)
        user_id = getattr(user, "id_usuario", None) or getattr(user, "id", None)
        motivo = request.headers.get("X-Audit-Reason", "")
        with contexto_auditoria(usuario_id=user_id, motivo=motivo):
            return self.get_response(request)
