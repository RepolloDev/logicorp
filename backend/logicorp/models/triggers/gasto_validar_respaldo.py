import pgtrigger

TRG_GASTO_VALIDAR_RESPALDO = pgtrigger.Trigger(
    name="gasto_validar_respaldo",
    when=pgtrigger.Before,
    operation=pgtrigger.Insert | pgtrigger.Update | pgtrigger.Delete,
    declare=[
        ("v_id_envio", "BIGINT"),
        ("v_estado_cobro", "TEXT"),
    ],
    func="""
        v_id_envio := CASE WHEN TG_OP = 'DELETE' THEN OLD.id_envio ELSE NEW.id_envio END;

        SELECT f.estado_cobro INTO v_estado_cobro
        FROM factura f
        WHERE f.id_envio = v_id_envio;

        IF v_estado_cobro IN ('Pagada', 'Anulada') THEN
            RAISE EXCEPTION 'No se pueden alterar gastos de un envío cuya factura está en estado %.', v_estado_cobro;
        END IF;

        IF TG_OP = 'DELETE' THEN
            RETURN OLD;
        END IF;

        IF NEW.es_facturable_cliente = TRUE
           AND (NEW.ruta_respaldo IS NULL OR btrim(NEW.ruta_respaldo) = '') THEN
            RAISE EXCEPTION 'Todo gasto facturable al cliente exige adjuntar archivo de respaldo (ruta_respaldo).';
        END IF;

        RETURN NEW;
    """,
)
