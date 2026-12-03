import { navigate } from "astro:transitions/client";
import { createMemo, createSignal, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import ConfirmModal from "@components/ui/ConfirmModal";
import EntityHeaderCard from "@components/ui/EntityHeaderCard";
import ReasonModal from "@components/ui/ReasonModal";
import StatusChip from "@components/ui/StatusChip";
import { DataClientError, dataMiddleware } from "@data/index";
import type { ClienteResumen, ClientStatus } from "@data/types";
import { CLIENT_STATUS_META } from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  initialCliente: ClienteResumen;
}

export default function DetalleClienteView(props: Props) {
  const user = useState(sessionStore);
  const [cliente, setCliente] = createSignal<ClienteResumen>(
    () => props.initialCliente,
  );

  // Campos editables
  const [razonSocial, setRazonSocial] = createSignal(
    () => props.initialCliente.razonSocial,
  );
  const [nitRut, setNitRut] = createSignal(() => props.initialCliente.nitRut);
  const [telefono, setTelefono] = createSignal(
    () => props.initialCliente.telefono,
  );
  const [correo, setCorreo] = createSignal(
    () => props.initialCliente.correoContacto,
  );
  const [direccion, setDireccion] = createSignal(
    () => props.initialCliente.direccion,
  );
  const [error, setError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  // Modal cambio de estado (Activo / Pausado / Baja)
  const [targetState, setTargetState] = createSignal<ClientStatus | null>(null);
  const [motivo, setMotivo] = createSignal("");
  const [stateError, setStateError] = createSignal<string | null>(null);
  const [stateBusy, setStateBusy] = createSignal(false);

  // Modal eliminar (exclusivo admin)
  const [deleteOpen, setDeleteOpen] = createSignal(false);
  const [deleteError, setDeleteError] = createSignal<string | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  const canOperate = createMemo(() =>
    ["admin", "operador_interno"].includes(user().rol),
  );
  const isAdmin = createMemo(() => user().rol === "admin");

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const updated = await dataMiddleware.catalogos.actualizarCliente(
        cliente().id,
        {
          razon_social: razonSocial(),
          nit_rut: nitRut(),
          telefono: telefono(),
          correo_contacto: correo(),
          direccion: direccion(),
        },
      );
      setCliente(updated);
      notify("Datos del cliente actualizados.", "primary");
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

  const handleConfirmState = async (reason: string) => {
    const nextState = targetState();
    if (!nextState) return;
    setStateError(null);
    setStateBusy(true);
    try {
      const updated = await dataMiddleware.catalogos.cambiarEstadoCliente(
        cliente().id,
        {
          estado: nextState,
          motivo: reason,
        },
      );
      setCliente(updated);
      setTargetState(null);
      setMotivo("");
      notify(`Estado cambiado a ${updated.estado}.`, "primary");
    } catch (err) {
      setStateError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo actualizar el estado.",
      );
    } finally {
      setStateBusy(false);
    }
  };

  const handleDelete = async () => {
    setDeleteError(null);
    setDeleting(true);
    try {
      await dataMiddleware.catalogos.eliminarCliente(cliente().id);
      notify("Cliente eliminado del catálogo.", "primary");
      void navigate("/catalogos/clientes");
    } catch (err) {
      setDeleteError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo eliminar el cliente.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div class="lc-stack">
      <EntityHeaderCard
        title={cliente().razonSocial}
        subtitle={`CLI-${cliente().id} · NIT / RUT ${cliente().nitRut}`}
        badges={<StatusChip {...CLIENT_STATUS_META[cliente().estado]} />}
        actions={
          <Show when={canOperate()}>
            <Show when={cliente().estado === "Activo"}>
              <button
                type="button"
                class="border small small-round"
                onClick={() => {
                  setMotivo("");
                  setStateError(null);
                  setTargetState("Pausado");
                }}
              >
                <i>pause_circle</i>
                <span>Pausar cliente</span>
              </button>
            </Show>

            <Show
              when={
                cliente().estado === "Pausado" ||
                (cliente().estado === "Baja" && isAdmin())
              }
            >
              <button
                type="button"
                class="primary small small-round"
                onClick={() => {
                  setMotivo("");
                  setStateError(null);
                  setTargetState("Activo");
                }}
              >
                <i>check_circle</i>
                <span>Reactivar</span>
              </button>
            </Show>

            <Show when={isAdmin() && cliente().estado !== "Baja"}>
              <button
                type="button"
                class="border error-border error-text small small-round"
                onClick={() => {
                  setMotivo("");
                  setStateError(null);
                  setTargetState("Baja");
                }}
              >
                <i>person_off</i>
                <span>Dar de baja</span>
              </button>
            </Show>

            <Show when={isAdmin()}>
              <button
                type="button"
                class="error small small-round"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteOpen(true);
                }}
              >
                <i>delete</i>
                <span>Eliminar</span>
              </button>
            </Show>
          </Show>
        }
        banner={
          <Show when={cliente().estado !== "Activo"}>
            <AlertBanner
              tone="error"
              icon="block"
              message={`Bloqueo comercial activo: mientras este cliente esté en estado ${cliente().estado}, el sistema impide consolidar solicitudes o registrar nuevos envíos directos.`}
            />
          </Show>
        }
      />

      <article class="no-elevate border small-round padding surface-container-lowest">
        <h6 class="no-margin bold">Datos comerciales y de contacto</h6>
        <div class="small-space" />

        <form class="lc-form-stack" onSubmit={(e) => void handleSave(e)}>
          <Show when={error()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <div class="grid">
            <div class="s7">
              <div class="field label prefix border small-round no-margin">
                <i>business</i>
                <input
                  id="edit-cli-razon"
                  type="text"
                  placeholder=" "
                  required
                  disabled={!canOperate()}
                  class={{ active: Boolean(razonSocial()) }}
                  value={razonSocial()}
                  onInput={(e) => setRazonSocial(e.currentTarget.value)}
                />
                <label
                  for="edit-cli-razon"
                  class={{ active: Boolean(razonSocial()) }}
                >
                  Razón social *
                </label>
              </div>
            </div>
            <div class="s5">
              <div class="field label prefix border small-round no-margin">
                <i>badge</i>
                <input
                  id="edit-cli-nit"
                  type="text"
                  placeholder=" "
                  required
                  disabled={!canOperate()}
                  class={{ active: Boolean(nitRut()) }}
                  value={nitRut()}
                  onInput={(e) => setNitRut(e.currentTarget.value)}
                />
                <label for="edit-cli-nit" class={{ active: Boolean(nitRut()) }}>
                  NIT / RUT único *
                </label>
              </div>
            </div>
          </div>

          <div class="grid">
            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>call</i>
                <input
                  id="edit-cli-tel"
                  type="tel"
                  placeholder=" "
                  required
                  disabled={!canOperate()}
                  class={{ active: Boolean(telefono()) }}
                  value={telefono()}
                  onInput={(e) => setTelefono(e.currentTarget.value)}
                />
                <label
                  for="edit-cli-tel"
                  class={{ active: Boolean(telefono()) }}
                >
                  Teléfono *
                </label>
              </div>
            </div>
            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>mail</i>
                <input
                  id="edit-cli-email"
                  type="email"
                  placeholder=" "
                  required
                  disabled={!canOperate()}
                  class={{ active: Boolean(correo()) }}
                  value={correo()}
                  onInput={(e) => setCorreo(e.currentTarget.value)}
                />
                <label
                  for="edit-cli-email"
                  class={{ active: Boolean(correo()) }}
                >
                  Correo contacto *
                </label>
              </div>
            </div>
          </div>

          <div class="field label prefix border small-round no-margin">
            <i>location_on</i>
            <input
              id="edit-cli-dir"
              type="text"
              placeholder=" "
              disabled={!canOperate()}
              class={{ active: Boolean(direccion()) }}
              value={direccion()}
              onInput={(e) => setDireccion(e.currentTarget.value)}
            />
            <label for="edit-cli-dir" class={{ active: Boolean(direccion()) }}>
              Dirección comercial
            </label>
          </div>

          <Show when={canOperate()}>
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

      <ReasonModal
        open={Boolean(targetState())}
        onClose={() => setTargetState(null)}
        onSubmit={handleConfirmState}
        formId="form-estado-cliente"
        title={`Cambiar estado a ${targetState() ?? ""}`}
        subtitle={`Esta acción queda registrada en Auditoría para ${cliente().razonSocial}.`}
        motivo={motivo()}
        onMotivoChange={setMotivo}
        motivoLabel="Motivo para auditoría *"
        confirmLabel="Confirmar"
        confirmTone={targetState() === "Activo" ? "primary" : "error"}
        busy={stateBusy()}
        busyLabel="Aplicando..."
        error={stateError()}
      />

      <ConfirmModal
        open={deleteOpen()}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title={`Eliminar ${cliente().razonSocial}`}
        subtitle="Solo se permite eliminar clientes sin historial de envíos o solicitudes."
        confirmLabel="Eliminar cliente"
        confirmIcon="delete"
        confirmTone="error"
        busy={deleting()}
        busyLabel="Eliminando..."
        error={deleteError()}
      >
        <p class="small-text no-margin">
          ¿Confirmas eliminar permanentemente al cliente{" "}
          <strong>{cliente().razonSocial}</strong> (NIT {cliente().nitRut})?
        </p>
      </ConfirmModal>
    </div>
  );
}
