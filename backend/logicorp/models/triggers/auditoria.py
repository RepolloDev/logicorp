import pgtrigger


def crear_trigger_auditoria(
    entidad: str,
    pk_col: str,
    codigo_col: str | None = None,
    estado_col: str | None = None,
) -> pgtrigger.Trigger:
    ref_expr_new = f"COALESCE(NEW.{codigo_col}::TEXT, NEW.{pk_col}::TEXT)" if codigo_col else f"NEW.{pk_col}::TEXT"
    ref_expr_old = f"COALESCE(OLD.{codigo_col}::TEXT, OLD.{pk_col}::TEXT)" if codigo_col else f"OLD.{pk_col}::TEXT"

    if estado_col:
        accion_update_sql = f"""
            IF OLD.{estado_col} IS DISTINCT FROM NEW.{estado_col} THEN
                v_accion := 'CAMBIO_ESTADO';
                v_detalle := '{entidad} ' || v_registro || ': ' || COALESCE(OLD.{estado_col}::TEXT, '-') || ' -> ' || COALESCE(NEW.{estado_col}::TEXT, '-');
            ELSE
                v_accion := 'ACTUALIZAR';
                v_detalle := 'Actualización en {entidad} ' || v_registro;
            END IF;
        """
    else:
        accion_update_sql = f"""
            v_accion := 'ACTUALIZAR';
            v_detalle := 'Actualización en {entidad} ' || v_registro;
        """

    return pgtrigger.Trigger(
        name=f"auditoria_{entidad}",
        when=pgtrigger.After,
        operation=pgtrigger.Insert | pgtrigger.Update | pgtrigger.Delete,
        declare=[
            ("v_usuario_txt", "TEXT"),
            ("v_usuario_id", "BIGINT"),
            ("v_motivo", "TEXT"),
            ("v_accion", "TEXT"),
            ("v_registro", "TEXT"),
            ("v_detalle", "TEXT"),
        ],
        func=f"""
            v_usuario_txt := NULLIF(btrim(COALESCE(current_setting('logicorp.usuario_id', true), '')), '');
            v_usuario_id := CASE WHEN v_usuario_txt ~ '^[0-9]+$' THEN v_usuario_txt::BIGINT ELSE NULL END;
            IF v_usuario_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario WHERE id_usuario = v_usuario_id) THEN
                v_usuario_id := NULL;
            END IF;

            v_motivo := NULLIF(btrim(COALESCE(current_setting('logicorp.motivo', true), '')), '');

            IF TG_OP = 'INSERT' THEN
                v_registro := {ref_expr_new};
                v_accion := 'CREAR';
                v_detalle := 'Alta de {entidad} ' || v_registro;
            ELSIF TG_OP = 'DELETE' THEN
                v_registro := {ref_expr_old};
                v_accion := 'ELIMINAR';
                v_detalle := 'Eliminación de {entidad} ' || v_registro;
            ELSE
                v_registro := {ref_expr_new};
                {accion_update_sql}
            END IF;

            INSERT INTO registro_auditoria (
                id_usuario, entidad, id_registro, accion, detalle_cambio, motivo, fecha_hora
            ) VALUES (
                v_usuario_id, '{entidad}', v_registro, v_accion, v_detalle, v_motivo, NOW()
            );

            IF TG_OP = 'DELETE' THEN
                RETURN OLD;
            END IF;
            RETURN NEW;
        """,
    )
