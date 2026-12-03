from django.db import models
from django_pgviews import view as pg


class VistaAlmacenBahias(pg.ReadOnlyView):
    sql = """
        SELECT
            b.id_bahia,
            b.recinto_cfs,
            b.codigo_bahia,
            b.estado,
            CASE WHEN b.estado <> 'Libre' THEN mov.id_envio ELSE NULL END AS id_envio,
            CASE WHEN b.estado <> 'Libre' THEN e.codigo_seguimiento ELSE NULL END AS codigo_seguimiento,
            CASE WHEN b.estado <> 'Libre' THEN e.estado ELSE NULL END AS envio_estado,
            CASE WHEN b.estado <> 'Libre' THEN c.razon_social ELSE NULL END AS cliente_nombre,
            CASE WHEN b.estado <> 'Libre' THEN e.peso_kg ELSE NULL END AS peso_kg,
            CASE WHEN b.estado <> 'Libre' THEN e.cantidad_bultos ELSE NULL END AS cantidad_bultos,
            CASE WHEN b.estado <> 'Libre' THEN ta.estado ELSE NULL END AS tramite_aduana_estado,
            CASE WHEN b.estado <> 'Libre' THEN COALESCE(ta.estado = 'Liberado / Levante', FALSE) ELSE FALSE END
                AS levantado,
            CASE WHEN b.estado = 'Cuarentena' THEN mov.observaciones ELSE NULL END AS motivo_cuarentena,
            mov.fecha_hora AS ultimo_movimiento_en
        FROM bahia_transito b
        LEFT JOIN LATERAL (
            SELECT m.id_envio, m.observaciones, m.fecha_hora
            FROM movimiento_almacen m
            WHERE m.id_bahia = b.id_bahia
              AND m.tipo_movimiento IN ('Check-in Origen', 'Check-in Destino')
            ORDER BY m.fecha_hora DESC, m.id_movimiento DESC
            LIMIT 1
        ) mov ON b.estado <> 'Libre'
        LEFT JOIN envio e ON e.id_envio = mov.id_envio
        LEFT JOIN cliente c ON c.id_cliente = e.id_cliente
        LEFT JOIN tramite_aduanero ta ON ta.id_envio = e.id_envio
    """

    id_bahia = models.BigIntegerField(primary_key=True)
    recinto_cfs = models.CharField(max_length=150)
    codigo_bahia = models.CharField(max_length=30)
    estado = models.CharField(max_length=20)
    id_envio = models.BigIntegerField(null=True)
    codigo_seguimiento = models.CharField(max_length=30, null=True)
    envio_estado = models.CharField(max_length=25, null=True)
    cliente_nombre = models.CharField(max_length=150, null=True)
    peso_kg = models.DecimalField(max_digits=10, decimal_places=2, null=True)
    cantidad_bultos = models.IntegerField(null=True)
    tramite_aduana_estado = models.CharField(max_length=30, null=True)
    levantado = models.BooleanField()
    motivo_cuarentena = models.TextField(null=True)
    ultimo_movimiento_en = models.DateTimeField(null=True)

    class Meta:
        db_table = "v_almacen_bahias"
        managed = False
