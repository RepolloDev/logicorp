"""
Puente hacia los triggers de auditoría de PostgreSQL.

El usuario ya lo fija LogicorpJWTAuthentication al autenticar. Aquí solo se fija el MOTIVO,
que los triggers `auditoria_<entidad>` copian a `registro_auditoria.motivo`.
Debe llamarse ANTES de la escritura, dentro de la transacción de la petición.
"""

from logicorp.middleware import fijar_usuario_auditoria


def registrar_motivo(motivo: str | None) -> None:
    fijar_usuario_auditoria(motivo=(motivo or "").strip())
