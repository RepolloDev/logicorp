import pgtrigger

TRG_VIAJE_GENERAR_CODIGO = pgtrigger.Trigger(
    name="viaje_generar_codigo",
    when=pgtrigger.Before,
    operation=pgtrigger.Insert,
    func="""
        IF NEW.codigo IS NULL OR btrim(NEW.codigo) = '' THEN
            NEW.codigo := fn_generar_codigo_viaje();
        END IF;
        RETURN NEW;
    """,
)
