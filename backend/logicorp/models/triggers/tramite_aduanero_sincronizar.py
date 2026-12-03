import pgtrigger

TRG_TRAMITE_ADUANERO_SINCRONIZAR = pgtrigger.Trigger(
    name="tramite_aduanero_sincronizar",
    when=pgtrigger.After,
    operation=pgtrigger.Insert | pgtrigger.Update,
    declare=[
        ("v_envio", "RECORD"),
        ("v_nuevo_estado", "TEXT"),
    ],
    func="""
        SELECT id_envio, id_viaje, codigo_seguimiento, estado
        INTO v_envio
        FROM envio
        WHERE id_envio = NEW.id_envio;

        IF TG_OP = 'INSERT'
           OR NEW.estado IS DISTINCT FROM OLD.estado
           OR NEW.canal IS DISTINCT FROM OLD.canal THEN
            IF NEW.estado = 'Observado' THEN
                v_nuevo_estado := 'RetenidoAduana';
            ELSIF NEW.estado = 'Liberado / Levante' THEN
                v_nuevo_estado := 'LiberadoAduana';
            ELSE
                v_nuevo_estado := 'EnAduana';
            END IF;

            IF v_envio.estado NOT IN ('EnAlmacen', 'Cuarentena', 'EntregadoPOD', 'Cancelado')
               AND v_envio.estado IS DISTINCT FROM v_nuevo_estado THEN
                UPDATE envio
                SET estado = v_nuevo_estado
                WHERE id_envio = NEW.id_envio;
            END IF;

            INSERT INTO hito_seguimiento (
                id_envio, id_usuario, modulo, origen_hito, descripcion, visible_cliente, fecha_hora
            ) VALUES (
                NEW.id_envio,
                NULL,
                'Aduanas',
                'Automatico',
                'Trámite ' || NEW.nro_documento || ' en ' || NEW.aduana || ': canal ' || NEW.canal || ', estado ' || NEW.estado || '.',
                TRUE,
                NOW()
            );

            IF NEW.canal = 'Rojo' THEN
                IF NOT EXISTS (
                    SELECT 1 FROM alerta a
                    WHERE a.id_envio = NEW.id_envio
                      AND a.tipo_alerta = 'DemoraAduana'
                      AND a.resuelta = FALSE
                ) THEN
                    INSERT INTO alerta (
                        id_envio, id_viaje, tipo_alerta, severidad, titulo, mensaje, resuelta, fecha_hora
                    ) VALUES (
                        NEW.id_envio,
                        v_envio.id_viaje,
                        'DemoraAduana',
                        'Alta',
                        'Demora en Aduana (Canal Rojo)',
                        'Envío ' || v_envio.codigo_seguimiento || ' asignado a canal rojo en ' || NEW.aduana || ' (' || NEW.nro_documento || ').',
                        FALSE,
                        NOW()
                    );
                END IF;
            END IF;
        END IF;

        RETURN NEW;
    """,
)
