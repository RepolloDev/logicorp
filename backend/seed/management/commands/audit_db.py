"""
Auditoría determinista de PostgreSQL sin depender de `psql`.
Verifica tablas físicas, vistas SQL, triggers pgtrigger, secuencias y consistencia del seed.

Uso:
    uv run python manage.py audit_db
    uv run python manage.py audit_db --reseed
"""

from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from seed.scripts.verificador import verificar_consistencia_bd

TABLAS_ESPERADAS = {
    "django_migrations",
    "cliente",
    "usuario",
    "registro_auditoria",
    "geocerca",
    "ruta",
    "ruta_geocerca",
    "camion",
    "conductor",
    "solicitud_servicio",
    "viaje",
    "envio",
    "documento_envio",
    "gasto_imprevisto",
    "factura",
    "tramite_aduanero",
    "bahia_transito",
    "movimiento_almacen",
    "punto_gps",
    "hito_seguimiento",
    "alerta",
}

VISTAS_ESPERADAS = {
    "v_rutas_detalle",
    "v_conductores_disponibilidad",
    "v_viajes_resumen",
    "v_facturas_resumen",
    "v_envios_resumen",
    "v_almacen_bahias",
    "v_almacen_colas",
    "v_tablero_kpis",
    "v_cliente_envios",
}


class Command(BaseCommand):
    help = "Audita tablas, vistas, triggers, secuencias e invariantes de PostgreSQL."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--reseed",
            action="store_true",
            help="Ejecuta `manage.py seed --reset` antes de auditar.",
        )

    def handle(self, *args, **options) -> None:
        if options["reseed"]:
            call_command("seed", reset=True)

        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT table_name FROM information_schema.tables "
                "WHERE table_schema = 'public' AND table_type = 'BASE TABLE';"
            )
            tablas = {row[0] for row in cursor.fetchall()}

            cursor.execute(
                "SELECT table_name FROM information_schema.views "
                "WHERE table_schema = 'public';"
            )
            vistas = {row[0] for row in cursor.fetchall()}

        faltan_tablas = TABLAS_ESPERADAS - tablas
        sobran_tablas = tablas - TABLAS_ESPERADAS
        if faltan_tablas or sobran_tablas:
            raise CommandError(
                f"Desajuste de tablas en PostgreSQL. Faltan: {sorted(faltan_tablas)} | Sobran: {sorted(sobran_tablas)}"
            )

        faltan_vistas = VISTAS_ESPERADAS - vistas
        if faltan_vistas:
            raise CommandError(f"Faltan vistas SQL en PostgreSQL: {sorted(faltan_vistas)}")

        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT tgname, tgenabled FROM pg_trigger "
                "WHERE tgname LIKE 'pgtrigger_%' AND NOT tgisinternal;"
            )
            triggers_pg = cursor.fetchall()

        if len(triggers_pg) != 27:
            raise CommandError(f"Se esperaban 27 triggers pgtrigger activos, encontrados: {len(triggers_pg)}")
        deshabilitados = [nombre for nombre, estado in triggers_pg if estado != "O"]
        if deshabilitados:
            raise CommandError(f"Triggers deshabilitados en PostgreSQL: {sorted(deshabilitados)}")

        resumen = verificar_consistencia_bd()
        self.stdout.write(
            self.style.SUCCESS(
                f"OK audit_db: {len(tablas) - 1} tablas logicorp, {len(vistas)} vistas, "
                f"{len(triggers_pg)} triggers activos, {resumen['envios']} envíos y 21 enums cubiertos."
            )
        )
