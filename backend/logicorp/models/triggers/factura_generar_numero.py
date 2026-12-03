import pgtrigger

TRG_FACTURA_GENERAR_NUMERO = pgtrigger.Trigger(
    name="factura_generar_numero",
    when=pgtrigger.Before,
    operation=pgtrigger.Insert | pgtrigger.Update,
    func="""
        IF NEW.estado_cobro IN ('Emitida', 'Pagada') THEN
            IF NEW.numero_factura IS NULL OR btrim(NEW.numero_factura) = '' THEN
                NEW.numero_factura := fn_generar_codigo_anual('FAC', 'seq_numero_factura', 4);
            END IF;
            IF NEW.fecha_emision IS NULL THEN
                NEW.fecha_emision := NOW();
            END IF;
        END IF;
        RETURN NEW;
    """,
)
