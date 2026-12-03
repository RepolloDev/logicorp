import pgtrigger

TRG_SOLICITUD_GENERAR_CODIGO = pgtrigger.Trigger(
    name="solicitud_generar_codigo",
    when=pgtrigger.Before,
    operation=pgtrigger.Insert,
    func="""
        IF NEW.codigo IS NULL OR btrim(NEW.codigo) = '' THEN
            NEW.codigo := fn_generar_codigo_anual('SOL', 'seq_codigo_solicitud', 3);
        END IF;
        RETURN NEW;
    """,
)
