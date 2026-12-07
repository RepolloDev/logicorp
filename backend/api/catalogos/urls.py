"""Rutas HTTP del módulo de catálogos (montadas en /api/ sin prefijo /catalogos/)."""

from django.urls import path

from api.catalogos.auditoria import AuditoriaListaView
from api.catalogos.camiones import CamionDetalleView, CamionListaView
from api.catalogos.clientes import (
    ClienteDetalleView,
    ClienteEstadoView,
    ClienteListaView,
)
from api.catalogos.conductores import ConductorDetalleView, ConductorListaView
from api.catalogos.geocercas import GeocercaDetalleView, GeocercaListaView
from api.catalogos.rutas import RutaDetalleView, RutaListaView
from api.catalogos.usuarios import (
    UsuarioDetalleView,
    UsuarioListaView,
    UsuarioResetPasswordView,
)

urlpatterns = [
    path("clientes/", ClienteListaView.as_view(), name="clientes-lista"),
    path("clientes/<int:pk>/", ClienteDetalleView.as_view(), name="clientes-detalle"),
    path("clientes/<int:pk>/estado/", ClienteEstadoView.as_view(), name="clientes-estado"),
    path("camiones/", CamionListaView.as_view(), name="camiones-lista"),
    path("camiones/<int:pk>/", CamionDetalleView.as_view(), name="camiones-detalle"),
    path("conductores/", ConductorListaView.as_view(), name="conductores-lista"),
    path("conductores/<int:pk>/", ConductorDetalleView.as_view(), name="conductores-detalle"),
    path("rutas/", RutaListaView.as_view(), name="rutas-lista"),
    path("rutas/<int:pk>/", RutaDetalleView.as_view(), name="rutas-detalle"),
    path("geocercas/", GeocercaListaView.as_view(), name="geocercas-lista"),
    path("geocercas/<int:pk>/", GeocercaDetalleView.as_view(), name="geocercas-detalle"),
    path("usuarios/", UsuarioListaView.as_view(), name="usuarios-lista"),
    path("usuarios/<int:pk>/", UsuarioDetalleView.as_view(), name="usuarios-detalle"),
    path(
        "usuarios/<int:pk>/reset-password/",
        UsuarioResetPasswordView.as_view(),
        name="usuarios-reset-password",
    ),
    path("auditoria/", AuditoriaListaView.as_view(), name="auditoria-lista"),
]
