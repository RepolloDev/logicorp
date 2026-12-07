"""Vistas CRUD y ciclo de vida de viajes (`/api/viajes/`)."""

from django.db import transaction
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from api.auth.permissions import LecturaGerenteOEscrituraOperador
from api.core.auditoria import registrar_motivo
from api.core.entradas import MotivoSerializer
from api.core.exceptions import Conflicto, ReglaNegocio
from api.core.permisos import ADMIN, OPERADOR_INTERNO, con_roles
from api.viajes.serializers import ViajeCrearSerializer, ViajeEditarSerializer
from api.viajes.services import obtener_viaje_resumen, resumenes
from logicorp.models import Envio, EstadoViaje, Viaje, VistaViajesResumen


def _asignar_envios(viaje: Viaje, envio_ids: list[int], *, reemplazar: bool = False) -> None:
    """Sincroniza `envio.viaje` uno por uno para que los triggers validen ruta, FCL/LCL y capacidad."""
    if reemplazar:
        Envio.objects.filter(viaje=viaje).exclude(id_envio__in=envio_ids).update(viaje=None)

    if not envio_ids:
        return

    envios_map = {
        e.id_envio: e
        for e in Envio.objects.select_for_update().filter(id_envio__in=envio_ids)
    }
    faltantes = [eid for eid in envio_ids if eid not in envios_map]
    if faltantes:
        raise ReglaNegocio(f"No existen los envíos indicados: {faltantes}.")

    for eid in envio_ids:
        envio = envios_map[eid]
        if envio.viaje_id != viaje.id_viaje:
            envio.viaje = viaje
            envio.save(update_fields=["viaje"])


class ViajeListaView(APIView):
    """GET/POST /api/viajes/"""

    permission_classes = [LecturaGerenteOEscrituraOperador]

    def get(self, request):
        qs = VistaViajesResumen.objects.all().order_by("-fecha_salida", "-id_viaje")
        estado = request.query_params.get("estado")
        if estado:
            qs = qs.filter(estado=estado)
        id_ruta = request.query_params.get("id_ruta")
        if id_ruta:
            qs = qs.filter(id_ruta=id_ruta)
        modalidad = request.query_params.get("modalidad")
        if modalidad:
            qs = qs.filter(modalidad=modalidad)
        return Response(resumenes(qs))

    def post(self, request):
        ser = ViajeCrearSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        datos = ser.validated_data
        envio_ids = datos.pop("envio_ids", [])

        with transaction.atomic():
            viaje = Viaje.objects.create(**datos)
            viaje.refresh_from_db()
            _asignar_envios(viaje, envio_ids, reemplazar=False)

        return Response(obtener_viaje_resumen(viaje.id_viaje), status=status.HTTP_201_CREATED)


class ViajeDetalleView(APIView):
    """GET/PATCH /api/viajes/<int:pk>/"""

    permission_classes = [LecturaGerenteOEscrituraOperador]

    def get(self, request, pk):
        return Response(obtener_viaje_resumen(pk))

    def patch(self, request, pk):
        ser = ViajeEditarSerializer(data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        datos = dict(ser.validated_data)
        tiene_envio_ids = "envio_ids" in datos
        envio_ids = datos.pop("envio_ids", None)

        with transaction.atomic():
            viaje = Viaje.objects.select_for_update().get(pk=pk)
            if viaje.estado != EstadoViaje.PROGRAMADO:
                raise Conflicto(
                    f"Solo se pueden editar viajes en estado Programado (actual: {viaje.estado})."
                )

            if datos:
                for campo, valor in datos.items():
                    setattr(viaje, campo, valor)
                viaje.save(update_fields=list(datos.keys()))

            if tiene_envio_ids:
                _asignar_envios(viaje, envio_ids or [], reemplazar=True)

        return Response(obtener_viaje_resumen(pk))


class ViajeIniciarView(APIView):
    """POST /api/viajes/<int:pk>/iniciar/ — Programado -> En Ruta."""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]

    def post(self, request, pk):
        with transaction.atomic():
            viaje = Viaje.objects.select_for_update().get(pk=pk)
            if viaje.estado != EstadoViaje.PROGRAMADO:
                raise Conflicto(
                    f"Solo se puede iniciar un viaje en estado Programado (actual: {viaje.estado})."
                )
            viaje.estado = EstadoViaje.EN_RUTA
            viaje.save(update_fields=["estado"])

        return Response(obtener_viaje_resumen(pk))


class ViajeFinalizarView(APIView):
    """POST /api/viajes/<int:pk>/finalizar/ — En Ruta -> Finalizado."""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]

    def post(self, request, pk):
        with transaction.atomic():
            viaje = Viaje.objects.select_for_update().get(pk=pk)
            if viaje.estado != EstadoViaje.EN_RUTA:
                raise Conflicto(
                    f"Solo se puede finalizar un viaje en estado En Ruta (actual: {viaje.estado})."
                )
            viaje.estado = EstadoViaje.FINALIZADO
            viaje.save(update_fields=["estado"])

        return Response(obtener_viaje_resumen(pk))


class ViajeCancelarView(APIView):
    """POST /api/viajes/<int:pk>/cancelar/ — Programado -> Cancelado con motivo."""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]

    def post(self, request, pk):
        ser = MotivoSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        motivo = ser.validated_data["motivo"].strip()

        with transaction.atomic():
            registrar_motivo(motivo)
            viaje = Viaje.objects.select_for_update().get(pk=pk)
            if viaje.estado != EstadoViaje.PROGRAMADO:
                raise Conflicto(
                    f"Solo se puede cancelar un viaje en estado Programado (actual: {viaje.estado})."
                )
            viaje.estado = EstadoViaje.CANCELADO
            viaje.motivo_cancelacion = motivo
            viaje.save(update_fields=["estado", "motivo_cancelacion"])

        return Response(obtener_viaje_resumen(pk))
