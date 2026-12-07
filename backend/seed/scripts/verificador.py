"""
Verificador de invariantes, integridad referencial y cobertura total de estados tras el seed.
Valida tablas físicas, triggers, códigos autogenerados, los 21 enumerados y las 9 vistas SQL.
"""

import re
from decimal import Decimal

from django.db.models import Sum

from logicorp.models import (
    Alerta,
    BahiaTransito,
    Camion,
    CanalAduana,
    Cliente,
    Conductor,
    DocumentoEnvio,
    Envio,
    EstadoBahia,
    EstadoCamion,
    EstadoCliente,
    EstadoCobroFactura,
    EstadoEnvio,
    EstadoSolicitud,
    EstadoTramiteAduana,
    EstadoViaje,
    Factura,
    GastoImprevisto,
    Geocerca,
    HitoSeguimiento,
    ModalidadCarga,
    ModuloHito,
    MovimientoAlmacen,
    OrigenHito,
    PuntoGps,
    RolUsuario,
    Ruta,
    RutaGeocerca,
    SeveridadAlerta,
    SolicitudServicio,
    TipoAlerta,
    TipoDocumentoAduana,
    TipoDocumentoEnvio,
    TipoMovimientoAlmacen,
    TipoOperacion,
    TipoVinculacion,
    TipoZonaGeocerca,
    TramiteAduanero,
    Usuario,
    Viaje,
    VistaAlmacenBahias,
    VistaAlmacenColas,
    VistaClienteEnvios,
    VistaConductoresDisponibilidad,
    VistaEnviosResumen,
    VistaFacturasResumen,
    VistaRutasDetalle,
    VistaTableroKpis,
    VistaViajesResumen,
)

PATRON_SOL = re.compile(r"^SOL-\d{4}-\d{3,}$")
PATRON_LGC = re.compile(r"^LGC-\d{4}-\d{4,}$")
PATRON_VJ = re.compile(r"^VJ-\d{2,}$")
PATRON_FAC = re.compile(r"^FAC-\d{4}-\d{4,}$")


def _assert_cobertura_enum(model, field: str, enum_cls, etiqueta: str) -> None:
    presentes = set(model.objects.values_list(field, flat=True).distinct())
    esperados = set(enum_cls.values)
    faltantes = esperados - presentes
    assert not faltantes, f"Cobertura incompleta en {etiqueta}: faltan {sorted(faltantes)}"


def verificar_consistencia_bd() -> dict[str, int]:
    """Ejecuta aserciones de integridad y cobertura de todos los estados y vistas."""
    # 1. Catálogos poblados
    assert Geocerca.objects.count() == 21, "Se esperaban 21 geocercas Bolivia-Chile."
    assert Ruta.objects.count() == 10, "Se esperaban 10 rutas bidireccionales."
    assert Cliente.objects.count() == 11, "Se esperaban 11 clientes (Activo, Pausado y Baja)."

    # 2. Cobertura completa de los 21 dominios enumerados y banderas clave
    _assert_cobertura_enum(Usuario, "rol", RolUsuario, "Usuario.rol")
    _assert_cobertura_enum(Cliente, "estado", EstadoCliente, "Cliente.estado")
    _assert_cobertura_enum(Envio, "tipo_operacion", TipoOperacion, "Envio.tipo_operacion")
    _assert_cobertura_enum(Envio, "modalidad", ModalidadCarga, "Envio.modalidad")
    _assert_cobertura_enum(SolicitudServicio, "estado", EstadoSolicitud, "SolicitudServicio.estado")
    _assert_cobertura_enum(Envio, "estado", EstadoEnvio, "Envio.estado")
    _assert_cobertura_enum(Camion, "estado", EstadoCamion, "Camion.estado")
    _assert_cobertura_enum(Conductor, "tipo_vinculacion", TipoVinculacion, "Conductor.tipo_vinculacion")
    _assert_cobertura_enum(Viaje, "estado", EstadoViaje, "Viaje.estado")
    _assert_cobertura_enum(Geocerca, "tipo_zona", TipoZonaGeocerca, "Geocerca.tipo_zona")
    _assert_cobertura_enum(TramiteAduanero, "tipo_documento", TipoDocumentoAduana, "TramiteAduanero.tipo_documento")
    _assert_cobertura_enum(TramiteAduanero, "canal", CanalAduana, "TramiteAduanero.canal")
    _assert_cobertura_enum(TramiteAduanero, "estado", EstadoTramiteAduana, "TramiteAduanero.estado")
    _assert_cobertura_enum(DocumentoEnvio, "tipo", TipoDocumentoEnvio, "DocumentoEnvio.tipo")
    _assert_cobertura_enum(Factura, "estado_cobro", EstadoCobroFactura, "Factura.estado_cobro")
    _assert_cobertura_enum(BahiaTransito, "estado", EstadoBahia, "BahiaTransito.estado")
    _assert_cobertura_enum(MovimientoAlmacen, "tipo_movimiento", TipoMovimientoAlmacen, "MovimientoAlmacen.tipo_movimiento")
    _assert_cobertura_enum(HitoSeguimiento, "modulo", ModuloHito, "HitoSeguimiento.modulo")
    _assert_cobertura_enum(HitoSeguimiento, "origen_hito", OrigenHito, "HitoSeguimiento.origen_hito")
    _assert_cobertura_enum(Alerta, "tipo_alerta", TipoAlerta, "Alerta.tipo_alerta")
    _assert_cobertura_enum(Alerta, "severidad", SeveridadAlerta, "Alerta.severidad")

    assert set(Usuario.objects.values_list("activo", flat=True).distinct()) == {True, False}
    assert set(DocumentoEnvio.objects.values_list("visible_cliente", flat=True).distinct()) == {True, False}
    assert set(GastoImprevisto.objects.values_list("es_facturable_cliente", flat=True).distinct()) == {True, False}
    assert set(HitoSeguimiento.objects.values_list("visible_cliente", flat=True).distinct()) == {True, False}
    assert set(Alerta.objects.values_list("resuelta", flat=True).distinct()) == {True, False}

    # 3. Formatos de códigos generados automáticamente en PostgreSQL
    for sol in SolicitudServicio.objects.all():
        assert PATRON_SOL.match(sol.codigo), f"Código de solicitud inválido: {sol.codigo}"
    for env in Envio.objects.all():
        assert PATRON_LGC.match(env.codigo_seguimiento), f"Código de envío inválido: {env.codigo_seguimiento}"
    for vj in Viaje.objects.all():
        assert PATRON_VJ.match(vj.codigo), f"Código de viaje inválido: {vj.codigo}"
    for fac in Factura.objects.filter(estado_cobro__in=[EstadoCobroFactura.EMITIDA, EstadoCobroFactura.PAGADA]):
        assert fac.numero_factura and PATRON_FAC.match(fac.numero_factura), (
            f"Número de factura emitido inválido: {fac.numero_factura}"
        )

    # 4. Capacidad vehicular, exclusividad FCL/LCL, ruta y estado de camiones
    camiones_en_ruta_esperados = set()
    for vj in Viaje.objects.select_related("camion", "ruta"):
        envios_vj = list(vj.envios.all())
        peso_total = sum((e.peso_kg for e in envios_vj), Decimal("0"))
        assert peso_total <= vj.camion.capacidad_kg, (
            f"Sobrecarga detectada en {vj.codigo}: {peso_total} > {vj.camion.capacidad_kg}"
        )
        for e in envios_vj:
            assert e.ruta_id == vj.ruta_id, f"Ruta inconsistente en envío {e.codigo_seguimiento} y viaje {vj.codigo}."
            if vj.modalidad == ModalidadCarga.FCL:
                assert e.modalidad == ModalidadCarga.FCL, f"Envío no FCL en viaje FCL {vj.codigo}."
            else:
                assert e.modalidad == ModalidadCarga.LCL, f"Envío no LCL en viaje LCL {vj.codigo}."
        if vj.modalidad == ModalidadCarga.FCL:
            assert len(envios_vj) <= 1, f"Viaje FCL {vj.codigo} tiene más de 1 envío."
        if vj.estado == EstadoViaje.EN_RUTA:
            camiones_en_ruta_esperados.add(vj.camion_id)

    for cam in Camion.objects.all():
        if cam.id_camion in camiones_en_ruta_esperados:
            assert cam.estado == EstadoCamion.EN_RUTA, f"Camión {cam.placa} debería estar En Ruta."
        else:
            assert cam.estado != EstadoCamion.EN_RUTA, f"Camión {cam.placa} no tiene viaje activo pero figura En Ruta."

    # 5. Bloqueo comercial de clientes pausados o dados de baja
    solicitudes_restringidos_consolidadas = SolicitudServicio.objects.filter(
        cliente__estado__in=[EstadoCliente.PAUSADO, EstadoCliente.BAJA],
        estado=EstadoSolicitud.CONSOLIDADA,
    ).count()
    assert solicitudes_restringidos_consolidadas == 0, "Existen solicitudes consolidadas de clientes restringidos."

    # 6. EntregadoPOD: levante aduanero + movimiento POD + factura emitida/pagada
    for env in Envio.objects.filter(estado=EstadoEnvio.ENTREGADO_POD):
        tramite = TramiteAduanero.objects.filter(envio=env, estado=EstadoTramiteAduana.LIBERADO).first()
        assert tramite is not None, f"Envío entregado {env.codigo_seguimiento} sin levante aduanero."
        tiene_pod = MovimientoAlmacen.objects.filter(
            envio=env,
            tipo_movimiento=TipoMovimientoAlmacen.CHECK_OUT_POD,
        ).exists()
        assert tiene_pod, f"Envío entregado {env.codigo_seguimiento} sin movimiento Check-out POD."
        fac = Factura.objects.get(envio=env)
        assert fac.estado_cobro in {EstadoCobroFactura.EMITIDA, EstadoCobroFactura.PAGADA}, (
            f"Factura de {env.codigo_seguimiento} debería estar Emitida o Pagada."
        )

    # 7. Cuarentena coherente entre bahía, envío y alerta
    bahias_cuarentena = BahiaTransito.objects.filter(estado=EstadoBahia.CUARENTENA).count()
    envios_cuarentena = Envio.objects.filter(estado=EstadoEnvio.CUARENTENA).count()
    alertas_cuarentena = Alerta.objects.filter(tipo_alerta=TipoAlerta.CUARENTENA_ALMACEN, resuelta=False).count()
    assert bahias_cuarentena == envios_cuarentena == alertas_cuarentena >= 1, (
        "Inconsistencia entre bahías, envíos y alertas en Cuarentena."
    )

    # 8. EnPausa preserva estado_previo_pausa y sin viaje asignado
    for env in Envio.objects.filter(estado=EstadoEnvio.EN_PAUSA):
        assert env.estado_previo_pausa in {EstadoEnvio.REGISTRADO, EstadoEnvio.VERIFICADO_ORIGEN}
        assert env.viaje_id is None

    # 8b. Integridad estricta del ciclo de vida Envio <-> Viaje <-> Ruta <-> Aduana <-> Almacén
    nodos_por_ruta: dict[int, list[Geocerca]] = {}
    for rg in RutaGeocerca.objects.select_related("geocerca").order_by("ruta_id", "orden"):
        nodos_por_ruta.setdefault(rg.ruta_id, []).append(rg.geocerca)

    estados_con_viaje_en_ruta = {
        EstadoEnvio.EN_TRANSITO,
        EstadoEnvio.EN_ADUANA,
        EstadoEnvio.RETENIDO_ADUANA,
    }
    estados_con_viaje_finalizado = {
        EstadoEnvio.EN_ALMACEN,
        EstadoEnvio.CUARENTENA,
        EstadoEnvio.ENTREGADO_POD,
    }
    estados_con_aduana = {
        EstadoEnvio.EN_ADUANA,
        EstadoEnvio.RETENIDO_ADUANA,
        EstadoEnvio.LIBERADO_ADUANA,
        EstadoEnvio.EN_ALMACEN,
        EstadoEnvio.CUARENTENA,
        EstadoEnvio.ENTREGADO_POD,
    }

    for env in Envio.objects.select_related("viaje", "ruta", "solicitud"):
        # Dirección de ruta coherente con Importacion / Exportacion
        nodos = nodos_por_ruta[env.ruta_id]
        es_import = nodos[0].codigo.startswith("CL-")
        if env.tipo_operacion == TipoOperacion.IMPORTACION:
            assert es_import, f"Envío {env.codigo_seguimiento} es Importacion pero ruta {env.ruta.codigo} no inicia en Chile."
        else:
            assert not es_import, f"Envío {env.codigo_seguimiento} es Exportacion pero ruta {env.ruta.codigo} no inicia en Bolivia."

        # Relación 1:1 con solicitud consolidada coherente
        assert env.solicitud is not None, f"Envío {env.codigo_seguimiento} no tiene solicitud comercial vinculada."
        assert env.solicitud.estado == EstadoSolicitud.CONSOLIDADA, (
            f"Solicitud {env.solicitud.codigo} vinculada a {env.codigo_seguimiento} no está Consolidada."
        )
        assert env.solicitud.cliente_id == env.cliente_id
        assert env.solicitud.ruta_id == env.ruta_id

        # Todo envío en tránsito, aduana, almacén, cuarentena o POD debe tener viaje coherente
        if env.estado in estados_con_viaje_en_ruta:
            assert env.viaje is not None and env.viaje.estado == EstadoViaje.EN_RUTA, (
                f"Envío {env.codigo_seguimiento} ({env.estado}) debe estar asociado a un viaje En Ruta."
            )
        elif env.estado in estados_con_viaje_finalizado:
            assert env.viaje is not None and env.viaje.estado == EstadoViaje.FINALIZADO, (
                f"Envío {env.codigo_seguimiento} ({env.estado}) debe estar asociado a un viaje Finalizado."
            )
        elif env.estado == EstadoEnvio.LIBERADO_ADUANA:
            assert env.viaje is not None and env.viaje.estado in {EstadoViaje.EN_RUTA, EstadoViaje.FINALIZADO}, (
                f"Envío {env.codigo_seguimiento} (LiberadoAduana) debe estar asociado a un viaje En Ruta o Finalizado."
            )
        elif env.estado == EstadoEnvio.CANCELADO:
            assert env.viaje_id is None, f"Envío cancelado {env.codigo_seguimiento} no debe tener viaje."

        # Trámite aduanero coherente con estado y tipo_operacion (DIM vs DEX)
        tramite = TramiteAduanero.objects.filter(envio=env).first()
        if env.estado in estados_con_aduana:
            assert tramite is not None, f"Envío {env.codigo_seguimiento} ({env.estado}) no tiene trámite aduanero."
            doc_esperado = (
                TipoDocumentoAduana.DIM
                if env.tipo_operacion == TipoOperacion.IMPORTACION
                else TipoDocumentoAduana.DEX
            )
            assert tramite.tipo_documento == doc_esperado, (
                f"Envío {env.codigo_seguimiento} ({env.tipo_operacion}) tiene {tramite.tipo_documento} en lugar de {doc_esperado}."
            )
            if env.estado in {EstadoEnvio.LIBERADO_ADUANA, EstadoEnvio.EN_ALMACEN, EstadoEnvio.CUARENTENA, EstadoEnvio.ENTREGADO_POD}:
                assert tramite.estado == EstadoTramiteAduana.LIBERADO, (
                    f"Envío {env.codigo_seguimiento} ({env.estado}) requiere trámite Liberado / Levante."
                )

    # Todo viaje En Ruta o Finalizado tiene al menos 1 envío y al menos 1 punto GPS
    for vj in Viaje.objects.filter(estado__in=[EstadoViaje.EN_RUTA, EstadoViaje.FINALIZADO]):
        assert vj.envios.exists(), f"Viaje {vj.codigo} ({vj.estado}) no tiene envíos asignados."
        assert PuntoGps.objects.filter(viaje=vj).exists(), f"Viaje {vj.codigo} ({vj.estado}) no tiene telemetría GPS."

    # Check-in Destino en bahía del recinto correspondiente al nodo destino de la ruta
    for mov in MovimientoAlmacen.objects.select_related("envio__ruta", "bahia").filter(
        tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_DESTINO
    ):
        nodo_destino = nodos_por_ruta[mov.envio.ruta_id][-1]
        assert mov.bahia is not None and mov.bahia.recinto_cfs == nodo_destino.nombre_zona, (
            f"Check-in Destino de {mov.envio.codigo_seguimiento} en '{mov.bahia.recinto_cfs}' "
            f"no coincide con el destino de la ruta '{nodo_destino.nombre_zona}'."
        )

    # 9. Validación de las 9 vistas SQL
    assert VistaRutasDetalle.objects.count() == 10
    assert VistaConductoresDisponibilidad.objects.count() == Conductor.objects.count()
    assert VistaViajesResumen.objects.count() == Viaje.objects.count()
    assert VistaFacturasResumen.objects.count() == Factura.objects.count()
    assert VistaEnviosResumen.objects.count() == Envio.objects.count()
    assert VistaAlmacenBahias.objects.count() == BahiaTransito.objects.count()
    assert VistaAlmacenColas.objects.count() >= 2
    assert VistaClienteEnvios.objects.count() == Envio.objects.count()

    kpis = VistaTableroKpis.objects.first()
    assert kpis is not None
    assert kpis.en_transito == Envio.objects.filter(estado=EstadoEnvio.EN_TRANSITO).count()
    assert kpis.entregados_pod == Envio.objects.filter(estado=EstadoEnvio.ENTREGADO_POD).count()
    assert kpis.alertas_activas == Alerta.objects.filter(resuelta=False).count()

    total_facturado_esperado = (
        VistaFacturasResumen.objects.filter(
            estado_cobro__in=[EstadoCobroFactura.EMITIDA, EstadoCobroFactura.PAGADA]
        ).aggregate(total=Sum("total_final_usd"))["total"]
        or Decimal("0")
    )
    assert kpis.facturado_total_usd == total_facturado_esperado

    return {
        "geocercas": Geocerca.objects.count(),
        "rutas": Ruta.objects.count(),
        "clientes": Cliente.objects.count(),
        "usuarios": Usuario.objects.count(),
        "solicitudes": SolicitudServicio.objects.count(),
        "viajes": Viaje.objects.count(),
        "envios": Envio.objects.count(),
        "facturas": Factura.objects.count(),
        "alertas_activas": kpis.alertas_activas,
    }
