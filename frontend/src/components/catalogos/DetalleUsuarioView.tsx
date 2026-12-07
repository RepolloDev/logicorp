import { navigate } from "astro:transitions/client";
import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import ConfirmModal from "@components/ui/ConfirmModal";
import EmptyState from "@components/ui/EmptyState";
import EntityHeaderCard from "@components/ui/EntityHeaderCard";
import StatusChip from "@components/ui/StatusChip";
import {
  ApiError,
  api,
  type Cliente,
  ROL_LABELS,
  type RolUsuario,
  type Usuario,
} from "@api/index";
import { USER_ROLE_META } from "@lib/status";
import { notify, sessionStore, useState } from "@stores/index";

interface Props {
  id: string;
  initialUsuario?: Usuario;
  clientes?: Cliente[];
}

const ALL_ROLES: RolUsuario[] = [
  "admin",
  "gerente",
  "operador_interno",
  "operador_almacen",
  "cliente",
];

const DEFAULT_INTERNAL_TEMP_PASSWORD = "LogiCorp2026";

export default function DetalleUsuarioView(props: Props) {
  const user = useState(sessionStore);
  const [usuario, setUsuario] = createSignal<Usuario | null>(
    () => props.initialUsuario ?? null,
  );
  const [clientes, setClientes] = createSignal<Cliente[]>(
    () => props.clientes ?? [],
  );
  const [loading, setLoading] = createSignal(() => !props.initialUsuario);
  const [notFound, setNotFound] = createSignal(false);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const [nombre, setNombre] = createSignal(
    () => props.initialUsuario?.nombre ?? "",
  );
  const [correo, setCorreo] = createSignal(
    () => props.initialUsuario?.correo ?? "",
  );
  const [rol, setRol] = createSignal<RolUsuario>(
    () => props.initialUsuario?.rol ?? "operador_interno",
  );
  const [clienteId, setClienteId] = createSignal<string>(() =>
    props.initialUsuario?.id_cliente
      ? String(props.initialUsuario.id_cliente)
      : props.clientes?.[0]
        ? String(props.clientes[0].id_cliente)
        : "",
  );
  const [activo, setActivo] = createSignal(
    () => props.initialUsuario?.activo ?? true,
  );

  const [error, setError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  const [deleteOpen, setDeleteOpen] = createSignal(false);
  const [deleteError, setDeleteError] = createSignal<string | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  const [resetOpen, setResetOpen] = createSignal(false);
  const [tempPassword, setTempPassword] = createSignal(
    DEFAULT_INTERNAL_TEMP_PASSWORD,
  );
  const [resetError, setResetError] = createSignal<string | null>(null);
  const [resetting, setResetting] = createSignal(false);
  const [lastResetResult, setLastResetResult] = createSignal<{
    passwordTemporal: string;
    detail: string;
  } | null>(null);

  const isAdmin = createMemo(() => user()?.rol === "admin");

  const linkedClient = createMemo(() => {
    const u = usuario();
    return u?.id_cliente
      ? (clientes().find((c) => c.id_cliente === u.id_cliente) ?? null)
      : null;
  });

  const hasClientNit = createMemo(() => Boolean(linkedClient()?.nit_rut));

  const applyUsuario = (u: Usuario, cliList?: Cliente[]) => {
    setUsuario(u);
    setNombre(u.nombre);
    setCorreo(u.correo);
    setRol(u.rol);
    const list = cliList ?? clientes();
    setClienteId(
      u.id_cliente
        ? String(u.id_cliente)
        : list[0]
          ? String(list[0].id_cliente)
          : "",
    );
    setActivo(u.activo);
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
        const [nextUsuario, nextClientes] = await Promise.all([
          api.catalogos.usuarios.obtener(idNum),
          api.catalogos.clientes.listar(),
        ]);
        setClientes(nextClientes);
        applyUsuario(nextUsuario, nextClientes);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "No se pudo cargar el usuario.",
          );
        }
      } finally {
        setLoading(false);
      }
    })();
  });

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    const current = usuario();
    if (!current) return;
    setError(null);
    setSaving(true);
    try {
      const updated = await api.catalogos.usuarios.actualizar(
        current.id_usuario,
        {
          nombre: nombre(),
          correo: correo(),
          rol: rol(),
          id_cliente: rol() === "cliente" ? Number(clienteId()) || null : null,
          activo: activo(),
        },
      );
      applyUsuario(updated);
      notify(`Usuario ${updated.correo} actualizado.`, "primary");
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

  const handleResetPassword = async () => {
    const current = usuario();
    if (!current) return;
    setResetError(null);
    const customPass = tempPassword().trim();
    if (!hasClientNit() && customPass.length < 6) {
      setResetError(
        "La contraseña temporal debe tener al menos 6 caracteres.",
      );
      return;
    }

    setResetting(true);
    try {
      const res = await api.catalogos.usuarios.resetPassword(
        current.id_usuario,
        hasClientNit() ? undefined : { password_temporal: customPass },
      );
      setLastResetResult({
        passwordTemporal: res.password_temporal,
        detail: res.detail,
      });
      setResetOpen(false);
      notify(
        `Contraseña restablecida a ${res.password_temporal}.`,
        "primary",
      );
    } catch (err) {
      setResetError(
        err instanceof ApiError
          ? err.message
          : "No se pudo restablecer la contraseña.",
      );
    } finally {
      setResetting(false);
    }
  };

  const handleDelete = async () => {
    const current = usuario();
    if (!current) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      await api.catalogos.usuarios.eliminar(current.id_usuario);
      notify(`Usuario ${current.correo} eliminado.`, "primary");
      void navigate("/catalogos/usuarios");
    } catch (err) {
      setDeleteError(
        err instanceof ApiError
          ? err.message
          : "No se pudo eliminar el usuario.",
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
            icon="manage_accounts"
            title="Cargando usuario..."
            description="Obteniendo permisos y datos de acceso desde el servidor."
          />
        </article>
      }
    >
      <Show
        when={!notFound() && usuario()}
        fallback={
          <article class="no-elevate border small-round padding surface-container-lowest">
            <EmptyState
              icon="manage_accounts"
              title={
                loadError()
                  ? "Error al cargar usuario"
                  : "Usuario no encontrado"
              }
              description={
                loadError() ??
                "La cuenta solicitada no existe o fue eliminada del sistema."
              }
              action={
                <a
                  href="/catalogos/usuarios"
                  class="button border small-round"
                >
                  <i>arrow_back</i>
                  <span>Volver a usuarios</span>
                </a>
              }
            />
          </article>
        }
      >
        {(u) => (
          <div class="lc-stack">
            <EntityHeaderCard
              title={u().nombre}
              subtitle={u().correo}
              badges={
                <>
                  <StatusChip {...USER_ROLE_META[u().rol]} />
                  <StatusChip
                    label={u().activo ? "Activo" : "Inactivo"}
                    toneClass={
                      u().activo
                        ? "primary-container"
                        : "surface-container-highest"
                    }
                  />
                </>
              }
        actions={
          <Show when={isAdmin()}>
            <button
              type="button"
              class="border small small-round"
              style={{ margin: "0" }}
              onClick={() => {
                setResetError(null);
                setTempPassword(DEFAULT_INTERNAL_TEMP_PASSWORD);
                setResetOpen(true);
              }}
            >
              <i>lock_reset</i>
              <span>Resetear contraseña</span>
            </button>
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
              <span>Eliminar usuario</span>
            </button>
          </Show>
        }
        banner={
          <Show when={lastResetResult()}>
            {(res) => (
              <AlertBanner tone="primary" icon="key">
                <span class="small-text">
                  Contraseña restablecida temporalmente a{" "}
                  <strong>{res().passwordTemporal}</strong>
                  {res().detail ? ` (${res().detail})` : ""}.
                </span>
              </AlertBanner>
            )}
          </Show>
        }
      />

      <article class="no-elevate border small-round padding surface-container-lowest">
        <h6 class="no-margin bold">Permisos y datos de acceso</h6>
        <div class="small-space" />

        <form class="lc-form-stack" onSubmit={(e) => void handleSave(e)}>
          <Show when={error()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <div class="grid">
            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>person</i>
                <input
                  id="edit-usr-nombre"
                  type="text"
                  placeholder=" "
                  required
                  disabled={!isAdmin()}
                  class={{ active: Boolean(nombre()) }}
                  value={nombre()}
                  onInput={(e) => setNombre(e.currentTarget.value)}
                />
                <label
                  for="edit-usr-nombre"
                  class={{ active: Boolean(nombre()) }}
                >
                  Nombre completo *
                </label>
              </div>
            </div>
            <div class="s6">
              <div class="field label prefix border small-round no-margin">
                <i>mail</i>
                <input
                  id="edit-usr-email"
                  type="email"
                  placeholder=" "
                  required
                  disabled={!isAdmin()}
                  class={{ active: Boolean(correo()) }}
                  value={correo()}
                  onInput={(e) => setCorreo(e.currentTarget.value)}
                />
                <label
                  for="edit-usr-email"
                  class={{ active: Boolean(correo()) }}
                >
                  Correo electrónico *
                </label>
              </div>
            </div>
          </div>

          <div class="grid">
            <div class="s6">
              <div class="field label prefix suffix border small-round no-margin">
                <i>admin_panel_settings</i>
                <select
                  id="edit-usr-rol"
                  disabled={!isAdmin()}
                  value={rol()}
                  onChange={(e) => setRol(e.currentTarget.value as RolUsuario)}
                >
                  <For each={ALL_ROLES}>
                    {(r) => <option value={r}>{ROL_LABELS[r]}</option>}
                  </For>
                </select>
                <label for="edit-usr-rol" class="active">
                  Rol asignado *
                </label>
                <i>arrow_drop_down</i>
              </div>
            </div>

            <Show when={rol() === "cliente"}>
              <div class="s6">
                <div class="field label prefix suffix border small-round no-margin">
                  <i>business</i>
                  <select
                    id="edit-usr-cli"
                    disabled={!isAdmin()}
                    value={clienteId()}
                    onChange={(e) => setClienteId(e.currentTarget.value)}
                  >
                    <For each={clientes()}>
                      {(c) => (
                        <option value={String(c.id_cliente)}>
                          {c.razon_social} ({c.nit_rut})
                        </option>
                      )}
                    </For>
                  </select>
                  <label for="edit-usr-cli" class="active">
                    Cliente vinculado *
                  </label>
                  <i>arrow_drop_down</i>
                </div>
              </div>
            </Show>
          </div>

          <div class="lc-switch-row">
            <label class="switch">
              <input
                id="edit-usr-activo"
                type="checkbox"
                disabled={!isAdmin()}
                checked={activo()}
                onChange={(e) => setActivo(e.currentTarget.checked)}
              />
              <span />
            </label>
            <label
              for="edit-usr-activo"
              class="small-text"
              style={{ cursor: isAdmin() ? "pointer" : "default" }}
            >
              Cuenta habilitada para iniciar sesión
            </label>
          </div>

          <Show when={isAdmin()}>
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
        open={resetOpen()}
        onClose={() => setResetOpen(false)}
        onConfirm={handleResetPassword}
        title={`Resetear contraseña · ${u().nombre}`}
        subtitle="La nueva contraseña temporal se aplicará de inmediato y quedará registrada en Auditoría."
        confirmLabel="Confirmar reseteo"
        confirmIcon="lock_reset"
        confirmTone="primary"
        busy={resetting()}
        busyLabel="Restableciendo..."
        error={resetError()}
      >
        <Show
          when={hasClientNit()}
          fallback={
            <>
              <p class="small-text no-margin">
                Define o confirma la contraseña temporal para la cuenta interna{" "}
                <strong>{u().correo}</strong>:
              </p>
              <div class="field label prefix border small-round no-margin">
                <i>key</i>
                <input
                  id="reset-temp-pass"
                  type="text"
                  placeholder=" "
                  required
                  minlength={6}
                  class={{ active: Boolean(tempPassword()) }}
                  value={tempPassword()}
                  onInput={(e) => setTempPassword(e.currentTarget.value)}
                />
                <label
                  for="reset-temp-pass"
                  class={{ active: Boolean(tempPassword()) }}
                >
                  Contraseña temporal (mín. 6 caracteres) *
                </label>
              </div>
              <div class="small-text" style={{ opacity: "0.75" }}>
                Valor sugerido por defecto: <strong>{DEFAULT_INTERNAL_TEMP_PASSWORD}</strong>.
              </div>
            </>
          }
        >
          <p class="small-text no-margin">
            Se restablecerá la contraseña de acceso para{" "}
            <strong>{u().correo}</strong> al NIT/RUT de su empresa cliente:
          </p>
          <article class="no-elevate border small-round small-padding surface-container-low">
            <div class="small-text" style={{ opacity: "0.75" }}>
              NIT/RUT de {linkedClient()!.razon_social}
            </div>
            <div class="bold" style={{ "font-size": "1rem" }}>
              {linkedClient()!.nit_rut}
            </div>
          </article>
        </Show>
      </ConfirmModal>

      <ConfirmModal
        open={deleteOpen()}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title={`Eliminar cuenta ${u().correo}`}
        subtitle="Se recomienda desactivar cuentas con actividad histórica en lugar de eliminarlas."
        confirmLabel="Eliminar usuario"
        confirmIcon="delete"
        confirmTone="error"
        busy={deleting()}
        busyLabel="Eliminando..."
        error={deleteError()}
      >
        <p class="small-text no-margin">
          ¿Confirmas eliminar permanentemente la cuenta{" "}
          <strong>{u().correo}</strong>?
        </p>
      </ConfirmModal>
    </div>
        )}
      </Show>
    </Show>
  );
}
