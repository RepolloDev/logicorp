import pgtrigger

TRG_SOLICITUD_VALIDAR_CONSOLIDACION = pgtrigger.Trigger(
    name="solicitud_validar_consolidacion",
    when=pgtrigger.Before,
    operation=pgtrigger.Insert | pgtrigger.Update,
    declare=[
        ("v_cliente_estado", "TEXT"),
        ("v_rol_creador", "TEXT"),
    ],
    func="""
        SELECT c.estado INTO v_cliente_estado
        FROM cliente c
        WHERE c.id_cliente = NEW.id_cliente;

        IF v_cliente_estado = 'Baja' THEN
            RAISE EXCEPTION 'No se permite operar solicitudes para un cliente dado de baja.';
        END IF;

        IF TG_OP = 'INSERT' AND v_cliente_estado = 'Pausado' AND NEW.creado_por IS NOT NULL THEN
            SELECT u.rol INTO v_rol_creador
            FROM usuario u
            WHERE u.id_usuario = NEW.creado_por;

            IF v_rol_creador = 'cliente' THEN
                RAISE EXCEPTION 'Un cliente en pausa comercial no puede registrar nuevas solicitudes.';
            END IF;
        END IF;

        IF NEW.estado = 'Consolidada' AND v_cliente_estado <> 'Activo' THEN
            RAISE EXCEPTION 'No se puede consolidar la solicitud %: el cliente está en estado %.', NEW.codigo, v_cliente_estado;
        END IF;

        IF NEW.estado = 'Rechazada' AND (NEW.motivo_rechazo IS NULL OR btrim(NEW.motivo_rechazo) = '') THEN
            RAISE EXCEPTION 'Debe indicar el motivo_rechazo al rechazar una solicitud.';
        END IF;

        RETURN NEW;
    """,
)
