from django.urls import path

from api.viajes.views import (
    ViajeCancelarView,
    ViajeDetalleView,
    ViajeFinalizarView,
    ViajeIniciarView,
    ViajeListaView,
)

urlpatterns = [
    path("viajes/", ViajeListaView.as_view(), name="viajes-lista"),
    path("viajes/<int:pk>/", ViajeDetalleView.as_view(), name="viajes-detalle"),
    path("viajes/<int:pk>/iniciar/", ViajeIniciarView.as_view(), name="viajes-iniciar"),
    path("viajes/<int:pk>/finalizar/", ViajeFinalizarView.as_view(), name="viajes-finalizar"),
    path("viajes/<int:pk>/cancelar/", ViajeCancelarView.as_view(), name="viajes-cancelar"),
]
