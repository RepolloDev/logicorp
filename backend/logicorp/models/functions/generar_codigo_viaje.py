SQL_CREAR_FN_GENERAR_CODIGO_VIAJE = """
CREATE OR REPLACE FUNCTION fn_generar_codigo_viaje()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
    v_siguiente BIGINT;
BEGIN
    SELECT nextval('seq_codigo_viaje') INTO v_siguiente;
    RETURN 'VJ-' || lpad(v_siguiente::TEXT, 2, '0');
END;
$$;
"""

SQL_ELIMINAR_FN_GENERAR_CODIGO_VIAJE = """
DROP FUNCTION IF EXISTS fn_generar_codigo_viaje();
"""
