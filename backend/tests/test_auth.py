"""Pruebas de autenticación JWT (`/api/auth/*`)."""

import pytest

from logicorp.models import Cliente, RolUsuario, Usuario
from seed.scripts.usuarios import CLAVE_DEMO_DEFAULT


@pytest.mark.django_db
def test_login_exitoso_y_credenciales_invalidas(api_client, bd_seeded):
    res = api_client.post(
        "/api/auth/login/",
        {"correo": "admin@logicorp.bo", "password": CLAVE_DEMO_DEFAULT},
        format="json",
    )
    assert res.status_code == 200
    body = res.json()
    assert "access" in body and "refresh" in body
    assert body["redirect_to"] == "/tablero"
    assert body["user"]["correo"] == "admin@logicorp.bo"
    assert body["user"]["rol"] == RolUsuario.ADMIN
    assert body["user"]["id_cliente"] is None

    res_bad = api_client.post(
        "/api/auth/login/",
        {"correo": "admin@logicorp.bo", "password": "clave-incorrecta"},
        format="json",
    )
    assert res_bad.status_code == 401


@pytest.mark.django_db
def test_login_usuario_inactivo_retorna_403(api_client, bd_seeded):
    res = api_client.post(
        "/api/auth/login/",
        {"correo": "operaciones2@logicorp.bo", "password": CLAVE_DEMO_DEFAULT},
        format="json",
    )
    assert res.status_code == 403
    assert "detail" in res.json()


@pytest.mark.django_db
def test_register_cliente_201_y_409_duplicado(api_client, bd_seeded):
    payload = {
        "razon_social": "Importadora Altiplano S.A.",
        "nit_rut": "9988776655",
        "telefono": "+591 70001122",
        "direccion": "Av. Arce #1200, La Paz",
        "nombre": "Lucía Quispe",
        "correo": "contacto@altiplano.bo",
        "password": "secreto123",
    }
    res = api_client.post("/api/auth/register/", payload, format="json")
    assert res.status_code == 201
    body = res.json()
    assert "access" in body and "refresh" in body
    assert body["redirect_to"] == "/cliente"
    assert body["user"]["rol"] == RolUsuario.CLIENTE
    assert body["user"]["id_cliente"] is not None
    assert Cliente.objects.filter(nit_rut="9988776655").exists()
    assert Usuario.objects.filter(correo="contacto@altiplano.bo").exists()

    # Duplicado por correo -> 409
    res_dup_correo = api_client.post(
        "/api/auth/register/",
        {**payload, "nit_rut": "1122334455"},
        format="json",
    )
    assert res_dup_correo.status_code == 409

    # Duplicado por NIT/RUT -> 409
    res_dup_nit = api_client.post(
        "/api/auth/register/",
        {**payload, "correo": "otro@altiplano.bo"},
        format="json",
    )
    assert res_dup_nit.status_code == 409


@pytest.mark.django_db
def test_refresh_me_y_logout(api_client, bd_seeded):
    login = api_client.post(
        "/api/auth/login/",
        {"correo": "logistica@andinaimport.bo", "password": CLAVE_DEMO_DEFAULT},
        format="json",
    )
    assert login.status_code == 200
    tokens = login.json()

    # /api/auth/me/ sin token -> 401
    assert api_client.get("/api/auth/me/").status_code == 401

    # /api/auth/me/ autenticado -> 200
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    me = api_client.get("/api/auth/me/")
    assert me.status_code == 200
    assert me.json()["correo"] == "logistica@andinaimport.bo"
    assert me.json()["rol"] == RolUsuario.CLIENTE
    assert me.json()["id_cliente"] is not None

    # /api/auth/refresh/ -> 200
    ref = api_client.post(
        "/api/auth/refresh/",
        {"refresh": tokens["refresh"]},
        format="json",
    )
    assert ref.status_code == 200
    assert "access" in ref.json() and "refresh" in ref.json()

    # /api/auth/refresh/ inválido -> 401
    ref_bad = api_client.post(
        "/api/auth/refresh/",
        {"refresh": "token.invalido.aqui"},
        format="json",
    )
    assert ref_bad.status_code == 401

    # /api/auth/logout/ -> 200
    out = api_client.post(
        "/api/auth/logout/",
        {"refresh": tokens["refresh"]},
        format="json",
    )
    assert out.status_code == 200
    assert out.json() == {"ok": True}
