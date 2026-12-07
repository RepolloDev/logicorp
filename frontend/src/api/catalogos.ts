import { apiRequest, buildQueryString } from "@api/client";
import type {
  Camion,
  CamionPayload,
  Cliente,
  ClientePayload,
  Conductor,
  ConductorPayload,
  EstadoCamion,
  EstadoCliente,
  Geocerca,
  GeocercaPayload,
  RegistroAuditoria,
  ResetPasswordResponse,
  RolUsuario,
  Ruta,
  RutaPayload,
  TipoVinculacion,
  TipoZonaGeocerca,
  Usuario,
  UsuarioPayload,
} from "@api/tipos";

export const catalogosApi = {
  // ---------------------------------------------------------------------------
  // Clientes
  // ---------------------------------------------------------------------------
  clientes: {
    listar(params?: { estado?: EstadoCliente | ""; q?: string }): Promise<Cliente[]> {
      const qs = buildQueryString(params);
      if (qs) return apiRequest<Cliente[]>(`/clientes/?${qs}`);
      return apiRequest<Cliente[]>("/clientes/");
    },

    obtener(id: number): Promise<Cliente> {
      return apiRequest<Cliente>(`/clientes/${id}/`);
    },

    crear(payload: ClientePayload): Promise<Cliente> {
      return apiRequest<Cliente>("/clientes/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    actualizar(id: number, payload: Partial<ClientePayload>): Promise<Cliente> {
      return apiRequest<Cliente>(`/clientes/${id}/`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    cambiarEstado(
      id: number,
      payload: { estado: EstadoCliente; motivo: string },
    ): Promise<Cliente> {
      return apiRequest<Cliente>(`/clientes/${id}/estado/`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    eliminar(id: number): Promise<void> {
      return apiRequest<void>(`/clientes/${id}/`, {
        method: "DELETE",
      });
    },
  },

  // ---------------------------------------------------------------------------
  // Camiones
  // ---------------------------------------------------------------------------
  camiones: {
    listar(params?: { estado?: EstadoCamion | ""; q?: string }): Promise<Camion[]> {
      const qs = buildQueryString(params);
      if (qs) return apiRequest<Camion[]>(`/camiones/?${qs}`);
      return apiRequest<Camion[]>("/camiones/");
    },

    obtener(id: number): Promise<Camion> {
      return apiRequest<Camion>(`/camiones/${id}/`);
    },

    crear(payload: CamionPayload): Promise<Camion> {
      return apiRequest<Camion>("/camiones/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    actualizar(id: number, payload: Partial<CamionPayload>): Promise<Camion> {
      return apiRequest<Camion>(`/camiones/${id}/`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    eliminar(id: number): Promise<void> {
      return apiRequest<void>(`/camiones/${id}/`, {
        method: "DELETE",
      });
    },
  },

  // ---------------------------------------------------------------------------
  // Conductores
  // ---------------------------------------------------------------------------
  conductores: {
    listar(params?: {
      disponible?: boolean;
      tipo_vinculacion?: TipoVinculacion | "";
      q?: string;
    }): Promise<Conductor[]> {
      const qs = buildQueryString(params);
      if (qs) return apiRequest<Conductor[]>(`/conductores/?${qs}`);
      return apiRequest<Conductor[]>("/conductores/");
    },

    obtener(id: number): Promise<Conductor> {
      return apiRequest<Conductor>(`/conductores/${id}/`);
    },

    crear(payload: ConductorPayload): Promise<Conductor> {
      return apiRequest<Conductor>("/conductores/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    actualizar(id: number, payload: Partial<ConductorPayload>): Promise<Conductor> {
      return apiRequest<Conductor>(`/conductores/${id}/`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    eliminar(id: number): Promise<void> {
      return apiRequest<void>(`/conductores/${id}/`, {
        method: "DELETE",
      });
    },
  },

  // ---------------------------------------------------------------------------
  // Rutas
  // ---------------------------------------------------------------------------
  rutas: {
    listar(params?: { q?: string }): Promise<Ruta[]> {
      const qs = buildQueryString(params);
      if (qs) return apiRequest<Ruta[]>(`/rutas/?${qs}`);
      return apiRequest<Ruta[]>("/rutas/");
    },

    obtener(id: number): Promise<Ruta> {
      return apiRequest<Ruta>(`/rutas/${id}/`);
    },

    crear(payload: RutaPayload): Promise<Ruta> {
      return apiRequest<Ruta>("/rutas/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    actualizar(id: number, payload: Partial<RutaPayload>): Promise<Ruta> {
      return apiRequest<Ruta>(`/rutas/${id}/`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    eliminar(id: number): Promise<void> {
      return apiRequest<void>(`/rutas/${id}/`, {
        method: "DELETE",
      });
    },
  },

  // ---------------------------------------------------------------------------
  // Geocercas
  // ---------------------------------------------------------------------------
  geocercas: {
    listar(params?: { tipo_zona?: TipoZonaGeocerca | ""; q?: string }): Promise<Geocerca[]> {
      const qs = buildQueryString(params);
      if (qs) return apiRequest<Geocerca[]>(`/geocercas/?${qs}`);
      return apiRequest<Geocerca[]>("/geocercas/");
    },

    obtener(id: number): Promise<Geocerca> {
      return apiRequest<Geocerca>(`/geocercas/${id}/`);
    },

    crear(payload: GeocercaPayload): Promise<Geocerca> {
      return apiRequest<Geocerca>("/geocercas/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    actualizar(id: number, payload: Partial<GeocercaPayload>): Promise<Geocerca> {
      return apiRequest<Geocerca>(`/geocercas/${id}/`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    eliminar(id: number): Promise<void> {
      return apiRequest<void>(`/geocercas/${id}/`, {
        method: "DELETE",
      });
    },
  },

  // ---------------------------------------------------------------------------
  // Usuarios
  // ---------------------------------------------------------------------------
  usuarios: {
    listar(params?: {
      rol?: RolUsuario | "";
      activo?: boolean;
      q?: string;
    }): Promise<Usuario[]> {
      const qs = buildQueryString(params);
      if (qs) return apiRequest<Usuario[]>(`/usuarios/?${qs}`);
      return apiRequest<Usuario[]>("/usuarios/");
    },

    obtener(id: number): Promise<Usuario> {
      return apiRequest<Usuario>(`/usuarios/${id}/`);
    },

    crear(payload: UsuarioPayload): Promise<Usuario> {
      return apiRequest<Usuario>("/usuarios/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    actualizar(id: number, payload: Partial<UsuarioPayload>): Promise<Usuario> {
      return apiRequest<Usuario>(`/usuarios/${id}/`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    eliminar(id: number): Promise<void> {
      return apiRequest<void>(`/usuarios/${id}/`, {
        method: "DELETE",
      });
    },

    resetPassword(
      id: number,
      payload?: { password_temporal?: string | null },
    ): Promise<ResetPasswordResponse> {
      return apiRequest<ResetPasswordResponse>(`/usuarios/${id}/reset-password/`, {
        method: "POST",
        body: JSON.stringify(payload ?? {}),
      });
    },
  },

  // ---------------------------------------------------------------------------
  // Auditoría
  // ---------------------------------------------------------------------------
  auditoria: {
    listar(params?: {
      q?: string;
      entidad?: string;
      accion?: string;
      desde?: string;
      hasta?: string;
      limit?: number;
    }): Promise<RegistroAuditoria[]> {
      const qs = buildQueryString(params);
      if (qs) return apiRequest<RegistroAuditoria[]>(`/auditoria/?${qs}`);
      return apiRequest<RegistroAuditoria[]>("/auditoria/");
    },
  },
};
