# LogiCorp Frontend

Interfaz web de LogiCorp construida con Astro (SSR Node), SolidJS, BeerCSS, MapLibre GL y `ky`.

## Requisitos

- [`bun`](https://bun.sh/)

## Configuración y arranque

```bash
cd frontend
bun install
cp .env.example .env
bun run dev
```

Servidor de desarrollo en `http://localhost:4321`.

### Variables de entorno (`.env`)

```env
PUBLIC_AUTH_SOURCE=django
PUBLIC_DATA_SOURCE=mock
PUBLIC_API_BASE_URL=http://localhost:8000/api
PUBLIC_MAP_STYLE_URL=
```

- `PUBLIC_AUTH_SOURCE=django`: conecta `/auth/login`, `/auth/register`, verificación de sesión (`/api/auth/me/`) y cierre de sesión con el backend Django JWT. Usa `mock` si quieres trabajar sin servidor backend.
- `PUBLIC_DATA_SOURCE=mock`: mantiene los demás módulos operando con datos locales hasta habilitar sus endpoints en Django.

## Comandos

| Comando | Descripción |
|---|---|
| `bun run dev` | Inicia el servidor de desarrollo en `localhost:4321` |
| `bun run check` | Verifica tipos de Astro y TypeScript |
| `bun run build` | Compila la aplicación SSR en `dist/` |
| `bun run preview` | Sirve la compilación generada en `dist/` |

## Módulos principales (`src/pages/`)

- `/auth/login` y `/auth/register`: inicio de sesión JWT y autoregistro de clientes.
- `/tablero`: KPIs operativos/financieros, mapa de viajes activos y alertas.
- `/solicitudes`, `/envios`, `/viajes`, `/almacen`, `/gps-sim`: operación logística.
- `/catalogos/*`: clientes, camiones, conductores, rutas, geocercas, usuarios y auditoría.
- `/cliente/*`: Portal Cliente aislado por empresa.
