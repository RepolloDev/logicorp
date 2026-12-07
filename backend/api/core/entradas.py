"""Serializers de ENTRADA reutilizables (validan lo que envía el frontend)."""

from rest_framework import serializers


class MotivoSerializer(serializers.Serializer):
    """Cuerpo `{motivo}` que exigen pausar, cancelar, rechazar, resolver alertas, etc."""

    motivo = serializers.CharField(
        max_length=500,
        error_messages={
            "required": "Debes ingresar el motivo.",
            "blank": "Debes ingresar el motivo.",
            "null": "Debes ingresar el motivo.",
        },
    )
