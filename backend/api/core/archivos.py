"""Descarga protegida de archivos adjuntos (documentos, gastos, aduana, POD)."""

import mimetypes
from pathlib import Path

from django.conf import settings
from django.http import FileResponse
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from logicorp.models import (
    DocumentoEnvio,
    GastoImprevisto,
    MovimientoAlmacen,
    RolUsuario,
    TramiteAduanero,
)

ENTIDADES_ARCHIVO = {
    "documento": (DocumentoEnvio, "ruta_archivo"),
    "gasto": (GastoImprevisto, "ruta_respaldo"),
    "aduana": (TramiteAduanero, "ruta_archivo"),
    "pod": (MovimientoAlmacen, "ruta_comprobante_entrega"),
}


def _resolver_entidad(entidad: str, pk: int):
    modelo, campo = ENTIDADES_ARCHIVO[entidad]
    obj = modelo.objects.select_related("envio").get(pk=pk)
    archivo = getattr(obj, campo)
    ext_real = Path(archivo.name).suffix.lower() if archivo and archivo.name else ""
    if entidad == "documento" and obj.nombre_archivo:
        nombre = obj.nombre_archivo.strip()
        if ext_real and not nombre.lower().endswith(ext_real):
            nombre = f"{nombre}{ext_real}"
    elif archivo and archivo.name:
        nombre = Path(archivo.name).name
    else:
        nombre = f"{entidad}_{pk}{ext_real}"
    return obj, archivo, nombre


def _verificar_permiso_descarga(usuario, entidad: str, obj) -> None:
    if usuario.rol != RolUsuario.CLIENTE:
        return

    if usuario.cliente_id is None or obj.envio.cliente_id != usuario.cliente_id:
        raise PermissionDenied("No tienes permiso para acceder a archivos de este envío.")

    if entidad == "documento" and not obj.visible_cliente:
        raise PermissionDenied("Este documento es interno y no está habilitado para el cliente.")

    if entidad == "gasto" and not obj.es_facturable_cliente:
        raise PermissionDenied("Este respaldo de gasto interno no está habilitado para el cliente.")


def _segundos_expiracion_s3() -> int:
    opciones = settings.STORAGES.get("default", {}).get("OPTIONS", {})
    return int(opciones.get("querystring_expire", 300))


class DescargarArchivoView(APIView):
    """GET /api/archivos/descargar/?entidad=documento|gasto|aduana|pod&id=<pk>"""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        entidad = (request.query_params.get("entidad") or "").strip().lower()
        raw_id = (request.query_params.get("id") or "").strip()

        if entidad not in ENTIDADES_ARCHIVO:
            raise ValidationError(
                {"entidad": "Entidad inválida. Usa documento, gasto, aduana o pod."}
            )
        if not raw_id.isdigit() or int(raw_id) <= 0:
            raise ValidationError({"id": "Debes indicar un id numérico válido."})

        obj, archivo, nombre = _resolver_entidad(entidad, int(raw_id))
        _verificar_permiso_descarga(request.user, entidad, obj)

        if not archivo or not archivo.name:
            return Response(
                {"detail": "El registro no tiene un archivo adjunto."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if getattr(settings, "STORAGE_BACKEND", "local") == "supabase":
            return Response(
                {
                    "url": archivo.storage.url(archivo.name),
                    "expira_en_segundos": _segundos_expiracion_s3(),
                }
            )

        if not archivo.storage.exists(archivo.name):
            return Response(
                {"detail": "El archivo físico no existe en el almacenamiento."},
                status=status.HTTP_404_NOT_FOUND,
            )

        content_type, _ = mimetypes.guess_type(archivo.name)
        if not content_type:
            content_type, _ = mimetypes.guess_type(nombre)
        inline = (request.query_params.get("inline") or "").strip().lower() in (
            "1",
            "true",
            "yes",
        )
        return FileResponse(
            archivo.open("rb"),
            as_attachment=not inline,
            filename=nombre,
            content_type=content_type or "application/octet-stream",
        )
