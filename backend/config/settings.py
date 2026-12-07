import os
from datetime import timedelta
from pathlib import Path

from corsheaders.defaults import default_headers
from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

SECRET_KEY = os.environ.get(
    "DJANGO_SECRET_KEY",
    "django-insecure-logicorp-local-dev-key",
)
DEBUG = os.environ.get("DJANGO_DEBUG", "True").lower() in {"1", "true", "yes"}

# La SECRET_KEY también firma los JWT: en producción no puede ser la de desarrollo.
if not DEBUG and SECRET_KEY.startswith("django-insecure"):
    raise ImproperlyConfigured("Define DJANGO_SECRET_KEY en .env antes de usar DJANGO_DEBUG=False.")
ALLOWED_HOSTS = [
    h.strip()
    for h in os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
    if h.strip()
]
if os.environ.get("VERCEL") == "1" and ".vercel.app" not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(".vercel.app")

# Solo apps necesarias: evita tablas de relleno de Django (auth_*, django_admin_*, django_session, contenttypes)
INSTALLED_APPS = [
    "corsheaders",
    "rest_framework",
    "pgtrigger",
    "django_pgviews",
    "logicorp",
    "api",
    "seed",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "logicorp.middleware.AuditoriaContextMiddleware",
]

ROOT_URLCONF = "config.urls"
TEMPLATES = []
WSGI_APPLICATION = "config.wsgi.application"

# Base de datos PostgreSQL (local por defecto; compatible con Supabase Pooler)
DB_SSLMODE = os.environ.get("DB_SSLMODE", "disable")
DB_CONN_MAX_AGE = int(os.environ.get("DB_CONN_MAX_AGE", "0"))

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("DB_NAME", "logicorp"),
        "USER": os.environ.get("DB_USER", "postgres"),
        "PASSWORD": os.environ.get("DB_PASSWORD", "postgres"),
        "HOST": os.environ.get("DB_HOST", "127.0.0.1"),
        "PORT": os.environ.get("DB_PORT", "5432"),
        "ATOMIC_REQUESTS": True,
        "CONN_MAX_AGE": DB_CONN_MAX_AGE,
        "DISABLE_SERVER_SIDE_CURSORS": DB_CONN_MAX_AGE == 0,
        "OPTIONS": {
            "sslmode": DB_SSLMODE,
        },
    }
}

PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher",
]

LANGUAGE_CODE = "es-bo"
TIME_ZONE = "America/La_Paz"
USE_I18N = True
USE_TZ = True

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Almacenamiento híbrido de archivos: local en /media o Supabase S3 por .env
STORAGE_BACKEND = os.environ.get("STORAGE_BACKEND", "local").strip().lower()
MEDIA_ROOT = BASE_DIR / os.environ.get("MEDIA_ROOT", "media")
MEDIA_URL = os.environ.get("MEDIA_URL", "/media/")
MAX_UPLOAD_SIZE_MB = int(os.environ.get("MAX_UPLOAD_SIZE_MB", "5"))
MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024

if STORAGE_BACKEND == "supabase":
    STORAGES = {
        "default": {
            "BACKEND": "storages.backends.s3.S3Storage",
            "OPTIONS": {
                "access_key": os.environ.get("AWS_ACCESS_KEY_ID", ""),
                "secret_key": os.environ.get("AWS_SECRET_ACCESS_KEY", ""),
                "bucket_name": os.environ.get("AWS_STORAGE_BUCKET_NAME", "logicorp-archivos"),
                "endpoint_url": os.environ.get("AWS_S3_ENDPOINT_URL", ""),
                "region_name": os.environ.get("AWS_S3_REGION_NAME", "us-east-1"),
                "querystring_auth": True,
                "querystring_expire": int(os.environ.get("AWS_QUERYSTRING_EXPIRE", "300")),
                "default_acl": None,
                "file_overwrite": False,
            },
        },
    }
else:
    STORAGES = {
        "default": {
            "BACKEND": "django.core.files.storage.FileSystemStorage",
            "OPTIONS": {
                "location": str(MEDIA_ROOT),
                "base_url": MEDIA_URL,
            },
        },
    }

# CORS y Django REST Framework + JWT stateless sobre logicorp.models.Usuario
CORS_ALLOWED_ORIGINS = [
    o.strip()
    for o in os.environ.get(
        "CORS_ALLOWED_ORIGINS",
        "http://localhost:4321,http://127.0.0.1:4321",
    ).split(",")
    if o.strip()
]

CORS_ALLOW_HEADERS = (
    *default_headers,
    "x-auth-retried",
    "x-audit-reason",
    "x-gps-api-key",
)

CORS_EXPOSE_HEADERS = [
    "Content-Disposition",
]

REST_FRAMEWORK = {
    "EXCEPTION_HANDLER": "api.core.exceptions.manejador_excepciones",
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "api.auth.jwt.LogicorpJWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticated",
    ),
    "DEFAULT_RENDERER_CLASSES": (
        "rest_framework.renderers.JSONRenderer",
    ),
    "UNAUTHENTICATED_USER": None,
    "UNAUTHENTICATED_TOKEN": None,
}

JWT_CONFIG = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=int(os.environ.get("JWT_ACCESS_MINUTES", "30"))),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=int(os.environ.get("JWT_REFRESH_DAYS", "7"))),
}

GPS_API_KEY = os.environ.get("GPS_API_KEY", "")
