import { navigate } from "astro:transitions/client";
import { createMemo, createSignal, onSettled, Show } from "solid-js";
import RutaCorredorEditor from "@components/catalogos/RutaCorredorEditor";
import ConfirmModal from "@components/ui/ConfirmModal";
import EmptyState from "@components/ui/EmptyState";
import EntityHeaderCard from "@components/ui/EntityHeaderCard";
import {
  ApiError,
  api,
  type Geocerca,
  type Ruta,
  type RutaPayload,
} from "@api/index";
import { formatUsd } from "@lib/format";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  id: string;
  initialRuta?: Ruta;
  geocercas?: Geocerca[];
}

export default function DetalleRutaView(props: Props) {
  const user = useState(sessionStore);
  const [ruta, setRuta] = createSignal<Ruta | null>(
    () => props.initialRuta ?? null,
  );
  const [geocercas, setGeocercas] = createSignal<Geocerca[]>(
    () => props.geocercas ?? [],
  );
  const [loading, setLoading] = createSignal(() => !props.initialRuta);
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
        const [nextRuta, nextGeocercas] = await Promise.all([
          api.catalogos.rutas.obtener(idNum),
          api.catalogos.geocercas.listar(),
        ]);
        setRuta(nextRuta);
        setGeocercas(nextGeocercas);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "No se pudo cargar el corredor.",
          );
        }
      } finally {
        setLoading(false);
      }
    })();
  });

  const handleSave = async (payload: RutaPayload) => {
    const current = ruta();
    if (!current) return;
    setError(null);
    setSaving(true);
    try {
      const updated = await api.catalogos.rutas.actualizar(
        current.id_ruta,
        payload,
      );
      setRuta(updated);
      notify(`Corredor ${updated.codigo} actualizado.`, "primary");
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
    const current = ruta();
    if (!current) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      await api.catalogos.rutas.eliminar(current.id_ruta);
      notify(`Corredor ${current.codigo} eliminado.`, "primary");
      void navigate("/catalogos/rutas");
    } catch (err) {
      setDeleteError(
        err instanceof ApiError
          ? err.message
          : "No se pudo eliminar la ruta.",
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
            icon="route"
            title="Cargando corredor..."
            description="Obteniendo ruta y geocercas desde el servidor."
          />
        </article>
      }
    >
      <Show
        when={!notFound() && ruta()}
        fallback={
          <article class="no-elevate border small-round padding surface-container-lowest">
            <EmptyState
              icon="route"
              title={
                loadError() ? "Error al cargar ruta" : "Ruta no encontrada"
              }
              description={
                loadError() ??
                "El corredor solicitado no existe o fue eliminado del catálogo."
              }
              action={
                <a href="/catalogos/rutas" class="button border small-round">
                  <i>arrow_back</i>
                  <span>Volver a rutas</span>
                </a>
              }
            />
          </article>
        }
      >
        {(r) => (
          <div class="lc-stack">
            <EntityHeaderCard
              title={`${r().codigo} · ${r().nombre}`}
              subtitle={`${r().origen} → ${r().destino} · ${Math.round(r().distancia_km)} km · Tarifa base ${formatUsd(r().tarifa_base_usd)}`}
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
                    <span>Eliminar ruta</span>
                  </button>
                </Show>
              }
            />

            <article class="no-elevate border small-round padding surface-container-lowest">
              <RutaCorredorEditor
                formId="form-editar-ruta"
                mapId={`catalogo-ruta-map-${r().id_ruta}`}
                mapHeight="380px"
                geocercas={geocercas()}
                initial={r()}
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
              title={`Eliminar corredor ${r().codigo}`}
              subtitle="Solo se pueden eliminar rutas sin envíos ni viajes vinculados."
              confirmLabel="Eliminar ruta"
              confirmIcon="delete"
              confirmTone="error"
              busy={deleting()}
              busyLabel="Eliminando..."
              error={deleteError()}
            >
              <p class="small-text no-margin">
                ¿Confirmas eliminar el corredor <strong>{r().codigo}</strong> (
                {r().nombre})?
              </p>
            </ConfirmModal>
          </div>
        )}
      </Show>
    </Show>
  );
}
