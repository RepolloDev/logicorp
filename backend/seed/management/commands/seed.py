"""
Comando unificado para poblar PostgreSQL con datos variados y consistentes de LogiCorp.

Uso:
    uv run python manage.py seed
    uv run python manage.py seed --reset
    uv run python manage.py seed --solo-usuarios
    uv run python manage.py seed --solo-usuarios --clave mi_clave
"""

from django.core.management.base import BaseCommand
from django.db import connection, transaction

from logicorp.models import Cliente, Geocerca
from seed.scripts import (
    CLAVE_DEMO_DEFAULT,
    poblar_catalogos,
    poblar_operaciones,
    poblar_usuarios,
    verificar_consistencia_bd,
)

TABLAS_LOGICORP = (
    "registro_auditoria",
    "alerta",
    "hito_seguimiento",
    "punto_gps",
    "movimiento_almacen",
    "bahia_transito",
    "tramite_aduanero",
    "factura",
    "gasto_imprevisto",
    "documento_envio",
    "envio",
    "viaje",
    "solicitud_servicio",
    "conductor",
    "camion",
    "ruta_geocerca",
    "ruta",
    "geocerca",
    "usuario",
    "cliente",
)

SECUENCIAS_CODIGOS = (
    "seq_codigo_solicitud",
    "seq_codigo_envio",
    "seq_codigo_viaje",
    "seq_numero_factura",
)


def _limpiar_base_de_datos() -> None:
    tablas_sql = ", ".join(TABLAS_LOGICORP)
    with connection.cursor() as cursor:
        cursor.execute(f"TRUNCATE TABLE {tablas_sql} RESTART IDENTITY CASCADE;")
        for seq in SECUENCIAS_CODIGOS:
            cursor.execute(f"ALTER SEQUENCE {seq} RESTART WITH 1;")


class Command(BaseCommand):
    help = "Pobla PostgreSQL con datos variados y consistentes de LogiCorp (todos los estados y casos)."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Vacía las tablas de logicorp y reinicia las secuencias antes de cargar el seed completo.",
        )
        parser.add_argument(
            "--solo-usuarios",
            action="store_true",
            help="Sincroniza únicamente los 7 usuarios demo (5 roles) y sus clientes vinculados.",
        )
        parser.add_argument(
            "--clave",
            type=str,
            default=CLAVE_DEMO_DEFAULT,
            help=f"Contraseña común para las cuentas demo (por defecto: {CLAVE_DEMO_DEFAULT}).",
        )
        parser.add_argument(
            "--seed",
            type=int,
            default=2026,
            help="Semilla numérica determinista para Faker/random (por defecto: 2026).",
        )

    def handle(self, *args, **options) -> None:
        reset: bool = options["reset"]
        solo_usuarios: bool = options["solo_usuarios"]
        clave: str = options["clave"]
        seed_num: int = options["seed"]

        if solo_usuarios:
            with transaction.atomic():
                usuarios = poblar_usuarios(clave_demo=clave)
            self.stdout.write(
                self.style.SUCCESS(
                    f"Usuarios demo sincronizados ({len(usuarios)} cuentas, clave: '{clave}'):"
                )
            )
            for usuario in usuarios.values():
                estado = "activo" if usuario.activo else "inactivo"
                self.stdout.write(f"  - {usuario.correo} [{usuario.rol}] ({estado})")
            return

        if not reset and (Geocerca.objects.exists() or Cliente.objects.exists()):
            self.stdout.write(
                self.style.WARNING(
                    "La base de datos ya contiene datos de LogiCorp. "
                    "Usa --reset para reiniciar y recargar desde cero."
                )
            )
            return

        with transaction.atomic():
            if reset:
                self.stdout.write("Limpiando tablas de logicorp y reiniciando secuencias...")
                _limpiar_base_de_datos()

            self.stdout.write(f"Poblando catálogos maestros y usuarios (seed={seed_num})...")
            catalogos = poblar_catalogos(clave_demo=clave, seed=seed_num)

            self.stdout.write("Poblando flujo operativo completo (todos los estados y casos)...")
            poblar_operaciones(catalogos, seed=seed_num)

            self.stdout.write("Verificando invariantes, cobertura de estados y las 9 vistas SQL...")
            resumen = verificar_consistencia_bd()

        self.stdout.write(
            self.style.SUCCESS(
                "Seed completado y verificado sin inconsistencias: "
                f"{resumen['geocercas']} geocercas, {resumen['rutas']} rutas, "
                f"{resumen['clientes']} clientes, {resumen['usuarios']} usuarios, "
                f"{resumen['solicitudes']} solicitudes, {resumen['viajes']} viajes, "
                f"{resumen['envios']} envíos, {resumen['facturas']} facturas, "
                f"{resumen['alertas_activas']} alertas activas."
            )
        )
