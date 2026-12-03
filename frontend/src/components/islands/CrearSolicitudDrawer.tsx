import { createSignal, Show } from "solid-js";
import AlertBanner from "@components/ui/AlertBanner";
import ClientSelector from "@components/ui/ClientSelector";
import RightDrawer from "@components/ui/RightDrawer";
import RouteSelector from "@components/ui/RouteSelector";
import { DataClientError, dataMiddleware } from "@data/index";
import type {
  ClienteResumen,
  Modality,
  Ruta,
  SolicitudResumen,
  TipoOperacion,
} from "@data/types";
import { suggestTariff } from "@lib/format";
import { notify } from "@stores/index";

interface Props {
  open: boolean;
  onClose: () => void;
  clientes: ClienteResumen[];
  rutas: Ruta[];
  onCreated: (solicitud: SolicitudResumen) => void;
}

export default function CrearSolicitudDrawer(props: Props) {
  const [selectedClient, setSelectedClient] =
    createSignal<ClienteResumen | null>(null);
  const [rutaId, setRutaId] = createSignal<number | null>(null);
  const [tipoOperacion, setTipoOperacion] =
    createSignal<TipoOperacion>("Importacion");
  const [modalidad, setModalidad] = createSignal<Modality>("FCL");
  const [pesoKg, setPesoKg] = createSignal("");
  const [bultos, setBultos] = createSignal("");
  const [ppiUsd, setPpiUsd] = createSignal("");
  const [piUsd, setPiUsd] = createSignal("");
  const [notas, setNotas] = createSignal("");
  const [error, setError] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);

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
    setError(null);
  };

  const handleSuggestTariff = () => {
    const ruta = props.rutas.find((r) => r.id === rutaId());
    if (!ruta) return;
    const { ppi, pi } = suggestTariff(
      ruta.tarifaBaseUsd,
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
      setError("Selecciona un cliente de la lista antes de crear la solicitud.");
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
      const created = await dataMiddleware.solicitudes.crear({
        id_cliente: cliente.id,
        id_ruta: selectedRutaId,
        tipo_operacion: tipoOperacion(),
        modalidad: modalidad(),
        peso_kg: pesoNum,
        cantidad_bultos: bultosNum,
        ppi_usd: Number.isFinite(ppiNum) ? ppiNum : 0,
        pi_usd: Number.isFinite(piNum) ? piNum : 0,
        notas_acuerdo: notas().trim(),
      });
      props.onCreated(created);
      notify(`Solicitud ${created.codigo} creada en estado Cotizada.`, "primary");
      resetForm();
      props.onClose();
    } catch (err) {
      setError(
        err instanceof DataClientError
          ? err.message
          : "No se pudo crear la solicitud. Intenta nuevamente.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <RightDrawer
      open={props.open}
      onClose={props.onClose}
      title="Crear Solicitud"
      subtitle="Registra un acuerdo comercial y su cotización inicial"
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
            form="form-crear-solicitud"
            class="primary small-round"
            style={{ flex: "1.4" }}
            disabled={submitting()}
          >
            <i>add_task</i>
            <span>{submitting() ? "Guardando..." : "Crear solicitud"}</span>
          </button>
        </div>
      }
    >
      <form
        id="form-crear-solicitud"
        class="lc-form-stack"
        onSubmit={(e) => void handleSubmit(e)}
      >
        <Show when={error()}>
          {(msg) => <AlertBanner tone="error" message={msg()} />}
        </Show>

        <ClientSelector
          clientes={props.clientes}
          selectedClientId={selectedClient()?.id ?? null}
          onSelect={(cli) => {
            setSelectedClient(cli);
            setError(null);
          }}
          inputId="solicitud-buscar-cliente"
          warningMessage="Podrás cotizar la solicitud, pero no consolidar a envío hasta reactivar la cuenta."
        />

        <h6 class="no-margin bold">Datos de solicitud</h6>

        <RouteSelector
          rutas={props.rutas}
          selectedRutaId={rutaId()}
          onSelect={(ruta) => setRutaId(ruta?.id ?? null)}
        />

        <div class="grid">
          <div class="s6">
            <div class="field label prefix suffix border small-round no-margin">
              <i>sync_alt</i>
              <select
                id="solicitud-operacion"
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
              <label for="solicitud-operacion" class="active">
                Tipo de operación *
              </label>
              <i>arrow_drop_down</i>
            </div>
          </div>

          <div class="s6">
            <div class="field label prefix suffix border small-round no-margin">
              <i>inventory_2</i>
              <select
                id="solicitud-modalidad"
                name="modalidad"
                required
                value={modalidad()}
                onChange={(e) =>
                  setModalidad(e.currentTarget.value as Modality)
                }
              >
                <option value="FCL">Camión completo exclusivo</option>
                <option value="LCL">Carga compartida consolidada</option>
              </select>
              <label for="solicitud-modalidad" class="active">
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
                id="solicitud-peso"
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
              <label
                for="solicitud-peso"
                class={{ active: Boolean(pesoKg()) }}
              >
                Peso bruto (kg) *
              </label>
            </div>
          </div>

          <div class="s6">
            <div class="field label prefix border small-round no-margin">
              <i>widgets</i>
              <input
                id="solicitud-bultos"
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
                for="solicitud-bultos"
                class={{ active: Boolean(bultos()) }}
              >
                Cantidad de bultos *
              </label>
            </div>
          </div>
        </div>

        <div class="row small-space">
          <h6 class="max no-margin bold">Datos de cotización</h6>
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
                id="solicitud-ppi"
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
              <label
                for="solicitud-ppi"
                class={{ active: Boolean(ppiUsd()) }}
              >
                Precio acordado (USD) *
              </label>
            </div>
          </div>

          <div class="s6">
            <div class="field label prefix border small-round no-margin">
              <i>payments</i>
              <input
                id="solicitud-pi"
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
              <label for="solicitud-pi" class={{ active: Boolean(piUsd()) }}>
                Costo interno (USD) *
              </label>
              <span class="helper">Oculto al cliente</span>
            </div>
          </div>
        </div>

        <div class="field textarea label border small-round no-margin">
          <textarea
            id="solicitud-notas"
            name="notas_acuerdo"
            placeholder=" "
            rows={3}
            maxlength={500}
            class={{ active: Boolean(notas()) }}
            value={notas()}
            onInput={(e) => setNotas(e.currentTarget.value)}
          />
          <label
            for="solicitud-notas"
            class={{ active: Boolean(notas()) }}
          >
            Notas del acuerdo
          </label>
        </div>
      </form>
    </RightDrawer>
  );
}
