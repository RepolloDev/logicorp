import { navigate } from "astro:transitions/client";
import { createMemo, createSignal, Show } from "solid-js";
import GeocercaFormEditor from "@components/catalogos/GeocercaFormEditor";
import ConfirmModal from "@components/ui/ConfirmModal";
import EntityHeaderCard from "@components/ui/EntityHeaderCard";
import StatusChip from "@components/ui/StatusChip";
import { DataClientError, dataMiddleware } from "@data/index";
import type { Geocerca, GuardarGeocercaPayload } from "@data/types";
import { TIPO_ZONA_META } from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  initialGeocerca: Geocerca;
}

export default function DetalleGeocercaView(props: Props) {
  const user = useState(sessionStore);
  const [geo, setGeo] = createSignal<Geocerca>(() => props.initialGeocerca);

  const [error, setError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  const [deleteOpen, setDeleteOpen] = createSignal(false);
  const [deleteError, setDeleteError] = createSignal<string | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  const isAdmin = createMemo(() => user().rol === "admin");

  const handleSave = async (payload: GuardarGeocercaPayload) => {
    setError(null);
    setSaving(true);
    try {
      const updated = await dataMiddleware.catalogos.actualizarGeocerca(
        geo().id,
        payload,
      );
      setGeo(updated);
      notify(`Geocerca ${updated.codigo} actualizada.`, "primary");
    } catch (err) {
      setError(
        err instanceof DataClientError
          ? err.message
          : "No se pudieron guardar los cambios.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleteError(null);
    setDeleting(true);
    try {
      await dataMiddleware.catalogos.eliminarGeocerca(geo().id);
      notify(`Geocerca ${geo().codigo} eliminada.`, "primary");
      void navigate("/catalogos/rutas");
    } catch (err) {
      setDeleteError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo eliminar la geocerca.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div class="lc-stack">
      <EntityHeaderCard
        title={`${geo().codigo} · ${geo().nombre}`}
        subtitle={`${geo().ciudadPais} · Radio ${geo().radioMetros.toLocaleString("en-US")} m`}
        badges={<StatusChip {...TIPO_ZONA_META[geo().tipo]} />}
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
          mapId={`catalogo-geo-map-${geo().id}`}
          mapHeight="360px"
          defaultShowMap={true}
          initial={geo()}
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
        title={`Eliminar geocerca ${geo().codigo}`}
        subtitle="No se pueden eliminar geocercas referenciadas por algún corredor."
        confirmLabel="Eliminar geocerca"
        confirmIcon="delete"
        confirmTone="error"
        busy={deleting()}
        busyLabel="Eliminando..."
        error={deleteError()}
      >
        <p class="small-text no-margin">
          ¿Confirmas eliminar la geocerca <strong>{geo().codigo}</strong> (
          {geo().nombre})?
        </p>
      </ConfirmModal>
    </div>
  );
}
