import type { SessionUser, UserRole } from "@data/types";

export const DEMO_USERS: Record<UserRole, SessionUser> = {
  operador_interno: {
    id: 2,
    email: "operador@logicorp.bo",
    nombre: "Pepito Paredes",
    rol: "operador_interno",
    clienteId: null,
  },
  operador_almacen: {
    id: 3,
    email: "almacen@logicorp.bo",
    nombre: "Carla Mendoza",
    rol: "operador_almacen",
    clienteId: null,
  },
  gerente: {
    id: 4,
    email: "gerencia@logicorp.bo",
    nombre: "Roberto Salazar",
    rol: "gerente",
    clienteId: null,
  },
  admin: {
    id: 1,
    email: "admin@logicorp.bo",
    nombre: "Ana Morales",
    rol: "admin",
    clienteId: null,
  },
  cliente: {
    id: 5,
    email: "logistica@andinaimport.bo",
    nombre: "Andina Import S.R.L.",
    rol: "cliente",
    clienteId: 101,
  },
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrador",
  gerente: "Gerente",
  operador_interno: "Operador Interno",
  operador_almacen: "Operador de Almacén",
  cliente: "Cliente",
};

export const DEFAULT_DEMO_USER: SessionUser = DEMO_USERS.operador_interno;
