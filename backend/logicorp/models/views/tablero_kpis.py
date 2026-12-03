from django.db import models
from django_pgviews import view as pg


class VistaTableroKpis(pg.ReadOnlyView):
    dependencies = ["logicorp.VistaFacturasResumen"]

    sql = """
        SELECT
            1::INTEGER AS id,
            (SELECT COUNT(*)::INTEGER FROM envio WHERE estado = 'EnTransito') AS en_transito,
            (SELECT COUNT(*)::INTEGER FROM envio WHERE estado IN ('EnAduana', 'RetenidoAduana')) AS retenidos_aduana,
            (SELECT COUNT(*)::INTEGER FROM envio WHERE estado IN ('EnAlmacen', 'Cuarentena')) AS almacen_cuarentena,
            (SELECT COUNT(*)::INTEGER FROM envio WHERE estado = 'EntregadoPOD') AS entregados_pod,
            COALESCE(
                (SELECT SUM(total_final_usd) FROM v_facturas_resumen WHERE estado_cobro IN ('Emitida', 'Pagada')),
                0
            )::NUMERIC(14,2) AS facturado_total_usd,
            COALESCE(
                (
                    SELECT SUM(total_imprevistos_facturables_usd)
                    FROM v_facturas_resumen
                    WHERE estado_cobro IN ('Emitida', 'Pagada')
                ),
                0
            )::NUMERIC(14,2) AS imprevistos_facturables_usd,
            COALESCE(
                (SELECT SUM(costo_interno_total_usd) FROM v_facturas_resumen WHERE estado_cobro IN ('Emitida', 'Pagada')),
                0
            )::NUMERIC(14,2) AS costos_internos_usd,
            COALESCE(
                (SELECT SUM(margen_neto_usd) FROM v_facturas_resumen WHERE estado_cobro IN ('Emitida', 'Pagada')),
                0
            )::NUMERIC(14,2) AS margen_neto_usd,
            (SELECT COUNT(*)::INTEGER FROM alerta WHERE resuelta = FALSE) AS alertas_activas
    """

    id = models.IntegerField(primary_key=True)
    en_transito = models.IntegerField()
    retenidos_aduana = models.IntegerField()
    almacen_cuarentena = models.IntegerField()
    entregados_pod = models.IntegerField()
    facturado_total_usd = models.DecimalField(max_digits=14, decimal_places=2)
    imprevistos_facturables_usd = models.DecimalField(max_digits=14, decimal_places=2)
    costos_internos_usd = models.DecimalField(max_digits=14, decimal_places=2)
    margen_neto_usd = models.DecimalField(max_digits=14, decimal_places=2)
    alertas_activas = models.IntegerField()

    class Meta:
        db_table = "v_tablero_kpis"
        managed = False
