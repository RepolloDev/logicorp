import pgtrigger

TRG_MOVIMIENTO_ALMACEN_APLICAR = pgtrigger.Trigger(
    name="movimiento_almacen_aplicar",
    when=pgtrigger.After,
    operation=pgtrigger.Insert,
    declare=[
        ("v_envio", "RECORD"),
        ("v_bahia", "RECORD"),
        ("v_dif_peso_pct", "NUMERIC"),
        ("v_en_cuarentena", "BOOLEAN"),
        ("v_motivo", "TEXT"),
    ],
    func="""
        SELECT id_envio, id_viaje, codigo_seguimiento, peso_kg, cantidad_bultos
        INTO v_envio
        FROM envio
        WHERE id_envio = NEW.id_envio;

        IF NEW.id_bahia IS NOT NULL THEN
            SELECT id_bahia, recinto_cfs, codigo_bahia
            INTO v_bahia
            FROM bahia_transito
            WHERE id_bahia = NEW.id_bahia;
        END IF;

        IF NEW.tipo_movimiento IN ('Check-in Origen', 'Check-in Destino') THEN
            v_dif_peso_pct := ABS(NEW.peso_bascula_kg - v_envio.peso_kg) / NULLIF(v_envio.peso_kg, 0);
            v_en_cuarentena := (
                COALESCE(v_dif_peso_pct, 0) > 0.02
                OR NEW.bultos_recibidos <> v_envio.cantidad_bultos
                OR NEW.precinto_intacto = FALSE
            );

            IF v_en_cuarentena THEN
                v_motivo := COALESCE(
                    NULLIF(btrim(NEW.observaciones), ''),
                    CASE
                        WHEN NEW.precinto_intacto = FALSE THEN 'Precinto violado en recepción'
                        WHEN NEW.bultos_recibidos <> v_envio.cantidad_bultos THEN 'Diferencia en conteo de bultos'
                        ELSE 'Variación de peso superior al 2% en báscula'
                    END
                );

                UPDATE bahia_transito
                SET estado = 'Cuarentena'
                WHERE id_bahia = NEW.id_bahia;

                UPDATE envio
                SET estado = 'Cuarentena'
                WHERE id_envio = NEW.id_envio;

                IF NOT EXISTS (
                    SELECT 1 FROM alerta a
                    WHERE a.id_envio = NEW.id_envio
                      AND a.tipo_alerta = 'CuarentenaAlmacen'
                      AND a.resuelta = FALSE
                ) THEN
                    INSERT INTO alerta (
                        id_envio, id_viaje, tipo_alerta, severidad, titulo, mensaje, resuelta, fecha_hora
                    ) VALUES (
                        NEW.id_envio,
                        v_envio.id_viaje,
                        'CuarentenaAlmacen',
                        'Alta',
                        'Cuarentena en Almacén',
                        v_envio.codigo_seguimiento || ' derivado a bahía ' || v_bahia.codigo_bahia || ' en ' || v_bahia.recinto_cfs || ': ' || v_motivo || '.',
                        FALSE,
                        NEW.fecha_hora
                    );
                END IF;

                INSERT INTO hito_seguimiento (
                    id_envio, id_usuario, modulo, origen_hito, descripcion, visible_cliente, fecha_hora
                ) VALUES (
                    NEW.id_envio,
                    NEW.registrado_por,
                    'Almacen',
                    'Automatico',
                    'Carga derivada a Cuarentena en bahía ' || v_bahia.codigo_bahia || ' (' || v_bahia.recinto_cfs || '): ' || v_motivo || '.',
                    TRUE,
                    NEW.fecha_hora
                );
            ELSE
                UPDATE bahia_transito
                SET estado = 'Ocupada'
                WHERE id_bahia = NEW.id_bahia;

                UPDATE envio
                SET estado = CASE
                    WHEN NEW.tipo_movimiento = 'Check-in Origen' THEN 'VerificadoOrigen'
                    ELSE 'EnAlmacen'
                END
                WHERE id_envio = NEW.id_envio;

                INSERT INTO hito_seguimiento (
                    id_envio, id_usuario, modulo, origen_hito, descripcion, visible_cliente, fecha_hora
                ) VALUES (
                    NEW.id_envio,
                    NEW.registrado_por,
                    'Almacen',
                    'Automatico',
                    NEW.tipo_movimiento || ' conforme en bahía ' || v_bahia.codigo_bahia || ' (' || v_bahia.recinto_cfs || ').',
                    TRUE,
                    NEW.fecha_hora
                );
            END IF;

        ELSIF NEW.tipo_movimiento = 'Check-out POD' THEN
            IF NEW.id_bahia IS NOT NULL THEN
                UPDATE bahia_transito
                SET estado = 'Libre'
                WHERE id_bahia = NEW.id_bahia;
            END IF;

            UPDATE envio
            SET estado = 'EntregadoPOD'
            WHERE id_envio = NEW.id_envio;

            UPDATE factura
            SET estado_cobro = 'Emitida',
                fecha_emision = COALESCE(fecha_emision, NEW.fecha_hora),
                emitida_por = COALESCE(emitida_por, NEW.registrado_por)
            WHERE id_envio = NEW.id_envio
              AND estado_cobro = 'Preliminar';

            INSERT INTO hito_seguimiento (
                id_envio, id_usuario, modulo, origen_hito, descripcion, visible_cliente, fecha_hora
            ) VALUES (
                NEW.id_envio,
                NEW.registrado_por,
                'Almacen',
                'Automatico',
                'Entrega final POD confirmada a ' || NEW.receptor_entrega || '. Factura emitida.',
                TRUE,
                NEW.fecha_hora
            );
        END IF;

        RETURN NEW;
    """,
)
