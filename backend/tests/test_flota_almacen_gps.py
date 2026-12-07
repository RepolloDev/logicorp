"""Pruebas de integración de viajes, almacén CFS y telemetría GPS con triggers reales de PostgreSQL."""

from decimal import Decimal

from django.test import override_settings
from django.urls import Resolver404, include, path, resolve
from django.utils import timezone
import pytest
from rest_framework.test import APIClient

from logicorp.models import (
    Alerta,
    BahiaTransito,
    Camion,
    CanalAduana,
    Cliente,
    Conductor,
    Envio,
    EstadoBahia,
    EstadoCamion,
    EstadoCobroFactura,
    EstadoEnvio,
    EstadoTramiteAduana,
    EstadoViaje,
    Factura,
    Geocerca,
    ModalidadCarga,
    Ruta,
    TipoAlerta,
    TipoMovimientoAlmacen,
    TipoOperacion,
    TramiteAduanero,
    Viaje,
)

# Fallback de URLs en caso de correr las pruebas antes de enlazar api/urls.py
urlpatterns = [
    path("api/", include("api.viajes.urls")),
    path("api/", include("api.almacen.urls")),
    path("api/", include("api.gps.urls")),
]


@pytest.fixture(autouse=True)
def _asegurar_urls_montadas(settings):
    try:
        resolve("/api/viajes/")
        resolve("/api/almacen/bahias/")
        resolve("/api/gps/viajes-activos/")
    except Resolver404:
        settings.ROOT_URLCONF = __name__


def _crear_envio(
    *,
    ruta: Ruta,
    modalidad: str,
    peso_kg: str,
    bultos: int = 10,
    con_factura: bool = True,
) -> Envio:
    cliente = Cliente.objects.filter(estado="Activo").first()
    envio = Envio.objects.create(
        cliente=cliente,
        ruta=ruta,
        tipo_operacion=TipoOperacion.IMPORTACION,
        modalidad=modalidad,
        peso_kg=Decimal(peso_kg),
        cantidad_bultos=bultos,
    )
    envio.refresh_from_db()
    if con_factura:
        Factura.objects.create(
            envio=envio,
            precio_acordado_usd=Decimal("1800.00"),
            costo_interno_base_usd=Decimal("1200.00"),
            estado_cobro=EstadoCobroFactura.PRELIMINAR,
        )
    return envio


@pytest.mark.django_db
class TestViajesFlota:
    def test_programar_fcl_lcl_y_sobrecarga_422(self, cliente_como):
        operador = cliente_como("operador@logicorp.bo")
        ruta = Ruta.objects.get(codigo="R-ARI-LPB")
        camion_20t = Camion.objects.create(
            placa="9920-TST",
            tipo_unidad="Sider / Cortinero · Test 20t",
            capacidad_kg=Decimal("20000.00"),
            estado=EstadoCamion.DISPONIBLE,
        )
        conductor = Conductor.objects.first()

        # 1) FCL válido con 1 envío
        envio_fcl_1 = _crear_envio(ruta=ruta, modalidad=ModalidadCarga.FCL, peso_kg="12000.00")
        envio_fcl_2 = _crear_envio(ruta=ruta, modalidad=ModalidadCarga.FCL, peso_kg="5000.00")

        resp_fcl_doble = operador.post(
            "/api/viajes/",
            {
                "id_ruta": ruta.id_ruta,
                "id_camion": camion_20t.id_camion,
                "id_conductor": conductor.id_conductor,
                "modalidad": ModalidadCarga.FCL,
                "nro_crt": "CRT-FCL-ERR",
                "nro_mic_dta": "MIC-FCL-ERR",
                "fecha_salida": timezone.now().isoformat(),
                "envio_ids": [envio_fcl_1.id_envio, envio_fcl_2.id_envio],
            },
            format="json",
        )
        assert resp_fcl_doble.status_code == 422

        resp_fcl_ok = operador.post(
            "/api/viajes/",
            {
                "id_ruta": ruta.id_ruta,
                "id_camion": camion_20t.id_camion,
                "id_conductor": conductor.id_conductor,
                "modalidad": ModalidadCarga.FCL,
                "nro_crt": "CRT-FCL-001",
                "nro_mic_dta": "MIC-FCL-001",
                "fecha_salida": timezone.now().isoformat(),
                "envio_ids": [envio_fcl_1.id_envio],
            },
            format="json",
        )
        assert resp_fcl_ok.status_code == 201
        data_fcl = resp_fcl_ok.json()
        assert data_fcl["modalidad"] == "FCL"
        assert data_fcl["estado"] == EstadoViaje.PROGRAMADO
        assert data_fcl["envio_ids"] == [envio_fcl_1.id_envio]
        assert data_fcl["carga_kg"] == 12000.0

        # 2) LCL consolidado válido y sobrecarga 422
        envio_lcl_1 = _crear_envio(ruta=ruta, modalidad=ModalidadCarga.LCL, peso_kg="12000.00")
        envio_lcl_2 = _crear_envio(ruta=ruta, modalidad=ModalidadCarga.LCL, peso_kg="6000.00")
        envio_lcl_3 = _crear_envio(ruta=ruta, modalidad=ModalidadCarga.LCL, peso_kg="5000.00")

        resp_sobrecarga = operador.post(
            "/api/viajes/",
            {
                "id_ruta": ruta.id_ruta,
                "id_camion": camion_20t.id_camion,
                "id_conductor": conductor.id_conductor,
                "modalidad": ModalidadCarga.LCL,
                "nro_crt": "CRT-OVER-001",
                "nro_mic_dta": "MIC-OVER-001",
                "fecha_salida": timezone.now().isoformat(),
                "envio_ids": [envio_lcl_1.id_envio, envio_lcl_2.id_envio, envio_lcl_3.id_envio],
            },
            format="json",
        )
        assert resp_sobrecarga.status_code == 422
        assert "Sobrecarga" in resp_sobrecarga.json()["detail"]

        resp_lcl_ok = operador.post(
            "/api/viajes/",
            {
                "id_ruta": ruta.id_ruta,
                "id_camion": camion_20t.id_camion,
                "id_conductor": conductor.id_conductor,
                "modalidad": ModalidadCarga.LCL,
                "nro_crt": "CRT-LCL-001",
                "nro_mic_dta": "MIC-LCL-001",
                "fecha_salida": timezone.now().isoformat(),
                "envio_ids": [envio_lcl_1.id_envio, envio_lcl_2.id_envio],
            },
            format="json",
        )
        assert resp_lcl_ok.status_code == 201
        data_lcl = resp_lcl_ok.json()
        assert data_lcl["cantidad_envios"] == 2
        assert data_lcl["carga_kg"] == 18000.0
        assert data_lcl["porcentaje_capacidad"] == 90.0

        # Cancelar viaje programado con motivo libera los envíos
        resp_cancel = operador.post(
            f"/api/viajes/{data_lcl['id_viaje']}/cancelar/",
            {"motivo": "Reprogramación operativa por clima"},
            format="json",
        )
        assert resp_cancel.status_code == 200
        assert resp_cancel.json()["estado"] == EstadoViaje.CANCELADO
        envio_lcl_1.refresh_from_db()
        assert envio_lcl_1.viaje_id is None

    def test_iniciar_y_finalizar_viaje(self, cliente_como):
        operador = cliente_como("operador@logicorp.bo")
        ruta = Ruta.objects.get(codigo="R-ARI-LPB")
        camion = Camion.objects.filter(estado=EstadoCamion.DISPONIBLE).first()
        conductor = Conductor.objects.first()
        envio = _crear_envio(ruta=ruta, modalidad=ModalidadCarga.FCL, peso_kg="10000.00")

        resp_crear = operador.post(
            "/api/viajes/",
            {
                "id_ruta": ruta.id_ruta,
                "id_camion": camion.id_camion,
                "id_conductor": conductor.id_conductor,
                "modalidad": ModalidadCarga.FCL,
                "nro_crt": "CRT-LIFE-001",
                "nro_mic_dta": "MIC-LIFE-001",
                "fecha_salida": timezone.now().isoformat(),
                "envio_ids": [envio.id_envio],
            },
            format="json",
        )
        assert resp_crear.status_code == 201
        viaje_id = resp_crear.json()["id_viaje"]

        # Iniciar: Programado -> En Ruta
        resp_iniciar = operador.post(f"/api/viajes/{viaje_id}/iniciar/")
        assert resp_iniciar.status_code == 200
        iniciado = resp_iniciar.json()
        assert iniciado["estado"] == EstadoViaje.EN_RUTA
        assert iniciado["ultima_latitud"] is not None

        camion.refresh_from_db()
        envio.refresh_from_db()
        assert camion.estado == EstadoCamion.EN_RUTA
        assert envio.estado == EstadoEnvio.EN_TRANSITO

        # Finalizar: En Ruta -> Finalizado
        resp_fin = operador.post(f"/api/viajes/{viaje_id}/finalizar/")
        assert resp_fin.status_code == 200
        assert resp_fin.json()["estado"] == EstadoViaje.FINALIZADO

        camion.refresh_from_db()
        assert camion.estado == EstadoCamion.DISPONIBLE


@pytest.mark.django_db
class TestAlmacenCfs:
    def test_bahias_crud_y_colas(self, cliente_como):
        almacen = cliente_como("almacen@logicorp.bo")
        gerente = cliente_como("gerencia@logicorp.bo")

        # Crear bahía
        resp_new = almacen.post(
            "/api/almacen/bahias/",
            {"recinto_cfs": "CFS El Alto - Sede Central LogiCorp", "codigo_bahia": "B-99"},
            format="json",
        )
        assert resp_new.status_code == 201
        bahia_id = resp_new.json()["id_bahia"]
        assert resp_new.json()["estado"] == EstadoBahia.LIBRE

        # Filtrar por recinto (gerente puede leer)
        resp_list = gerente.get("/api/almacen/bahias/?recinto=El Alto")
        assert resp_list.status_code == 200
        assert any(b["id_bahia"] == bahia_id for b in resp_list.json())

        # Editar usando alias /editar/
        resp_edit = almacen.patch(
            f"/api/almacen/bahias/{bahia_id}/editar/",
            {"codigo_bahia": "B-99A"},
            format="json",
        )
        assert resp_edit.status_code == 200
        assert resp_edit.json()["codigo_bahia"] == "B-99A"

        # Eliminar bahía libre
        resp_del = almacen.delete(f"/api/almacen/bahias/{bahia_id}/")
        assert resp_del.status_code == 204

        # Colas
        resp_colas = gerente.get("/api/almacen/colas/")
        assert resp_colas.status_code == 200
        colas = resp_colas.json()
        assert "recepcion_origen" in colas
        assert "arribos_destino" in colas

    def test_checkin_normal_y_cuarentena_por_precinto(self, cliente_como):
        almacen = cliente_como("almacen@logicorp.bo")
        ruta = Ruta.objects.get(codigo="R-ARI-LPB")

        bahia_ok = BahiaTransito.objects.create(
            recinto_cfs="CFS Test", codigo_bahia="T-OK", estado=EstadoBahia.LIBRE
        )
        bahia_q = BahiaTransito.objects.create(
            recinto_cfs="CFS Test", codigo_bahia="T-Q1", estado=EstadoBahia.LIBRE
        )

        envio_ok = _crear_envio(ruta=ruta, modalidad=ModalidadCarga.LCL, peso_kg="1000.00", bultos=10)
        resp_ok = almacen.post(
            "/api/almacen/check-in/",
            {
                "id_envio": envio_ok.id_envio,
                "id_bahia": bahia_ok.id_bahia,
                "tipo_movimiento": TipoMovimientoAlmacen.CHECK_IN_ORIGEN,
                "peso_bascula_kg": "1005.00",
                "bultos_recibidos": 10,
                "precinto_intacto": True,
            },
            format="json",
        )
        assert resp_ok.status_code == 200
        body_ok = resp_ok.json()
        assert body_ok["cuarentena"] is False
        assert body_ok["bahia"]["estado"] == EstadoBahia.OCUPADA
        assert body_ok["envio"]["estado"] == EstadoEnvio.VERIFICADO_ORIGEN

        # Check-in con precinto roto -> Cuarentena + alerta
        envio_q = _crear_envio(ruta=ruta, modalidad=ModalidadCarga.LCL, peso_kg="1500.00", bultos=12)
        resp_q = almacen.post(
            "/api/almacen/check-in/",
            {
                "id_envio": envio_q.id_envio,
                "id_bahia": bahia_q.id_bahia,
                "tipo_movimiento": TipoMovimientoAlmacen.CHECK_IN_DESTINO,
                "peso_bascula_kg": "1500.00",
                "bultos_recibidos": 12,
                "precinto_intacto": False,
                "observaciones": "Precinto aduanero roto en compuerta",
            },
            format="json",
        )
        assert resp_q.status_code == 200
        body_q = resp_q.json()
        assert body_q["cuarentena"] is True
        assert body_q["bahia"]["estado"] == EstadoBahia.CUARENTENA
        assert body_q["envio"]["estado"] == EstadoEnvio.CUARENTENA
        assert Alerta.objects.filter(
            envio=envio_q, tipo_alerta=TipoAlerta.CUARENTENA_ALMACEN, resuelta=False
        ).exists()

        # Resolver cuarentena: liberar -> EnAlmacen + bahía Ocupada + alerta resuelta
        resp_res = almacen.post(
            f"/api/almacen/cuarentena/{envio_q.id_envio}/resolver/",
            {"resolucion": "liberar", "motivo": "Inspección física conforme con acta firmada"},
            format="json",
        )
        assert resp_res.status_code == 200
        assert resp_res.json()["envio"]["estado"] == EstadoEnvio.EN_ALMACEN
        assert resp_res.json()["bahia"]["estado"] == EstadoBahia.OCUPADA
        assert not Alerta.objects.filter(
            envio=envio_q, tipo_alerta=TipoAlerta.CUARENTENA_ALMACEN, resuelta=False
        ).exists()

    def test_checkout_pod_sin_levante_422_y_con_levante_pdf_200(self, cliente_como, pdf_valido):
        almacen = cliente_como("almacen@logicorp.bo")
        ruta = Ruta.objects.get(codigo="R-ARI-LPB")
        bahia = BahiaTransito.objects.create(
            recinto_cfs="CFS Test", codigo_bahia="T-POD", estado=EstadoBahia.LIBRE
        )
        envio = _crear_envio(ruta=ruta, modalidad=ModalidadCarga.FCL, peso_kg="5000.00", bultos=20)

        # Primero check-in destino para ocupar la bahía
        resp_in = almacen.post(
            "/api/almacen/check-in/",
            {
                "id_envio": envio.id_envio,
                "id_bahia": bahia.id_bahia,
                "tipo_movimiento": TipoMovimientoAlmacen.CHECK_IN_DESTINO,
                "peso_bascula_kg": "5000.00",
                "bultos_recibidos": 20,
                "precinto_intacto": True,
            },
            format="json",
        )
        assert resp_in.status_code == 200

        # Check-out POD sin levante aduanero -> 422 del trigger
        resp_sin_levante = almacen.post(
            "/api/almacen/check-out/",
            {
                "id_envio": envio.id_envio,
                "id_bahia": bahia.id_bahia,
                "receptor_entrega": "Juan Pérez · CI 4829102",
                "comprobante_entrega": pdf_valido("pod_bloqueado.pdf"),
            },
            format="multipart",
        )
        assert resp_sin_levante.status_code == 422
        assert "levante" in resp_sin_levante.json()["detail"].lower()

        # Registrar trámite aduanero con levante y documento
        TramiteAduanero.objects.create(
            envio=envio,
            aduana="Aduana Interior La Paz (El Alto)",
            tipo_documento="DIM",
            nro_documento="DIM-2026-9999",
            canal=CanalAduana.VERDE,
            estado=EstadoTramiteAduana.LIBERADO,
            ruta_archivo=pdf_valido("levante.pdf"),
        )

        # Check-out POD con levante + PDF -> 200, EntregadoPOD, bahía Libre, factura Emitida
        resp_pod = almacen.post(
            "/api/almacen/check-out/",
            {
                "id_envio": envio.id_envio,
                "id_bahia": bahia.id_bahia,
                "receptor_entrega": "Juan Pérez · CI 4829102",
                "comprobante_entrega": pdf_valido("pod_firmado.pdf"),
            },
            format="multipart",
        )
        assert resp_pod.status_code == 200
        body = resp_pod.json()
        assert body["envio"]["estado"] == EstadoEnvio.ENTREGADO_POD
        assert body["bahia"]["estado"] == EstadoBahia.LIBRE
        assert body["factura"]["estado_cobro"] == EstadoCobroFactura.EMITIDA
        assert body["factura"]["numero_factura"]


@pytest.mark.django_db
class TestTelemetriaGps:
    @override_settings(GPS_API_KEY="test-gps-secret-key")
    def test_telemetria_geocerca_aduana_y_alertas(self, cliente_como):
        operador = cliente_como("operador@logicorp.bo")
        ruta = Ruta.objects.get(codigo="R-ARI-LPB")
        camion = Camion.objects.filter(estado=EstadoCamion.DISPONIBLE).first()
        conductor = Conductor.objects.first()
        envio = _crear_envio(ruta=ruta, modalidad=ModalidadCarga.FCL, peso_kg="14000.00")

        # Crear e iniciar viaje
        viaje = Viaje.objects.create(
            ruta=ruta,
            camion=camion,
            conductor=conductor,
            modalidad=ModalidadCarga.FCL,
            nro_crt="CRT-GPS-001",
            nro_mic_dta="MIC-GPS-001",
            fecha_salida=timezone.now(),
        )
        viaje.refresh_from_db()
        envio.viaje = viaje
        envio.save(update_fields=["viaje"])
        assert operador.post(f"/api/viajes/{viaje.id_viaje}/iniciar/").status_code == 200

        # Probar autenticación por X-GPS-API-Key
        gps_client = APIClient()
        gps_client.credentials(HTTP_X_GPS_API_KEY="test-gps-secret-key")

        resp_activos = gps_client.get("/api/gps/viajes-activos/")
        assert resp_activos.status_code == 200
        activos = resp_activos.json()
        assert any(v["id_viaje"] == viaje.id_viaje and v["ruta"] is not None for v in activos)

        # 1) Ingreso a geocerca frontera FR-TQM-CHG -> crea trámite aduanero y pasa envío a EnAduana
        frontera = Geocerca.objects.get(codigo="FR-TQM-CHG")
        resp_geo = gps_client.post(
            "/api/gps/telemetria/",
            {
                "id_viaje": viaje.id_viaje,
                "latitud": str(frontera.latitud_centro),
                "longitud": str(frontera.longitud_centro),
                "velocidad_kmh": "45.00",
            },
            format="json",
        )
        assert resp_geo.status_code == 201
        data_geo = resp_geo.json()
        assert data_geo["punto"]["geocerca_codigo"] == "FR-TQM-CHG"
        assert any(e["estado"] == EstadoEnvio.EN_ADUANA for e in data_geo["envios"])
        assert TramiteAduanero.objects.filter(envio=envio).exists()

        # 2) Simular demora en aduana (canal rojo) + detención prolongada >= 30 min -> 2 alertas reales
        resp_alertas = gps_client.post(
            "/api/gps/telemetria/",
            {
                "id_viaje": viaje.id_viaje,
                "latitud": str(frontera.latitud_centro),
                "longitud": str(frontera.longitud_centro),
                "velocidad_kmh": "0.00",
                "duracion_detencion_min": 35,
                "simular_demora_aduana": True,
            },
            format="json",
        )
        assert resp_alertas.status_code == 201
        tipos_alerta = {a["tipo_alerta"] for a in resp_alertas.json()["alertas_activas"]}
        assert TipoAlerta.DEMORA_ADUANA in tipos_alerta
        assert TipoAlerta.DETENCION_PROLONGADA in tipos_alerta

        # 3) Simular bloqueo vial / desvío -> alerta BloqueoVial
        resp_bloqueo = operador.post(
            "/api/gps/telemetria/",
            {
                "id_viaje": viaje.id_viaje,
                "latitud": str(frontera.latitud_centro),
                "longitud": str(frontera.longitud_centro),
                "velocidad_kmh": "30.00",
                "simular_bloqueo_vial": True,
            },
            format="json",
        )
        assert resp_bloqueo.status_code == 201
        tipos_bloqueo = {a["tipo_alerta"] for a in resp_bloqueo.json()["alertas_activas"]}
        assert TipoAlerta.BLOQUEO_VIAL in tipos_bloqueo
