import pgtrigger

TRG_CONDUCTOR_BLOQUEAR_EN_RUTA = pgtrigger.Trigger(
    name="conductor_bloquear_en_ruta",
    when=pgtrigger.Before,
    operation=pgtrigger.Update | pgtrigger.Delete,
    func="""
        IF EXISTS (
            SELECT 1 FROM viaje v
            WHERE v.id_conductor = OLD.id_conductor
              AND v.estado = 'En Ruta'
        ) THEN
            RAISE EXCEPTION 'No se puede modificar ni eliminar al conductor % mientras conduce un viaje En Ruta.', OLD.nombre_completo;
        END IF;
        IF TG_OP = 'DELETE' THEN
            RETURN OLD;
        END IF;
        RETURN NEW;
    """,
)
