import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import EmptyState from "@components/ui/EmptyState";
import FilterToolbar, { type FilterOption } from "@components/ui/FilterToolbar";
import KpiStrip, { type KpiItem } from "@components/ui/KpiStrip";
import RightDrawer from "@components/ui/RightDrawer";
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
import { catalogDrawerStore, notify, useState } from "@stores/index";

interface Props {
  initialUsuarios?: Usuario[];
  clientes?: Cliente[];
}

type RoleFilter = "Todos" | RolUsuario;

const ALL_ROLES: RolUsuario[] = [
  "admin",
  "gerente",
  "operador_interno",
  "operador_almacen",
  "cliente",
];

export default function UsuariosView(props: Props) {
  const activeDrawer = useState(catalogDrawerStore);
  const [usuarios, setUsuarios] = createSignal<Usuario[]>(
    () => props.initialUsuarios ?? [],
  );
  const [clientes, setClientes] = createSignal<Cliente[]>(
    () => props.clientes ?? [],
  );
  const [loading, setLoading] = createSignal(
    () => (props.initialUsuarios?.length ?? 0) === 0,
  );
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [roleFilter, setRoleFilter] = createSignal<RoleFilter>("Todos");
  const [query, setQuery] = createSignal("");

  // Drawer de creación
  const [nombre, setNombre] = createSignal("");
  const [correo, setCorreo] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [rol, setRol] = createSignal<RolUsuario>("operador_interno");
  const [clienteId, setClienteId] = createSignal<string>(() =>
    props.clientes?.[0] ? String(props.clientes[0].id_cliente) : "",
  );
  const [activo, setActivo] = createSignal(true);
  const [formError, setFormError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  onSettled(() => {
    void (async () => {
      setLoadError(null);
      try {
        const [nextUsuarios, nextClientes] = await Promise.all([
          api.catalogos.usuarios.listar(),
          api.catalogos.clientes.listar(),
        ]);
        setUsuarios(nextUsuarios);
        setClientes(nextClientes);
        if (!clienteId() && nextClientes[0]) {
          setClienteId(String(nextClientes[0].id_cliente));
        }
      } catch (err) {
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "No se pudieron cargar los usuarios.",
        );
      } finally {
        setLoading(false);
      }
    })();
  });

  const drawerOpen = createMemo(() => activeDrawer() === "usuario");

  const counts = createMemo(() => {
    const list = usuarios();
    return {
      total: list.length,
      activos: list.filter((u) => u.activo).length,
      inactivos: list.filter((u) => !u.activo).length,
    };
  });

  const kpiItems = createMemo<KpiItem[]>(() => [
    {
      label: "Total cuentas",
      value: counts().total,
    },
    {
      label: "Activas",
      value: counts().activos,
      valueClass: "primary-text",
    },
    {
      label: "Desactivadas",
      value: counts().inactivos,
    },
  ]);

  const filterOptions = createMemo<FilterOption<RoleFilter>[]>(() => [
    { value: "Todos", label: "Todos", count: usuarios().length },
    ...ALL_ROLES.map((r) => ({
      value: r,
      label: USER_ROLE_META[r].label,
    })),
  ]);

  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase();
    const rf = roleFilter();
    return usuarios().filter((u) => {
      if (rf !== "Todos" && u.rol !== rf) return false;
      if (!q) return true;
      return `${u.nombre} ${u.correo} ${ROL_LABELS[u.rol]} ${u.cliente_razon_social ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  });

  const closeDrawer = () => {
    catalogDrawerStore.set(null);
    setNombre("");
    setCorreo("");
    setPassword("");
    setRol("operador_interno");
    setActivo(true);
    setFormError(null);
  };

  const handleCreate = async (event: SubmitEvent) => {
    event.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const created = await api.catalogos.usuarios.crear({
        nombre: nombre(),
        correo: correo(),
        password: password() || undefined,
        rol: rol(),
        id_cliente: rol() === "cliente" ? Number(clienteId()) || null : null,
        activo: activo(),
      });
      setUsuarios((prev) => [created, ...prev]);
      closeDrawer();
      notify(`Usuario ${created.correo} creado correctamente.`, "primary");
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "No se pudo crear el usuario.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div class="lc-stack">
      <Show when={loadError()}>
        {(err) => <AlertBanner tone="error" message={err()} />}
      </Show>

      <KpiStrip columns={3} items={kpiItems()} />

      <FilterToolbar<RoleFilter>
        options={filterOptions()}
        activeValue={roleFilter()}
        onSelect={setRoleFilter}
        query={query()}
        onQueryChange={setQuery}
        searchPlaceholder="Buscar nombre o correo..."
        ariaLabel="Filtrar usuarios por rol"
      />

      <article class="no-elevate border small-round no-padding surface-container-lowest">
        <Show
          when={!loading() && filtered().length > 0}
          fallback={
            <EmptyState
              icon="manage_accounts"
              title={
                loading()
                  ? "Cargando usuarios..."
                  : "No hay usuarios que coincidan"
              }
              description={
                loading()
                  ? "Obteniendo cuentas y roles desde el servidor."
                  : "Ajusta el filtro o crea una nueva cuenta desde el botón superior."
              }
            />
          }
        >
          <table class="lc-table">
            <thead>
              <tr>
                <th style={{ width: "30%" }}>Nombre y correo</th>
                <th style={{ width: "18%" }}>Rol</th>
                <th style={{ width: "26%" }}>Cliente vinculado</th>
                <th style={{ width: "12%" }}>Estado</th>
                <th style={{ width: "14%", "text-align": "right" }}>Acción</th>
              </tr>
            </thead>
            <tbody>
              <For each={filtered()}>
                {(u) => (
                  <tr>
                    <td>
                      <div class="bold">{u.nombre}</div>
                      <div class="small-text" style={{ opacity: "0.72" }}>
                        {u.correo}
                      </div>
                    </td>
                    <td>
                      <StatusChip {...USER_ROLE_META[u.rol]} />
                    </td>
                    <td class="small-text">
                      {u.cliente_razon_social ?? "Personal interno LogiCorp"}
                    </td>
                    <td>
                      <StatusChip
                        label={u.activo ? "Activo" : "Inactivo"}
                        toneClass={
                          u.activo
                            ? "primary-container"
                            : "surface-container-highest"
                        }
                      />
                    </td>
                    <td style={{ "text-align": "right" }}>
                      <a
                        href={`/catalogos/usuarios/${u.id_usuario}`}
                        class="button border small small-round"
                        style={{ margin: "0" }}
                      >
                        <i>visibility</i>
                        <span>Ver detalle</span>
                      </a>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </Show>
      </article>

      <RightDrawer
        open={drawerOpen()}
        onClose={closeDrawer}
        title="Nuevo usuario"
        subtitle="Crea una cuenta de acceso y asigna su rol operativo"
        width="34rem"
        footer={
          <>
            <button
              type="button"
              class="border small-round"
              disabled={saving()}
              onClick={closeDrawer}
            >
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              form="form-nuevo-usuario"
              class="primary small-round"
              disabled={saving()}
            >
              <i>save</i>
              <span>{saving() ? "Guardando..." : "Crear usuario"}</span>
            </button>
          </>
        }
      >
        <form
          id="form-nuevo-usuario"
          class="lc-form-stack"
          onSubmit={(e) => void handleCreate(e)}
        >
          <Show when={formError()}>
            {(err) => <AlertBanner tone="error" message={err()} />}
          </Show>

          <div class="field label prefix border small-round no-margin">
            <i>person</i>
            <input
              id="new-usr-nombre"
              type="text"
              placeholder=" "
              required
              class={{ active: Boolean(nombre()) }}
              value={nombre()}
              onInput={(e) => setNombre(e.currentTarget.value)}
            />
            <label for="new-usr-nombre" class={{ active: Boolean(nombre()) }}>
              Nombre completo *
            </label>
          </div>

          <div class="field label prefix border small-round no-margin">
            <i>mail</i>
            <input
              id="new-usr-email"
              type="email"
              placeholder=" "
              required
              class={{ active: Boolean(correo()) }}
              value={correo()}
              onInput={(e) => setCorreo(e.currentTarget.value)}
            />
            <label for="new-usr-email" class={{ active: Boolean(correo()) }}>
              Correo electrónico *
            </label>
          </div>

          <div class="field label prefix border small-round no-margin">
            <i>lock</i>
            <input
              id="new-usr-pass"
              type="password"
              placeholder=" "
              minlength={6}
              class={{ active: Boolean(password()) }}
              value={password()}
              onInput={(e) => setPassword(e.currentTarget.value)}
            />
            <label for="new-usr-pass" class={{ active: Boolean(password()) }}>
              Contraseña inicial (opcional en modo demo)
            </label>
          </div>

          <div class="field label prefix suffix border small-round no-margin">
            <i>admin_panel_settings</i>
            <select
              id="new-usr-rol"
              value={rol()}
              onChange={(e) => setRol(e.currentTarget.value as RolUsuario)}
            >
              <For each={ALL_ROLES}>
                {(r) => <option value={r}>{ROL_LABELS[r]}</option>}
              </For>
            </select>
            <label for="new-usr-rol" class="active">
              Rol del sistema *
            </label>
            <i>arrow_drop_down</i>
          </div>

          <Show when={rol() === "cliente"}>
            <div class="field label prefix suffix border small-round no-margin">
              <i>business</i>
              <select
                id="new-usr-cli"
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
              <label for="new-usr-cli" class="active">
                Empresa cliente vinculada *
              </label>
              <i>arrow_drop_down</i>
            </div>
          </Show>

          <div class="lc-switch-row">
            <label class="switch">
              <input
                id="new-usr-activo"
                type="checkbox"
                checked={activo()}
                onChange={(e) => setActivo(e.currentTarget.checked)}
              />
              <span />
            </label>
            <label
              for="new-usr-activo"
              class="small-text"
              style={{ cursor: "pointer" }}
            >
              Cuenta activa al registrarse
            </label>
          </div>
        </form>
      </RightDrawer>
    </div>
  );
}
