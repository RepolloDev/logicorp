from django.db import models
from django_pgviews import view as pg


class VistaEnviosResumen(pg.ReadOnlyView):
    dependencies = [
        "logicorp.VistaRutasDetalle",
        "logicorp.VistaFacturasResumen",
    ]

    sql = """
        SELECT
            e.id_envio,
            e.codigo_seguimiento,
            e.id_cliente,
            c.razon_social AS cliente_nombre,
            e.id_ruta,
            rd.codigo AS ruta_codigo,
            rd.origen,
            rd.destino,
            e.id_viaje,
            v.codigo AS viaje_codigo,
            e.tipo_operacion,
            e.modalidad,
            e.peso_kg,
            e.cantidad_bultos,
            e.estado,
            e.estado_previo_pausa,
            ta.canal AS canal_aduana,
            ta.estado AS estado_tramite_aduana,
            CASE
                WHEN ta.id_tramite IS NOT NULL THEN
                    ROUND(EXTRACT(EPOCH FROM (NOW() - ta.fecha_ingreso)) / 3600.0, 1)::NUMERIC(8,1)
                ELSE NULL
            END AS horas_en_tramite,
            fr.estado_cobro,
            fr.total_final_usd,
            e.fecha_creacion
        FROM envio e
        JOIN cliente c ON c.id_cliente = e.id_cliente
        JOIN v_rutas_detalle rd ON rd.id_ruta = e.id_ruta
        LEFT JOIN viaje v ON v.id_viaje = e.id_viaje
        LEFT JOIN tramite_aduanero ta ON ta.id_envio = e.id_envio
        LEFT JOIN v_facturas_resumen fr ON fr.id_envio = e.id_envio
    """

    id_envio = models.BigIntegerField(primary_key=True)
    codigo_seguimiento = models.CharField(max_length=30)
    id_cliente = models.BigIntegerField()
    cliente_nombre = models.CharField(max_length=150)
    id_ruta = models.BigIntegerField()
    ruta_codigo = models.CharField(max_length=30)
    origen = models.CharField(max_length=150)
    destino = models.CharField(max_length=150)
    id_viaje = models.BigIntegerField(null=True)
    viaje_codigo = models.CharField(max_length=30, null=True)
    tipo_operacion = models.CharField(max_length=20)
    modalidad = models.CharField(max_length=10)
    peso_kg = models.DecimalField(max_digits=10, decimal_places=2)
    cantidad_bultos = models.IntegerField()
    estado = models.CharField(max_length=25)
    estado_previo_pausa = models.CharField(max_length=25, null=True)
    canal_aduana = models.CharField(max_length=20, null=True)
    estado_tramite_aduana = models.CharField(max_length=30, null=True)
    horas_en_tramite = models.DecimalField(max_digits=8, decimal_places=1, null=True)
    estado_cobro = models.CharField(max_length=20, null=True)
    total_final_usd = models.DecimalField(max_digits=12, decimal_places=2, null=True)
    fecha_creacion = models.DateTimeField()

    class Meta:
        db_table = "v_envios_resumen"
        managed = False
