from django.db import migrations

from logicorp.models.functions import (
    SQL_CREAR_SECUENCIAS_Y_FUNCIONES,
    SQL_ELIMINAR_SECUENCIAS_Y_FUNCIONES,
)


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.RunSQL(
            sql=SQL_CREAR_SECUENCIAS_Y_FUNCIONES,
            reverse_sql=SQL_ELIMINAR_SECUENCIAS_Y_FUNCIONES,
        ),
    ]
