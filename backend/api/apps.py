from django.apps import AppConfig


class ApiConfig(AppConfig):
    """App que agrupa toda la API HTTP de negocio. No define tablas propias."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "api"
    verbose_name = "LogiCorp API"
