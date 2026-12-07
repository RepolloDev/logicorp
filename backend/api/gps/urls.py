from django.urls import path

from api.gps.views import TelemetriaGpsView, ViajesActivosGpsView

urlpatterns = [
    path("gps/viajes-activos/", ViajesActivosGpsView.as_view(), name="gps-viajes-activos"),
    path("gps/telemetria/", TelemetriaGpsView.as_view(), name="gps-telemetria"),
]
