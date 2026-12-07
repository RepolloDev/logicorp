"""Tests de descarga protegida de archivos por rol y visibilidad."""

from django.core.files.storage import storages
import pytest

from logicorp.models import Cliente, Envio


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


def _envio_de_andina() -> Envio:
    andina = Cliente.objects.get(correo_contacto="logistica@andinaimport.bo")
    envio = Envio.objects.filter(cliente=andina).first()
    assert envio is not None
    return envio


def test_descarga_documento_visible_cliente_propio_200_y_ajeno_403(
    cliente_como, pdf_valido, media_temporal
):
    operador = cliente_como("operador@logicorp.bo")
    cliente_andina = cliente_como("logistica@andinaimport.bo")
    cliente_ferreind = cliente_como("compras@ferreindcbba.bo")
    envio = _envio_de_andina()

    subida = operador.post(
        f"/api/envios/{envio.id_envio}/documentos/",
        {
            "tipo": "doc_cliente",
            "nombre_archivo": "packing_list.pdf",
            "visible_cliente": "true",
            "archivo_pdf": pdf_valido("packing_list.pdf"),
        },
        format="multipart",
    )
    assert subida.status_code == 201, subida.data
    doc_id = subida.data["id_documento"]

    propio = cliente_andina.get(f"/api/archivos/descargar/?entidad=documento&id={doc_id}")
    assert propio.status_code == 200
    assert b"".join(propio.streaming_content).startswith(b"%PDF-")

    interno = operador.get(f"/api/archivos/descargar/?entidad=documento&id={doc_id}")
    assert interno.status_code == 200
    assert b"".join(interno.streaming_content).startswith(b"%PDF-")

    ajeno = cliente_ferreind.get(f"/api/archivos/descargar/?entidad=documento&id={doc_id}")
    assert ajeno.status_code == 403


def test_descarga_documento_no_visible_cliente_retorna_403(
    cliente_como, pdf_valido, media_temporal
):
    operador = cliente_como("operador@logicorp.bo")
    cliente_andina = cliente_como("logistica@andinaimport.bo")
    envio = _envio_de_andina()

    subida = operador.post(
        f"/api/envios/{envio.id_envio}/documentos/",
        {
            "tipo": "otro",
            "nombre_archivo": "hoja_costos_interna.pdf",
            "visible_cliente": "false",
            "archivo_pdf": pdf_valido("hoja_costos_interna.pdf"),
        },
        format="multipart",
    )
    assert subida.status_code == 201, subida.data
    doc_id = subida.data["id_documento"]

    bloqueado = cliente_andina.get(f"/api/archivos/descargar/?entidad=documento&id={doc_id}")
    assert bloqueado.status_code == 403

    interno = operador.get(f"/api/archivos/descargar/?entidad=documento&id={doc_id}")
    assert interno.status_code == 200
    assert b"".join(interno.streaming_content).startswith(b"%PDF-")


def test_descarga_gasto_facturable_200_y_gasto_interno_403_para_cliente(
    cliente_como, pdf_valido, media_temporal
):
    operador = cliente_como("operador@logicorp.bo")
    cliente_andina = cliente_como("logistica@andinaimport.bo")
    cliente_ferreind = cliente_como("compras@ferreindcbba.bo")
    envio = _envio_de_andina()

    gasto_interno = operador.post(
        f"/api/envios/{envio.id_envio}/gastos/",
        {
            "concepto": "Viático interno de inspección",
            "monto_usd": "45.00",
            "es_facturable_cliente": "false",
            "archivo_respaldo": pdf_valido("viatico.pdf"),
        },
        format="multipart",
    )
    assert gasto_interno.status_code == 201, gasto_interno.data
    id_interno = gasto_interno.data["id_gasto"]

    resp_interno_cliente = cliente_andina.get(
        f"/api/archivos/descargar/?entidad=gasto&id={id_interno}"
    )
    assert resp_interno_cliente.status_code == 403

    resp_interno_op = operador.get(f"/api/archivos/descargar/?entidad=gasto&id={id_interno}")
    assert resp_interno_op.status_code == 200

    gasto_facturable = operador.post(
        f"/api/envios/{envio.id_envio}/gastos/",
        {
            "concepto": "Estibaje extraordinario puerto",
            "monto_usd": "120.00",
            "es_facturable_cliente": "true",
            "archivo_respaldo": pdf_valido("estibaje.pdf"),
        },
        format="multipart",
    )
    assert gasto_facturable.status_code == 201, gasto_facturable.data
    id_facturable = gasto_facturable.data["id_gasto"]

    resp_fact_cliente = cliente_andina.get(
        f"/api/archivos/descargar/?entidad=gasto&id={id_facturable}"
    )
    assert resp_fact_cliente.status_code == 200
    assert b"".join(resp_fact_cliente.streaming_content).startswith(b"%PDF-")

    resp_fact_ajeno = cliente_ferreind.get(
        f"/api/archivos/descargar/?entidad=gasto&id={id_facturable}"
    )
    assert resp_fact_ajeno.status_code == 403


def test_descarga_aduana_propia_200_y_ajena_403(cliente_como, pdf_valido, media_temporal):
    operador = cliente_como("operador@logicorp.bo")
    cliente_andina = cliente_como("logistica@andinaimport.bo")
    cliente_ferreind = cliente_como("compras@ferreindcbba.bo")
    envio = _envio_de_andina()

    aduana = operador.put(
        f"/api/envios/{envio.id_envio}/aduana/",
        {
            "aduana": "Frontera Tambo Quemado",
            "tipo_documento": "DIM",
            "nro_documento": "DIM-2026-7777",
            "canal": "Verde",
            "estado": "Liberado / Levante",
            "archivo_pdf": pdf_valido("levante_andina.pdf"),
        },
        format="multipart",
    )
    assert aduana.status_code == 200, aduana.data
    id_tramite = aduana.data["id_tramite"]

    propio = cliente_andina.get(f"/api/archivos/descargar/?entidad=aduana&id={id_tramite}")
    assert propio.status_code == 200
    assert b"".join(propio.streaming_content).startswith(b"%PDF-")

    ajeno = cliente_ferreind.get(f"/api/archivos/descargar/?entidad=aduana&id={id_tramite}")
    assert ajeno.status_code == 403


def test_vista_inline_y_content_type_pdf_sin_extension_en_nombre(
    cliente_como, pdf_valido, media_temporal
):
    operador = cliente_como("operador@logicorp.bo")
    envio = _envio_de_andina()

    subida = operador.post(
        f"/api/envios/{envio.id_envio}/documentos/",
        {
            "tipo": "doc_cliente",
            "nombre_archivo": "Factura Comercial Sin Extension",
            "visible_cliente": "true",
            "archivo_pdf": pdf_valido("factura.pdf"),
        },
        format="multipart",
    )
    assert subida.status_code == 201, subida.data
    doc_id = subida.data["id_documento"]

    resp = operador.get(f"/api/archivos/descargar/?entidad=documento&id={doc_id}&inline=1")
    assert resp.status_code == 200
    assert resp["Content-Type"] == "application/pdf"
    assert resp["Content-Disposition"].startswith("inline;")
    assert ".pdf" in resp["Content-Disposition"]
    assert b"".join(resp.streaming_content).startswith(b"%PDF-")
