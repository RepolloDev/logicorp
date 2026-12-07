"""Vistas del módulo de envíos, aduana, documentos, gastos, hitos y facturación."""

from django.db import transaction
from django.db.models import Q
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from api.core.auditoria import registrar_motivo
from api.core.entradas import MotivoSerializer
from api.core.exceptions import Conflicto, ReglaNegocio
from api.core.permisos import (
    ADMIN,
    OPERADOR_ALMACEN,
    OPERADOR_INTERNO,
    PERSONAL_INTERNO,
    con_roles,
)
from api.envios.serializers import (
    AduanaPutSerializer,
    DocumentoActualizarSerializer,
    DocumentoCrearSerializer,
    EnvioCrearSerializer,
    FacturaEstadoSerializer,
    GastoActualizarSerializer,
    GastoCrearSerializer,
    HitoCrearSerializer,
    serializar_documento,
    serializar_envio,
    serializar_envio_resumen,
    serializar_expediente,
    serializar_factura_resumen,
    serializar_gasto,
    serializar_hito,
    serializar_tramite_aduana,
)
from logicorp.models import (
    DocumentoEnvio,
    Envio,
    EstadoBahia,
    EstadoCobroFactura,
    EstadoEnvio,
    Factura,
    GastoImprevisto,
    HitoSeguimiento,
    ModuloHito,
    OrigenHito,
    TipoDocumentoEnvio,
    TipoMovimientoAlmacen,
    TramiteAduanero,
    VistaEnviosResumen,
    VistaFacturasResumen,
)


def _programar_borrado_archivo(storage, ruta: str | None) -> None:
    if not ruta:
        return
    transaction.on_commit(lambda s=storage, r=ruta: s.delete(r))


def _liberar_bahia_envio(envio: Envio) -> None:
    ultimo = (
        envio.movimientos_almacen.select_related("bahia")
        .filter(bahia__isnull=False)
        .order_by("-fecha_hora", "-id_movimiento")
        .first()
    )
    if ultimo is None or ultimo.bahia is None:
        return
    if ultimo.tipo_movimiento in {
        TipoMovimientoAlmacen.CHECK_IN_ORIGEN,
        TipoMovimientoAlmacen.CHECK_IN_DESTINO,
    } and ultimo.bahia.estado != EstadoBahia.LIBRE:
        ultimo.bahia.estado = EstadoBahia.LIBRE
        ultimo.bahia.save(update_fields=["estado"])


class EnvioListaCrearView(APIView):
    """GET /api/envios/ (?estado=, ?canal_aduana=, ?q=) y POST /api/envios/"""

    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.request.method == "GET":
            return [con_roles(*PERSONAL_INTERNO)()]
        return [con_roles(ADMIN, OPERADOR_INTERNO)()]

    def get(self, request):
        qs = VistaEnviosResumen.objects.all().order_by("-fecha_creacion", "-id_envio")
        estado = (request.query_params.get("estado") or "").strip()
        canal_aduana = (request.query_params.get("canal_aduana") or "").strip()
        q = (request.query_params.get("q") or "").strip()

        if estado:
            qs = qs.filter(estado=estado)
        if canal_aduana:
            qs = qs.filter(canal_aduana=canal_aduana)
        if q:
            qs = qs.filter(
                Q(codigo_seguimiento__icontains=q)
                | Q(cliente_nombre__icontains=q)
                | Q(ruta_codigo__icontains=q)
                | Q(origen__icontains=q)
                | Q(destino__icontains=q)
                | Q(viaje_codigo__icontains=q)
            )

        return Response([serializar_envio_resumen(v) for v in qs])

    def post(self, request):
        entrada = EnvioCrearSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data
        contrato_pdf = datos.get("contrato_pdf")
        motivo = datos.get("motivo") or "Registro directo de envío"

        with transaction.atomic():
            registrar_motivo(motivo)
            envio = Envio.objects.create(
                cliente_id=datos["id_cliente"],
                ruta_id=datos["id_ruta"],
                tipo_operacion=datos["tipo_operacion"],
                modalidad=datos["modalidad"],
                peso_kg=datos["peso_kg"],
                cantidad_bultos=datos["cantidad_bultos"],
                estado=EstadoEnvio.REGISTRADO,
            )
            envio.refresh_from_db()

            Factura.objects.create(
                envio=envio,
                precio_acordado_usd=datos["precio_acordado_usd"],
                costo_interno_base_usd=datos["costo_interno_base_usd"],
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
                descripcion=f"Envío {envio.codigo_seguimiento} registrado directamente.",
                visible_cliente=True,
            )

        return Response(serializar_expediente(envio.id_envio), status=status.HTTP_201_CREATED)


class EnvioDetalleView(APIView):
    """GET /api/envios/<str:id_o_codigo>/ — expediente completo."""

    permission_classes = [con_roles(*PERSONAL_INTERNO)]

    def get(self, request, id_o_codigo: str):
        clave = id_o_codigo.strip()
        if clave.isdigit():
            envio = Envio.objects.get(pk=int(clave))
        else:
            envio = Envio.objects.get(codigo_seguimiento__iexact=clave)
        return Response(serializar_expediente(envio.id_envio))


class EnvioPausarView(APIView):
    """POST /api/envios/<int:pk>/pausar/ body: {motivo}"""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]

    def post(self, request, pk):
        envio = Envio.objects.select_related("cliente", "solicitud").get(pk=pk)
        entrada = MotivoSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        motivo = entrada.validated_data["motivo"].strip()

        with transaction.atomic():
            registrar_motivo(motivo)
            envio.estado = EstadoEnvio.EN_PAUSA
            envio.save()
            envio.refresh_from_db()

            HitoSeguimiento.objects.create(
                envio=envio,
                usuario=request.user,
                modulo=ModuloHito.COMERCIAL,
                origen_hito=OrigenHito.MANUAL,
                descripcion=f"Envío pausado: {motivo}",
                visible_cliente=True,
            )

        envio = Envio.objects.select_related("cliente", "solicitud").get(pk=envio.pk)
        return Response(serializar_envio(envio))


class EnvioReanudarView(APIView):
    """POST /api/envios/<int:pk>/reanudar/ body: {motivo}"""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]

    def post(self, request, pk):
        envio = Envio.objects.select_related("cliente", "solicitud").get(pk=pk)
        if envio.estado != EstadoEnvio.EN_PAUSA:
            raise ReglaNegocio(
                f"Solo se puede reanudar un envío en estado EnPausa (actual: {envio.estado})."
            )

        entrada = MotivoSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        motivo = entrada.validated_data["motivo"].strip()
        estado_destino = envio.estado_previo_pausa or EstadoEnvio.REGISTRADO

        with transaction.atomic():
            registrar_motivo(motivo)
            envio.estado = estado_destino
            envio.save()
            envio.refresh_from_db()

            HitoSeguimiento.objects.create(
                envio=envio,
                usuario=request.user,
                modulo=ModuloHito.COMERCIAL,
                origen_hito=OrigenHito.MANUAL,
                descripcion=f"Envío reanudado a {envio.estado}: {motivo}",
                visible_cliente=True,
            )

        envio = Envio.objects.select_related("cliente", "solicitud").get(pk=envio.pk)
        return Response(serializar_envio(envio))


class EnvioCancelarView(APIView):
    """POST /api/envios/<int:pk>/cancelar/ body: {motivo}"""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]

    def post(self, request, pk):
        envio = Envio.objects.select_related("cliente", "solicitud").get(pk=pk)
        if envio.estado in {EstadoEnvio.ENTREGADO_POD, EstadoEnvio.CANCELADO}:
            raise Conflicto(
                f"No se puede cancelar un envío en estado {envio.estado}."
            )

        entrada = MotivoSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        motivo = entrada.validated_data["motivo"].strip()

        with transaction.atomic():
            registrar_motivo(motivo)
            _liberar_bahia_envio(envio)
            envio.viaje = None
            envio.estado = EstadoEnvio.CANCELADO
            envio.save()
            envio.refresh_from_db()

            HitoSeguimiento.objects.create(
                envio=envio,
                usuario=request.user,
                modulo=ModuloHito.COMERCIAL,
                origen_hito=OrigenHito.MANUAL,
                descripcion=f"Envío cancelado: {motivo}",
                visible_cliente=True,
            )

        envio = Envio.objects.select_related("cliente", "solicitud").get(pk=envio.pk)
        return Response(serializar_envio(envio))


class EnvioHitoCrearView(APIView):
    """POST /api/envios/<int:pk>/hitos/"""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO, OPERADOR_ALMACEN)]

    def post(self, request, pk):
        envio = Envio.objects.get(pk=pk)
        entrada = HitoCrearSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        hito = HitoSeguimiento.objects.create(
            envio=envio,
            usuario=request.user,
            modulo=datos["modulo"],
            origen_hito=OrigenHito.MANUAL,
            descripcion=datos["descripcion"].strip(),
            visible_cliente=datos["visible_cliente"],
        )
        hito = HitoSeguimiento.objects.select_related("usuario").get(pk=hito.pk)
        return Response(serializar_hito(hito), status=status.HTTP_201_CREATED)


class EnvioAduanaView(APIView):
    """PUT /api/envios/<int:pk>/aduana/ (multipart/form-data o JSON)."""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def put(self, request, pk):
        envio = Envio.objects.get(pk=pk)
        entrada = AduanaPutSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        archivo_pdf = datos.get("archivo_pdf")
        tramite = TramiteAduanero.objects.filter(envio=envio).first()
        archivo_anterior_ruta = None
        archivo_anterior_storage = None

        with transaction.atomic():
            if tramite is None:
                tramite = TramiteAduanero(envio=envio)
            elif archivo_pdf is not None and tramite.ruta_archivo and tramite.ruta_archivo.name:
                archivo_anterior_ruta = tramite.ruta_archivo.name
                archivo_anterior_storage = tramite.ruta_archivo.storage

            tramite.aduana = datos["aduana"].strip()
            tramite.tipo_documento = datos["tipo_documento"]
            tramite.nro_documento = datos["nro_documento"].strip()
            tramite.canal = datos["canal"]
            tramite.estado = datos["estado"]
            if "observaciones" in datos:
                tramite.observaciones = datos["observaciones"]
            if archivo_pdf is not None:
                tramite.ruta_archivo = archivo_pdf

            tramite.save()
            tramite.refresh_from_db()

            if archivo_anterior_ruta and archivo_anterior_ruta != (
                tramite.ruta_archivo.name if tramite.ruta_archivo else None
            ):
                _programar_borrado_archivo(archivo_anterior_storage, archivo_anterior_ruta)

        return Response(serializar_tramite_aduana(tramite))


class EnvioDocumentoCrearView(APIView):
    """POST /api/envios/<int:pk>/documentos/ (multipart/form-data)."""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, pk):
        envio = Envio.objects.get(pk=pk)
        entrada = DocumentoCrearSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        archivo = datos["archivo_pdf"]
        nombre = (datos.get("nombre_archivo") or "").strip() or archivo.name

        doc = DocumentoEnvio.objects.create(
            envio=envio,
            subido_por=request.user,
            tipo=datos["tipo"],
            nombre_archivo=nombre,
            ruta_archivo=archivo,
            visible_cliente=datos["visible_cliente"],
        )
        doc = DocumentoEnvio.objects.select_related("subido_por").get(pk=doc.pk)
        return Response(serializar_documento(doc), status=status.HTTP_201_CREATED)


class DocumentoDetalleView(APIView):
    """PATCH/DELETE /api/documentos/<int:pk>/"""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def patch(self, request, pk):
        doc = DocumentoEnvio.objects.select_related("subido_por").get(pk=pk)
        entrada = DocumentoActualizarSerializer(data=request.data, partial=True)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        archivo_nuevo = datos.pop("archivo_pdf", None)
        ruta_anterior = None
        storage_anterior = None

        with transaction.atomic():
            if archivo_nuevo is not None:
                if doc.ruta_archivo and doc.ruta_archivo.name:
                    ruta_anterior = doc.ruta_archivo.name
                    storage_anterior = doc.ruta_archivo.storage
                doc.ruta_archivo = archivo_nuevo
                if "nombre_archivo" not in datos:
                    doc.nombre_archivo = archivo_nuevo.name

            for campo, valor in datos.items():
                setattr(doc, campo, valor)

            doc.save()
            if ruta_anterior and ruta_anterior != (doc.ruta_archivo.name if doc.ruta_archivo else None):
                _programar_borrado_archivo(storage_anterior, ruta_anterior)

        doc = DocumentoEnvio.objects.select_related("subido_por").get(pk=doc.pk)
        return Response(serializar_documento(doc))

    def delete(self, request, pk):
        doc = DocumentoEnvio.objects.get(pk=pk)
        ruta = doc.ruta_archivo.name if doc.ruta_archivo else None
        storage = doc.ruta_archivo.storage if doc.ruta_archivo else None

        with transaction.atomic():
            doc.delete()
            _programar_borrado_archivo(storage, ruta)

        return Response(status=status.HTTP_204_NO_CONTENT)


class EnvioGastoCrearView(APIView):
    """POST /api/envios/<int:pk>/gastos/ (multipart/form-data o JSON)."""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, pk):
        envio = Envio.objects.get(pk=pk)
        entrada = GastoCrearSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        gasto = GastoImprevisto.objects.create(
            envio=envio,
            registrado_por=request.user,
            concepto=datos["concepto"].strip(),
            monto_usd=datos["monto_usd"],
            es_facturable_cliente=datos["es_facturable_cliente"],
            ruta_respaldo=datos.get("archivo_respaldo"),
        )
        gasto = GastoImprevisto.objects.select_related("registrado_por").get(pk=gasto.pk)
        return Response(serializar_gasto(gasto), status=status.HTTP_201_CREATED)


class GastoDetalleView(APIView):
    """PATCH/DELETE /api/gastos/<int:pk>/"""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def patch(self, request, pk):
        gasto = GastoImprevisto.objects.select_related("registrado_por").get(pk=pk)
        entrada = GastoActualizarSerializer(data=request.data, partial=True)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        archivo_nuevo = datos.pop("archivo_respaldo", None)
        ruta_anterior = None
        storage_anterior = None

        with transaction.atomic():
            if archivo_nuevo is not None:
                if gasto.ruta_respaldo and gasto.ruta_respaldo.name:
                    ruta_anterior = gasto.ruta_respaldo.name
                    storage_anterior = gasto.ruta_respaldo.storage
                gasto.ruta_respaldo = archivo_nuevo

            for campo, valor in datos.items():
                setattr(gasto, campo, valor.strip() if isinstance(valor, str) else valor)

            gasto.save()
            if ruta_anterior and ruta_anterior != (
                gasto.ruta_respaldo.name if gasto.ruta_respaldo else None
            ):
                _programar_borrado_archivo(storage_anterior, ruta_anterior)

        gasto = GastoImprevisto.objects.select_related("registrado_por").get(pk=gasto.pk)
        return Response(serializar_gasto(gasto))

    def delete(self, request, pk):
        gasto = GastoImprevisto.objects.get(pk=pk)
        ruta = gasto.ruta_respaldo.name if gasto.ruta_respaldo else None
        storage = gasto.ruta_respaldo.storage if gasto.ruta_respaldo else None

        with transaction.atomic():
            gasto.delete()
            _programar_borrado_archivo(storage, ruta)

        return Response(status=status.HTTP_204_NO_CONTENT)


class FacturaEstadoView(APIView):
    """PATCH /api/facturas/<int:envio_id>/estado/ body: {estado_cobro, referencia_pago?, motivo?}"""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]

    def patch(self, request, envio_id):
        factura = Factura.objects.get(envio_id=envio_id)
        if factura.estado_cobro == EstadoCobroFactura.ANULADA:
            raise Conflicto("Una factura anulada no puede cambiar de estado.")

        entrada = FacturaEstadoSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        nuevo_estado = datos["estado_cobro"]
        motivo = datos.get("motivo")
        referencia_pago = datos.get("referencia_pago")

        with transaction.atomic():
            registrar_motivo(motivo or f"Cambio de estado de factura a {nuevo_estado}")
            factura.estado_cobro = nuevo_estado
            if referencia_pago is not None:
                factura.referencia_pago = referencia_pago.strip() or None
            if motivo is not None:
                factura.motivo_estado = motivo.strip() or None
            if nuevo_estado in {EstadoCobroFactura.EMITIDA, EstadoCobroFactura.PAGADA}:
                if factura.emitida_por_id is None:
                    factura.emitida_por = request.user
            factura.save()

        resumen = VistaFacturasResumen.objects.get(id_envio=envio_id)
        return Response(serializar_factura_resumen(resumen))
