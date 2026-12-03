# LogiCorp International S.R.L.

Sistema de gestión logística para transporte internacional de carga en el corredor Bolivia - Chile.

## Estructura del repositorio

```text
logicorp/
├── backend/    # Django 5.2 + PostgreSQL + uv (capa de datos, JWT y seed)
├── frontend/   # Astro + SolidJS + BeerCSS + MapLibre (interfaz y Portal Cliente)
├── docs/       # Diccionario de datos, especificación API y diagramas ER en assets/
└── api/        # Colección Bruno de pruebas para las rutas HTTP
```

## Puesta en marcha local

### 1. Backend (`/backend`)

Requisitos: Python 3.11+, [`uv`](https://docs.astral.sh/uv/) y PostgreSQL 15+.

```bash
cd backend
uv sync
cp .env.example .env
createdb logicorp
uv run python manage.py migrate
uv run python manage.py sync_pgviews --force
uv run python manage.py seed
uv run python manage.py runserver 0.0.0.0:8000
```

Detalles de almacenamiento (`/media` local o Supabase S3), opciones de `seed` (`--reset`, `--solo-usuarios`, `--clave`) y pruebas de login en [backend/README.md](backend/README.md).

### 2. Frontend (`/frontend`)

Requisitos: [`bun`](https://bun.sh/).

```bash
cd frontend
bun install
cp .env.example .env
bun run dev
```

Abre `http://localhost:4321/auth/login`. Por defecto `.env` conecta la autenticación (`/auth/login`, `/auth/register`, `/auth/me`, `/auth/logout`) al backend Django (`PUBLIC_AUTH_SOURCE=django`) mientras el resto de módulos usa datos locales (`PUBLIC_DATA_SOURCE=mock`). Más detalles en [frontend/README.md](frontend/README.md).

## Cuentas demo (`demo1234`)

| Correo | Rol | Redirección |
|---|---|---|
| `admin@logicorp.bo` | `admin` | `/tablero` |
| `operador@logicorp.bo` | `operador_interno` | `/tablero` |
| `almacen@logicorp.bo` | `operador_almacen` | `/almacen` |
| `gerencia@logicorp.bo` | `gerente` | `/tablero` |
| `logistica@andinaimport.bo` | `cliente` | `/cliente` |
| `compras@ferreindcbba.bo` | `cliente` | `/cliente` |

## Documentación técnica

- Modelo relacional, 20 tablas, 9 vistas SQL, 27 triggers y funciones PL/pgSQL: [docs/diccionario-datos.md](docs/diccionario-datos.md)
- Contrato HTTP de la API, roles JWT y almacenamiento de archivos: [docs/api-spec.md](docs/api-spec.md)
- Diagramas ER (PlantUML y Mermaid): [docs/assets/](docs/assets/)
