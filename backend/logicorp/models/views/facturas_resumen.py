from django.db import models
from django_pgviews import view as pg


class VistaFacturasResumen(pg.ReadOnlyView):
    sql = """
        SELECT
            f.id_factura,
            f.id_envio,
            e.codigo_seguimiento,
            e.id_cliente,
            f.numero_factura,
            f.estado_cobro,
            f.precio_acordado_usd,
            COALESCE(SUM(g.monto_usd) FILTER (WHERE g.es_facturable_cliente), 0)::NUMERIC(12,2)
                AS total_imprevistos_facturables_usd,
            (
                f.precio_acordado_usd
                + COALESCE(SUM(g.monto_usd) FILTER (WHERE g.es_facturable_cliente), 0)
            )::NUMERIC(12,2) AS total_final_usd,
            f.costo_interno_base_usd,
            COALESCE(SUM(g.monto_usd) FILTER (WHERE NOT g.es_facturable_cliente), 0)::NUMERIC(12,2)
                AS total_gastos_internos_usd,
            (
                f.costo_interno_base_usd
                + COALESCE(SUM(g.monto_usd) FILTER (WHERE NOT g.es_facturable_cliente), 0)
            )::NUMERIC(12,2) AS costo_interno_total_usd,
            (
                (
                    f.precio_acordado_usd
                    + COALESCE(SUM(g.monto_usd) FILTER (WHERE g.es_facturable_cliente), 0)
                )
                - (
                    f.costo_interno_base_usd
                    + COALESCE(SUM(g.monto_usd) FILTER (WHERE NOT g.es_facturable_cliente), 0)
                )
            )::NUMERIC(12,2) AS margen_neto_usd,
            f.referencia_pago,
            f.motivo_estado,
            f.fecha_emision
        FROM factura f
        JOIN envio e ON e.id_envio = f.id_envio
        LEFT JOIN gasto_imprevisto g ON g.id_envio = f.id_envio
        GROUP BY
            f.id_factura,
            f.id_envio,
            e.codigo_seguimiento,
            e.id_cliente,
            f.numero_factura,
            f.estado_cobro,
            f.precio_acordado_usd,
            f.costo_interno_base_usd,
            f.referencia_pago,
            f.motivo_estado,
            f.fecha_emision
    """

    id_factura = models.BigIntegerField(primary_key=True)
    id_envio = models.BigIntegerField()
    codigo_seguimiento = models.CharField(max_length=30)
    id_cliente = models.BigIntegerField()
    numero_factura = models.CharField(max_length=40, null=True)
    estado_cobro = models.CharField(max_length=20)
    precio_acordado_usd = models.DecimalField(max_digits=12, decimal_places=2)
    total_imprevistos_facturables_usd = models.DecimalField(max_digits=12, decimal_places=2)
    total_final_usd = models.DecimalField(max_digits=12, decimal_places=2)
    costo_interno_base_usd = models.DecimalField(max_digits=12, decimal_places=2)
    total_gastos_internos_usd = models.DecimalField(max_digits=12, decimal_places=2)
    costo_interno_total_usd = models.DecimalField(max_digits=12, decimal_places=2)
    margen_neto_usd = models.DecimalField(max_digits=12, decimal_places=2)
    referencia_pago = models.CharField(max_length=120, null=True)
    motivo_estado = models.TextField(null=True)
    fecha_emision = models.DateTimeField(null=True)

    class Meta:
        db_table = "v_facturas_resumen"
        managed = False
