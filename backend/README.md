# LogiCorp Backend

Capa de datos, autenticación JWT y semillas de LogiCorp sobre Django 5.2, PostgreSQL y `uv`.

Las apps por defecto de Django que generan tablas de relleno (`auth_*`, `django_admin_*`, `django_session`, `django_content_type`, `token_blacklist_*`) están deshabilitadas. La base de datos contiene únicamente `django_migrations`, las 20 tablas y 9 vistas de `logicorp`.

## Requisitos

- Python 3.11+ y [`uv`](https://docs.astral.sh/uv/)
- PostgreSQL 15+

## 1. Dependencias y variables de entorno

```bash
cd backend
uv sync
cp .env.example .env
```

Edita `.env` con tus credenciales locales de PostgreSQL:

```env
DB_NAME=logicorp
DB_USER=postgres
DB_PASSWORD=postgres
DB_HOST=127.0.0.1
DB_PORT=5432
DB_SSLMODE=disable
DB_CONN_MAX_AGE=0
```

## 2. Almacenamiento de archivos

Por defecto se guarda en disco dentro de `/backend/media/`:

```env
STORAGE_BACKEND=local
MEDIA_ROOT=media
MEDIA_URL=/media/
MAX_UPLOAD_SIZE_MB=5
```

Para usar Supabase Storage (S3 compatible), cambia `STORAGE_BACKEND=supabase` y completa `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_STORAGE_BUCKET_NAME`, `AWS_S3_ENDPOINT_URL` y `AWS_S3_REGION_NAME` en `.env`.

## 3. Montar base de datos y seeds

```bash
createdb logicorp
uv run python manage.py migrate
uv run python manage.py sync_pgviews --force
```

Poblar la base completa (catálogos, usuarios, operaciones, GPS y verificación de todos los estados):

```bash
uv run python manage.py seed
```

Para reiniciar y volver a poblar desde cero:

```bash
uv run python manage.py seed --reset
```

Para sincronizar únicamente los 7 usuarios demo (5 roles, clave por defecto `demo1234`):

```bash
uv run python manage.py seed --solo-usuarios
```

## 4. Levantar servidor y probar login

```bash
uv run python manage.py runserver 0.0.0.0:8000
```

Prueba de inicio de sesión JWT:

```bash
curl -X POST http://127.0.0.1:8000/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"correo": "admin@logicorp.bo", "password": "demo1234"}'
```

Endpoints de autenticación disponibles:

- `POST /api/auth/login/`
- `POST /api/auth/register/`
- `POST /api/auth/refresh/`
- `GET /api/auth/me/`
- `POST /api/auth/logout/`

Cuentas demo (`demo1234`): `admin@logicorp.bo`, `operador@logicorp.bo`, `almacen@logicorp.bo`, `gerencia@logicorp.bo`, `logistica@andinaimport.bo`, `compras@ferreindcbba.bo`.
