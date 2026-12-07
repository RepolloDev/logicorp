"""
Autenticación JWT (HS256 con PyJWT) directamente sobre `logicorp.models.Usuario`,
sin depender de `django.contrib.auth`, `django.contrib.contenttypes` ni tablas extra de Django.
"""

from datetime import datetime, timedelta, timezone as dt_timezone
from uuid import uuid4

import jwt
from django.conf import settings
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed

from logicorp.middleware import fijar_usuario_auditoria
from logicorp.models import Usuario

JWT_ALGORITHM = "HS256"


def _emitir_token(usuario: Usuario, *, token_type: str, lifetime: timedelta) -> str:
    ahora = datetime.now(dt_timezone.utc)
    payload = {
        "token_type": token_type,
        "exp": ahora + lifetime,
        "iat": ahora,
        "jti": uuid4().hex,
        "user_id": usuario.id_usuario,
        "rol": usuario.rol,
        "correo": usuario.correo,
        "id_cliente": usuario.cliente_id,
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=JWT_ALGORITHM)


def decodificar_token(raw_token: str, *, expected_type: str) -> dict:
    try:
        payload = jwt.decode(raw_token, settings.SECRET_KEY, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise AuthenticationFailed("Token expirado.") from exc
    except jwt.InvalidTokenError as exc:
        raise AuthenticationFailed("Token inválido.") from exc

    if payload.get("token_type") != expected_type:
        raise AuthenticationFailed(f"Tipo de token inválido; se esperaba '{expected_type}'.")
    return payload


def crear_tokens_para_usuario(usuario: Usuario) -> dict[str, str]:
    access_ttl = settings.JWT_CONFIG["ACCESS_TOKEN_LIFETIME"]
    refresh_ttl = settings.JWT_CONFIG["REFRESH_TOKEN_LIFETIME"]
    return {
        "access": _emitir_token(usuario, token_type="access", lifetime=access_ttl),
        "refresh": _emitir_token(usuario, token_type="refresh", lifetime=refresh_ttl),
    }


def renovar_tokens(refresh_str: str) -> dict[str, str]:
    payload = decodificar_token(refresh_str, expected_type="refresh")
    user_id = payload.get("user_id")
    if not user_id:
        raise AuthenticationFailed("El token no contiene identificador de usuario.")

    usuario = Usuario.objects.select_related("cliente").filter(id_usuario=user_id, activo=True).first()
    if usuario is None:
        raise AuthenticationFailed("Usuario inactivo o inexistente.")

    return crear_tokens_para_usuario(usuario)


class LogicorpJWTAuthentication(BaseAuthentication):
    """Autentica encabezados `Authorization: Bearer <token>` contra `logicorp.models.Usuario`."""

    keyword = b"Bearer"

    def authenticate(self, request):
        auth = get_authorization_header(request).split()
        if not auth or auth[0].lower() != self.keyword.lower():
            return None
        if len(auth) != 2:
            raise AuthenticationFailed("Encabezado Authorization inválido.")

        raw_token = auth[1].decode("utf-8")
        payload = decodificar_token(raw_token, expected_type="access")
        user_id = payload.get("user_id")
        if not user_id:
            raise AuthenticationFailed("El token no contiene identificador de usuario.")

        usuario = Usuario.objects.select_related("cliente").filter(id_usuario=user_id).first()
        if usuario is None:
            raise AuthenticationFailed("Usuario no encontrado.")
        if not usuario.activo:
            raise AuthenticationFailed("La cuenta de usuario está inactiva.")

        fijar_usuario_auditoria(usuario_id=usuario.id_usuario)
        return (usuario, payload)

    def authenticate_header(self, request) -> str:
        return "Bearer"
