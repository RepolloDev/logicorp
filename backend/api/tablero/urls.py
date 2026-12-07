from django.urls import path

from api.tablero.views import ResolverAlertaView, TableroView

urlpatterns = [
    path("tablero/", TableroView.as_view(), name="tablero"),
    path("alertas/<int:pk>/resolver/", ResolverAlertaView.as_view(), name="alerta-resolver"),
]
