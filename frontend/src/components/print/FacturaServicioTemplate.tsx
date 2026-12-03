import { For, Show } from "solid-js";
import type { EnvioDetalle } from "@data/types";
import { formatKg, formatShortDateTime, formatUsd } from "@lib/format";

export default function FacturaServicioTemplate(props: {
  envio: EnvioDetalle;
}) {
  const numeroFactura = () =>
    props.envio.factura.numeroFactura ?? `FAC-${props.envio.codigo}`;

  const operacionTexto = () =>
    props.envio.tipoOperacion === "Importacion"
      ? "Importación"
      : "Exportación";

  // Solo gastos facturables al cliente; costos internos (PI y gastos no facturables) nunca figuran.
  const gastosFacturables = () =>
    props.envio.gastos.filter((g) => g.esFacturableCliente);

  const subtotalImprevistos = () =>
    gastosFacturables().reduce((sum, g) => sum + g.montoUsd, 0);

  const totalFinal = () =>
    props.envio.factura.precioAcordadoUsd + subtotalImprevistos();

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
            Estado: <strong>{props.envio.factura.estadoCobro}</strong>
          </div>
        </div>
      </div>

      {/* Aviso si está anulada */}
      <Show when={props.envio.factura.estadoCobro === "Anulada"}>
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
          {props.envio.factura.motivoEstado ||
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
            {props.envio.cliente?.razonSocial ?? props.envio.clienteNombre}
          </div>
          <div style={{ color: "#4b554e" }}>
            NIT / RUT: {props.envio.cliente?.nitRut ?? "-"}
          </div>
        </div>

        <div>
          <div style={{ "font-size": "6.8pt", color: "#556158", "font-weight": "600" }}>
            EMISIÓN Y REFERENCIA
          </div>
          <div>
            <strong>Envío:</strong> {props.envio.codigo}
          </div>
          <div style={{ color: "#4b554e" }}>
            Emitida: {formatShortDateTime(props.envio.factura.fechaEmision)}
          </div>
        </div>

        <div>
          <div style={{ "font-size": "6.8pt", color: "#556158", "font-weight": "600" }}>
            RUTA Y MODALIDAD
          </div>
          <div>
            {props.envio.ruta
              ? `${props.envio.ruta.codigo} · ${props.envio.ruta.nombre}`
              : props.envio.rutaCodigo}
          </div>
          <div style={{ color: "#4b554e" }}>
            {operacionTexto()} · {props.envio.modalidad} ·{" "}
            {formatKg(props.envio.pesoKg, true)} kg ({props.envio.bultos} bultos)
          </div>
        </div>

        <div>
          <div style={{ "font-size": "6.8pt", color: "#556158", "font-weight": "600" }}>
            ENTREGA (POD)
          </div>
          <Show
            when={props.envio.pod.entregado}
            fallback={<div style={{ color: "#4b554e" }}>Pendiente de entrega</div>}
          >
            <div>{props.envio.pod.receptor ?? "Confirmada"}</div>
            <div style={{ color: "#4b554e" }}>
              {formatShortDateTime(props.envio.pod.fechaHora)}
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
                Flete internacional ({props.envio.modalidad}):{" "}
                {props.envio.ruta?.codigo ?? props.envio.rutaCodigo}
              </div>
              <div style={{ "font-size": "7.2pt", color: "#556158" }}>
                Tarifa acordada (PPI)
                {props.envio.viaje
                  ? ` · Viaje ${props.envio.viaje.codigo} (${props.envio.viaje.nroCrt})`
                  : ""}
              </div>
            </td>
            <td style={{ "text-align": "right", "font-weight": "600" }}>
              {formatUsd(props.envio.factura.precioAcordadoUsd)}
            </td>
          </tr>

          <For each={gastosFacturables()}>
            {(gasto) => (
              <tr>
                <td>
                  <div>{gasto.concepto}</div>
                  <Show when={gasto.archivoRespaldo}>
                    {(respaldo) => (
                      <div style={{ "font-size": "7.1pt", color: "#556158" }}>
                        Respaldo: {respaldo()}
                      </div>
                    )}
                  </Show>
                </td>
                <td style={{ "text-align": "right", "font-weight": "600" }}>
                  {formatUsd(gasto.montoUsd)}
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
          <span>{formatUsd(props.envio.factura.precioAcordadoUsd)}</span>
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
      <Show when={props.envio.factura.estadoCobro === "Pagada"}>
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
          {props.envio.factura.referenciaPago
            ? ` · Ref.: ${props.envio.factura.referenciaPago}`
            : "."}
        </div>
      </Show>

      {/* Pie simple sin firmas */}
      <div class="lc-invoice-footer">
        <span>Comprobante generado dinámicamente · No requiere firma</span>
        <span>
          {numeroFactura()} · {props.envio.codigo}
        </span>
      </div>
    </div>
  );
}
