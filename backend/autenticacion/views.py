from django.db import transaction
from rest_framework import status
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from autenticacion.jwt import crear_tokens_para_usuario, decodificar_token, renovar_tokens
from autenticacion.serializers import (
    LoginSerializer,
    LogoutSerializer,
    RefreshSerializer,
    RegisterClienteSerializer,
    redirect_por_rol,
    serializar_sesion_usuario,
)
from logicorp.middleware import fijar_usuario_auditoria
from logicorp.models import Cliente, EstadoCliente, RolUsuario, Usuario


class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        correo = serializer.validated_data["correo"].strip().lower()
        password = serializer.validated_data["password"]

        usuario = Usuario.objects.select_related("cliente").filter(correo__iexact=correo).first()
        if usuario is None or not usuario.check_password(password):
            return Response(
                {"detail": "Correo o contraseña incorrectos."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        if not usuario.activo:
            return Response(
                {"detail": "La cuenta de usuario está inactiva."},
                status=status.HTTP_403_FORBIDDEN,
            )

        tokens = crear_tokens_para_usuario(usuario)
        return Response(
            {
                **tokens,
                "user": serializar_sesion_usuario(usuario),
                "redirect_to": redirect_por_rol(usuario.rol),
            },
            status=status.HTTP_200_OK,
        )


class RegisterClienteView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = RegisterClienteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        datos = serializer.validated_data

        correo = datos["correo"].strip().lower()
        nit_rut = datos["nit_rut"].strip()

        if Usuario.objects.filter(correo__iexact=correo).exists() or Cliente.objects.filter(
            nit_rut__iexact=nit_rut
        ).exists():
            return Response(
                {"detail": "El correo o NIT/RUT ya está registrado."},
                status=status.HTTP_409_CONFLICT,
            )

        with transaction.atomic():
            fijar_usuario_auditoria(motivo="Autoregistro de cliente desde API")
            cliente = Cliente.objects.create(
                razon_social=datos["razon_social"].strip(),
                nit_rut=nit_rut,
                telefono=datos["telefono"].strip() or None,
                correo_contacto=correo,
                direccion=datos["direccion"].strip() or None,
                estado=EstadoCliente.ACTIVO,
            )
            usuario = Usuario(
                cliente=cliente,
                nombre=datos["nombre"].strip(),
                correo=correo,
                rol=RolUsuario.CLIENTE,
                activo=True,
            )
            usuario.set_password(datos["password"])
            usuario.save()

        tokens = crear_tokens_para_usuario(usuario)
        return Response(
            {
                **tokens,
                "user": serializar_sesion_usuario(usuario),
                "redirect_to": redirect_por_rol(usuario.rol),
            },
            status=status.HTTP_201_CREATED,
        )


class RefreshTokenView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = RefreshSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            tokens = renovar_tokens(serializer.validated_data["refresh"])
        except AuthenticationFailed as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_401_UNAUTHORIZED)
        return Response(tokens, status=status.HTTP_200_OK)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(serializar_sesion_usuario(request.user), status=status.HTTP_200_OK)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        refresh_str = serializer.validated_data.get("refresh", "")
        if refresh_str:
            try:
                decodificar_token(refresh_str, expected_type="refresh")
            except AuthenticationFailed:
                return Response(
                    {"detail": "Token de refresco inválido."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        return Response({"ok": True}, status=status.HTTP_200_OK)
