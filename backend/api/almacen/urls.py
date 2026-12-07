from django.urls import path

from api.almacen.views import (
    AlmacenColasView,
    BahiaDetalleView,
    BahiaListaView,
    CheckInView,
    CheckOutView,
    ResolverCuarentenaView,
)

urlpatterns = [
    path("almacen/bahias/", BahiaListaView.as_view(), name="almacen-bahias"),
    path("almacen/bahias/<int:pk>/", BahiaDetalleView.as_view(), name="almacen-bahia-detalle"),
    path(
        "almacen/bahias/<int:pk>/editar/",
        BahiaDetalleView.as_view(),
        name="almacen-bahia-editar",
    ),
    path("almacen/colas/", AlmacenColasView.as_view(), name="almacen-colas"),
    path("almacen/check-in/", CheckInView.as_view(), name="almacen-check-in"),
    path(
        "almacen/cuarentena/<int:envio_id>/resolver/",
        ResolverCuarentenaView.as_view(),
        name="almacen-cuarentena-resolver",
    ),
    path("almacen/check-out/", CheckOutView.as_view(), name="almacen-check-out"),
]
