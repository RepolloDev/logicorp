from django.urls import path

from autenticacion.views import (
    LoginView,
    LogoutView,
    MeView,
    RefreshTokenView,
    RegisterClienteView,
)

urlpatterns = [
    path("login/", LoginView.as_view(), name="auth-login"),
    path("register/", RegisterClienteView.as_view(), name="auth-register"),
    path("refresh/", RefreshTokenView.as_view(), name="auth-refresh"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
]
