# ADR 002: Rendering technology

- Status: **accepted** at Gate 3, 2026-12-02 (D-051)
- Related: D-039 (zero runtime dependencies), D-041 (CSP), FR-35, FR-59, FR-90, FR-92, FR-93, NFR-02

## Context

The output must:

- work without JavaScript (FR-93) and print well (FR-92);
- be themeable through CSS custom properties (FR-90);
- run under a strict CSP with no inline styles (D-041);
- stay within 30 KB of gzipped JS with no runtime dependencies (D-039, D-040);
- build cards and diagrams lazily (FR-35, FR-59).

## Options

| Option | For | Against |
|--------|-----|---------|
| **A. Static HTML + inline SVG, upgraded by small custom elements (light DOM)** | Works without JS. Embeds anywhere. Lazy upgrade is built in. Tokens and print CSS apply directly. No dependency. | We write our own small component code. |
| B. Custom elements with shadow DOM | Style isolation | Author themes and print styles must cross the shadow boundary. Content inside shadow roots is invisible without JS. |
| C. A UI framework (Preact, Lit, Svelte) | Familiar patterns | Breaks D-039. Uses budget. No real gain for a handful of components. |
| D. Canvas for diagrams | Fast for huge scenes | Not accessible, not printable as vectors, no text selection, and unnecessary at our scale. |

## Decision

**Option A.**

- **The build emits complete, readable HTML.** Trees are nested lists, pages are sections, and diagrams are inline SVG in their start state with a step list. This is what no-JS and print use (FR-92, FR-93).
- **Custom elements in the light DOM** (`<dl-tree>`, `<dl-page>`, `<dl-diagram>`) enhance that markup when the runtime loads.
  - **Card bodies** live in `<template>` until first opened (FR-35). Without JS, the same content is also emitted as an in-page section the template points to; the runtime hides those sections.
  - **Diagrams** are wrapped in `<dl-diagram>`, which starts its timeline only when visible (FR-59, FR-70).
- **Cards use the native `<dialog>`** (D-018).
- **No inline `style` attributes are ever emitted.** Dynamic values (token positions) are set through the CSSOM or the Web Animations API, which CSP allows. The motion spike (ADR 004) confirmed zero CSP violations in all three engines.

## Consequences

- One markup tree serves no-JS, print and the interactive page, so there is less to test.
- Author CSS can theme everything through `--dl-*` tokens and ordinary selectors.
- We must keep our component code small and audited. The size check runs in CI from WBS 3.1.2.
- Duplicated card content (the template plus the no-JS section) costs page weight. The stress test (NFR-04) checks that this is acceptable. If it is not, the no-JS section can become the template's source, at the cost of one DOM move per open.

## Amendment (M4: WBS 5.3.1, 5.3.3, 5.4.3; D-088, D-090, D-092)

- **Diagrams** are inline SVG in their start state, as decided. They are named with `aria-label`, not `aria-labelledby` (D-088), and described by generated sentences (D-089).
- **Lazy diagrams** (D-090): every diagram ships as inline SVG, so no-JS and print keep working; off-screen diagrams are not painted (`content-visibility: auto`, with the SVG's `width` and `height` keeping its box). FR-59's "no SVG before scrolling" was amended to match.
- **The tree chart** (D-092) is built by the runtime from the static nested list, which stays the no-JS and print form. Its nodes are HTML; only its connector lines are SVG, drawn at run time behind them.

