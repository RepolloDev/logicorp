from pathlib import Path
from uuid import uuid4

from django.conf import settings
from django.core.exceptions import ValidationError

PDF_MIME_TYPES = {"application/pdf"}
DOC_MIME_TYPES = {"application/pdf", "image/jpeg", "image/png", "image/webp"}
PDF_EXTENSIONS = {".pdf"}
DOC_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png", ".webp"}

MAGIC_SIGNATURES = {
    ".pdf": (b"%PDF-",),
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
    ".png": (b"\x89PNG\r\n\x1a\n",),
    ".webp": (b"RIFF",),
}


def validar_archivo_subido(archivo, *, solo_pdf: bool = False) -> None:
    """Valida tamaño máximo (5 MB por defecto), extensión y firma binaria."""
    max_bytes = getattr(settings, "MAX_UPLOAD_SIZE_BYTES", 5 * 1024 * 1024)
    if archivo.size > max_bytes:
        max_mb = getattr(settings, "MAX_UPLOAD_SIZE_MB", 5)
        raise ValidationError(f"El archivo supera el límite máximo permitido de {max_mb} MB.")

    ext = Path(archivo.name).suffix.lower()
    allowed_exts = PDF_EXTENSIONS if solo_pdf else DOC_EXTENSIONS
    if ext not in allowed_exts:
        raise ValidationError(
            "Formato no permitido. Solo se aceptan PDF."
            if solo_pdf
            else "Formato no permitido. Usa PDF, JPG, PNG o WEBP."
        )

    content_type = getattr(archivo, "content_type", None)
    allowed_mimes = PDF_MIME_TYPES if solo_pdf else DOC_MIME_TYPES
    if content_type and content_type not in allowed_mimes:
        raise ValidationError(f"Tipo MIME no permitido: {content_type}.")

    pos = archivo.tell() if hasattr(archivo, "tell") else 0
    header = archivo.read(16)
    if hasattr(archivo, "seek"):
        archivo.seek(pos)

    firmas = MAGIC_SIGNATURES.get(ext, ())
    if firmas and not any(header.startswith(sig) for sig in firmas):
        raise ValidationError("El contenido del archivo no coincide con su extensión declarada.")


def _ruta_sanitizada(carpeta: str, envio_id: int | str | None, filename: str) -> str:
    ext = Path(filename).suffix.lower() or ".pdf"
    envio_part = str(envio_id or "sin-envio")
    return f"envios/{envio_part}/{carpeta}/{uuid4().hex}{ext}"


def ruta_documento_envio(instance, filename: str) -> str:
    carpeta = "contratos" if getattr(instance, "tipo", "") == "contrato" else "documentos"
    return _ruta_sanitizada(carpeta, instance.envio_id, filename)


def ruta_respaldo_gasto(instance, filename: str) -> str:
    return _ruta_sanitizada("gastos", instance.envio_id, filename)


def ruta_archivo_aduana(instance, filename: str) -> str:
    return _ruta_sanitizada("aduana", instance.envio_id, filename)


def ruta_comprobante_pod(instance, filename: str) -> str:
    return _ruta_sanitizada("pod", instance.envio_id, filename)
