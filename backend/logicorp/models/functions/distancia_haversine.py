SQL_CREAR_FN_DISTANCIA_HAVERSINE = """
CREATE OR REPLACE FUNCTION fn_distancia_haversine_km(
    p_lat1 NUMERIC,
    p_lng1 NUMERIC,
    p_lat2 NUMERIC,
    p_lng2 NUMERIC
)
RETURNS NUMERIC
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    v_rad DOUBLE PRECISION := pi() / 180.0;
    v_dlat DOUBLE PRECISION := (p_lat2 - p_lat1)::DOUBLE PRECISION * v_rad;
    v_dlng DOUBLE PRECISION := (p_lng2 - p_lng1)::DOUBLE PRECISION * v_rad;
    v_a DOUBLE PRECISION;
BEGIN
    v_a := power(sin(v_dlat / 2.0), 2)
        + cos(p_lat1::DOUBLE PRECISION * v_rad)
        * cos(p_lat2::DOUBLE PRECISION * v_rad)
        * power(sin(v_dlng / 2.0), 2);
    RETURN round((2.0 * 6371.0 * atan2(sqrt(v_a), sqrt(GREATEST(0.0, 1.0 - v_a))))::NUMERIC, 4);
END;
$$;
"""

SQL_ELIMINAR_FN_DISTANCIA_HAVERSINE = """
DROP FUNCTION IF EXISTS fn_distancia_haversine_km(NUMERIC, NUMERIC, NUMERIC, NUMERIC);
"""
