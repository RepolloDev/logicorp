import { createMemo, createSignal, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import ClientSelector from "@components/ui/ClientSelector";
import PdfDropzone from "@components/ui/PdfDropzone";
import RightDrawer from "@components/ui/RightDrawer";
import RouteSelector from "@components/ui/RouteSelector";
import {
  api,
  ApiError,
  type Cliente,
  type EnvioExpediente,
  type ModalidadCarga,
  type Ruta,
  type TipoOperacion,
} from "@api/index";
import { suggestTariff } from "@lib/format";
import { notify } from "@stores/index";

interface Props {
  open: boolean;
  onClose: () => void;
  clientes: Cliente[];
  rutas: Ruta[];
  onCreated: (expediente: EnvioExpediente) => void;
}

export default function CrearEnvioDirectoDrawer(props: Props) {
  const [selectedClient, setSelectedClient] = createSignal<Cliente | null>(
    null,
  );
  const [rutaId, setRutaId] = createSignal<number | null>(null);
  const [tipoOperacion, setTipoOperacion] =
    createSignal<TipoOperacion>("Importacion");
  const [modalidad, setModalidad] = createSignal<ModalidadCarga>("FCL");
  const [pesoKg, setPesoKg] = createSignal("");
  const [bultos, setBultos] = createSignal("");
  const [ppiUsd, setPpiUsd] = createSignal("");
  const [piUsd, setPiUsd] = createSignal("");
  const [notas, setNotas] = createSignal("");
  const [contratoFile, setContratoFile] = createSignal<File | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);

  const clientBlocked = createMemo(() => {
    const cli = selectedClient();
    return Boolean(cli && cli.estado !== "Activo");
  });

  const resetForm = () => {
    setSelectedClient(null);
    setRutaId(null);
    setTipoOperacion("Importacion");
    setModalidad("FCL");
    setPesoKg("");
    setBultos("");
    setPpiUsd("");
    setPiUsd("");
    setNotas("");
    setContratoFile(null);
    setError(null);
  };

  const handleSuggestTariff = () => {
    const ruta = props.rutas.find((r) => r.id_ruta === rutaId());
    if (!ruta) return;
    const { ppi, pi } = suggestTariff(
      ruta.tarifa_base_usd,
      modalidad(),
      Number(pesoKg()) || 12000,
    );
    setPpiUsd(ppi.toFixed(2));
    setPiUsd(pi.toFixed(2));
  };

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    setError(null);

    const cliente = selectedClient();
    if (!cliente) {
      setError("Selecciona un cliente antes de crear el envío directo.");
      return;
    }
    if (cliente.estado !== "Activo") {
      setError(
        "No se puede registrar un envío para un cliente pausado o de baja.",
      );
      return;
    }

    const selectedRutaId = rutaId();
    if (selectedRutaId === null) {
      setError("Selecciona el origen y destino para asignar una ruta.");
      return;
    }

    const pesoNum = Number(pesoKg());
    const bultosNum = Number(bultos());
    const ppiNum = Number(ppiUsd());
    const piNum = Number(piUsd());

    if (!(pesoNum > 0) || !(bultosNum > 0)) {
      setError("Ingresa un peso bruto y cantidad de bultos mayores a cero.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.envios.crear({
        id_cliente: cliente.id_cliente,
        id_ruta: selectedRutaId,
        tipo_operacion: tipoOperacion(),
        modalidad: modalidad(),
        peso_kg: pesoNum,
        cantidad_bultos: bultosNum,
        precio_acordado_usd: Number.isFinite(ppiNum) ? ppiNum : 0,
        costo_interno_base_usd: Number.isFinite(piNum) ? piNum : 0,
        contrato_pdf: contratoFile(),
        motivo: notas().trim() || null,
      });
      props.onCreated(created);
      notify(
        `Envío ${created.envio.codigo_seguimiento} registrado en estado ${created.envio.estado}.`,
        "primary",
      );
      resetForm();
      props.onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo registrar el envío directo. Intenta nuevamente.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <RightDrawer
      open={props.open}
      onClose={props.onClose}
      title="Nuevo Envío Directo"
      subtitle="Crea atómicamente la orden de envío y su acuerdo comercial consolidado"
      width="42rem"
      footer={
        <div class="row small-space">
          <button
            type="button"
            class="border small-round"
            style={{ flex: "1" }}
            onClick={props.onClose}
            disabled={submitting()}
          >
            <span>Cancelar</span>
          </button>
          <button
            type="submit"
            form="form-crear-envio-directo"
            class="primary small-round"
            style={{ flex: "1.4" }}
            disabled={submitting() || clientBlocked()}
          >
            <i>local_shipping</i>
            <span>{submitting() ? "Registrando..." : "Crear envío directo"}</span>
          </button>
        </div>
      }
    >
      <form
        id="form-crear-envio-directo"
        class="lc-form-stack"
        onSubmit={(e) => void handleSubmit(e)}
      >
        <Show when={error()}>
          {(msg) => <AlertBanner tone="error" message={msg()} />}
        </Show>

        <ClientSelector
          clientes={props.clientes}
          selectedClientId={selectedClient()?.id_cliente ?? null}
          onSelect={(cli) => {
            setSelectedClient(cli);
            setError(null);
          }}
          inputId="envio-buscar-cliente"
          warningMessage="Cuenta restringida: reactiva la cuenta del cliente en Catálogos para registrar envíos directos."
        />

        <h6 class="no-margin bold">Datos del envío y ruta</h6>

        <RouteSelector
          rutas={props.rutas}
          selectedRutaId={rutaId()}
          onSelect={(ruta) => setRutaId(ruta?.id_ruta ?? null)}
        />

        <div class="grid">
          <div class="s6">
            <div class="field label prefix suffix border small-round no-margin">
              <i>sync_alt</i>
              <select
                id="envio-operacion"
                name="tipo_operacion"
                required
                value={tipoOperacion()}
                onChange={(e) =>
                  setTipoOperacion(e.currentTarget.value as TipoOperacion)
                }
              >
                <option value="Importacion">Importación</option>
                <option value="Exportacion">Exportación</option>
              </select>
              <label for="envio-operacion" class="active">
                Tipo de operación *
              </label>
              <i>arrow_drop_down</i>
            </div>
          </div>

          <div class="s6">
            <div class="field label prefix suffix border small-round no-margin">
              <i>inventory_2</i>
              <select
                id="envio-modalidad"
                name="modalidad"
                required
                value={modalidad()}
                onChange={(e) =>
                  setModalidad(e.currentTarget.value as ModalidadCarga)
                }
              >
                <option value="FCL">Camión completo exclusivo</option>
                <option value="LCL">Carga compartida consolidada</option>
              </select>
              <label for="envio-modalidad" class="active">
                Modalidad de carga *
              </label>
              <i>arrow_drop_down</i>
            </div>
          </div>
        </div>

        <div class="grid">
          <div class="s6">
            <div class="field label prefix border small-round no-margin">
              <i>scale</i>
              <input
                id="envio-peso"
                name="peso_kg"
                type="number"
                placeholder=" "
                required
                min={1}
                max={45000}
                step="0.01"
                inputmode="decimal"
                class={{ active: Boolean(pesoKg()) }}
                value={pesoKg()}
                onInput={(e) => setPesoKg(e.currentTarget.value)}
              />
              <label for="envio-peso" class={{ active: Boolean(pesoKg()) }}>
                Peso bruto (kg) *
              </label>
            </div>
          </div>

          <div class="s6">
            <div class="field label prefix border small-round no-margin">
              <i>widgets</i>
              <input
                id="envio-bultos"
                name="cantidad_bultos"
                type="number"
                placeholder=" "
                required
                min={1}
                max={500}
                step={1}
                inputmode="numeric"
                class={{ active: Boolean(bultos()) }}
                value={bultos()}
                onInput={(e) => setBultos(e.currentTarget.value)}
              />
              <label
                for="envio-bultos"
                class={{ active: Boolean(bultos()) }}
              >
                Cantidad de bultos *
              </label>
            </div>
          </div>
        </div>

        <div class="row small-space">
          <h6 class="max no-margin bold">Acuerdo comercial y respaldo</h6>
          <button
            type="button"
            class="border small small-round no-margin"
            disabled={rutaId() === null}
            onClick={handleSuggestTariff}
          >
            <i>calculate</i>
            <span>Sugerir tarifa</span>
          </button>
        </div>

        <div class="grid">
          <div class="s6">
            <div class="field label prefix border small-round no-margin">
              <i>attach_money</i>
              <input
                id="envio-ppi"
                name="ppi_usd"
                type="number"
                placeholder=" "
                required
                min={0}
                step="0.01"
                inputmode="decimal"
                class={{ active: Boolean(ppiUsd()) }}
                value={ppiUsd()}
                onInput={(e) => setPpiUsd(e.currentTarget.value)}
              />
              <label for="envio-ppi" class={{ active: Boolean(ppiUsd()) }}>
                Precio acordado (USD) *
              </label>
            </div>
          </div>

          <div class="s6">
            <div class="field label prefix border small-round no-margin">
              <i>payments</i>
              <input
                id="envio-pi"
                name="pi_usd"
                type="number"
                placeholder=" "
                required
                min={0}
                step="0.01"
                inputmode="decimal"
                class={{ active: Boolean(piUsd()) }}
                value={piUsd()}
                onInput={(e) => setPiUsd(e.currentTarget.value)}
              />
              <label for="envio-pi" class={{ active: Boolean(piUsd()) }}>
                Costo interno (USD) *
              </label>
              <span class="helper">Oculto al cliente</span>
            </div>
          </div>
        </div>

        <div class="field textarea label border small-round no-margin">
          <textarea
            id="envio-notas"
            name="notas_acuerdo"
            placeholder=" "
            rows={2}
            maxlength={500}
            class={{ active: Boolean(notas()) }}
            value={notas()}
            onInput={(e) => setNotas(e.currentTarget.value)}
          />
          <label for="envio-notas" class={{ active: Boolean(notas()) }}>
            Notas del acuerdo
          </label>
        </div>

        <PdfDropzone
          label="Arrastra el contrato firmado en PDF (opcional)"
          helper="o haz clic para seleccionar desde tu equipo (PDF, máx. 5 MB)"
          file={contratoFile()}
          accept=".pdf,application/pdf"
          maxSizeMb={5}
          onChange={(file) => setContratoFile(file)}
        />
      </form>
    </RightDrawer>
  );
}
