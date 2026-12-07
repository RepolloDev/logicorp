from rest_framework.response import Response
from rest_framework.views import APIView

from api.core.entradas import MotivoSerializer
from api.core.permisos import ADMIN, GERENTE, OPERADOR_INTERNO, con_roles
from api.tablero import services


class TableroView(APIView):
    """GET /api/tablero/"""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO, GERENTE)]

    def get(self, request):
        return Response(services.obtener_resumen(request.user))


class ResolverAlertaView(APIView):
    """PATCH /api/alertas/{id}/resolver/  body: {motivo}"""

    permission_classes = [con_roles(ADMIN, OPERADOR_INTERNO)]

    def patch(self, request, pk):
        entrada = MotivoSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        alerta = services.resolver_alerta(pk, entrada.validated_data["motivo"], request.user)
        return Response(alerta)
