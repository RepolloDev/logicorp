from django.db import models
from django_pgviews import view as pg


class VistaClienteEnvios(pg.ReadOnlyView):
    dependencies = [
        "logicorp.VistaEnviosResumen",
        "logicorp.VistaFacturasResumen",
    ]

    sql = """
        SELECT
            er.id_envio,
            er.id_cliente,
            er.codigo_seguimiento,
            er.ruta_codigo,
            er.origen,
            er.destino,
            er.tipo_operacion,
            er.modalidad,
            er.peso_kg,
            er.cantidad_bultos,
            er.estado,
            er.canal_aduana,
            er.estado_tramite_aduana,
            fr.numero_factura,
            fr.estado_cobro,
            fr.precio_acordado_usd,
            fr.total_imprevistos_facturables_usd,
            fr.total_final_usd,
            (er.estado = 'EntregadoPOD') AS entregado,
            pod.receptor_entrega,
            pod.fecha_hora AS fecha_entrega,
            er.fecha_creacion
        FROM v_envios_resumen er
        LEFT JOIN v_facturas_resumen fr ON fr.id_envio = er.id_envio
        LEFT JOIN LATERAL (
            SELECT m.receptor_entrega, m.fecha_hora
            FROM movimiento_almacen m
            WHERE m.id_envio = er.id_envio
              AND m.tipo_movimiento = 'Check-out POD'
            ORDER BY m.fecha_hora DESC, m.id_movimiento DESC
            LIMIT 1
        ) pod ON TRUE
    """

    id_envio = models.BigIntegerField(primary_key=True)
    id_cliente = models.BigIntegerField()
    codigo_seguimiento = models.CharField(max_length=30)
    ruta_codigo = models.CharField(max_length=30)
    origen = models.CharField(max_length=150)
    destino = models.CharField(max_length=150)
    tipo_operacion = models.CharField(max_length=20)
    modalidad = models.CharField(max_length=10)
    peso_kg = models.DecimalField(max_digits=10, decimal_places=2)
    cantidad_bultos = models.IntegerField()
    estado = models.CharField(max_length=25)
    canal_aduana = models.CharField(max_length=20, null=True)
    estado_tramite_aduana = models.CharField(max_length=30, null=True)
    numero_factura = models.CharField(max_length=40, null=True)
    estado_cobro = models.CharField(max_length=20, null=True)
    precio_acordado_usd = models.DecimalField(max_digits=12, decimal_places=2, null=True)
    total_imprevistos_facturables_usd = models.DecimalField(max_digits=12, decimal_places=2, null=True)
    total_final_usd = models.DecimalField(max_digits=12, decimal_places=2, null=True)
    entregado = models.BooleanField()
    receptor_entrega = models.CharField(max_length=150, null=True)
    fecha_entrega = models.DateTimeField(null=True)
    fecha_creacion = models.DateTimeField()

    class Meta:
        db_table = "v_cliente_envios"
        managed = False
