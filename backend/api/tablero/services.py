from django.db import transaction
from django.utils import timezone

from api.core.auditoria import registrar_motivo
from api.core.exceptions import Conflicto
from api.core.permisos import VE_FINANZAS
from api.tablero.serializers import (
    serializar_alerta,
    serializar_kpis_financieros,
    serializar_kpis_operativos,
)
from api.viajes.services import viajes_en_ruta
from logicorp.models import Alerta, VistaTableroKpis


def _alertas_con_relaciones():
    return Alerta.objects.select_related("envio__ruta", "viaje__ruta")


def obtener_resumen(usuario):
    """Arma el `TableroResumen` completo. Las cifras financieras solo salen para admin y gerente."""
    kpis = VistaTableroKpis.objects.get(pk=1)
    puede_ver_finanzas = usuario.rol in VE_FINANZAS
    alertas = _alertas_con_relaciones().filter(resuelta=False)

    return {
        "kpis_operativos": serializar_kpis_operativos(kpis),
        "kpis_financieros": serializar_kpis_financieros(kpis if puede_ver_finanzas else None),
        "viajes_en_ruta": viajes_en_ruta(),
        "alertas_activas": [serializar_alerta(a) for a in alertas],
    }


def resolver_alerta(alerta_id, motivo, usuario):
    """Marca la alerta como resuelta. El trigger auditoria_alerta registra el cambio con el motivo."""
    with transaction.atomic():
        registrar_motivo(motivo)
        alerta = Alerta.objects.select_for_update().get(pk=alerta_id)
        if alerta.resuelta:
            raise Conflicto("Esta alerta ya fue resuelta.")
        alerta.resuelta = True
        alerta.motivo_resolucion = motivo
        alerta.resuelta_por = usuario
        alerta.resuelta_en = timezone.now()
        alerta.save(update_fields=["resuelta", "motivo_resolucion", "resuelta_por", "resuelta_en"])

    return serializar_alerta(_alertas_con_relaciones().get(pk=alerta_id))
