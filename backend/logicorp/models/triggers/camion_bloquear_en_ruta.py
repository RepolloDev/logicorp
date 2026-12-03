import pgtrigger

TRG_CAMION_BLOQUEAR_EN_RUTA = pgtrigger.Trigger(
    name="camion_bloquear_en_ruta",
    when=pgtrigger.Before,
    operation=pgtrigger.Update | pgtrigger.Delete,
    func="""
        IF OLD.estado = 'En Ruta'
           AND COALESCE(current_setting('logicorp.interno_viaje', true), '') <> '1' THEN
            RAISE EXCEPTION 'No se puede modificar ni eliminar el camión % mientras está En Ruta.', OLD.placa;
        END IF;
        IF TG_OP = 'DELETE' THEN
            RETURN OLD;
        END IF;
        RETURN NEW;
    """,
)
