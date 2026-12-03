import { navigate } from "astro:transitions/client";
import { createSignal, For, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import {
  AUTH_SOURCE,
  DataClientError,
  dataMiddleware,
  DEMO_USERS,
  ROLE_LABELS,
  type UserRole,
} from "@data/index";
import { sessionStore, switchDemoRole } from "@stores/index";

const demoEntries = (Object.keys(DEMO_USERS) as UserRole[]).map((role) => ({
  role,
  label: ROLE_LABELS[role],
  user: DEMO_USERS[role],
}));

export default function LoginForm() {
  const [email, setEmail] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [showPassword, setShowPassword] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);

  const enterAsRole = async (role: UserRole) => {
    setError(null);
    if (AUTH_SOURCE === "django") {
      setSubmitting(true);
      try {
        const res = await dataMiddleware.auth.login({
          correo: DEMO_USERS[role].email,
          password: "demo1234",
        });
        sessionStore.set(res.user);
        void navigate(res.redirect_to || "/tablero");
      } catch (err) {
        if (err instanceof DataClientError) {
          setError(err.message);
        } else {
          setError("No se pudo conectar con el servidor de autenticación.");
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    switchDemoRole(role);
    void dataMiddleware.auth.switchMockRole(role);
    const target =
      role === "cliente"
        ? "/cliente"
        : role === "operador_almacen"
          ? "/almacen"
          : "/tablero";
    void navigate(target);
  };

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await dataMiddleware.auth.login({
        correo: email().trim(),
        password: password(),
      });
      sessionStore.set(res.user);
      void navigate(res.redirect_to || "/tablero");
    } catch (err) {
      if (err instanceof DataClientError) {
        setError(err.message);
      } else {
        setError("No se pudo iniciar sesión. Intenta nuevamente.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h4 class="no-margin bold">Iniciar Sesión</h4>
      <p class="small-text" style={{ margin: "0.35rem 0 1.5rem", opacity: "0.8" }}>
        Ingresa tus credenciales para acceder al sistema.
      </p>

      <Show when={error()}>
        {(msg) => (
          <>
            <AlertBanner tone="error" message={msg()} />
            <div class="small-space" />
          </>
        )}
      </Show>

      <form onSubmit={(e) => void handleSubmit(e)}>
        <div class="field label prefix border small-round">
          <i>mail</i>
          <input
            id="login-email"
            name="email"
            type="email"
            required
            maxlength={150}
            inputmode="email"
            autocomplete="email"
            value={email()}
            onInput={(e) => setEmail(e.currentTarget.value)}
          />
          <label for="login-email">Correo electrónico</label>
        </div>

        <div class="field label prefix suffix border small-round">
          <i>lock</i>
          <input
            id="login-password"
            name="password"
            type={showPassword() ? "text" : "password"}
            required
            minlength={6}
            maxlength={128}
            autocomplete="current-password"
            value={password()}
            onInput={(e) => setPassword(e.currentTarget.value)}
          />
          <label for="login-password">Contraseña</label>
          <i
            class="front"
            role="button"
            tabindex={0}
            style={{ cursor: "pointer" }}
            aria-label="Mostrar u ocultar contraseña"
            onClick={() => setShowPassword((prev) => !prev)}
          >
            {showPassword() ? "visibility_off" : "visibility"}
          </i>
        </div>

        <div class="small-space" />

        <button
          type="submit"
          class="primary small-round responsive"
          disabled={submitting()}
        >
          <i>login</i>
          <span>{submitting() ? "Ingresando..." : "Iniciar sesión"}</span>
        </button>
      </form>

      <div class="small-space" />

      <div class="center-align small-text">
        <span>¿Eres cliente nuevo? </span>
        <a href="/auth/register" class="link primary-text bold">
          Crear cuenta de cliente
        </a>
      </div>

      <div class="medium-space" />
      <hr />
      <div class="small-space" />

      <details>
        <summary class="row small-space" style={{ cursor: "pointer" }}>
          <i class="primary-text">manage_accounts</i>
          <span class="max small-text bold">Acceso rápido por perfil</span>
          <i>expand_more</i>
        </summary>

        <div
          style={{
            display: "flex",
            "flex-direction": "column",
            gap: "0.5rem",
            "margin-block-start": "0.75rem",
          }}
        >
          <For each={demoEntries}>
            {(entry) => (
              <button
                type="button"
                class="border small-round responsive surface-container-low"
                style={{
                  "justify-content": "space-between",
                  "padding-inline": "0.875rem",
                }}
                disabled={submitting()}
                onClick={() => void enterAsRole(entry.role)}
              >
                <span
                  style={{
                    display: "inline-flex",
                    "align-items": "center",
                    gap: "0.5rem",
                  }}
                >
                  <i>person</i>
                  <span class="bold">{entry.label}</span>
                </span>
                <span class="small-text" style={{ opacity: "0.75" }}>
                  {entry.user.email}
                </span>
              </button>
            )}
          </For>
        </div>
      </details>
    </div>
  );
}
