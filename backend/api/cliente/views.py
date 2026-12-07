"""Vistas del Portal Cliente, aisladas por `id_cliente = request.user.cliente_id`."""

from collections import defaultdict

from django.db import transaction
from django.db.models import Q
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from api.cliente.serializers import (
    ActualizarSolicitudClienteSerializer,
    CrearSolicitudClienteSerializer,
    SubirDocumentoClienteSerializer,
    serializar_cliente_envio,
    serializar_cliente_solicitud,
    serializar_cliente_viaje,
    serializar_documento_cliente,
    serializar_gasto_cliente,
    serializar_hito_cliente,
    serializar_movimiento_almacen_cliente,
    serializar_perfil_cliente,
    serializar_ruta_cliente,
    serializar_tramite_aduanero_cliente,
)
from api.core.auditoria import registrar_motivo
from api.core.exceptions import Conflicto
from api.core.permisos import CLIENTE, con_roles
from logicorp.models import (
    Cliente,
    DocumentoEnvio,
    Envio,
    EstadoCobroFactura,
    EstadoEnvio,
    EstadoSolicitud,
    EstadoViaje,
    GastoImprevisto,
    HitoSeguimiento,
    ModuloHito,
    MovimientoAlmacen,
    OrigenHito,
    Ruta,
    SolicitudServicio,
    TipoDocumentoEnvio,
    TramiteAduanero,
    VistaClienteEnvios,
    VistaRutasDetalle,
    VistaViajesResumen,
)

ESTADOS_ENVIO_CERRADOS = (EstadoEnvio.ENTREGADO_POD, EstadoEnvio.CANCELADO)


def _viajes_activos_del_cliente(cliente_id: int) -> list[dict]:
    """Viajes `En Ruta` que transportan al menos un envío del cliente."""
    envios_con_viaje = (
        Envio.objects.filter(cliente_id=cliente_id, viaje_id__isnull=False)
        .order_by("id_envio")
        .values_list("viaje_id", "id_envio")
    )
    mapa = defaultdict(list)
    for viaje_id, envio_id in envios_con_viaje:
        mapa[viaje_id].append(envio_id)

    if not mapa:
        return []

    viajes = VistaViajesResumen.objects.filter(
        id_viaje__in=mapa.keys(),
        estado=EstadoViaje.EN_RUTA,
    ).order_by("fecha_salida")
    return [serializar_cliente_viaje(v, mapa[v.id_viaje]) for v in viajes]


def _construir_detalle_envio_cliente(envio: Envio, cliente_id: int) -> dict:
    vista_envio = VistaClienteEnvios.objects.get(
        id_envio=envio.id_envio,
        id_cliente=cliente_id,
    )
    ruta = VistaRutasDetalle.objects.get(id_ruta=envio.ruta_id)

    viaje = None
    if envio.viaje_id is not None:
        v = VistaViajesResumen.objects.filter(id_viaje=envio.viaje_id).first()
        if v is not None:
            envio_ids_cliente = list(
                Envio.objects.filter(cliente_id=cliente_id, viaje_id=envio.viaje_id)
                .order_by("id_envio")
                .values_list("id_envio", flat=True)
            )
            viaje = serializar_cliente_viaje(v, envio_ids_cliente)

    tramite = TramiteAduanero.objects.filter(envio_id=envio.id_envio).first()
    hitos = HitoSeguimiento.objects.filter(
        envio_id=envio.id_envio,
        visible_cliente=True,
    )
    documentos = DocumentoEnvio.objects.filter(
        envio_id=envio.id_envio,
        visible_cliente=True,
    )
    gastos = GastoImprevisto.objects.filter(
        envio_id=envio.id_envio,
        es_facturable_cliente=True,
    )
    movimientos = MovimientoAlmacen.objects.filter(envio_id=envio.id_envio)

    return {
        "envio": serializar_cliente_envio(vista_envio),
        "ruta": serializar_ruta_cliente(ruta),
        "viaje": viaje,
        "tramite_aduanero": serializar_tramite_aduanero_cliente(tramite),
        "hitos": [serializar_hito_cliente(h) for h in hitos],
        "documentos": [serializar_documento_cliente(d) for d in documentos],
        "gastos": [serializar_gasto_cliente(g) for g in gastos],
        "movimientos_almacen": [serializar_movimiento_almacen_cliente(m) for m in movimientos],
    }


class ClienteTableroView(APIView):
    """GET /api/cliente/tablero/"""

    permission_classes = [con_roles(CLIENTE)]

    def get(self, request):
        cliente_id = request.user.cliente_id
        cliente = Cliente.objects.get(pk=cliente_id)
        envios = list(
            VistaClienteEnvios.objects.filter(id_cliente=cliente_id).order_by(
                "-fecha_creacion", "-id_envio"
            )
        )
        viajes_activos = _viajes_activos_del_cliente(cliente_id)
        solicitudes = list(
            SolicitudServicio.objects.select_related("ruta").filter(
                cliente_id=cliente_id
            )
        )

        kpis = {
            "total_envios": len(envios),
            "en_transito": sum(1 for e in envios if e.estado == EstadoEnvio.EN_TRANSITO),
            "en_aduana": sum(
                1
                for e in envios
                if e.estado in (EstadoEnvio.EN_ADUANA, EstadoEnvio.RETENIDO_ADUANA)
            ),
            "en_almacen": sum(
                1
                for e in envios
                if e.estado in (EstadoEnvio.EN_ALMACEN, EstadoEnvio.CUARENTENA)
            ),
            "entregados_pod": sum(1 for e in envios if e.estado == EstadoEnvio.ENTREGADO_POD),
            "viajes_activos": len(viajes_activos),
            "solicitudes_abiertas": sum(
                1 for s in solicitudes if s.estado == EstadoSolicitud.ABIERTA
            ),
            "total_facturado_usd": round(
                sum(
                    float(e.total_final_usd or 0)
                    for e in envios
                    if e.estado_cobro in (EstadoCobroFactura.EMITIDA, EstadoCobroFactura.PAGADA)
                ),
                2,
            ),
        }

        return Response(
            {
                "perfil": serializar_perfil_cliente(cliente),
                "kpis": kpis,
                "viajes_activos": viajes_activos,
                "envios": [serializar_cliente_envio(e) for e in envios],
                "solicitudes": [serializar_cliente_solicitud(s) for s in solicitudes],
            }
        )


class ClienteViajesActivosView(APIView):
    """GET /api/cliente/viajes-activos/"""

    permission_classes = [con_roles(CLIENTE)]

    def get(self, request):
        return Response(_viajes_activos_del_cliente(request.user.cliente_id))


class ClienteSolicitudesView(APIView):
    """GET/POST /api/cliente/solicitudes/"""

    permission_classes = [con_roles(CLIENTE)]

    def get(self, request):
        solicitudes = SolicitudServicio.objects.select_related("ruta").filter(
            cliente_id=request.user.cliente_id
        )
        return Response([serializar_cliente_solicitud(s) for s in solicitudes])

    def post(self, request):
        entrada = CrearSolicitudClienteSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        ruta = Ruta.objects.get(pk=datos["id_ruta"])
        with transaction.atomic():
            registrar_motivo("Creación de solicitud desde portal cliente")
            solicitud = SolicitudServicio.objects.create(
                cliente_id=request.user.cliente_id,
                ruta=ruta,
                creado_por=request.user,
                tipo_operacion=datos["tipo_operacion"],
                modalidad=datos["modalidad"],
                peso_kg=datos["peso_kg"],
                cantidad_bultos=datos["cantidad_bultos"],
                notas_acuerdo=(datos["notas_acuerdo"] or "").strip() or None,
                estado=EstadoSolicitud.ABIERTA,
            )
            solicitud = SolicitudServicio.objects.select_related("ruta").get(
                pk=solicitud.id_solicitud
            )

        return Response(serializar_cliente_solicitud(solicitud), status=status.HTTP_201_CREATED)


class ClienteSolicitudDetalleView(APIView):
    """PATCH/DELETE /api/cliente/solicitudes/<int:pk>/"""

    permission_classes = [con_roles(CLIENTE)]

    def _obtener_abierta(self, pk: int, cliente_id: int) -> SolicitudServicio:
        solicitud = SolicitudServicio.objects.select_related("ruta").get(
            pk=pk,
            cliente_id=cliente_id,
        )
        if solicitud.estado != EstadoSolicitud.ABIERTA:
            raise Conflicto(
                "Solo se pueden modificar o eliminar solicitudes en estado Abierta."
            )
        return solicitud

    def patch(self, request, pk):
        entrada = ActualizarSolicitudClienteSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        with transaction.atomic():
            registrar_motivo("Actualización de solicitud desde portal cliente")
            solicitud = self._obtener_abierta(pk, request.user.cliente_id)

            if "id_ruta" in datos:
                solicitud.ruta = Ruta.objects.get(pk=datos["id_ruta"])
            for campo in ("tipo_operacion", "modalidad", "peso_kg", "cantidad_bultos"):
                if campo in datos:
                    setattr(solicitud, campo, datos[campo])
            if "notas_acuerdo" in datos:
                solicitud.notas_acuerdo = (datos["notas_acuerdo"] or "").strip() or None

            solicitud.save()
            solicitud = SolicitudServicio.objects.select_related("ruta").get(
                pk=solicitud.id_solicitud
            )

        return Response(serializar_cliente_solicitud(solicitud))

    def delete(self, request, pk):
        with transaction.atomic():
            registrar_motivo("Eliminación de solicitud desde portal cliente")
            solicitud = self._obtener_abierta(pk, request.user.cliente_id)
            solicitud.delete()

        return Response(status=status.HTTP_204_NO_CONTENT)


class ClienteEnviosListaView(APIView):
    """GET /api/cliente/envios/?estado=&q="""

    permission_classes = [con_roles(CLIENTE)]

    def get(self, request):
        qs = VistaClienteEnvios.objects.filter(id_cliente=request.user.cliente_id)

        estado = (request.query_params.get("estado") or "").strip()
        if estado:
            qs = qs.filter(estado=estado)

        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(codigo_seguimiento__icontains=q)
                | Q(ruta_codigo__icontains=q)
                | Q(origen__icontains=q)
                | Q(destino__icontains=q)
            )

        qs = qs.order_by("-fecha_creacion", "-id_envio")
        return Response([serializar_cliente_envio(e) for e in qs])


class ClienteEnvioDetalleView(APIView):
    """GET /api/cliente/envios/<str:id_o_codigo>/"""

    permission_classes = [con_roles(CLIENTE)]

    def get(self, request, id_o_codigo):
        cliente_id = request.user.cliente_id
        if id_o_codigo.isdigit():
            envio = Envio.objects.get(id_envio=int(id_o_codigo), cliente_id=cliente_id)
        else:
            envio = Envio.objects.get(
                codigo_seguimiento__iexact=id_o_codigo,
                cliente_id=cliente_id,
            )

        return Response(_construir_detalle_envio_cliente(envio, cliente_id))


class ClienteEnvioDocumentoView(APIView):
    """POST /api/cliente/envios/<int:pk>/documentos/"""

    permission_classes = [con_roles(CLIENTE)]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, pk):
        cliente_id = request.user.cliente_id
        envio = Envio.objects.get(pk=pk, cliente_id=cliente_id)

        if envio.estado in ESTADOS_ENVIO_CERRADOS:
            raise Conflicto("No se pueden subir documentos a un envío cerrado o cancelado.")

        entrada = SubirDocumentoClienteSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        nombre_archivo = datos["nombre_archivo"].strip()
        with transaction.atomic():
            DocumentoEnvio.objects.create(
                envio=envio,
                subido_por=request.user,
                tipo=TipoDocumentoEnvio.DOC_CLIENTE,
                nombre_archivo=nombre_archivo,
                ruta_archivo=datos["archivo_pdf"],
                visible_cliente=True,
            )
            HitoSeguimiento.objects.create(
                envio=envio,
                usuario=request.user,
                modulo=ModuloHito.COMERCIAL,
                origen_hito=OrigenHito.AUTOMATICO,
                descripcion=f"Documento comercial cargado por el cliente: {nombre_archivo}.",
                visible_cliente=True,
            )

        return Response(
            _construir_detalle_envio_cliente(envio, cliente_id),
            status=status.HTTP_201_CREATED,
        )
