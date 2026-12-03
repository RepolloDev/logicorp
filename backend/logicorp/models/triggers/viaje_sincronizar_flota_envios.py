import pgtrigger

TRG_VIAJE_SINCRONIZAR_FLOTA_Y_ENVIOS = pgtrigger.Trigger(
    name="viaje_sincronizar_flota_envios",
    when=pgtrigger.After,
    operation=pgtrigger.UpdateOf("estado"),
    condition=pgtrigger.Condition("OLD.estado IS DISTINCT FROM NEW.estado"),
    declare=[
        ("v_geo_origen", "RECORD"),
        ("v_envio", "RECORD"),
        ("v_bahia_id", "BIGINT"),
    ],
    func="""
        IF OLD.estado = 'Programado' AND NEW.estado = 'En Ruta' THEN
            PERFORM set_config('logicorp.interno_viaje', '1', true);

            UPDATE camion
            SET estado = 'En Ruta'
            WHERE id_camion = NEW.id_camion;

            FOR v_envio IN
                SELECT id_envio, estado
                FROM envio
                WHERE id_viaje = NEW.id_viaje
            LOOP
                IF v_envio.estado IN ('Registrado', 'VerificadoOrigen') THEN
                    UPDATE envio
                    SET estado = 'EnTransito'
                    WHERE id_envio = v_envio.id_envio;
                END IF;

                SELECT m.id_bahia INTO v_bahia_id
                FROM movimiento_almacen m
                JOIN bahia_transito b ON b.id_bahia = m.id_bahia
                WHERE m.id_envio = v_envio.id_envio
                  AND m.tipo_movimiento = 'Check-in Origen'
                  AND b.estado = 'Ocupada'
                ORDER BY m.fecha_hora DESC, m.id_movimiento DESC
                LIMIT 1;

                IF v_bahia_id IS NOT NULL THEN
                    UPDATE bahia_transito
                    SET estado = 'Libre'
                    WHERE id_bahia = v_bahia_id;

                    INSERT INTO movimiento_almacen (
                        id_envio, id_bahia, tipo_movimiento, observaciones, fecha_hora
                    ) VALUES (
                        v_envio.id_envio,
                        v_bahia_id,
                        'Salida a Ruta',
                        'Liberación automática de bahía por inicio de viaje ' || NEW.codigo || '.',
                        NOW()
                    );
                END IF;

                INSERT INTO hito_seguimiento (
                    id_envio, id_usuario, modulo, origen_hito, descripcion, visible_cliente, fecha_hora
                ) VALUES (
                    v_envio.id_envio,
                    NULL,
                    'Transporte',
                    'Automatico',
                    'Despacho iniciado en viaje ' || NEW.codigo || ' (CRT ' || NEW.nro_crt || ').',
                    TRUE,
                    NOW()
                );
            END LOOP;

            SELECT g.latitud_centro, g.longitud_centro
            INTO v_geo_origen
            FROM ruta_geocerca rg
            JOIN geocerca g ON g.id_geocerca = rg.id_geocerca
            WHERE rg.id_ruta = NEW.id_ruta
            ORDER BY rg.orden ASC
            LIMIT 1;

            IF v_geo_origen.latitud_centro IS NOT NULL THEN
                INSERT INTO punto_gps (
                    id_viaje, latitud, longitud, velocidad_kmh, marca_tiempo
                ) VALUES (
                    NEW.id_viaje,
                    v_geo_origen.latitud_centro,
                    v_geo_origen.longitud_centro,
                    0,
                    LEAST(NEW.fecha_salida, NOW())
                );
            END IF;

        ELSIF OLD.estado = 'En Ruta' AND NEW.estado = 'Finalizado' THEN
            PERFORM set_config('logicorp.interno_viaje', '1', true);

            UPDATE camion
            SET estado = 'Disponible'
            WHERE id_camion = NEW.id_camion;

            INSERT INTO hito_seguimiento (
                id_envio, id_usuario, modulo, origen_hito, descripcion, visible_cliente, fecha_hora
            )
            SELECT e.id_envio, NULL, 'Transporte', 'Automatico',
                   'Viaje ' || NEW.codigo || ' finalizado y unidad liberada.',
                   TRUE, NOW()
            FROM envio e
            WHERE e.id_viaje = NEW.id_viaje;

        ELSIF OLD.estado = 'Programado' AND NEW.estado = 'Cancelado' THEN
            IF NEW.motivo_cancelacion IS NULL OR btrim(NEW.motivo_cancelacion) = '' THEN
                RAISE EXCEPTION 'Debe indicar motivo_cancelacion al cancelar un viaje.';
            END IF;

            UPDATE envio
            SET id_viaje = NULL
            WHERE id_viaje = NEW.id_viaje;
        END IF;

        RETURN NEW;
    """,
)
