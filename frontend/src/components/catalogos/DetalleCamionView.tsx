import { navigate } from "astro:transitions/client";
import { createMemo, createSignal, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import ConfirmModal from "@components/ui/ConfirmModal";
import EntityHeaderCard from "@components/ui/EntityHeaderCard";
import StatusChip from "@components/ui/StatusChip";
import { DataClientError, dataMiddleware } from "@data/index";
import type { CamionResumen, CamionStatus } from "@data/types";
import { formatKg } from "@lib/format";
import { CAMION_STATUS_META } from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  initialCamion: CamionResumen;
}

export default function DetalleCamionView(props: Props) {
  const user = useState(sessionStore);
  const [camion, setCamion] = createSignal<CamionResumen>(
    () => props.initialCamion,
  );

  const [placa, setPlaca] = createSignal(() => props.initialCamion.placa);
  const [tipoUnidad, setTipoUnidad] = createSignal(
    () => props.initialCamion.tipoUnidad,
  );
  const [capacidadKg, setCapacidadKg] = createSignal(() =>
    String(props.initialCamion.capacidadKg),
  );
  const [estado, setEstado] = createSignal<CamionStatus>(
    () => props.initialCamion.estado,
  );

  const [error, setError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  const [deleteOpen, setDeleteOpen] = createSignal(false);
  const [deleteError, setDeleteError] = createSignal<string | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  const canOperate = createMemo(() =>
    ["admin", "operador_interno"].includes(user().rol),
  );
  const isInTransit = createMemo(() => camion().estado === "En Ruta");
  const isEditable = createMemo(() => canOperate() && !isInTransit());

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const updated = await dataMiddleware.catalogos.actualizarCamion(
        camion().id,
        {
          placa: placa(),
          tipo_unidad: tipoUnidad(),
          capacidad_kg: Number(capacidadKg()),
          estado: estado(),
        },
      );
      setCamion(updated);
      notify(`Camión ${updated.placa} actualizado.`, "primary");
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
      await dataMiddleware.catalogos.eliminarCamion(camion().id);
      notify(`Unidad ${camion().placa} eliminada de la flota.`, "primary");
      void navigate("/catalogos/camiones");
    } catch (err) {
      setDeleteError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo eliminar el camión.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div class="lc-stack">
      <EntityHeaderCard
        title={camion().placa}
        subtitle={`${camion().tipoUnidad} · Capacidad máxima ${formatKg(camion().capacidadKg)} kg`}
        badges={<StatusChip {...CAMION_STATUS_META[camion().estado]} />}
        actions={
          <Show when={isEditable()}>
            <button
              type="button"
              class="error small small-round"
              onClick={() => {
                setDeleteError(null);
                setDeleteOpen(true);
              }}
            >
              <i>delete</i>
              <span>Eliminar unidad</span>
            </button>
          </Show>
        }
        banner={
          <Show when={isInTransit()}>
            <AlertBanner
              tone="neutral"
              icon="lock"
              title="Solo lectura (En Ruta)"
              message="Esta unidad está ejecutando un viaje activo y sus datos no pueden modificarse ni eliminarse hasta finalizar el trayecto."
            />
          </Show>
        }
      />

      <article class="no-elevate border small-round padding surface-container-lowest">
        <h6 class="no-margin bold">Ficha técnica del camión</h6>
        <div class="small-space" />

        <form class="lc-form-stack" onSubmit={(e) => void handleSave(e)}>
          <Show when={error()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <div class="grid">
            <div class="s4">
              <div class="field label prefix border small-round no-margin">
                <i>pin</i>
                <input
                  id="edit-cam-placa"
                  type="text"
                  placeholder=" "
                  required
                  disabled={!isEditable()}
                  class={{ active: Boolean(placa()) }}
                  value={placa()}
                  onInput={(e) => setPlaca(e.currentTarget.value)}
                />
                <label
                  for="edit-cam-placa"
                  class={{ active: Boolean(placa()) }}
                >
                  Placa única *
                </label>
              </div>
            </div>
            <div class="s8">
              <div class="field label prefix border small-round no-margin">
                <i>local_shipping</i>
                <input
                  id="edit-cam-tipo"
                  type="text"
                  placeholder="Furgón seco · Volvo FH 460"
                  required
                  disabled={!isEditable()}
                  class="active"
                  value={tipoUnidad()}
                  onInput={(e) => setTipoUnidad(e.currentTarget.value)}
                />
                <label for="edit-cam-tipo" class="active">
                  Tipo de unidad / carrocería *
                </label>
              </div>
            </div>
          </div>

          <div class="grid">
            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>scale</i>
                <input
                  id="edit-cam-cap"
                  type="number"
                  min={1000}
                  step={500}
                  placeholder=" "
                  required
                  disabled={!isEditable()}
                  class={{ active: Boolean(capacidadKg()) }}
                  value={capacidadKg()}
                  onInput={(e) => setCapacidadKg(e.currentTarget.value)}
                />
                <label
                  for="edit-cam-cap"
                  class={{ active: Boolean(capacidadKg()) }}
                >
                  Capacidad máxima (kg) *
                </label>
              </div>
            </div>
            <div class="s6">
              <div class="field label prefix suffix border small-round no-margin">
                <i>build_circle</i>
                <select
                  id="edit-cam-estado"
                  disabled={!isEditable()}
                  value={estado()}
                  onChange={(e) =>
                    setEstado(e.currentTarget.value as CamionStatus)
                  }
                >
                  <option value="Disponible">Disponible</option>
                  <Show when={isInTransit()}>
                    <option value="En Ruta">En Ruta</option>
                  </Show>
                  <option value="Mantenimiento">Mantenimiento</option>
                </select>
                <label for="edit-cam-estado" class="active">
                  Estado operativo *
                </label>
                <i>arrow_drop_down</i>
              </div>
            </div>
          </div>

          <Show when={isEditable()}>
            <div
              class="row small-space"
              style={{ "justify-content": "flex-end" }}
            >
              <button
                type="submit"
                class="primary small-round"
                disabled={saving()}
              >
                <i>save</i>
                <span>{saving() ? "Guardando..." : "Guardar cambios"}</span>
              </button>
            </div>
          </Show>
        </form>
      </article>

      <ConfirmModal
        open={deleteOpen()}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title={`Eliminar camión ${camion().placa}`}
        subtitle="No se pueden eliminar unidades en ruta o con viajes asociados."
        confirmLabel="Eliminar unidad"
        confirmIcon="delete"
        confirmTone="error"
        busy={deleting()}
        busyLabel="Eliminando..."
        error={deleteError()}
      >
        <p class="small-text no-margin">
          ¿Confirmas eliminar la unidad <strong>{camion().placa}</strong> (
          {camion().tipoUnidad})?
        </p>
      </ConfirmModal>
    </div>
  );
}
