from django.db import models
from django_pgviews import view as pg


class VistaAlmacenColas(pg.ReadOnlyView):
    dependencies = ["logicorp.VistaEnviosResumen"]

    sql = """
        SELECT
            'origen'::VARCHAR(20) AS etapa_cola,
            er.id_envio,
            er.codigo_seguimiento,
            er.cliente_nombre,
            er.ruta_codigo,
            er.destino,
            er.peso_kg,
            er.cantidad_bultos,
            er.estado,
            er.canal_aduana
        FROM v_envios_resumen er
        WHERE er.estado = 'Registrado'

        UNION ALL

        SELECT
            'destino'::VARCHAR(20) AS etapa_cola,
            er.id_envio,
            er.codigo_seguimiento,
            er.cliente_nombre,
            er.ruta_codigo,
            er.destino,
            er.peso_kg,
            er.cantidad_bultos,
            er.estado,
            er.canal_aduana
        FROM v_envios_resumen er
        WHERE (
            er.estado = 'LiberadoAduana'
            OR (
                er.estado = 'EnTransito'
                AND er.id_viaje IS NOT NULL
                AND EXISTS (
                    SELECT 1
                    FROM punto_gps p
                    JOIN geocerca g ON g.id_geocerca = p.id_geocerca
                    WHERE p.id_viaje = er.id_viaje
                      AND g.tipo_zona = 'Almacen'
                      AND p.id_punto = (
                          SELECT p2.id_punto
                          FROM punto_gps p2
                          WHERE p2.id_viaje = er.id_viaje
                          ORDER BY p2.marca_tiempo DESC, p2.id_punto DESC
                          LIMIT 1
                      )
                )
            )
        )
        AND NOT EXISTS (
            SELECT 1 FROM movimiento_almacen m
            WHERE m.id_envio = er.id_envio
              AND m.tipo_movimiento = 'Check-in Destino'
        )
    """

    etapa_cola = models.CharField(max_length=20)
    id_envio = models.BigIntegerField(primary_key=True)
    codigo_seguimiento = models.CharField(max_length=30)
    cliente_nombre = models.CharField(max_length=150)
    ruta_codigo = models.CharField(max_length=30)
    destino = models.CharField(max_length=150)
    peso_kg = models.DecimalField(max_digits=10, decimal_places=2)
    cantidad_bultos = models.IntegerField()
    estado = models.CharField(max_length=25)
    canal_aduana = models.CharField(max_length=20, null=True)

    class Meta:
        db_table = "v_almacen_colas"
        managed = False
