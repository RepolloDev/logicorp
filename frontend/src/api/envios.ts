import { apiRequest, buildQueryString } from "@api/client";
import type {
  AduanaPutPayload,
  CanalAduana,
  DocumentoActualizarPayload,
  DocumentoCrearPayload,
  DocumentoEnvio,
  EnvioCrearPayload,
  EnvioDetalle,
  EnvioExpediente,
  EnvioResumen,
  EstadoEnvio,
  FacturaEstadoPayload,
  FacturaResumen,
  GastoActualizarPayload,
  GastoCrearPayload,
  GastoImprevisto,
  HitoCrearPayload,
  HitoSeguimiento,
  TramiteAduanero,
} from "@api/tipos";

export const enviosApi = {
  listar(params?: {
    estado?: EstadoEnvio | "";
    canal_aduana?: CanalAduana | "";
    q?: string;
  }): Promise<EnvioResumen[]> {
    const qs = buildQueryString(params);
    if (qs) return apiRequest<EnvioResumen[]>(`/envios/?${qs}`);
    return apiRequest<EnvioResumen[]>("/envios/");
  },

  obtener(idOCodigo: number | string): Promise<EnvioExpediente> {
    return apiRequest<EnvioExpediente>(`/envios/${encodeURIComponent(String(idOCodigo))}/`);
  },

  crear(payload: EnvioCrearPayload): Promise<EnvioExpediente> {
    if (payload.contrato_pdf instanceof File) {
      const form = new FormData();
      form.append("id_cliente", String(payload.id_cliente));
      form.append("id_ruta", String(payload.id_ruta));
      form.append("tipo_operacion", payload.tipo_operacion);
      form.append("modalidad", payload.modalidad);
      form.append("peso_kg", String(payload.peso_kg));
      form.append("cantidad_bultos", String(payload.cantidad_bultos));
      form.append("precio_acordado_usd", String(payload.precio_acordado_usd));
      form.append("costo_interno_base_usd", String(payload.costo_interno_base_usd));
      if (payload.motivo) {
        form.append("motivo", payload.motivo);
      }
      form.append("contrato_pdf", payload.contrato_pdf);
      return apiRequest<EnvioExpediente>("/envios/", {
        method: "POST",
        body: form,
      });
    }

    const { contrato_pdf: _ignored, ...jsonBody } = payload;
    return apiRequest<EnvioExpediente>("/envios/", {
      method: "POST",
      body: JSON.stringify(jsonBody),
    });
  },

  pausar(id: number, motivo: string): Promise<EnvioDetalle> {
    return apiRequest<EnvioDetalle>(`/envios/${id}/pausar/`, {
      method: "POST",
      body: JSON.stringify({ motivo }),
    });
  },

  reanudar(id: number, motivo: string): Promise<EnvioDetalle> {
    return apiRequest<EnvioDetalle>(`/envios/${id}/reanudar/`, {
      method: "POST",
      body: JSON.stringify({ motivo }),
    });
  },

  cancelar(id: number, motivo: string): Promise<EnvioDetalle> {
    return apiRequest<EnvioDetalle>(`/envios/${id}/cancelar/`, {
      method: "POST",
      body: JSON.stringify({ motivo }),
    });
  },

  crearHito(envioId: number, payload: HitoCrearPayload): Promise<HitoSeguimiento> {
    return apiRequest<HitoSeguimiento>(`/envios/${envioId}/hitos/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  guardarAduana(envioId: number, payload: AduanaPutPayload): Promise<TramiteAduanero> {
    if (payload.archivo_pdf instanceof File) {
      const form = new FormData();
      form.append("aduana", payload.aduana);
      form.append("tipo_documento", payload.tipo_documento);
      form.append("nro_documento", payload.nro_documento);
      form.append("canal", payload.canal);
      form.append("estado", payload.estado);
      if (payload.observaciones !== undefined && payload.observaciones !== null) {
        form.append("observaciones", payload.observaciones);
      }
      form.append("archivo_pdf", payload.archivo_pdf);
      return apiRequest<TramiteAduanero>(`/envios/${envioId}/aduana/`, {
        method: "PUT",
        body: form,
      });
    }

    const { archivo_pdf: _ignored, ...jsonBody } = payload;
    return apiRequest<TramiteAduanero>(`/envios/${envioId}/aduana/`, {
      method: "PUT",
      body: JSON.stringify(jsonBody),
    });
  },

  subirDocumento(envioId: number, payload: DocumentoCrearPayload): Promise<DocumentoEnvio> {
    const form = new FormData();
    form.append("tipo", payload.tipo);
    if (payload.nombre_archivo) {
      form.append("nombre_archivo", payload.nombre_archivo);
    }
    form.append("visible_cliente", String(payload.visible_cliente ?? true));
    form.append("archivo_pdf", payload.archivo_pdf);
    return apiRequest<DocumentoEnvio>(`/envios/${envioId}/documentos/`, {
      method: "POST",
      body: form,
    });
  },

  actualizarDocumento(
    documentoId: number,
    payload: DocumentoActualizarPayload,
  ): Promise<DocumentoEnvio> {
    if (payload.archivo_pdf instanceof File) {
      const form = new FormData();
      if (payload.tipo !== undefined) form.append("tipo", payload.tipo);
      if (payload.nombre_archivo !== undefined) {
        form.append("nombre_archivo", payload.nombre_archivo);
      }
      if (payload.visible_cliente !== undefined) {
        form.append("visible_cliente", String(payload.visible_cliente));
      }
      form.append("archivo_pdf", payload.archivo_pdf);
      return apiRequest<DocumentoEnvio>(`/documentos/${documentoId}/`, {
        method: "PATCH",
        body: form,
      });
    }

    const { archivo_pdf: _ignored, ...jsonBody } = payload;
    return apiRequest<DocumentoEnvio>(`/documentos/${documentoId}/`, {
      method: "PATCH",
      body: JSON.stringify(jsonBody),
    });
  },

  eliminarDocumento(documentoId: number): Promise<void> {
    return apiRequest<void>(`/documentos/${documentoId}/`, {
      method: "DELETE",
    });
  },

  crearGasto(envioId: number, payload: GastoCrearPayload): Promise<GastoImprevisto> {
    if (payload.archivo_respaldo instanceof File) {
      const form = new FormData();
      form.append("concepto", payload.concepto);
      form.append("monto_usd", String(payload.monto_usd));
      form.append("es_facturable_cliente", String(payload.es_facturable_cliente ?? false));
      form.append("archivo_respaldo", payload.archivo_respaldo);
      return apiRequest<GastoImprevisto>(`/envios/${envioId}/gastos/`, {
        method: "POST",
        body: form,
      });
    }

    const { archivo_respaldo: _ignored, ...jsonBody } = payload;
    return apiRequest<GastoImprevisto>(`/envios/${envioId}/gastos/`, {
      method: "POST",
      body: JSON.stringify(jsonBody),
    });
  },

  actualizarGasto(
    gastoId: number,
    payload: GastoActualizarPayload,
  ): Promise<GastoImprevisto> {
    if (payload.archivo_respaldo instanceof File) {
      const form = new FormData();
      if (payload.concepto !== undefined) form.append("concepto", payload.concepto);
      if (payload.monto_usd !== undefined) {
        form.append("monto_usd", String(payload.monto_usd));
      }
      if (payload.es_facturable_cliente !== undefined) {
        form.append("es_facturable_cliente", String(payload.es_facturable_cliente));
      }
      form.append("archivo_respaldo", payload.archivo_respaldo);
      return apiRequest<GastoImprevisto>(`/gastos/${gastoId}/`, {
        method: "PATCH",
        body: form,
      });
    }

    const { archivo_respaldo: _ignored, ...jsonBody } = payload;
    return apiRequest<GastoImprevisto>(`/gastos/${gastoId}/`, {
      method: "PATCH",
      body: JSON.stringify(jsonBody),
    });
  },

  eliminarGasto(gastoId: number): Promise<void> {
    return apiRequest<void>(`/gastos/${gastoId}/`, {
      method: "DELETE",
    });
  },

  cambiarEstadoFactura(
    envioId: number,
    payload: FacturaEstadoPayload,
  ): Promise<FacturaResumen> {
    return apiRequest<FacturaResumen>(`/facturas/${envioId}/estado/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
};
