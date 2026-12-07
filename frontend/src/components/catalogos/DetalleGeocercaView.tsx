import { navigate } from "astro:transitions/client";
import { createMemo, createSignal, onSettled, Show } from "solid-js";
import GeocercaFormEditor from "@components/catalogos/GeocercaFormEditor";
import ConfirmModal from "@components/ui/ConfirmModal";
import EmptyState from "@components/ui/EmptyState";
import EntityHeaderCard from "@components/ui/EntityHeaderCard";
import StatusChip from "@components/ui/StatusChip";
import {
  ApiError,
  api,
  type Geocerca,
  type GeocercaPayload,
} from "@api/index";
import { TIPO_ZONA_META } from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  id: string;
  initialGeocerca?: Geocerca;
}

export default function DetalleGeocercaView(props: Props) {
  const user = useState(sessionStore);
  const [geo, setGeo] = createSignal<Geocerca | null>(
    () => props.initialGeocerca ?? null,
  );
  const [loading, setLoading] = createSignal(() => !props.initialGeocerca);
  const [notFound, setNotFound] = createSignal(false);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const [error, setError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  const [deleteOpen, setDeleteOpen] = createSignal(false);
  const [deleteError, setDeleteError] = createSignal<string | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  const isAdmin = createMemo(() => user()?.rol === "admin");

  onSettled(() => {
    const idNum = Number(props.id);
    if (!Number.isFinite(idNum) || idNum <= 0) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    void (async () => {
      setLoadError(null);
      try {
        const data = await api.catalogos.geocercas.obtener(idNum);
        setGeo(data);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "No se pudo cargar la geocerca.",
          );
        }
      } finally {
        setLoading(false);
      }
    })();
  });

  const handleSave = async (payload: GeocercaPayload) => {
    const current = geo();
    if (!current) return;
    setError(null);
    setSaving(true);
    try {
      const updated = await api.catalogos.geocercas.actualizar(
        current.id_geocerca,
        payload,
      );
      setGeo(updated);
      notify(`Geocerca ${updated.codigo} actualizada.`, "primary");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudieron guardar los cambios.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const current = geo();
    if (!current) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      await api.catalogos.geocercas.eliminar(current.id_geocerca);
      notify(`Geocerca ${current.codigo} eliminada.`, "primary");
      void navigate("/catalogos/rutas");
    } catch (err) {
      setDeleteError(
        err instanceof ApiError
          ? err.message
          : "No se pudo eliminar la geocerca.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Show
      when={!loading()}
      fallback={
        <article class="no-elevate border small-round padding surface-container-lowest">
          <EmptyState
            icon="radar"
            title="Cargando geocerca..."
            description="Obteniendo perímetro GPS desde el servidor."
          />
        </article>
      }
    >
      <Show
        when={!notFound() && geo()}
        fallback={
          <article class="no-elevate border small-round padding surface-container-lowest">
            <EmptyState
              icon="radar"
              title={
                loadError()
                  ? "Error al cargar geocerca"
                  : "Geocerca no encontrada"
              }
              description={
                loadError() ??
                "La geocerca solicitada no existe o fue eliminada del catálogo."
              }
              action={
                <a href="/catalogos/rutas" class="button border small-round">
                  <i>arrow_back</i>
                  <span>Volver a rutas y geocercas</span>
                </a>
              }
            />
          </article>
        }
      >
        {(g) => (
          <div class="lc-stack">
            <EntityHeaderCard
              title={`${g().codigo} · ${g().nombre_zona}`}
              subtitle={`${g().ciudad_pais} · Radio ${g().radio_metros.toLocaleString("en-US")} m`}
              badges={<StatusChip {...TIPO_ZONA_META[g().tipo_zona]} />}
              actions={
                <Show when={isAdmin()}>
                  <button
                    type="button"
                    class="error small small-round"
                    style={{ margin: "0" }}
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteOpen(true);
                    }}
                  >
                    <i>delete</i>
                    <span>Eliminar geocerca</span>
                  </button>
                </Show>
              }
            />

            <article class="no-elevate border small-round padding surface-container-lowest">
              <GeocercaFormEditor
                formId="form-editar-geocerca"
                mapId={`catalogo-geo-map-${g().id_geocerca}`}
                mapHeight="360px"
                defaultShowMap={true}
                initial={g()}
                disabled={!isAdmin()}
                error={error()}
                saving={saving()}
                submitLabel="Guardar cambios"
                onSubmit={handleSave}
              />
            </article>

            <ConfirmModal
              open={deleteOpen()}
              onClose={() => setDeleteOpen(false)}
              onConfirm={handleDelete}
              title={`Eliminar geocerca ${g().codigo}`}
              subtitle="No se pueden eliminar geocercas referenciadas por algún corredor."
              confirmLabel="Eliminar geocerca"
              confirmIcon="delete"
              confirmTone="error"
              busy={deleting()}
              busyLabel="Eliminando..."
              error={deleteError()}
            >
              <p class="small-text no-margin">
                ¿Confirmas eliminar la geocerca <strong>{g().codigo}</strong> (
                {g().nombre_zona})?
              </p>
            </ConfirmModal>
          </div>
        )}
      </Show>
    </Show>
  );
}
