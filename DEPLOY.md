# Deploy local por CLI (Vercel + Supabase)

Guía para desplegar LogiCorp (Django + Astro SSR) desde tu máquina sin conectar el repositorio a GitHub.

## 1. Requisitos previos (una sola vez)

1. Instala Vercel CLI e inicia sesión:
   ```bash
   bun add -g vercel
   vercel login
   ```
2. En tu proyecto de **Supabase** asegúrate de tener:
   - **Base de datos PostgreSQL**: copia los datos de **Connect -> Transaction pooler (puerto 6543)** (`DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=postgres`).
   - **Storage S3**:
     1. Crea un bucket privado llamado `logicorp-archivos` (en *Storage -> New bucket*, deja *Public bucket* desactivado).
     2. En *Project Settings -> Storage -> S3 Access Keys*, genera una clave (`AWS_ACCESS_KEY_ID` y `AWS_SECRET_ACCESS_KEY`) y copia el *Endpoint URL* (`https://<project-ref>.storage.supabase.co/storage/v1/s3`) y la *Region*.

## 2. Configura `backend/.env.deploy`

Copia la plantilla y rellena tus credenciales reales:

```bash
cp backend/.env.deploy.example backend/.env.deploy
```

Genera una `DJANGO_SECRET_KEY` segura:

```bash
cd backend && uv run python -c "import secrets; print(secrets.token_urlsafe(50))"
```

> Nota: `backend/.env.deploy` está ignorado por `.gitignore` y `.vercelignore`, nunca se sube a Git ni al paquete de Vercel.

## 3. Ejecuta el deploy por CLI

```bash
chmod +x scripts/deploy_vercel.sh
./scripts/deploy_vercel.sh
```

El script hace todo en orden:
1. Aplica `migrate`, `sync_pgviews`, `seed --reset` y `audit_db` contra tu PostgreSQL en Supabase.
2. Vincula y sube las variables de `backend/.env.deploy` a Vercel y despliega `backend/` (`vercel --prod`).
3. Despliega `frontend/` (`vercel --prod`) apuntando `PUBLIC_API_BASE_URL` al backend desplegado.
4. Actualiza `CORS_ALLOWED_ORIGINS` en el backend con la URL real del frontend y redespliega.

## 4. Verificación post-deploy

- Salud del backend: `curl https://<tu-backend>.vercel.app/api/health/` -> `{"status": "ok", "service": "logicorp-api"}`
- Abre `https://<tu-frontend>.vercel.app/auth/login` e inicia sesión con cualquiera de las cuentas demo (clave `demo1234`):
  - `admin@logicorp.bo`
  - `operador@logicorp.bo`
  - `almacen@logicorp.bo`
  - `gerencia@logicorp.bo`
  - `logistica@andinaimport.bo`
