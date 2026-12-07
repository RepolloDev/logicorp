from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
import pytest
from rest_framework.test import APIClient

from api.auth.jwt import crear_tokens_para_usuario
from logicorp.models import Usuario


@pytest.fixture(scope="session")
def django_db_setup(django_db_setup, django_db_blocker):
    with django_db_blocker.unblock():
        call_command("sync_pgviews", force=True)


@pytest.fixture
def bd_seeded(db):
    call_command("seed", reset=True)
    return True


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def cliente_como(bd_seeded):
    def _factory(correo: str) -> APIClient:
        usuario = Usuario.objects.get(correo=correo)
        tokens = crear_tokens_para_usuario(usuario)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        return client

    return _factory


@pytest.fixture
def pdf_valido():
    def _make(nombre: str = "documento.pdf") -> SimpleUploadedFile:
        return SimpleUploadedFile(
            nombre,
            b"%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n",
            content_type="application/pdf",
        )

    return _make
