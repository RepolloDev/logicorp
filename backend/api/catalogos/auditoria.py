"""Consulta de auditoría del sistema (admin y gerente)."""

from datetime import datetime, time

from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from api.core.permisos import ADMIN, GERENTE, con_roles
from api.core.serializers import iso
from logicorp.models import RegistroAuditoria


def serializar_auditoria(r: RegistroAuditoria) -> dict:
    return {
        "id_auditoria": r.id_auditoria,
        "id_usuario": r.usuario_id,
        "usuario_nombre": r.usuario.nombre if r.usuario_id and r.usuario else None,
        "usuario_correo": r.usuario.correo if r.usuario_id and r.usuario else None,
        "entidad": r.entidad,
        "id_registro": r.id_registro,
        "accion": r.accion,
        "detalle_cambio": r.detalle_cambio,
        "motivo": r.motivo,
        "fecha_hora": iso(r.fecha_hora),
    }


def _parsear_fecha(valor: str, *, fin_del_dia: bool = False) -> datetime:
    dt = parse_datetime(valor)
    if dt is not None:
        return timezone.make_aware(dt) if timezone.is_naive(dt) else dt

    fecha = parse_date(valor)
    if fecha is not None:
        hora = time.max if fin_del_dia else time.min
        return timezone.make_aware(datetime.combine(fecha, hora))

    raise serializers.ValidationError({"detail": f"Fecha inválida: «{valor}». Usa formato ISO 8601."})


class AuditoriaListaView(APIView):
    """GET /api/auditoria/?q=&entidad=&accion=&desde=&hasta= — admin y gerente."""

    permission_classes = [con_roles(ADMIN, GERENTE)]

    def get(self, request):
        consulta = RegistroAuditoria.objects.select_related("usuario").order_by(
            "-fecha_hora",
            "-id_auditoria",
        )

        entidad = (request.query_params.get("entidad") or "").strip()
        if entidad:
            consulta = consulta.filter(entidad__iexact=entidad)

        accion = (request.query_params.get("accion") or "").strip()
        if accion:
            consulta = consulta.filter(accion__iexact=accion)

        desde = (request.query_params.get("desde") or "").strip()
        if desde:
            consulta = consulta.filter(fecha_hora__gte=_parsear_fecha(desde, fin_del_dia=False))

        hasta = (request.query_params.get("hasta") or "").strip()
        if hasta:
            consulta = consulta.filter(fecha_hora__lte=_parsear_fecha(hasta, fin_del_dia=True))

        q = (request.query_params.get("q") or "").strip()
        if q:
            consulta = consulta.filter(
                Q(entidad__icontains=q)
                | Q(id_registro__icontains=q)
                | Q(accion__icontains=q)
                | Q(detalle_cambio__icontains=q)
                | Q(motivo__icontains=q)
                | Q(usuario__nombre__icontains=q)
                | Q(usuario__correo__icontains=q)
            )

        limite_raw = (request.query_params.get("limit") or "").strip()
        limite = 500
        if limite_raw:
            try:
                limite = max(1, min(int(limite_raw), 1000))
            except ValueError:
                raise serializers.ValidationError({"limit": "El parámetro limit debe ser un entero."})

        return Response([serializar_auditoria(r) for r in consulta[:limite]])
