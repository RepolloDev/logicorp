"""Catálogo de camiones: CRUD con bloqueo automático en BD cuando está En Ruta."""

from decimal import Decimal

from django.db.models import Q
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from api.core.exceptions import ReglaNegocio
from api.core.permisos import ADMIN, OPERADOR_INTERNO, con_roles
from api.core.serializers import num
from logicorp.models import Camion, EstadoCamion


def serializar_camion(c: Camion) -> dict:
    return {
        "id_camion": c.id_camion,
        "placa": c.placa,
        "tipo_unidad": c.tipo_unidad,
        "capacidad_kg": num(c.capacidad_kg, 0),
        "estado": c.estado,
    }


def _obtener_camion(pk: int) -> Camion:
    try:
        return Camion.objects.get(pk=pk)
    except Camion.DoesNotExist:
        raise NotFound("Camión no encontrado.")


class CamionEntradaSerializer(serializers.Serializer):
    placa = serializers.CharField(max_length=20)
    tipo_unidad = serializers.CharField(max_length=120)
    capacidad_kg = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.01"),
    )
    estado = serializers.ChoiceField(choices=EstadoCamion.choices, required=False)

    def validate_placa(self, value: str) -> str:
        return value.strip().upper()

    def validate_tipo_unidad(self, value: str) -> str:
        return value.strip()


class CamionListaView(APIView):
    """GET/POST /api/camiones/ — admin y operador_interno."""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]

    def get(self, request):
        consulta = Camion.objects.order_by("placa")
        estado = (request.query_params.get("estado") or "").strip()
        if estado:
            consulta = consulta.filter(estado=estado)
        q = (request.query_params.get("q") or "").strip()
        if q:
            consulta = consulta.filter(Q(placa__icontains=q) | Q(tipo_unidad__icontains=q))
        return Response([serializar_camion(c) for c in consulta])

    def post(self, request):
        entrada = CamionEntradaSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        camion = Camion.objects.create(
            placa=datos["placa"],
            tipo_unidad=datos["tipo_unidad"],
            capacidad_kg=datos["capacidad_kg"],
            estado=datos.get("estado", EstadoCamion.DISPONIBLE),
        )
        return Response(serializar_camion(camion), status=status.HTTP_201_CREATED)


class CamionDetalleView(APIView):
    """GET/PATCH /api/camiones/<id>/ (admin y operador_interno); DELETE solo admin."""

    def get_permissions(self):
        if self.request.method == "DELETE":
            return [con_roles(ADMIN)()]
        return [con_roles(ADMIN, OPERADOR_INTERNO)()]

    def get(self, request, pk):
        return Response(serializar_camion(_obtener_camion(pk)))

    def patch(self, request, pk):
        camion = _obtener_camion(pk)
        if camion.estado == EstadoCamion.EN_RUTA:
            raise ReglaNegocio(
                f"No se puede modificar ni eliminar el camión {camion.placa} mientras está En Ruta."
            )
        entrada = CamionEntradaSerializer(data=request.data, partial=True)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        campos_actualizados = []
        for campo in ("placa", "tipo_unidad", "capacidad_kg", "estado"):
            if campo in datos:
                setattr(camion, campo, datos[campo])
                campos_actualizados.append(campo)

        if campos_actualizados:
            camion.save(update_fields=campos_actualizados)
        return Response(serializar_camion(camion))

    def delete(self, request, pk):
        camion = _obtener_camion(pk)
        if camion.estado == EstadoCamion.EN_RUTA:
            raise ReglaNegocio(
                f"No se puede modificar ni eliminar el camión {camion.placa} mientras está En Ruta."
            )
        camion.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
