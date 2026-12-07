"""Catálogo de conductores: lectura desde v_conductores_disponibilidad y CRUD con bloqueo En Ruta."""

from django.db.models import Q
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from api.core.exceptions import ReglaNegocio
from api.core.permisos import ADMIN, OPERADOR_INTERNO, con_roles
from logicorp.models import Conductor, EstadoViaje, TipoVinculacion, Viaje, VistaConductoresDisponibilidad


def serializar_conductor(c: VistaConductoresDisponibilidad) -> dict:
    return {
        "id_conductor": c.id_conductor,
        "nombre_completo": c.nombre_completo,
        "licencia": c.licencia,
        "telefono": c.telefono,
        "tipo_vinculacion": c.tipo_vinculacion,
        "en_ruta": bool(c.en_ruta),
        "en_programado": bool(c.en_programado),
        "disponible": bool(c.disponible),
    }


def _obtener_conductor_vista(pk: int) -> VistaConductoresDisponibilidad:
    try:
        return VistaConductoresDisponibilidad.objects.get(pk=pk)
    except VistaConductoresDisponibilidad.DoesNotExist:
        raise NotFound("Conductor no encontrado.")


def _obtener_conductor(pk: int) -> Conductor:
    try:
        return Conductor.objects.get(pk=pk)
    except Conductor.DoesNotExist:
        raise NotFound("Conductor no encontrado.")


class ConductorEntradaSerializer(serializers.Serializer):
    nombre_completo = serializers.CharField(max_length=150)
    licencia = serializers.CharField(max_length=60)
    telefono = serializers.CharField(max_length=30)
    tipo_vinculacion = serializers.ChoiceField(choices=TipoVinculacion.choices, required=False)

    def validate_nombre_completo(self, value: str) -> str:
        return value.strip()

    def validate_licencia(self, value: str) -> str:
        return value.strip()

    def validate_telefono(self, value: str) -> str:
        return value.strip()


class ConductorListaView(APIView):
    """GET/POST /api/conductores/ — admin y operador_interno."""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]

    def get(self, request):
        consulta = VistaConductoresDisponibilidad.objects.order_by("nombre_completo")

        disponible = (request.query_params.get("disponible") or "").strip().lower()
        if disponible in {"true", "1", "si"}:
            consulta = consulta.filter(disponible=True)
        elif disponible in {"false", "0", "no"}:
            consulta = consulta.filter(disponible=False)

        tipo_vinculacion = (request.query_params.get("tipo_vinculacion") or "").strip()
        if tipo_vinculacion:
            consulta = consulta.filter(tipo_vinculacion=tipo_vinculacion)

        q = (request.query_params.get("q") or "").strip()
        if q:
            consulta = consulta.filter(Q(nombre_completo__icontains=q) | Q(licencia__icontains=q))

        return Response([serializar_conductor(c) for c in consulta])

    def post(self, request):
        entrada = ConductorEntradaSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        conductor = Conductor.objects.create(
            nombre_completo=datos["nombre_completo"],
            licencia=datos["licencia"],
            telefono=datos["telefono"],
            tipo_vinculacion=datos.get("tipo_vinculacion", TipoVinculacion.PROPIO),
        )
        return Response(
            serializar_conductor(_obtener_conductor_vista(conductor.id_conductor)),
            status=status.HTTP_201_CREATED,
        )


class ConductorDetalleView(APIView):
    """GET/PATCH /api/conductores/<id>/ (admin y operador_interno); DELETE solo admin."""

    def get_permissions(self):
        if self.request.method == "DELETE":
            return [con_roles(ADMIN)()]
        return [con_roles(ADMIN, OPERADOR_INTERNO)()]

    def get(self, request, pk):
        return Response(serializar_conductor(_obtener_conductor_vista(pk)))

    def patch(self, request, pk):
        conductor = _obtener_conductor(pk)
        entrada = ConductorEntradaSerializer(data=request.data, partial=True)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        campos_actualizados = []
        for campo in ("nombre_completo", "licencia", "telefono", "tipo_vinculacion"):
            if campo in datos:
                setattr(conductor, campo, datos[campo])
                campos_actualizados.append(campo)

        if campos_actualizados:
            conductor.save(update_fields=campos_actualizados)
        return Response(serializar_conductor(_obtener_conductor_vista(conductor.id_conductor)))

    def delete(self, request, pk):
        conductor = _obtener_conductor(pk)
        if Viaje.objects.filter(conductor=conductor, estado=EstadoViaje.EN_RUTA).exists():
            raise ReglaNegocio(
                f"No se puede modificar ni eliminar al conductor {conductor.nombre_completo} mientras conduce un viaje En Ruta."
            )
        conductor.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
