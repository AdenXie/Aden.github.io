---
version: alpha
name: "Aden's Space — Aden UI"
description: "Dark-space ground paired with signal-yellow and cyan telemetry accents, unified rounded-rectangle geometry, Miuix-inspired native controls, and spring-physics motion."
colors:
  surface: "#070a0f"
  surface-container-low: "#101821"
  surface-container-high: "#151f2b"
  on-surface: "#e8edf2"
  on-surface-variant: "#c7d0da"
  muted: "#8e99a8"
  primary: "#f2e94e"
  on-primary: "#070a0f"
  secondary: "#18d5e8"
  on-secondary: "#070a0f"
  error: "#ff3b5c"
  light-surface: "#f3f2e8"
  light-on-surface: "#111821"
  light-primary: "#756800"
  light-secondary: "#0c6672"
  outline: "#4d5764"
  outline-variant: "#2b3542"
typography:
  display-lg:
    fontFamily: "Chillax-Variable, MiSans VF, system-ui, sans-serif"
    fontSize: 48px
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: -0.035em
  headline-lg:
    fontFamily: "Chillax-Variable, MiSans VF, system-ui, sans-serif"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.025em
  headline-md:
    fontFamily: "MiSans VF, system-ui, sans-serif"
    fontSize: 24px
    fontWeight: 520
    lineHeight: 1.35
    letterSpacing: -0.02em
  body-lg:
    fontFamily: "MiSans VF, system-ui, sans-serif"
    fontSize: 18px
    fontWeight: 330
    lineHeight: 1.8
  body-md:
    fontFamily: "MiSans VF, system-ui, sans-serif"
    fontSize: 15px
    fontWeight: 380
    lineHeight: 1.65
  label-sm:
    fontFamily: "MiSans VF, system-ui, sans-serif"
    fontSize: 13px
    fontWeight: 540
    lineHeight: 1.25
    letterSpacing: 0.04em
rounded:
  sm: 6px
  md: 18px
  lg: 18px
  xl: 18px
  card: 18px
spacing:
  unit: 8px
  card-gap: 16px
  container-padding: 24px
  section-margin: 40px
components:
  button-secondary:
    backgroundColor: "color-mix(in srgb, #ffffff 5%, {colors.surface})"
    textColor: "{colors.on-surface}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.md}"
    height: 44px
    padding: "0 14px"
  button-secondary-hover:
    backgroundColor: "color-mix(in srgb, #ffffff 14%, {colors.surface})"
    textColor: "{colors.primary}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.md}"
    height: 44px
    padding: "0 16px"
  button-primary-hover:
    backgroundColor: "#f5ef76"
    textColor: "{colors.on-primary}"
  segmented-track:
    backgroundColor: "color-mix(in srgb, #ffffff 5%, {colors.surface})"
    rounded: "{rounded.lg}"
    padding: 4px
  segmented-thumb:
    backgroundColor: "color-mix(in srgb, #ffffff 20%, {colors.surface})"
    textColor: "{colors.primary}"
    rounded: 14px
  dock:
    backgroundColor: "#1b1e25"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.card}"
    padding: 4px
  popover:
    backgroundColor: "#1b1e25"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.card}"
    padding: 12px
  surface-card:
    backgroundColor: "{colors.surface-container-low}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.card}"
    padding: "{spacing.container-padding}"
  metric-label:
    backgroundColor: "{colors.surface-container-low}"
    textColor: "{colors.muted}"
    typography: "{typography.label-sm}"
  accent-link-dark:
    backgroundColor: "{colors.surface-container-low}"
    textColor: "{colors.secondary}"
    typography: "{typography.label-sm}"
  light-button-secondary:
    backgroundColor: "{colors.light-surface}"
    textColor: "{colors.light-on-surface}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.md}"
  light-button-primary-text:
    backgroundColor: "{colors.light-surface}"
    textColor: "{colors.light-primary}"
    typography: "{typography.label-sm}"
  light-accent-link:
    backgroundColor: "{colors.light-surface}"
    textColor: "{colors.light-secondary}"
    typography: "{typography.label-sm}"
---

## Brand & Style

Aden's Space pairs an animated night sky with quiet, opaque controls. Use yellow for the primary action and current destination, cyan for reading progress and focus.

## Colors

- **Dark Ground & Panels**: Deep space canvas `#070a0f`, card panel `#101821`, raised surface `#151f2b`, primary ink `#e8edf2`, secondary ink `#c7d0da`, muted telemetry `#8e99a8`.
- **Daylight Palette**: Warm paper canvas `#f3f2e8`, deep ink `#111821`, darkened gold `#756800`, and deep teal `#0c6672` to keep contrast accessible in bright environments.
- **Accents**: Signal yellow `#f2e94e` (with dark `#070a0f` ink on solid primary fills), telemetry cyan `#18d5e8`, and alert crimson `#ff3b5c`.

## Typography

- **Display**: `Chillax-Variable` for the hero title, logo wordmark, and section display headings.
- **Interface & Reading**: `MiSans VF` (body weight `330`, UI labels `500–560`, tabular numerals for dates, telemetry readouts, and counters).
- Use dark ink on solid yellow, including the icon. Keep control labels free of shadows.

## Layout & Spacing

- **Rhythm**: An 8px spatial unit governs gaps (`16px` card grid gap, `24px` container padding, `40px` section cadence).
- **Reading Comfort**: Article prose columns cap cleanly (`820px` container) and dock clearances (`--aden-dock-item` + safe-area insets) keep footers unobstructed.

## Elevation & Depth

Use a subdued field inside a solid surface. Reserve the shared shadow for floating groups, menus and dialogs. Keep photographic backgrounds separate from the controls.

## Shapes

- Standard controls use `--aden-control-radius` (18px) across hero buttons, cards, navigation and Dock. Inset controls use the outer radius minus the inset (14px at 4px).

## Components

Weather and exchange summaries use matte panels. Keep the sky mask transparent at its lower edge and reserve Dock clearance inside the footer. The page scrollbar floats above the content while scrolling, hovering or dragging. Preserve native scrolling in forced colors.

### Native controls

Use a button for a command and a link for a destination. Set `data-mi` to `primary`, `secondary` or `icon` and localize icon labels. Shared tokens and primitives live in `lib/styles/mi-ui.css`. `lib/styles/interactions.css` covers theme markup and lazy-loaded controls. Use `lib/ui-controls.js` for segmented pickers and keyboard feedback. It ships with the existing site runtime.

Use a 4px inset with an 18px outside curve and a 14px inside curve. Press in 85ms and release in 320ms. Moving selectors use the shared spring with 0.32s response and 0.8 damping. Preserve native focus, disabled states, touch targets and reduced motion. Keep heatmap cells, slider thumbs and map data at their functional shapes.

#### Reusable CSS tokens (`lib/styles/mi-ui.css`)

| Token | Dark value | Light value | Usage |
| --- | --- | --- | --- |
| `--mi-radius` / `--mi-inset` / `--mi-inner` | `18px` / `4px` / `14px` | Same | Outer panel & control radius (`corner-shape: superellipse(1.42)`), track inset, and nested inner radius. |
| `--mi-panel` | `#1b1e25` | `#fafbfc` | Solid floating dialogs, popovers, trays, and toasts (no `backdrop-filter`). |
| `--mi-field` / `--mi-over` | `#ffffff0f` / `#ffffff18` | `#181b240d` / `#14192213` | Subdued interactive control fill and hover fill inside a solid surface. |
| `--mi-selected` | `#42464e` | `white` | Elevated active thumb inside `.mi-segments` and secondary hover fill. |
| `--mi-fg` / `--mi-muted` | `#f4f6f9` / `#bdc3ce` | `#171b22` / `#525a67` | Primary and secondary foreground text on Miuix surfaces. |
| `--mi-accent` / `--mi-ink` / `--mi-info` | `#f2e94e` / `#151916` / `#18d5e8` | Same (text accents use `--aden-signal` / `--aden-cyan`) | Primary yellow CTA fill, dark ink on yellow, and telemetry focus/progress accent. |
| `--mi-lift` | `0 5px 12px #0002, 0 16px 42px #0003` | `0 3px 12px #1420390a, 0 14px 34px #14203921` | Elevation shadow for floating trays, dialogs, and popovers. |
| `--mi-press` / `--mi-release` / `--mi-fade` / `--mi-curve` | `85ms` / `320ms` / `160ms` / `cubic-bezier(.22,1.24,.35,1)` | Same | Global press-in, spring release / popover entry, hover fade, and overshoot easing. |

#### Drop-in primitives for new pages

| Pattern | Markup | Notes |
| --- | --- | --- |
| Primary / secondary / icon button | `<button type="button" data-mi="primary\|secondary\|icon">` (or `<a href="..." data-mi="...">`) | Automatically gets `44px` hit target, `--mi-radius` squircle, `--aden-cyan` focus ring, and global press rebound (`85ms` in / `320ms` out). Do not add per-button `:active` scaling or `backdrop-filter`. |
| Floating tray / menu | `<div class="mi-tray">...</div>` | Solid `--mi-panel` container with `--mi-lift` shadow and `4px` inset; child interactive controls automatically take `--mi-inner` (`14px`). |
| Segmented control (zero-JS) | `<div class="mi-segments" role="group" aria-label="..."><button type="button" aria-pressed="true">...</button><button type="button" aria-pressed="false">...</button></div>` (or `[data-mi-segments]` / `<a aria-current="page">`) | `lib/ui-controls.js` automatically detects every `.mi-segments` / `[data-mi-segments]` (including multiple or async tracks on one page), injects `<i class="mi-thumb" aria-hidden="true">`, and animates spring movement on hover, focus, click, resize, and `aria-*` updates. |
| Functional data controls | Heatmaps, map/globe pins, range sliders | Keep functional shapes (e.g. `28%` cells, circular thumbs, `2px` pins) and avoid applying button press scaling or decorative hover fills. |

### Reading and navigation

Reserve space for the complete quote during typing. Show the full quote under reduced motion. Place the first action under the title and use a separate social group. Weather and exchange summaries open in place, with stale pricing identified before expansion. During long reads the desktop AI field compacts to a launcher. On phones a single button restores the toolbar. Keep the full toolbar available during editing, active answers and menus.

Run `node tools/verify-controls.cjs` after `npm run build:site`. Add `--sky` for the WebGL path. The fixtures are local and the screenshots go to `.perf/`.

### Active states

- **Primary Signal Buttons**: High-emphasis actions (`button-primary`) such as the active page indicator, Ask AI send action, and 404 return action use solid signal yellow (`#f2e94e`) with `#070a0f` ink.
- The desktop navigation indicator, language switch, daily views, FX ranges and world time views share spring motion and their native link or button semantics.

### Page transitions

The navigation order determines horizontal direction. Articles enter from below and returning lists settle from above. The home sky settles toward its natural scale without lateral travel. Keep the header and visible dock stationary. The outgoing viewport fades over 190 ms while the incoming viewport settles over the shared 320 ms release duration. Both motions start together. Use only transform and opacity, respect reduced motion and leave language switches on their own persistent sky path.

## Do's and Don'ts

- Do maintain `44px` minimum interactive touch heights (or invisible pseudo-element hit area expansion on compact header pills).
- Do respect `@media (prefers-reduced-motion: reduce)` per component without applying a global `0.01ms` wildcard transition reset.
- Do provide `@media (prefers-reduced-transparency: reduce)` solid fallbacks wherever `backdrop-filter` is used.
- Don't mix pill (`999px`) button silhouettes with the shared rounded-rectangle geometry.
- Don't animate non-compositor blur filters on small interactive controls; keep enter/exit transitions on `transform` and `opacity`.
