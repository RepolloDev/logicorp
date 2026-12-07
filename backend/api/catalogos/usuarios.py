"""Catálogo de usuarios y restablecimiento de contraseña (exclusivo para admin)."""

from django.db.models import Q
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from api.core.auditoria import registrar_motivo
from api.core.permisos import ADMIN, con_roles
from api.core.serializers import iso
from logicorp.models import Cliente, RolUsuario, Usuario


def serializar_usuario(u: Usuario) -> dict:
    return {
        "id_usuario": u.id_usuario,
        "id_cliente": u.cliente_id,
        "cliente_razon_social": u.cliente.razon_social if u.cliente_id and u.cliente else None,
        "nombre": u.nombre,
        "correo": u.correo,
        "rol": u.rol,
        "activo": bool(u.activo),
        "creado_en": iso(u.creado_en),
    }


def _obtener_usuario(pk: int) -> Usuario:
    try:
        return Usuario.objects.select_related("cliente").get(pk=pk)
    except Usuario.DoesNotExist:
        raise NotFound("Usuario no encontrado.")


def _resolver_cliente_por_rol(rol: str, id_cliente: int | None) -> Cliente | None:
    if rol == RolUsuario.CLIENTE:
        if id_cliente is None:
            raise serializers.ValidationError(
                {"id_cliente": "Un usuario con rol cliente debe estar vinculado a un cliente."}
            )
        try:
            return Cliente.objects.get(pk=id_cliente)
        except Cliente.DoesNotExist:
            raise serializers.ValidationError({"id_cliente": "El cliente indicado no existe."})
    if id_cliente is not None:
        raise serializers.ValidationError(
            {"id_cliente": "Solo los usuarios con rol cliente pueden vincularse a un cliente."}
        )
    return None


class UsuarioEntradaSerializer(serializers.Serializer):
    nombre = serializers.CharField(max_length=150)
    correo = serializers.EmailField(max_length=150)
    rol = serializers.ChoiceField(choices=RolUsuario.choices)
    id_cliente = serializers.IntegerField(required=False, allow_null=True)
    activo = serializers.BooleanField(required=False, default=True)
    password = serializers.CharField(min_length=4, max_length=128, required=False, write_only=True)

    def validate_nombre(self, value: str) -> str:
        return value.strip()

    def validate_correo(self, value: str) -> str:
        return value.strip().lower()


class ResetPasswordSerializer(serializers.Serializer):
    password_temporal = serializers.CharField(
        min_length=4,
        max_length=128,
        required=False,
        allow_blank=True,
        allow_null=True,
    )


class UsuarioListaView(APIView):
    """GET/POST /api/usuarios/ — solo admin."""

    permission_classes = [con_roles(ADMIN)]

    def get(self, request):
        consulta = Usuario.objects.select_related("cliente").order_by("nombre")
        rol = (request.query_params.get("rol") or "").strip()
        if rol:
            consulta = consulta.filter(rol=rol)
        activo = (request.query_params.get("activo") or "").strip().lower()
        if activo in {"true", "1", "si"}:
            consulta = consulta.filter(activo=True)
        elif activo in {"false", "0", "no"}:
            consulta = consulta.filter(activo=False)
        q = (request.query_params.get("q") or "").strip()
        if q:
            consulta = consulta.filter(Q(nombre__icontains=q) | Q(correo__icontains=q))
        return Response([serializar_usuario(u) for u in consulta])

    def post(self, request):
        entrada = UsuarioEntradaSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        rol = datos["rol"]
        cliente = _resolver_cliente_por_rol(rol, datos.get("id_cliente"))
        password = (datos.get("password") or "").strip()
        if not password:
            if rol == RolUsuario.CLIENTE and cliente and cliente.nit_rut:
                password = cliente.nit_rut
            else:
                raise serializers.ValidationError({"password": "Debes ingresar una contraseña."})

        usuario = Usuario(
            cliente=cliente,
            nombre=datos["nombre"],
            correo=datos["correo"],
            rol=rol,
            activo=datos.get("activo", True),
        )
        usuario.set_password(password)
        usuario.save()
        return Response(serializar_usuario(usuario), status=status.HTTP_201_CREATED)


class UsuarioDetalleView(APIView):
    """GET/PATCH/DELETE /api/usuarios/<id>/ — solo admin."""

    permission_classes = [con_roles(ADMIN)]

    def get(self, request, pk):
        return Response(serializar_usuario(_obtener_usuario(pk)))

    def patch(self, request, pk):
        usuario = _obtener_usuario(pk)
        entrada = UsuarioEntradaSerializer(data=request.data, partial=True)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data

        rol_final = datos.get("rol", usuario.rol)
        id_cliente_final = datos["id_cliente"] if "id_cliente" in datos else usuario.cliente_id
        if "rol" in datos or "id_cliente" in datos:
            usuario.cliente = _resolver_cliente_por_rol(rol_final, id_cliente_final)

        campos_actualizados = []
        if "rol" in datos or "id_cliente" in datos:
            campos_actualizados.append("cliente")

        for campo in ("nombre", "correo", "rol", "activo"):
            if campo in datos:
                setattr(usuario, campo, datos[campo])
                campos_actualizados.append(campo)

        if "password" in datos and datos["password"]:
            usuario.set_password(datos["password"])
            campos_actualizados.append("clave_hash")

        if campos_actualizados:
            usuario.save(update_fields=list(dict.fromkeys(campos_actualizados)))
        return Response(serializar_usuario(_obtener_usuario(usuario.id_usuario)))

    def delete(self, request, pk):
        usuario = _obtener_usuario(pk)
        usuario.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class UsuarioResetPasswordView(APIView):
    """POST /api/usuarios/<id>/reset-password/ — solo admin."""

    permission_classes = [con_roles(ADMIN)]

    def post(self, request, pk):
        usuario = _obtener_usuario(pk)
        entrada = ResetPasswordSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)

        password_temporal = (entrada.validated_data.get("password_temporal") or "").strip()
        if not password_temporal:
            if usuario.rol == RolUsuario.CLIENTE and usuario.cliente and usuario.cliente.nit_rut:
                password_temporal = usuario.cliente.nit_rut
            else:
                raise serializers.ValidationError(
                    {"password_temporal": "Debes indicar una contraseña temporal para este usuario."}
                )

        registrar_motivo("Restablecimiento de contraseña")
        usuario.set_password(password_temporal)
        usuario.save(update_fields=["clave_hash"])

        return Response(
            {
                "id_usuario": usuario.id_usuario,
                "correo": usuario.correo,
                "password_temporal": password_temporal,
                "detail": "Contraseña restablecida correctamente.",
            },
            status=status.HTTP_200_OK,
        )
