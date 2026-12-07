from django.urls import path

from api.cliente.views import (
    ClienteEnvioDetalleView,
    ClienteEnvioDocumentoView,
    ClienteEnviosListaView,
    ClienteSolicitudDetalleView,
    ClienteSolicitudesView,
    ClienteTableroView,
    ClienteViajesActivosView,
)

urlpatterns = [
    path("tablero/", ClienteTableroView.as_view(), name="cliente-tablero"),
    path("viajes-activos/", ClienteViajesActivosView.as_view(), name="cliente-viajes-activos"),
    path("solicitudes/", ClienteSolicitudesView.as_view(), name="cliente-solicitudes"),
    path(
        "solicitudes/<int:pk>/",
        ClienteSolicitudDetalleView.as_view(),
        name="cliente-solicitud-detalle",
    ),
    path("envios/", ClienteEnviosListaView.as_view(), name="cliente-envios"),
    path(
        "envios/<int:pk>/documentos/",
        ClienteEnvioDocumentoView.as_view(),
        name="cliente-envio-documentos",
    ),
    path(
        "envios/<str:id_o_codigo>/",
        ClienteEnvioDetalleView.as_view(),
        name="cliente-envio-detalle",
    ),
]
