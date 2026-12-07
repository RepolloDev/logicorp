"""Catálogo de geocercas: lectura para todos autenticados y escritura exclusiva para admin."""

from decimal import Decimal

from django.db.models import Q
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from api.core.permisos import ADMIN, CLIENTE, PERSONAL_INTERNO, con_roles
from api.core.serializers import num
from logicorp.models import Geocerca, TipoZonaGeocerca

TODOS_AUTENTICADOS = (*PERSONAL_INTERNO, CLIENTE)


def serializar_geocerca(g: Geocerca) -> dict:
    return {
        "id_geocerca": g.id_geocerca,
        "codigo": g.codigo,
        "nombre_zona": g.nombre_zona,
        "tipo_zona": g.tipo_zona,
        "ciudad_pais": g.ciudad_pais,
        "categoria_operativa": g.categoria_operativa,
        "latitud_centro": num(g.latitud_centro),
        "longitud_centro": num(g.longitud_centro),
        "radio_metros": num(g.radio_metros),
    }


def _obtener_geocerca(pk: int) -> Geocerca:
    try:
        return Geocerca.objects.get(pk=pk)
    except Geocerca.DoesNotExist:
        raise NotFound("Geocerca no encontrada.")


class GeocercaEntradaSerializer(serializers.Serializer):
    codigo = serializers.CharField(max_length=30)
    nombre_zona = serializers.CharField(max_length=150)
    tipo_zona = serializers.ChoiceField(choices=TipoZonaGeocerca.choices)
    ciudad_pais = serializers.CharField(max_length=100)
    categoria_operativa = serializers.CharField(
        max_length=120,
        required=False,
        allow_blank=True,
        allow_null=True,
    )
    latitud_centro = serializers.DecimalField(
        max_digits=9,
        decimal_places=6,
        min_value=Decimal("-90"),
        max_value=Decimal("90"),
    )
    longitud_centro = serializers.DecimalField(
        max_digits=9,
        decimal_places=6,
        min_value=Decimal("-180"),
        max_value=Decimal("180"),
    )
    radio_metros = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("50"),
    )

    def validate_codigo(self, value: str) -> str:
        return value.strip().upper()

    def validate_nombre_zona(self, value: str) -> str:
        return value.strip()

    def validate_ciudad_pais(self, value: str) -> str:
        return value.strip()

    def validate_categoria_operativa(self, value: str | None) -> str | None:
        return value.strip() or None if isinstance(value, str) else None


class GeocercaListaView(APIView):
    """GET /api/geocercas/?tipo_zona=&tipo= (todos autenticados); POST solo admin."""

    def get_permissions(self):
        if self.request.method == "POST":
            return [con_roles(ADMIN)()]
        return [con_roles(*TODOS_AUTENTICADOS)()]

    def get(self, request):
        consulta = Geocerca.objects.order_by("codigo")
        tipo_zona = (
            request.query_params.get("tipo_zona")
            or request.query_params.get("tipo")
            or ""
        ).strip()
        if tipo_zona:
            consulta = consulta.filter(tipo_zona=tipo_zona)
        q = (request.query_params.get("q") or "").strip()
        if q:
            consulta = consulta.filter(
                Q(codigo__icontains=q)
                | Q(nombre_zona__icontains=q)
                | Q(ciudad_pais__icontains=q)
            )
        return Response([serializar_geocerca(g) for g in consulta])

    def post(self, request):
        entrada = GeocercaEntradaSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        geocerca = Geocerca.objects.create(
            codigo=datos["codigo"],
            nombre_zona=datos["nombre_zona"],
            tipo_zona=datos["tipo_zona"],
            ciudad_pais=datos["ciudad_pais"],
            categoria_operativa=datos.get("categoria_operativa"),
            latitud_centro=datos["latitud_centro"],
            longitud_centro=datos["longitud_centro"],
            radio_metros=datos["radio_metros"],
        )
        return Response(serializar_geocerca(geocerca), status=status.HTTP_201_CREATED)


class GeocercaDetalleView(APIView):
    """GET /api/geocercas/<id>/ (todos autenticados); PATCH/DELETE solo admin."""

    def get_permissions(self):
        if self.request.method in {"PATCH", "DELETE"}:
            return [con_roles(ADMIN)()]
        return [con_roles(*TODOS_AUTENTICADOS)()]

    def get(self, request, pk):
        return Response(serializar_geocerca(_obtener_geocerca(pk)))

    def patch(self, request, pk):
        geocerca = _obtener_geocerca(pk)
        entrada = GeocercaEntradaSerializer(data=request.data, partial=True)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        campos_actualizados = []
        for campo in (
            "codigo",
            "nombre_zona",
            "tipo_zona",
            "ciudad_pais",
            "categoria_operativa",
            "latitud_centro",
            "longitud_centro",
            "radio_metros",
        ):
            if campo in datos:
                setattr(geocerca, campo, datos[campo])
                campos_actualizados.append(campo)

        if campos_actualizados:
            geocerca.save(update_fields=campos_actualizados)
        return Response(serializar_geocerca(geocerca))

    def delete(self, request, pk):
        geocerca = _obtener_geocerca(pk)
        geocerca.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
