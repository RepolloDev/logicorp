import { navigate } from "astro:transitions/client";
import { createMemo, createSignal, onSettled, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import ConfirmModal from "@components/ui/ConfirmModal";
import EmptyState from "@components/ui/EmptyState";
import EntityHeaderCard from "@components/ui/EntityHeaderCard";
import StatusChip from "@components/ui/StatusChip";
import {
  ApiError,
  api,
  type Camion,
  type EstadoCamion,
} from "@api/index";
import { formatKg } from "@lib/format";
import { CAMION_STATUS_META } from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  id: string;
  initialCamion?: Camion;
}

export default function DetalleCamionView(props: Props) {
  const user = useState(sessionStore);
  const [camion, setCamion] = createSignal<Camion | null>(
    () => props.initialCamion ?? null,
  );
  const [loading, setLoading] = createSignal(() => !props.initialCamion);
  const [notFound, setNotFound] = createSignal(false);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const [placa, setPlaca] = createSignal(() => props.initialCamion?.placa ?? "");
  const [tipoUnidad, setTipoUnidad] = createSignal(
    () => props.initialCamion?.tipo_unidad ?? "",
  );
  const [capacidadKg, setCapacidadKg] = createSignal(() =>
    props.initialCamion ? String(props.initialCamion.capacidad_kg) : "28000",
  );
  const [estado, setEstado] = createSignal<EstadoCamion>(
    () => props.initialCamion?.estado ?? "Disponible",
  );

  const [error, setError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  const [deleteOpen, setDeleteOpen] = createSignal(false);
  const [deleteError, setDeleteError] = createSignal<string | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  const canOperate = createMemo(() => {
    const rol = user()?.rol;
    return rol === "admin" || rol === "operador_interno";
  });
  const isInTransit = createMemo(() => camion()?.estado === "En Ruta");
  const isEditable = createMemo(() => canOperate() && !isInTransit());

  const applyCamion = (c: Camion) => {
    setCamion(c);
    setPlaca(c.placa);
    setTipoUnidad(c.tipo_unidad);
    setCapacidadKg(String(c.capacidad_kg));
    setEstado(c.estado);
  };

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
        const data = await api.catalogos.camiones.obtener(idNum);
        applyCamion(data);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "No se pudo cargar el camión.",
          );
        }
      } finally {
        setLoading(false);
      }
    })();
  });

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    const current = camion();
    if (!current) return;
    setError(null);
    setSaving(true);
    try {
      const updated = await api.catalogos.camiones.actualizar(
        current.id_camion,
        {
          placa: placa(),
          tipo_unidad: tipoUnidad(),
          capacidad_kg: Number(capacidadKg()),
          estado: estado(),
        },
      );
      applyCamion(updated);
      notify(`Camión ${updated.placa} actualizado.`, "primary");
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
    const current = camion();
    if (!current) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      await api.catalogos.camiones.eliminar(current.id_camion);
      notify(`Unidad ${current.placa} eliminada de la flota.`, "primary");
      void navigate("/catalogos/camiones");
    } catch (err) {
      setDeleteError(
        err instanceof ApiError
          ? err.message
          : "No se pudo eliminar el camión.",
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
            icon="local_shipping"
            title="Cargando camión..."
            description="Obteniendo ficha técnica desde el servidor."
          />
        </article>
      }
    >
      <Show
        when={!notFound() && camion()}
        fallback={
          <article class="no-elevate border small-round padding surface-container-lowest">
            <EmptyState
              icon="local_shipping"
              title={
                loadError() ? "Error al cargar camión" : "Camión no encontrado"
              }
              description={
                loadError() ??
                "La unidad solicitada no existe o fue eliminada de la flota."
              }
              action={
                <a
                  href="/catalogos/camiones"
                  class="button border small-round"
                >
                  <i>arrow_back</i>
                  <span>Volver a camiones</span>
                </a>
              }
            />
          </article>
        }
      >
        {(cam) => (
          <div class="lc-stack">
            <EntityHeaderCard
              title={cam().placa}
              subtitle={`${cam().tipo_unidad} · Capacidad máxima ${formatKg(cam().capacidad_kg)} kg`}
              badges={<StatusChip {...CAMION_STATUS_META[cam().estado]} />}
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
                    setEstado(e.currentTarget.value as EstadoCamion)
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
        title={`Eliminar camión ${cam().placa}`}
        subtitle="No se pueden eliminar unidades en ruta o con viajes asociados."
        confirmLabel="Eliminar unidad"
        confirmIcon="delete"
        confirmTone="error"
        busy={deleting()}
        busyLabel="Eliminando..."
        error={deleteError()}
      >
        <p class="small-text no-margin">
          ¿Confirmas eliminar la unidad <strong>{cam().placa}</strong> (
          {cam().tipo_unidad})?
        </p>
      </ConfirmModal>
    </div>
        )}
      </Show>
    </Show>
  );
}
