#!/usr/bin/env python3
"""
Auditoría E2E en vivo del stack completo (PostgreSQL + Django + Astro).
Arranca ambos servidores en puertos temporales, verifica login con los 5 roles,
consulta todos los módulos de la API y comprueba que todas las páginas SSR de Astro
respondan HTTP 200 sin errores 500.
"""

import json
import os
from pathlib import Path
import subprocess
import sys
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"

API_PORT = 8011
WEB_PORT = 4322
API_URL = f"http://127.0.0.1:{API_PORT}/api"
WEB_URL = f"http://127.0.0.1:{WEB_PORT}"


def _http(url: str, *, method: str = "GET", body: dict | None = None, token: str | None = None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Accept": "application/json"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.status, raw
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8", errors="replace")


def _esperar_puerto(url: str, nombre: str, intentos: int = 30) -> None:
    for _ in range(intentos):
        try:
            status, _ = _http(url)
            if status < 500:
                return
        except Exception:
            pass
        time.sleep(0.5)
    raise RuntimeError(f"El servidor {nombre} no respondió a tiempo en {url}")


def main() -> int:
    env_web = {
        **os.environ,
        "HOST": "127.0.0.1",
        "PORT": str(WEB_PORT),
        "PUBLIC_API_BASE_URL": API_URL,
    }
    proc_api = subprocess.Popen(
        ["uv", "run", "python", "manage.py", "runserver", f"127.0.0.1:{API_PORT}", "--noreload"],
        cwd=BACKEND_DIR,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    proc_web = subprocess.Popen(
        ["node", "dist/server/entry.mjs"],
        cwd=FRONTEND_DIR,
        env=env_web,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )

    try:
        _esperar_puerto(f"{API_URL}/auth/me/", "Django API")
        _esperar_puerto(f"{WEB_URL}/auth/login", "Astro SSR")

        # 1. Login con los 5 roles
        cuentas = [
            ("admin@logicorp.bo", "admin", "/tablero"),
            ("operador@logicorp.bo", "operador_interno", "/tablero"),
            ("almacen@logicorp.bo", "operador_almacen", "/almacen"),
            ("gerencia@logicorp.bo", "gerente", "/tablero"),
            ("logistica@andinaimport.bo", "cliente", "/cliente"),
        ]
        tokens: dict[str, str] = {}
        for correo, rol_esperado, redir_esperado in cuentas:
            st, raw = _http(
                f"{API_URL}/auth/login/",
                method="POST",
                body={"correo": correo, "password": "demo1234"},
            )
            assert st == 200, f"Login falló para {correo}: HTTP {st} {raw}"
            payload = json.loads(raw)
            assert payload["user"]["rol"] == rol_esperado
            assert payload["redirect_to"] == redir_esperado
            tokens[rol_esperado] = payload["access"]

        # 2. Verificar todos los módulos GET de la API con tokens reales
        rutas_admin = [
            "/tablero/",
            "/solicitudes/",
            "/envios/",
            "/viajes/",
            "/almacen/bahias/",
            "/almacen/colas/",
            "/gps/viajes-activos/",
            "/clientes/",
            "/camiones/",
            "/conductores/",
            "/rutas/",
            "/geocercas/",
            "/usuarios/",
            "/auditoria/",
        ]
        for ruta in rutas_admin:
            st, raw = _http(f"{API_URL}{ruta}", token=tokens["admin"])
            assert st == 200, f"GET {ruta} falló: HTTP {st} {raw[:200]}"

        # 3. Verificar Portal Cliente + aislamiento financiero
        for ruta in ("/cliente/tablero/", "/cliente/viajes-activos/", "/cliente/solicitudes/", "/cliente/envios/"):
            st, raw = _http(f"{API_URL}{ruta}", token=tokens["cliente"])
            assert st == 200, f"GET {ruta} (cliente) falló: HTTP {st} {raw[:200]}"
            for prohibida in ('"pi_usd"', '"costo_interno_base_usd"', '"costo_interno_total_usd"', '"margen_neto_usd"'):
                assert prohibida not in raw, f"Fuga financiera {prohibida} en {ruta}"

        # 4. Verificar todas las páginas SSR de Astro (HTTP 200 sin errores 500)
        paginas = [
            "/auth/login",
            "/auth/register",
            "/tablero",
            "/solicitudes",
            "/envios",
            "/viajes",
            "/almacen",
            "/gps-sim",
            "/catalogos/clientes",
            "/catalogos/camiones",
            "/catalogos/conductores",
            "/catalogos/rutas",
            "/catalogos/usuarios",
            "/catalogos/auditoria",
            "/cliente",
            "/cliente/solicitudes",
            "/cliente/envios",
        ]
        for pag in paginas:
            st, _ = _http(f"{WEB_URL}{pag}")
            assert st == 200, f"Página Astro {pag} devolvió HTTP {st}"

        print(
            f"OK audit_live: 5 roles autenticados, {len(rutas_admin) + 4} endpoints API en vivo "
            f"y {len(paginas)} páginas SSR de Astro respondieron HTTP 200 sin fugas."
        )
        return 0
    finally:
        proc_api.terminate()
        proc_web.terminate()
        proc_api.wait(timeout=5)
        proc_web.wait(timeout=5)


if __name__ == "__main__":
    raise SystemExit(main())
