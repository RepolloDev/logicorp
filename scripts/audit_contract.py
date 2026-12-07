#!/usr/bin/env python3
"""
Auditoría estática de contrato entre /frontend/src y /backend/api.
1. Verifica que no queden restos de mocks (`mockDb`, `MOCK_`, `DATA_SOURCE`, `src/data/mocks`).
2. Extrae cada ruta HTTP invocada en `frontend/src/api/*.ts` y comprueba que Django la resuelva.
"""

from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_SRC = ROOT / "frontend" / "src"

sys.path.insert(0, str(BACKEND_DIR))

import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from django.urls import Resolver404, resolve

PATRONES_PROHIBIDOS = (
    re.compile(r"\bmockDb\b"),
    re.compile(r"\bMOCK_[A-Z_]+\b"),
    re.compile(r"\bDATA_SOURCE\b"),
    re.compile(r"\bPUBLIC_DATA_SOURCE\b"),
)

PATRON_RUTA = re.compile(
    r"apiRequest(?:<[^>]*>)?\(\s*[`\"'](/[^`\"'\?]+)",
)


def auditar_sin_mocks() -> list[str]:
    errores: list[str] = []
    if (FRONTEND_SRC / "data" / "mocks").exists():
        errores.append("Existe la carpeta prohibida frontend/src/data/mocks/")
    if (FRONTEND_SRC / "data" / "mockDb.ts").exists():
        errores.append("Existe el archivo prohibido frontend/src/data/mockDb.ts")

    for archivo in FRONTEND_SRC.rglob("*"):
        if archivo.suffix not in {".ts", ".tsx", ".astro"} or not archivo.is_file():
            continue
        texto = archivo.read_text(encoding="utf-8")
        for patron in PATRONES_PROHIBIDOS:
            if patron.search(texto):
                errores.append(f"Referencia mock prohibida ({patron.pattern}) en {archivo.relative_to(ROOT)}")
    return errores


def auditar_rutas_frontend() -> list[str]:
    errores: list[str] = []
    api_dir = FRONTEND_SRC / "api"
    if not api_dir.exists():
        return ["No existe frontend/src/api/"]

    rutas_encontradas: set[str] = set()
    for archivo in sorted(api_dir.glob("*.ts")):
        texto = archivo.read_text(encoding="utf-8")
        for match in PATRON_RUTA.finditer(texto):
            bruta = match.group(1)
            normalizada = re.sub(r"\$\{[^}]+\}", "1", bruta)
            if not normalizada.endswith("/"):
                normalizada += "/"
            rutas_encontradas.add(f"/api{normalizada}")

    if not rutas_encontradas:
        errores.append("No se detectaron llamadas apiRequest(...) en frontend/src/api/*.ts")
        return errores

    for ruta in sorted(rutas_encontradas):
        try:
            resolve(ruta)
        except Resolver404:
            errores.append(f"Ruta usada por frontend sin resolver en Django: {ruta}")

    print(f"Rutas frontend verificadas contra Django: {len(rutas_encontradas)}")
    return errores


def main() -> int:
    errores = auditar_sin_mocks() + auditar_rutas_frontend()
    if errores:
        print("FALLOS DE CONTRATO:")
        for e in errores:
            print(f"  - {e}")
        return 1
    print("OK audit_contract: cero mocks y 100% de rutas frontend resueltas en Django.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
