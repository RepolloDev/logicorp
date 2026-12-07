import { navigate } from "astro:transitions/client";
import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { api, clearAuthTokens } from "@api/index";
import { clearSession, sessionStore, useState } from "@stores/index";

interface Props {
  currentPath: string;
}

interface ClientNavItem {
  label: string;
  href: string;
  icon: string;
  exact?: boolean;
}

const CLIENT_NAV_ITEMS: ClientNavItem[] = [
  {
    label: "Tablero",
    href: "/cliente",
    icon: "dashboard",
    exact: true,
  },
  {
    label: "Mis solicitudes",
    href: "/cliente/solicitudes",
    icon: "request_quote",
  },
  {
    label: "Mis envíos",
    href: "/cliente/envios",
    icon: "local_shipping",
  },
];

function isClientNavActive(path: string, item: ClientNavItem): boolean {
  const clean = path.replace(/\/+$/, "") || "/";
  if (item.exact) return clean === item.href;
  return clean === item.href || clean.startsWith(`${item.href}/`);
}

export default function ClienteSidebarShell(props: Props) {
  const user = useState(sessionStore);
  const [activePath, setActivePath] = createSignal(() => props.currentPath);

  onSettled(() => {
    const syncPath = () => setActivePath(window.location.pathname);
    syncPath();
    document.addEventListener("astro:after-swap", syncPath);
    document.addEventListener("astro:page-load", syncPath);

    void api.auth
      .me()
      .then((me) => {
        sessionStore.set(me);
        if (me.rol !== "cliente") {
          void navigate(me.rol === "operador_almacen" ? "/almacen" : "/tablero");
        }
      })
      .catch(() => {
        clearAuthTokens();
        clearSession();
        void navigate("/auth/login");
      });

    return () => {
      document.removeEventListener("astro:after-swap", syncPath);
      document.removeEventListener("astro:page-load", syncPath);
    };
  });

  const handleLogout = async () => {
    await api.auth.logout();
    clearSession();
    void navigate("/auth/login");
  };

  return (
    <nav class="left max surface-container-low" aria-label="Navegación Portal Cliente">
      <header>
        <nav>
          <a
            href="/cliente"
            aria-label="LogiCorp Portal Cliente"
            class="button square small-round primary"
          >
            <i>inventory_2</i>
          </a>
          <div class="max">
            <h6 class="no-margin bold">LogiCorp</h6>
            <span class="small-text">Portal Cliente</span>
          </div>
        </nav>
      </header>

      <div class="lc-nav-scroll">
        <For each={CLIENT_NAV_ITEMS}>
          {(item) => {
            const active = createMemo(() =>
              isClientNavActive(activePath(), item),
            );
            return (
              <a
                href={item.href}
                class={{ "lc-nav-link": true, active: active() }}
                title={item.label}
                aria-current={active() ? "page" : undefined}
              >
                <i>{item.icon}</i>
                <span>{item.label}</span>
              </a>
            );
          }}
        </For>
      </div>

      <footer class="vertical-padding">
        <hr />
        <div class="small-space" />

        <Show when={user()}>
          {(current) => (
            <article
              class="no-elevate border small-round small-padding surface-container"
              style={{
                "inline-size": "100%",
                "max-inline-size": "100%",
                margin: "0",
                "box-sizing": "border-box",
              }}
              title={`${current().correo} · Cliente`}
            >
              <div
                class="row small-space"
                style={{ "min-inline-size": "0", overflow: "hidden" }}
              >
                <i class="primary-text" style={{ "flex-shrink": "0" }}>
                  business
                </i>
                <div class="max" style={{ "min-inline-size": "0", overflow: "hidden" }}>
                  <div
                    class="bold small-text"
                    style={{
                      overflow: "hidden",
                      "text-overflow": "ellipsis",
                      "white-space": "nowrap",
                    }}
                  >
                    {current().nombre}
                  </div>
                  <div
                    class="small-text"
                    style={{
                      overflow: "hidden",
                      "text-overflow": "ellipsis",
                      "white-space": "nowrap",
                      opacity: "0.8",
                    }}
                  >
                    {current().correo}
                  </div>
                </div>
              </div>
            </article>
          )}
        </Show>

        <div class="small-space" />

        <button
          type="button"
          class="error small-round responsive"
          style={{ margin: "0" }}
          onClick={() => void handleLogout()}
        >
          <i>logout</i>
          <span>Cerrar Sesión</span>
        </button>
      </footer>
    </nav>
  );
}
