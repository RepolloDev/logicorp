"""Tests funcionales para solicitudes comerciales, envíos, aduana, gastos y facturas."""

from django.core.files.storage import storages
import pytest

from logicorp.models import (
    Cliente,
    Envio,
    EstadoCliente,
    EstadoCobroFactura,
    EstadoEnvio,
    EstadoSolicitud,
    HitoSeguimiento,
    Ruta,
    SolicitudServicio,
)


@pytest.fixture
def media_temporal(tmp_path, settings):
    settings.STORAGE_BACKEND = "local"
    settings.MEDIA_ROOT = tmp_path
    settings.STORAGES = {
        "default": {
            "BACKEND": "django.core.files.storage.FileSystemStorage",
            "OPTIONS": {
                "location": str(tmp_path),
                "base_url": "/media/",
            },
        }
    }
    storages._storages.clear()
    yield tmp_path
    storages._storages.clear()


def _crear_envio_directo(client, pdf_valido=None):
    cliente = Cliente.objects.filter(estado=EstadoCliente.ACTIVO).first()
    ruta = Ruta.objects.first()
    payload = {
        "id_cliente": cliente.id_cliente,
        "id_ruta": ruta.id_ruta,
        "tipo_operacion": "Importacion",
        "modalidad": "FCL",
        "peso_kg": "15000.00",
        "cantidad_bultos": 20,
        "precio_acordado_usd": "2200.00",
        "costo_interno_base_usd": "1500.00",
    }
    if pdf_valido is not None:
        payload["contrato_pdf"] = pdf_valido("contrato_directo.pdf")
        resp = client.post("/api/envios/", payload, format="multipart")
    else:
        resp = client.post("/api/envios/", payload, format="json")
    assert resp.status_code == 201, resp.data
    return resp.data


def test_consolidar_solicitud_cliente_activo_crea_envio_factura_contrato_y_hito(
    cliente_como, pdf_valido, media_temporal
):
    client = cliente_como("operador@logicorp.bo")
    solicitud = SolicitudServicio.objects.filter(
        estado=EstadoSolicitud.COTIZADA,
        cliente__estado=EstadoCliente.ACTIVO,
    ).first()
    assert solicitud is not None

    resp = client.post(
        f"/api/solicitudes/{solicitud.id_solicitud}/consolidar/",
        {
            "precio_acordado_usd": "1800.00",
            "costo_interno_base_usd": "1250.00",
            "contrato_pdf": pdf_valido("contrato_firmado.pdf"),
            "motivo": "Aprobación comercial del cliente",
        },
        format="multipart",
    )

    assert resp.status_code == 201, resp.data
    assert resp.data["solicitud"]["estado"] == EstadoSolicitud.CONSOLIDADA
    assert resp.data["envio"]["estado"] == EstadoEnvio.REGISTRADO
    assert resp.data["envio"]["codigo_seguimiento"].startswith("LGC-")
    assert resp.data["factura"]["estado_cobro"] == EstadoCobroFactura.PRELIMINAR
    assert resp.data["factura"]["precio_acordado_usd"] == 1800.0
    assert resp.data["factura"]["costo_interno_base_usd"] == 1250.0
    assert any(d["tipo"] == "contrato" for d in resp.data["documentos"])
    assert any(h["modulo"] == "Comercial" for h in resp.data["hitos"])

    codigo = resp.data["envio"]["codigo_seguimiento"]
    detalle = client.get(f"/api/envios/{codigo}/")
    assert detalle.status_code == 200
    assert set(detalle.data.keys()) == {
        "envio",
        "ruta",
        "viaje",
        "tramite_aduanero",
        "documentos",
        "gastos",
        "factura",
        "movimientos_almacen",
        "hitos",
    }


def test_consolidar_solicitud_cliente_pausado_retorna_422(cliente_como):
    client = cliente_como("operador@logicorp.bo")
    solicitud = SolicitudServicio.objects.filter(
        estado=EstadoSolicitud.COTIZADA,
        cliente__estado=EstadoCliente.PAUSADO,
    ).first()
    assert solicitud is not None

    resp = client.post(
        f"/api/solicitudes/{solicitud.id_solicitud}/consolidar/",
        {
            "precio_acordado_usd": "980.00",
            "costo_interno_base_usd": "690.00",
        },
        format="json",
    )

    assert resp.status_code == 422
    assert "detail" in resp.data
    solicitud.refresh_from_db()
    assert solicitud.estado == EstadoSolicitud.COTIZADA
    assert not Envio.objects.filter(solicitud=solicitud).exists()


def test_pausar_y_reanudar_envio_restaura_estado_previo(cliente_como):
    client = cliente_como("operador@logicorp.bo")
    expediente = _crear_envio_directo(client)
    envio_id = expediente["envio"]["id_envio"]

    pausa = client.post(
        f"/api/envios/{envio_id}/pausar/",
        {"motivo": "Cliente solicitó esperar confirmación de embarque"},
        format="json",
    )
    assert pausa.status_code == 200, pausa.data
    assert pausa.data["estado"] == EstadoEnvio.EN_PAUSA
    assert pausa.data["estado_previo_pausa"] == EstadoEnvio.REGISTRADO

    reanudar = client.post(
        f"/api/envios/{envio_id}/reanudar/",
        {"motivo": "Embarque confirmado por el cliente"},
        format="json",
    )
    assert reanudar.status_code == 200, reanudar.data
    assert reanudar.data["estado"] == EstadoEnvio.REGISTRADO
    assert reanudar.data["estado_previo_pausa"] is None

    hitos_manuales = HitoSeguimiento.objects.filter(envio_id=envio_id, origen_hito="Manual")
    assert hitos_manuales.count() == 2


def test_aduana_levante_exige_pdf_y_sincroniza_envio(cliente_como, pdf_valido, media_temporal):
    client = cliente_como("operador@logicorp.bo")
    expediente = _crear_envio_directo(client)
    envio_id = expediente["envio"]["id_envio"]

    sin_pdf = client.put(
        f"/api/envios/{envio_id}/aduana/",
        {
            "aduana": "Aduana Interior La Paz (El Alto)",
            "tipo_documento": "DIM",
            "nro_documento": "DIM-2026-9001",
            "canal": "Verde",
            "estado": "Liberado / Levante",
        },
        format="json",
    )
    assert sin_pdf.status_code == 422
    assert "detail" in sin_pdf.data

    con_pdf = client.put(
        f"/api/envios/{envio_id}/aduana/",
        {
            "aduana": "Aduana Interior La Paz (El Alto)",
            "tipo_documento": "DIM",
            "nro_documento": "DIM-2026-9001",
            "canal": "Verde",
            "estado": "Liberado / Levante",
            "archivo_pdf": pdf_valido("levante_dim.pdf"),
        },
        format="multipart",
    )
    assert con_pdf.status_code == 200, con_pdf.data
    assert con_pdf.data["estado"] == "Liberado / Levante"
    assert con_pdf.data["ruta_archivo"]

    envio = Envio.objects.get(pk=envio_id)
    assert envio.estado == EstadoEnvio.LIBERADO_ADUANA


def test_gasto_facturable_sin_respaldo_422_y_con_respaldo_201(
    cliente_como, pdf_valido, media_temporal
):
    client = cliente_como("operador@logicorp.bo")
    expediente = _crear_envio_directo(client)
    envio_id = expediente["envio"]["id_envio"]

    sin_respaldo = client.post(
        f"/api/envios/{envio_id}/gastos/",
        {
            "concepto": "Almacenaje portuario adicional",
            "monto_usd": "145.50",
            "es_facturable_cliente": True,
        },
        format="json",
    )
    assert sin_respaldo.status_code == 422
    assert "detail" in sin_respaldo.data

    con_respaldo = client.post(
        f"/api/envios/{envio_id}/gastos/",
        {
            "concepto": "Almacenaje portuario adicional",
            "monto_usd": "145.50",
            "es_facturable_cliente": "true",
            "archivo_respaldo": pdf_valido("recibo_puerto.pdf"),
        },
        format="multipart",
    )
    assert con_respaldo.status_code == 201, con_respaldo.data
    assert con_respaldo.data["es_facturable_cliente"] is True
    assert con_respaldo.data["ruta_respaldo"]

    detalle = client.get(f"/api/envios/{envio_id}/")
    assert detalle.status_code == 200
    assert detalle.data["factura"]["total_imprevistos_facturables_usd"] == 145.5
    assert detalle.data["factura"]["total_final_usd"] == 2345.5


def test_cancelar_envio_y_actualizar_estado_factura(cliente_como):
    client = cliente_como("operador@logicorp.bo")
    expediente = _crear_envio_directo(client)
    envio_id = expediente["envio"]["id_envio"]

    cancel = client.post(
        f"/api/envios/{envio_id}/cancelar/",
        {"motivo": "Cancelación solicitada antes del despacho"},
        format="json",
    )
    assert cancel.status_code == 200, cancel.data
    assert cancel.data["estado"] == EstadoEnvio.CANCELADO
    assert cancel.data["id_viaje"] is None

    factura = client.patch(
        f"/api/facturas/{envio_id}/estado/",
        {
            "estado_cobro": EstadoCobroFactura.EMITIDA,
            "motivo": "Emisión administrativa",
        },
        format="json",
    )
    assert factura.status_code == 200, factura.data
    assert factura.data["estado_cobro"] == EstadoCobroFactura.EMITIDA
    assert factura.data["numero_factura"]
