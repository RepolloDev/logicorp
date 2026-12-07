from django.http import JsonResponse
from django.urls import include, path

from api.core.archivos import DescargarArchivoView


def _health(_request):
    return JsonResponse({"status": "ok", "service": "logicorp-api"})


urlpatterns = [
    path("health/", _health, name="health"),
    path("auth/", include("api.auth.urls")),
    path("", include("api.tablero.urls")),
    path("", include("api.catalogos.urls")),
    path("", include("api.solicitudes.urls")),
    path("", include("api.envios.urls")),
    path("", include("api.viajes.urls")),
    path("", include("api.almacen.urls")),
    path("", include("api.gps.urls")),
    path("cliente/", include("api.cliente.urls")),
    path("archivos/descargar/", DescargarArchivoView.as_view(), name="archivos-descargar"),
]
