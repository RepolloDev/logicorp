import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import LogisticsLiveMap from "@components/map/LogisticsLiveMap";
import AlertBanner from "@components/ui/AlertBanner";
import StatusChip from "@components/ui/StatusChip";
import type {
  Geocerca,
  Ruta,
  RutaPayload,
  TipoZonaGeocerca,
} from "@api/index";
import { TIPO_ZONA_META } from "@lib/status";

interface Props {
  formId: string;
  geocercas: Geocerca[];
  initial?: Partial<Ruta>;
  disabled?: boolean;
  error?: string | null;
  mapId: string;
  mapHeight?: string;
  submitLabel?: string;
  saving?: boolean;
  onSubmit: (payload: RutaPayload) => void | Promise<void>;
}

const TIPO_FILTERS: Array<"Todas" | TipoZonaGeocerca> = [
  "Todas",
  "Puerto",
  "Frontera",
  "Almacen",
  "Control",
];

function haversineKm(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export default function RutaCorredorEditor(props: Props) {
  const [codigo, setCodigo] = createSignal(() => props.initial?.codigo ?? "");
  const [nombre, setNombre] = createSignal(() => props.initial?.nombre ?? "");
  const [tarifaBaseUsd, setTarifaBaseUsd] = createSignal(() =>
    props.initial?.tarifa_base_usd !== undefined
      ? String(props.initial.tarifa_base_usd)
      : "1850",
  );
  const [nodos, setNodos] = createSignal<string[]>(() =>
    props.initial?.nodos_codigos ? [...props.initial.nodos_codigos] : [],
  );

  // Distancia real OSRM cuando el mapa resuelve la carretera
  const [osrmMetrics, setOsrmMetrics] = createSignal<{
    distanceKm: number;
    durationHours: number;
    source: "osrm" | "fallback";
  } | null>(null);

  // Filtros de las cards de nodos
  const [nodeQuery, setNodeQuery] = createSignal("");
  const [nodeTipo, setNodeTipo] = createSignal<"Todas" | TipoZonaGeocerca>(
    "Todas",
  );

  const geoByCode = createMemo(
    () => new Map(props.geocercas.map((g) => [g.codigo, g])),
  );

  const selectedGeos = createMemo<Geocerca[]>(() =>
    nodos()
      .map((code) => geoByCode().get(code))
      .filter((g): g is Geocerca => Boolean(g)),
  );

  const origenGeo = createMemo(() => selectedGeos()[0] ?? null);
  const destinoGeo = createMemo(() => {
    const list = selectedGeos();
    return list.length >= 2 ? list[list.length - 1] : null;
  });

  // Aproximación inmediata en frontend (Haversine × factor vial 1.25)
  const approxDistanceKm = createMemo(() => {
    const geos = selectedGeos();
    if (geos.length < 2) return 0;
    let total = 0;
    for (let i = 0; i < geos.length - 1; i += 1) {
      total += haversineKm(
        [geos[i].longitud_centro, geos[i].latitud_centro],
        [geos[i + 1].longitud_centro, geos[i + 1].latitud_centro],
      );
    }
    return Math.round(total * 1.25);
  });

  // Limpia métrica OSRM si baja de 2 nodos
  createEffect(
    () => nodos().join("|"),
    () => {
      if (nodos().length < 2) {
        setOsrmMetrics(null);
      }
    },
  );

  const effectiveDistanceKm = createMemo(() => {
    const osrm = osrmMetrics();
    if (osrm && osrm.source === "osrm" && osrm.distanceKm > 0) {
      return Math.round(osrm.distanceKm);
    }
    return approxDistanceKm();
  });

  const previewRuta = createMemo<Ruta | null>(() => {
    const geos = selectedGeos();
    if (geos.length < 2) return null;
    return {
      id_ruta: props.initial?.id_ruta ?? 0,
      codigo: codigo().trim().toUpperCase() || "NUEVA-RUTA",
      nombre:
        nombre().trim() ||
        `${geos[0].nombre_zona} → ${geos[geos.length - 1].nombre_zona}`,
      origen: geos[0].nombre_zona,
      destino: geos[geos.length - 1].nombre_zona,
      distancia_km: effectiveDistanceKm(),
      tarifa_base_usd: Number(tarifaBaseUsd()) || 0,
      cantidad_nodos: geos.length,
      nodos_codigos: nodos(),
      puntos_ruta_json: geos.map((g) => ({
        codigo: g.codigo,
        nombre: g.nombre_zona,
        tipo: g.tipo_zona,
        lat: g.latitud_centro,
        lng: g.longitud_centro,
      })),
    };
  });

  const filteredGeocercas = createMemo(() => {
    const q = nodeQuery().trim().toLowerCase();
    const tf = nodeTipo();
    return props.geocercas.filter((g) => {
      if (tf !== "Todas" && g.tipo_zona !== tf) return false;
      if (!q) return true;
      return `${g.codigo} ${g.nombre_zona} ${g.ciudad_pais} ${g.tipo_zona} ${g.categoria_operativa ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  });

  const toggleNode = (code: string) => {
    if (props.disabled) return;
    setNodos((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const moveNode = (index: number, delta: -1 | 1) => {
    if (props.disabled) return;
    const nextIdx = index + delta;
    const list = [...nodos()];
    if (nextIdx < 0 || nextIdx >= list.length) return;
    const [item] = list.splice(index, 1);
    list.splice(nextIdx, 0, item);
    setNodos(list);
  };

  const handleSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    void props.onSubmit({
      codigo: codigo(),
      nombre: nombre(),
      distancia_km: Math.max(1, effectiveDistanceKm()),
      tarifa_base_usd: Number(tarifaBaseUsd()),
      nodos_codigos: nodos(),
    });
  };

  return (
    <form id={props.formId} class="lc-form-stack" onSubmit={handleSubmit}>
      <Show when={props.error}>
        {(err) => <AlertBanner tone="error" message={err()} />}
      </Show>

      {/* 1. Datos generales y tarifa */}
      <div class="small-text bold primary-text">1. DATOS DEL CORREDOR</div>

      <div class="grid">
        <div class="s4">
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
              Código *
            </label>
          </div>
        </div>
        <div class="s8">
          <div class="field label prefix border small-round no-margin">
            <i>route</i>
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
              Nombre del corredor *
            </label>
          </div>
        </div>
      </div>

      <div class="grid">
        <div class="s6">
          <div class="field label prefix border small-round no-margin">
            <i>attach_money</i>
            <input
              id={`${props.formId}-tarifa`}
              type="number"
              min={50}
              step={10}
              placeholder=" "
              required
              disabled={props.disabled}
              class={{ active: Boolean(tarifaBaseUsd()) }}
              value={tarifaBaseUsd()}
              onInput={(e) => setTarifaBaseUsd(e.currentTarget.value)}
            />
            <label
              for={`${props.formId}-tarifa`}
              class={{ active: Boolean(tarifaBaseUsd()) }}
            >
              Tarifa base (USD) *
            </label>
          </div>
        </div>

        <div class="s6">
          <div
            class="border small-round surface-container-low"
            style={{
              padding: "0.45rem 0.85rem",
              "min-block-size": "3rem",
              display: "flex",
              "align-items": "center",
              "justify-content": "space-between",
              gap: "0.5rem",
              "box-sizing": "border-box",
            }}
          >
            <div>
              <div
                class="small-text"
                style={{ opacity: "0.72", "line-height": "1.1" }}
              >
                Distancia calculada
              </div>
              <div class="bold primary-text" style={{ "font-size": "0.95rem" }}>
                {effectiveDistanceKm() > 0
                  ? `~${effectiveDistanceKm().toLocaleString("en-US")} km`
                  : "Selecciona 2+ nodos"}
              </div>
            </div>
            <Show when={effectiveDistanceKm() > 0}>
              <StatusChip
                size="sm"
                label={
                  osrmMetrics()?.source === "osrm"
                    ? `OSRM · ~${osrmMetrics()!.durationHours} h`
                    : "Aprox. vial"
                }
                toneClass="primary-container"
              />
            </Show>
          </div>
        </div>
      </div>

      {/* 2. Resumen dinámico de Origen -> Intermedios -> Destino */}
      <div class="small-text bold primary-text">
        2. ORIGEN, PARADAS Y DESTINO ({selectedGeos().length} NODOS)
      </div>

      <article class="no-elevate border small-round small-padding surface-container-low">
        <Show
          when={selectedGeos().length > 0}
          fallback={
            <div class="small-text" style={{ opacity: "0.78" }}>
              Haz clic en los nodos del mapa o marca las tarjetas de abajo en el
              orden del recorrido: el primer nodo será el{" "}
              <strong>Origen</strong> y el último el <strong>Destino</strong>.
            </div>
          }
        >
          <div
            style={{
              display: "grid",
              "grid-template-columns": "1fr 1fr",
              gap: "0.65rem",
              "margin-block-end": "0.65rem",
            }}
          >
            <div class="border small-round small-padding surface-container-lowest">
              <div class="small-text" style={{ opacity: "0.7" }}>
                Origen (Nodo #1)
              </div>
              <div class="bold small-text primary-text">
                {origenGeo()?.codigo} · {origenGeo()?.nombre_zona}
              </div>
            </div>
            <div class="border small-round small-padding surface-container-lowest">
              <div class="small-text" style={{ opacity: "0.7" }}>
                Destino (Último nodo)
              </div>
              <div class="bold small-text primary-text">
                {destinoGeo()
                  ? `${destinoGeo()!.codigo} · ${destinoGeo()!.nombre_zona}`
                  : "Selecciona un segundo nodo"}
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              "flex-wrap": "wrap",
              gap: "0.4rem",
            }}
          >
            <For each={selectedGeos()}>
              {(geo, idx) => (
                <div
                  class="border small-round surface-container-lowest"
                  style={{
                    display: "inline-flex",
                    "align-items": "center",
                    gap: "0.3rem",
                    padding: "0.2rem 0.45rem",
                    "font-size": "0.75rem",
                  }}
                >
                  <StatusChip
                    size="sm"
                    label={`#${idx() + 1}`}
                    toneClass="primary-container"
                  />
                  <span class="bold">{geo.codigo}</span>
                  <Show when={!props.disabled}>
                    <button
                      type="button"
                      class="transparent circle"
                      style={{
                        "inline-size": "1.35rem",
                        "block-size": "1.35rem",
                        "min-inline-size": "1.35rem",
                        padding: "0",
                        margin: "0",
                      }}
                      title="Mover antes"
                      disabled={idx() === 0}
                      onClick={() => moveNode(idx(), -1)}
                    >
                      <i style={{ "font-size": "0.95rem" }}>chevron_left</i>
                    </button>
                    <button
                      type="button"
                      class="transparent circle"
                      style={{
                        "inline-size": "1.35rem",
                        "block-size": "1.35rem",
                        "min-inline-size": "1.35rem",
                        padding: "0",
                        margin: "0",
                      }}
                      title="Mover después"
                      disabled={idx() === selectedGeos().length - 1}
                      onClick={() => moveNode(idx(), 1)}
                    >
                      <i style={{ "font-size": "0.95rem" }}>chevron_right</i>
                    </button>
                    <button
                      type="button"
                      class="transparent circle error-text"
                      style={{
                        "inline-size": "1.35rem",
                        "block-size": "1.35rem",
                        "min-inline-size": "1.35rem",
                        padding: "0",
                        margin: "0",
                      }}
                      title="Quitar nodo"
                      onClick={() => toggleNode(geo.codigo)}
                    >
                      <i style={{ "font-size": "0.95rem" }}>close</i>
                    </button>
                  </Show>
                </div>
              )}
            </For>
          </div>
        </Show>
      </article>

      {/* 3. Mapa interactivo en vivo (clic en nodos sincronizado con checkboxes) */}
      <LogisticsLiveMap
        id={props.mapId}
        title="Mapa interactivo del corredor"
        subtitle={
          props.disabled
            ? "Trazado vial en tiempo real"
            : "Haz clic en los marcadores del mapa para agregar o quitar nodos del recorrido"
        }
        height={props.mapHeight ?? "320px"}
        rutas={previewRuta() ? [previewRuta()!] : []}
        geocercas={props.geocercas}
        viajes={[]}
        fallbackRuta={previewRuta()}
        interactiveNodePick={!props.disabled}
        selectedNodeCodes={nodos()}
        onToggleNode={toggleNode}
        onCorridorSolved={(metrics) => setOsrmMetrics(metrics)}
      />

      {/* 4. Cards estilizadas de nodos geocerca */}
      <div
        class="row small-space"
        style={{
          "justify-content": "space-between",
          "align-items": "center",
          "flex-wrap": "wrap",
          gap: "0.5rem",
        }}
      >
        <span class="small-text bold primary-text">
          3. SELECCIONAR NODOS GEOCERCA
        </span>
        <div
          class="field prefix border small small-round no-margin"
          style={{ "inline-size": "min(16rem, 100%)" }}
        >
          <i>search</i>
          <input
            type="search"
            placeholder="Filtrar nodos..."
            value={nodeQuery()}
            onInput={(e) => setNodeQuery(e.currentTarget.value)}
          />
        </div>
      </div>

      <nav class="wrap small-space" aria-label="Filtrar nodos geocerca por tipo">
        <For each={TIPO_FILTERS}>
          {(tf) => {
            const isActive = () => nodeTipo() === tf;
            return (
              <button
                type="button"
                class={{
                  chip: true,
                  small: true,
                  "small-round": true,
                  "no-margin": true,
                  fill: isActive(),
                  active: isActive(),
                  border: !isActive(),
                }}
                aria-pressed={isActive() ? "true" : "false"}
                onClick={() => setNodeTipo(tf)}
              >
                <span>{tf}</span>
              </button>
            );
          }}
        </For>
      </nav>

      <div
        style={{
          display: "grid",
          "grid-template-columns": "repeat(auto-fill, minmax(15.5rem, 1fr))",
          gap: "0.6rem",
          "max-block-size": "19rem",
          "overflow-y": "auto",
          "padding-inline-end": "0.2rem",
        }}
      >
        <For each={filteredGeocercas()}>
          {(geo) => {
            const selectedIdx = createMemo(() => nodos().indexOf(geo.codigo));
            const isSelected = createMemo(() => selectedIdx() >= 0);

            return (
              <div
                class={{
                  "lc-node-card": true,
                  selected: isSelected(),
                  disabled: Boolean(props.disabled),
                }}
                onClick={() => toggleNode(geo.codigo)}
              >
                <label
                  class="checkbox"
                  style={{ "margin-block-start": "0.1rem", "flex-shrink": "0" }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    type="checkbox"
                    disabled={props.disabled}
                    checked={isSelected()}
                    onChange={() => toggleNode(geo.codigo)}
                  />
                  <span />
                </label>

                <div
                  style={{
                    flex: "1 1 0",
                    "min-inline-size": "0",
                    display: "flex",
                    "flex-direction": "column",
                    gap: "0.22rem",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      "align-items": "center",
                      gap: "0.35rem",
                      "flex-wrap": "wrap",
                    }}
                  >
                    <span class="bold small-text">{geo.codigo}</span>
                    <StatusChip size="sm" {...TIPO_ZONA_META[geo.tipo_zona]} />
                    <Show when={isSelected()}>
                      <StatusChip
                        size="sm"
                        label={`#${selectedIdx() + 1}${
                          selectedIdx() === 0
                            ? " Origen"
                            : selectedIdx() === nodos().length - 1 &&
                                nodos().length > 1
                              ? " Destino"
                              : ""
                        }`}
                        toneClass="primary-container"
                      />
                    </Show>
                  </div>

                  <div
                    class="small-text bold"
                    style={{
                      "line-height": "1.28",
                      color: "var(--on-surface)",
                    }}
                  >
                    {geo.nombre_zona}
                  </div>

                  <div
                    class="small-text"
                    style={{ opacity: "0.72", "font-size": "0.74rem" }}
                  >
                    {geo.ciudad_pais} ·{" "}
                    {geo.radio_metros.toLocaleString("en-US")} m
                  </div>
                </div>
              </div>
            );
          }}
        </For>
      </div>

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
