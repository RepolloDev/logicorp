import { navigate } from "astro:transitions/client";
import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { AUTH_SOURCE, clearAuthTokens, dataMiddleware, ROLE_LABELS } from "@data/index";
import { isNavActive, NAV_ITEMS } from "@lib/navigation";
import { sessionStore, useState } from "@stores/index";

interface Props {
  currentPath: string;
}

export default function SidebarShell(props: Props) {
  const user = useState(sessionStore);
  const [activePath, setActivePath] = createSignal(() => props.currentPath);
  const [openGroups, setOpenGroups] = createSignal<Record<string, boolean>>({});

  onSettled(() => {
    const syncPath = () => setActivePath(window.location.pathname);
    syncPath();
    document.addEventListener("astro:after-swap", syncPath);
    document.addEventListener("astro:page-load", syncPath);

    if (AUTH_SOURCE === "django") {
      void dataMiddleware.auth
        .me()
        .then((me) => {
          sessionStore.set(me);
        })
        .catch(() => {
          clearAuthTokens();
          void navigate("/auth/login");
        });
    }

    return () => {
      document.removeEventListener("astro:after-swap", syncPath);
      document.removeEventListener("astro:page-load", syncPath);
    };
  });

  const visibleItems = createMemo(() =>
    NAV_ITEMS.filter((item) => item.roles.includes(user().rol)),
  );

  const toggleGroup = (href: string, currentlyOpen: boolean) => {
    setOpenGroups((prev) => ({ ...prev, [href]: !currentlyOpen }));
  };

  const handleLogout = async () => {
    await dataMiddleware.auth.logout();
    void navigate("/auth/login");
  };

  return (
    <nav class="left max surface-container-low" aria-label="Navegación principal">
      <header>
        <nav>
          <a
            href="/"
            aria-label="LogiCorp Inicio"
            class="button square small-round primary"
          >
            <i>local_shipping</i>
          </a>
          <div class="max">
            <h6 class="no-margin bold">LogiCorp</h6>
            <span class="small-text">Bolivia - Chile</span>
          </div>
        </nav>
      </header>

      <div class="lc-nav-scroll">
        <For each={visibleItems()}>
          {(item) => {
            const visibleChildren = createMemo(() =>
              (item.children ?? []).filter((child) =>
                child.roles.includes(user().rol),
              ),
            );
            const hasChildren = createMemo(() => visibleChildren().length > 0);
            const groupActive = createMemo(() =>
              hasChildren()
                ? visibleChildren().some((child) =>
                    isNavActive(
                      activePath(),
                      child.href,
                      child.extraActivePrefixes,
                    ),
                  ) || isNavActive(activePath(), item.href)
                : isNavActive(activePath(), item.href),
            );
            const isExpanded = createMemo(() => {
              const explicit = openGroups()[item.href];
              if (explicit !== undefined) return explicit;
              return groupActive();
            });

            return (
              <Show
                when={hasChildren()}
                fallback={
                  <a
                    href={item.href}
                    class={{ "lc-nav-link": true, active: groupActive() }}
                    title={item.label}
                    aria-current={groupActive() ? "page" : undefined}
                  >
                    <i>{item.icon}</i>
                    <span>{item.label}</span>
                  </a>
                }
              >
                <div class="lc-nav-group">
                  <button
                    type="button"
                    class={{
                      "lc-nav-group-trigger": true,
                      active: groupActive() && !isExpanded(),
                    }}
                    aria-expanded={isExpanded() ? "true" : "false"}
                    onClick={() => toggleGroup(item.href, isExpanded())}
                  >
                    <i>{item.icon}</i>
                    <span class="max" style={{ "text-align": "left" }}>
                      {item.label}
                    </span>
                    <i
                      class="lc-nav-chevron"
                      style={{
                        transform: isExpanded()
                          ? "rotate(180deg)"
                          : "rotate(0deg)",
                      }}
                    >
                      expand_more
                    </i>
                  </button>

                  <Show when={isExpanded()}>
                    <div class="lc-nav-sublist">
                      <For each={visibleChildren()}>
                        {(child) => {
                          const childActive = createMemo(() =>
                            isNavActive(
                              activePath(),
                              child.href,
                              child.extraActivePrefixes,
                            ),
                          );
                          return (
                            <a
                              href={child.href}
                              class={{
                                "lc-nav-sublink": true,
                                active: childActive(),
                              }}
                              title={child.label}
                              aria-current={childActive() ? "page" : undefined}
                            >
                              <i>{child.icon}</i>
                              <span>{child.label}</span>
                            </a>
                          );
                        }}
                      </For>
                    </div>
                  </Show>
                </div>
              </Show>
            );
          }}
        </For>
      </div>

      <footer class="vertical-padding">
        <hr />
        <div class="small-space" />

        <article
          class="no-elevate border small-round small-padding surface-container"
          style={{
            "inline-size": "100%",
            "max-inline-size": "100%",
            margin: "0",
            "box-sizing": "border-box",
          }}
          title={`${user().email} · ${ROLE_LABELS[user().rol]}`}
        >
          <div class="row small-space" style={{ "min-inline-size": "0", overflow: "hidden" }}>
            <i class="primary-text" style={{ "flex-shrink": "0" }}>account_circle</i>
            <div class="max" style={{ "min-inline-size": "0", overflow: "hidden" }}>
              <div
                class="bold small-text"
                style={{
                  overflow: "hidden",
                  "text-overflow": "ellipsis",
                  "white-space": "nowrap",
                }}
              >
                {user().email}
              </div>
              <div
                class="small-text"
                style={{
                  overflow: "hidden",
                  "text-overflow": "ellipsis",
                  "white-space": "nowrap",
                }}
              >
                {ROLE_LABELS[user().rol]}
              </div>
            </div>
          </div>
          <div class="tooltip top">
            {user().email} · {ROLE_LABELS[user().rol]}
          </div>
        </article>

        <div class="small-space" />

        <button
          type="button"
          class="error small-round"
          style={{
            "inline-size": "100%",
            "max-inline-size": "100%",
            margin: "0",
            "box-sizing": "border-box",
          }}
          onClick={handleLogout}
        >
          <i>logout</i>
          <span>Cerrar Sesión</span>
        </button>
      </footer>
    </nav>
  );
}
