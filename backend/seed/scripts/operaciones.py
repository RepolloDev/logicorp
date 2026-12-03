"""
Carga operativa variada y cronológicamente consistente.
Todas las transiciones de estado, generación de códigos (SOL/LGC/VJ/FAC),
ocupación de bahías, cuarentenas, detección de geocercas y alertas se ejecutan
respetando los triggers reales de PostgreSQL sin deshabilitar validaciones.
"""

from datetime import timedelta
from decimal import Decimal

from django.db import connection
from django.utils import timezone

from logicorp.middleware import contexto_auditoria
from logicorp.models import (
    Alerta,
    CanalAduana,
    DocumentoEnvio,
    Envio,
    EstadoCliente,
    EstadoCobroFactura,
    EstadoEnvio,
    EstadoSolicitud,
    EstadoTramiteAduana,
    EstadoViaje,
    Factura,
    GastoImprevisto,
    HitoSeguimiento,
    ModalidadCarga,
    ModuloHito,
    MovimientoAlmacen,
    OrigenHito,
    PuntoGps,
    SeveridadAlerta,
    SolicitudServicio,
    TipoAlerta,
    TipoDocumentoAduana,
    TipoDocumentoEnvio,
    TipoMovimientoAlmacen,
    TipoOperacion,
    TramiteAduanero,
    Viaje,
)


def _crear_envio_con_factura(
    *,
    cliente,
    ruta,
    tipo_operacion: str,
    modalidad: str,
    peso_kg: str,
    bultos: int,
    precio_usd: str,
    costo_usd: str,
    fecha_creacion,
    solicitud=None,
) -> tuple[Envio, Factura]:
    envio = Envio.objects.create(
        cliente=cliente,
        solicitud=solicitud,
        ruta=ruta,
        tipo_operacion=tipo_operacion,
        modalidad=modalidad,
        peso_kg=Decimal(peso_kg),
        cantidad_bultos=bultos,
        fecha_creacion=fecha_creacion,
    )
    envio.refresh_from_db()
    factura = Factura.objects.create(
        envio=envio,
        precio_acordado_usd=Decimal(precio_usd),
        costo_interno_base_usd=Decimal(costo_usd),
        estado_cobro=EstadoCobroFactura.PRELIMINAR,
    )
    return envio, factura


def poblar_operaciones(cat: dict[str, dict]) -> dict[str, list]:
    """Crea solicitudes, envíos, viajes, aduana, almacén, GPS, gastos, documentos y facturas."""
    ahora = timezone.now()
    rutas = cat["rutas"]
    clientes = cat["clientes"]
    usuarios = cat["usuarios"]
    camiones = cat["camiones"]
    conductores = cat["conductores"]
    bahias = cat["bahias"]

    admin = usuarios["admin"]
    operador = usuarios["operador"]
    almacen = usuarios["almacen"]
    cli_andina_usr = usuarios["cliente_andina"]

    solicitudes = []
    envios = []
    viajes = []

    # ------------------------------------------------------------------
    # 1. Solicitudes comerciales (Abierta, Cotizada, Consolidada, Rechazada)
    # ------------------------------------------------------------------
    with contexto_auditoria(cli_andina_usr.id_usuario, "Solicitud inicial desde Portal Cliente"):
        sol_1 = SolicitudServicio.objects.create(
            cliente=clientes["andina"],
            ruta=rutas["R-ARI-LPB"],
            creado_por=cli_andina_usr,
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.FCL,
            peso_kg=Decimal("18500.00"),
            cantidad_bultos=24,
            ppi_usd=Decimal("1850.00"),
            pi_usd=Decimal("1320.00"),
            notas_acuerdo="Carga paletizada seca lista en Puerto de Arica (TPA).",
            estado=EstadoSolicitud.ABIERTA,
            fecha_creacion=ahora - timedelta(days=2, hours=4),
        )
        sol_1.refresh_from_db()
        solicitudes.append(sol_1)

    with contexto_auditoria(operador.id_usuario, "Cotización comercial preparada"):
        sol_2 = SolicitudServicio.objects.create(
            cliente=clientes["distsur"],
            ruta=rutas["R-IQQ-ORU"],
            creado_por=operador,
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.LCL,
            peso_kg=Decimal("6400.00"),
            cantidad_bultos=10,
            ppi_usd=Decimal("980.00"),
            pi_usd=Decimal("690.00"),
            notas_acuerdo="Pendiente regularización de cuenta comercial (cliente pausado).",
            estado=EstadoSolicitud.COTIZADA,
            fecha_creacion=ahora - timedelta(days=2, hours=1),
        )
        sol_2.refresh_from_db()
        solicitudes.append(sol_2)

        sol_3 = SolicitudServicio.objects.create(
            cliente=clientes["agrooriente"],
            ruta=rutas["R-ARI-SRZ"],
            creado_por=operador,
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.FCL,
            peso_kg=Decimal("21800.00"),
            cantidad_bultos=30,
            ppi_usd=Decimal("3650.00"),
            pi_usd=Decimal("2640.00"),
            notas_acuerdo="Contrato firmado adjunto. Salida directa eje central.",
            estado=EstadoSolicitud.CONSOLIDADA,
            fecha_creacion=ahora - timedelta(days=3, hours=6),
        )
        sol_3.refresh_from_db()
        solicitudes.append(sol_3)

        sol_4 = SolicitudServicio.objects.create(
            cliente=clientes["altiplano"],
            ruta=rutas["R-IQQ-SRZ"],
            creado_por=operador,
            tipo_operacion=TipoOperacion.EXPORTACION,
            modalidad=ModalidadCarga.FCL,
            peso_kg=Decimal("12000.00"),
            cantidad_bultos=16,
            ppi_usd=Decimal("2900.00"),
            pi_usd=Decimal("2150.00"),
            notas_acuerdo="Requería transporte refrigerado fuera de disponibilidad.",
            motivo_rechazo="Tipo de unidad fuera del alcance de carga seca paletizada.",
            estado=EstadoSolicitud.RECHAZADA,
            fecha_creacion=ahora - timedelta(days=4),
        )
        sol_4.refresh_from_db()
        solicitudes.append(sol_4)

        sol_5 = SolicitudServicio.objects.create(
            cliente=clientes["pacifico"],
            ruta=rutas["R-LPB-ARI"],
            creado_por=operador,
            tipo_operacion=TipoOperacion.EXPORTACION,
            modalidad=ModalidadCarga.FCL,
            peso_kg=Decimal("16200.00"),
            cantidad_bultos=20,
            ppi_usd=Decimal("1780.00"),
            pi_usd=Decimal("1240.00"),
            notas_acuerdo="Cotización aprobada para cliente activo, lista para consolidar.",
            estado=EstadoSolicitud.COTIZADA,
            fecha_creacion=ahora - timedelta(hours=18),
        )
        sol_5.refresh_from_db()
        solicitudes.append(sol_5)

    # ------------------------------------------------------------------
    # 2. Envíos en distintos estados operativos (14 órdenes consistentes)
    # ------------------------------------------------------------------
    with contexto_auditoria(operador.id_usuario, "Registro y operación de órdenes de envío"):
        # Envío 1: EnAlmacen (CFS El Alto B-02, listo para Check-out POD)
        env_1, _ = _crear_envio_con_factura(
            cliente=clientes["altiplano"],
            ruta=rutas["R-ARI-LPB"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.LCL,
            peso_kg="11500.00",
            bultos=18,
            precio_usd="1450.00",
            costo_usd="980.00",
            fecha_creacion=ahora - timedelta(days=5),
        )
        TramiteAduanero.objects.create(
            envio=env_1,
            aduana="Aduana Interior La Paz (El Alto)",
            tipo_documento=TipoDocumentoAduana.DIM,
            nro_documento="DIM-2026-0401",
            canal=CanalAduana.VERDE,
            estado=EstadoTramiteAduana.LIBERADO,
            ruta_archivo="aduana/seed/levante_dim_2026_0401.pdf",
            observaciones="Levante automático canal verde sin observaciones.",
            fecha_ingreso=ahora - timedelta(days=3, hours=10),
        )
        MovimientoAlmacen.objects.create(
            envio=env_1,
            bahia=bahias["B-02"],
            registrado_por=almacen,
            tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_DESTINO,
            peso_bascula_kg=Decimal("11540.00"),
            bultos_recibidos=18,
            precinto_intacto=True,
            observaciones="Recepción conforme en báscula CFS El Alto.",
            fecha_hora=ahora - timedelta(days=1, hours=6),
        )
        DocumentoEnvio.objects.create(
            envio=env_1,
            subido_por=operador,
            tipo=TipoDocumentoEnvio.CONTRATO,
            nombre_archivo="Contrato_Altiplano_LGC-0001.pdf",
            ruta_archivo="envios/seed/contrato_lgc_0001.pdf",
            visible_cliente=True,
        )
        envios.append(env_1)

        # Envío 2: RetenidoAduana en VJ-02 (En Ruta, Tambo Quemado, Canal Rojo + Detención)
        env_2, _ = _crear_envio_con_factura(
            cliente=clientes["andina"],
            ruta=rutas["R-ARI-LPB"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.FCL,
            peso_kg="21000.00",
            bultos=26,
            precio_usd="1850.00",
            costo_usd="1310.00",
            fecha_creacion=ahora - timedelta(days=4),
        )
        DocumentoEnvio.objects.create(
            envio=env_2,
            subido_por=cli_andina_usr,
            tipo=TipoDocumentoEnvio.DOC_CLIENTE,
            nombre_archivo="PackingList_Andina_0002.pdf",
            ruta_archivo="envios/seed/packing_lgc_0002.pdf",
            visible_cliente=True,
        )
        GastoImprevisto.objects.create(
            envio=env_2,
            registrado_por=operador,
            concepto="Estadía por inspección física canal rojo en Tambo Quemado",
            monto_usd=Decimal("280.00"),
            es_facturable_cliente=True,
            ruta_respaldo="gastos/seed/respaldo_estadia_0002.pdf",
            fecha_hora=ahora - timedelta(hours=18),
        )
        GastoImprevisto.objects.create(
            envio=env_2,
            registrado_por=operador,
            concepto="Viático adicional de chofer en frontera",
            monto_usd=Decimal("85.00"),
            es_facturable_cliente=False,
            fecha_hora=ahora - timedelta(hours=16),
        )
        envios.append(env_2)

        # Envíos 3 y 4: EnTransito (LCL consolidados en VJ-03 por Pisiga)
        env_3, _ = _crear_envio_con_factura(
            cliente=clientes["distsur"],
            ruta=rutas["R-IQQ-ORU"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.LCL,
            peso_kg="7800.00",
            bultos=12,
            precio_usd="1120.00",
            costo_usd="760.00",
            fecha_creacion=ahora - timedelta(days=3, hours=12),
        )
        env_4, _ = _crear_envio_con_factura(
            cliente=clientes["minera"],
            ruta=rutas["R-IQQ-ORU"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.LCL,
            peso_kg="6400.00",
            bultos=10,
            precio_usd="980.00",
            costo_usd="680.00",
            fecha_creacion=ahora - timedelta(days=3, hours=11),
        )
        envios.extend([env_3, env_4])

        # Envío 5: EnTransito (FCL vinculado a sol_3 en VJ-04 hacia Santa Cruz)
        env_5, _ = _crear_envio_con_factura(
            cliente=clientes["agrooriente"],
            solicitud=sol_3,
            ruta=rutas["R-ARI-SRZ"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.FCL,
            peso_kg="21800.00",
            bultos=30,
            precio_usd="3650.00",
            costo_usd="2640.00",
            fecha_creacion=ahora - timedelta(days=3, hours=5),
        )
        DocumentoEnvio.objects.create(
            envio=env_5,
            subido_por=operador,
            tipo=TipoDocumentoEnvio.CONTRATO,
            nombre_archivo="Contrato_AgroOriente_SOL-003.pdf",
            ruta_archivo="envios/seed/contrato_agrooriente_003.pdf",
            visible_cliente=True,
        )
        HitoSeguimiento.objects.create(
            envio=env_5,
            usuario=operador,
            modulo=ModuloHito.COMERCIAL,
            origen_hito=OrigenHito.AUTOMATICO,
            descripcion=f"Orden consolidada desde solicitud comercial {sol_3.codigo}.",
            visible_cliente=True,
            fecha_hora=ahora - timedelta(days=3, hours=5),
        )
        MovimientoAlmacen.objects.create(
            envio=env_5,
            bahia=bahias["SRZ-B01"],
            registrado_por=almacen,
            tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_ORIGEN,
            peso_bascula_kg=Decimal("21800.00"),
            bultos_recibidos=30,
            precinto_intacto=True,
            observaciones="Verificado en origen antes de despacho en eje central.",
            fecha_hora=ahora - timedelta(days=2, hours=20),
        )
        envios.append(env_5)

        # Envío 6: EntregadoPOD + Factura Pagada (VJ-05 Finalizado)
        env_6, fac_6 = _crear_envio_con_factura(
            cliente=clientes["ferreind"],
            ruta=rutas["R-ARI-ORU"],
            tipo_operacion=TipoOperacion.EXPORTACION,
            modalidad=ModalidadCarga.FCL,
            peso_kg="19400.00",
            bultos=24,
            precio_usd="2050.00",
            costo_usd="1420.00",
            fecha_creacion=ahora - timedelta(days=8),
        )
        envios.append(env_6)

        # Envío 7: Cuarentena en CFS El Alto Q-01 (precinto violado)
        env_7, _ = _crear_envio_con_factura(
            cliente=clientes["altiplano"],
            ruta=rutas["R-IQQ-ORU"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.LCL,
            peso_kg="9800.00",
            bultos=14,
            precio_usd="1340.00",
            costo_usd="890.00",
            fecha_creacion=ahora - timedelta(days=6),
        )
        TramiteAduanero.objects.create(
            envio=env_7,
            aduana="Aduana Interior Oruro (Pasto Grande)",
            tipo_documento=TipoDocumentoAduana.DIM,
            nro_documento="DIM-2026-0407",
            canal=CanalAduana.AMARILLO,
            estado=EstadoTramiteAduana.EN_RECINTO,
            observaciones="Aforo documental en revisión.",
            fecha_ingreso=ahora - timedelta(days=2),
        )
        MovimientoAlmacen.objects.create(
            envio=env_7,
            bahia=bahias["Q-01"],
            registrado_por=almacen,
            tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_DESTINO,
            peso_bascula_kg=Decimal("9800.00"),
            bultos_recibidos=14,
            precinto_intacto=False,
            observaciones="Precinto violado detectado en check-in de destino.",
            fecha_hora=ahora - timedelta(hours=12),
        )
        envios.append(env_7)

        # Envío 8: Registrado (cola de origen)
        env_8, _ = _crear_envio_con_factura(
            cliente=clientes["andina"],
            ruta=rutas["R-ARI-LPB"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.FCL,
            peso_kg="18500.00",
            bultos=24,
            precio_usd="1850.00",
            costo_usd="1300.00",
            fecha_creacion=ahora - timedelta(hours=20),
        )
        envios.append(env_8)

        # Envíos 9 y 10: VerificadoOrigen y asignados a VJ-01 Programado
        env_9, _ = _crear_envio_con_factura(
            cliente=clientes["andina"],
            ruta=rutas["R-ARI-LPB"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.LCL,
            peso_kg="12000.00",
            bultos=16,
            precio_usd="1420.00",
            costo_usd="950.00",
            fecha_creacion=ahora - timedelta(hours=14),
        )
        MovimientoAlmacen.objects.create(
            envio=env_9,
            bahia=bahias["B-03"],
            registrado_por=almacen,
            tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_ORIGEN,
            peso_bascula_kg=Decimal("12000.00"),
            bultos_recibidos=16,
            precinto_intacto=True,
            observaciones="Paletizado y verificado para consolidación LCL.",
            fecha_hora=ahora - timedelta(hours=10),
        )
        env_10, _ = _crear_envio_con_factura(
            cliente=clientes["pacifico"],
            ruta=rutas["R-ARI-LPB"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.LCL,
            peso_kg="12500.00",
            bultos=18,
            precio_usd="1480.00",
            costo_usd="990.00",
            fecha_creacion=ahora - timedelta(hours=13),
        )
        MovimientoAlmacen.objects.create(
            envio=env_10,
            bahia=bahias["B-04"],
            registrado_por=almacen,
            tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_ORIGEN,
            peso_bascula_kg=Decimal("12480.00"),
            bultos_recibidos=18,
            precinto_intacto=True,
            observaciones="Peso dentro de tolerancia, listo para embarque.",
            fecha_hora=ahora - timedelta(hours=9),
        )
        envios.extend([env_9, env_10])

        # Envío 11: EnPausa (pausado antes de ruta; trigger guarda estado_previo_pausa)
        env_11, _ = _crear_envio_con_factura(
            cliente=clientes["electroandes"],
            ruta=rutas["R-ARI-LPB"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.LCL,
            peso_kg="9600.00",
            bultos=14,
            precio_usd="1260.00",
            costo_usd="860.00",
            fecha_creacion=ahora - timedelta(hours=11),
        )
        env_11.estado = EstadoEnvio.EN_PAUSA
        env_11.save(update_fields=["estado"])
        envios.append(env_11)

        # Envío 12: LiberadoAduana (en cola de destino CFS)
        env_12, _ = _crear_envio_con_factura(
            cliente=clientes["quimica"],
            ruta=rutas["R-ARI-LPB"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.LCL,
            peso_kg="11200.00",
            bultos=16,
            precio_usd="1520.00",
            costo_usd="1040.00",
            fecha_creacion=ahora - timedelta(days=2),
        )
        TramiteAduanero.objects.create(
            envio=env_12,
            aduana="Aduana Interior La Paz (El Alto)",
            tipo_documento=TipoDocumentoAduana.DIM,
            nro_documento="DIM-2026-0418",
            canal=CanalAduana.VERDE,
            estado=EstadoTramiteAduana.LIBERADO,
            ruta_archivo="aduana/seed/levante_dim_2026_0418.pdf",
            observaciones="Liberado para ingreso a CFS El Alto.",
            fecha_ingreso=ahora - timedelta(hours=28),
        )
        envios.append(env_12)

        # Envío 13: EntregadoPOD + Factura Emitida (con imprevisto facturable)
        env_13, _ = _crear_envio_con_factura(
            cliente=clientes["andina"],
            ruta=rutas["R-ARI-LPB"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.FCL,
            peso_kg="17600.00",
            bultos=22,
            precio_usd="1850.00",
            costo_usd="1280.00",
            fecha_creacion=ahora - timedelta(days=9),
        )
        GastoImprevisto.objects.create(
            envio=env_13,
            registrado_por=operador,
            concepto="Almacenamiento portuario extra en TPA Arica",
            monto_usd=Decimal("195.00"),
            es_facturable_cliente=True,
            ruta_respaldo="gastos/seed/respaldo_tpa_0013.pdf",
            fecha_hora=ahora - timedelta(days=6),
        )
        TramiteAduanero.objects.create(
            envio=env_13,
            aduana="Aduana Interior La Paz (El Alto)",
            tipo_documento=TipoDocumentoAduana.DIM,
            nro_documento="DIM-2026-0392",
            canal=CanalAduana.VERDE,
            estado=EstadoTramiteAduana.LIBERADO,
            ruta_archivo="aduana/seed/levante_dim_2026_0392.pdf",
            fecha_ingreso=ahora - timedelta(days=5),
        )
        MovimientoAlmacen.objects.create(
            envio=env_13,
            bahia=bahias["B-01"],
            registrado_por=almacen,
            tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_DESTINO,
            peso_bascula_kg=Decimal("17620.00"),
            bultos_recibidos=22,
            precinto_intacto=True,
            fecha_hora=ahora - timedelta(days=4, hours=4),
        )
        MovimientoAlmacen.objects.create(
            envio=env_13,
            bahia=bahias["B-01"],
            registrado_por=almacen,
            tipo_movimiento=TipoMovimientoAlmacen.CHECK_OUT_POD,
            receptor_entrega="Ing. Marcos Ticona · CI 6120491 LP",
            ruta_comprobante_entrega="pod/seed/pod_lgc_0013.pdf",
            observaciones="Entrega conforme en planta cliente.",
            fecha_hora=ahora - timedelta(days=3, hours=8),
        )
        envios.append(env_13)

        # Envío 14: Registrado en corredor de exportación Bolivia -> Chile (R-LPB-ARI)
        env_14, _ = _crear_envio_con_factura(
            cliente=clientes["zofri"],
            ruta=rutas["R-LPB-ARI"],
            tipo_operacion=TipoOperacion.EXPORTACION,
            modalidad=ModalidadCarga.FCL,
            peso_kg="15800.00",
            bultos=20,
            precio_usd="1780.00",
            costo_usd="1210.00",
            fecha_creacion=ahora - timedelta(hours=6),
        )
        envios.append(env_14)

        # Envío 15: EnAduana con canal Pendiente y En Transito Aduanero + documento interno (tipo 'otro')
        env_15, _ = _crear_envio_con_factura(
            cliente=clientes["electroandes"],
            ruta=rutas["R-ARI-ORU"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.LCL,
            peso_kg="8400.00",
            bultos=12,
            precio_usd="1290.00",
            costo_usd="870.00",
            fecha_creacion=ahora - timedelta(days=2, hours=6),
        )
        TramiteAduanero.objects.create(
            envio=env_15,
            aduana="Frontera Tambo Quemado / Chungará",
            tipo_documento=TipoDocumentoAduana.DIM,
            nro_documento="DIM-2026-0421",
            canal=CanalAduana.PENDIENTE,
            estado=EstadoTramiteAduana.EN_TRANSITO,
            observaciones="Declaración registrada, pendiente asignación de canal.",
            fecha_ingreso=ahora - timedelta(hours=14),
        )
        DocumentoEnvio.objects.create(
            envio=env_15,
            subido_por=operador,
            tipo=TipoDocumentoEnvio.OTRO,
            nombre_archivo="HojaRuta_Interna_0015.pdf",
            ruta_archivo="envios/seed/hoja_ruta_0015.pdf",
            visible_cliente=False,
        )
        envios.append(env_15)

        # Envío 16: EnAduana exportación con DEX en canal Amarillo (En Recinto)
        env_16, _ = _crear_envio_con_factura(
            cliente=clientes["agrooriente"],
            ruta=rutas["R-ORU-IQQ"],
            tipo_operacion=TipoOperacion.EXPORTACION,
            modalidad=ModalidadCarga.FCL,
            peso_kg="16900.00",
            bultos=22,
            precio_usd="1820.00",
            costo_usd="1260.00",
            fecha_creacion=ahora - timedelta(days=2, hours=10),
        )
        TramiteAduanero.objects.create(
            envio=env_16,
            aduana="Frontera Pisiga / Colchane",
            tipo_documento=TipoDocumentoAduana.DEX,
            nro_documento="DEX-2026-0422",
            canal=CanalAduana.AMARILLO,
            estado=EstadoTramiteAduana.EN_RECINTO,
            observaciones="Aforo documental DEX en verificación de certificados.",
            fecha_ingreso=ahora - timedelta(hours=19),
        )
        envios.append(env_16)

        # Envío 17: Cancelado antes de iniciar ruta + Factura Anulada
        env_17, fac_17 = _crear_envio_con_factura(
            cliente=clientes["quimica"],
            ruta=rutas["R-ANT-ORU"],
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.FCL,
            peso_kg="14000.00",
            bultos=18,
            precio_usd="2450.00",
            costo_usd="1720.00",
            fecha_creacion=ahora - timedelta(days=5, hours=3),
        )
        env_17.estado = EstadoEnvio.CANCELADO
        env_17.save(update_fields=["estado"])
        fac_17.estado_cobro = EstadoCobroFactura.ANULADA
        fac_17.motivo_estado = "Orden cancelada por desistimiento comercial del cliente antes de despacho."
        fac_17.save(update_fields=["estado_cobro", "motivo_estado"])
        envios.append(env_17)

    # ------------------------------------------------------------------
    # 3. Viajes (Programado, En Ruta x3, Finalizado, Cancelado) + GPS real
    # ------------------------------------------------------------------
    with contexto_auditoria(operador.id_usuario, "Programación y despacho de viajes"):
        # VJ-01: Programado LCL (env_9 + env_10 = 24,500 kg <= 28,000 kg)
        vj_1 = Viaje.objects.create(
            ruta=rutas["R-ARI-LPB"],
            camion=camiones["4582-LPT"],
            conductor=conductores["mario"],
            modalidad=ModalidadCarga.LCL,
            nro_crt="CRT-BO-0412",
            nro_mic_dta="MIC-2026-118",
            fecha_salida=ahora + timedelta(hours=10),
            estado=EstadoViaje.PROGRAMADO,
        )
        vj_1.refresh_from_db()
        env_9.viaje = vj_1
        env_9.save(update_fields=["viaje"])
        env_10.viaje = vj_1
        env_10.save(update_fields=["viaje"])
        viajes.append(vj_1)

        # VJ-02: En Ruta FCL (env_2 = 21,000 kg) -> ingresa a Tambo Quemado -> Canal Rojo
        vj_2 = Viaje.objects.create(
            ruta=rutas["R-ARI-LPB"],
            camion=camiones["3910-SCZ"],
            conductor=conductores["pedro"],
            modalidad=ModalidadCarga.FCL,
            nro_crt="CRT-BO-0415",
            nro_mic_dta="MIC-2026-121",
            fecha_salida=ahora - timedelta(days=2),
            estado=EstadoViaje.PROGRAMADO,
        )
        vj_2.refresh_from_db()
        env_2.viaje = vj_2
        env_2.save(update_fields=["viaje"])
        vj_2.estado = EstadoViaje.EN_RUTA
        vj_2.save(update_fields=["estado"])

        PuntoGps.objects.create(
            viaje=vj_2,
            latitud=Decimal("-18.414800"),
            longitud=Decimal("-70.298100"),
            velocidad_kmh=Decimal("52.00"),
            marca_tiempo=ahora - timedelta(hours=30),
        )
        PuntoGps.objects.create(
            viaje=vj_2,
            latitud=Decimal("-18.277893"),
            longitud=Decimal("-69.002026"),
            velocidad_kmh=Decimal("0.00"),
            marca_tiempo=ahora - timedelta(hours=24),
        )
        PuntoGps.objects.create(
            viaje=vj_2,
            latitud=Decimal("-18.277893"),
            longitud=Decimal("-69.002026"),
            velocidad_kmh=Decimal("0.00"),
            marca_tiempo=ahora - timedelta(hours=23, minutes=15),
        )
        tramite_2 = TramiteAduanero.objects.get(envio=env_2)
        tramite_2.canal = CanalAduana.ROJO
        tramite_2.estado = EstadoTramiteAduana.OBSERVADO
        tramite_2.observaciones = "Aforo físico solicitado en frontera Tambo Quemado."
        tramite_2.save()
        viajes.append(vj_2)

        # VJ-03: En Ruta LCL (env_3 + env_4 = 14,200 kg <= 24,000 kg) en tramo libre
        vj_3 = Viaje.objects.create(
            ruta=rutas["R-IQQ-ORU"],
            camion=camiones["1120-ORU"],
            conductor=conductores["luis"],
            modalidad=ModalidadCarga.LCL,
            nro_crt="CRT-BO-0401",
            nro_mic_dta="MIC-2026-109",
            fecha_salida=ahora - timedelta(days=1, hours=8),
            estado=EstadoViaje.PROGRAMADO,
        )
        vj_3.refresh_from_db()
        env_3.viaje = vj_3
        env_3.save(update_fields=["viaje"])
        env_4.viaje = vj_3
        env_4.save(update_fields=["viaje"])
        vj_3.estado = EstadoViaje.EN_RUTA
        vj_3.save(update_fields=["estado"])

        PuntoGps.objects.create(
            viaje=vj_3,
            latitud=Decimal("-19.350000"),
            longitud=Decimal("-69.750000"),
            velocidad_kmh=Decimal("42.00"),
            marca_tiempo=ahora - timedelta(minutes=30),
        )
        PuntoGps.objects.create(
            viaje=vj_3,
            latitud=Decimal("-19.650000"),
            longitud=Decimal("-69.420000"),
            velocidad_kmh=Decimal("58.00"),
            marca_tiempo=ahora - timedelta(minutes=15),
        )
        viajes.append(vj_3)

        # VJ-04: En Ruta FCL (env_5 = 21,800 kg) avanzando por Cochabamba (RN-4)
        vj_4 = Viaje.objects.create(
            ruta=rutas["R-ARI-SRZ"],
            camion=camiones["2790-LPZ"],
            conductor=conductores["carlos"],
            modalidad=ModalidadCarga.FCL,
            nro_crt="CRT-BO-0419",
            nro_mic_dta="MIC-2026-125",
            fecha_salida=ahora - timedelta(days=1, hours=14),
            estado=EstadoViaje.PROGRAMADO,
        )
        vj_4.refresh_from_db()
        env_5.viaje = vj_4
        env_5.save(update_fields=["viaje"])
        vj_4.estado = EstadoViaje.EN_RUTA
        vj_4.save(update_fields=["estado"])

        PuntoGps.objects.create(
            viaje=vj_4,
            latitud=Decimal("-17.401246"),
            longitud=Decimal("-66.167568"),
            velocidad_kmh=Decimal("64.00"),
            marca_tiempo=ahora - timedelta(minutes=10),
        )
        viajes.append(vj_4)

        # VJ-05: Finalizado FCL (env_6 entregado POD + factura Pagada)
        vj_5 = Viaje.objects.create(
            ruta=rutas["R-ARI-ORU"],
            camion=camiones["6028-LPZ"],
            conductor=conductores["jorge"],
            modalidad=ModalidadCarga.FCL,
            nro_crt="CRT-BO-0389",
            nro_mic_dta="MIC-2026-097",
            fecha_salida=ahora - timedelta(days=7),
            estado=EstadoViaje.PROGRAMADO,
        )
        vj_5.refresh_from_db()
        env_6.viaje = vj_5
        env_6.save(update_fields=["viaje"])
        vj_5.estado = EstadoViaje.EN_RUTA
        vj_5.save(update_fields=["estado"])

        PuntoGps.objects.create(
            viaje=vj_5,
            latitud=Decimal("-17.781000"),
            longitud=Decimal("-67.175000"),
            velocidad_kmh=Decimal("22.00"),
            marca_tiempo=ahora - timedelta(days=6),
        )
        tramite_6 = TramiteAduanero.objects.get(envio=env_6)
        tramite_6.canal = CanalAduana.VERDE
        tramite_6.estado = EstadoTramiteAduana.LIBERADO
        tramite_6.ruta_archivo = "aduana/seed/levante_dex_2026_0389.pdf"
        tramite_6.save()

        vj_5.estado = EstadoViaje.FINALIZADO
        vj_5.save(update_fields=["estado"])

        MovimientoAlmacen.objects.create(
            envio=env_6,
            bahia=bahias["ORU-B01"],
            registrado_por=almacen,
            tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_DESTINO,
            peso_bascula_kg=Decimal("19410.00"),
            bultos_recibidos=24,
            precinto_intacto=True,
            fecha_hora=ahora - timedelta(days=5, hours=10),
        )
        MovimientoAlmacen.objects.create(
            envio=env_6,
            bahia=bahias["ORU-B01"],
            registrado_por=almacen,
            tipo_movimiento=TipoMovimientoAlmacen.CHECK_OUT_POD,
            receptor_entrega="Lic. Patricia Rojas · CI 4521908 CB",
            ruta_comprobante_entrega="pod/seed/pod_lgc_0006.pdf",
            observaciones="Cierre conforme con comprobante POD firmado.",
            fecha_hora=ahora - timedelta(days=5, hours=2),
        )
        fac_6.refresh_from_db()
        fac_6.estado_cobro = EstadoCobroFactura.PAGADA
        fac_6.referencia_pago = "TRANSF-BNB-2026-88412"
        fac_6.save(update_fields=["estado_cobro", "referencia_pago"])
        viajes.append(vj_5)

        # VJ-06: Cancelado (con motivo obligatorio)
        vj_6 = Viaje.objects.create(
            ruta=rutas["R-IQQ-SRZ"],
            camion=camiones["5104-CBB"],
            conductor=conductores["raul"],
            modalidad=ModalidadCarga.LCL,
            nro_crt="CRT-BO-0394",
            nro_mic_dta="MIC-2026-102",
            fecha_salida=ahora - timedelta(days=3),
            estado=EstadoViaje.PROGRAMADO,
        )
        vj_6.refresh_from_db()
        vj_6.estado = EstadoViaje.CANCELADO
        vj_6.motivo_cancelacion = "Reprogramado por cierre temporal de paso fronterizo Pisiga."
        vj_6.save(update_fields=["estado", "motivo_cancelacion"])
        viajes.append(vj_6)

        # Observación manual visible al cliente + nota interna oculta
        HitoSeguimiento.objects.create(
            envio=env_2,
            usuario=operador,
            modulo=ModuloHito.ADUANAS,
            origen_hito=OrigenHito.MANUAL,
            descripcion="Agencia despachante coordinó apertura de contenedor para aforo físico mañana 08:30.",
            visible_cliente=True,
            fecha_hora=ahora - timedelta(hours=5),
        )
        HitoSeguimiento.objects.create(
            envio=env_2,
            usuario=operador,
            modulo=ModuloHito.FINANZAS,
            origen_hito=OrigenHito.MANUAL,
            descripcion="Nota interna: validar devolución de garantía de contenedor al retornar a Arica.",
            visible_cliente=False,
            fecha_hora=ahora - timedelta(hours=4),
        )

        # Alertas adicionales para cubrir severidades Baja y Media y estado resuelta=True
        Alerta.objects.create(
            envio=env_6,
            viaje=vj_5,
            resuelta_por=operador,
            tipo_alerta=TipoAlerta.DEMORA_ADUANA,
            severidad=SeveridadAlerta.MEDIA,
            titulo="Observación documental resuelta en Pasto Grande",
            mensaje="Se solicitó aclaración de certificado de origen en DEX-2026-0389.",
            latitud=Decimal("-17.781000"),
            longitud=Decimal("-67.175000"),
            resuelta=True,
            motivo_resolucion="Certificado regularizado y levante obtenido.",
            resuelta_en=ahora - timedelta(days=5, hours=18),
            fecha_hora=ahora - timedelta(days=6),
        )
        Alerta.objects.create(
            envio=env_5,
            viaje=vj_4,
            tipo_alerta=TipoAlerta.DETENCION_PROLONGADA,
            severidad=SeveridadAlerta.BAJA,
            titulo="Parada técnica preventiva reportada",
            mensaje="Conductor reportó revisión preventiva de neumáticos en tramo RN-4.",
            latitud=Decimal("-17.401246"),
            longitud=Decimal("-66.167568"),
            resuelta=False,
            fecha_hora=ahora - timedelta(minutes=25),
        )

    # ------------------------------------------------------------------
    # 4. Estados comerciales post-operación (Pausado y Baja) con auditoría
    # ------------------------------------------------------------------
    with contexto_auditoria(admin.id_usuario, "Saldo vencido pendiente de conciliación financiera."):
        for clave in ("distsur", "minera"):
            cli = clientes[clave]
            cli.estado = EstadoCliente.PAUSADO
            cli.save(update_fields=["estado"])

    with contexto_auditoria(admin.id_usuario, "Cierre definitivo de operaciones comerciales."):
        cli_baja = clientes["baja_demo"]
        cli_baja.estado = EstadoCliente.BAJA
        cli_baja.save(update_fields=["estado"])

    # ------------------------------------------------------------------
    # 5. Sincronizar secuencias de códigos mediante procedimiento almacenado
    # ------------------------------------------------------------------
    with connection.cursor() as cursor:
        cursor.execute("CALL sp_sincronizar_secuencias_codigos();")

    return {
        "solicitudes": solicitudes,
        "envios": envios,
        "viajes": viajes,
    }
