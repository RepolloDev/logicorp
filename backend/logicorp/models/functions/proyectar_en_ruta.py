SQL_CREAR_FN_PROYECTAR_EN_RUTA = """
CREATE OR REPLACE FUNCTION fn_proyectar_en_ruta(
    p_id_ruta BIGINT,
    p_lat NUMERIC,
    p_lng NUMERIC
)
RETURNS TABLE(progreso_pct NUMERIC, desvio_km NUMERIC)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_lats NUMERIC[];
    v_lngs NUMERIC[];
    v_n INTEGER;
    v_i INTEGER;
    v_seg_len NUMERIC;
    v_total_len NUMERIC := 0;
    v_accum NUMERIC := 0;
    v_best_dist NUMERIC := 999999;
    v_best_along NUMERIC := 0;
    v_dx DOUBLE PRECISION;
    v_dy DOUBLE PRECISION;
    v_len_sq DOUBLE PRECISION;
    v_t DOUBLE PRECISION;
    v_proj_lat NUMERIC;
    v_proj_lng NUMERIC;
    v_dist NUMERIC;
BEGIN
    SELECT array_agg(g.latitud_centro ORDER BY rg.orden),
           array_agg(g.longitud_centro ORDER BY rg.orden)
    INTO v_lats, v_lngs
    FROM ruta_geocerca rg
    JOIN geocerca g ON g.id_geocerca = rg.id_geocerca
    WHERE rg.id_ruta = p_id_ruta;

    v_n := COALESCE(array_length(v_lats, 1), 0);
    IF v_n < 2 THEN
        RETURN QUERY SELECT 0::NUMERIC, 0::NUMERIC;
        RETURN;
    END IF;

    FOR v_i IN 1..(v_n - 1) LOOP
        v_total_len := v_total_len + fn_distancia_haversine_km(
            v_lats[v_i], v_lngs[v_i], v_lats[v_i + 1], v_lngs[v_i + 1]
        );
    END LOOP;

    FOR v_i IN 1..(v_n - 1) LOOP
        v_seg_len := fn_distancia_haversine_km(
            v_lats[v_i], v_lngs[v_i], v_lats[v_i + 1], v_lngs[v_i + 1]
        );
        v_dx := (v_lngs[v_i + 1] - v_lngs[v_i])::DOUBLE PRECISION;
        v_dy := (v_lats[v_i + 1] - v_lats[v_i])::DOUBLE PRECISION;
        v_len_sq := v_dx * v_dx + v_dy * v_dy;

        IF v_len_sq > 0 THEN
            v_t := GREATEST(
                0.0,
                LEAST(
                    1.0,
                    (((p_lng - v_lngs[v_i])::DOUBLE PRECISION * v_dx)
                    + ((p_lat - v_lats[v_i])::DOUBLE PRECISION * v_dy)) / v_len_sq
                )
            );
        ELSE
            v_t := 0.0;
        END IF;

        v_proj_lng := v_lngs[v_i] + (v_t * v_dx)::NUMERIC;
        v_proj_lat := v_lats[v_i] + (v_t * v_dy)::NUMERIC;
        v_dist := fn_distancia_haversine_km(p_lat, p_lng, v_proj_lat, v_proj_lng);

        IF v_dist < v_best_dist THEN
            v_best_dist := v_dist;
            v_best_along := v_accum + (v_t::NUMERIC * v_seg_len);
        END IF;

        v_accum := v_accum + v_seg_len;
    END LOOP;

    RETURN QUERY SELECT
        CASE
            WHEN v_total_len > 0 THEN LEAST(100, GREATEST(0, round((v_best_along / v_total_len) * 100, 2)))
            ELSE 0::NUMERIC
        END,
        round(v_best_dist, 2);
END;
$$;
"""

SQL_ELIMINAR_FN_PROYECTAR_EN_RUTA = """
DROP FUNCTION IF EXISTS fn_proyectar_en_ruta(BIGINT, NUMERIC, NUMERIC);
"""
