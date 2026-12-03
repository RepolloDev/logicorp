import type { UserRole } from "@data/types";

export interface NavSubItem {
  label: string;
  href: string;
  icon: string;
  roles: UserRole[];
  extraActivePrefixes?: string[];
}

export interface NavItem {
  label: string;
  href: string;
  icon: string;
  roles: UserRole[];
  children?: NavSubItem[];
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: "Tablero",
    href: "/tablero",
    icon: "dashboard",
    roles: ["admin", "gerente", "operador_interno"],
  },
  {
    label: "Solicitudes",
    href: "/solicitudes",
    icon: "request_quote",
    roles: ["admin", "gerente", "operador_interno"],
  },
  {
    label: "Envíos",
    href: "/envios",
    icon: "local_shipping",
    roles: ["admin", "gerente", "operador_interno", "operador_almacen"],
  },
  {
    label: "Viajes",
    href: "/viajes",
    icon: "route",
    roles: ["admin", "gerente", "operador_interno"],
  },
  {
    label: "Almacén",
    href: "/almacen",
    icon: "warehouse",
    roles: ["admin", "operador_almacen", "gerente"],
  },
  {
    label: "Catálogos",
    href: "/catalogos",
    icon: "tune",
    roles: ["admin", "gerente", "operador_interno"],
    children: [
      {
        label: "Clientes",
        href: "/catalogos/clientes",
        icon: "groups",
        roles: ["admin", "operador_interno"],
      },
      {
        label: "Camiones",
        href: "/catalogos/camiones",
        icon: "local_shipping",
        roles: ["admin", "operador_interno"],
      },
      {
        label: "Conductores",
        href: "/catalogos/conductores",
        icon: "badge",
        roles: ["admin", "operador_interno"],
      },
      {
        label: "Rutas y Geocercas",
        href: "/catalogos/rutas",
        icon: "map",
        roles: ["admin"],
        extraActivePrefixes: ["/catalogos/geocercas"],
      },
      {
        label: "Usuarios y Roles",
        href: "/catalogos/usuarios",
        icon: "manage_accounts",
        roles: ["admin"],
      },
      {
        label: "Auditoría",
        href: "/catalogos/auditoria",
        icon: "history",
        roles: ["admin", "gerente"],
      },
    ],
  },
  {
    label: "Simulador GPS",
    href: "/gps-sim",
    icon: "satellite_alt",
    roles: ["admin", "operador_interno"],
  },
];

export function isNavActive(
  currentPath: string,
  href: string,
  extraActivePrefixes?: string[],
): boolean {
  if (href === "/") return currentPath === "/";
  if (currentPath === href || currentPath.startsWith(`${href}/`)) return true;
  if (extraActivePrefixes) {
    return extraActivePrefixes.some(
      (prefix) => currentPath === prefix || currentPath.startsWith(`${prefix}/`),
    );
  }
  return false;
}

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

const SEGMENT_LABELS: Record<string, string> = {
  tablero: "Tablero Operativo",
  solicitudes: "Solicitudes",
  envios: "Envíos",
  viajes: "Viajes",
  almacen: "Almacén",
  catalogos: "Catálogos",
  clientes: "Clientes",
  camiones: "Camiones",
  conductores: "Conductores",
  rutas: "Rutas y Geocercas",
  geocercas: "Geocercas",
  usuarios: "Usuarios y Roles",
  auditoria: "Auditoría",
  cliente: "Portal Cliente",
  "gps-sim": "Simulador GPS",
};

export function buildBreadcrumbs(
  pathname: string,
  currentLabel?: string,
): BreadcrumbItem[] {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const segments = clean.split("/").filter(Boolean);

  if (segments.length === 0 || (segments.length === 1 && segments[0] === "tablero")) {
    return [
      { label: "Inicio", href: "/tablero" },
      { label: currentLabel || "Tablero Operativo" },
    ];
  }

  const items: BreadcrumbItem[] = [{ label: "Inicio", href: "/tablero" }];
  let acc = "";

  segments.forEach((seg, index) => {
    acc += `/${seg}`;
    const isLast = index === segments.length - 1;
    const defaultLabel =
      SEGMENT_LABELS[seg] ??
      decodeURIComponent(seg).replace(/-/g, " ");

    items.push({
      label: isLast && currentLabel ? currentLabel : defaultLabel,
      href: isLast ? undefined : acc,
    });
  });

  return items;
}
