---
name: beercss
description: >-
  Build Material Design 3 user interfaces with BeerCSS (v5.x) using semantic HTML
  elements, helper classes, CSS theme variables, and the `ui()` / `data-ui` API.
  Use this skill whenever creating, styling, refactoring, or debugging UI
  components, layouts, forms, dialogs, tables, navigation, or themes with BeerCSS.
---

# BeerCSS (Material Design 3)

BeerCSS is a lightweight Material Design 3 CSS framework built on three core concepts ("Reinheitsgebot"):

1. **Settings** — Document-level theme mode (`light` / `dark`) and CSS custom properties (`--primary`, `--surface`, `--size`, `--font`, etc.).
2. **Elements** — Semantic HTML tags (`<button>`, `<article>`, `<dialog>`, `<nav>`, `<main>`, `<table>`, `<i>`, `<progress>`, etc.) or single element classes (`.field`, `.grid`, `.list`, `.tabs`, `.chip`, `.badge`, `.snackbar`, `.tooltip`, `.overlay`, `.page`, `.shape`).
3. **Helpers** — Composable modifier classes for size, shape, color, spacing, alignment, elevation, and responsiveness.

## Setup

### CDN (Default)
```html
<link href="https://cdn.jsdelivr.net/npm/beercss@5.0.3/dist/cdn/beer.min.css" rel="stylesheet" />
<script type="module" src="https://cdn.jsdelivr.net/npm/beercss@5.0.3/dist/cdn/beer.min.js"></script>
<script type="module" src="https://cdn.jsdelivr.net/npm/material-dynamic-colors@1.1.4/dist/cdn/material-dynamic-colors.min.js"></script>
```

### Package Manager (npm / bun)
```bash
npm i beercss material-dynamic-colors
```
```js
import "beercss";
import "material-dynamic-colors";
```

- **Scoped mode** (inside `<div class="beer">`): `import "beercss/scoped";` or `beer.scoped.min.css`.
- **Custom element mode** (inside `<beer-css>`): `import "beercss/custom-element";` or `beer.custom-element.min.js`.
- **Vite / Astro note**: Set `build.assetsInlineLimit: 0` in Vite config to avoid bloating CSS bundles with inlined fonts/assets.
- **JS requirement**: `beer.min.js` is optional except for `slider` value updates, auto-resizing `textarea`, `data-ui` triggers, and `ui()` calls. `material-dynamic-colors` is only required for `ui("theme", ...)`.

## Strict Rules (DO / DON'T)

### DO
- Apply **1 theme setting per document**: `<body class="light">` or `<body class="dark">` (omit to follow OS color scheme).
- Combine **1 element with N helpers**: `<article class="round border padding">`, `<button class="circle extra primary">`.
- Use **1 `<main>` element per document** (e.g., `<main class="responsive">`).
- Prefer built-in **Helpers** before writing custom CSS.
- When custom CSS is unavoidable, write direct-child or compound selectors:
  `.element.helper { ... }`, `.element > .element { ... }`, `.element > .helper { ... }`.
- For RTL layouts, set `dir="rtl"` on `<body>` (or any container).

### DON'T
- Never combine **multiple elements on one tag**: avoid `<div class="card grid">` or `<nav class="tabs">`.
- Never invent BEM-like sub-element classes (`.card-header`, `.card-body`, `.card-footer`); compose semantic tags (`<header>`, `<nav>`, `<article>`, `<footer>`) directly.
- Never place multiple `<main>` tags in one document.
- Never nest block elements inside inline elements (e.g., `<div>` inside `<span>`).
- Avoid deep descendant CSS selectors (`.element .element`, `.element .helper`).

## Quick Reference

### Core Semantic Elements
- **Page chrome**: `<header class="fixed">`, `<footer class="fixed">`, `<main class="responsive">`, `<nav class="left|right|top|bottom">`, `<aside>`
- **Containers & cards**: `<article>` (card), `<details><summary>` (expansion), `<div class="grid">` + `<div class="s12 m6 l4">` (12-column grid), `<div class="row">`, `<div class="page">`, `<hr>` / `<div class="divider">`
- **Actions & nav**: `<button>`, `<a class="button">`, `<div class="tabs">`, `<a class="chip">`, `<menu>`
- **Forms**: `<div class="field label border|fill|round">` wrapping `<input>`, `<textarea>`, or `<select>`; `<label class="checkbox|radio|switch|slider">`
- **Feedback & overlays**: `<dialog>`, `<div class="overlay">`, `<div class="snackbar">`, `<div class="tooltip">`, `<progress>`, `<span class="badge">`
- **Data & media**: `<ul class="list">`, `<table class="stripes|border">`, `<i>` (Material Symbols icon), `<img>`, `<video>`, `<div class="shape">`

### Most Used Helpers
- **Sizes**: `tiny`, `small`, `medium`, `large`, `extra`, `max`, `responsive`, `auto-width`, `small-width`, `medium-width`, `large-width`, `auto-height`, `small-height`, `medium-height`, `large-height`
- **Responsive visibility**: `s` (mobile), `m` (tablet), `l` (desktop)
- **Spacing**: `space`, `no-space`, `tiny-space`, `small-space`, `medium-space`, `large-space`, `extra-space`; `padding`, `no-padding`, `tiny-padding`, `small-padding`, `medium-padding`, `large-padding`; `margin`, `no-margin`, `auto-margin`, `tiny-margin`, `small-margin`, `medium-margin`, `large-margin` (plus `left-|right-|top-|bottom-|horizontal-|vertical-` prefixes)
- **Alignment**: `left-align`, `right-align`, `center-align`, `top-align`, `bottom-align`, `middle-align`
- **Shape & border**: `border`, `no-border`, `round`, `no-round`, `small-round`, `medium-round`, `large-round`, `left-round`, `right-round`, `top-round`, `bottom-round`, `circle`, `square`, `fill`, `extend`
- **Elevation & effects**: `elevate`, `no-elevate`, `small-elevate`, `medium-elevate`, `large-elevate`, `blur`, `wave`, `no-wave`, `ripple`, `scroll`, `no-scroll`
- **Theme colors**: `primary`, `secondary`, `tertiary`, `error`, `primary-container`, `secondary-container`, `tertiary-container`, `error-container`, `background`, `surface`, `surface-variant`, `inverse-surface`, `inverse-primary`, `transparent` (plus `-text` and `-border` variants, and Material palette colors `red1`–`red10`, `blue1`–`blue10`, etc.)
- **State**: `active`

### JavaScript API & Declarative Triggers
- **Declarative (`data-ui`)**: Toggle `.active` on target selector on click:
  ```html
  <button data-ui="#my-dialog">Open</button>
  <dialog id="my-dialog">...</dialog>
  ```
- **Programmatic (`ui()`)**:
  ```js
  ui("#my-dialog");            // Toggle active on dialog, menu, overlay, page, or snackbar
  ui("mode");                  // Get current mode ("light" | "dark")
  ui("mode", "dark");          // Set "light" | "dark" | "auto"
  await ui("theme");           // Get current dynamic theme tokens
  await ui("theme", "#006493"); // Generate & apply M3 theme from hex color, image path/URL/file/blob
  ```

### HTMX Integration Note
When dynamically swapping BeerCSS HTML fragments with HTMX, call `ui()` (with no arguments) after swaps if new `slider` or auto-resizing `textarea` elements are inserted, or use `data-ui` / toggling `.active` directly.

## Detailed References

Load only the reference file(s) needed for the current task:

| Topic | Reference File | Covers |
| :--- | :--- | :--- |
| Setup, theming & helpers | [settings-and-helpers.md](./references/settings-and-helpers.md) | Principles, CDN/npm/scoped/custom-element setup, CSS theme variables, fonts, all helper classes, full element/helper summary |
| Layout & navigation | [layout-and-navigation.md](./references/layout-and-navigation.md) | Main layout, Container, 12-col Grid, absolute/fixed Layout, Navigation bars/rails/drawers, Pages, Tabs, Dividers |
| Forms & inputs | [forms-and-inputs.md](./references/forms-and-inputs.md) | Button, Input, Textarea, Select, Checkbox, Radio, Switch, Slider, Chip |
| Overlays, feedback & JS | [overlays-and-feedback.md](./references/overlays-and-feedback.md) | Dialog, Menu, Overlay, Snackbar, Tooltip, Progress, Badge, `ui()` & `data-ui` JS API |
| Content, media & data | [content-and-data.md](./references/content-and-data.md) | Card, List, Table, Expansion (`<details>`), Icon, Media (`<img>`/`<video>`), M3 Shapes, Typography |
