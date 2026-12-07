"""Serializers de entrada y salida (snake_case exacto de PostgreSQL) para viajes."""

from rest_framework import serializers

from api.core.serializers import iso, num
from logicorp.models import Camion, Conductor, ModalidadCarga, Ruta


def serializar_viaje_resumen(v, envio_ids):
    """Serializa una fila de `v_viajes_resumen` (VistaViajesResumen) en snake_case."""
    return {
        "id_viaje": v.id_viaje,
        "codigo": v.codigo,
        "estado": v.estado,
        "modalidad": v.modalidad,
        "nro_crt": v.nro_crt,
        "nro_mic_dta": v.nro_mic_dta,
        "fecha_salida": iso(v.fecha_salida),
        "id_ruta": v.id_ruta,
        "ruta_codigo": v.ruta_codigo,
        "ruta_nombre": v.ruta_nombre,
        "id_camion": v.id_camion,
        "camion_placa": v.camion_placa,
        "capacidad_kg": num(v.capacidad_kg, 0.0),
        "id_conductor": v.id_conductor,
        "conductor_nombre": v.conductor_nombre,
        "carga_kg": num(v.carga_kg, 0.0),
        "cantidad_envios": v.cantidad_envios,
        "porcentaje_capacidad": num(v.porcentaje_capacidad, 0.0),
        "ultima_latitud": num(v.ultima_latitud),
        "ultima_longitud": num(v.ultima_longitud),
        "ultima_velocidad_kmh": num(v.ultima_velocidad_kmh),
        "progreso_ruta_pct": num(v.progreso_ruta_pct),
        "desvio_km": num(v.desvio_km),
        "eta_horas": num(v.eta_horas),
        "geocerca_actual_codigo": v.geocerca_actual_codigo,
        "geocerca_actual_nombre": v.geocerca_actual_nombre,
        "ultima_marca_tiempo": iso(v.ultima_marca_tiempo),
        "envio_ids": list(envio_ids),
    }


class ViajeCrearSerializer(serializers.Serializer):
    id_ruta = serializers.PrimaryKeyRelatedField(queryset=Ruta.objects.all(), source="ruta")
    id_camion = serializers.PrimaryKeyRelatedField(queryset=Camion.objects.all(), source="camion")
    id_conductor = serializers.PrimaryKeyRelatedField(
        queryset=Conductor.objects.all(), source="conductor"
    )
    modalidad = serializers.ChoiceField(choices=ModalidadCarga.choices)
    nro_crt = serializers.CharField(max_length=60)
    nro_mic_dta = serializers.CharField(max_length=60)
    fecha_salida = serializers.DateTimeField()
    envio_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        required=False,
        default=list,
    )

    def validate_envio_ids(self, value):
        return list(dict.fromkeys(value))


class ViajeEditarSerializer(serializers.Serializer):
    id_ruta = serializers.PrimaryKeyRelatedField(
        queryset=Ruta.objects.all(), source="ruta", required=False
    )
    id_camion = serializers.PrimaryKeyRelatedField(
        queryset=Camion.objects.all(), source="camion", required=False
    )
    id_conductor = serializers.PrimaryKeyRelatedField(
        queryset=Conductor.objects.all(), source="conductor", required=False
    )
    modalidad = serializers.ChoiceField(choices=ModalidadCarga.choices, required=False)
    nro_crt = serializers.CharField(max_length=60, required=False)
    nro_mic_dta = serializers.CharField(max_length=60, required=False)
    fecha_salida = serializers.DateTimeField(required=False)
    envio_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        required=False,
    )

    def validate_envio_ids(self, value):
        return list(dict.fromkeys(value))
