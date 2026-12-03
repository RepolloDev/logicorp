from django.apps import AppConfig


class LogicorpConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "logicorp"
    verbose_name = "LogiCorp Datos"

    def ready(self) -> None:
        # Unifica el autodetector de django-pgtrigger con el de django-pgviews-redux
        # para que makemigrations y migrate detecten triggers y vistas en conjunto.
        from django_pgviews.db.migrations.autodetector import PGViewsAutodetector
        from django_pgviews.management.commands import (
            makemigrations as pgviews_makemigrations,
            migrate as pgviews_migrate,
        )
        from pgtrigger import migrations as pgtrigger_migrations

        class CombinedPGAutodetector(
            pgtrigger_migrations.MigrationAutodetectorMixin,
            PGViewsAutodetector,
        ):
            pass

        pgviews_makemigrations.Command.autodetector = CombinedPGAutodetector
        pgviews_migrate.Command.autodetector = CombinedPGAutodetector
