"""
Manejador central de errores de la API.

Objetivo: que el frontend SIEMPRE reciba `{"detail": "mensaje en español"}` con un código HTTP
coherente, incluso cuando el error nace en un trigger de PostgreSQL (RAISE EXCEPTION).

El frontend (frontend/src/data/client.ts) muestra `detail` tal cual al usuario.
"""

import logging
import re

from django.core.exceptions import ObjectDoesNotExist
from django.db import DatabaseError
from django.db.models import ProtectedError, RestrictedError
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler, set_rollback

logger = logging.getLogger(__name__)


class ReglaNegocio(APIException):
    """422: la petición es válida pero viola una regla del negocio."""

    status_code = status.HTTP_422_UNPROCESSABLE_ENTITY
    default_detail = "La operación no cumple una regla del negocio."
    default_code = "regla_negocio"


class Conflicto(APIException):
    """409: el estado actual del recurso impide la operación."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "La operación entra en conflicto con el estado actual."
    default_code = "conflicto"


# --------------------------------------------------------------------------------------
# Traducción de errores de PostgreSQL
# --------------------------------------------------------------------------------------

def _causa_pg(exc):
    """Django envuelve el error de psycopg; el original queda en __cause__."""
    return getattr(exc, "__cause__", None)


def _sqlstate(exc) -> str:
    return getattr(_causa_pg(exc), "sqlstate", None) or ""


def _diag(exc, atributo: str) -> str:
    diag = getattr(_causa_pg(exc), "diag", None)
    return getattr(diag, atributo, None) or ""


def _columna_desde_detalle(detalle: str) -> str:
    """'Key (correo)=(x) already exists.' -> 'correo'."""
    m = re.search(r"\(([^)]+)\)=", detalle)
    return m.group(1) if m else ""


def _traducir_error_bd(exc):
    """Devuelve (status, mensaje) para un error de base de datos, o None si no se reconoce."""
    codigo = _sqlstate(exc)

    # P0001 = RAISE EXCEPTION dentro de un trigger o función: el mensaje ya viene en español.
    if codigo == "P0001":
        mensaje = _diag(exc, "message_primary") or "La operación no cumple una regla del negocio."
        return status.HTTP_422_UNPROCESSABLE_ENTITY, mensaje

    if codigo == "23505":  # unique_violation
        columna = _columna_desde_detalle(_diag(exc, "message_detail"))
        extra = f" de «{columna}»" if columna else ""
        return status.HTTP_409_CONFLICT, f"Ya existe un registro con el mismo valor{extra}."

    if codigo == "23503":  # foreign_key_violation
        return (
            status.HTTP_409_CONFLICT,
            "El registro está relacionado con otros datos y no se puede modificar o eliminar.",
        )

    if codigo == "23514":  # check_violation
        regla = _diag(exc, "constraint_name")
        extra = f" ({regla})" if regla else ""
        return status.HTTP_422_UNPROCESSABLE_ENTITY, f"El dato no cumple una regla de validación{extra}."

    if codigo == "23502":  # not_null_violation
        columna = _diag(exc, "column_name")
        extra = f": «{columna}»" if columna else ""
        return status.HTTP_400_BAD_REQUEST, f"Falta un dato obligatorio{extra}."

    if codigo.startswith("22"):  # data_exception (formato, rango, longitud)
        return status.HTTP_400_BAD_REQUEST, "Un dato tiene formato inválido o está fuera de rango."

    return None


# --------------------------------------------------------------------------------------
# Formato de errores de validación
# --------------------------------------------------------------------------------------

def _primer_texto(valor) -> str:
    if isinstance(valor, (list, tuple)) and valor:
        return _primer_texto(valor[0])
    if isinstance(valor, dict) and valor:
        return _primer_texto(next(iter(valor.values())))
    return str(valor)


def _mensaje_validacion(datos) -> str:
    if isinstance(datos, dict) and datos:
        campo, valor = next(iter(datos.items()))
        texto = _primer_texto(valor)
        return texto if campo in {"non_field_errors", "detail"} else f"{campo}: {texto}"
    return _primer_texto(datos)


# --------------------------------------------------------------------------------------
# Handler registrado en settings.REST_FRAMEWORK["EXCEPTION_HANDLER"]
# --------------------------------------------------------------------------------------

def manejador_excepciones(exc, context):
    # 1) Errores propios de DRF (401, 403, 404, 400 de validación, 405...)
    response = exception_handler(exc, context)
    if response is not None:
        if isinstance(exc, ValidationError):
            original = response.data
            response.data = {"detail": _mensaje_validacion(original), "errors": original}
        return response

    # 2) Registros inexistentes lanzados por el ORM (.get)
    if isinstance(exc, ObjectDoesNotExist):
        return Response(
            {"detail": "No se encontró el registro solicitado."},
            status=status.HTTP_404_NOT_FOUND,
        )

    # 3) Borrado bloqueado por relaciones (on_delete=RESTRICT/PROTECT)
    if isinstance(exc, (RestrictedError, ProtectedError)):
        set_rollback()
        return Response(
            {"detail": "No se puede eliminar: el registro tiene datos relacionados."},
            status=status.HTTP_409_CONFLICT,
        )

    # 4) Errores de PostgreSQL: triggers, restricciones, formatos
    if isinstance(exc, DatabaseError):
        traducido = _traducir_error_bd(exc)
        if traducido is not None:
            codigo_http, mensaje = traducido
            set_rollback()  # deshace la transacción de la petición
            return Response({"detail": mensaje}, status=codigo_http)

    # 5) Cualquier otro error es un bug: se deja subir como 500 para verlo en consola
    logger.exception("Error no controlado en la API")
    return None
