# Guía de diseño de LogiCorp Frontend

Este documento fija las reglas de diseño, tokens CSS y componentes reutilizables de la interfaz de LogiCorp sobre **BeerCSS v5** (Material Design 3, modo claro). Toda vista o componente nuevo debe usar las variables definidas en [src/styles/theme.css](src/styles/theme.css) y los primitivos de BeerCSS sin valores de espaciado, radio o color hardcodeados.

## Principios de superficie

- Superficies planas sin sombras: usar `no-elevate border` en tarjetas, modales, menús y drawers.
- Fondo de aplicación: `--background` (`#f6faf6`).
- Contenedor principal (tarjetas, tablas, barra de filtros): `surface-container-lowest` (`#ffffff`).
- Subcontenedor (cajas de resumen, paneles secundarios, pie de modales y drawers): `surface-container-low` (`#f0f5f0`).
- Navegación lateral (sidebar operativo y portal cliente): `surface-container-low` con borde derecho `--outline-variant`.

## Tipografía

| Uso | Familia | Fuente cargada en `BaseLayout.astro` |
|---|---|---|
| Interfaz completa (`--font`) | `Atkinson Hyperlegible Next Variable`, `Atkinson Hyperlegible Next`, sans-serif | `@fontsource-variable/atkinson-hyperlegible-next` |
| Contratos, facturas y PDFs (`.lc-contract-sheet`, `.lc-invoice-sheet`) | `Atkinson Hyperlegible`, sans-serif | `@fontsource/atkinson-hyperlegible` (400, 700, italic) |

## Escala de espaciado y paddings por nivel

Todos los valores viven como custom properties en `:root, body.light` dentro de [src/styles/theme.css](src/styles/theme.css).

### Escala base

| Token | Valor | Uso |
|---|---|---|
| `--lc-space-1` | `0.25rem` (4px) | Separación mínima entre título y subtítulo o etiqueta auxiliar |
| `--lc-space-2` | `0.5rem` (8px) | Elementos en línea: icono + texto, toggles, botones de acción |
| `--lc-space-3` | `0.75rem` (12px) | Grids de formulario, filtros en toolbar, pilas internas (`.lc-stack-sm`) |
| `--lc-space-4` | `1rem` (16px) | Separación entre secciones o tarjetas (`.lc-stack`, `.lc-form-stack`) |
| `--lc-space-5` | `1.25rem` (20px) | Cuerpo de modales y espacio vertical en drawers |
| `--lc-space-6` | `1.5rem` (24px) | Márgenes exteriores del lienzo de página y laterales de drawers |

### Paddings por nivel jerárquico

| Nivel | Elemento | Token / clase BeerCSS | Valor |
|---|---|---|---|
| Nivel 0 | Lienzo principal de página (`main > div`) | `--lc-pad-page` / `.large-padding` | `1.5rem` (24px) |
| Nivel 1 | Contenedor principal (`<article>` de tabla, formulario o bloque) | `--lc-pad-card` / `.padding` | `1rem` (16px) |
| Nivel 2 | Subcontenedor (tarjetas internas, `AlertBanner`, resúmenes, cards de nodo) | `--lc-pad-subcard` / `.small-padding` | `0.75rem` (12px) |
| Nivel 2b | Celdas de tabla (`table.lc-table`) | `--lc-pad-table-th`, `--lc-pad-table-td` | `th`: `0.75rem 1rem`; `td`: `0.875rem 1rem` |
| Nivel 2c | Modales (`Modal`) | `--lc-pad-modal-header`, `--lc-pad-modal-body`, `--lc-pad-modal-footer` | Header `0.95rem 1.25rem`; Body `1.25rem`; Footer `0.875rem 1.25rem` |
| Nivel 2d | Drawers laterales (`RightDrawer`) | `--lc-pad-drawer-header`, `--lc-pad-drawer-body`, `--lc-pad-drawer-footer` | Header/Body `1.25rem 1.5rem`; Footer `1rem 1.5rem` |

## Radios de borde (border-radius)

| Nivel | Token | Valor | Elementos |
|---|---|---|---|
| Recto | `--lc-radius-none` | `0` | Hojas legales/imprimibles (`.lc-contract-sheet`, `.lc-invoice-sheet`), drawers laterales |
| Micro | `--lc-radius-xs` | `0.25rem` (4px) | Atribución de mapa, detalles mínimos |
| Subcontrol | `--lc-radius-sm` | `0.375rem` (6px) | Ítems de `<menu>`, enlaces de breadcrumbs, subenlaces del sidebar |
| Estándar | `--lc-radius-md` | `0.5rem` (8px) | Tarjetas, subtarjetas, inputs, botones (`.small-round`), modales, `AlertBanner`, toasts |
| Píldora | `--lc-radius-pill` | `9999px` | Badges de estado (`.badge.none`), barras de progreso, toggles (`.switch`), pines de mapa |

## Tamaño de iconos

Usar Material Symbols Outlined (`<i>nombre</i>`) con los siguientes niveles:

| Token | Valor | Uso |
|---|---|---|
| `--lc-icon-xs` | `1rem` (16px) | Separadores de breadcrumbs, iconos dentro de badges compactos |
| `--lc-icon-sm` | `1.125rem` (18px) | `AlertBanner`, botones pequeños (`.small`), subenlaces de menú |
| `--lc-icon-md` | `1.25rem` (20px) | Enlaces principales del sidebar, botones estándar, prefijos/sufijos de `.field` |
| `--lc-icon-lg` | `1.5rem` (24px) | Estados vacíos (`EmptyState`), encabezados de sección o modales |

## Clases de layout reutilizables

Definidas en [src/styles/theme.css](src/styles/theme.css) para evitar que los márgenes globales de BeerCSS (`* + article`, `* + .row`, `* + .grid`) generen separaciones desiguales:

- `.lc-stack`: columna flex con `gap: var(--lc-space-4)` y `margin-block: 0` en hijos directos. Usar para la estructura principal de cada página.
- `.lc-stack-sm`: columna flex con `gap: var(--lc-space-3)` para bloques secundarios dentro de tarjetas.
- `.lc-form-stack`: columna flex para formularios con `gap: var(--lc-space-4)` y reseteo de márgenes verticales.
- `.lc-switch-row`: fila flex alineada a la izquierda (`justify-content: flex-start; align-items: center; gap: var(--lc-space-2)`) para toggles. Nunca usar `.middle-align` en filas de toggles porque BeerCSS centra horizontalmente.
- `.lc-inline`: fila flex centrada verticalmente con `gap: var(--lc-space-2)`.
- `.lc-between`: fila flex con `justify-content: space-between`, `flex-wrap: wrap` y `gap: var(--lc-space-3)`.
- `table.lc-table`: tabla de ancho completo con `vertical-align: middle` forzado en todos los `th` y `td`, sin márgenes residuales en botones o badges.

## Reglas de primitivos BeerCSS v5

- **Toggles (`.switch`)**: `<label class="switch">` debe contener solo el `<input type="checkbox">` y un único `<span />` vacío. El texto va fuera en un `<label for="...">` hermano dentro de `.lc-switch-row`.
- **Selects**: todo `<div class="field ...">` con `<i>arrow_drop_down</i>` debe incluir la clase `.suffix`.
- **Barras de progreso**: usar `<progress class="small" value={n} max={100} />`. Nunca usar `.max` para barras lineales (en BeerCSS `.max` convierte `<progress>` en relleno absoluto del contenedor).
- **Badges de estado**: usar `<StatusChip>` (`span.badge.none.small-round`). No usar estilos inline con colores hex.
- **Notificaciones toast**: llamar `notify(mensaje, tono, duracionMs)` desde `@stores/index`. Delega apilado, cola y cierre en `toastify-js` y el aspecto visual en `.snackbar` de BeerCSS.

## Catálogo de componentes UI (`src/components/ui/`)

| Componente | Responsabilidad |
|---|---|
| `AlertBanner.tsx` | Callouts y avisos contextuales (`error`, `primary`, `warning`, `info`, `neutral`) |
| `StatusChip.tsx` | Etiquetas no interactivas de estado con mapeo centralizado en `src/lib/status.ts` |
| `FilterToolbar.tsx` | Chips de filtro nativos (`button.chip`), buscador y controles extra alineados |
| `KpiStrip.tsx` | Tira de métricas resumen de 2 a 4 columnas |
| `EntityHeaderCard.tsx` | Cabecera uniforme de vistas de detalle con acciones a la derecha |
| `EmptyState.tsx` | Estado vacío estándar o compacto para tablas y paneles |
| `NotFoundCard.astro` | Tarjeta 404 uniforme en páginas `[id].astro` |
| `Modal.tsx` | Diálogo modal plano con portal a `#lc-portal-root` |
| `ConfirmModal.tsx` | Confirmación binaria sobre `Modal` |
| `ReasonModal.tsx` | Confirmación con motivo obligatorio sobre `Modal` |
| `PrintPreviewModal.tsx` | Vista previa e impresión PDF de contratos y facturas |
| `RightDrawer.tsx` | Panel lateral derecho (`dialog.right.lc-drawer`) para creación rápida |
| `ClientSelector.tsx` | Selector buscable de clientes con estado comercial |
| `RouteSelector.tsx` | Selector bidireccional Origen/Destino con vista previa del mapa de ruta y nodos |
| `TimelineList.tsx` | Lista cronológica de hitos de seguimiento |
| `PdfDropzone.tsx` | Carga de archivos PDF/imagen por arrastrar y soltar |
