import { createMemo, createSignal, For, Show } from "solid-js";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import AlertBanner from "@components/ui/AlertBanner";
import type {
  Geocerca,
  GeocercaPayload,
  TipoZonaGeocerca,
} from "@api/index";
import type { LogisticsMapHandle } from "@lib/map/index";

interface Props {
  formId: string;
  initial?: Partial<Geocerca>;
  disabled?: boolean;
  error?: string | null;
  mapId: string;
  defaultShowMap?: boolean;
  mapHeight?: string;
  onSubmit: (payload: GeocercaPayload) => void | Promise<void>;
  /** Slot opcional para botón de guardar (usado en vista de detalle; el drawer usa su propio footer) */
  submitLabel?: string;
  saving?: boolean;
}

const TIPO_ZONA_OPTIONS: TipoZonaGeocerca[] = [
  "Puerto",
  "Frontera",
  "Almacen",
  "Control",
];

export default function GeocercaFormEditor(props: Props) {
  const [codigo, setCodigo] = createSignal(() => props.initial?.codigo ?? "");
  const [nombre, setNombre] = createSignal(
    () => props.initial?.nombre_zona ?? "",
  );
  const [tipo, setTipo] = createSignal<TipoZonaGeocerca>(
    () => props.initial?.tipo_zona ?? "Control",
  );
  const [ciudadPais, setCiudadPais] = createSignal(
    () => props.initial?.ciudad_pais ?? "",
  );
  const [categoriaDoc, setCategoriaDoc] = createSignal(
    () => props.initial?.categoria_operativa ?? "",
  );
  const [lat, setLat] = createSignal(() =>
    props.initial?.latitud_centro !== undefined
      ? String(props.initial.latitud_centro)
      : "-17.9514",
  );
  const [lng, setLng] = createSignal(() =>
    props.initial?.longitud_centro !== undefined
      ? String(props.initial.longitud_centro)
      : "-67.0819",
  );
  const [radioMetros, setRadioMetros] = createSignal(() =>
    props.initial?.radio_metros !== undefined
      ? String(props.initial.radio_metros)
      : "1500",
  );
  const [showLiveMap, setShowLiveMap] = createSignal(
    () => props.defaultShowMap ?? false,
  );

  let mapHandle: LogisticsMapHandle | undefined;

  const parsedLat = createMemo(() => {
    const n = Number(lat());
    return Number.isFinite(n) && n >= -90 && n <= 90 ? n : -17.9514;
  });

  const parsedLng = createMemo(() => {
    const n = Number(lng());
    return Number.isFinite(n) && n >= -180 && n <= 180 ? n : -67.0819;
  });

  const parsedRadio = createMemo(() => {
    const n = Number(radioMetros());
    return Number.isFinite(n) && n >= 100 ? Math.round(n) : 1500;
  });

  const previewGeo = createMemo<Geocerca>(() => ({
    id_geocerca: props.initial?.id_geocerca ?? 0,
    codigo: codigo().trim().toUpperCase() || "NUEVA-GEO",
    nombre_zona: nombre().trim() || "Punto GPS seleccionado",
    tipo_zona: tipo(),
    ciudad_pais: ciudadPais().trim() || "Coordenada GPS",
    categoria_operativa: categoriaDoc().trim() || null,
    latitud_centro: parsedLat(),
    longitud_centro: parsedLng(),
    radio_metros: parsedRadio(),
  }));

  const handleFocusGpsPoint = () => {
    if (!showLiveMap()) {
      setShowLiveMap(true);
      return;
    }
    mapHandle?.flyTo(parsedLng(), parsedLat(), 13);
  };

  const handleFormSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    void props.onSubmit({
      codigo: codigo(),
      nombre_zona: nombre(),
      tipo_zona: tipo(),
      ciudad_pais: ciudadPais(),
      categoria_operativa: categoriaDoc().trim() || null,
      latitud_centro: parsedLat(),
      longitud_centro: parsedLng(),
      radio_metros: parsedRadio(),
    });
  };

  return (
    <form
      id={props.formId}
      class="lc-form-stack"
      onSubmit={handleFormSubmit}
    >
      <Show when={props.error}>
        {(err) => <AlertBanner tone="error" message={err()} />}
      </Show>

      {/* Sección 1: Identificación */}
      <div class="small-text bold primary-text">1. IDENTIFICACIÓN DE ZONA</div>

      <div class="grid">
        <div class="s5">
          <div class="field label prefix border small-round no-margin">
            <i>tag</i>
            <input
              id={`${props.formId}-cod`}
              type="text"
              placeholder=" "
              required
              disabled={props.disabled}
              class={{ active: Boolean(codigo()) }}
              value={codigo()}
              onInput={(e) => setCodigo(e.currentTarget.value)}
            />
            <label
              for={`${props.formId}-cod`}
              class={{ active: Boolean(codigo()) }}
            >
              Código único *
            </label>
          </div>
        </div>
        <div class="s7">
          <div class="field label prefix suffix border small-round no-margin">
            <i>category</i>
            <select
              id={`${props.formId}-tipo`}
              disabled={props.disabled}
              value={tipo()}
              onChange={(e) =>
                setTipo(e.currentTarget.value as TipoZonaGeocerca)
              }
            >
              <For each={TIPO_ZONA_OPTIONS}>
                {(t) => <option value={t}>{t}</option>}
              </For>
            </select>
            <label for={`${props.formId}-tipo`} class="active">
              Tipo de zona *
            </label>
            <i>arrow_drop_down</i>
          </div>
        </div>
      </div>

      <div class="field label prefix border small-round no-margin">
        <i>location_on</i>
        <input
          id={`${props.formId}-nom`}
          type="text"
          placeholder=" "
          required
          disabled={props.disabled}
          class={{ active: Boolean(nombre()) }}
          value={nombre()}
          onInput={(e) => setNombre(e.currentTarget.value)}
        />
        <label
          for={`${props.formId}-nom`}
          class={{ active: Boolean(nombre()) }}
        >
          Nombre de la geocerca *
        </label>
      </div>

      <div class="grid">
        <div class="s7">
          <div class="field label prefix border small-round no-margin">
            <i>public</i>
            <input
              id={`${props.formId}-ciudad`}
              type="text"
              placeholder=" "
              required
              disabled={props.disabled}
              class={{ active: Boolean(ciudadPais()) }}
              value={ciudadPais()}
              onInput={(e) => setCiudadPais(e.currentTarget.value)}
            />
            <label
              for={`${props.formId}-ciudad`}
              class={{ active: Boolean(ciudadPais()) }}
            >
              Ciudad / País *
            </label>
          </div>
        </div>
        <div class="s5">
          <div class="field label prefix border small-round no-margin">
            <i>radar</i>
            <input
              id={`${props.formId}-radio`}
              type="number"
              min={100}
              step={100}
              placeholder=" "
              required
              disabled={props.disabled}
              class={{ active: Boolean(radioMetros()) }}
              value={radioMetros()}
              onInput={(e) => setRadioMetros(e.currentTarget.value)}
            />
            <label
              for={`${props.formId}-radio`}
              class={{ active: Boolean(radioMetros()) }}
            >
              Radio (m) *
            </label>
          </div>
        </div>
      </div>

      <div class="field label prefix border small-round no-margin">
        <i>info</i>
        <input
          id={`${props.formId}-cat`}
          type="text"
          placeholder=" "
          disabled={props.disabled}
          class={{ active: Boolean(categoriaDoc()) }}
          value={categoriaDoc()}
          onInput={(e) => setCategoriaDoc(e.currentTarget.value)}
        />
        <label
          for={`${props.formId}-cat`}
          class={{ active: Boolean(categoriaDoc()) }}
        >
          Categoría operativa
        </label>
      </div>

      {/* Sección 2: Coordenadas GPS y vista previa en vivo */}
      <div
        class="row small-space"
        style={{
          "justify-content": "space-between",
          "align-items": "center",
          "flex-wrap": "wrap",
          "padding-block-start": "0.35rem",
        }}
      >
        <span class="small-text bold primary-text">
          2. COORDENADAS GPS Y PERÍMETRO
        </span>
        <button
          type="button"
          class="border small small-round"
          style={{ margin: "0" }}
          onClick={handleFocusGpsPoint}
        >
          <i>my_location</i>
          <span>
            {showLiveMap() ? "Centrar punto GPS en vivo" : "Ver punto GPS en vivo"}
          </span>
        </button>
      </div>

      <div class="grid">
        <div class="s6">
          <div class="field label prefix border small-round no-margin">
            <i>my_location</i>
            <input
              id={`${props.formId}-lat`}
              type="number"
              step="any"
              placeholder=" "
              required
              disabled={props.disabled}
              class={{ active: Boolean(lat()) }}
              value={lat()}
              onInput={(e) => setLat(e.currentTarget.value)}
            />
            <label
              for={`${props.formId}-lat`}
              class={{ active: Boolean(lat()) }}
            >
              Latitud *
            </label>
          </div>
        </div>
        <div class="s6">
          <div class="field label prefix border small-round no-margin">
            <i>explore</i>
            <input
              id={`${props.formId}-lng`}
              type="number"
              step="any"
              placeholder=" "
              required
              disabled={props.disabled}
              class={{ active: Boolean(lng()) }}
              value={lng()}
              onInput={(e) => setLng(e.currentTarget.value)}
            />
            <label
              for={`${props.formId}-lng`}
              class={{ active: Boolean(lng()) }}
            >
              Longitud *
            </label>
          </div>
        </div>
      </div>

      <Show when={showLiveMap()}>
        <LogisticsLiveMap
          id={props.mapId}
          title="Punto GPS en vivo"
          subtitle={
            props.disabled
              ? "Perímetro configurado en el corredor"
              : "Haz clic en el mapa para ajustar la latitud y longitud"
          }
          height={props.mapHeight ?? "280px"}
          rutas={[]}
          geocercas={[previewGeo()]}
          viajes={[]}
          focusGeo={previewGeo()}
          onReady={(h) => {
            mapHandle = h;
          }}
          onMapClick={(coords) => {
            if (props.disabled) return;
            setLat(String(coords.lat));
            setLng(String(coords.lng));
          }}
        />
      </Show>

      <Show when={props.submitLabel && !props.disabled}>
        <div class="row small-space" style={{ "justify-content": "flex-end" }}>
          <button
            type="submit"
            class="primary small-round"
            disabled={props.saving}
          >
            <i>save</i>
            <span>{props.saving ? "Guardando..." : props.submitLabel}</span>
          </button>
        </div>
      </Show>
    </form>
  );
}
