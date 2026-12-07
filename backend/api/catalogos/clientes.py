"""Catálogo de clientes: CRUD completo y cambio de estado auditado."""

from django.db.models import Q
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from api.core.auditoria import registrar_motivo
from api.core.permisos import ADMIN, OPERADOR_INTERNO, con_roles
from api.core.serializers import iso
from logicorp.models import Cliente, EstadoCliente


def serializar_cliente(c: Cliente) -> dict:
    return {
        "id_cliente": c.id_cliente,
        "razon_social": c.razon_social,
        "nit_rut": c.nit_rut,
        "telefono": c.telefono,
        "correo_contacto": c.correo_contacto,
        "direccion": c.direccion,
        "estado": c.estado,
        "creado_en": iso(c.creado_en),
    }


def _obtener_cliente(pk: int) -> Cliente:
    try:
        return Cliente.objects.get(pk=pk)
    except Cliente.DoesNotExist:
        raise NotFound("Cliente no encontrado.")


class ClienteEntradaSerializer(serializers.Serializer):
    razon_social = serializers.CharField(max_length=150)
    nit_rut = serializers.CharField(max_length=30)
    telefono = serializers.CharField(max_length=30, required=False, allow_blank=True, allow_null=True)
    correo_contacto = serializers.EmailField(max_length=150, required=False, allow_blank=True, allow_null=True)
    direccion = serializers.CharField(max_length=255, required=False, allow_blank=True, allow_null=True)
    estado = serializers.ChoiceField(choices=EstadoCliente.choices, required=False)

    def validate_razon_social(self, value: str) -> str:
        return value.strip()

    def validate_nit_rut(self, value: str) -> str:
        return value.strip()

    def validate_telefono(self, value: str | None) -> str | None:
        return value.strip() or None if isinstance(value, str) else None

    def validate_correo_contacto(self, value: str | None) -> str | None:
        return value.strip().lower() or None if isinstance(value, str) else None

    def validate_direccion(self, value: str | None) -> str | None:
        return value.strip() or None if isinstance(value, str) else None


class ClienteEstadoSerializer(serializers.Serializer):
    estado = serializers.ChoiceField(choices=EstadoCliente.choices)
    motivo = serializers.CharField(
        max_length=500,
        error_messages={
            "required": "Debes ingresar el motivo del cambio de estado.",
            "blank": "Debes ingresar el motivo del cambio de estado.",
            "null": "Debes ingresar el motivo del cambio de estado.",
        },
    )

    def validate_motivo(self, value: str) -> str:
        texto = value.strip()
        if not texto:
            raise serializers.ValidationError("Debes ingresar el motivo del cambio de estado.")
        return texto


class ClienteListaView(APIView):
    """GET/POST /api/clientes/ — admin y operador_interno."""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]

    def get(self, request):
        consulta = Cliente.objects.order_by("razon_social")
        estado = (request.query_params.get("estado") or "").strip()
        if estado:
            consulta = consulta.filter(estado=estado)
        q = (request.query_params.get("q") or "").strip()
        if q:
            consulta = consulta.filter(
                Q(razon_social__icontains=q)
                | Q(nit_rut__icontains=q)
                | Q(correo_contacto__icontains=q)
            )
        return Response([serializar_cliente(c) for c in consulta])

    def post(self, request):
        entrada = ClienteEntradaSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        nuevo_estado = datos.get("estado", EstadoCliente.ACTIVO)
        if nuevo_estado == EstadoCliente.BAJA and request.user.rol != ADMIN:
            raise PermissionDenied("Solo un administrador puede registrar un cliente en estado Baja.")

        cliente = Cliente.objects.create(
            razon_social=datos["razon_social"],
            nit_rut=datos["nit_rut"],
            telefono=datos.get("telefono"),
            correo_contacto=datos.get("correo_contacto"),
            direccion=datos.get("direccion"),
            estado=nuevo_estado,
        )
        return Response(serializar_cliente(cliente), status=status.HTTP_201_CREATED)


class ClienteDetalleView(APIView):
    """GET/PATCH /api/clientes/<id>/ (admin y operador_interno); DELETE solo admin."""

    def get_permissions(self):
        if self.request.method == "DELETE":
            return [con_roles(ADMIN)()]
        return [con_roles(ADMIN, OPERADOR_INTERNO)()]

    def get(self, request, pk):
        return Response(serializar_cliente(_obtener_cliente(pk)))

    def patch(self, request, pk):
        cliente = _obtener_cliente(pk)
        entrada = ClienteEntradaSerializer(data=request.data, partial=True)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        if datos.get("estado") == EstadoCliente.BAJA and request.user.rol != ADMIN:
            raise PermissionDenied("Solo un administrador puede dar de baja a un cliente.")

        campos_actualizados = []
        for campo in ("razon_social", "nit_rut", "telefono", "correo_contacto", "direccion", "estado"):
            if campo in datos:
                setattr(cliente, campo, datos[campo])
                campos_actualizados.append(campo)

        if campos_actualizados:
            cliente.save(update_fields=campos_actualizados)
        return Response(serializar_cliente(cliente))

    def delete(self, request, pk):
        cliente = _obtener_cliente(pk)
        cliente.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ClienteEstadoView(APIView):
    """PATCH /api/clientes/<id>/estado/ — Activo/Pausado (admin y operador_interno); Baja solo admin."""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]

    def patch(self, request, pk):
        cliente = _obtener_cliente(pk)
        entrada = ClienteEstadoSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)

        nuevo_estado = entrada.validated_data["estado"]
        motivo = entrada.validated_data["motivo"]

        if nuevo_estado == EstadoCliente.BAJA and request.user.rol != ADMIN:
            raise PermissionDenied("Solo un administrador puede cambiar el estado de un cliente a Baja.")

        registrar_motivo(motivo)
        cliente.estado = nuevo_estado
        cliente.save(update_fields=["estado"])
        return Response(serializar_cliente(cliente))
