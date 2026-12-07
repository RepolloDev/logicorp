from rest_framework import serializers

from logicorp.models import RolUsuario, Usuario


def redirect_por_rol(rol: str) -> str:
    if rol == RolUsuario.CLIENTE:
        return "/cliente"
    if rol == RolUsuario.OPERADOR_ALMACEN:
        return "/almacen"
    return "/tablero"


def serializar_sesion_usuario(usuario: Usuario) -> dict:
    return {
        "id_usuario": usuario.id_usuario,
        "nombre": usuario.nombre,
        "correo": usuario.correo,
        "rol": usuario.rol,
        "id_cliente": usuario.cliente_id,
    }


class LoginSerializer(serializers.Serializer):
    correo = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)


class RegisterClienteSerializer(serializers.Serializer):
    razon_social = serializers.CharField(max_length=150)
    nit_rut = serializers.CharField(max_length=30)
    telefono = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    direccion = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    nombre = serializers.CharField(max_length=150)
    correo = serializers.EmailField(max_length=150)
    password = serializers.CharField(write_only=True, min_length=6, trim_whitespace=False)


class RefreshSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField(required=False, allow_blank=True)
