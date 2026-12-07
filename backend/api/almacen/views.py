"""Vistas de almacén CFS: bahías, colas, check-in, cuarentena y check-out POD."""

from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import BasePermission, SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView

from api.almacen.serializers import (
    BahiaCrearEditarSerializer,
    CheckInSerializer,
    CheckOutSerializer,
    ResolverCuarentenaSerializer,
    serializar_bahia,
    serializar_cola_item,
    serializar_envio_resumen,
    serializar_factura_resumen,
    serializar_movimiento,
)
from api.core.auditoria import registrar_motivo
from api.core.exceptions import Conflicto
from api.core.permisos import ADMIN, GERENTE, OPERADOR_ALMACEN, con_roles
from logicorp.models import (
    Alerta,
    BahiaTransito,
    Envio,
    EstadoBahia,
    EstadoEnvio,
    HitoSeguimiento,
    ModuloHito,
    MovimientoAlmacen,
    OrigenHito,
    RolUsuario,
    TipoAlerta,
    TipoMovimientoAlmacen,
    VistaAlmacenBahias,
    VistaAlmacenColas,
    VistaEnviosResumen,
    VistaFacturasResumen,
)


class LecturaGerenteOEscrituraAlmacen(BasePermission):
    """GET: admin, operador_almacen, gerente; POST/PATCH/DELETE: admin, operador_almacen."""

    def has_permission(self, request, view) -> bool:
        user = getattr(request, "user", None)
        if not user or not getattr(user, "is_authenticated", False):
            return False
        rol = getattr(user, "rol", None)
        if request.method in SAFE_METHODS:
            return rol in {RolUsuario.ADMIN, RolUsuario.OPERADOR_ALMACEN, RolUsuario.GERENTE}
        return rol in {RolUsuario.ADMIN, RolUsuario.OPERADOR_ALMACEN}


def _bahia_activa_de_envio(envio_id: int) -> BahiaTransito | None:
    """Busca la bahía actualmente ocupada o en cuarentena asociada al último check-in del envío."""
    mov = (
        MovimientoAlmacen.objects.select_related("bahia")
        .filter(
            envio_id=envio_id,
            tipo_movimiento__in=[
                TipoMovimientoAlmacen.CHECK_IN_ORIGEN,
                TipoMovimientoAlmacen.CHECK_IN_DESTINO,
            ],
            bahia__isnull=False,
        )
        .exclude(bahia__estado=EstadoBahia.LIBRE)
        .order_by("-fecha_hora", "-id_movimiento")
        .first()
    )
    return mov.bahia if mov else None


class BahiaListaView(APIView):
    """GET/POST /api/almacen/bahias/"""

    permission_classes = [LecturaGerenteOEscrituraAlmacen]

    def get(self, request):
        qs = VistaAlmacenBahias.objects.all().order_by("recinto_cfs", "codigo_bahia")
        recinto = request.query_params.get("recinto")
        if recinto:
            qs = qs.filter(recinto_cfs__icontains=recinto.strip())
        return Response([serializar_bahia(b) for b in qs])

    def post(self, request):
        ser = BahiaCrearEditarSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        bahia = BahiaTransito.objects.create(**ser.validated_data)
        vista = VistaAlmacenBahias.objects.get(pk=bahia.id_bahia)
        return Response(serializar_bahia(vista), status=status.HTTP_201_CREATED)


class BahiaDetalleView(APIView):
    """PATCH/DELETE /api/almacen/bahias/<int:pk>/ y PATCH /api/almacen/bahias/<int:pk>/editar/"""

    permission_classes = [con_roles(ADMIN, OPERADOR_ALMACEN)]

    def patch(self, request, pk):
        ser = BahiaCrearEditarSerializer(data=request.data, partial=True)
        ser.is_valid(raise_exception=True)

        with transaction.atomic():
            bahia = BahiaTransito.objects.select_for_update().get(pk=pk)
            if bahia.estado != EstadoBahia.LIBRE:
                raise Conflicto(
                    f"Solo se puede editar una bahía en estado Libre (actual: {bahia.estado})."
                )
            for campo, valor in ser.validated_data.items():
                setattr(bahia, campo, valor)
            if ser.validated_data:
                bahia.save(update_fields=list(ser.validated_data.keys()))

        vista = VistaAlmacenBahias.objects.get(pk=pk)
        return Response(serializar_bahia(vista))

    def delete(self, request, pk):
        with transaction.atomic():
            bahia = BahiaTransito.objects.select_for_update().get(pk=pk)
            if bahia.estado != EstadoBahia.LIBRE:
                raise Conflicto(
                    f"Solo se puede eliminar una bahía en estado Libre (actual: {bahia.estado})."
                )
            bahia.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AlmacenColasView(APIView):
    """GET /api/almacen/colas/"""

    permission_classes = [con_roles(ADMIN, OPERADOR_ALMACEN, GERENTE)]

    def get(self, request):
        recepcion_origen = []
        arribos_destino = []
        for item in VistaAlmacenColas.objects.all().order_by("id_envio"):
            serializado = serializar_cola_item(item)
            if item.etapa_cola == "origen":
                recepcion_origen.append(serializado)
            else:
                arribos_destino.append(serializado)
        return Response(
            {
                "recepcion_origen": recepcion_origen,
                "arribos_destino": arribos_destino,
            }
        )


class CheckInView(APIView):
    """POST /api/almacen/check-in/"""

    permission_classes = [con_roles(ADMIN, OPERADOR_ALMACEN)]

    def post(self, request):
        ser = CheckInSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        datos = ser.validated_data

        with transaction.atomic():
            movimiento = MovimientoAlmacen.objects.create(
                envio=datos["envio"],
                bahia=datos["bahia"],
                registrado_por=request.user,
                tipo_movimiento=datos["tipo_movimiento"],
                peso_bascula_kg=datos["peso_bascula_kg"],
                bultos_recibidos=datos["bultos_recibidos"],
                precinto_intacto=datos["precinto_intacto"],
                observaciones=datos.get("observaciones") or None,
            )

        bahia_vista = VistaAlmacenBahias.objects.get(pk=movimiento.bahia_id)
        envio_vista = VistaEnviosResumen.objects.get(pk=movimiento.envio_id)
        return Response(
            {
                "bahia": serializar_bahia(bahia_vista),
                "envio": serializar_envio_resumen(envio_vista),
                "cuarentena": bahia_vista.estado == EstadoBahia.CUARENTENA,
                "movimiento": serializar_movimiento(movimiento),
            },
            status=status.HTTP_200_OK,
        )


class ResolverCuarentenaView(APIView):
    """POST /api/almacen/cuarentena/<int:envio_id>/resolver/"""

    permission_classes = [con_roles(ADMIN, OPERADOR_ALMACEN)]

    def post(self, request, envio_id):
        ser = ResolverCuarentenaSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        resolucion = ser.validated_data["resolucion"]
        motivo = ser.validated_data["motivo"].strip()

        bahia_id = None
        with transaction.atomic():
            registrar_motivo(motivo)
            envio = Envio.objects.select_for_update().get(pk=envio_id)
            if envio.estado != EstadoEnvio.CUARENTENA:
                raise Conflicto(
                    f"El envío no se encuentra en Cuarentena (estado actual: {envio.estado})."
                )

            bahia = _bahia_activa_de_envio(envio_id)
            if bahia is not None:
                bahia = BahiaTransito.objects.select_for_update().get(pk=bahia.id_bahia)
                bahia_id = bahia.id_bahia

            if resolucion == "liberar":
                envio.estado = EstadoEnvio.EN_ALMACEN
                envio.save(update_fields=["estado"])
                if bahia is not None:
                    bahia.estado = EstadoBahia.OCUPADA
                    bahia.save(update_fields=["estado"])
                descripcion_hito = f"Cuarentena liberada a EnAlmacen: {motivo}"
            else:
                envio.estado = EstadoEnvio.CANCELADO
                envio.viaje = None
                envio.save(update_fields=["estado", "viaje"])
                if bahia is not None:
                    bahia.estado = EstadoBahia.LIBRE
                    bahia.save(update_fields=["estado"])
                descripcion_hito = f"Envío cancelado desde Cuarentena y bahía liberada: {motivo}"

            ahora = timezone.now()
            alertas = Alerta.objects.select_for_update().filter(
                envio=envio,
                tipo_alerta=TipoAlerta.CUARENTENA_ALMACEN,
                resuelta=False,
            )
            for alerta in alertas:
                alerta.resuelta = True
                alerta.motivo_resolucion = motivo
                alerta.resuelta_por = request.user
                alerta.resuelta_en = ahora
                alerta.save(
                    update_fields=["resuelta", "motivo_resolucion", "resuelta_por", "resuelta_en"]
                )

            HitoSeguimiento.objects.create(
                envio=envio,
                usuario=request.user,
                modulo=ModuloHito.ALMACEN,
                origen_hito=OrigenHito.MANUAL,
                descripcion=descripcion_hito,
                visible_cliente=True,
                fecha_hora=ahora,
            )

        envio_vista = VistaEnviosResumen.objects.get(pk=envio_id)
        bahia_vista = VistaAlmacenBahias.objects.get(pk=bahia_id) if bahia_id else None
        return Response(
            {
                "envio": serializar_envio_resumen(envio_vista),
                "bahia": serializar_bahia(bahia_vista) if bahia_vista else None,
                "resolucion": resolucion,
            }
        )


class CheckOutView(APIView):
    """POST /api/almacen/check-out/ (multipart/form-data)"""

    permission_classes = [con_roles(ADMIN, OPERADOR_ALMACEN)]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        ser = CheckOutSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        datos = ser.validated_data
        envio = datos["envio"]
        bahia = datos.get("bahia")

        with transaction.atomic():
            if bahia is None:
                bahia = _bahia_activa_de_envio(envio.id_envio)

            MovimientoAlmacen.objects.create(
                envio=envio,
                bahia=bahia,
                registrado_por=request.user,
                tipo_movimiento=TipoMovimientoAlmacen.CHECK_OUT_POD,
                receptor_entrega=datos["receptor_entrega"],
                ruta_comprobante_entrega=datos["comprobante_entrega"],
                observaciones=datos.get("observaciones") or None,
            )

        envio_vista = VistaEnviosResumen.objects.get(pk=envio.id_envio)
        bahia_vista = VistaAlmacenBahias.objects.get(pk=bahia.id_bahia) if bahia else None
        factura_vista = VistaFacturasResumen.objects.filter(id_envio=envio.id_envio).first()

        return Response(
            {
                "envio": serializar_envio_resumen(envio_vista),
                "bahia": serializar_bahia(bahia_vista) if bahia_vista else None,
                "factura": serializar_factura_resumen(factura_vista),
            },
            status=status.HTTP_200_OK,
        )
