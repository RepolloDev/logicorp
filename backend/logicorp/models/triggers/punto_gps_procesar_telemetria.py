import pgtrigger

TRG_PUNTO_GPS_PROCESAR_TELEMETRIA = pgtrigger.Trigger(
    name="punto_gps_procesar_telemetria",
    when=pgtrigger.After,
    operation=pgtrigger.Insert,
    declare=[
        ("v_viaje", "RECORD"),
        ("v_prev_geocerca", "BIGINT"),
        ("v_geo_nueva", "RECORD"),
        ("v_geo_previa", "RECORD"),
        ("v_geo_destino_id", "BIGINT"),
        ("v_envio", "RECORD"),
        ("v_ultimo_movimiento", "TIMESTAMPTZ"),
        ("v_inicio_detencion", "TIMESTAMPTZ"),
        ("v_tipo_doc", "TEXT"),
        ("v_nro_doc", "TEXT"),
    ],
    func="""
        SELECT id_viaje, id_ruta, codigo, estado
        INTO v_viaje
        FROM viaje
        WHERE id_viaje = NEW.id_viaje;

        IF v_viaje.estado <> 'En Ruta' THEN
            RETURN NEW;
        END IF;

        SELECT p.id_geocerca
        INTO v_prev_geocerca
        FROM punto_gps p
        WHERE p.id_viaje = NEW.id_viaje
          AND p.id_punto <> NEW.id_punto
        ORDER BY p.marca_tiempo DESC, p.id_punto DESC
        LIMIT 1;

        IF v_prev_geocerca IS DISTINCT FROM NEW.id_geocerca THEN
            IF v_prev_geocerca IS NOT NULL THEN
                SELECT codigo, nombre_zona INTO v_geo_previa
                FROM geocerca WHERE id_geocerca = v_prev_geocerca;

                INSERT INTO hito_seguimiento (
                    id_envio, id_usuario, modulo, origen_hito, descripcion, visible_cliente, fecha_hora
                )
                SELECT e.id_envio, NULL, 'GPS', 'Automatico',
                       'Salida de geocerca ' || v_geo_previa.nombre_zona || ' (' || v_geo_previa.codigo || ') en viaje ' || v_viaje.codigo || '.',
                       TRUE, NEW.marca_tiempo
                FROM envio e
                WHERE e.id_viaje = NEW.id_viaje;
            END IF;

            IF NEW.id_geocerca IS NOT NULL THEN
                SELECT id_geocerca, codigo, nombre_zona, tipo_zona
                INTO v_geo_nueva
                FROM geocerca
                WHERE id_geocerca = NEW.id_geocerca;

                SELECT rg.id_geocerca INTO v_geo_destino_id
                FROM ruta_geocerca rg
                WHERE rg.id_ruta = v_viaje.id_ruta
                ORDER BY rg.orden DESC
                LIMIT 1;

                FOR v_envio IN
                    SELECT id_envio, codigo_seguimiento, tipo_operacion, estado
                    FROM envio
                    WHERE id_viaje = NEW.id_viaje
                LOOP
                    INSERT INTO hito_seguimiento (
                        id_envio, id_usuario, modulo, origen_hito, descripcion, visible_cliente, fecha_hora
                    ) VALUES (
                        v_envio.id_envio,
                        NULL,
                        'GPS',
                        'Automatico',
                        'Ingreso a geocerca ' || v_geo_nueva.nombre_zona || ' (' || v_geo_nueva.codigo || ') en viaje ' || v_viaje.codigo || '.',
                        TRUE,
                        NEW.marca_tiempo
                    );

                    IF v_geo_nueva.tipo_zona = 'Frontera' OR v_geo_nueva.codigo LIKE 'ADU-%' THEN
                        IF v_envio.estado = 'EnTransito' THEN
                            UPDATE envio
                            SET estado = 'EnAduana'
                            WHERE id_envio = v_envio.id_envio;
                        END IF;

                        v_tipo_doc := CASE
                            WHEN v_envio.tipo_operacion = 'Exportacion' THEN 'DEX'
                            ELSE 'DIM'
                        END;
                        v_nro_doc := v_tipo_doc || '-' || to_char(NEW.marca_tiempo AT TIME ZONE 'America/La_Paz', 'YYYY') || '-' || lpad(v_envio.id_envio::TEXT, 4, '0');

                        INSERT INTO tramite_aduanero (
                            id_envio, aduana, tipo_documento, nro_documento, canal, estado, fecha_ingreso
                        ) VALUES (
                            v_envio.id_envio,
                            v_geo_nueva.nombre_zona,
                            v_tipo_doc,
                            v_nro_doc,
                            'Pendiente',
                            CASE
                                WHEN v_geo_nueva.codigo LIKE 'ADU-%' THEN 'En Recinto'
                                ELSE 'En Transito Aduanero'
                            END,
                            NEW.marca_tiempo
                        )
                        ON CONFLICT (id_envio) DO UPDATE
                        SET aduana = EXCLUDED.aduana,
                            estado = CASE
                                WHEN tramite_aduanero.estado = 'Liberado / Levante' THEN tramite_aduanero.estado
                                WHEN v_geo_nueva.codigo LIKE 'ADU-%' THEN 'En Recinto'
                                ELSE tramite_aduanero.estado
                            END;
                    END IF;

                    IF v_geo_nueva.tipo_zona = 'Almacen' AND v_geo_nueva.id_geocerca = v_geo_destino_id THEN
                        INSERT INTO hito_seguimiento (
                            id_envio, id_usuario, modulo, origen_hito, descripcion, visible_cliente, fecha_hora
                        ) VALUES (
                            v_envio.id_envio,
                            NULL,
                            'Almacen',
                            'Automatico',
                            'Arribo vehicular detectado en almacén destino ' || v_geo_nueva.nombre_zona || '; listo para recepción en bahía CFS.',
                            TRUE,
                            NEW.marca_tiempo
                        );
                    END IF;
                END LOOP;
            END IF;
        END IF;

        IF NEW.velocidad_kmh = 0 THEN
            SELECT MAX(p.marca_tiempo)
            INTO v_ultimo_movimiento
            FROM punto_gps p
            WHERE p.id_viaje = NEW.id_viaje
              AND p.marca_tiempo <= NEW.marca_tiempo
              AND p.velocidad_kmh > 0;

            SELECT MIN(p.marca_tiempo)
            INTO v_inicio_detencion
            FROM punto_gps p
            WHERE p.id_viaje = NEW.id_viaje
              AND p.velocidad_kmh = 0
              AND (v_ultimo_movimiento IS NULL OR p.marca_tiempo > v_ultimo_movimiento);

            IF v_inicio_detencion IS NOT NULL
               AND EXTRACT(EPOCH FROM (NEW.marca_tiempo - v_inicio_detencion)) >= 1800 THEN
                IF NOT EXISTS (
                    SELECT 1 FROM alerta a
                    WHERE a.id_viaje = NEW.id_viaje
                      AND a.tipo_alerta = 'DetencionProlongada'
                      AND a.resuelta = FALSE
                ) THEN
                    INSERT INTO alerta (
                        id_viaje, tipo_alerta, severidad, titulo, mensaje, latitud, longitud, resuelta, fecha_hora
                    ) VALUES (
                        NEW.id_viaje,
                        'DetencionProlongada',
                        'Alta',
                        'Detención prolongada en ruta',
                        'Viaje ' || v_viaje.codigo || ' registra velocidad 0 km/h por más de 30 minutos.',
                        NEW.latitud,
                        NEW.longitud,
                        FALSE,
                        NEW.marca_tiempo
                    );
                END IF;
            END IF;
        END IF;

        IF COALESCE(NEW.desvio_km, 0) >= 15 THEN
            IF NOT EXISTS (
                SELECT 1 FROM alerta a
                WHERE a.id_viaje = NEW.id_viaje
                  AND a.tipo_alerta = 'BloqueoVial'
                  AND a.resuelta = FALSE
            ) THEN
                INSERT INTO alerta (
                    id_viaje, tipo_alerta, severidad, titulo, mensaje, latitud, longitud, resuelta, fecha_hora
                ) VALUES (
                    NEW.id_viaje,
                    'BloqueoVial',
                    'Alta',
                    'Desvío de ruta o posible bloqueo vial',
                    'Viaje ' || v_viaje.codigo || ' se encuentra a ' || NEW.desvio_km || ' km del eje del corredor autorizado.',
                    NEW.latitud,
                    NEW.longitud,
                    FALSE,
                    NEW.marca_tiempo
                );
            END IF;
        END IF;

        RETURN NEW;
    """,
)
