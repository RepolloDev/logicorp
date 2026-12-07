from django.urls import path

from api.solicitudes.views import (
    SolicitudConsolidarView,
    SolicitudCrearAliasView,
    SolicitudDetalleView,
    SolicitudListaCrearView,
    SolicitudRechazarView,
)

urlpatterns = [
    path("solicitudes/", SolicitudListaCrearView.as_view(), name="solicitudes"),
    path("solicitudes/crear/", SolicitudCrearAliasView.as_view(), name="solicitudes-crear"),
    path("solicitudes/<int:pk>/", SolicitudDetalleView.as_view(), name="solicitud-detalle"),
    path(
        "solicitudes/<int:pk>/consolidar/",
        SolicitudConsolidarView.as_view(),
        name="solicitud-consolidar",
    ),
    path(
        "solicitudes/<int:pk>/rechazar/",
        SolicitudRechazarView.as_view(),
        name="solicitud-rechazar",
    ),
]
