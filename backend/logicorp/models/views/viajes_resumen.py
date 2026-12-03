from django.db import models
from django_pgviews import view as pg


class VistaViajesResumen(pg.ReadOnlyView):
    dependencies = ["logicorp.VistaRutasDetalle"]

    sql = """
        SELECT
            v.id_viaje,
            v.codigo,
            v.estado,
            v.modalidad,
            v.nro_crt,
            v.nro_mic_dta,
            v.fecha_salida,
            v.id_ruta,
            rd.codigo AS ruta_codigo,
            rd.nombre AS ruta_nombre,
            v.id_camion,
            cam.placa AS camion_placa,
            cam.capacidad_kg,
            v.id_conductor,
            cond.nombre_completo AS conductor_nombre,
            COALESCE(carga.carga_kg, 0)::NUMERIC(10,2) AS carga_kg,
            COALESCE(carga.cantidad_envios, 0)::INTEGER AS cantidad_envios,
            ROUND((COALESCE(carga.carga_kg, 0) / NULLIF(cam.capacidad_kg, 0)) * 100.0, 1)::NUMERIC(5,1)
                AS porcentaje_capacidad,
            gps.latitud AS ultima_latitud,
            gps.longitud AS ultima_longitud,
            gps.velocidad_kmh AS ultima_velocidad_kmh,
            gps.progreso_ruta_pct,
            gps.desvio_km,
            CASE
                WHEN gps.velocidad_kmh IS NOT NULL AND gps.velocidad_kmh > 0 THEN
                    ROUND(
                        (rd.distancia_km * (1.0 - COALESCE(gps.progreso_ruta_pct, 0) / 100.0))
                        / gps.velocidad_kmh,
                        1
                    )::NUMERIC(8,1)
                ELSE NULL
            END AS eta_horas,
            gps.geocerca_codigo AS geocerca_actual_codigo,
            gps.geocerca_nombre AS geocerca_actual_nombre,
            gps.marca_tiempo AS ultima_marca_tiempo
        FROM viaje v
        JOIN v_rutas_detalle rd ON rd.id_ruta = v.id_ruta
        JOIN camion cam ON cam.id_camion = v.id_camion
        JOIN conductor cond ON cond.id_conductor = v.id_conductor
        LEFT JOIN LATERAL (
            SELECT
                COALESCE(SUM(e.peso_kg), 0) AS carga_kg,
                COUNT(e.id_envio) AS cantidad_envios
            FROM envio e
            WHERE e.id_viaje = v.id_viaje
        ) carga ON TRUE
        LEFT JOIN LATERAL (
            SELECT
                p.latitud,
                p.longitud,
                p.velocidad_kmh,
                p.progreso_ruta_pct,
                p.desvio_km,
                p.marca_tiempo,
                g.codigo AS geocerca_codigo,
                g.nombre_zona AS geocerca_nombre
            FROM punto_gps p
            LEFT JOIN geocerca g ON g.id_geocerca = p.id_geocerca
            WHERE p.id_viaje = v.id_viaje
            ORDER BY p.marca_tiempo DESC, p.id_punto DESC
            LIMIT 1
        ) gps ON TRUE
    """

    id_viaje = models.BigIntegerField(primary_key=True)
    codigo = models.CharField(max_length=30)
    estado = models.CharField(max_length=20)
    modalidad = models.CharField(max_length=10)
    nro_crt = models.CharField(max_length=60)
    nro_mic_dta = models.CharField(max_length=60)
    fecha_salida = models.DateTimeField()
    id_ruta = models.BigIntegerField()
    ruta_codigo = models.CharField(max_length=30)
    ruta_nombre = models.CharField(max_length=180)
    id_camion = models.BigIntegerField()
    camion_placa = models.CharField(max_length=20)
    capacidad_kg = models.DecimalField(max_digits=10, decimal_places=2)
    id_conductor = models.BigIntegerField()
    conductor_nombre = models.CharField(max_length=150)
    carga_kg = models.DecimalField(max_digits=10, decimal_places=2)
    cantidad_envios = models.IntegerField()
    porcentaje_capacidad = models.DecimalField(max_digits=5, decimal_places=1, null=True)
    ultima_latitud = models.DecimalField(max_digits=9, decimal_places=6, null=True)
    ultima_longitud = models.DecimalField(max_digits=9, decimal_places=6, null=True)
    ultima_velocidad_kmh = models.DecimalField(max_digits=6, decimal_places=2, null=True)
    progreso_ruta_pct = models.DecimalField(max_digits=5, decimal_places=2, null=True)
    desvio_km = models.DecimalField(max_digits=8, decimal_places=2, null=True)
    eta_horas = models.DecimalField(max_digits=8, decimal_places=1, null=True)
    geocerca_actual_codigo = models.CharField(max_length=30, null=True)
    geocerca_actual_nombre = models.CharField(max_length=150, null=True)
    ultima_marca_tiempo = models.DateTimeField(null=True)

    class Meta:
        db_table = "v_viajes_resumen"
        managed = False
