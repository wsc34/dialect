# Theming Dialect

Every visual value in Dialect's output comes from a CSS custom property whose name starts with `--dl-` (FR-90). There is no JavaScript theming API: change a token in your own stylesheet and everything built from it follows. This page lists every token. A test (`packages/core/test/styles.test.ts`) checks that the list matches `packages/core/styles/tokens.css`.

## Overriding a token

Load your stylesheet after Dialect's, and set tokens on `:root`, or on any element that contains Dialect output:

```css
:root {
  --dl-accent: #0b6e4f;           /* links, clickable tree items, focus */
  --dl-font-prose: Georgia, serif;
}
```

Colours are set per scheme. To change a colour in both schemes, set it for light on `:root` and for dark in the two places where dark applies. Dark is for screens only (print always uses the light values, D-080), so keep the `screen` in both:

```css
:root { --dl-accent: #0b6e4f; }
@media screen {
  .dl-theme-dark { --dl-accent: #6fd3ad; }
}
@media screen and (prefers-color-scheme: dark) {
  :root:not(.dl-theme-light) { --dl-accent: #6fd3ad; }
}
```

Check the contrast of any colour you change: text needs 4.5:1 against `--dl-paper` and `--dl-surface`, and graphics and controls need 3:1 (NFR-05). `pnpm contrast` checks the default tokens.

## Light and dark (FR-91, FR-05)

The output follows the reader's system setting (`prefers-color-scheme`). A document can force one scheme with front matter:

```yaml
---
theme: dark     # or: light
---
```

The compiled HTML is then wrapped in `<div class="dl-theme dl-theme-dark">`, which paints its own background, so a dark document stays readable inside a light page and the other way round. Cards opened from it take the same theme. On paper every document prints in the light scheme. A page can also force a scheme for everything by putting `dl-theme-light` or `dl-theme-dark` on its root element. Other values of `theme:` are reserved for future presets and give an info diagnostic (DL0105).

## Diagram styles (D-120)

Diagrams and tree charts come in two drawing styles. **Classic** (the default) draws outlined boxes on the page's paper. **Blueprint** draws white lines on a deep-blue sheet with a faint grid, with dashed containers and amber buses and tokens. Choose it per document in front matter:

```yaml
---
diagram-style: blueprint     # or: classic
---
```

or for every document in a build with `dialect build … --diagram-style blueprint` (the `diagramStyle` option of the core and both adapters). A document's own `diagram-style:` wins. The compiled HTML is then wrapped in `<div class="dl-style-blueprint">` (with a forced theme, one wrapper carries both), and cards opened from it draw their diagrams the same way. Blueprint sets the colour tokens on the drawings only, the same in light and dark, plus `--dl-bp-grid` for the grid lines; every pairing passes the contrast check. It is for screens: in print, and in forced-colours mode, diagrams are drawn in the classic style. Another value gives an info diagnostic (DL0110) and the classic style.

## Fonts (FR-87)

`dialect.css` loads three self-hosted, OFL-licensed faces from `fonts/` beside it: Source Serif 4 for prose, Atkinson Hyperlegible Next for the interface and labels, and Atkinson Hyperlegible Mono for values. `dialect-system-fonts.css` is the same stylesheet without them: it loads no font file and starts each stack at its system fallback. To use your own faces, override the three `--dl-font-*` tokens.

## Token reference

### Colour

Each colour has a light and a dark value; the light value is shown.

| Token | Light | Use |
|-------|-------|-----|
| `--dl-paper` | `#fbfaf7` | Page background |
| `--dl-surface` | `#ffffff` | Cards, diagram elements |
| `--dl-surface-sunk` | `#f1efe8` | Containers, table headers, code |
| `--dl-ink` | `#1d222c` | Body text |
| `--dl-ink-muted` | `#565d6b` | Secondary text, captions, chevrons |
| `--dl-line` | `#dcd8cd` | Decorative hairlines (never the only cue) |
| `--dl-stroke` | `#4a5263` | Element outlines and wires |
| `--dl-accent` | `#1c5aa6` | Links, clickable tree items, focus ring |
| `--dl-accent-soft` | `#e3ecf7` | Hover and selected backgrounds |
| `--dl-on-accent` | `#ffffff` | Text on `--dl-accent` |
| `--dl-bus` | `#9c4219` | Bus rails, taps and labels |
| `--dl-token` | `#1d222c` | Moving value pills |
| `--dl-on-token` | `#ffffff` | Text on `--dl-token` |
| `--dl-highlight` | `#b86e00` | Arrival and highlight ring |
| `--dl-highlight-soft` | `#fbedd3` | Arrival and highlight fill |
| `--dl-danger` | `#b3261e` | Development diagnostics panel |
| `--dl-shadow` | shadow list | Card elevation |
| `--dl-scrim` | translucent ink | Backdrop behind an open card |
| `--dl-scroll-shade` | translucent ink | Shade at the edge of a table that scrolls sideways |
| `--dl-bp-grid` | translucent white | Grid lines on a blueprint drawing (D-120) |

### Type

| Token | Default | Use |
|-------|---------|-----|
| `--dl-font-prose` | Dialect Serif, then system serifs | Page text, card bodies |
| `--dl-font-ui` | Dialect Sans, then `system-ui` | Tree, card titles, labels, controls |
| `--dl-font-mono` | Dialect Mono, then `ui-monospace` | Values, code |
| `--dl-text-xs` | 13 px | Diagram labels, badges |
| `--dl-text-sm` | 14 px | Tree, captions, controls |
| `--dl-text-base` | 17 px | Prose |
| `--dl-text-lg` | 20 px | Card title on phones |
| `--dl-text-xl` | 24 px | Card title |
| `--dl-text-2xl` | 30 px | Page headings |
| `--dl-leading-prose` | 1.6 | Prose line height |
| `--dl-leading-ui` | 1.35 | Interface line height |
| `--dl-measure` | 72ch | Longest prose line (D-022) |
| `--dl-weight-regular` | 400 | Regular text |
| `--dl-weight-strong` | 600 | Bold text and headings |

### Space and shape

| Token | Default | Use |
|-------|---------|-----|
| `--dl-space-1` | 4 px | Spacing scale (a 4 px grid) |
| `--dl-space-2` | 8 px | |
| `--dl-space-3` | 12 px | |
| `--dl-space-4` | 16 px | |
| `--dl-space-6` | 24 px | |
| `--dl-space-8` | 32 px | |
| `--dl-space-12` | 48 px | |
| `--dl-radius-sm` | 4 px | Tree rows, small controls |
| `--dl-radius-md` | 8 px | Buttons, themed documents |
| `--dl-radius-lg` | 14 px | Cards |
| `--dl-radius-pill` | 999 px | Value pills |

### Diagrams

In SVG user units.

| Token | Default | Use |
|-------|---------|-----|
| `--dl-stroke-element` | 1.5 | Element outlines |
| `--dl-stroke-wire` | 1.5 | Wires |
| `--dl-stroke-bus` | 4 | Bus rails |
| `--dl-stroke-tap` | 2 | Bus taps |
| `--dl-halo` | 6 | Background stroke behind crossings |
| `--dl-junction-r` | 3.5 | Junction dot radius |
| `--dl-arrow-size` | 8 | Arrowheads, the same on every stroke |

### Motion

All durations except `--dl-dur-flash` become 0 under `prefers-reduced-motion: reduce`.

| Token | Default | Use |
|-------|---------|-----|
| `--dl-dur-fast` | 120 ms | Hover, focus |
| `--dl-dur-base` | 200 ms | Tree expand, small transitions |
| `--dl-dur-card` | 260 ms | Card opening and closing |
| `--dl-dur-flash` | 300 ms | Arrival highlight (D-027) |
| `--dl-ease-out` | `cubic-bezier(0.2, 0.7, 0.2, 1)` | Entering motion |
| `--dl-ease-in-out` | `cubic-bezier(0.45, 0, 0.25, 1)` | Moving between states |

### Targets and focus

| Token | Default | Use |
|-------|---------|-----|
| `--dl-target-min` | 24 px | Smallest pointer target (WCAG 2.5.8) |
| `--dl-target-touch` | 44 px | Smallest target on touch screens (D-021) |
| `--dl-focus-ring` | 2 px paper, 2 px accent | Focus indicator (a `box-shadow` list). It is built from `--dl-paper` and `--dl-accent` where each scheme is declared, so it follows the light and dark schemes and a forced theme. If you change those two colours on an element other than `:root`, set `--dl-focus-ring` there too. |

### Set by the runtime

These two are not for authors: the runtime sets them on the open card. `--dl-drag` is the bottom sheet's swipe offset, and `--dl-from` is the transform the card shrinks towards as it closes.
