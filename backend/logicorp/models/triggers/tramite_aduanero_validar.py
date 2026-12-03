import pgtrigger

TRG_TRAMITE_ADUANERO_VALIDAR = pgtrigger.Trigger(
    name="tramite_aduanero_validar",
    when=pgtrigger.Before,
    operation=pgtrigger.Insert | pgtrigger.Update,
    func="""
        IF NEW.estado = 'Liberado / Levante'
           AND (NEW.ruta_archivo IS NULL OR btrim(NEW.ruta_archivo) = '') THEN
            RAISE EXCEPTION 'El estado Liberado / Levante exige adjuntar el documento de levante (ruta_archivo).';
        END IF;
        RETURN NEW;
    """,
)
