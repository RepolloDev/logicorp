import pgtrigger

TRG_ENVIO_VALIDAR_REGLAS = pgtrigger.Trigger(
    name="envio_validar_reglas",
    when=pgtrigger.Before,
    operation=pgtrigger.Insert | pgtrigger.Update,
    declare=[
        ("v_cliente_estado", "TEXT"),
        ("v_viaje", "RECORD"),
        ("v_capacidad_kg", "NUMERIC"),
        ("v_peso_actual", "NUMERIC"),
        ("v_envios_otros", "INTEGER"),
    ],
    func="""
        IF TG_OP = 'INSERT' THEN
            SELECT c.estado INTO v_cliente_estado
            FROM cliente c
            WHERE c.id_cliente = NEW.id_cliente;

            IF v_cliente_estado <> 'Activo' THEN
                RAISE EXCEPTION 'No se puede crear un envío para un cliente en estado %.', v_cliente_estado;
            END IF;
        END IF;

        IF TG_OP = 'UPDATE' AND NEW.estado = 'EnPausa' AND OLD.estado IS DISTINCT FROM 'EnPausa' THEN
            IF OLD.estado NOT IN ('Registrado', 'VerificadoOrigen') THEN
                RAISE EXCEPTION 'Solo se puede pausar un envío en estado Registrado o VerificadoOrigen (actual: %).', OLD.estado;
            END IF;
            NEW.estado_previo_pausa := OLD.estado;
            NEW.id_viaje := NULL;
        ELSIF TG_OP = 'UPDATE' AND OLD.estado = 'EnPausa' AND NEW.estado <> 'EnPausa' THEN
            NEW.estado_previo_pausa := NULL;
        END IF;

        IF NEW.id_viaje IS NOT NULL AND (
            TG_OP = 'INSERT'
            OR NEW.id_viaje IS DISTINCT FROM OLD.id_viaje
            OR NEW.peso_kg IS DISTINCT FROM OLD.peso_kg
        ) THEN
            SELECT v.id_viaje, v.id_ruta, v.id_camion, v.modalidad, v.estado
            INTO v_viaje
            FROM viaje v
            WHERE v.id_viaje = NEW.id_viaje;

            IF v_viaje.estado <> 'Programado' THEN
                RAISE EXCEPTION 'Solo se pueden asignar o modificar envíos en viajes en estado Programado (actual: %).', v_viaje.estado;
            END IF;

            IF v_viaje.id_ruta <> NEW.id_ruta THEN
                RAISE EXCEPTION 'La ruta del envío no coincide con la ruta del viaje seleccionado.';
            END IF;

            IF v_viaje.modalidad = 'FCL' THEN
                IF NEW.modalidad <> 'FCL' THEN
                    RAISE EXCEPTION 'Un viaje FCL solo admite carga en modalidad FCL.';
                END IF;
                SELECT COUNT(*) INTO v_envios_otros
                FROM envio e
                WHERE e.id_viaje = NEW.id_viaje
                  AND (TG_OP = 'INSERT' OR e.id_envio <> NEW.id_envio);
                IF v_envios_otros >= 1 THEN
                    RAISE EXCEPTION 'Un viaje FCL es exclusivo para un único envío.';
                END IF;
            ELSE
                IF NEW.modalidad <> 'LCL' THEN
                    RAISE EXCEPTION 'Un viaje LCL solo admite envíos consolidados en modalidad LCL.';
                END IF;
            END IF;

            SELECT cam.capacidad_kg INTO v_capacidad_kg
            FROM camion cam
            WHERE cam.id_camion = v_viaje.id_camion;

            SELECT COALESCE(SUM(e.peso_kg), 0) INTO v_peso_actual
            FROM envio e
            WHERE e.id_viaje = NEW.id_viaje
              AND (TG_OP = 'INSERT' OR e.id_envio <> NEW.id_envio);

            IF v_peso_actual + NEW.peso_kg > v_capacidad_kg THEN
                RAISE EXCEPTION 'Sobrecarga vehicular: % kg excede la capacidad de % kg del camión asignado.',
                    (v_peso_actual + NEW.peso_kg), v_capacidad_kg;
            END IF;
        END IF;

        RETURN NEW;
    """,
)
