"""Consultas compartidas de viajes sobre `v_viajes_resumen`."""

from collections import defaultdict

from api.viajes.serializers import serializar_viaje_resumen
from logicorp.models import Envio, EstadoViaje, VistaViajesResumen


def _envio_ids_por_viaje(viaje_ids):
    mapa = defaultdict(list)
    if not viaje_ids:
        return mapa
    filas = (
        Envio.objects.filter(viaje__in=viaje_ids)
        .order_by("id_envio")
        .values_list("viaje_id", "id_envio")
    )
    for viaje_id, envio_id in filas:
        mapa[viaje_id].append(envio_id)
    return mapa


def resumenes(queryset):
    """Convierte un queryset de VistaViajesResumen en lista de dicts snake_case (2 consultas)."""
    filas = list(queryset)
    mapa = _envio_ids_por_viaje([f.id_viaje for f in filas])
    return [serializar_viaje_resumen(f, mapa.get(f.id_viaje, [])) for f in filas]


def obtener_viaje_resumen(viaje_id: int) -> dict:
    fila = VistaViajesResumen.objects.get(pk=viaje_id)
    envio_ids = list(
        Envio.objects.filter(viaje_id=viaje_id)
        .order_by("id_envio")
        .values_list("id_envio", flat=True)
    )
    return serializar_viaje_resumen(fila, envio_ids)


def viajes_en_ruta():
    return resumenes(
        VistaViajesResumen.objects.filter(estado=EstadoViaje.EN_RUTA).order_by("fecha_salida")
    )
