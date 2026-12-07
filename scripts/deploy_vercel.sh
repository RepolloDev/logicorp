#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.bun/bin:$PATH"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT_DIR/backend/.env.deploy"
BACKEND_PROJECT="${BACKEND_PROJECT:-logicorp-backend}"
FRONTEND_PROJECT="${FRONTEND_PROJECT:-logicorp-frontend}"
RESET_DB=0
SKIP_DB=0

for arg in "$@"; do
  case "$arg" in
    --reset-db) RESET_DB=1 ;;
    --skip-db) SKIP_DB=1 ;;
  esac
done

if ! command -v vercel >/dev/null 2>&1; then
  echo "ERROR: Vercel CLI no está instalada. Instálala con: bun add -g vercel"
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: Falta $ENV_FILE"
  echo "Copia backend/.env.deploy.example a backend/.env.deploy y completa tus credenciales de Supabase."
  exit 1
fi

extraer_url_vercel() {
  local texto="$1"
  local url
  url="$(printf '%s\n' "$texto" | grep -E 'Aliased|Production' | grep -Eo 'https://[a-zA-Z0-9._-]+\.vercel\.app' | tail -n 1 || true)"
  if [[ -z "$url" ]]; then
    url="$(printf '%s\n' "$texto" | grep -Eo 'https://[a-zA-Z0-9._-]+\.vercel\.app' | tail -n 1 || true)"
  fi
  printf '%s' "$url"
}

echo "==> 1) Verificando sesión en Vercel CLI..."
vercel whoami >/dev/null 2>&1 || {
  echo "No has iniciado sesión en Vercel. Ejecuta: vercel login"
  exit 1
}

if [[ "$SKIP_DB" -eq 0 ]]; then
  echo "==> 2) Ejecutando migraciones, vistas SQL y seed contra Supabase..."
  (
    cd "$ROOT_DIR/backend"
    set -a
    # shellcheck disable=SC1090
    source "$ENV_FILE"
    set +a
    if [[ "$RESET_DB" -eq 1 ]]; then
      echo "    Limpiando tablas y vistas previas en esquema public de Supabase..."
      uv run python -c "
import os, django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()
from django.db import connection
with connection.cursor() as cur:
    cur.execute(\"SELECT table_name FROM information_schema.views WHERE table_schema = 'public'\")
    for (v,) in cur.fetchall():
        cur.execute(f'DROP VIEW IF EXISTS public.\"{v}\" CASCADE;')
    cur.execute(\"SELECT tablename FROM pg_tables WHERE schemaname = 'public'\")
    for (t,) in cur.fetchall():
        cur.execute(f'DROP TABLE IF EXISTS public.\"{t}\" CASCADE;')
    cur.execute(\"SELECT sequencename FROM pg_sequences WHERE schemaname = 'public'\")
    for (s,) in cur.fetchall():
        cur.execute(f'DROP SEQUENCE IF EXISTS public.\"{s}\" CASCADE;')
print('    Esquema public limpio.')
"
    fi
    uv run python manage.py migrate --noinput
    uv run python manage.py sync_pgviews
    uv run python manage.py seed --reset
    uv run python manage.py audit_db
  )
else
  echo "==> 2) Saltando migraciones/seed (--skip-db)."
fi

echo "==> 3) Vinculando y desplegando BACKEND como proyecto '${BACKEND_PROJECT}'..."
BACKEND_OUT="$(
  cd "$ROOT_DIR/backend"
  rm -rf .vercel
  vercel link --yes --project "$BACKEND_PROJECT" >&2
  while IFS='=' read -r key value; do
    [[ -z "$key" || "$key" =~ ^# ]] && continue
    vercel env add "$key" --environment production --value "$value" --type config --force --yes >/dev/null
  done < "$ENV_FILE"
  vercel --prod --yes 2>&1 | tee /dev/stderr
)"
BACKEND_URL="$(extraer_url_vercel "$BACKEND_OUT")"
if [[ -z "$BACKEND_URL" ]]; then
  echo "ERROR: No se pudo detectar la URL del backend desde la salida de Vercel."
  exit 1
fi
echo "    Backend URL detectada: ${BACKEND_URL}"

echo "==> 4) Vinculando y desplegando FRONTEND como proyecto '${FRONTEND_PROJECT}'..."
FRONTEND_OUT="$(
  cd "$ROOT_DIR/frontend"
  rm -rf .vercel
  vercel link --yes --project "$FRONTEND_PROJECT" >&2
  vercel env add PUBLIC_API_BASE_URL --environment production --value "${BACKEND_URL}/api" --type config --force --yes >/dev/null
  vercel --prod --yes 2>&1 | tee /dev/stderr
)"
FRONTEND_URL="$(extraer_url_vercel "$FRONTEND_OUT")"
if [[ -z "$FRONTEND_URL" ]]; then
  echo "ERROR: No se pudo detectar la URL del frontend desde la salida de Vercel."
  exit 1
fi
echo "    Frontend URL detectada: ${FRONTEND_URL}"

echo "==> 5) Actualizando CORS_ALLOWED_ORIGINS=${FRONTEND_URL} en '${BACKEND_PROJECT}' y redesplegando..."
(
  cd "$ROOT_DIR/backend"
  vercel env add CORS_ALLOWED_ORIGINS --environment production --value "$FRONTEND_URL" --type config --force --yes >/dev/null
  vercel --prod --yes
)

echo ""
echo "Deploy completado:"
echo "  Backend : ${BACKEND_URL}/api/health/"
echo "  Frontend: ${FRONTEND_URL}"
