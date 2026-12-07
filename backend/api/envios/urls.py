from django.urls import path

from api.envios.views import (
    DocumentoDetalleView,
    EnvioAduanaView,
    EnvioCancelarView,
    EnvioDetalleView,
    EnvioDocumentoCrearView,
    EnvioGastoCrearView,
    EnvioHitoCrearView,
    EnvioListaCrearView,
    EnvioPausarView,
    EnvioReanudarView,
    FacturaEstadoView,
    GastoDetalleView,
)

urlpatterns = [
    path("envios/", EnvioListaCrearView.as_view(), name="envios"),
    path("envios/<int:pk>/pausar/", EnvioPausarView.as_view(), name="envio-pausar"),
    path("envios/<int:pk>/reanudar/", EnvioReanudarView.as_view(), name="envio-reanudar"),
    path("envios/<int:pk>/cancelar/", EnvioCancelarView.as_view(), name="envio-cancelar"),
    path("envios/<int:pk>/hitos/", EnvioHitoCrearView.as_view(), name="envio-hitos"),
    path("envios/<int:pk>/aduana/", EnvioAduanaView.as_view(), name="envio-aduana"),
    path(
        "envios/<int:pk>/documentos/",
        EnvioDocumentoCrearView.as_view(),
        name="envio-documentos",
    ),
    path("envios/<int:pk>/gastos/", EnvioGastoCrearView.as_view(), name="envio-gastos"),
    path("envios/<str:id_o_codigo>/", EnvioDetalleView.as_view(), name="envio-detalle"),
    path("documentos/<int:pk>/", DocumentoDetalleView.as_view(), name="documento-detalle"),
    path("gastos/<int:pk>/", GastoDetalleView.as_view(), name="gasto-detalle"),
    path(
        "facturas/<int:envio_id>/estado/",
        FacturaEstadoView.as_view(),
        name="factura-estado",
    ),
]
