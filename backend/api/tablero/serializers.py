"""Salida de alertas y KPIs del tablero en `snake_case` exacto de PostgreSQL."""

from api.core.serializers import iso, num, tiempo_relativo


def serializar_alerta(a):
    """`a` es un Alerta con select_related('envio__ruta', 'viaje__ruta')."""
    codigo_referencia = None
    if a.envio is not None:
        codigo_referencia = a.envio.codigo_seguimiento
    elif a.viaje is not None:
        codigo_referencia = a.viaje.codigo

    ruta = None
    if a.viaje is not None:
        ruta = a.viaje.ruta
    elif a.envio is not None:
        ruta = a.envio.ruta

    return {
        "id_alerta": a.id_alerta,
        "id_envio": a.envio_id,
        "id_viaje": a.viaje_id,
        "tipo_alerta": a.tipo_alerta,
        "severidad": a.severidad,
        "titulo": a.titulo,
        "mensaje": a.mensaje,
        "ruta_codigo": ruta.codigo if ruta is not None else None,
        "codigo_referencia": codigo_referencia,
        "tiempo_relativo": tiempo_relativo(a.fecha_hora),
        "latitud": num(a.latitud),
        "longitud": num(a.longitud),
        "resuelta": a.resuelta,
        "motivo_resolucion": a.motivo_resolucion,
        "resuelta_en": iso(a.resuelta_en),
        "fecha_hora": iso(a.fecha_hora),
    }


def serializar_kpis_operativos(k):
    return {
        "en_transito": k.en_transito,
        "retenidos_aduana": k.retenidos_aduana,
        "almacen_cuarentena": k.almacen_cuarentena,
        "entregados_pod": k.entregados_pod,
        "alertas_activas": k.alertas_activas,
    }


def serializar_kpis_financieros(k):
    """Devuelve `None` para roles sin acceso financiero (`operador_interno`, etc.)."""
    if k is None:
        return None
    return {
        "facturado_total_usd": num(k.facturado_total_usd, 0),
        "imprevistos_facturables_usd": num(k.imprevistos_facturables_usd, 0),
        "costos_internos_usd": num(k.costos_internos_usd, 0),
        "margen_neto_usd": num(k.margen_neto_usd, 0),
    }
