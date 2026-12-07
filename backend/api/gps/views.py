"""Vistas de telemetría GPS (`/api/gps/viajes-activos/` y `/api/gps/telemetria/`)."""

from collections import defaultdict
from datetime import timedelta
from decimal import Decimal
import hmac

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import status
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from api.auth.jwt import LogicorpJWTAuthentication
from api.core.exceptions import Conflicto
from api.gps.serializers import (
    TelemetriaSerializer,
    serializar_alerta_gps,
    serializar_envio_resumen,
    serializar_punto_gps,
    serializar_ruta_detalle,
)
from api.viajes.serializers import serializar_viaje_resumen
from api.viajes.services import obtener_viaje_resumen
from logicorp.models import (
    Alerta,
    CanalAduana,
    EstadoTramiteAduana,
    EstadoViaje,
    PuntoGps,
    RolUsuario,
    TramiteAduanero,
    VistaEnviosResumen,
    VistaRutasDetalle,
    VistaViajesResumen,
)


class _ClienteGpsApiKey:
    """Principal liviano cuando la petición se autentica mediante `X-GPS-API-Key`."""

    is_authenticated = True
    is_gps_api_key = True
    rol = None


class GpsApiKeyAuthentication(BaseAuthentication):
    """Permite autenticar dispositivos GPS con `X-GPS-API-Key` contra `settings.GPS_API_KEY`."""

    def authenticate(self, request):
        api_key = request.headers.get("X-GPS-API-Key")
        if api_key is None:
            return None

        esperada = getattr(settings, "GPS_API_KEY", "") or ""
        if not esperada or not hmac.compare_digest(api_key, esperada):
            raise AuthenticationFailed("Clave X-GPS-API-Key inválida o no configurada.")
        return (_ClienteGpsApiKey(), "gps_api_key")


class PermisoGps(BasePermission):
    """Autoriza `X-GPS-API-Key` válida o JWT de `admin` / `operador_interno`."""

    def has_permission(self, request, view) -> bool:
        user = getattr(request, "user", None)
        if not user or not getattr(user, "is_authenticated", False):
            return False
        if getattr(user, "is_gps_api_key", False):
            return True
        return getattr(user, "rol", None) in {RolUsuario.ADMIN, RolUsuario.OPERADOR_INTERNO}


def _alertas_abiertas_de_viaje(viaje_id: int, envio_ids: list[int]) -> list[dict]:
    filtro = Q(viaje_id=viaje_id)
    if envio_ids:
        filtro |= Q(envio_id__in=envio_ids)
    alertas = Alerta.objects.filter(filtro, resuelta=False).order_by("-fecha_hora", "-id_alerta")
    return [serializar_alerta_gps(a) for a in alertas]


class ViajesActivosGpsView(APIView):
    """GET /api/gps/viajes-activos/"""

    authentication_classes = [GpsApiKeyAuthentication, LogicorpJWTAuthentication]
    permission_classes = [PermisoGps]

    def get(self, request):
        viajes = list(
            VistaViajesResumen.objects.filter(estado=EstadoViaje.EN_RUTA).order_by("fecha_salida")
        )
        if not viajes:
            return Response([])

        viaje_ids = [v.id_viaje for v in viajes]
        ruta_ids = {v.id_ruta for v in viajes}

        rutas_map = {
            r.id_ruta: r for r in VistaRutasDetalle.objects.filter(id_ruta__in=ruta_ids)
        }

        envios_por_viaje = defaultdict(list)
        envio_ids_por_viaje = defaultdict(list)
        todos_envio_ids = []
        for e in VistaEnviosResumen.objects.filter(id_viaje__in=viaje_ids).order_by("id_envio"):
            envios_por_viaje[e.id_viaje].append(e)
            envio_ids_por_viaje[e.id_viaje].append(e.id_envio)
            todos_envio_ids.append(e.id_envio)

        ultimo_punto_por_viaje = {}
        for p in (
            PuntoGps.objects.select_related("geocerca")
            .filter(viaje_id__in=viaje_ids)
            .order_by("viaje_id", "-marca_tiempo", "-id_punto")
        ):
            if p.viaje_id not in ultimo_punto_por_viaje:
                ultimo_punto_por_viaje[p.viaje_id] = p

        alertas_abiertas = list(
            Alerta.objects.filter(
                Q(viaje_id__in=viaje_ids) | Q(envio_id__in=todos_envio_ids),
                resuelta=False,
            ).order_by("-fecha_hora", "-id_alerta")
        )

        resultado = []
        for v in viajes:
            eids = envio_ids_por_viaje.get(v.id_viaje, [])
            eids_set = set(eids)
            alertas_v = [
                serializar_alerta_gps(a)
                for a in alertas_abiertas
                if a.viaje_id == v.id_viaje or (a.envio_id in eids_set)
            ]
            item = serializar_viaje_resumen(v, eids)
            item["ruta"] = serializar_ruta_detalle(rutas_map.get(v.id_ruta))
            item["envios"] = [serializar_envio_resumen(e) for e in envios_por_viaje.get(v.id_viaje, [])]
            item["ultimo_punto"] = serializar_punto_gps(ultimo_punto_por_viaje.get(v.id_viaje))
            item["alertas_activas"] = alertas_v
            resultado.append(item)

        return Response(resultado)


class TelemetriaGpsView(APIView):
    """POST /api/gps/telemetria/"""

    authentication_classes = [GpsApiKeyAuthentication, LogicorpJWTAuthentication]
    permission_classes = [PermisoGps]

    def post(self, request):
        ser = TelemetriaSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        datos = ser.validated_data
        viaje = datos["viaje"]

        if viaje.estado != EstadoViaje.EN_RUTA:
            raise Conflicto(
                f"Solo se puede registrar telemetría en viajes En Ruta (actual: {viaje.estado})."
            )

        lat = datos["latitud"]
        lng = datos["longitud"]
        vel = datos["velocidad_kmh"]
        duracion_detencion_min = datos.get("duracion_detencion_min") or 0
        simular_bloqueo_vial = bool(datos.get("simular_bloqueo_vial"))
        simular_demora_aduana = bool(datos.get("simular_demora_aduana"))
        canal_simulado = datos.get("canal_aduana_simulado") or None

        if simular_bloqueo_vial:
            lat = max(Decimal("-90"), min(Decimal("90"), lat + Decimal("0.200000")))

        with transaction.atomic():
            ahora = timezone.now()
            marca_actual = ahora

            if duracion_detencion_min >= 30 and vel == 0:
                ultimo_movimiento = (
                    PuntoGps.objects.filter(viaje=viaje, velocidad_kmh__gt=0)
                    .order_by("-marca_tiempo", "-id_punto")
                    .values_list("marca_tiempo", flat=True)
                    .first()
                )
                delta = timedelta(minutes=duracion_detencion_min)
                if ultimo_movimiento is None or ultimo_movimiento < ahora - delta:
                    marca_previa = ahora - delta
                    marca_actual = ahora
                else:
                    marca_previa = ultimo_movimiento + timedelta(seconds=1)
                    marca_actual = marca_previa + delta

                PuntoGps.objects.create(
                    viaje=viaje,
                    latitud=lat,
                    longitud=lng,
                    velocidad_kmh=Decimal("0.00"),
                    marca_tiempo=marca_previa,
                )

            punto = PuntoGps.objects.create(
                viaje=viaje,
                latitud=lat,
                longitud=lng,
                velocidad_kmh=vel,
                marca_tiempo=marca_actual,
            )

            if simular_demora_aduana or canal_simulado:
                tramites = list(
                    TramiteAduanero.objects.select_for_update().filter(envio__viaje=viaje)
                )
                canal_objetivo = canal_simulado or (
                    CanalAduana.ROJO if simular_demora_aduana else None
                )
                for tramite in tramites:
                    campos = []
                    if canal_objetivo and tramite.canal != canal_objetivo:
                        tramite.canal = canal_objetivo
                        campos.append("canal")
                    if (
                        simular_demora_aduana
                        and tramite.estado != EstadoTramiteAduana.LIBERADO
                        and tramite.estado != EstadoTramiteAduana.OBSERVADO
                    ):
                        tramite.estado = EstadoTramiteAduana.OBSERVADO
                        campos.append("estado")
                    if campos:
                        tramite.save(update_fields=campos)

        punto_refrescado = PuntoGps.objects.select_related("geocerca").get(pk=punto.id_punto)
        viaje_resumen = obtener_viaje_resumen(viaje.id_viaje)
        envios_qs = list(
            VistaEnviosResumen.objects.filter(id_viaje=viaje.id_viaje).order_by("id_envio")
        )
        envio_ids = [e.id_envio for e in envios_qs]

        return Response(
            {
                "punto": serializar_punto_gps(punto_refrescado),
                "viaje": viaje_resumen,
                "envios": [serializar_envio_resumen(e) for e in envios_qs],
                "alertas_activas": _alertas_abiertas_de_viaje(viaje.id_viaje, envio_ids),
            },
            status=status.HTTP_201_CREATED,
        )
