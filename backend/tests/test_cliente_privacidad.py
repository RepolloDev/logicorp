"""Pruebas de privacidad del Portal Cliente y visibilidad financiera en `/api/tablero/`."""

from decimal import Decimal

import pytest

from logicorp.middleware import contexto_auditoria
from logicorp.models import (
    Cliente,
    DocumentoEnvio,
    Envio,
    EstadoCliente,
    EstadoEnvio,
    EstadoSolicitud,
    GastoImprevisto,
    HitoSeguimiento,
    ModalidadCarga,
    ModuloHito,
    OrigenHito,
    Ruta,
    SolicitudServicio,
    TipoDocumentoEnvio,
    TipoOperacion,
    Usuario,
)

CLAVES_INTERNAS_PROHIBIDAS = {
    "pi_usd",
    "costo_interno_base_usd",
    "costo_interno_total_usd",
    "total_gastos_internos_usd",
    "margen_neto_usd",
}


def _recolectar_claves(obj) -> set[str]:
    claves: set[str] = set()
    if isinstance(obj, dict):
        for k, v in obj.items():
            claves.add(k)
            claves |= _recolectar_claves(v)
    elif isinstance(obj, list):
        for item in obj:
            claves |= _recolectar_claves(item)
    return claves


def _assert_sin_claves_internas(payload):
    presentes = _recolectar_claves(payload) & CLAVES_INTERNAS_PROHIBIDAS
    assert not presentes, f"Se filtraron claves internas al cliente: {sorted(presentes)}"


@pytest.mark.django_db
def test_operador_interno_recibe_kpis_financieros_null_en_tablero(cliente_como):
    operador = cliente_como("operador@logicorp.bo")
    res = operador.get("/api/tablero/")
    assert res.status_code == 200
    body = res.json()
    assert set(body.keys()) == {
        "kpis_operativos",
        "kpis_financieros",
        "viajes_en_ruta",
        "alertas_activas",
    }
    assert body["kpis_financieros"] is None
    assert set(body["kpis_operativos"].keys()) == {
        "en_transito",
        "retenidos_aduana",
        "almacen_cuarentena",
        "entregados_pod",
        "alertas_activas",
    }

    # Gerente sí ve cifras financieras
    gerente = cliente_como("gerencia@logicorp.bo")
    res_ger = gerente.get("/api/tablero/")
    assert res_ger.status_code == 200
    assert set(res_ger.json()["kpis_financieros"].keys()) == {
        "facturado_total_usd",
        "imprevistos_facturables_usd",
        "costos_internos_usd",
        "margen_neto_usd",
    }

    # Cliente no puede acceder al tablero interno
    cliente = cliente_como("logistica@andinaimport.bo")
    assert cliente.get("/api/tablero/").status_code == 403


@pytest.mark.django_db
def test_cliente_tablero_viajes_y_envios_aislados_sin_claves_privadas(cliente_como):
    usuario_andina = Usuario.objects.get(correo="logistica@andinaimport.bo")
    usuario_ferreind = Usuario.objects.get(correo="compras@ferreindcbba.bo")
    client = cliente_como("logistica@andinaimport.bo")

    # Tablero del cliente
    res_tablero = client.get("/api/cliente/tablero/")
    assert res_tablero.status_code == 200
    tablero = res_tablero.json()
    _assert_sin_claves_internas(tablero)
    assert tablero["perfil"]["id_cliente"] == usuario_andina.cliente_id
    for envio in tablero["envios"]:
        assert envio["id_cliente"] == usuario_andina.cliente_id

    # Viajes activos del cliente
    res_viajes = client.get("/api/cliente/viajes-activos/")
    assert res_viajes.status_code == 200
    viajes = res_viajes.json()
    _assert_sin_claves_internas(viajes)
    ids_envios_andina = set(
        Envio.objects.filter(cliente_id=usuario_andina.cliente_id).values_list(
            "id_envio", flat=True
        )
    )
    for viaje in viajes:
        assert set(viaje["envio_ids"]).issubset(ids_envios_andina)

    # Listado de envíos del cliente
    res_envios = client.get("/api/cliente/envios/")
    assert res_envios.status_code == 200
    envios = res_envios.json()
    _assert_sin_claves_internas(envios)
    assert all(e["id_cliente"] == usuario_andina.cliente_id for e in envios)

    # No puede ver detalle de un envío de otro cliente (ni por ID ni por código)
    envio_ajeno = Envio.objects.filter(cliente_id=usuario_ferreind.cliente_id).first()
    assert envio_ajeno is not None
    assert client.get(f"/api/cliente/envios/{envio_ajeno.id_envio}/").status_code == 404
    assert client.get(f"/api/cliente/envios/{envio_ajeno.codigo_seguimiento}/").status_code == 404


@pytest.mark.django_db
def test_cliente_detalle_envio_oculta_hitos_documentos_y_gastos_internos(
    cliente_como, pdf_valido
):
    usuario_andina = Usuario.objects.get(correo="logistica@andinaimport.bo")
    operador = Usuario.objects.get(correo="operador@logicorp.bo")
    envio = Envio.objects.filter(cliente_id=usuario_andina.cliente_id).first()
    assert envio is not None

    HitoSeguimiento.objects.create(
        envio=envio,
        usuario=operador,
        modulo=ModuloHito.COMERCIAL,
        origen_hito=OrigenHito.MANUAL,
        descripcion="HITO_PUBLICO_VISIBLE",
        visible_cliente=True,
    )
    HitoSeguimiento.objects.create(
        envio=envio,
        usuario=operador,
        modulo=ModuloHito.FINANZAS,
        origen_hito=OrigenHito.MANUAL,
        descripcion="HITO_INTERNO_SECRETO",
        visible_cliente=False,
    )
    GastoImprevisto.objects.create(
        envio=envio,
        registrado_por=operador,
        concepto="GASTO_FACTURABLE_CLIENTE",
        monto_usd=Decimal("120.00"),
        es_facturable_cliente=True,
        ruta_respaldo=pdf_valido("respaldo_facturable.pdf"),
    )
    GastoImprevisto.objects.create(
        envio=envio,
        registrado_por=operador,
        concepto="GASTO_INTERNO_NO_FACTURABLE",
        monto_usd=Decimal("85.00"),
        es_facturable_cliente=False,
    )
    DocumentoEnvio.objects.create(
        envio=envio,
        subido_por=operador,
        tipo=TipoDocumentoEnvio.OTRO,
        nombre_archivo="DOC_INTERNO_OCULTO.pdf",
        ruta_archivo=pdf_valido("oculto.pdf"),
        visible_cliente=False,
    )

    client = cliente_como("logistica@andinaimport.bo")
    res = client.get(f"/api/cliente/envios/{envio.codigo_seguimiento}/")
    assert res.status_code == 200
    body = res.json()
    _assert_sin_claves_internas(body)

    descripciones_hitos = [h["descripcion"] for h in body["hitos"]]
    assert "HITO_PUBLICO_VISIBLE" in descripciones_hitos
    assert "HITO_INTERNO_SECRETO" not in descripciones_hitos
    assert all(h["visible_cliente"] is True for h in body["hitos"])

    conceptos_gastos = [g["concepto"] for g in body["gastos"]]
    assert "GASTO_FACTURABLE_CLIENTE" in conceptos_gastos
    assert "GASTO_INTERNO_NO_FACTURABLE" not in conceptos_gastos
    assert all(g["es_facturable_cliente"] is True for g in body["gastos"])

    nombres_docs = [d["nombre_archivo"] for d in body["documentos"]]
    assert "DOC_INTERNO_OCULTO.pdf" not in nombres_docs
    assert all(d["visible_cliente"] is True for d in body["documentos"])


@pytest.mark.django_db
def test_cliente_solicitudes_crud_privacidad_y_bloqueo_pausado(cliente_como):
    usuario_andina = Usuario.objects.get(correo="logistica@andinaimport.bo")
    usuario_ferreind = Usuario.objects.get(correo="compras@ferreindcbba.bo")
    ruta = Ruta.objects.first()
    assert ruta is not None

    # Creamos solicitud con pi_usd interno para verificar que nunca se expone
    with contexto_auditoria(motivo="Seed test privacidad"):
        sol_cotizada = SolicitudServicio.objects.create(
            cliente_id=usuario_andina.cliente_id,
            ruta=ruta,
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.LCL,
            peso_kg=Decimal("1000.00"),
            cantidad_bultos=4,
            ppi_usd=Decimal("2500.00"),
            pi_usd=Decimal("1400.00"),
            estado=EstadoSolicitud.COTIZADA,
        )
        sol_ajena = SolicitudServicio.objects.create(
            cliente_id=usuario_ferreind.cliente_id,
            ruta=ruta,
            tipo_operacion=TipoOperacion.IMPORTACION,
            modalidad=ModalidadCarga.FCL,
            peso_kg=Decimal("5000.00"),
            cantidad_bultos=10,
            pi_usd=Decimal("3200.00"),
            estado=EstadoSolicitud.ABIERTA,
        )

    client = cliente_como("logistica@andinaimport.bo")

    # GET lista: solo propias y sin pi_usd
    res_list = client.get("/api/cliente/solicitudes/")
    assert res_list.status_code == 200
    solicitudes = res_list.json()
    _assert_sin_claves_internas(solicitudes)
    ids = {s["id_solicitud"] for s in solicitudes}
    assert sol_cotizada.id_solicitud in ids
    assert sol_ajena.id_solicitud not in ids

    # POST crea solicitud Abierta
    res_post = client.post(
        "/api/cliente/solicitudes/",
        {
            "id_ruta": ruta.id_ruta,
            "tipo_operacion": TipoOperacion.IMPORTACION,
            "modalidad": ModalidadCarga.LCL,
            "peso_kg": "1500.00",
            "cantidad_bultos": 6,
            "notas_acuerdo": "Carga lista en origen",
        },
        format="json",
    )
    assert res_post.status_code == 201
    creada = res_post.json()
    _assert_sin_claves_internas(creada)
    assert creada["estado"] == EstadoSolicitud.ABIERTA

    # La solicitud recién creada aparece de inmediato en el tablero del cliente
    res_tablero = client.get("/api/cliente/tablero/")
    assert res_tablero.status_code == 200
    tablero = res_tablero.json()
    _assert_sin_claves_internas(tablero)
    ids_tablero = [s["id_solicitud"] for s in tablero["solicitudes"]]
    assert creada["id_solicitud"] in ids_tablero
    assert sol_ajena.id_solicitud not in ids_tablero
    assert tablero["kpis"]["solicitudes_abiertas"] >= 1

    # PATCH y DELETE sobre solicitud Abierta propia -> 200 y 204
    res_patch = client.patch(
        f"/api/cliente/solicitudes/{creada['id_solicitud']}/",
        {"cantidad_bultos": 7},
        format="json",
    )
    assert res_patch.status_code == 200
    assert res_patch.json()["cantidad_bultos"] == 7

    # PATCH/DELETE sobre solicitud Cotizada -> 409
    assert (
        client.patch(
            f"/api/cliente/solicitudes/{sol_cotizada.id_solicitud}/",
            {"cantidad_bultos": 5},
            format="json",
        ).status_code
        == 409
    )
    assert (
        client.delete(f"/api/cliente/solicitudes/{sol_cotizada.id_solicitud}/").status_code == 409
    )

    # PATCH/DELETE sobre solicitud ajena -> 404
    assert client.delete(f"/api/cliente/solicitudes/{sol_ajena.id_solicitud}/").status_code == 404

    # DELETE sobre solicitud Abierta propia -> 204
    assert client.delete(f"/api/cliente/solicitudes/{creada['id_solicitud']}/").status_code == 204

    # Cliente en estado Pausado -> trigger bloquea POST con 422
    with contexto_auditoria(motivo="Pausar cliente para test"):
        Cliente.objects.filter(pk=usuario_andina.cliente_id).update(estado=EstadoCliente.PAUSADO)

    res_pausado = client.post(
        "/api/cliente/solicitudes/",
        {
            "id_ruta": ruta.id_ruta,
            "tipo_operacion": TipoOperacion.IMPORTACION,
            "modalidad": ModalidadCarga.LCL,
            "peso_kg": "900.00",
            "cantidad_bultos": 2,
        },
        format="json",
    )
    assert res_pausado.status_code == 422


@pytest.mark.django_db
def test_cliente_subir_documento_envio_propio_y_ajeno(cliente_como, pdf_valido):
    usuario_andina = Usuario.objects.get(correo="logistica@andinaimport.bo")
    usuario_ferreind = Usuario.objects.get(correo="compras@ferreindcbba.bo")

    envio_propio = (
        Envio.objects.filter(cliente_id=usuario_andina.cliente_id)
        .exclude(estado__in=[EstadoEnvio.ENTREGADO_POD, EstadoEnvio.CANCELADO])
        .first()
    )
    envio_ajeno = Envio.objects.filter(cliente_id=usuario_ferreind.cliente_id).first()
    assert envio_propio is not None and envio_ajeno is not None

    client = cliente_como("logistica@andinaimport.bo")

    res_ok = client.post(
        f"/api/cliente/envios/{envio_propio.id_envio}/documentos/",
        {
            "nombre_archivo": "Factura Comercial Cliente",
            "archivo_pdf": pdf_valido("factura_cliente.pdf"),
        },
        format="multipart",
    )
    assert res_ok.status_code == 201
    body = res_ok.json()
    _assert_sin_claves_internas(body)
    assert any(
        d["nombre_archivo"] == "Factura Comercial Cliente"
        and d["tipo"] == TipoDocumentoEnvio.DOC_CLIENTE
        and d["visible_cliente"] is True
        for d in body["documentos"]
    )

    # No puede subir documentos a envío de otro cliente -> 404
    res_ajeno = client.post(
        f"/api/cliente/envios/{envio_ajeno.id_envio}/documentos/",
        {
            "nombre_archivo": "Intento Ajeno",
            "archivo_pdf": pdf_valido("ajeno.pdf"),
        },
        format="multipart",
    )
    assert res_ajeno.status_code == 404
