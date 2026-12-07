"""Vistas del módulo de solicitudes comerciales."""

from django.db import transaction
from django.db.models import Q
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from api.core.auditoria import registrar_motivo
from api.core.entradas import MotivoSerializer
from api.core.exceptions import Conflicto, ReglaNegocio
from api.core.permisos import ADMIN, GERENTE, OPERADOR_INTERNO, con_roles
from api.envios.serializers import serializar_expediente
from api.solicitudes.serializers import (
    ConsolidarSolicitudSerializer,
    SolicitudActualizarSerializer,
    SolicitudCrearSerializer,
    serializar_solicitud,
)
from logicorp.models import (
    DocumentoEnvio,
    Envio,
    EstadoCobroFactura,
    EstadoEnvio,
    EstadoSolicitud,
    Factura,
    HitoSeguimiento,
    ModuloHito,
    OrigenHito,
    SolicitudServicio,
    TipoDocumentoEnvio,
)

ESTADOS_ABIERTOS = {EstadoSolicitud.ABIERTA, EstadoSolicitud.COTIZADA}


def _qs_solicitudes():
    return SolicitudServicio.objects.select_related("cliente", "ruta", "creado_por", "envio")


class SolicitudListaCrearView(APIView):
    """GET /api/solicitudes/ (?estado=, ?q=) y POST /api/solicitudes/"""

    def get_permissions(self):
        if self.request.method == "GET":
            return [con_roles(ADMIN, OPERADOR_INTERNO, GERENTE)()]
        return [con_roles(ADMIN, OPERADOR_INTERNO)()]

    def get(self, request):
        qs = _qs_solicitudes()
        estado = (request.query_params.get("estado") or "").strip()
        q = (request.query_params.get("q") or "").strip()

        if estado:
            qs = qs.filter(estado=estado)
        if q:
            qs = qs.filter(
                Q(codigo__icontains=q)
                | Q(cliente__razon_social__icontains=q)
                | Q(ruta__codigo__icontains=q)
                | Q(ruta__nombre__icontains=q)
                | Q(notas_acuerdo__icontains=q)
            )

        return Response([serializar_solicitud(s) for s in qs])

    def post(self, request):
        entrada = SolicitudCrearSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        registrar_motivo("Registro de solicitud comercial")
        solicitud = SolicitudServicio.objects.create(
            cliente_id=datos["id_cliente"],
            ruta_id=datos["id_ruta"],
            creado_por=request.user,
            tipo_operacion=datos["tipo_operacion"],
            modalidad=datos["modalidad"],
            peso_kg=datos["peso_kg"],
            cantidad_bultos=datos["cantidad_bultos"],
            ppi_usd=datos.get("ppi_usd"),
            pi_usd=datos.get("pi_usd"),
            notas_acuerdo=datos.get("notas_acuerdo"),
            estado=datos.get("estado", EstadoSolicitud.ABIERTA),
        )
        solicitud = _qs_solicitudes().get(pk=solicitud.pk)
        return Response(serializar_solicitud(solicitud), status=status.HTTP_201_CREATED)


class SolicitudCrearAliasView(SolicitudListaCrearView):
    """POST /api/solicitudes/crear/ — alias compatible con el frontend."""

    http_method_names = ["post", "options"]


class SolicitudDetalleView(APIView):
    """GET/PATCH /api/solicitudes/<int:pk>/"""

    def get_permissions(self):
        if self.request.method == "GET":
            return [con_roles(ADMIN, OPERADOR_INTERNO, GERENTE)()]
        return [con_roles(ADMIN, OPERADOR_INTERNO)()]

    def get(self, request, pk):
        solicitud = _qs_solicitudes().get(pk=pk)
        return Response(serializar_solicitud(solicitud))

    def patch(self, request, pk):
        solicitud = _qs_solicitudes().get(pk=pk)
        if solicitud.estado not in ESTADOS_ABIERTOS:
            raise Conflicto(
                f"Solo se pueden editar solicitudes en estado Abierta o Cotizada (actual: {solicitud.estado})."
            )

        entrada = SolicitudActualizarSerializer(data=request.data, partial=True)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        if "id_ruta" in datos:
            solicitud.ruta_id = datos.pop("id_ruta")
        for campo, valor in datos.items():
            setattr(solicitud, campo, valor)

        registrar_motivo("Actualización de solicitud comercial")
        solicitud.save()
        solicitud = _qs_solicitudes().get(pk=solicitud.pk)
        return Response(serializar_solicitud(solicitud))


class SolicitudConsolidarView(APIView):
    """POST /api/solicitudes/<int:pk>/consolidar/ (multipart/form-data o JSON)."""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, pk):
        solicitud = _qs_solicitudes().get(pk=pk)
        if solicitud.estado not in ESTADOS_ABIERTOS:
            raise Conflicto(
                f"La solicitud {solicitud.codigo} no se puede consolidar en estado {solicitud.estado}."
            )

        entrada = ConsolidarSolicitudSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        precio = datos.get("precio_acordado_usd")
        if precio is None:
            precio = solicitud.ppi_usd
        if precio is None:
            raise ReglaNegocio(
                "Debes indicar precio_acordado_usd (o definir ppi_usd en la solicitud) para consolidar."
            )

        costo = datos.get("costo_interno_base_usd")
        if costo is None:
            costo = solicitud.pi_usd
        if costo is None:
            raise ReglaNegocio(
                "Debes indicar costo_interno_base_usd (o definir pi_usd en la solicitud) para consolidar."
            )

        contrato_pdf = datos.get("contrato_pdf")
        motivo = datos.get("motivo") or f"Consolidación de solicitud {solicitud.codigo}"

        with transaction.atomic():
            registrar_motivo(motivo)
            solicitud.ppi_usd = precio
            solicitud.pi_usd = costo
            if "notas_acuerdo" in datos:
                solicitud.notas_acuerdo = datos["notas_acuerdo"]
            solicitud.estado = EstadoSolicitud.CONSOLIDADA
            solicitud.save()

            envio = Envio.objects.create(
                cliente=solicitud.cliente,
                solicitud=solicitud,
                ruta=solicitud.ruta,
                tipo_operacion=solicitud.tipo_operacion,
                modalidad=solicitud.modalidad,
                peso_kg=solicitud.peso_kg,
                cantidad_bultos=solicitud.cantidad_bultos,
                estado=EstadoEnvio.REGISTRADO,
            )
            envio.refresh_from_db()

            Factura.objects.create(
                envio=envio,
                precio_acordado_usd=precio,
                costo_interno_base_usd=costo,
                estado_cobro=EstadoCobroFactura.PRELIMINAR,
            )

            if contrato_pdf is not None:
                DocumentoEnvio.objects.create(
                    envio=envio,
                    subido_por=request.user,
                    tipo=TipoDocumentoEnvio.CONTRATO,
                    nombre_archivo=contrato_pdf.name,
                    ruta_archivo=contrato_pdf,
                    visible_cliente=True,
                )

            HitoSeguimiento.objects.create(
                envio=envio,
                usuario=request.user,
                modulo=ModuloHito.COMERCIAL,
                origen_hito=OrigenHito.AUTOMATICO,
                descripcion=f"Envío {envio.codigo_seguimiento} consolidado desde solicitud {solicitud.codigo}.",
                visible_cliente=True,
            )

        solicitud = _qs_solicitudes().get(pk=solicitud.pk)
        expediente = serializar_expediente(envio.id_envio)
        return Response(
            {
                "solicitud": serializar_solicitud(solicitud),
                **expediente,
            },
            status=status.HTTP_201_CREATED,
        )


class SolicitudRechazarView(APIView):
    """POST /api/solicitudes/<int:pk>/rechazar/ body: {motivo}"""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]

    def post(self, request, pk):
        solicitud = _qs_solicitudes().get(pk=pk)
        if solicitud.estado not in ESTADOS_ABIERTOS:
            raise Conflicto(
                f"La solicitud {solicitud.codigo} no se puede rechazar en estado {solicitud.estado}."
            )

        entrada = MotivoSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        motivo = entrada.validated_data["motivo"].strip()

        registrar_motivo(motivo)
        solicitud.estado = EstadoSolicitud.RECHAZADA
        solicitud.motivo_rechazo = motivo
        solicitud.save()

        solicitud = _qs_solicitudes().get(pk=solicitud.pk)
        return Response(serializar_solicitud(solicitud))
