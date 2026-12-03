SQL_CREAR_FN_GENERAR_CODIGO_ANUAL = """
CREATE OR REPLACE FUNCTION fn_generar_codigo_anual(
    p_prefijo TEXT,
    p_secuencia TEXT,
    p_ancho INTEGER DEFAULT 4
)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
    v_siguiente BIGINT;
    v_anio TEXT := to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz', 'YYYY');
BEGIN
    EXECUTE format('SELECT nextval(%L)', p_secuencia) INTO v_siguiente;
    RETURN p_prefijo || '-' || v_anio || '-' || lpad(v_siguiente::TEXT, p_ancho, '0');
END;
$$;
"""

SQL_ELIMINAR_FN_GENERAR_CODIGO_ANUAL = """
DROP FUNCTION IF EXISTS fn_generar_codigo_anual(TEXT, TEXT, INTEGER);
"""
