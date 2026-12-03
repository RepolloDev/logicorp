import { createMemo, createSignal, For, Match, Show, Switch } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import ConfirmModal from "@components/ui/ConfirmModal";
import EmptyState from "@components/ui/EmptyState";
import FilterToolbar, {
  type FilterOption,
} from "@components/ui/FilterToolbar";
import KpiStrip, { type KpiItem } from "@components/ui/KpiStrip";
import Modal from "@components/ui/Modal";
import PdfDropzone from "@components/ui/PdfDropzone";
import ReasonModal from "@components/ui/ReasonModal";
import RightDrawer from "@components/ui/RightDrawer";
import StatusChip from "@components/ui/StatusChip";
import { DataClientError, dataMiddleware } from "@data/index";
import type {
  AlmacenColas,
  BahiaResumen,
  BahiaStatus,
  EnvioResumen,
} from "@data/types";
import { formatKg } from "@lib/format";
import { BAHIA_STATUS_META, ENVIO_STATUS_META } from "@lib/status";
import {
  catalogDrawerStore,
  notify,
  sessionStore,
  useState,
} from "@stores/index";

interface Props {
  initialBahias: BahiaResumen[];
  initialColas: AlmacenColas;
}

type StatusFilter = "Todas" | BahiaStatus;
type QueueTab = "origen" | "destino";

const STATUS_FILTERS: StatusFilter[] = [
  "Todas",
  "Libre",
  "Ocupada",
  "Cuarentena",
];

const DEFAULT_RECINTOS = [
  "CFS El Alto",
  "Posta Operativa y Patio Oruro",
  "CFS Santa Cruz",
];

export default function AlmacenView(props: Props) {
  const user = useState(sessionStore);
  const activeDrawer = useState(catalogDrawerStore);

  const [bahias, setBahias] = createSignal<BahiaResumen[]>(
    () => props.initialBahias,
  );
  const [colas, setColas] = createSignal<AlmacenColas>(
    () => props.initialColas,
  );

  // Filtros principales
  const [recintoFilter, setRecintoFilter] = createSignal<string>("Todos");
  const [statusFilter, setStatusFilter] = createSignal<StatusFilter>("Todas");
  const [query, setQuery] = createSignal("");
  const [queueTab, setQueueTab] = createSignal<QueueTab>("origen");

  // Drawer Crear / Editar Bahía CFS
  const [editingBahia, setEditingBahia] = createSignal<BahiaResumen | null>(
    null,
  );
  const [bahiaRecinto, setBahiaRecinto] = createSignal("CFS El Alto");
  const [bahiaCodigo, setBahiaCodigo] = createSignal("");
  const [bahiaError, setBahiaError] = createSignal<string | null>(null);
  const [bahiaSaving, setBahiaSaving] = createSignal(false);

  // Modal Eliminar Bahía (solo Libre)
  const [deleteTarget, setDeleteTarget] = createSignal<BahiaResumen | null>(
    null,
  );
  const [deleteError, setDeleteError] = createSignal<string | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  // Modal Check-in (Origen / Destino)
  const [checkInTarget, setCheckInTarget] = createSignal<{
    envio: EnvioResumen;
    etapa: "origen" | "destino";
  } | null>(null);
  const [checkInBahiaId, setCheckInBahiaId] = createSignal<string>("");
  const [pesoBascula, setPesoBascula] = createSignal("");
  const [bultosRecibidos, setBultosRecibidos] = createSignal("");
  const [precintoIntacto, setPrecintoIntacto] = createSignal(true);
  const [checkInObs, setCheckInObs] = createSignal("");
  const [checkInError, setCheckInError] = createSignal<string | null>(null);
  const [checkInBusy, setCheckInBusy] = createSignal(false);

  // Modal Resolver Cuarentena
  const [quarantineBahia, setQuarantineBahia] =
    createSignal<BahiaResumen | null>(null);
  const [quarantineResolution, setQuarantineResolution] = createSignal<
    "liberar" | "cancelar"
  >("liberar");
  const [quarantineMotivo, setQuarantineMotivo] = createSignal("");
  const [quarantineError, setQuarantineError] = createSignal<string | null>(
    null,
  );
  const [quarantineBusy, setQuarantineBusy] = createSignal(false);

  // Modal Check-out + POD
  const [checkOutBahia, setCheckOutBahia] = createSignal<BahiaResumen | null>(
    null,
  );
  const [receptorPod, setReceptorPod] = createSignal("");
  const [podFile, setPodFile] = createSignal<File | null>(null);
  const [checkOutError, setCheckOutError] = createSignal<string | null>(null);
  const [checkOutBusy, setCheckOutBusy] = createSignal(false);

  const canOperate = createMemo(() =>
    ["admin", "operador_almacen"].includes(user().rol),
  );

  const bahiaDrawerOpen = createMemo(
    () => activeDrawer() === "bahia" || Boolean(editingBahia()),
  );

  const recintos = createMemo(() => {
    const set = new Set<string>(DEFAULT_RECINTOS);
    for (const b of bahias()) set.add(b.recinto);
    return Array.from(set);
  });

  const freeBahias = createMemo(() =>
    bahias().filter((b) => b.estado === "Libre"),
  );

  const counts = createMemo(() => {
    const list =
      recintoFilter() === "Todos"
        ? bahias()
        : bahias().filter((b) => b.recinto === recintoFilter());
    return {
      Todas: list.length,
      Libre: list.filter((b) => b.estado === "Libre").length,
      Ocupada: list.filter((b) => b.estado === "Ocupada").length,
      Cuarentena: list.filter((b) => b.estado === "Cuarentena").length,
    };
  });

  const pendingCheckInCount = createMemo(
    () => colas().recepcionOrigen.length + colas().arribosDestino.length,
  );

  const kpis = createMemo<KpiItem[]>(() => [
    {
      label: "Bahías libres",
      value: counts().Libre,
      valueClass: "primary-text",
    },
    {
      label: "Bahías ocupadas",
      value: counts().Ocupada,
    },
    {
      label: "En cuarentena",
      value: counts().Cuarentena,
      valueClass: counts().Cuarentena > 0 ? "error-text" : undefined,
    },
    {
      label: "Pendientes de Check-in",
      value: pendingCheckInCount(),
    },
  ]);

  const statusOptions = createMemo<FilterOption<StatusFilter>[]>(() =>
    STATUS_FILTERS.map((st) => ({
      value: st,
      label: st === "Todas" ? "Todas" : BAHIA_STATUS_META[st].label,
      count: counts()[st],
    })),
  );

  const filteredBahias = createMemo(() => {
    const rec = recintoFilter();
    const st = statusFilter();
    const q = query().trim().toLowerCase();
    return bahias().filter((b) => {
      if (rec !== "Todos" && b.recinto !== rec) return false;
      if (st !== "Todas" && b.estado !== st) return false;
      if (!q) return true;
      return `${b.codigo} ${b.recinto} ${b.envioCodigo ?? ""} ${b.clienteNombre ?? ""} ${b.motivoCuarentena ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  });

  // Vista previa reactiva de anomalía dentro de la modal Check-in
  const checkInAnomalyPreview = createMemo<string[]>(() => {
    const target = checkInTarget();
    if (!target) return [];
    const reasons: string[] = [];
    const peso = Number(pesoBascula());
    const bultos = Number(bultosRecibidos());
    if (!precintoIntacto()) {
      reasons.push("Embalaje o precinto marcado como observado/violado");
    }
    if (
      Number.isFinite(peso) &&
      peso > 0 &&
      target.envio.pesoKg > 0 &&
      Math.abs(peso - target.envio.pesoKg) / target.envio.pesoKg > 0.05
    ) {
      reasons.push(
        `Diferencia de peso > 5% (${formatKg(peso, true)} kg báscula vs ${formatKg(target.envio.pesoKg, true)} kg declarados)`,
      );
    }
    if (
      Number.isFinite(bultos) &&
      bultos > 0 &&
      bultos !== target.envio.bultos
    ) {
      reasons.push(
        `Conteo de bultos distinto (${bultos} recibidos vs ${target.envio.bultos} declarados)`,
      );
    }
    return reasons;
  });

  const refreshAll = async () => {
    const [nextBahias, nextColas] = await Promise.all([
      dataMiddleware.almacen.listBahias(),
      dataMiddleware.almacen.colas(),
    ]);
    setBahias(nextBahias);
    setColas(nextColas);
  };

  // --- Handlers Bahía CFS ---
  const closeBahiaDrawer = () => {
    catalogDrawerStore.set(null);
    setEditingBahia(null);
    setBahiaRecinto("CFS El Alto");
    setBahiaCodigo("");
    setBahiaError(null);
  };

  const openEditBahia = (b: BahiaResumen) => {
    setEditingBahia(b);
    setBahiaRecinto(b.recinto);
    setBahiaCodigo(b.codigo);
    setBahiaError(null);
  };

  const handleSaveBahia = async (event: SubmitEvent) => {
    event.preventDefault();
    setBahiaError(null);
    setBahiaSaving(true);
    try {
      const edit = editingBahia();
      if (edit) {
        await dataMiddleware.almacen.editarBahia(edit.id, {
          recinto: bahiaRecinto(),
          codigo: bahiaCodigo(),
        });
        notify(`Bahía ${bahiaCodigo().toUpperCase()} actualizada.`, "primary");
      } else {
        await dataMiddleware.almacen.crearBahia({
          recinto: bahiaRecinto(),
          codigo: bahiaCodigo(),
        });
        notify(
          `Bahía ${bahiaCodigo().toUpperCase()} creada en ${bahiaRecinto()}.`,
          "primary",
        );
      }
      await refreshAll();
      closeBahiaDrawer();
    } catch (err) {
      setBahiaError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo guardar la bahía.",
      );
    } finally {
      setBahiaSaving(false);
    }
  };

  const handleConfirmDeleteBahia = async () => {
    const target = deleteTarget();
    if (!target) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      await dataMiddleware.almacen.eliminarBahia(target.id);
      await refreshAll();
      setDeleteTarget(null);
      notify(`Bahía ${target.codigo} eliminada.`, "primary");
    } catch (err) {
      setDeleteError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo eliminar la bahía.",
      );
    } finally {
      setDeleting(false);
    }
  };

  // --- Handlers Check-in ---
  const openCheckIn = (envio: EnvioResumen, etapa: "origen" | "destino") => {
    setCheckInTarget({ envio, etapa });
    setCheckInBahiaId(freeBahias()[0] ? String(freeBahias()[0].id) : "");
    setPesoBascula(String(envio.pesoKg));
    setBultosRecibidos(String(envio.bultos));
    setPrecintoIntacto(true);
    setCheckInObs("");
    setCheckInError(null);
  };

  const handleSubmitCheckIn = async (event: SubmitEvent) => {
    event.preventDefault();
    const target = checkInTarget();
    if (!target) return;
    setCheckInError(null);
    const bahiaId = Number(checkInBahiaId());
    if (!bahiaId) {
      setCheckInError("Selecciona una bahía libre disponible.");
      return;
    }
    setCheckInBusy(true);
    try {
      const res = await dataMiddleware.almacen.registrarCheckIn({
        id_envio: target.envio.id,
        id_bahia: bahiaId,
        etapa: target.etapa,
        peso_bascula_kg: Number(pesoBascula()),
        bultos_recibidos: Number(bultosRecibidos()),
        precinto_intacto: precintoIntacto(),
        observaciones: checkInObs(),
      });
      await refreshAll();
      setCheckInTarget(null);
      if (res.cuarentena) {
        notify(
          `${target.envio.codigo} derivado automáticamente a Cuarentena.`,
          "error",
          5000,
        );
      } else {
        notify(
          target.etapa === "origen"
            ? `${target.envio.codigo} verificado en origen y listo para viaje.`
            : `${target.envio.codigo} ingresado en almacén destino.`,
          "primary",
        );
      }
    } catch (err) {
      setCheckInError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo registrar el Check-in.",
      );
    } finally {
      setCheckInBusy(false);
    }
  };

  // --- Handlers Cuarentena ---
  const openQuarantineModal = (b: BahiaResumen) => {
    setQuarantineBahia(b);
    setQuarantineResolution("liberar");
    setQuarantineMotivo("");
    setQuarantineError(null);
  };

  const handleResolveQuarantine = async (motivo: string) => {
    const b = quarantineBahia();
    if (!b || !b.envioId) return;
    setQuarantineError(null);
    setQuarantineBusy(true);
    try {
      const res = await dataMiddleware.almacen.resolverCuarentena(b.envioId, {
        resolucion: quarantineResolution(),
        motivo: motivo.trim(),
      });
      await refreshAll();
      setQuarantineBahia(null);
      notify(
        `Cuarentena resuelta: ${b.envioCodigo} pasó a ${res.nuevoEstado}.`,
        "primary",
      );
    } catch (err) {
      setQuarantineError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo resolver la cuarentena.",
      );
    } finally {
      setQuarantineBusy(false);
    }
  };

  // --- Handlers Check-out + POD ---
  const openCheckOutModal = (b: BahiaResumen) => {
    setCheckOutBahia(b);
    setReceptorPod("");
    setPodFile(null);
    setCheckOutError(null);
  };

  const handleSubmitCheckOut = async (event: SubmitEvent) => {
    event.preventDefault();
    const b = checkOutBahia();
    if (!b || !b.envioId) return;
    setCheckOutError(null);
    if (!b.levantado) {
      setCheckOutError(
        "Entrega bloqueada: requiere levante aduanero vigente antes de entregar.",
      );
      return;
    }
    if (!podFile()) {
      setCheckOutError(
        "Debes adjuntar el comprobante POD firmado (PDF o imagen).",
      );
      return;
    }
    setCheckOutBusy(true);
    try {
      const res = await dataMiddleware.almacen.registrarCheckOutPod({
        id_envio: b.envioId,
        receptor_pod: receptorPod(),
        comprobante_pod: podFile(),
      });
      await refreshAll();
      setCheckOutBahia(null);
      notify(
        `Entrega POD registrada para ${res.envioCodigo}. Factura ${res.numeroFactura} emitida.`,
        "primary",
        4500,
      );
    } catch (err) {
      setCheckOutError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo completar el Check-out POD.",
      );
    } finally {
      setCheckOutBusy(false);
    }
  };

  return (
    <div class="lc-stack">
      {/* KPIs de almacén */}
      <KpiStrip items={kpis()} columns={4} />

      {/* Barra de filtros */}
      <FilterToolbar
        options={statusOptions()}
        activeValue={statusFilter()}
        onSelect={setStatusFilter}
        query={query()}
        onQueryChange={setQuery}
        searchPlaceholder="Buscar bahía, envío o cliente..."
        ariaLabel="Filtros por estado de bahía"
        extra={
          <div
            class="field label prefix suffix border small small-round no-margin"
            style={{ "inline-size": "15.5rem" }}
          >
            <i>warehouse</i>
            <select
              id="almacen-recinto-filter"
              value={recintoFilter()}
              onChange={(e) => setRecintoFilter(e.currentTarget.value)}
            >
              <option value="Todos">Todos los recintos</option>
              <For each={recintos()}>
                {(r) => <option value={r}>{r}</option>}
              </For>
            </select>
            <label for="almacen-recinto-filter" class="active">
              Recinto CFS
            </label>
            <i>arrow_drop_down</i>
          </div>
        }
      />

      {/* Distribución principal 65% Bahías / 35% Colas de ingreso */}
      <div class="grid" style={{ "align-items": "start" }}>
        {/* Columna izquierda: Grilla de bahías */}
        <div class="s8">
          <div class="lc-stack">
            <div
              class="row small-space"
              style={{ "justify-content": "space-between" }}
            >
              <h6 class="no-margin bold">
                Grilla visual de bahías CFS ({filteredBahias().length})
              </h6>
              <Show when={!canOperate()}>
                <StatusChip
                  label="Solo lectura (Gerencia)"
                  toneClass="surface-container-highest"
                  size="sm"
                />
              </Show>
            </div>

            <Show
              when={filteredBahias().length > 0}
              fallback={
                <article class="no-elevate border small-round surface-container-lowest">
                  <EmptyState
                    icon="warehouse"
                    title="No hay bahías que coincidan con el filtro"
                    description="Cambia el recinto o crea una nueva bahía CFS desde el botón superior."
                  />
                </article>
              }
            >
              <div
                style={{
                  display: "grid",
                  "grid-template-columns":
                    "repeat(auto-fill, minmax(18rem, 1fr))",
                  gap: "0.85rem",
                }}
              >
                <For each={filteredBahias()}>
                  {(bahia) => {
                    const bahiaMeta = BAHIA_STATUS_META[bahia.estado];
                    return (
                      <article
                        class={{
                          "no-elevate": true,
                          border: true,
                          "error-border": bahia.estado === "Cuarentena",
                          "small-round": true,
                          padding: true,
                          "surface-container-lowest": true,
                          "no-margin": true,
                        }}
                        style={{
                          display: "flex",
                          "flex-direction": "column",
                          gap: "0.65rem",
                        }}
                      >
                        {/* Cabecera de la bahía */}
                        <div
                          class="row small-space"
                          style={{ "justify-content": "space-between" }}
                        >
                          <div>
                            <div class="row small-space">
                              <span
                                class="bold"
                                style={{ "font-size": "1.05rem" }}
                              >
                                {bahia.codigo}
                              </span>
                              <StatusChip
                                label={bahiaMeta.label}
                                toneClass={bahiaMeta.toneClass}
                                size="sm"
                              />
                            </div>
                            <div
                              class="small-text"
                              style={{ opacity: "0.72" }}
                            >
                              {bahia.recinto}
                            </div>
                          </div>

                          <Show when={canOperate() && bahia.estado === "Libre"}>
                            <div class="row no-space" style={{ gap: "0.15rem" }}>
                              <button
                                type="button"
                                class="circle transparent small no-margin"
                                title="Editar bahía"
                                onClick={() => openEditBahia(bahia)}
                              >
                                <i>edit</i>
                              </button>
                              <button
                                type="button"
                                class="circle transparent small error-text no-margin"
                                title="Eliminar bahía"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget(bahia);
                                }}
                              >
                                <i>delete</i>
                              </button>
                            </div>
                          </Show>
                        </div>

                        {/* Cuerpo según estado */}
                        <Show
                          when={bahia.envioCodigo}
                          fallback={
                            <div
                              class="border small-round small-padding surface-container-low small-text"
                              style={{ opacity: "0.78" }}
                            >
                              Espacio disponible en muelle para recepción de
                              origen o arribo de carretera.
                            </div>
                          }
                        >
                          <div
                            class="border small-round small-padding surface-container-low"
                            style={{
                              display: "flex",
                              "flex-direction": "column",
                              gap: "0.3rem",
                            }}
                          >
                            <div
                              class="row small-space"
                              style={{ "justify-content": "space-between" }}
                            >
                              <a
                                href={
                                  bahia.envioId
                                    ? `/envios/${bahia.envioId}`
                                    : "/envios"
                                }
                                class="bold primary-text"
                                style={{ "text-decoration": "none" }}
                              >
                                {bahia.envioCodigo}
                              </a>
                              <Show when={bahia.envioEstado}>
                                {(st) => {
                                  const envMeta = ENVIO_STATUS_META[st()];
                                  return (
                                    <StatusChip
                                      label={envMeta.label}
                                      toneClass={envMeta.toneClass}
                                      size="sm"
                                    />
                                  );
                                }}
                              </Show>
                            </div>
                            <div class="small-text bold">
                              {bahia.clienteNombre}
                            </div>
                            <div
                              class="small-text"
                              style={{ opacity: "0.78" }}
                            >
                              {bahia.resumenCarga}
                            </div>
                          </div>

                          {/* Caso 1: VerificadoOrigen */}
                          <Show when={bahia.envioEstado === "VerificadoOrigen"}>
                            <div
                              class="row small-space"
                              style={{
                                "justify-content": "space-between",
                                "flex-wrap": "wrap",
                              }}
                            >
                              <span class="small-text bold tertiary-text">
                                Listo para despacho (Viajes)
                              </span>
                              <a
                                href="/viajes"
                                class="button border small small-round no-margin"
                              >
                                <i>route</i>
                                <span>Ir a Viajes</span>
                              </a>
                            </div>
                          </Show>

                          {/* Caso 2: EnAlmacen -> Check-out + POD */}
                          <Show when={bahia.envioEstado === "EnAlmacen"}>
                            <div
                              style={{
                                display: "flex",
                                "flex-direction": "column",
                                gap: "0.45rem",
                              }}
                            >
                              <div class="row small-space">
                                <i
                                  class={
                                    bahia.levantado
                                      ? "small primary-text"
                                      : "small error-text"
                                  }
                                >
                                  {bahia.levantado ? "verified" : "gpp_bad"}
                                </i>
                                <span
                                  class={`small-text bold ${bahia.levantado ? "primary-text" : "error-text"}`}
                                >
                                  {bahia.levantado
                                    ? "Levante aduanero vigente"
                                    : "Sin levante aduanero"}
                                </span>
                              </div>
                              <Show when={canOperate()}>
                                <button
                                  type="button"
                                  class="primary small small-round responsive no-margin"
                                  onClick={() => openCheckOutModal(bahia)}
                                >
                                  <i>assignment_turned_in</i>
                                  <span>Check-out + POD</span>
                                </button>
                              </Show>
                            </div>
                          </Show>

                          {/* Caso 3: Cuarentena */}
                          <Show when={bahia.estado === "Cuarentena"}>
                            <AlertBanner
                              tone="error"
                              icon="warning"
                              title="Motivo"
                              message={
                                bahia.motivoCuarentena ||
                                "Incidencia detectada en báscula / precinto."
                              }
                            />
                            <Show when={canOperate()}>
                              <button
                                type="button"
                                class="border error-border error-text small small-round responsive no-margin"
                                onClick={() => openQuarantineModal(bahia)}
                              >
                                <i>rule</i>
                                <span>Resolver cuarentena</span>
                              </button>
                            </Show>
                          </Show>
                        </Show>
                      </article>
                    );
                  }}
                </For>
              </div>
            </Show>
          </div>
        </div>

        {/* Columna derecha (35%): Colas de ingreso con 2 pestañas */}
        <div class="s4">
          <article class="no-elevate border small-round no-padding surface-container-lowest">
            <div class="padding" style={{ "padding-block-end": "0.5rem" }}>
              <h6 class="no-margin bold">Colas de ingreso</h6>
              <div class="small-text" style={{ opacity: "0.72" }}>
                Registra Check-in en origen o destino hacia una bahía libre
              </div>
            </div>

            <div class="tabs left-align" role="tablist">
              <a
                role="tab"
                class={{ active: queueTab() === "origen" }}
                aria-selected={queueTab() === "origen" ? "true" : "false"}
                onClick={() => setQueueTab("origen")}
              >
                <span>Origen ({colas().recepcionOrigen.length})</span>
              </a>
              <a
                role="tab"
                class={{ active: queueTab() === "destino" }}
                aria-selected={queueTab() === "destino" ? "true" : "false"}
                onClick={() => setQueueTab("destino")}
              >
                <span>Arribos ({colas().arribosDestino.length})</span>
              </a>
            </div>

            <div
              class="padding"
              style={{
                display: "flex",
                "flex-direction": "column",
                gap: "0.75rem",
              }}
            >
              <Switch>
                <Match when={queueTab() === "origen"}>
                  <Show
                    when={colas().recepcionOrigen.length > 0}
                    fallback={
                      <EmptyState
                        compact
                        icon="check_circle"
                        title="No hay envíos pendientes de recepción en origen."
                      />
                    }
                  >
                    <For each={colas().recepcionOrigen}>
                      {(envio) => (
                        <article class="no-elevate border small-round small-padding surface-container-low no-margin">
                          <div
                            class="row small-space"
                            style={{ "justify-content": "space-between" }}
                          >
                            <a
                              href={`/envios/${envio.id}`}
                              class="bold primary-text"
                              style={{ "text-decoration": "none" }}
                            >
                              {envio.codigo}
                            </a>
                            <StatusChip
                              label={envio.modalidad}
                              toneClass="secondary-container"
                              size="sm"
                            />
                          </div>
                          <div class="small-text bold">
                            {envio.clienteNombre}
                          </div>
                          <div
                            class="small-text"
                            style={{
                              opacity: "0.75",
                              "margin-block-end": "0.55rem",
                            }}
                          >
                            {envio.rutaCodigo} ·{" "}
                            {formatKg(envio.pesoKg, true)} kg · {envio.bultos}{" "}
                            bultos
                          </div>
                          <Show when={canOperate()}>
                            <button
                              type="button"
                              class="primary small small-round responsive no-margin"
                              disabled={freeBahias().length === 0}
                              title={
                                freeBahias().length === 0
                                  ? "No hay bahías libres disponibles"
                                  : "Registrar recepción física en origen"
                              }
                              onClick={() => openCheckIn(envio, "origen")}
                            >
                              <i>login</i>
                              <span>Check-in Origen</span>
                            </button>
                          </Show>
                        </article>
                      )}
                    </For>
                  </Show>
                </Match>

                <Match when={queueTab() === "destino"}>
                  <Show
                    when={colas().arribosDestino.length > 0}
                    fallback={
                      <EmptyState
                        compact
                        icon="local_shipping"
                        title="No hay arribos de carretera pendientes de ingreso."
                      />
                    }
                  >
                    <For each={colas().arribosDestino}>
                      {(envio) => {
                        const envioMeta = ENVIO_STATUS_META[envio.estado];
                        return (
                          <article class="no-elevate border small-round small-padding surface-container-low no-margin">
                            <div
                              class="row small-space"
                              style={{ "justify-content": "space-between" }}
                            >
                              <a
                                href={`/envios/${envio.id}`}
                                class="bold primary-text"
                                style={{ "text-decoration": "none" }}
                              >
                                {envio.codigo}
                              </a>
                              <div
                                class="row no-space"
                                style={{ gap: "0.25rem" }}
                              >
                                <Show when={envio.viajeCodigo}>
                                  {(v) => (
                                    <StatusChip
                                      label={v()}
                                      toneClass="primary-container"
                                      size="sm"
                                    />
                                  )}
                                </Show>
                                <StatusChip
                                  label={envioMeta.label}
                                  toneClass={envioMeta.toneClass}
                                  size="sm"
                                />
                              </div>
                            </div>
                            <div class="small-text bold">
                              {envio.clienteNombre}
                            </div>
                            <div
                              class="small-text"
                              style={{
                                opacity: "0.75",
                                "margin-block-end": "0.55rem",
                              }}
                            >
                              {envio.rutaCodigo} ·{" "}
                              {formatKg(envio.pesoKg, true)} kg · {envio.bultos}{" "}
                              bultos
                            </div>
                            <Show when={canOperate()}>
                              <button
                                type="button"
                                class="primary small small-round responsive no-margin"
                                disabled={freeBahias().length === 0}
                                title={
                                  freeBahias().length === 0
                                    ? "No hay bahías libres disponibles"
                                    : "Registrar ingreso a bodega destino"
                                }
                                onClick={() => openCheckIn(envio, "destino")}
                              >
                                <i>move_to_inbox</i>
                                <span>Check-in Destino</span>
                              </button>
                            </Show>
                          </article>
                        );
                      }}
                    </For>
                  </Show>
                </Match>
              </Switch>
            </div>
          </article>
        </div>
      </div>

      {/* Drawer: Crear / Editar bahía CFS */}
      <RightDrawer
        open={bahiaDrawerOpen()}
        onClose={closeBahiaDrawer}
        title={
          editingBahia()
            ? `Editar bahía ${editingBahia()!.codigo}`
            : "Nueva bahía CFS"
        }
        subtitle="Administra los espacios temporales de muelle por recinto"
        width="30rem"
        footer={
          <>
            <button
              type="button"
              class="border small-round"
              disabled={bahiaSaving()}
              onClick={closeBahiaDrawer}
            >
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              form="form-bahia-cfs"
              class="primary small-round"
              disabled={bahiaSaving()}
            >
              <i>save</i>
              <span>{bahiaSaving() ? "Guardando..." : "Guardar bahía"}</span>
            </button>
          </>
        }
      >
        <form
          id="form-bahia-cfs"
          class="lc-form-stack"
          onSubmit={(e) => void handleSaveBahia(e)}
        >
          <Show when={bahiaError()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <div class="field label prefix suffix border small-round no-margin">
            <i>warehouse</i>
            <select
              id="bahia-recinto"
              value={bahiaRecinto()}
              onChange={(e) => setBahiaRecinto(e.currentTarget.value)}
            >
              <For each={recintos()}>
                {(r) => <option value={r}>{r}</option>}
              </For>
            </select>
            <label for="bahia-recinto" class="active">
              Recinto CFS *
            </label>
            <i>arrow_drop_down</i>
          </div>

          <div class="field label prefix border small-round no-margin">
            <i>tag</i>
            <input
              id="bahia-codigo"
              type="text"
              placeholder=" "
              required
              class={{ active: Boolean(bahiaCodigo()) }}
              value={bahiaCodigo()}
              onInput={(e) => setBahiaCodigo(e.currentTarget.value)}
            />
            <label
              for="bahia-codigo"
              class={{ active: Boolean(bahiaCodigo()) }}
            >
              Código de bahía (ej. B-05) *
            </label>
          </div>
        </form>
      </RightDrawer>

      {/* Modal: Eliminar bahía Libre */}
      <ConfirmModal
        open={Boolean(deleteTarget())}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteBahia}
        title={`Eliminar bahía ${deleteTarget()?.codigo ?? ""}`}
        subtitle="Solo se pueden eliminar bahías en estado Libre."
        confirmLabel="Eliminar"
        confirmIcon="delete"
        confirmTone="error"
        busy={deleting()}
        busyLabel="Eliminando..."
        error={deleteError()}
        width="28rem"
      >
        <p class="small-text no-margin">
          ¿Confirmas eliminar la bahía <strong>{deleteTarget()?.codigo}</strong>{" "}
          de <strong>{deleteTarget()?.recinto}</strong>?
        </p>
      </ConfirmModal>

      {/* Modal: Check-in (Origen o Destino) */}
      <Modal
        open={Boolean(checkInTarget())}
        onClose={() => setCheckInTarget(null)}
        title={
          checkInTarget()
            ? `${checkInTarget()!.etapa === "origen" ? "Check-in Origen" : "Check-in Destino"} · ${checkInTarget()!.envio.codigo}`
            : "Registrar Check-in"
        }
        subtitle="Verificación física en báscula, conteo de bultos y control de precinto"
        width="34rem"
        footer={
          <>
            <button
              type="button"
              class="border small small-round"
              disabled={checkInBusy()}
              onClick={() => setCheckInTarget(null)}
            >
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              form="form-checkin-almacen"
              class={
                checkInAnomalyPreview().length > 0
                  ? "error small small-round"
                  : "primary small small-round"
              }
              disabled={checkInBusy() || freeBahias().length === 0}
            >
              <i>
                {checkInAnomalyPreview().length > 0
                  ? "warning"
                  : "check_circle"}
              </i>
              <span>
                {checkInBusy()
                  ? "Registrando..."
                  : checkInAnomalyPreview().length > 0
                    ? "Derivar a Cuarentena"
                    : "Confirmar Check-in"}
              </span>
            </button>
          </>
        }
      >
        <Show when={checkInTarget()}>
          {(target) => (
            <form
              id="form-checkin-almacen"
              class="lc-form-stack"
              onSubmit={(e) => void handleSubmitCheckIn(e)}
            >
              <Show when={checkInError()}>
                {(err) => <AlertBanner tone="error" message={err()} />}
              </Show>

              <article class="no-elevate border small-round small-padding surface-container-low">
                <div class="small-text bold">
                  {target().envio.clienteNombre} · {target().envio.rutaCodigo}
                </div>
                <div class="small-text" style={{ opacity: "0.78" }}>
                  Declarado:{" "}
                  <strong>{formatKg(target().envio.pesoKg, true)} kg</strong> ·{" "}
                  <strong>{target().envio.bultos} bultos</strong> (
                  {target().envio.modalidad})
                </div>
              </article>

              <div class="field label prefix suffix border small-round no-margin">
                <i>warehouse</i>
                <select
                  id="checkin-bahia"
                  required
                  value={checkInBahiaId()}
                  onChange={(e) => setCheckInBahiaId(e.currentTarget.value)}
                >
                  <For each={freeBahias()}>
                    {(b) => (
                      <option value={String(b.id)}>
                        {b.codigo} · {b.recinto}
                      </option>
                    )}
                  </For>
                </select>
                <label for="checkin-bahia" class="active">
                  Bahía libre destino *
                </label>
                <i>arrow_drop_down</i>
              </div>

              <div class="grid">
                <div class="s6">
                  <div class="field label prefix border small-round no-margin">
                    <i>scale</i>
                    <input
                      id="checkin-peso"
                      type="number"
                      min={1}
                      step="any"
                      placeholder=" "
                      required
                      class={{ active: Boolean(pesoBascula()) }}
                      value={pesoBascula()}
                      onInput={(e) => setPesoBascula(e.currentTarget.value)}
                    />
                    <label
                      for="checkin-peso"
                      class={{ active: Boolean(pesoBascula()) }}
                    >
                      Peso báscula (kg) *
                    </label>
                  </div>
                </div>
                <div class="s6">
                  <div class="field label prefix border small-round no-margin">
                    <i>inventory_2</i>
                    <input
                      id="checkin-bultos"
                      type="number"
                      min={1}
                      step={1}
                      placeholder=" "
                      required
                      class={{ active: Boolean(bultosRecibidos()) }}
                      value={bultosRecibidos()}
                      onInput={(e) => setBultosRecibidos(e.currentTarget.value)}
                    />
                    <label
                      for="checkin-bultos"
                      class={{ active: Boolean(bultosRecibidos()) }}
                    >
                      Bultos recibidos *
                    </label>
                  </div>
                </div>
              </div>

              <nav class="no-padding">
                <div class="max">
                  <div class="small-text bold">
                    Embalaje y precinto aduanero intactos
                  </div>
                  <div class="small-text" style={{ opacity: "0.75" }}>
                    Desactiva si detectas violación de precinto o daño en
                    embalaje
                  </div>
                </div>
                <label class="switch">
                  <input
                    type="checkbox"
                    checked={precintoIntacto()}
                    onChange={(e) => setPrecintoIntacto(e.currentTarget.checked)}
                  />
                  <span />
                </label>
              </nav>

              <Show when={checkInAnomalyPreview().length > 0}>
                <AlertBanner
                  tone="error"
                  icon="warning"
                  title="Anomalía detectada: derivación automática a Cuarentena"
                >
                  <ul
                    class="small-text"
                    style={{
                      margin: "0.25rem 0 0",
                      "padding-inline-start": "1.1rem",
                    }}
                  >
                    <For each={checkInAnomalyPreview()}>
                      {(reason) => <li>{reason}</li>}
                    </For>
                  </ul>
                </AlertBanner>
              </Show>

              <div class="field textarea label border small-round no-margin">
                <textarea
                  id="checkin-obs"
                  placeholder=" "
                  rows={2}
                  class={{ active: Boolean(checkInObs()) }}
                  value={checkInObs()}
                  onInput={(e) => setCheckInObs(e.currentTarget.value)}
                />
                <label
                  for="checkin-obs"
                  class={{ active: Boolean(checkInObs()) }}
                >
                  Observaciones de recepción (opcional)
                </label>
              </div>
            </form>
          )}
        </Show>
      </Modal>

      {/* Modal: Resolver Cuarentena */}
      <ReasonModal
        open={Boolean(quarantineBahia())}
        onClose={() => setQuarantineBahia(null)}
        onSubmit={handleResolveQuarantine}
        formId="form-resolver-cuarentena"
        title={`Resolver cuarentena · ${quarantineBahia()?.envioCodigo ?? ""}`}
        subtitle={`Bahía ${quarantineBahia()?.codigo ?? ""} (${quarantineBahia()?.recinto ?? ""})`}
        motivo={quarantineMotivo()}
        onMotivoChange={setQuarantineMotivo}
        motivoLabel="Motivo de resolución (auditoría) *"
        confirmLabel="Confirmar resolución"
        confirmTone={quarantineResolution() === "cancelar" ? "error" : "primary"}
        busy={quarantineBusy()}
        busyLabel="Procesando..."
        error={quarantineError()}
        width="32rem"
        extraContent={
          <>
            <AlertBanner
              tone="error"
              icon="warning"
              title="Motivo de cuarentena"
              message={
                quarantineBahia()?.motivoCuarentena ||
                "Incidencia detectada en báscula / precinto."
              }
            />

            <div
              style={{
                display: "flex",
                "flex-direction": "column",
                gap: "0.45rem",
              }}
            >
              <label class="radio">
                <input
                  type="radio"
                  name="resolucion-cuarentena"
                  checked={quarantineResolution() === "liberar"}
                  onChange={() => setQuarantineResolution("liberar")}
                />
                <span>
                  Liberar carga regularizada (mantiene bahía ocupada y reactiva
                  flujo)
                </span>
              </label>
              <label class="radio">
                <input
                  type="radio"
                  name="resolucion-cuarentena"
                  checked={quarantineResolution() === "cancelar"}
                  onChange={() => setQuarantineResolution("cancelar")}
                />
                <span>Cancelar envío y liberar bahía a disponible</span>
              </label>
            </div>
          </>
        }
      />

      {/* Modal: Check-out + POD */}
      <Modal
        open={Boolean(checkOutBahia())}
        onClose={() => setCheckOutBahia(null)}
        title={`Check-out y POD · ${checkOutBahia()?.envioCodigo ?? ""}`}
        subtitle="Entrega final al cliente y emisión automática de factura"
        width="34rem"
        footer={
          <>
            <button
              type="button"
              class="border small small-round"
              disabled={checkOutBusy()}
              onClick={() => setCheckOutBahia(null)}
            >
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              form="form-checkout-pod"
              class="primary small small-round"
              disabled={checkOutBusy() || !checkOutBahia()?.levantado}
            >
              <i>assignment_turned_in</i>
              <span>
                {checkOutBusy()
                  ? "Cerrando entrega..."
                  : "Confirmar entrega y emitir factura"}
              </span>
            </button>
          </>
        }
      >
        <Show when={checkOutBahia()}>
          {(b) => (
            <form
              id="form-checkout-pod"
              class="lc-form-stack"
              onSubmit={(e) => void handleSubmitCheckOut(e)}
            >
              <Show when={checkOutError()}>
                {(err) => <AlertBanner tone="error" message={err()} />}
              </Show>

              {/* Semáforo de levante aduanero */}
              <Show
                when={b().levantado}
                fallback={
                  <AlertBanner
                    tone="error"
                    icon="gpp_bad"
                    title="Bloqueo aduanero"
                  >
                    <div class="small-text">
                      El envío no cuenta con estado{" "}
                      <strong>Liberado / Levante</strong> (actual:{" "}
                      {b().tramiteAduanaEstado ?? "Sin trámite"}). Regulariza el
                      expediente aduanero antes de entregar.
                    </div>
                    <Show when={b().envioId}>
                      {(eid) => (
                        <div style={{ "margin-block-start": "0.5rem" }}>
                          <a
                            href={`/envios/${eid()}`}
                            class="button border small small-round no-margin"
                          >
                            <i>gavel</i>
                            <span>Ir al expediente aduanero</span>
                          </a>
                        </div>
                      )}
                    </Show>
                  </AlertBanner>
                }
              >
                <AlertBanner
                  tone="primary"
                  icon="verified"
                  message="Semáforo aduanero verde: Levante oficial verificado (Liberado / Levante). Autorizado para despacho POD."
                />
              </Show>

              <div class="field label prefix border small-round no-margin">
                <i>person</i>
                <input
                  id="pod-receptor"
                  type="text"
                  placeholder=" "
                  required
                  disabled={!b().levantado}
                  class={{ active: Boolean(receptorPod()) }}
                  value={receptorPod()}
                  onInput={(e) => setReceptorPod(e.currentTarget.value)}
                />
                <label
                  for="pod-receptor"
                  class={{ active: Boolean(receptorPod()) }}
                >
                  Nombre completo del receptor *
                </label>
              </div>

              <PdfDropzone
                label="Arrastra el comprobante POD firmado (PDF o imagen)"
                helper="o haz clic para seleccionar el documento de entrega (máx. 5 MB)"
                file={podFile()}
                accept=".pdf,application/pdf,image/*"
                maxSizeMb={5}
                disabled={!b().levantado}
                onChange={(file) => setPodFile(file)}
              />

              <div class="small-text" style={{ opacity: "0.75" }}>
                Al confirmar el Check-out POD se liberará la bahía{" "}
                <strong>{b().codigo}</strong>, el envío pasará a{" "}
                <strong>EntregadoPOD</strong> y se emitirá automáticamente su{" "}
                <strong>Factura</strong>.
              </div>
            </form>
          )}
        </Show>
      </Modal>
    </div>
  );
}
