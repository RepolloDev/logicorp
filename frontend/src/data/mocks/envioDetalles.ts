import type {
  ClienteResumen,
  DocumentoEnvio,
  EnvioDetalle,
  EnvioResumen,
  FacturaResumen,
  GastoImprevisto,
  HitoSeguimiento,
  MovimientoAlmacen,
  PodEntrega,
  Ruta,
  SolicitudResumen,
  TramiteAduanero,
  ViajeResumen,
} from "@data/types";

interface BuildContext {
  clientes: ClienteResumen[];
  rutas: Ruta[];
  viajes: ViajeResumen[];
  solicitudes: SolicitudResumen[];
}

export function buildInitialEnvioDetalle(
  envio: EnvioResumen,
  ctx: BuildContext,
): EnvioDetalle {
  const cliente =
    ctx.clientes.find(
      (c) => c.razonSocial.toLowerCase() === envio.clienteNombre.toLowerCase(),
    ) ?? null;
  const ruta = ctx.rutas.find((r) => r.codigo === envio.rutaCodigo) ?? null;
  const viaje = envio.viajeCodigo
    ? (ctx.viajes.find((v) => v.codigo === envio.viajeCodigo) ?? null)
    : null;
  const solicitud =
    ctx.solicitudes.find((s) => s.envioId === envio.id) ?? null;

  const baseTariff = ruta?.tarifaBaseUsd ?? 1850;
  const ppiUsd =
    solicitud?.ppiUsd ??
    Math.round(
      envio.modalidad === "FCL" ? baseTariff * 1.15 : baseTariff * 0.62,
    );
  const piUsd = solicitud?.piUsd ?? Math.round(ppiUsd * 0.72);
  const facturaNumero = `FAC-2026-${String(envio.id).padStart(4, "0")}`;

  // Hitos de seguimiento acordes al estado del envío (diccionario-datos.md §3.18)
  const hitos: HitoSeguimiento[] = [
    {
      id: envio.id * 100 + 1,
      modulo: "Comercial",
      descripcion: `Envío ${envio.codigo} registrado en sistema (${envio.modalidad}, ${envio.pesoKg.toLocaleString("en-US")} kg, ${envio.bultos} bultos).`,
      visibleCliente: true,
      origen: "Automatico",
      autor: "Sistema LogiCorp",
      fechaHora: envio.fechaCreacion,
    },
  ];

  if (envio.estado !== "Registrado" && envio.estado !== "EnPausa") {
    hitos.unshift({
      id: envio.id * 100 + 2,
      modulo: "Almacen",
      descripcion:
        "Check-in en origen verificado sin observaciones de peso ni precinto.",
      visibleCliente: true,
      origen: "Automatico",
      autor: "Almacén CFS",
      fechaHora: "2026-11-29T11:20:00-04:00",
    });
  }

  if (viaje) {
    hitos.unshift({
      id: envio.id * 100 + 3,
      modulo: "Transporte",
      descripcion: `Asignado al viaje ${viaje.codigo} (Camión ${viaje.camionPlaca}, CRT ${viaje.nroCrt}, MIC/DTA ${viaje.nroMicDta}).`,
      visibleCliente: true,
      origen: "Automatico",
      autor: "Despacho LogiCorp",
      fechaHora: "2026-11-30T08:05:00-04:00",
    });
  }

  if (envio.estado === "EnTransito" && viaje?.ultimaPosicion) {
    hitos.unshift({
      id: envio.id * 100 + 4,
      modulo: "GPS",
      descripcion: `Unidad ${viaje.camionPlaca} reporta telemetría activa en ruta ${envio.rutaCodigo} (${viaje.ultimaPosicion.velocidadKmh} km/h).`,
      visibleCliente: true,
      origen: "Automatico",
      autor: "Telemetría GPS",
      fechaHora: "2026-12-01T14:20:00-04:00",
    });
  } else if (envio.estado === "RetenidoAduana") {
    hitos.unshift({
      id: envio.id * 100 + 4,
      modulo: "Aduanas",
      descripcion:
        "Canal Rojo asignado en Frontera Tambo Quemado / Chungará. Aforo físico en curso (>48h).",
      visibleCliente: true,
      origen: "Automatico",
      autor: "Operaciones Aduana",
      fechaHora: "2026-12-01T15:40:00-04:00",
    });
  } else if (envio.estado === "EnAlmacen") {
    hitos.unshift({
      id: envio.id * 100 + 4,
      modulo: "Aduanas",
      descripcion: "Levante aduanero autorizado en Canal Verde.",
      visibleCliente: true,
      origen: "Automatico",
      autor: "Operaciones Aduana",
      fechaHora: "2026-11-30T14:15:00-04:00",
    });
    hitos.unshift({
      id: envio.id * 100 + 5,
      modulo: "Almacen",
      descripcion:
        "Ingreso a bahía B-02 (CFS El Alto) listo para retiro y entrega POD.",
      visibleCliente: true,
      origen: "Automatico",
      autor: "Operador Almacén",
      fechaHora: "2026-12-01T09:10:00-04:00",
    });
  } else if (envio.estado === "Cuarentena") {
    hitos.unshift({
      id: envio.id * 100 + 4,
      modulo: "Almacen",
      descripcion:
        "Derivado a cuarentena en bahía Q-01 (CFS El Alto) por precinto violado en recepción (CU-19).",
      visibleCliente: false,
      origen: "Automatico",
      autor: "Operador Almacén",
      fechaHora: "2026-11-30T17:30:00-04:00",
    });
  } else if (envio.estado === "EntregadoPOD") {
    hitos.unshift({
      id: envio.id * 100 + 4,
      modulo: "Aduanas",
      descripcion: "Levante aduanero liberado sin observaciones.",
      visibleCliente: true,
      origen: "Automatico",
      autor: "Operaciones Aduana",
      fechaHora: "2026-11-27T11:00:00-04:00",
    });
    hitos.unshift({
      id: envio.id * 100 + 5,
      modulo: "Almacen",
      descripcion:
        "Check-out completado y Prueba de Entrega (POD) firmada por recepción.",
      visibleCliente: true,
      origen: "Automatico",
      autor: "Operador Almacén",
      fechaHora: "2026-11-28T16:25:00-04:00",
    });
    hitos.unshift({
      id: envio.id * 100 + 6,
      modulo: "Finanzas",
      descripcion: `Factura ${facturaNumero} emitida automáticamente al cierre POD.`,
      visibleCliente: true,
      origen: "Automatico",
      autor: "Sistema LogiCorp",
      fechaHora: "2026-11-28T16:26:00-04:00",
    });
  }

  // Trámite aduanero alineado a diccionario-datos.md §3.15
  let tramiteAduanero: TramiteAduanero | null = null;
  if (envio.canalAduana) {
    const isRetenido = envio.estado === "RetenidoAduana";
    const isLiberado = [
      "LiberadoAduana",
      "EnAlmacen",
      "Cuarentena",
      "EntregadoPOD",
    ].includes(envio.estado);

    tramiteAduanero = {
      aduana: envio.rutaCodigo.includes("IQQ")
        ? "Frontera Pisiga / Colchane"
        : "Frontera Tambo Quemado / Chungará",
      tipoDocumento: envio.tipoOperacion === "Exportacion" ? "DEX" : "DIM",
      nroDocumento: `2026-${envio.tipoOperacion === "Exportacion" ? "DEX" : "DIM"}-${String(4100 + envio.id)}`,
      canal: envio.canalAduana,
      estado: isRetenido
        ? "Observado"
        : isLiberado
          ? "Liberado / Levante"
          : envio.estado === "EnAduana"
            ? "En Recinto"
            : "En Transito Aduanero",
      fechaIngreso: "2026-11-29T16:00:00-04:00",
      horasEnTramite: isRetenido ? 52 : envio.canalAduana === "Amarillo" ? 28 : 8,
      archivoNombre: isLiberado ? `Levante_${envio.codigo}.pdf` : null,
    };
  }

  // Documentos PDF (tipos en minúscula según diccionario-datos.md §3.12)
  const documentos: DocumentoEnvio[] = [
    {
      id: envio.id * 10 + 1,
      tipo: "contrato",
      nombreArchivo: `Contrato de transporte ${envio.codigo}`,
      archivoReal:
        solicitud?.contratoNombre ?? `Contrato_${envio.codigo}.pdf`,
      visibleCliente: true,
      fechaSubida: envio.fechaCreacion,
    },
    {
      id: envio.id * 10 + 2,
      tipo: "doc_cliente",
      nombreArchivo: "Packing List y Factura Comercial",
      archivoReal: `PackingList_${envio.codigo}.pdf`,
      visibleCliente: true,
      fechaSubida: "2026-11-29T09:15:00-04:00",
    },
  ];

  // Gastos e imprevistos
  const gastos: GastoImprevisto[] = [];
  if (envio.estado === "RetenidoAduana") {
    gastos.push({
      id: envio.id * 10 + 1,
      concepto: "Estadía adicional en playa aduanera (2 días)",
      montoUsd: 240,
      esFacturableCliente: true,
      archivoRespaldo: `Respaldo_Estadia_${envio.codigo}.pdf`,
      fechaHora: "2026-12-01T17:10:00-04:00",
    });
    gastos.push({
      id: envio.id * 10 + 2,
      concepto: "Viático extraordinario conductor en frontera",
      montoUsd: 65,
      esFacturableCliente: false,
      archivoRespaldo: null,
      fechaHora: "2026-12-01T18:00:00-04:00",
    });
  } else if (envio.estado === "EntregadoPOD") {
    gastos.push({
      id: envio.id * 10 + 1,
      concepto: "Desconsolidación y montacarga extra en destino",
      montoUsd: 150,
      esFacturableCliente: true,
      archivoRespaldo: `Recibo_Montacarga_${envio.codigo}.pdf`,
      fechaHora: "2026-11-28T13:15:00-04:00",
    });
  }

  // Factura
  const factura: FacturaResumen =
    envio.estado === "EntregadoPOD"
      ? {
          id: envio.id,
          numeroFactura: facturaNumero,
          estadoCobro: envio.id === 14 ? "Pagada" : "Emitida",
          precioAcordadoUsd: ppiUsd,
          costoInternoUsd: piUsd,
          referenciaPago: envio.id === 14 ? "Transferencia BNB #99412" : "",
          motivoEstado: "",
          fechaEmision: "2026-11-28T16:26:00-04:00",
        }
      : {
          id: null,
          numeroFactura: null,
          estadoCobro: "Preliminar",
          precioAcordadoUsd: ppiUsd,
          costoInternoUsd: piUsd,
          referenciaPago: "",
          motivoEstado: "",
          fechaEmision: null,
        };

  // Movimientos de almacén (tipos exactos de diccionario-datos.md §3.17)
  const movimientosAlmacen: MovimientoAlmacen[] = [];
  if (envio.estado !== "Registrado" && envio.estado !== "EnPausa") {
    movimientosAlmacen.push({
      id: envio.id * 10 + 1,
      tipo: "Check-in Origen",
      recinto: "CFS El Alto",
      bahiaCodigo: "B-03",
      pesoBasculaKg: envio.pesoKg,
      bultosRecibidos: envio.bultos,
      precintoIntacto: true,
      fechaHora: "2026-11-29T11:20:00-04:00",
      observaciones: "Carga recibida y verificada conforme a declaración.",
    });
  }
  if (
    [
      "EnTransito",
      "EnAduana",
      "RetenidoAduana",
      "LiberadoAduana",
      "EnAlmacen",
      "Cuarentena",
      "EntregadoPOD",
    ].includes(envio.estado)
  ) {
    movimientosAlmacen.push({
      id: envio.id * 10 + 2,
      tipo: "Salida a Ruta",
      recinto: "CFS El Alto",
      bahiaCodigo: "B-03",
      pesoBasculaKg: envio.pesoKg,
      bultosRecibidos: envio.bultos,
      precintoIntacto: true,
      fechaHora: "2026-11-30T06:00:00-04:00",
      observaciones: "Bahía liberada automáticamente al despachar viaje en ruta.",
    });
  }
  if (envio.estado === "EnAlmacen" || envio.estado === "EntregadoPOD") {
    movimientosAlmacen.push({
      id: envio.id * 10 + 3,
      tipo: "Check-in Destino",
      recinto: "CFS El Alto",
      bahiaCodigo: "B-02",
      pesoBasculaKg: envio.pesoKg,
      bultosRecibidos: envio.bultos,
      precintoIntacto: true,
      fechaHora: "2026-12-01T09:10:00-04:00",
      observaciones: "Ingreso en bahía destino sin novedades.",
    });
  }
  if (envio.estado === "Cuarentena") {
    movimientosAlmacen.push({
      id: envio.id * 10 + 3,
      tipo: "Check-in Destino",
      recinto: "CFS El Alto",
      bahiaCodigo: "Q-01",
      pesoBasculaKg: envio.pesoKg - 320,
      bultosRecibidos: envio.bultos - 1,
      precintoIntacto: false,
      fechaHora: "2026-11-30T17:30:00-04:00",
      observaciones:
        "Derivado a Cuarentena (CU-19): precinto lateral violado y faltante de 1 bulto respecto a manifiesto.",
    });
  }
  if (envio.estado === "EntregadoPOD") {
    movimientosAlmacen.push({
      id: envio.id * 10 + 4,
      tipo: "Check-out POD",
      recinto: "Posta Operativa y Patio Oruro",
      bahiaCodigo: "ORU-B01",
      pesoBasculaKg: envio.pesoKg,
      bultosRecibidos: envio.bultos,
      precintoIntacto: true,
      fechaHora: "2026-11-28T16:25:00-04:00",
      observaciones: "Entrega total conforme al representante autorizado.",
    });
  }

  const pod: PodEntrega =
    envio.estado === "EntregadoPOD"
      ? {
          entregado: true,
          receptor: "Carlos Mendoza (CI 6148290 LP)",
          fechaHora: "2026-11-28T16:25:00-04:00",
          archivoNombre: `POD_${envio.codigo}.pdf`,
        }
      : {
          entregado: false,
          receptor: null,
          fechaHora: null,
          archivoNombre: null,
        };

  return {
    ...envio,
    cliente,
    ruta,
    viaje,
    solicitudId: solicitud?.id ?? null,
    solicitudCodigo: solicitud?.codigo ?? null,
    ppiUsd,
    piUsd,
    estadoPrevioPausa: null,
    hitos,
    tramiteAduanero,
    documentos,
    gastos,
    factura,
    movimientosAlmacen,
    pod,
  };
}
