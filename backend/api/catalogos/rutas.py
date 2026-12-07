"""Catálogo de rutas: lectura desde v_rutas_detalle y sincronización transaccional de nodos."""

from decimal import Decimal

from django.db import transaction
from django.db.models import Q
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from api.core.permisos import ADMIN, CLIENTE, PERSONAL_INTERNO, con_roles
from api.core.serializers import num
from logicorp.models import Geocerca, Ruta, RutaGeocerca, VistaRutasDetalle

TODOS_AUTENTICADOS = (*PERSONAL_INTERNO, CLIENTE)


def serializar_ruta(r: VistaRutasDetalle) -> dict:
    puntos = [
        {
            "codigo": p["codigo"],
            "nombre": p["nombre"],
            "tipo": p["tipo"],
            "lat": num(p["lat"]),
            "lng": num(p["lng"]),
        }
        for p in (r.puntos_ruta_json or [])
    ]
    return {
        "id_ruta": r.id_ruta,
        "codigo": r.codigo,
        "nombre": r.nombre,
        "origen": r.origen,
        "destino": r.destino,
        "distancia_km": num(r.distancia_km, 0),
        "tarifa_base_usd": num(r.tarifa_base_usd, 0),
        "cantidad_nodos": r.cantidad_nodos,
        "nodos_codigos": list(r.nodos_codigos or []),
        "puntos_ruta_json": puntos,
    }


def _obtener_ruta_vista(pk: int) -> VistaRutasDetalle:
    try:
        return VistaRutasDetalle.objects.get(pk=pk)
    except VistaRutasDetalle.DoesNotExist:
        raise NotFound("Ruta no encontrada.")


def _obtener_ruta(pk: int) -> Ruta:
    try:
        return Ruta.objects.get(pk=pk)
    except Ruta.DoesNotExist:
        raise NotFound("Ruta no encontrada.")


def _resolver_nodos(codigos: list[str]) -> list[Geocerca]:
    geocercas = Geocerca.objects.filter(codigo__in=codigos)
    por_codigo = {g.codigo: g for g in geocercas}
    faltantes = [c for c in codigos if c not in por_codigo]
    if faltantes:
        raise serializers.ValidationError(
            {"nodos_codigos": f"Geocercas inexistentes: {', '.join(faltantes)}."}
        )
    return [por_codigo[c] for c in codigos]


def _sincronizar_nodos(ruta: Ruta, geocercas: list[Geocerca]) -> None:
    RutaGeocerca.objects.filter(ruta=ruta).delete()
    RutaGeocerca.objects.bulk_create(
        [
            RutaGeocerca(ruta=ruta, geocerca=geocerca, orden=indice)
            for indice, geocerca in enumerate(geocercas, start=1)
        ]
    )


class RutaEntradaSerializer(serializers.Serializer):
    codigo = serializers.CharField(max_length=30)
    nombre = serializers.CharField(max_length=180)
    distancia_km = serializers.DecimalField(
        max_digits=8,
        decimal_places=2,
        min_value=Decimal("0.01"),
    )
    tarifa_base_usd = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.00"),
    )
    nodos_codigos = serializers.ListField(
        child=serializers.CharField(max_length=30),
        min_length=2,
        error_messages={"min_length": "Una ruta requiere al menos 2 geocercas (origen y destino)."},
    )

    def validate_codigo(self, value: str) -> str:
        return value.strip().upper()

    def validate_nombre(self, value: str) -> str:
        return value.strip()

    def validate_nodos_codigos(self, value: list[str]) -> list[str]:
        limpios = [c.strip() for c in value if c and c.strip()]
        if len(limpios) < 2:
            raise serializers.ValidationError("Una ruta requiere al menos 2 geocercas (origen y destino).")
        if len(set(limpios)) != len(limpios):
            raise serializers.ValidationError("Los códigos de geocerca no pueden repetirse en la misma ruta.")
        return limpios


class RutaListaView(APIView):
    """GET /api/rutas/ (todos autenticados); POST solo admin."""

    def get_permissions(self):
        if self.request.method == "POST":
            return [con_roles(ADMIN)()]
        return [con_roles(*TODOS_AUTENTICADOS)()]

    def get(self, request):
        consulta = VistaRutasDetalle.objects.order_by("codigo")
        q = (request.query_params.get("q") or "").strip()
        if q:
            consulta = consulta.filter(Q(codigo__icontains=q) | Q(nombre__icontains=q))
        return Response([serializar_ruta(r) for r in consulta])

    def post(self, request):
        entrada = RutaEntradaSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data
        geocercas = _resolver_nodos(datos["nodos_codigos"])

        with transaction.atomic():
            ruta = Ruta.objects.create(
                codigo=datos["codigo"],
                nombre=datos["nombre"],
                distancia_km=datos["distancia_km"],
                tarifa_base_usd=datos["tarifa_base_usd"],
            )
            _sincronizar_nodos(ruta, geocercas)

        return Response(
            serializar_ruta(_obtener_ruta_vista(ruta.id_ruta)),
            status=status.HTTP_201_CREATED,
        )


class RutaDetalleView(APIView):
    """GET /api/rutas/<id>/ (todos autenticados); PATCH/DELETE solo admin."""

    def get_permissions(self):
        if self.request.method in {"PATCH", "DELETE"}:
            return [con_roles(ADMIN)()]
        return [con_roles(*TODOS_AUTENTICADOS)()]

    def get(self, request, pk):
        return Response(serializar_ruta(_obtener_ruta_vista(pk)))

    def patch(self, request, pk):
        ruta = _obtener_ruta(pk)
        entrada = RutaEntradaSerializer(data=request.data, partial=True)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        geocercas = _resolver_nodos(datos["nodos_codigos"]) if "nodos_codigos" in datos else None

        with transaction.atomic():
            campos_actualizados = []
            for campo in ("codigo", "nombre", "distancia_km", "tarifa_base_usd"):
                if campo in datos:
                    setattr(ruta, campo, datos[campo])
                    campos_actualizados.append(campo)
            if campos_actualizados:
                ruta.save(update_fields=campos_actualizados)
            if geocercas is not None:
                _sincronizar_nodos(ruta, geocercas)

        return Response(serializar_ruta(_obtener_ruta_vista(ruta.id_ruta)))

    def delete(self, request, pk):
        ruta = _obtener_ruta(pk)
        ruta.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
