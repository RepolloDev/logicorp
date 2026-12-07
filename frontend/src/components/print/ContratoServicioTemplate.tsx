import type {
  Cliente,
  ModalidadCarga,
  Ruta,
  TipoOperacion,
} from "@api/index";
import { formatKg, formatShortDateTime, formatUsd } from "@lib/format";

export interface ContratoTemplateData {
  codigo_solicitud: string;
  cliente_nombre: string;
  cliente: Cliente | null;
  ruta: Ruta | null;
  ruta_codigo_fallback: string;
  tipo_operacion: TipoOperacion;
  modalidad: ModalidadCarga;
  peso_kg: number;
  cantidad_bultos: number;
  ppi_usd: number;
  notas_acuerdo: string;
}

export default function ContratoServicioTemplate(props: {
  data: ContratoTemplateData;
}) {
  const now = new Date();
  const fechaLarga = new Intl.DateTimeFormat("es-BO", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  const fechaCorta = formatShortDateTime(now.toISOString());

  const modalidadTexto = () =>
    props.data.modalidad === "FCL"
      ? "Camión completo exclusivo (FCL)"
      : "Carga compartida consolidada (LCL)";

  const operacionTexto = () =>
    props.data.tipo_operacion === "Importacion"
      ? "Importación"
      : "Exportación";

  const contratoCodigo = () => `CTR-${props.data.codigo_solicitud}`;

  return (
    <div class="lc-contract-sheet">
      {/* Membrete oficial con logotipo vectorial + metadatos del documento */}
      <div class="lc-contract-letterhead">
        <div class="lc-contract-logo-row">
          <svg
            width="42"
            height="42"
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
              stroke-width="1.8"
              stroke-linejoin="round"
            />
            <path
              d="M24.5 18.5H30.2L33 22V26.5H24.5V18.5Z"
              stroke="#ffffff"
              stroke-width="1.8"
              stroke-linejoin="round"
            />
            <circle cx="14.5" cy="28" r="2.4" fill="#ffffff" />
            <circle cx="28.5" cy="28" r="2.4" fill="#ffffff" />
          </svg>
          <div>
            <h1 class="lc-contract-brand">LOGICORP INTERNATIONAL S.R.L.</h1>
            <div class="lc-contract-subbrand">
              Transporte Internacional de Carga Terrestre y Almacenamiento CFS
              <br />
              NIT: 1029384756 · Av. 6 de Marzo #420, El Alto, La Paz, Bolivia
              <br />
              Tel.: +591 2 282-4100 · operaciones@logicorp.bo
            </div>
          </div>
        </div>

        <div class="lc-contract-meta">
          <div class="lc-contract-meta-row">
            <span class="lc-contract-meta-label">Documento:</span>
            <span class="lc-contract-meta-val">{contratoCodigo()}</span>
          </div>
          <div class="lc-contract-meta-row">
            <span class="lc-contract-meta-label">Solicitud Ref.:</span>
            <span class="lc-contract-meta-val">
              {props.data.codigo_solicitud}
            </span>
          </div>
          <div class="lc-contract-meta-row">
            <span class="lc-contract-meta-label">Emisión:</span>
            <span class="lc-contract-meta-val">{fechaCorta}</span>
          </div>
          <div class="lc-contract-meta-row">
            <span class="lc-contract-meta-label">Estado:</span>
            <span class="lc-contract-meta-val">Previo a consolidación</span>
          </div>
        </div>
      </div>

      {/* Título formal */}
      <div class="lc-contract-title-block">
        <h2 class="lc-contract-title">
          Contrato de Prestación de Servicios de Transporte Internacional
        </h2>
        <div class="lc-contract-subtitle">
          Acuerdo comercial de flete terrestre y gestión logística operativa ·
          Suscrito el {fechaLarga}
        </div>
      </div>

      <p class="lc-contract-paragraph">
        Conste por el presente documento privado el Contrato de Prestación de
        Servicios Logísticos que suscriben, por una parte,{" "}
        <strong>LOGICORP INTERNATIONAL S.R.L.</strong>, legalmente constituida
        con NIT <strong>1029384756</strong> (en adelante{" "}
        <em>EL PRESTADOR</em>), y por otra parte,{" "}
        <strong>
          {props.data.cliente?.razon_social ?? props.data.cliente_nombre}
        </strong>
        , con documento tributario NIT/RUT{" "}
        <strong>{props.data.cliente?.nit_rut ?? "en trámite"}</strong> (en
        adelante <em>EL CLIENTE</em>), al tenor de las cláusulas siguientes:
      </p>

      {/* CLÁUSULA PRIMERA */}
      <section>
        <h3 class="lc-contract-clause-heading">
          <span>Primera.</span> Identificación de las partes
        </h3>
        <div class="lc-contract-parties">
          <div class="lc-contract-party-card">
            <div style={{ "font-weight": "700", "margin-block-end": "0.2rem" }}>
              EL PRESTADOR
            </div>
            <div>
              <strong>Razón Social:</strong> LogiCorp International S.R.L.
            </div>
            <div>
              <strong>NIT:</strong> 1029384756
            </div>
            <div>
              <strong>Domicilio Legal:</strong> CFS El Alto, La Paz, Bolivia
            </div>
            <div>
              <strong>Correo:</strong> operaciones@logicorp.bo
            </div>
          </div>

          <div class="lc-contract-party-card">
            <div style={{ "font-weight": "700", "margin-block-end": "0.2rem" }}>
              EL CLIENTE
            </div>
            <div>
              <strong>Razón Social:</strong>{" "}
              {props.data.cliente?.razon_social ?? props.data.cliente_nombre}
            </div>
            <div>
              <strong>NIT / RUT:</strong>{" "}
              {props.data.cliente?.nit_rut ?? "Por confirmar"}
            </div>
            <div>
              <strong>Dirección:</strong>{" "}
              {props.data.cliente?.direccion ?? "Registrada en ficha comercial"}
            </div>
            <div>
              <strong>Contacto:</strong> {props.data.cliente?.telefono ?? "-"} ·{" "}
              {props.data.cliente?.correo_contacto ?? "-"}
            </div>
          </div>
        </div>
      </section>

      {/* CLÁUSULA SEGUNDA */}
      <section>
        <h3 class="lc-contract-clause-heading">
          <span>Segunda.</span> Objeto, ruta y especificaciones de la carga
        </h3>
        <p class="lc-contract-paragraph">
          EL PRESTADOR se obliga a ejecutar el servicio de transporte terrestre
          internacional de mercancías bajo las condiciones técnicas y ruta
          acordadas con EL CLIENTE, detalladas en el siguiente cuadro:
        </p>
        <table class="lc-contract-table">
          <tbody>
            <tr>
              <th style={{ width: "24%" }}>Código y Corredor</th>
              <td colspan={3}>
                <strong>
                  {props.data.ruta
                    ? `${props.data.ruta.codigo} · ${props.data.ruta.nombre}`
                    : props.data.ruta_codigo_fallback}
                </strong>
                {props.data.ruta && (
                  <div style={{ "font-size": "7.8pt", color: "#4b554e" }}>
                    Origen: {props.data.ruta.origen} · Destino:{" "}
                    {props.data.ruta.destino} · Distancia referencial:{" "}
                    {Math.round(props.data.ruta.distancia_km)} km
                  </div>
                )}
              </td>
            </tr>
            <tr>
              <th>Tipo de operación</th>
              <td style={{ width: "26%" }}>{operacionTexto()}</td>
              <th style={{ width: "24%" }}>Modalidad</th>
              <td style={{ width: "26%" }}>{modalidadTexto()}</td>
            </tr>
            <tr>
              <th>Peso bruto declarado</th>
              <td>{formatKg(props.data.peso_kg, true)} kg</td>
              <th>Cantidad de bultos</th>
              <td>{props.data.cantidad_bultos} unidades</td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* CLÁUSULA TERCERA (estrictamente solo PPI acordado, nunca PI) */}
      <section>
        <h3 class="lc-contract-clause-heading">
          <span>Tercera.</span> Tarifa pactada y forma de facturación
        </h3>
        <p class="lc-contract-paragraph">
          Por los servicios descritos en la cláusula anterior, EL CLIENTE
          reconocerá a favor de EL PRESTADOR el precio total convenido en
          dólares estadounidenses (USD), sujeto a emisión de factura una vez
          concluida la entrega con Prueba de Entrega (POD):
        </p>
        <table class="lc-contract-table">
          <thead>
            <tr>
              <th>Descripción del servicio pactado</th>
              <th style={{ width: "26%", "text-align": "right" }}>
                Importe acordado (USD)
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                Flete internacional de carga ({props.data.modalidad}) y gestión
                operativa en ruta {props.data.ruta?.codigo ?? props.data.ruta_codigo_fallback}
              </td>
              <td style={{ "text-align": "right", "font-weight": "700" }}>
                {formatUsd(props.data.ppi_usd)}
              </td>
            </tr>
          </tbody>
        </table>
        <p
          class="lc-contract-paragraph"
          style={{
            "font-size": "8.4pt",
            color: "#454f48",
            "margin-block-start": "0.25rem",
          }}
        >
          <em>Nota sobre imprevistos:</em> Todo gasto extraordinario atribuible
          a inspecciones aduaneras, estadías, demoras documentales o almacenaje
          adicional será facturado únicamente con respaldo documental verificable.
        </p>
      </section>

      {/* CLÁUSULA CUARTA */}
      <section>
        <h3 class="lc-contract-clause-heading">
          <span>Cuarta.</span> Condiciones particulares y obligaciones
        </h3>
        <p class="lc-contract-paragraph">
          EL CLIENTE declara la veracidad del peso, cantidad de bultos y
          documentación aduanera entregada. Las discrepancias físicas detectadas
          en almacén CFS podrán derivar en cuarentena preventiva hasta su
          regularización. La liberación final requiere levante aduanero vigente
          y firma del comprobante POD.
        </p>
        <div class="lc-contract-notes-box">
          <strong>Observaciones del acuerdo:</strong>{" "}
          {props.data.notas_acuerdo.trim() ||
            "Sin observaciones particulares adicionales."}
        </div>
      </section>

      {/* Espacios de firmas y sellos */}
      <div class="lc-contract-signatures">
        <div class="lc-contract-sign-block">
          <div class="lc-contract-sign-space" />
          <div class="lc-contract-sign-line">
            <div style={{ "font-weight": "700", color: "#132118" }}>
              LOGICORP INTERNATIONAL S.R.L.
            </div>
            <div style={{ color: "#4b554e" }}>
              Firma y Sello · Representante Comercial
            </div>
            <div style={{ color: "#647067" }}>
              Aclaración / C.I.: ______________________
            </div>
            <div style={{ color: "#647067" }}>NIT 1029384756</div>
          </div>
        </div>
        <div class="lc-contract-sign-block">
          <div class="lc-contract-sign-space" />
          <div class="lc-contract-sign-line">
            <div style={{ "font-weight": "700", color: "#132118" }}>
              {props.data.cliente?.razon_social ?? props.data.cliente_nombre}
            </div>
            <div style={{ color: "#4b554e" }}>
              Firma y Sello · Representante Autorizado
            </div>
            <div style={{ color: "#647067" }}>
              Aclaración / C.I.: ______________________
            </div>
            <div style={{ color: "#647067" }}>
              NIT / RUT {props.data.cliente?.nit_rut ?? "Por confirmar"}
            </div>
          </div>
        </div>
      </div>

      {/* Pie documental */}
      <div class="lc-contract-doc-footer">
        <span>
          LogiCorp International S.R.L. · Documento generado el {fechaCorta}
        </span>
        <span>
          {contratoCodigo()} · Formato US-Letter · Página 1 de 1
        </span>
      </div>
    </div>
  );
}
