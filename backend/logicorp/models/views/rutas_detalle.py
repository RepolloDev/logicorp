from django.contrib.postgres.fields import ArrayField
from django.db import models
from django_pgviews import view as pg


class VistaRutasDetalle(pg.ReadOnlyView):
    sql = """
        SELECT
            r.id_ruta,
            r.codigo,
            r.nombre,
            COALESCE(
                (
                    SELECT g1.nombre_zona
                    FROM ruta_geocerca rg1
                    JOIN geocerca g1 ON g1.id_geocerca = rg1.id_geocerca
                    WHERE rg1.id_ruta = r.id_ruta
                    ORDER BY rg1.orden ASC
                    LIMIT 1
                ),
                ''
            ) AS origen,
            COALESCE(
                (
                    SELECT g2.nombre_zona
                    FROM ruta_geocerca rg2
                    JOIN geocerca g2 ON g2.id_geocerca = rg2.id_geocerca
                    WHERE rg2.id_ruta = r.id_ruta
                    ORDER BY rg2.orden DESC
                    LIMIT 1
                ),
                ''
            ) AS destino,
            r.distancia_km,
            r.tarifa_base_usd,
            COUNT(rg.id_geocerca)::INTEGER AS cantidad_nodos,
            COALESCE(
                ARRAY_AGG(g.codigo ORDER BY rg.orden) FILTER (WHERE g.codigo IS NOT NULL),
                ARRAY[]::VARCHAR[]
            ) AS nodos_codigos,
            COALESCE(
                JSONB_AGG(
                    JSONB_BUILD_OBJECT(
                        'codigo', g.codigo,
                        'nombre', g.nombre_zona,
                        'tipo', g.tipo_zona,
                        'lat', g.latitud_centro,
                        'lng', g.longitud_centro
                    )
                    ORDER BY rg.orden
                ) FILTER (WHERE g.id_geocerca IS NOT NULL),
                '[]'::JSONB
            ) AS puntos_ruta_json
        FROM ruta r
        LEFT JOIN ruta_geocerca rg ON rg.id_ruta = r.id_ruta
        LEFT JOIN geocerca g ON g.id_geocerca = rg.id_geocerca
        GROUP BY r.id_ruta, r.codigo, r.nombre, r.distancia_km, r.tarifa_base_usd
    """

    id_ruta = models.BigIntegerField(primary_key=True)
    codigo = models.CharField(max_length=30)
    nombre = models.CharField(max_length=180)
    origen = models.CharField(max_length=150)
    destino = models.CharField(max_length=150)
    distancia_km = models.DecimalField(max_digits=8, decimal_places=2)
    tarifa_base_usd = models.DecimalField(max_digits=10, decimal_places=2)
    cantidad_nodos = models.IntegerField()
    nodos_codigos = ArrayField(models.CharField(max_length=30))
    puntos_ruta_json = models.JSONField()

    class Meta:
        db_table = "v_rutas_detalle"
        managed = False
