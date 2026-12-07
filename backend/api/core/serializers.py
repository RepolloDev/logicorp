"""
Utilidades de salida compartidas por todos los módulos de la API.
Toda la API emite claves en `snake_case` idénticas a PostgreSQL.
"""

from datetime import datetime, timezone
from decimal import Decimal


def num(valor, defecto=None):
    """Convierte Decimal/None a float o valor por defecto."""
    if valor is None:
        return defecto
    if isinstance(valor, Decimal):
        return float(valor)
    return valor


def iso(fecha):
    """Convierte datetime/None a texto ISO 8601 o None."""
    return fecha.isoformat() if fecha else None


def tiempo_relativo(fecha, ahora=None):
    """Texto corto para tarjetas: 'ahora', 'hace 35m', 'hace 5h', '>48h'."""
    if fecha is None:
        return ""
    ahora = ahora or datetime.now(timezone.utc)
    segundos = max(0, int((ahora - fecha).total_seconds()))
    if segundos < 60:
        return "ahora"
    minutos = segundos // 60
    if minutos < 60:
        return f"hace {minutos}m"
    horas = minutos // 60
    if horas < 48:
        return f"hace {horas}h"
    return ">48h"
