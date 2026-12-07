"""Pruebas del módulo de catálogos (/api/clientes, camiones, conductores, rutas, geocercas, usuarios, auditoria)."""

from datetime import timedelta

from django.utils import timezone
import pytest

from logicorp.models import (
    Camion,
    Cliente,
    EstadoCamion,
    EstadoCliente,
    EstadoViaje,
    RegistroAuditoria,
    RolUsuario,
    RutaGeocerca,
    TipoVinculacion,
    TipoZonaGeocerca,
    Usuario,
    Viaje,
)

ADMIN_EMAIL = "admin@logicorp.bo"
OPERADOR_EMAIL = "operador@logicorp.bo"
GERENTE_EMAIL = "gerencia@logicorp.bo"
CLIENTE_EMAIL = "logistica@andinaimport.bo"


# --------------------------------------------------------------------------------------
# Clientes
# --------------------------------------------------------------------------------------

def test_clientes_crud_estado_y_permisos(cliente_como):
    admin = cliente_como(ADMIN_EMAIL)
    operador = cliente_como(OPERADOR_EMAIL)
    gerente = cliente_como(GERENTE_EMAIL)
    cliente_usr = cliente_como(CLIENTE_EMAIL)

    # Permisos: cliente y gerente bloqueados
    assert cliente_usr.get("/api/clientes/").status_code == 403
    assert gerente.get("/api/clientes/").status_code == 403
    assert cliente_usr.post("/api/clientes/", {}, format="json").status_code == 403
    assert gerente.post("/api/clientes/", {}, format="json").status_code == 403

    # POST por operador_interno
    res_crear = operador.post(
        "/api/clientes/",
        {
            "razon_social": "Importadora Nueva Test S.R.L.",
            "nit_rut": "8800112233",
            "telefono": "+591 70001122",
            "correo_contacto": "contacto@nuevatest.bo",
            "direccion": "Av. Montes #100, La Paz",
        },
        format="json",
    )
    assert res_crear.status_code == 201
    creado = res_crear.json()
    assert creado["razon_social"] == "Importadora Nueva Test S.R.L."
    assert creado["nit_rut"] == "8800112233"
    assert creado["estado"] == EstadoCliente.ACTIVO
    assert "id_cliente" in creado and "creado_en" in creado
    cid = creado["id_cliente"]

    # GET lista con filtro q y detalle
    res_lista = operador.get("/api/clientes/?q=8800112233")
    assert res_lista.status_code == 200
    assert len(res_lista.json()) == 1
    assert operador.get(f"/api/clientes/{cid}/").status_code == 200

    # PATCH por operador_interno
    res_patch = operador.patch(
        f"/api/clientes/{cid}/",
        {"telefono": "+591 79998877"},
        format="json",
    )
    assert res_patch.status_code == 200
    assert res_patch.json()["telefono"] == "+591 79998877"

    # PATCH estado: operador puede Pausado/Activo, pero NO Baja
    res_pausar = operador.patch(
        f"/api/clientes/{cid}/estado/",
        {"estado": EstadoCliente.PAUSADO, "motivo": "Mora temporal de factura"},
        format="json",
    )
    assert res_pausar.status_code == 200
    assert res_pausar.json()["estado"] == EstadoCliente.PAUSADO

    audit_pausa = (
        RegistroAuditoria.objects.filter(entidad="cliente", id_registro="8800112233")
        .order_by("-id_auditoria")
        .first()
    )
    assert audit_pausa is not None
    assert audit_pausa.motivo == "Mora temporal de factura"

    res_baja_op = operador.patch(
        f"/api/clientes/{cid}/estado/",
        {"estado": EstadoCliente.BAJA, "motivo": "Intento operador"},
        format="json",
    )
    assert res_baja_op.status_code == 403

    res_baja_admin = admin.patch(
        f"/api/clientes/{cid}/estado/",
        {"estado": EstadoCliente.BAJA, "motivo": "Cierre comercial definitivo"},
        format="json",
    )
    assert res_baja_admin.status_code == 200
    assert res_baja_admin.json()["estado"] == EstadoCliente.BAJA

    # DELETE: operador -> 403, admin -> 204
    assert operador.delete(f"/api/clientes/{cid}/").status_code == 403
    assert admin.delete(f"/api/clientes/{cid}/").status_code == 204
    assert admin.get(f"/api/clientes/{cid}/").status_code == 404


# --------------------------------------------------------------------------------------
# Camiones
# --------------------------------------------------------------------------------------

def test_camiones_crud_permisos_y_bloqueo_en_ruta(cliente_como):
    admin = cliente_como(ADMIN_EMAIL)
    operador = cliente_como(OPERADOR_EMAIL)
    gerente = cliente_como(GERENTE_EMAIL)
    cliente_usr = cliente_como(CLIENTE_EMAIL)

    assert cliente_usr.get("/api/camiones/").status_code == 403
    assert gerente.post("/api/camiones/", {}, format="json").status_code == 403

    # CRUD básico
    res_crear = operador.post(
        "/api/camiones/",
        {
            "placa": "9999-TST",
            "tipo_unidad": "Furgón refrigerado · Volvo FH",
            "capacidad_kg": 25000,
        },
        format="json",
    )
    assert res_crear.status_code == 201
    datos = res_crear.json()
    assert datos["placa"] == "9999-TST"
    assert datos["capacidad_kg"] == 25000.0
    assert datos["estado"] == EstadoCamion.DISPONIBLE
    cid = datos["id_camion"]

    assert operador.patch(
        f"/api/camiones/{cid}/",
        {"estado": EstadoCamion.MANTENIMIENTO},
        format="json",
    ).status_code == 200
    assert operador.delete(f"/api/camiones/{cid}/").status_code == 403
    assert admin.delete(f"/api/camiones/{cid}/").status_code == 204

    # Bloqueo En Ruta (422 desde trigger de PostgreSQL)
    camion_en_ruta = Camion.objects.filter(estado=EstadoCamion.EN_RUTA).first()
    assert camion_en_ruta is not None
    res_patch_ruta = admin.patch(
        f"/api/camiones/{camion_en_ruta.id_camion}/",
        {"tipo_unidad": "Cambio prohibido"},
        format="json",
    )
    assert res_patch_ruta.status_code == 422
    assert "En Ruta" in res_patch_ruta.json()["detail"]

    res_del_ruta = admin.delete(f"/api/camiones/{camion_en_ruta.id_camion}/")
    assert res_del_ruta.status_code == 422


# --------------------------------------------------------------------------------------
# Conductores
# --------------------------------------------------------------------------------------

def test_conductores_crud_permisos_y_bloqueo_en_ruta(cliente_como):
    admin = cliente_como(ADMIN_EMAIL)
    operador = cliente_como(OPERADOR_EMAIL)
    gerente = cliente_como(GERENTE_EMAIL)
    cliente_usr = cliente_como(CLIENTE_EMAIL)

    assert cliente_usr.get("/api/conductores/").status_code == 403
    assert gerente.post("/api/conductores/", {}, format="json").status_code == 403

    res_lista = operador.get("/api/conductores/?disponible=true")
    assert res_lista.status_code == 200
    for item in res_lista.json():
        assert item["disponible"] is True
        assert "id_conductor" in item and "en_ruta" in item

    # Crear, editar y eliminar
    res_crear = operador.post(
        "/api/conductores/",
        {
            "nombre_completo": "Juan Pérez Test",
            "licencia": "Cat. C · 9900112",
            "telefono": "+591 71112233",
            "tipo_vinculacion": TipoVinculacion.AGREGADO,
        },
        format="json",
    )
    assert res_crear.status_code == 201
    creado = res_crear.json()
    assert creado["disponible"] is True
    assert creado["en_ruta"] is False
    cid = creado["id_conductor"]

    assert operador.patch(
        f"/api/conductores/{cid}/",
        {"telefono": "+591 72223344"},
        format="json",
    ).status_code == 200
    assert operador.delete(f"/api/conductores/{cid}/").status_code == 403
    assert admin.delete(f"/api/conductores/{cid}/").status_code == 204

    # Bloqueo En Ruta (422 desde trigger de PostgreSQL)
    viaje_en_ruta = Viaje.objects.filter(estado=EstadoViaje.EN_RUTA).select_related("conductor").first()
    assert viaje_en_ruta is not None
    conductor_en_ruta = viaje_en_ruta.conductor

    res_patch_ruta = admin.patch(
        f"/api/conductores/{conductor_en_ruta.id_conductor}/",
        {"telefono": "+591 70000000"},
        format="json",
    )
    assert res_patch_ruta.status_code == 422
    assert "En Ruta" in res_patch_ruta.json()["detail"]

    res_del_ruta = admin.delete(f"/api/conductores/{conductor_en_ruta.id_conductor}/")
    assert res_del_ruta.status_code == 422


# --------------------------------------------------------------------------------------
# Rutas
# --------------------------------------------------------------------------------------

def test_rutas_lectura_y_crud_admin_con_nodos(cliente_como):
    admin = cliente_como(ADMIN_EMAIL)
    operador = cliente_como(OPERADOR_EMAIL)
    gerente = cliente_como(GERENTE_EMAIL)
    cliente_usr = cliente_como(CLIENTE_EMAIL)

    # Lectura permitida para todos autenticados
    for cli in (admin, operador, gerente, cliente_usr):
        res = cli.get("/api/rutas/")
        assert res.status_code == 200
        primera = res.json()[0]
        assert "id_ruta" in primera
        assert "distancia_km" in primera
        assert "tarifa_base_usd" in primera
        assert "nodos_codigos" in primera
        assert "puntos_ruta_json" in primera

    payload_ruta = {
        "codigo": "R-TST-01",
        "nombre": "Arica -> El Alto (Prueba)",
        "distancia_km": 490.5,
        "tarifa_base_usd": 1900,
        "nodos_codigos": ["CL-ARI-PRT", "FR-TQM-CHG", "BO-LPB-HQ"],
    }
    assert operador.post("/api/rutas/", payload_ruta, format="json").status_code == 403
    assert gerente.post("/api/rutas/", payload_ruta, format="json").status_code == 403
    assert cliente_usr.post("/api/rutas/", payload_ruta, format="json").status_code == 403

    # Validación mínimo 2 nodos
    res_invalida = admin.post(
        "/api/rutas/",
        {**payload_ruta, "nodos_codigos": ["CL-ARI-PRT"]},
        format="json",
    )
    assert res_invalida.status_code == 400

    # Crear ruta con 3 nodos
    res_crear = admin.post("/api/rutas/", payload_ruta, format="json")
    assert res_crear.status_code == 201
    ruta = res_crear.json()
    rid = ruta["id_ruta"]
    assert ruta["nodos_codigos"] == ["CL-ARI-PRT", "FR-TQM-CHG", "BO-LPB-HQ"]
    assert ruta["cantidad_nodos"] == 3
    assert len(ruta["puntos_ruta_json"]) == 3

    # PATCH sincronizando nodos
    res_patch = admin.patch(
        f"/api/rutas/{rid}/",
        {"tarifa_base_usd": 2050, "nodos_codigos": ["CL-ARI-PRT", "BO-ORU-HUB"]},
        format="json",
    )
    assert res_patch.status_code == 200
    assert res_patch.json()["tarifa_base_usd"] == 2050.0
    assert res_patch.json()["nodos_codigos"] == ["CL-ARI-PRT", "BO-ORU-HUB"]
    assert RutaGeocerca.objects.filter(ruta_id=rid).count() == 2

    assert cliente_usr.delete(f"/api/rutas/{rid}/").status_code == 403
    assert admin.delete(f"/api/rutas/{rid}/").status_code == 204


# --------------------------------------------------------------------------------------
# Geocercas
# --------------------------------------------------------------------------------------

def test_geocercas_filtros_crud_y_permisos(cliente_como):
    admin = cliente_como(ADMIN_EMAIL)
    operador = cliente_como(OPERADOR_EMAIL)
    gerente = cliente_como(GERENTE_EMAIL)
    cliente_usr = cliente_como(CLIENTE_EMAIL)

    # GET permitido para todos autenticados con ?tipo_zona= y ?tipo=
    res_tz = cliente_usr.get(f"/api/geocercas/?tipo_zona={TipoZonaGeocerca.PUERTO}")
    res_t = gerente.get(f"/api/geocercas/?tipo={TipoZonaGeocerca.PUERTO}")
    assert res_tz.status_code == 200
    assert res_t.status_code == 200
    assert len(res_tz.json()) == len(res_t.json()) >= 1
    assert all(g["tipo_zona"] == TipoZonaGeocerca.PUERTO for g in res_tz.json())

    payload = {
        "codigo": "BO-TST-GEO",
        "nombre_zona": "Punto de Control Prueba",
        "tipo_zona": TipoZonaGeocerca.CONTROL,
        "ciudad_pais": "La Paz, Bolivia",
        "categoria_operativa": "Control de prueba",
        "latitud_centro": -16.5,
        "longitud_centro": -68.15,
        "radio_metros": 1200,
    }
    assert operador.post("/api/geocercas/", payload, format="json").status_code == 403
    assert gerente.post("/api/geocercas/", payload, format="json").status_code == 403
    assert cliente_usr.post("/api/geocercas/", payload, format="json").status_code == 403

    res_crear = admin.post("/api/geocercas/", payload, format="json")
    assert res_crear.status_code == 201
    geo = res_crear.json()
    gid = geo["id_geocerca"]
    assert geo["latitud_centro"] == -16.5
    assert geo["radio_metros"] == 1200.0

    res_patch = admin.patch(f"/api/geocercas/{gid}/", {"radio_metros": 1500}, format="json")
    assert res_patch.status_code == 200
    assert res_patch.json()["radio_metros"] == 1500.0

    assert admin.delete(f"/api/geocercas/{gid}/").status_code == 204


# --------------------------------------------------------------------------------------
# Usuarios y reset-password
# --------------------------------------------------------------------------------------

def test_usuarios_crud_permisos_y_reset_password(cliente_como):
    admin = cliente_como(ADMIN_EMAIL)
    operador = cliente_como(OPERADOR_EMAIL)
    gerente = cliente_como(GERENTE_EMAIL)
    cliente_usr = cliente_como(CLIENTE_EMAIL)

    for no_admin in (operador, gerente, cliente_usr):
        assert no_admin.get("/api/usuarios/").status_code == 403
        assert no_admin.post("/api/usuarios/", {}, format="json").status_code == 403

    cliente_obj = Cliente.objects.get(nit_rut="1028459021")

    # Crear usuario cliente
    res_crear = admin.post(
        "/api/usuarios/",
        {
            "nombre": "Usuario Portal Test",
            "correo": "portal.test@andinaimport.bo",
            "rol": RolUsuario.CLIENTE,
            "id_cliente": cliente_obj.id_cliente,
            "password": "claveInicial123",
        },
        format="json",
    )
    assert res_crear.status_code == 201
    creado = res_crear.json()
    assert "clave_hash" not in creado
    uid = creado["id_usuario"]

    # Reset-password automático a NIT/RUT para rol cliente
    res_reset_auto = admin.post(f"/api/usuarios/{uid}/reset-password/", {}, format="json")
    assert res_reset_auto.status_code == 200
    assert res_reset_auto.json()["password_temporal"] == cliente_obj.nit_rut
    usuario_db = Usuario.objects.get(pk=uid)
    assert usuario_db.check_password(cliente_obj.nit_rut)

    audit_reset = (
        RegistroAuditoria.objects.filter(
            entidad="usuario",
            id_registro="portal.test@andinaimport.bo",
        )
        .order_by("-id_auditoria")
        .first()
    )
    assert audit_reset is not None
    assert audit_reset.motivo == "Restablecimiento de contraseña"

    # Reset-password editable con password_temporal personalizada
    res_reset_custom = admin.post(
        f"/api/usuarios/{uid}/reset-password/",
        {"password_temporal": "NuevaTemp2026!"},
        format="json",
    )
    assert res_reset_custom.status_code == 200
    assert res_reset_custom.json()["password_temporal"] == "NuevaTemp2026!"
    usuario_db.refresh_from_db()
    assert usuario_db.check_password("NuevaTemp2026!")

    # PATCH y DELETE
    assert admin.patch(f"/api/usuarios/{uid}/", {"activo": False}, format="json").status_code == 200
    assert admin.delete(f"/api/usuarios/{uid}/").status_code == 204


# --------------------------------------------------------------------------------------
# Auditoría
# --------------------------------------------------------------------------------------

def test_auditoria_filtros_y_permisos(cliente_como):
    admin = cliente_como(ADMIN_EMAIL)
    operador = cliente_como(OPERADOR_EMAIL)
    gerente = cliente_como(GERENTE_EMAIL)
    cliente_usr = cliente_como(CLIENTE_EMAIL)

    assert operador.get("/api/auditoria/").status_code == 403
    assert cliente_usr.get("/api/auditoria/").status_code == 403

    res_admin = admin.get("/api/auditoria/?entidad=usuario")
    res_gerente = gerente.get("/api/auditoria/?entidad=usuario")
    assert res_admin.status_code == 200
    assert res_gerente.status_code == 200
    registros = res_admin.json()
    assert len(registros) >= 1
    assert all(r["entidad"] == "usuario" for r in registros)
    assert "id_auditoria" in registros[0]
    assert "detalle_cambio" in registros[0]
    assert "fecha_hora" in registros[0]

    # Filtro por fecha desde/hasta y búsqueda q
    ahora = timezone.now()
    desde = (ahora - timedelta(days=1)).date().isoformat()
    hasta = (ahora + timedelta(days=1)).date().isoformat()
    res_rango = admin.get(f"/api/auditoria/?desde={desde}&hasta={hasta}&q=usuario")
    assert res_rango.status_code == 200
    assert len(res_rango.json()) >= 1
