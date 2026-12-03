import pgtrigger

TRG_MOVIMIENTO_ALMACEN_VALIDAR = pgtrigger.Trigger(
    name="movimiento_almacen_validar",
    when=pgtrigger.Before,
    operation=pgtrigger.Insert,
    declare=[
        ("v_estado_bahia", "TEXT"),
        ("v_tiene_levante", "BOOLEAN"),
    ],
    func="""
        IF NEW.tipo_movimiento IN ('Check-in Origen', 'Check-in Destino') THEN
            IF NEW.id_bahia IS NULL THEN
                RAISE EXCEPTION 'El movimiento % requiere asignar una bahía CFS.', NEW.tipo_movimiento;
            END IF;

            SELECT b.estado INTO v_estado_bahia
            FROM bahia_transito b
            WHERE b.id_bahia = NEW.id_bahia;

            IF v_estado_bahia <> 'Libre' THEN
                RAISE EXCEPTION 'La bahía seleccionada no está Libre (estado actual: %).', v_estado_bahia;
            END IF;

            IF NEW.peso_bascula_kg IS NULL OR NEW.bultos_recibidos IS NULL OR NEW.precinto_intacto IS NULL THEN
                RAISE EXCEPTION 'El movimiento % exige peso_bascula_kg, bultos_recibidos y precinto_intacto.', NEW.tipo_movimiento;
            END IF;

        ELSIF NEW.tipo_movimiento = 'Check-out POD' THEN
            IF NEW.receptor_entrega IS NULL OR btrim(NEW.receptor_entrega) = '' THEN
                RAISE EXCEPTION 'Check-out POD exige indicar receptor_entrega.';
            END IF;

            IF NEW.ruta_comprobante_entrega IS NULL OR btrim(NEW.ruta_comprobante_entrega) = '' THEN
                RAISE EXCEPTION 'Check-out POD exige adjuntar ruta_comprobante_entrega.';
            END IF;

            SELECT EXISTS (
                SELECT 1 FROM tramite_aduanero ta
                WHERE ta.id_envio = NEW.id_envio
                  AND ta.estado = 'Liberado / Levante'
            ) INTO v_tiene_levante;

            IF NOT v_tiene_levante THEN
                RAISE EXCEPTION 'No se puede completar Check-out POD: el envío no cuenta con levante aduanero.';
            END IF;
        END IF;

        RETURN NEW;
    """,
)
