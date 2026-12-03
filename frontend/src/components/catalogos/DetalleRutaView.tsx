import { navigate } from "astro:transitions/client";
import { createMemo, createSignal, Show } from "solid-js";
import RutaCorredorEditor from "@components/catalogos/RutaCorredorEditor";
import ConfirmModal from "@components/ui/ConfirmModal";
import EntityHeaderCard from "@components/ui/EntityHeaderCard";
import { DataClientError, dataMiddleware } from "@data/index";
import type { Geocerca, GuardarRutaPayload, Ruta } from "@data/types";
import { formatUsd } from "@lib/format";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  initialRuta: Ruta;
  geocercas: Geocerca[];
}

export default function DetalleRutaView(props: Props) {
  const user = useState(sessionStore);
  const [ruta, setRuta] = createSignal<Ruta>(() => props.initialRuta);

  const [error, setError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  const [deleteOpen, setDeleteOpen] = createSignal(false);
  const [deleteError, setDeleteError] = createSignal<string | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  const isAdmin = createMemo(() => user().rol === "admin");

  const handleSave = async (payload: GuardarRutaPayload) => {
    setError(null);
    setSaving(true);
    try {
      const updated = await dataMiddleware.catalogos.actualizarRuta(
        ruta().id,
        payload,
      );
      setRuta(updated);
      notify(`Corredor ${updated.codigo} actualizado.`, "primary");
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
      await dataMiddleware.catalogos.eliminarRuta(ruta().id);
      notify(`Corredor ${ruta().codigo} eliminado.`, "primary");
      void navigate("/catalogos/rutas");
    } catch (err) {
      setDeleteError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo eliminar la ruta.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div class="lc-stack">
      <EntityHeaderCard
        title={`${ruta().codigo} · ${ruta().nombre}`}
        subtitle={`${ruta().origen} → ${ruta().destino} · ${Math.round(ruta().distanciaKm)} km · Tarifa base ${formatUsd(ruta().tarifaBaseUsd)}`}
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
          mapId={`catalogo-ruta-map-${ruta().id}`}
          mapHeight="380px"
          geocercas={props.geocercas}
          initial={ruta()}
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
        title={`Eliminar corredor ${ruta().codigo}`}
        subtitle="Solo se pueden eliminar rutas sin envíos ni viajes vinculados."
        confirmLabel="Eliminar ruta"
        confirmIcon="delete"
        confirmTone="error"
        busy={deleting()}
        busyLabel="Eliminando..."
        error={deleteError()}
      >
        <p class="small-text no-margin">
          ¿Confirmas eliminar el corredor <strong>{ruta().codigo}</strong> (
          {ruta().nombre})?
        </p>
      </ConfirmModal>
    </div>
  );
}
