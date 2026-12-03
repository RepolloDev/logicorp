import pgtrigger

TRG_PUNTO_GPS_DETECTAR_GEOCERCA = pgtrigger.Trigger(
    name="punto_gps_detectar_geocerca",
    when=pgtrigger.Before,
    operation=pgtrigger.Insert,
    declare=[
        ("v_id_ruta", "BIGINT"),
        ("v_progreso", "NUMERIC"),
        ("v_desvio", "NUMERIC"),
    ],
    func="""
        SELECT g.id_geocerca
        INTO NEW.id_geocerca
        FROM geocerca g
        WHERE fn_distancia_haversine_km(
            NEW.latitud, NEW.longitud, g.latitud_centro, g.longitud_centro
        ) * 1000.0 <= g.radio_metros
        ORDER BY fn_distancia_haversine_km(
            NEW.latitud, NEW.longitud, g.latitud_centro, g.longitud_centro
        ) ASC
        LIMIT 1;

        SELECT v.id_ruta INTO v_id_ruta
        FROM viaje v
        WHERE v.id_viaje = NEW.id_viaje;

        IF v_id_ruta IS NOT NULL THEN
            SELECT p.progreso_pct, p.desvio_km
            INTO v_progreso, v_desvio
            FROM fn_proyectar_en_ruta(v_id_ruta, NEW.latitud, NEW.longitud) p;

            NEW.progreso_ruta_pct := v_progreso;
            NEW.desvio_km := v_desvio;
        END IF;

        RETURN NEW;
    """,
)
