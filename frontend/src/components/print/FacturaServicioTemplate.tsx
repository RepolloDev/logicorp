import { For, Show } from "solid-js";
import type { Cliente, EnvioExpediente } from "@api/index";
import { formatKg, formatShortDateTime, formatUsd } from "@lib/format";

export default function FacturaServicioTemplate(props: {
  expediente: EnvioExpediente;
  cliente?: Cliente | null;
}) {
  const envio = () => props.expediente.envio;
  const factura = () => props.expediente.factura;
  const podMov = () =>
    props.expediente.movimientos_almacen.find(
      (m) => m.tipo_movimiento === "Check-out POD",
    ) ?? null;

  const numeroFactura = () =>
    factura()?.numero_factura ?? `FAC-${envio().codigo_seguimiento}`;

  const estadoCobro = () => factura()?.estado_cobro ?? "Preliminar";

  const operacionTexto = () =>
    envio().tipo_operacion === "Importacion" ? "Importación" : "Exportación";

  // Solo gastos facturables al cliente; costos internos (PI y gastos no facturables) nunca figuran.
  const gastosFacturables = () =>
    props.expediente.gastos.filter((g) => g.es_facturable_cliente);

  const precioAcordado = () => Number(factura()?.precio_acordado_usd ?? 0);

  const subtotalImprevistos = () =>
    gastosFacturables().reduce((sum, g) => sum + Number(g.monto_usd), 0);

  const totalFinal = () => precioAcordado() + subtotalImprevistos();

  return (
    <div class="lc-invoice-sheet">
      {/* Cabecera compacta */}
      <div class="lc-invoice-header">
        <div
          style={{
            display: "flex",
            "align-items": "center",
            gap: "0.55rem",
          }}
        >
          <svg
            width="30"
            height="30"
            viewBox="0 0 42 42"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-label="LogiCorp International"
            style={{ "flex-shrink": "0" }}
          >
            <rect width="42" height="42" rx="0" fill="#1b6d3c" />
            <path
              d="M9 14.5H24.5V26.5H9V14.5Z"
              stroke="#ffffff"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <path
              d="M24.5 18.5H30.2L33 22V26.5H24.5V18.5Z"
              stroke="#ffffff"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <circle cx="14.5" cy="28" r="2.4" fill="#ffffff" />
            <circle cx="28.5" cy="28" r="2.4" fill="#ffffff" />
          </svg>
          <div>
            <div
              style={{
                "font-weight": "700",
                "font-size": "9.5pt",
                "letter-spacing": "0.02em",
                color: "#132118",
              }}
            >
              LOGICORP INTERNATIONAL S.R.L.
            </div>
            <div style={{ "font-size": "7.2pt", color: "#4b554e" }}>
              NIT 1029384756 · CFS El Alto, La Paz · cobranzas@logicorp.bo
            </div>
          </div>
        </div>

        <div style={{ "text-align": "right", "flex-shrink": "0" }}>
          <div
            style={{
              "font-size": "7pt",
              "font-weight": "700",
              "letter-spacing": "0.06em",
              color: "#1b6d3c",
              "text-transform": "uppercase",
            }}
          >
            Factura
          </div>
          <div style={{ "font-weight": "700", "font-size": "9.5pt" }}>
            {numeroFactura()}
          </div>
          <div style={{ "font-size": "7.2pt", color: "#4b554e" }}>
            Estado: <strong>{estadoCobro()}</strong>
          </div>
        </div>
      </div>

      {/* Aviso si está anulada */}
      <Show when={estadoCobro() === "Anulada"}>
        <div
          style={{
            border: "0.0625rem solid #ba1a1a",
            "background-color": "#fff5f5",
            color: "#8c1d18",
            padding: "0.35rem 0.5rem",
            "font-size": "7.6pt",
          }}
        >
          <strong>ANULADA:</strong>{" "}
          {factura()?.motivo_estado ||
            "Comprobante anulado sin validez de cobro."}
        </div>
      </Show>

      {/* Datos esenciales del cliente y envío */}
      <div class="lc-invoice-grid">
        <div>
          <div style={{ "font-size": "6.8pt", color: "#556158", "font-weight": "600" }}>
            CLIENTE
          </div>
          <div style={{ "font-weight": "700", color: "#132118" }}>
            {props.cliente?.razon_social ?? envio().cliente_nombre}
          </div>
          <div style={{ color: "#4b554e" }}>
            NIT / RUT: {props.cliente?.nit_rut ?? "-"}
          </div>
        </div>

        <div>
          <div style={{ "font-size": "6.8pt", color: "#556158", "font-weight": "600" }}>
            EMISIÓN Y REFERENCIA
          </div>
          <div>
            <strong>Envío:</strong> {envio().codigo_seguimiento}
          </div>
          <div style={{ color: "#4b554e" }}>
            Emitida: {formatShortDateTime(factura()?.fecha_emision)}
          </div>
        </div>

        <div>
          <div style={{ "font-size": "6.8pt", color: "#556158", "font-weight": "600" }}>
            RUTA Y MODALIDAD
          </div>
          <div>
            {`${props.expediente.ruta.codigo} · ${props.expediente.ruta.nombre}`}
          </div>
          <div style={{ color: "#4b554e" }}>
            {operacionTexto()} · {envio().modalidad} ·{" "}
            {formatKg(envio().peso_kg, true)} kg ({envio().cantidad_bultos} bultos)
          </div>
        </div>

        <div>
          <div style={{ "font-size": "6.8pt", color: "#556158", "font-weight": "600" }}>
            ENTREGA (POD)
          </div>
          <Show
            when={podMov() || envio().estado === "EntregadoPOD"}
            fallback={<div style={{ color: "#4b554e" }}>Pendiente de entrega</div>}
          >
            <div>{podMov()?.receptor_entrega ?? "Confirmada"}</div>
            <div style={{ color: "#4b554e" }}>
              {formatShortDateTime(podMov()?.fecha_hora)}
            </div>
          </Show>
        </div>
      </div>

      {/* Tabla simple de conceptos */}
      <table class="lc-invoice-table">
        <thead>
          <tr>
            <th style={{ "text-align": "left" }}>Concepto</th>
            <th style={{ width: "28%", "text-align": "right" }}>Importe (USD)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <div style={{ "font-weight": "600" }}>
                Flete internacional ({envio().modalidad}):{" "}
                {props.expediente.ruta.codigo}
              </div>
              <div style={{ "font-size": "7.2pt", color: "#556158" }}>
                Tarifa acordada (PPI)
                {props.expediente.viaje
                  ? ` · Viaje ${props.expediente.viaje.codigo} (${props.expediente.viaje.nro_crt})`
                  : ""}
              </div>
            </td>
            <td style={{ "text-align": "right", "font-weight": "600" }}>
              {formatUsd(precioAcordado())}
            </td>
          </tr>

          <For each={gastosFacturables()}>
            {(gasto) => (
              <tr>
                <td>
                  <div>{gasto.concepto}</div>
                  <Show when={gasto.ruta_respaldo}>
                    {(respaldo) => (
                      <div style={{ "font-size": "7.1pt", color: "#556158" }}>
                        Respaldo: {respaldo()}
                      </div>
                    )}
                  </Show>
                </td>
                <td style={{ "text-align": "right", "font-weight": "600" }}>
                  {formatUsd(gasto.monto_usd)}
                </td>
              </tr>
            )}
          </For>
        </tbody>
      </table>

      {/* Totales */}
      <div class="lc-invoice-totals">
        <div class="lc-invoice-total-row">
          <span style={{ color: "#4b554e" }}>Subtotal flete (PPI)</span>
          <span>{formatUsd(precioAcordado())}</span>
        </div>
        <Show when={subtotalImprevistos() > 0}>
          <div class="lc-invoice-total-row">
            <span style={{ color: "#4b554e" }}>Imprevistos facturables</span>
            <span>{formatUsd(subtotalImprevistos())}</span>
          </div>
        </Show>
        <div class="lc-invoice-total-row lc-invoice-total-final">
          <span>TOTAL (USD)</span>
          <span style={{ color: "#1b6d3c" }}>{formatUsd(totalFinal())}</span>
        </div>
      </div>

      {/* Referencia de pago si ya fue cancelada */}
      <Show when={estadoCobro() === "Pagada"}>
        <div
          style={{
            border: "0.0625rem solid #b7d7c2",
            "background-color": "#f3faf5",
            color: "#15572f",
            padding: "0.35rem 0.5rem",
            "font-size": "7.5pt",
          }}
        >
          <strong>Pago confirmado</strong>
          {factura()?.referencia_pago
            ? ` · Ref.: ${factura()!.referencia_pago}`
            : "."}
        </div>
      </Show>

      {/* Pie simple sin firmas */}
      <div class="lc-invoice-footer">
        <span>Comprobante generado dinámicamente · No requiere firma</span>
        <span>
          {numeroFactura()} · {envio().codigo_seguimiento}
        </span>
      </div>
    </div>
  );
}
