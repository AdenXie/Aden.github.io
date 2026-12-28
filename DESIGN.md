---
version: alpha
name: "Aden's Space — Atmospheric Space Glass"
description: "Dark-space ground paired with signal-yellow and cyan telemetry accents, unified rounded-rectangle geometry, Atmospheric Glass interactive controls, and spring-physics motion."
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
  button-glass:
    backgroundColor: "color-mix(in srgb, #ffffff 5%, {colors.surface})"
    textColor: "{colors.on-surface}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.md}"
    height: 44px
    padding: "0 14px"
  button-glass-hover:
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
    padding: 3px
  segmented-thumb:
    backgroundColor: "color-mix(in srgb, #ffffff 20%, {colors.surface})"
    textColor: "{colors.primary}"
    rounded: 14px
  glass-dock:
    backgroundColor: "rgba(16, 22, 32, 0.38)"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.card}"
    padding: 4px
  glass-popover:
    backgroundColor: "rgba(14, 20, 29, 0.76)"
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
  light-button-glass:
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

Aden's Space blends deep-space telemetry with a calm, refractive **Atmospheric Space Glass** interface. Dark-space grounds (`#070a0f`) and tactile dark panels (`#101821`) anchor long-form reading, while frosted crystalline controls float above content with hairline white borders, top-left specular rims, and crisp signal-yellow (`#f2e94e`) and cyan (`#18d5e8`) focal markers.

## Colors

- **Dark Ground & Panels**: Deep space canvas `#070a0f`, card panel `#101821`, raised surface `#151f2b`, primary ink `#e8edf2`, secondary ink `#c7d0da`, muted telemetry `#8e99a8`.
- **Daylight Palette**: Warm paper canvas `#f3f2e8`, deep ink `#111821`, darkened gold `#756800`, and deep teal `#0c6672` to keep contrast accessible in bright environments.
- **Accents**: Signal yellow `#f2e94e` (with dark `#070a0f` ink on solid primary fills), telemetry cyan `#18d5e8`, and alert crimson `#ff3b5c`.

## Typography

- **Display**: `Chillax-Variable` for the hero title, logo wordmark, and section display headings.
- **Interface & Reading**: `MiSans VF` (body weight `330`, UI labels `500–560`, tabular numerals for dates, telemetry readouts, and counters).
- **Legibility on Glass**: Interactive labels on frosted glass increase weight (`520–560`) and apply subtle dark-space drop shadows (`0 1px 2px rgba(0, 0, 0, 0.18)`) against translucent fills.

## Layout & Spacing

- **Rhythm**: An 8px spatial unit governs gaps (`16px` card grid gap, `24px` container padding, `40px` section cadence).
- **Reading Comfort**: Article prose columns cap cleanly (`820px` container) and dock clearances (`--aden-dock-item` + safe-area insets) keep footers unobstructed.

## Elevation & Depth

- **Clear glass** uses a neutral specular highlight over a 5% white fill in dark mode. Standard controls share a 9px blur and 125% saturation. Reserve stronger refraction for controls over textured backgrounds.
- **Floating Dock & Popovers**: The bottom Dock paints its Liquid Glass + SVG displacement surface on `::before` with zero rest `transform` so child popovers establish their own backdrop blur cleanly.
- **Light Mode Adaptation**: Uses high-luminance frosted white layers (`rgba(255, 255, 255, 0.54–0.88)`) framed by bright specular rims and ultra-subtle slate hairlines.

## Shapes

- Standard controls use `--aden-control-radius` (18px) across hero buttons, cards, navigation and Dock. Inset controls use the outer radius minus the inset (14px at 4px).

## Components

Weather and exchange summaries use matte panels. Keep the sky mask transparent at its lower edge and reserve Dock clearance inside the footer. The page scrollbar floats above the content while scrolling, hovering or dragging. Preserve native scrolling in forced colors.

### Reusing clear glass

Use a native button for commands and a link for destinations. The shared rules live in `lib/styles/glass.css` with palette variables in `base.css`. The delegated pointer handler in `source/js/site-runtime.js` also handles controls mounted after a Swup visit. Avoid per-button event listeners for visual effects.

| Control | Markup or shared styles | Motion |
| --- | --- | --- |
| Main action over imagery | `data-glass="primary"` on the link or button | Directional glint and slight tilt. Press in 85ms and return over 310ms. |
| Secondary action over imagery | `data-glass="regular"` | Quieter rim with the same timing. |
| Toolbar and icon | `data-glass="group"` on a shared tray, or `data-glass="icon"` on a standalone icon with a localized accessible name | Illuminate the active icon within a tray. |
| Standard button or chip | Pair `var(--glass-light,none)` with `var(--aden-btn-glass-bg)`, the shared border, shine and radius. | Update the highlight on hover and touch. |
| Segmented control | Use the language, brief, FX and world-time switches as examples. Preserve `aria-pressed` or `aria-current`. | Move one selected thumb within the track. |

The hero, Dock and segmented controls create a displacement map for each lens when its size changes. Its centre remains optically flat. Other surfaces use CSS highlights to keep long lists inexpensive. Keep the pointer effect off fine-grained map and activity data. A reduced-transparency preference uses opaque surfaces. Reduced motion leaves all controls usable without tilt.

### Reading and navigation

Keep the site title stable and present the quote in full. Place the first action under the title and use a separate social group. Weather and exchange summaries open in place, with stale pricing identified before expansion. During long reads the desktop AI field compacts to a launcher. On phones a single button restores the toolbar. Keep the full toolbar available during editing, active answers and menus.

Run `node tools/verify-glass.cjs` after `npm run build:site`. Add `--sky` for the WebGL path. The fixtures are local and the screenshots go to `.perf/`.

### Active states

- **Primary Signal Buttons**: High-emphasis actions (`button-primary`) such as the active page indicator, Ask AI send action, and 404 return action use solid signal yellow (`#f2e94e`) with `#070a0f` ink and a subtle white top-left specular highlight.
- **Segmented Controls**: Desktop nav pill, language switch, daily view switch, FX range selector, and World Time view switch use a recessed Atmospheric Glass track with an elevated frosted thumb driven by spring or `linear()` physics.

## Do's and Don'ts

- Do maintain `44px` minimum interactive touch heights (or invisible pseudo-element hit area expansion on compact header pills).
- Do respect `@media (prefers-reduced-motion: reduce)` per component without applying a global `0.01ms` wildcard transition reset.
- Do provide `@media (prefers-reduced-transparency: reduce)` solid fallbacks wherever `backdrop-filter` is used.
- Don't mix pill (`999px`) button silhouettes with the shared rounded-rectangle geometry.
- Don't animate non-compositor blur filters on small interactive controls; keep enter/exit transitions on `transform` and `opacity`.
