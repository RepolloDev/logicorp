import { navigate } from "astro:transitions/client";
import { createSignal, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import { DataClientError, dataMiddleware } from "@data/index";
import { notify, sessionStore } from "@stores/index";

export default function RegisterForm() {
  const [razonSocial, setRazonSocial] = createSignal("");
  const [nitRut, setNitRut] = createSignal("");
  const [telefono, setTelefono] = createSignal("");
  const [direccion, setDireccion] = createSignal("");
  const [nombre, setNombre] = createSignal("");
  const [correo, setCorreo] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [confirmPassword, setConfirmPassword] = createSignal("");
  const [showPassword, setShowPassword] = createSignal(false);
  const [showConfirmPassword, setShowConfirmPassword] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    setError(null);

    if (password().length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres.");
      return;
    }

    if (password() !== confirmPassword()) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await dataMiddleware.auth.register({
        razon_social: razonSocial().trim(),
        nit_rut: nitRut().trim(),
        telefono: telefono().trim(),
        direccion: direccion().trim(),
        nombre: nombre().trim(),
        correo: correo().trim(),
        password: password(),
      });
      sessionStore.set(res.user);
      notify("Cuenta de cliente creada correctamente.", "primary");
      void navigate(res.redirect_to || "/tablero");
    } catch (err) {
      if (err instanceof DataClientError) {
        setError(err.message);
      } else {
        setError("No se pudo completar el registro. Intenta nuevamente.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h4 class="no-margin bold">Registro de Cliente</h4>
      <p class="small-text" style={{ margin: "0.35rem 0 1.5rem", opacity: "0.8" }}>
        Registra tu empresa para solicitar cotizaciones y seguir tus envíos en el corredor Bolivia - Chile.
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
        <div class="small-text bold primary-text">Datos de la empresa</div>
        <div class="tiny-space" />

        <div class="field label prefix border small-round">
          <i>business</i>
          <input
            id="reg-razon-social"
            name="razon_social"
            type="text"
            required
            minlength={2}
            maxlength={150}
            autocomplete="organization"
            value={razonSocial()}
            onInput={(e) => setRazonSocial(e.currentTarget.value)}
          />
          <label for="reg-razon-social">Razón social *</label>
        </div>

        <div class="grid">
          <div class="s6">
            <div class="field label prefix border small-round">
              <i>badge</i>
              <input
                id="reg-nit"
                name="nit_rut"
                type="text"
                required
                minlength={5}
                maxlength={30}
                pattern="[0-9A-Za-z.\-]+"
                title="Solo números, letras, guiones o puntos (ej. 1028459021 o 76.123.456-K)"
                value={nitRut()}
                onInput={(e) => setNitRut(e.currentTarget.value)}
              />
              <label for="reg-nit">NIT / RUT *</label>
            </div>
          </div>
          <div class="s6">
            <div class="field label prefix border small-round">
              <i>call</i>
              <input
                id="reg-telefono"
                name="telefono"
                type="tel"
                required
                minlength={7}
                maxlength={30}
                inputmode="tel"
                pattern="[0-9+()\s\-]+"
                title="Ingresa un número de teléfono válido (ej. +591 71234567)"
                autocomplete="tel"
                value={telefono()}
                onInput={(e) => setTelefono(e.currentTarget.value)}
              />
              <label for="reg-telefono">Teléfono *</label>
            </div>
          </div>
        </div>

        <div class="field label prefix border small-round">
          <i>location_on</i>
          <input
            id="reg-direccion"
            name="direccion"
            type="text"
            maxlength={255}
            autocomplete="street-address"
            value={direccion()}
            onInput={(e) => setDireccion(e.currentTarget.value)}
          />
          <label for="reg-direccion">Dirección (opcional)</label>
        </div>

        <div class="small-space" />
        <div class="small-text bold primary-text">Cuenta de acceso</div>
        <div class="tiny-space" />

        <div class="field label prefix border small-round">
          <i>person</i>
          <input
            id="reg-nombre"
            name="nombre"
            type="text"
            required
            minlength={2}
            maxlength={150}
            autocomplete="name"
            value={nombre()}
            onInput={(e) => setNombre(e.currentTarget.value)}
          />
          <label for="reg-nombre">Nombre completo *</label>
        </div>

        <div class="field label prefix border small-round">
          <i>mail</i>
          <input
            id="reg-correo"
            name="correo"
            type="email"
            required
            maxlength={150}
            inputmode="email"
            autocomplete="email"
            value={correo()}
            onInput={(e) => setCorreo(e.currentTarget.value)}
          />
          <label for="reg-correo">Correo electrónico *</label>
        </div>

        <div class="field label prefix suffix border small-round">
          <i>lock</i>
          <input
            id="reg-password"
            name="password"
            type={showPassword() ? "text" : "password"}
            required
            minlength={6}
            maxlength={128}
            autocomplete="new-password"
            value={password()}
            onInput={(e) => setPassword(e.currentTarget.value)}
          />
          <label for="reg-password">Contraseña *</label>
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

        <div class="field label prefix suffix border small-round">
          <i>lock_reset</i>
          <input
            id="reg-confirm-password"
            name="confirm_password"
            type={showConfirmPassword() ? "text" : "password"}
            required
            minlength={6}
            maxlength={128}
            autocomplete="new-password"
            value={confirmPassword()}
            onInput={(e) => setConfirmPassword(e.currentTarget.value)}
          />
          <label for="reg-confirm-password">Confirmar contraseña *</label>
          <i
            class="front"
            role="button"
            tabindex={0}
            style={{ cursor: "pointer" }}
            aria-label="Mostrar u ocultar confirmación de contraseña"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
          >
            {showConfirmPassword() ? "visibility_off" : "visibility"}
          </i>
        </div>

        <div class="small-space" />

        <button
          type="submit"
          class="primary small-round responsive"
          disabled={submitting()}
        >
          <i>person_add</i>
          <span>{submitting() ? "Creando cuenta..." : "Crear cuenta"}</span>
        </button>
      </form>

      <div class="small-space" />

      <div class="center-align small-text">
        <span>¿Ya tienes cuenta? </span>
        <a href="/auth/login" class="link primary-text bold">
          Iniciar sesión
        </a>
      </div>
    </div>
  );
}
