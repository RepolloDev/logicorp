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
  type Conductor,
  type TipoVinculacion,
} from "@api/index";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  id: string;
  initialConductor?: Conductor;
}

function conductorAvailabilityBadge(cond: Conductor): {
  label: string;
  toneClass: string;
} {
  if (cond.disponible) {
    return { label: "Disponible", toneClass: "primary-container" };
  }
  if (cond.en_ruta) {
    return { label: "En Ruta", toneClass: "blue2 black-text" };
  }
  return { label: "Programado", toneClass: "amber2 black-text" };
}

export default function DetalleConductorView(props: Props) {
  const user = useState(sessionStore);
  const [conductor, setConductor] = createSignal<Conductor | null>(
    () => props.initialConductor ?? null,
  );
  const [loading, setLoading] = createSignal(() => !props.initialConductor);
  const [notFound, setNotFound] = createSignal(false);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const [nombre, setNombre] = createSignal(
    () => props.initialConductor?.nombre_completo ?? "",
  );
  const [licencia, setLicencia] = createSignal(
    () => props.initialConductor?.licencia ?? "",
  );
  const [telefono, setTelefono] = createSignal(
    () => props.initialConductor?.telefono ?? "",
  );
  const [vinculacion, setVinculacion] = createSignal<TipoVinculacion>(
    () => props.initialConductor?.tipo_vinculacion ?? "Propio",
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
  const isInTransit = createMemo(() => Boolean(conductor()?.en_ruta));
  const isEditable = createMemo(() => canOperate() && !isInTransit());

  const applyConductor = (c: Conductor) => {
    setConductor(c);
    setNombre(c.nombre_completo);
    setLicencia(c.licencia);
    setTelefono(c.telefono);
    setVinculacion(c.tipo_vinculacion ?? "Propio");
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
        const data = await api.catalogos.conductores.obtener(idNum);
        applyConductor(data);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "No se pudo cargar el conductor.",
          );
        }
      } finally {
        setLoading(false);
      }
    })();
  });

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    const current = conductor();
    if (!current) return;
    setError(null);
    setSaving(true);
    try {
      const updated = await api.catalogos.conductores.actualizar(
        current.id_conductor,
        {
          nombre_completo: nombre(),
          licencia: licencia(),
          telefono: telefono(),
          tipo_vinculacion: vinculacion(),
        },
      );
      applyConductor(updated);
      notify(`Conductor ${updated.nombre_completo} actualizado.`, "primary");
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
    const current = conductor();
    if (!current) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      await api.catalogos.conductores.eliminar(current.id_conductor);
      notify(`Conductor ${current.nombre_completo} eliminado.`, "primary");
      void navigate("/catalogos/conductores");
    } catch (err) {
      setDeleteError(
        err instanceof ApiError
          ? err.message
          : "No se pudo eliminar el conductor.",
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
            icon="badge"
            title="Cargando conductor..."
            description="Obteniendo datos del chofer desde el servidor."
          />
        </article>
      }
    >
      <Show
        when={!notFound() && conductor()}
        fallback={
          <article class="no-elevate border small-round padding surface-container-lowest">
            <EmptyState
              icon="badge"
              title={
                loadError()
                  ? "Error al cargar conductor"
                  : "Conductor no encontrado"
              }
              description={
                loadError() ??
                "El conductor solicitado no existe o fue eliminado del catálogo."
              }
              action={
                <a
                  href="/catalogos/conductores"
                  class="button border small-round"
                >
                  <i>arrow_back</i>
                  <span>Volver a conductores</span>
                </a>
              }
            />
          </article>
        }
      >
        {(cond) => (
          <div class="lc-stack">
            <EntityHeaderCard
              title={cond().nombre_completo}
              subtitle={`${cond().licencia} · Vinculación: ${cond().tipo_vinculacion ?? "Propio"}`}
              badges={<StatusChip {...conductorAvailabilityBadge(cond())} />}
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
              <span>Eliminar conductor</span>
            </button>
          </Show>
        }
        banner={
          <Show when={isInTransit()}>
            <AlertBanner
              tone="neutral"
              icon="lock"
              title="Solo lectura (En Ruta)"
              message="Este conductor está asignado a un viaje activo y sus datos no pueden modificarse ni eliminarse hasta finalizar el trayecto."
            />
          </Show>
        }
      />

      <article class="no-elevate border small-round padding surface-container-lowest">
        <h6 class="no-margin bold">Datos del conductor</h6>
        <div class="small-space" />

        <form class="lc-form-stack" onSubmit={(e) => void handleSave(e)}>
          <Show when={error()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <div class="grid">
            <div class="s7">
              <div class="field label prefix border small-round no-margin">
                <i>person</i>
                <input
                  id="edit-cond-nombre"
                  type="text"
                  placeholder=" "
                  required
                  disabled={!isEditable()}
                  class={{ active: Boolean(nombre()) }}
                  value={nombre()}
                  onInput={(e) => setNombre(e.currentTarget.value)}
                />
                <label
                  for="edit-cond-nombre"
                  class={{ active: Boolean(nombre()) }}
                >
                  Nombre completo *
                </label>
              </div>
            </div>
            <div class="s5">
              <div class="field label prefix border small-round no-margin">
                <i>badge</i>
                <input
                  id="edit-cond-lic"
                  type="text"
                  placeholder=" "
                  required
                  disabled={!isEditable()}
                  class={{ active: Boolean(licencia()) }}
                  value={licencia()}
                  onInput={(e) => setLicencia(e.currentTarget.value)}
                />
                <label
                  for="edit-cond-lic"
                  class={{ active: Boolean(licencia()) }}
                >
                  Licencia única *
                </label>
              </div>
            </div>
          </div>

          <div class="grid">
            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>call</i>
                <input
                  id="edit-cond-tel"
                  type="tel"
                  placeholder=" "
                  required
                  disabled={!isEditable()}
                  class={{ active: Boolean(telefono()) }}
                  value={telefono()}
                  onInput={(e) => setTelefono(e.currentTarget.value)}
                />
                <label
                  for="edit-cond-tel"
                  class={{ active: Boolean(telefono()) }}
                >
                  Teléfono *
                </label>
              </div>
            </div>
            <div class="s6">
              <div class="field label prefix suffix border small-round no-margin">
                <i>work</i>
                <select
                  id="edit-cond-vinc"
                  disabled={!isEditable()}
                  value={vinculacion()}
                  onChange={(e) =>
                    setVinculacion(e.currentTarget.value as TipoVinculacion)
                  }
                >
                  <option value="Propio">Propio</option>
                  <option value="Agregado">Agregado</option>
                </select>
                <label for="edit-cond-vinc" class="active">
                  Tipo de vinculación *
                </label>
                <i>arrow_drop_down</i>
              </div>
            </div>
          </div>

          <AlertBanner
            tone="neutral"
            icon="info"
            message="La disponibilidad se gestiona automáticamente según la asignación del conductor a viajes programados o en ruta."
          />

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
        title={`Eliminar conductor ${cond().nombre_completo}`}
        subtitle="No se puede eliminar un conductor asignado a un viaje activo o programado."
        confirmLabel="Eliminar conductor"
        confirmIcon="delete"
        confirmTone="error"
        busy={deleting()}
        busyLabel="Eliminando..."
        error={deleteError()}
      >
        <p class="small-text no-margin">
          ¿Confirmas eliminar a <strong>{cond().nombre_completo}</strong> (
          {cond().licencia}) del catálogo?
        </p>
      </ConfirmModal>
    </div>
        )}
      </Show>
    </Show>
  );
}
