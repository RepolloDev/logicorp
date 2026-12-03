from django.db import models
from django_pgviews import view as pg


class VistaConductoresDisponibilidad(pg.ReadOnlyView):
    sql = """
        SELECT
            c.id_conductor,
            c.nombre_completo,
            c.licencia,
            c.telefono,
            c.tipo_vinculacion,
            EXISTS (
                SELECT 1 FROM viaje v
                WHERE v.id_conductor = c.id_conductor
                  AND v.estado = 'En Ruta'
            ) AS en_ruta,
            EXISTS (
                SELECT 1 FROM viaje v
                WHERE v.id_conductor = c.id_conductor
                  AND v.estado = 'Programado'
            ) AS en_programado,
            NOT EXISTS (
                SELECT 1 FROM viaje v
                WHERE v.id_conductor = c.id_conductor
                  AND v.estado IN ('En Ruta', 'Programado')
            ) AS disponible
        FROM conductor c
    """

    id_conductor = models.BigIntegerField(primary_key=True)
    nombre_completo = models.CharField(max_length=150)
    licencia = models.CharField(max_length=60)
    telefono = models.CharField(max_length=30)
    tipo_vinculacion = models.CharField(max_length=20)
    en_ruta = models.BooleanField()
    en_programado = models.BooleanField()
    disponible = models.BooleanField()

    class Meta:
        db_table = "v_conductores_disponibilidad"
        managed = False
