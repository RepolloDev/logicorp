"""Serializers de entrada y salida (snake_case exacto de PostgreSQL) para telemetría GPS."""

from decimal import Decimal

from rest_framework import serializers

from api.almacen.serializers import serializar_envio_resumen
from api.core.serializers import iso, num
from logicorp.models import CanalAduana, Viaje


def serializar_ruta_detalle(r):
    """Serializa una fila de `v_rutas_detalle` (VistaRutasDetalle)."""
    if r is None:
        return None
    return {
        "id_ruta": r.id_ruta,
        "codigo": r.codigo,
        "nombre": r.nombre,
        "origen": r.origen,
        "destino": r.destino,
        "distancia_km": num(r.distancia_km, 0.0),
        "tarifa_base_usd": num(r.tarifa_base_usd, 0.0),
        "cantidad_nodos": r.cantidad_nodos,
        "nodos_codigos": list(r.nodos_codigos or []),
        "puntos_ruta_json": r.puntos_ruta_json or [],
    }


def serializar_punto_gps(p):
    """Serializa un `PuntoGps` (con `select_related('geocerca')`)."""
    if p is None:
        return None
    return {
        "id_punto": p.id_punto,
        "id_viaje": p.viaje_id,
        "id_geocerca": p.geocerca_id,
        "geocerca_codigo": p.geocerca.codigo if p.geocerca else None,
        "geocerca_nombre": p.geocerca.nombre_zona if p.geocerca else None,
        "latitud": num(p.latitud),
        "longitud": num(p.longitud),
        "velocidad_kmh": num(p.velocidad_kmh, 0.0),
        "progreso_ruta_pct": num(p.progreso_ruta_pct),
        "desvio_km": num(p.desvio_km),
        "marca_tiempo": iso(p.marca_tiempo),
    }


def serializar_alerta_gps(a):
    """Serializa una `Alerta` en snake_case."""
    return {
        "id_alerta": a.id_alerta,
        "id_envio": a.envio_id,
        "id_viaje": a.viaje_id,
        "tipo_alerta": a.tipo_alerta,
        "severidad": a.severidad,
        "titulo": a.titulo,
        "mensaje": a.mensaje,
        "latitud": num(a.latitud),
        "longitud": num(a.longitud),
        "resuelta": a.resuelta,
        "motivo_resolucion": a.motivo_resolucion,
        "resuelta_en": iso(a.resuelta_en),
        "fecha_hora": iso(a.fecha_hora),
    }


class TelemetriaSerializer(serializers.Serializer):
    id_viaje = serializers.PrimaryKeyRelatedField(queryset=Viaje.objects.all(), source="viaje")
    latitud = serializers.DecimalField(
        max_digits=9, decimal_places=6, min_value=Decimal("-90"), max_value=Decimal("90")
    )
    longitud = serializers.DecimalField(
        max_digits=9, decimal_places=6, min_value=Decimal("-180"), max_value=Decimal("180")
    )
    velocidad_kmh = serializers.DecimalField(
        max_digits=6, decimal_places=2, min_value=Decimal("0")
    )
    duracion_detencion_min = serializers.IntegerField(min_value=0, required=False, default=0)
    simular_bloqueo_vial = serializers.BooleanField(required=False, default=False)
    simular_demora_aduana = serializers.BooleanField(required=False, default=False)
    canal_aduana_simulado = serializers.ChoiceField(
        choices=CanalAduana.choices,
        required=False,
        allow_null=True,
        allow_blank=True,
    )


__all__ = [
    "TelemetriaSerializer",
    "serializar_alerta_gps",
    "serializar_envio_resumen",
    "serializar_punto_gps",
    "serializar_ruta_detalle",
]
