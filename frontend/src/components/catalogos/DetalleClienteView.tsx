import { navigate } from "astro:transitions/client";
import { createMemo, createSignal, onSettled, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import ConfirmModal from "@components/ui/ConfirmModal";
import EmptyState from "@components/ui/EmptyState";
import EntityHeaderCard from "@components/ui/EntityHeaderCard";
import ReasonModal from "@components/ui/ReasonModal";
import StatusChip from "@components/ui/StatusChip";
import {
  ApiError,
  api,
  type Cliente,
  type EstadoCliente,
} from "@api/index";
import { CLIENT_STATUS_META } from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  id: string;
  initialCliente?: Cliente;
}

export default function DetalleClienteView(props: Props) {
  const user = useState(sessionStore);
  const [cliente, setCliente] = createSignal<Cliente | null>(
    () => props.initialCliente ?? null,
  );
  const [loading, setLoading] = createSignal(() => !props.initialCliente);
  const [notFound, setNotFound] = createSignal(false);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  // Campos editables
  const [razonSocial, setRazonSocial] = createSignal(
    () => props.initialCliente?.razon_social ?? "",
  );
  const [nitRut, setNitRut] = createSignal(
    () => props.initialCliente?.nit_rut ?? "",
  );
  const [telefono, setTelefono] = createSignal(
    () => props.initialCliente?.telefono ?? "",
  );
  const [correo, setCorreo] = createSignal(
    () => props.initialCliente?.correo_contacto ?? "",
  );
  const [direccion, setDireccion] = createSignal(
    () => props.initialCliente?.direccion ?? "",
  );
  const [error, setError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  // Modal cambio de estado (Activo / Pausado / Baja)
  const [targetState, setTargetState] = createSignal<EstadoCliente | null>(
    null,
  );
  const [motivo, setMotivo] = createSignal("");
  const [stateError, setStateError] = createSignal<string | null>(null);
  const [stateBusy, setStateBusy] = createSignal(false);

  // Modal eliminar (exclusivo admin)
  const [deleteOpen, setDeleteOpen] = createSignal(false);
  const [deleteError, setDeleteError] = createSignal<string | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  const canOperate = createMemo(() => {
    const rol = user()?.rol;
    return rol === "admin" || rol === "operador_interno";
  });
  const isAdmin = createMemo(() => user()?.rol === "admin");

  const applyCliente = (c: Cliente) => {
    setCliente(c);
    setRazonSocial(c.razon_social);
    setNitRut(c.nit_rut);
    setTelefono(c.telefono ?? "");
    setCorreo(c.correo_contacto ?? "");
    setDireccion(c.direccion ?? "");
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
        const data = await api.catalogos.clientes.obtener(idNum);
        applyCliente(data);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "No se pudo cargar el cliente.",
          );
        }
      } finally {
        setLoading(false);
      }
    })();
  });

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    const current = cliente();
    if (!current) return;
    setError(null);
    setSaving(true);
    try {
      const updated = await api.catalogos.clientes.actualizar(
        current.id_cliente,
        {
          razon_social: razonSocial(),
          nit_rut: nitRut(),
          telefono: telefono(),
          correo_contacto: correo(),
          direccion: direccion(),
        },
      );
      applyCliente(updated);
      notify("Datos del cliente actualizados.", "primary");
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

  const handleConfirmState = async (reason: string) => {
    const current = cliente();
    const nextState = targetState();
    if (!current || !nextState) return;
    setStateError(null);
    setStateBusy(true);
    try {
      const updated = await api.catalogos.clientes.cambiarEstado(
        current.id_cliente,
        {
          estado: nextState,
          motivo: reason,
        },
      );
      applyCliente(updated);
      setTargetState(null);
      setMotivo("");
      notify(`Estado cambiado a ${updated.estado}.`, "primary");
    } catch (err) {
      setStateError(
        err instanceof ApiError
          ? err.message
          : "No se pudo actualizar el estado.",
      );
    } finally {
      setStateBusy(false);
    }
  };

  const handleDelete = async () => {
    const current = cliente();
    if (!current) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      await api.catalogos.clientes.eliminar(current.id_cliente);
      notify("Cliente eliminado del catálogo.", "primary");
      void navigate("/catalogos/clientes");
    } catch (err) {
      setDeleteError(
        err instanceof ApiError
          ? err.message
          : "No se pudo eliminar el cliente.",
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
            icon="person_search"
            title="Cargando cliente..."
            description="Obteniendo ficha comercial desde el servidor."
          />
        </article>
      }
    >
      <Show
        when={!notFound() && cliente()}
        fallback={
          <article class="no-elevate border small-round padding surface-container-lowest">
            <EmptyState
              icon="person_search"
              title={
                loadError() ? "Error al cargar cliente" : "Cliente no encontrado"
              }
              description={
                loadError() ??
                "El cliente solicitado no existe o fue eliminado del catálogo."
              }
              action={
                <a
                  href="/catalogos/clientes"
                  class="button border small-round"
                >
                  <i>arrow_back</i>
                  <span>Volver a clientes</span>
                </a>
              }
            />
          </article>
        }
      >
        {(cli) => (
          <div class="lc-stack">
            <EntityHeaderCard
              title={cli().razon_social}
              subtitle={`CLI-${cli().id_cliente} · NIT / RUT ${cli().nit_rut}`}
              badges={<StatusChip {...CLIENT_STATUS_META[cli().estado]} />}
              actions={
                <Show when={canOperate()}>
                  <Show when={cli().estado === "Activo"}>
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
                      cli().estado === "Pausado" ||
                      (cli().estado === "Baja" && isAdmin())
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

                  <Show when={isAdmin() && cli().estado !== "Baja"}>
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
                <Show when={cli().estado !== "Activo"}>
                  <AlertBanner
                    tone="error"
                    icon="block"
                    message={`Bloqueo comercial activo: mientras este cliente esté en estado ${cli().estado}, el sistema impide consolidar solicitudes o registrar nuevos envíos directos.`}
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
        subtitle={`Esta acción queda registrada en Auditoría para ${cli().razon_social}.`}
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
        title={`Eliminar ${cli().razon_social}`}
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
          <strong>{cli().razon_social}</strong> (NIT {cli().nit_rut})?
        </p>
      </ConfirmModal>
    </div>
        )}
      </Show>
    </Show>
  );
}
