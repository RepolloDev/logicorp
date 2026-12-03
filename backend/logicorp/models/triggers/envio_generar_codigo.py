import pgtrigger

TRG_ENVIO_GENERAR_CODIGO = pgtrigger.Trigger(
    name="envio_generar_codigo",
    when=pgtrigger.Before,
    operation=pgtrigger.Insert,
    func="""
        IF NEW.codigo_seguimiento IS NULL OR btrim(NEW.codigo_seguimiento) = '' THEN
            NEW.codigo_seguimiento := fn_generar_codigo_anual('LGC', 'seq_codigo_envio', 4);
        END IF;
        RETURN NEW;
    """,
)
