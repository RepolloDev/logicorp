SQL_CREAR_SP_SINCRONIZAR_SECUENCIAS = """
CREATE OR REPLACE PROCEDURE sp_sincronizar_secuencias_codigos()
LANGUAGE plpgsql
AS $$
DECLARE
    v_max_sol BIGINT;
    v_max_env BIGINT;
    v_max_vj BIGINT;
    v_max_fac BIGINT;
BEGIN
    SELECT COALESCE(MAX((regexp_match(codigo, '([0-9]+)$'))[1]::BIGINT), 0)
    INTO v_max_sol FROM solicitud_servicio;
    PERFORM setval('seq_codigo_solicitud', GREATEST(v_max_sol, 1), v_max_sol > 0);

    SELECT COALESCE(MAX((regexp_match(codigo_seguimiento, '([0-9]+)$'))[1]::BIGINT), 0)
    INTO v_max_env FROM envio;
    PERFORM setval('seq_codigo_envio', GREATEST(v_max_env, 1), v_max_env > 0);

    SELECT COALESCE(MAX((regexp_match(codigo, '([0-9]+)$'))[1]::BIGINT), 0)
    INTO v_max_vj FROM viaje;
    PERFORM setval('seq_codigo_viaje', GREATEST(v_max_vj, 1), v_max_vj > 0);

    SELECT COALESCE(MAX((regexp_match(numero_factura, '([0-9]+)$'))[1]::BIGINT), 0)
    INTO v_max_fac FROM factura WHERE numero_factura IS NOT NULL;
    PERFORM setval('seq_numero_factura', GREATEST(v_max_fac, 1), v_max_fac > 0);
END;
$$;
"""

SQL_ELIMINAR_SP_SINCRONIZAR_SECUENCIAS = """
DROP PROCEDURE IF EXISTS sp_sincronizar_secuencias_codigos();
"""
