# ADR 003: Layout engine for diagrams

- Status: **proposed** (WBS 1.2.5), for approval at Gate 3
- Related: FR-52, FR-53, FR-58, R-01, NFR-09 (determinism)

## Context

The bus template is locked (brief §1):

- buses are parallel horizontal rails along the bottom, in declared order;
- they have direction arrowheads and labels;
- each component drops a vertical tap onto each bus it connects to.

A `flow` template is also needed (FR-53). Layout must be deterministic (NFR-09), so the same input always gives the same picture.

## Spike (throwaway, 2026-12-02)

A 150-line prototype laid out three diagrams, checked them automatically for overlaps, and was rendered in Chromium, Firefox and WebKit:

- the reference sample;
- a harder nested CPU (CPU ⊃ Registers ⊃ 5 registers, plus ALU, Control Unit, and memory and I/O sharing 3 buses);
- the network sample.

![Spike output](assets/003-bus-layout-spike.png)

Results:

- **The rule set works.** Children sit in a row inside their box, rows are bottom-aligned, rails run below, and taps are spread across the element's bottom edge in rail order. The reference sample and the nested CPU had **no overlaps** between elements, taps or labels. All three engines rendered them identically.
- **Arrowheads** sized from the stroke become oversized on 4 px rails. Markers must use `markerUnits="userSpaceOnUse"`.
- **Direction reads better on taps than on rail ends.** A rail-end arrow is ambiguous when the destination is not at that end. Production draws the arrowhead where the tap meets the **destination** element. A two-way bus has no arrowheads on the rail and gets a two-way mark next to its label (detailed in the design spec).
- **Non-adjacent wires** routed over the top need lane crossings drawn with a background "halo", so a crossing never looks like a junction. Junctions are always drawn as dots.
- **The network sample is the wrong shape for a single row.** Its crossing lanes are confusing. It belongs in the `flow` template: Client | Router A | Router B over Router C | Server. Demo sample 3 will use `layout=flow`.

## Options

| Option | For | Against |
|--------|-----|---------|
| **A. In-house, rule-based layout per template** | Exactly the locked bus look. Deterministic. Small. Already proven by the spike. | We own the edge cases (R-01). |
| B. ELK (elkjs) at build time | Strong general layered layout | About 1.5 MB as a build dependency. It has no notion of bus rails and taps, so we would still post-process. Hard to make it match the locked look. |
| C. dagre at build time | Small layered layout | Unmaintained. Also has no bus concept. |

## Decision

**Option A.** Layout runs **at build time** in `packages/core`. Its output is `DiagramLayout` (`ast.ts`), consumed by the SVG renderer and by routing.

**Bus template:**

- Containers lay their children out left to right in declaration order, bottom-aligned. Authors control order by how they declare elements.
- More than 6 children wrap into rows, with taps routed down the column gutters (to be tested against R-01 in 5.2.1).
- Rails are drawn in declared order below the whole row. Taps are vertical. Junctions have dots. Crossings have halos. Arrowheads go at the destination taps.
- Adjacent wires are straight. Non-adjacent wires go over the top in lanes, assigned greedily by span.

**Flow template:**

- A layered layout from left to right: longest-path layering, then one barycentre pass to order each layer, with ties broken by declaration order.
- Elements in the same layer stack vertically.

**Text measurement:**

- Labels are measured at build time from an advance-width table extracted from the bundled UI font. The table is generated once by a dev script and committed, so there is no runtime dependency.
- With `--system-fonts`, widths use the same table with a 15 % safety margin, and the SVG text falls back to wrapping or truncation (FR-58).

**Checks:** overlap checks like the spike's run as unit tests on every fixture (FR-52 acceptance).

## Consequences

- No layout dependency. Precomputed geometry also makes routing and timelines precomputable (ADR 004).
- The bus template is intentionally opinionated, and manual placement (`at:`) remains the reserved escape hatch (FR-54).
- If 5.2.x overruns by 50 % (R-01 trigger), the fallback is a fixed component grid.
