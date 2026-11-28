import json

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.http import JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

User = get_user_model()


def _parse_body(request):
    if request.content_type == "application/json":
        try:
            return json.loads(request.body or "{}")
        except json.JSONDecodeError:
            return None
    return request.POST


def _serialize_user(user):
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
    }


@require_GET
def health(request):
    return JsonResponse({"status": "ok"})


@ensure_csrf_cookie
@require_GET
def csrf(request):
    return JsonResponse({"detail": "ok"})


@require_POST
def register_view(request):
    data = _parse_body(request)
    if data is None:
        return JsonResponse({"error": "JSON inválido"}, status=400)

    username = (data.get("username") or "").strip()
    password = data.get("password") or ""
    email = (data.get("email") or "").strip()

    if not username or not password:
        return JsonResponse({"error": "username y password son requeridos"}, status=400)
    if User.objects.filter(username=username).exists():
        return JsonResponse({"error": "El usuario ya existe"}, status=409)

    user = User.objects.create_user(username=username, password=password, email=email)
    login(request, user)
    return JsonResponse({"user": _serialize_user(user)}, status=201)


@require_POST
def login_view(request):
    data = _parse_body(request)
    if data is None:
        return JsonResponse({"error": "JSON inválido"}, status=400)

    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    user = authenticate(request, username=username, password=password)
    if user is None:
        return JsonResponse({"error": "Credenciales inválidas"}, status=401)

    login(request, user)
    return JsonResponse({"user": _serialize_user(user)})


@require_POST
def logout_view(request):
    logout(request)
    return JsonResponse({"detail": "Sesión cerrada"})


@require_GET
def me_view(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "No autenticado"}, status=401)
    return JsonResponse({"user": _serialize_user(request.user)})
