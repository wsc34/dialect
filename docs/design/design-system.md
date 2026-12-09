# Dialect design system

Status: **draft for Gate 3** (WBS 1.2.6). Resolves OQ-3.

Files:

- `packages/core/styles/tokens.css`: every token, light and dark (moved there in WBS 3.1.1).
- `check-contrast.mjs`: the contrast check.
- `packages/core/styles/fonts/`: the font subsets and their OFL licences.
- `mockups/`: the mock-ups (WBS 1.2.7).

## 1. Direction: "annotated notebook"

Dialect turns revision notes into something students explore, so the look borrows from a well-kept notebook rather than a dashboard:

- warm paper, deep ink and a serif for reading;
- a highly legible sans for everything you click or label;
- a monospace for the values that move.

Colour is used sparingly, and always with meaning:

| Colour | Meaning |
|--------|---------|
| **Blue** | You can interact with it. |
| **Copper** | A bus, kept visually separate from wires. |
| **Amber** | Something just changed. |

Everything else is ink on paper. Motion is calm. Tokens move at constant speed (the locked timing rule), and nothing bounces.

## 2. Typography (OQ-3)

| Role | Face | Licence | Subset | Size |
|------|------|---------|--------|-----:|
| Prose (page text, card bodies) | **Source Serif 4**: variable weight 400–600, optical size fixed at 16 | OFL 1.1 | Latin, Latin-1, punctuation, arrows | 42.0 KB |
| Prose italic | **Source Serif 4 Italic**, 400 | OFL 1.1 | same | 24.0 KB |
| UI and labels (tree, card titles, diagram labels, controls) | **Atkinson Hyperlegible Next**: variable weight 400–700 | OFL 1.1 | same, less what the font lacks (below) | 18.2 KB |
| Values (badges, tokens) | **Atkinson Hyperlegible Mono**: variable weight 400–700 | OFL 1.1 | same, less what the font lacks | 15.0 KB |
| **Total** | | | | **99.2 KB** (budget 120 KB, NFR-02) |

**Subsets (WBS 4.1.1, D-077).** `scripts/subset-fonts.py` rebuilds all four files from the google/fonts sources at a pinned commit, with SHA-256 checks, and gives the same bytes for the same input. It keeps U+0020–007E, U+00A0–00FF, typographic quotes and dashes, `•`, `…`, `′ ″`, `‹ ›`, `€`, `−`, arrows `← ↑ → ↓` and `✓`, and these OpenType features: kerning, ligatures, marks, fractions, tabular / proportional / lining / old-style figures, slashed zero, superscripts and subscripts, ordinals and case forms. Alternates and small caps are dropped. **Known gaps:** the Atkinson sources have no arrows, primes, check mark, soft hyphen or micro sign, and no face has `↔` (U+2194), which the step lists use, or the table symbol `✗` (U+2717); the browser draws those few characters from a system font. Source Serif's `✓` is a tall, narrow check mark, so beside a system `✗` the pair does not quite match (A3-04). This is accepted for author text (D-107); the library's own marks are drawn, not typed. `packages/core/test/fonts.test.ts` reads each file's character map and checks all of this.

Why these faces:

- **Atkinson Hyperlegible** was designed by the Braille Institute so that easily confused characters stay distinct (I/l/1, 0/O, rn/m). That matters most for the small labels and register values students read on diagrams.
- **Its Mono sibling** shares the same letterforms, so a value reads the same in a badge and in a label.
- **Source Serif 4** is a calm, sturdy reading face that pairs well with Atkinson's open shapes.

None of the three fonts declares a Reserved Font Name, so subsetting is permitted. The licences ship next to the font files (NFR-13).

Notes:

- **Bold prose uses weight 600** (semibold), which keeps the serif subset small. Bold italic is synthesised by the browser, and it is rare in notes.
- **Without the fonts:** `--system-fonts` drops all four files and uses the fallback stacks in `packages/core/styles/tokens.css` (FR-87).
- **Measured, not estimated:** these sizes come from real subsets, not estimates. The first option tried, the full variable serif plus italic, was 131 KB and over budget. **Fallback if the budget tightens:** set prose in Atkinson Hyperlegible Next too, for about 70 KB in total.

**Scale** (rem, at a 16 px root):

| Token | Size | Use |
|-------|------|-----|
| `--dl-text-xs` | 13 px | Diagram labels, badges, tokens |
| `--dl-text-sm` | 14 px | Tree, captions, controls |
| `--dl-text-base` | 17 px | Prose |
| `--dl-text-lg` | 20 px | Card title on mobile |
| `--dl-text-xl` | 24 px | Card title |
| `--dl-text-2xl` | 30 px | Page headings |

Prose line height is 1.6, UI line height 1.35, and the prose measure is 72 ch (D-022).

## 3. Colour

The values are in `packages/core/styles/tokens.css`. Both themes are checked by `node docs/design/check-contrast.mjs`, which checks every pairing the components use and fails if any falls short. As of 2026-12-02:

- **All 48 pairings pass** (24 per theme).
- Text pairings need 4.5:1; the lowest is 5.75:1.
- Graphics (outlines, rails, rings) need 3:1; the lowest is 3.82:1, the light-theme arrival ring on paper.

Rules:

- **`--dl-line`** is for decorative hairlines only. Anything that carries meaning (element outlines, wires, rails, rings) uses a token that has passed the 3:1 check.
- **Clickable tree nodes** are blue **and** underlined on hover, **and** carry a "opens card" icon, so colour is never the only cue (WCAG 1.4.1).
- **Highlights** use both the amber ring **and** a soft fill. The live region describes the change in words as well.
- **Dark theme** is not an inversion: surfaces get *lighter* as they rise (paper → surface → sunk), and shadows give way to a 1 px outline.

## 4. Space, shape and elevation

- **Spacing** uses a 4 px grid (`--dl-space-1` to `--dl-space-12`).
- **Radii:**

  | Token | Size | Use |
  |-------|-----:|-----|
  | `--dl-radius-sm` | 4 px | Badges |
  | `--dl-radius-md` | 8 px | Diagram elements, tables |
  | `--dl-radius-lg` | 14 px | Cards, containers |
  | `--dl-radius-pill` | — | Tokens |

- **Elevation:** only cards are raised (`--dl-shadow`). Everything else is flat on the paper.

## 5. Motion

| Token | Value | Use |
|-------|------:|-----|
| `--dl-dur-fast` | 120 ms | Hover, focus |
| `--dl-dur-base` | 200 ms | Tree expand and collapse, badge appearing |
| `--dl-dur-card` | 260 ms | Card grows from the clicked node (scale and translate, `--dl-ease-out`) |
| `--dl-dur-flash` | 300 ms | Arrival highlight, which equals the default hold (D-027) |
| Token travel | 900 ms, **linear** | Locked: constant speed, so tokens arrive together |

Under `prefers-reduced-motion: reduce`, every duration becomes 0, and the animation engine switches to instant steps (FR-69).

## 6. Components

### Tree

- **Structure.** UI font, 14 px. Guide lines in `--dl-line` join each node to its parent. The disclosure chevron sits in a 24 px target (44 px on touch).
- **Plain nodes** are ink text, with no hover effect: they are not interactive.
- **Clickable nodes** are `--dl-accent` text with a small "card" icon after the title. The icon is part of the label, joined to its last word, so it never drifts from the text or wraps alone (D-081). On hover or focus they get an `--dl-accent-soft` background and an underline. Keyboard focus shows `--dl-focus-ring`.
- **The root** is weight 600, slightly larger.
- **Narrow screens.** Long titles wrap with a hanging indent. Deep trees scroll horizontally inside the tree (FR-24).

These describe the outline (`layout=outline`). The default is the chart:

- **Tree chart (WBS 5.4.3, D-069, D-092).** One node in focus, centred, weight 600 in a raised box; its parent above it in a plain box; its children below in a wrapping row, 16 px apart (32 px between rows, `--dl-space-4` and `--dl-space-8`). Every node is a bordered box in the UI font. Clickable nodes keep the accent text and card icon. A child with children shows a count in a small pill. Lines are `--dl-line`: a stem from the parent, a rail above each row of children, and a tap down to each child; when the row wraps, a spine on the left joins the rails.
- **Trail.** Above the chart, ancestors as accent buttons separated by "›", ending in the focused node as plain text. Hidden at the root.
- **Motion.** Moving to a node glides the nodes to their new places (260 ms, `cubic-bezier(0.2, 0, 0, 1)`; new nodes fade in); instant under reduced motion.
- **Narrow containers.** Below 30rem the children stack in a column, with a spine on the left and a tap to each child.

### Card

- **Shape.** `--dl-surface`, `--dl-radius-lg` and `--dl-shadow`, on a `--dl-scrim` backdrop.
- **Header.** Title in the UI font, 24 px, weight 600. Back and close controls are 44 px. The header stays fixed while the body scrolls (D-022).
- **Body.** Serif prose at 17 px, at most 72 ch wide. Diagrams may extend to 960 px.
- **Opening.** The card grows from the clicked node's position (FLIP transform, 260 ms) and shrinks back on close.
- **Below 640 px** it is a bottom sheet with a grab handle and a 14 px top radius only (D-021).

### Table

- **Header.** Header row in `--dl-surface-sunk`, UI font, 14 px, weight 600.
- **Cells.** Body cells use the serif at 16 px, with 1 px `--dl-line` row rules and no vertical rules. A row header (first column) is weight 600.
- **Symbols.** ✓ and ✗ use ink, never colour alone.
- **Wide tables** scroll inside a group with a shaded edge, which shows there is more to see. The group is a tab stop only while it overflows (with JavaScript; D-084).
- **Markup (WBS 4.2.1, D-079).** The host's GFM table is wrapped in `<div class="dl-table" role="group" tabindex="0" aria-label="Table: <headers>">`. Header cells get `scope="col"`. **Row headers:** leave the top-left header cell empty, and the first column becomes `<th scope="row">`. Alignment from the delimiter row becomes `dl-align-left|center|right`, never a style attribute.

### Diagram styles (D-120, FR-94)

- **Classic** (default) is everything described below.
- **Blueprint** keeps every shape, size and position and changes only the colours, on screen: the drawing sits on a deep-blue sheet (`#123d6a`) with a faint 16 px grid and an 8 px radius; elements are a lighter blue with pale outlines; containers are outlined with 6–4 dashes; labels are near-white; buses, bus labels and tokens are amber; the arrival ring is mint. Tree charts take the same sheet. The colours are tokens set on the drawing only (`tokens.css`), the same in light and dark, and every pairing passes the contrast check. Print and forced colours draw the classic style.

### Diagram (bus template)

- **Elements.** Each component is drawn on `--dl-surface`, with a 1.5 `--dl-stroke` outline, an 8 px radius, and its label in the UI font at 13 px.
- **Containers.** `--dl-surface-sunk`, with a 1.5 `--dl-stroke` outline, a 14 px radius, and a weight-600 label at the top left.
- **Wires.** 1.5 `--dl-stroke`. Arrowheads are 8 units, in `userSpaceOnUse`.
- **Buses.**
  - Each rail is a 4-unit line in `--dl-bus`, with its label in weight-600 copper at its left end.
  - Taps are 2 units, with 3.5-unit junction dots where they meet a rail.
  - One-way buses show the arrowhead where the tap meets the **destination** element. Two-way buses show a two-way mark after the label (ADR 003): two opposed half-arrows, 10 px wide and 4 px after the text, drawn in the bus colour with a 1.5 px stroke, so it needs no font (D-107).
- **Crossings** get a 6-unit halo in the background colour. Only junctions get dots.
- **Placement (WBS 5.2.1, D-085).** A component is at least 56 × 40 px and as wide as its label plus 12 px each side; a top-level component is 72 px high. A container has a 36 px label band at the top and 16 px padding on the other sides, and is at least as wide as its label. Children sit left to right in declaration order, bottom-aligned, 16 px apart, or 24 px where a wire joins them; more than six wrap into rows 24 px apart, with columns aligned. Top-level elements are 40 px apart. Labels are measured at build time from the UI face's advance widths (`scripts/font-metrics.py`).
- **Routing (WBS 5.2.2, D-086).** The first rail is 40 px below the lowest element, then one every 28 px; a rail runs 16 px past its outermost taps, and its label ends 8 px before it. Taps leave an element's bottom edge, spread evenly, in rail order. Wires between neighbours are straight, at the middle of the shorter element. Other wires between siblings in a row go over the top; any other wire leaves both ends from below and joins them under the row, so no line crosses a container's label. Parallel lines are 8 px apart, and a line that meets a lower row jogs into the gutter beside its column.
- **Label fitting (WBS 5.2.3, D-087).** A component's label is at most 136 px wide and wraps at spaces onto 2 lines (3 for a 72 px top-level component), 16 px apart; the box grows to fit. A container's label is one line, as wide as its content or at least 240 px. A bus label is one line of at most 160 px, keeping room for the two-way mark. Text that still does not fit ends in "…"; the full label stays the accessible name and the tooltip. With `--system-fonts`, labels are measured 15 % wider.
- **SVG (WBS 5.3.1, D-088).** The drawing has its own paper background, so halos match it in documents and cards alike; a drawn figure has no panel of its own. Containers (outer first), then components, then each line over its halo, then junctions, bus labels and badges. Text is set with `dominant-baseline: central`. A cut label carries its full text in a `<title>` (tooltip). Diagrams are 1:1 and scroll sideways inside a labelled group that is a tab stop only while it overflows. In forced colours everything maps to `Canvas` and `CanvasText`.
- **Flow template (WBS 5.4.1, D-091).** `layout=flow` draws a left-to-right pipeline with the same boxes, lines, halos and arrowheads as the bus template. Elements sit in columns by how many steps lead to them, stacked 24 px apart and centred; columns are at least 48 px apart, wider when more lines turn between them. A line leaves a box's right edge and enters the next box's left edge, at points 16 px apart (room for an arrowhead each), and turns once in its own lane in the gap. A line that skips columns passes between their boxes. Flow draws flat diagrams; buses are drawn as wires (DL0413), and containers are shown as lists (DL0415).
- **Lazy painting (WBS 5.3.3, D-090).** Every diagram is static SVG, painted only near the viewport (`content-visibility: auto` on the SVG, whose size attributes keep its box). In print it is always drawn and scaled to the page width.
- **Text alternative (WBS 5.3.2, D-089).** A drawn diagram is an image named by its caption and described in sentences: "Elements: CPU, containing CU, PC (value 0), MAR, MDR and CIR; Main Memory. Connections: wire from PC to MAR; …; data bus between MDR and Main Memory." Connections are in words, never arrow characters. The description is read once, as the description; a diagram not yet drawn shows the same lists visibly.
- **Value badge.** A mono 12 px pill at the element's top-right corner: `--dl-surface`, a 1 px `--dl-stroke` outline, and ink text. Hidden when the element is empty (D-026). At most 48 px wide (five characters); a longer value is cut with "…" and keeps the full value as a tooltip. No line enters or leaves the top edge under that corner, so a badge never hides a line or arrowhead (D-097).

### Animation

- **Tokens.** A mono 12 px, weight-600 pill in `--dl-token`, with `--dl-on-token` text, at least 36 × 20 units. The pill sits **above** all strokes, so it is never hidden.
- **Arrival.** The destination gets a 2 px `--dl-highlight` ring and a `--dl-highlight-soft` fill for 300 ms. Its badge then updates. `highlight X` uses the same ring for the whole step.
- **Controls** go below the diagram, as one row of 44 px buttons in the UI font: play/pause, step back, step forward, reset, and the speed control (Should). After them comes "Step 2 of 4".
- **Caption.** The serif at 16 px, in `--dl-ink-muted`, under the controls. The same text goes to the polite live region.
- **Several animations** on one diagram get a labelled tab row above the controls (FR-61).
