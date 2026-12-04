# Dialect: traceability matrix

Status: **approved at Gate 2; updated at the M5 gate** (2026-12-04). Rows marked ✓ point at real test files; unmarked rows still give **planned** names, replaced when their package is done (Definition of Done, item 11).

Test locations:

- `core/…`: Vitest unit and snapshot tests in `packages/core/test/`.
- `cli/…`: Vitest integration tests in `packages/cli/test/`.
- `mdit/…`, `remark/…`: adapter tests.
- `e2e/…`: Playwright tests in `e2e/` (Chromium, Firefox and WebKit, with axe-core).
- `ci:…`: a CI job rather than a test file.
- `audit:…`: a manual check recorded in a milestone audit.

## Functional requirements

| Req | P | Work packages | Tests |
|-----|---|---------------|-------|
| FR-01 | M | 7.1.1 | `packages/markdown-it/test/markdown-it.test.ts` (own examples of each base feature, and 500 generated documents without Dialect blocks: the plugin's output is markdown-it's, in the default and `commonmark` presets; a GFM table differs only by the FR-40 enhancement; the CommonMark/GFM spec text is CC-BY-SA and is not copied, D-108) ✓ |
| FR-02 | M | 1.2.1, 2.2.1, 2.2.3 | `packages/core/test/scan/scan.test.ts` (page containers, nesting) ✓, `packages/core/test/parse/document.test.ts` (reference sample; `demo/fixtures/nested-pages.md`) ✓, `packages/core/test/snapshots.test.ts` (AST snapshot of every fixture) ✓ |
| FR-03 | M | 1.2.1, 2.2.6 | `packages/core/test/attributes.test.ts` ✓ (reader; `open`), `id`/`layout`/`for` with 2.2.4 and 2.2.5 |
| FR-04 | M | 1.2.1–1.2.3, 7.3.2 | `cli/degradation.test.ts`, `audit:M6 GitHub/Obsidian check` |
| FR-05 | S | 2.2.6, 4.1.2 | `packages/core/test/attributes.test.ts` (front matter) ✓, `packages/core/test/compile.test.ts` (wrapper only when forced) ✓, `e2e/theme-forced.spec.ts` (dark document and its card on a light system; light document and its card on a dark system; the focus ring and the prose measure follow the theme; axe) ✓, visual `forced-theme`, `forced-light` ✓ |
| FR-06 | M | 2.5.1 | `packages/core/test/compile.test.ts` (escaping in prose, titles, names, captions, attributes) ✓, `e2e/raw-html-escaped.spec.ts` |
| FR-07 | S | 7.2.3 | `cli/allow-html-xss.test.ts` |
| FR-10 | M | 2.3.1 | `packages/core/test/link/pages.test.ts` (matching) ✓ |
| FR-11 | M | 2.3.1 | `packages/core/test/link/pages.test.ts` (2 trees, root, depth 5, DL0304) ✓ |
| FR-12 | M | 2.3.2, 3.3.6 | `packages/core/test/link/duplicates-orphans.test.ts` (`demo/fixtures/duplicate-pages.md`) ✓, `e2e/inline-pages.spec.ts` (second page inline with and without JS; first page opens as the card) ✓ |
| FR-13 | M | 2.3.2, 3.3.6 | `packages/core/test/link/duplicates-orphans.test.ts` (`demo/fixtures/orphan-page.md`) ✓, `e2e/inline-pages.spec.ts` (collapsed by default, Enter and Space toggle, with and without JS; opened for printing) ✓ |
| FR-14 | M | 2.3.3 | `packages/core/test/link/animations.test.ts` (`demo/fixtures/animation-binding.md`) ✓ |
| FR-15 | M | 1.2.4, 2.4.1 | `packages/core/test/format.test.ts` (snapshots of every fixture in `test/__snapshots__/diagnostics/`) ✓, `packages/core/test/diagnostics.test.ts` (catalogue sync, suggestions) ✓ |
| FR-16 | M | 2.4.1, 7.2.3 | `packages/core/test/format.test.ts` (format) ✓, `cli/exit-codes.test.ts` |
| FR-17 | S | 7.2.3 | `e2e/dev-panel.spec.ts`, `cli/production-no-diagnostics.test.ts` |
| FR-18 | M | 2.2.1, 2.4.2 | `packages/core/test/scan/scan.differential.test.ts` (scanner never throws, round-trips) ✓, `packages/core/test/robustness/fault-injection.test.ts` (DL0901 per stage) ✓, `packages/core/test/robustness/fuzz.test.ts` ✓ |
| FR-20 | M | 1.2.1, 2.2.2 | `packages/core/test/parse/tree.test.ts` ✓, `packages/core/test/inline.differential.test.ts` ✓ (AS-5 titles) |
| FR-21 | M | 3.2.1 | `e2e/tree.spec.ts` (one item that opens a page among 15; click, Enter, Space; AC amended under D-066, D-074) ✓, `packages/core/test/compile.test.ts` ✓; opening the card itself: 3.3.1 |
| FR-22 | M | 3.2.2 | `e2e/tree.spec.ts` (default depth 2, `open=1`, `open=all`, click to toggle) ✓ |
| FR-23 | M | 3.2.3 | `e2e/tree.spec.ts` (keyboard visits all 14 items of the deep-tree fixture, Home/End/Left/Right, typeahead, opens a page; single tab stop) ✓, axe in `e2e/gallery.spec.ts` ✓ |
| FR-24 | M | 3.2.4 | `e2e/tree-responsive.spec.ts` (320 px: wraps, scrolls inside, no page scroll) ✓, visual `e2e/visual/gallery.spec.ts` (deep tree at 320 and 1280 px) ✓ |
| FR-25 | M | 5.4.3 | `e2e/tree-chart.spec.ts` (reference root with 14 children; drill down, up via the parent and the trail; nested-pages 4.7 focuses then opens; keyboard-only run; live-region text; axe light and dark; 320 px column, no page scroll; reduced motion; print shows the list) ✓, `packages/core/test/parse/tree.test.ts` (`layout`, DL0102) ✓, `packages/core/test/runtime/typeahead.test.ts` ✓, 44 px touch targets in `e2e/card-mobile.spec.ts` ✓, visual `e2e/visual/gallery.spec.ts` (chart at 320 and 1280 px) ✓; FR-21–FR-24 tests run on `layout=outline` fixtures ✓ (D-092) |
| FR-30 | M | 3.3.1, 3.3.5 | `e2e/cards.spec.ts` (modal, focus to title, Tab trapped, Esc, Close, backdrop, a selection dragged onto the backdrop keeps it open (A2-01), a page that fails to start stays inline (A2-03), axe) ✓; transition: `e2e/card-layout.spec.ts` (grows from the node, shrinks back, sheet slides up, none under reduced motion) ✓ |
| FR-31 | M | 3.3.2 | `e2e/card-stack.spec.ts` (nested-pages fixture: open A, then B from a link; Back shows A with focus on the link; Close and Esc close the stack, focus back on the tree item; axe) ✓, `e2e/cards.spec.ts` (a prose `#<id>` link and a plain `#<id>` load open the card, A2-04) ✓, visual `card-stacked` ✓ |
| FR-32 | M | 2.3.1, 3.3.3 | `packages/core/test/link/pages.test.ts` (slugs) ✓, `e2e/card-deeplink.spec.ts` (load with `#page=`, unknown slug, Back/Forward after opening, Back down the stack, Close clears the link, typed fragment) ✓; met with the ratified deviation D-070 (D-074) |
| FR-33 | M | 3.3.4 | `e2e/card-mobile.spec.ts` (320 and 390 px: full-height sheet, top radius only, handle; Close/Back ≥ 44 px; swipe-down dismisses, short swipe springs back; axe; touch phone: tree items ≥ 44 px, chevron target 44 × 44 px, A2-02) ✓, visual `card-sheet-320` ✓ |
| FR-34 | M | 3.3.5 | `e2e/card-layout.spec.ts` (prose ≤ 72ch, diagram wider up to 960 px, prose-only card narrow, header and Close in view after scrolling) ✓, visual `card-long-scrolled` (long-page fixture) ✓ |
| FR-35 | M | 3.3.1 | `e2e/cards.spec.ts` (content only in an inert `<template>` before the first open) ✓ |
| FR-40 | M | 4.2.1 | `packages/core/test/render/tables.test.ts` (alignment classes, scopes, row headers, label, raw tables untouched) ✓, `e2e/tables.spec.ts` (no style attributes, axe in both themes, 12 columns scroll inside a focusable group at 320 px, a tab stop only while it overflows, alignment and styles without the `.dl-document` wrapper) ✓, `packages/core/test/fonts.test.ts` (✓ in the prose face; ✗ a known gap) ✓, visual `tables-320`, `tables-1280` ✓ |
| FR-50 | M | 1.2.2, 2.2.4, 5.1.1 | `packages/core/test/parse/diagram.test.ts` ✓, `packages/core/test/diagram/graph.test.ts` (graph model: containment, directed arcs, buses in rail order with taps; reference sample and network fixture) ✓ |
| FR-51 | M | 2.2.4, 2.3.3 | `packages/core/test/parse/diagram.test.ts` (names, long label, typo → DL0402) ✓, `packages/core/test/link/animations.test.ts` (animation references → DL0503) ✓ |
| FR-52 | M | 5.2.1, 5.2.2 | placement: `packages/core/test/diagram/place.test.ts` (reference geometry; no overlaps, children inside padding and labels fitting in every bus fixture and in 300 random nestings; deterministic) ✓, `e2e/diagram-metrics.spec.ts` (each engine's drawn label width exceeds the build-time width by at most 6 px for component labels and 12 px for container labels, the label padding; D-085 amended) ✓; rails, taps and wires: `packages/core/test/diagram/bus.test.ts` (reference geometry; in every bus fixture and 300 random diagrams with wrapped rows, wires and buses: no line through an element other than its ends' containers, no two lines along each other, labels clear of everything, taps on their rails with junctions, arrowheads as declared; deterministic) ✓; SVG: golden `packages/core/test/__snapshots__/svg/aqa-7517.svg` (`test/render/diagram.test.ts`) ✓, `e2e/diagram.spec.ts` (drawn, accessible and CSP-clean in all engines and both themes) ✓, visual baselines `card-light`, `card-dark`, `bus-layout-{light,dark}` ✓ |
| FR-53 | S | 5.4.1 | `packages/core/test/diagram/flow.test.ts` (network: layers, symmetry, straight and turning lines; long connections between boxes; cycles drawn their own way; bus links as wires; arrowhead room; label wrapping; DL0415; 300 random flat diagrams with no overlaps, slanted pieces, lines through boxes or lines alongside, deterministic) ✓; `e2e/diagram.spec.ts` (network and pipeline drawn, named, axe in both themes, labels inside boxes, all engines) ✓; visual baselines `network-{light,dark}`, `pipeline-{light,dark}` ✓ |
| FR-54 | C | 1.2.2, 2.2.4, 5.4.2 | `packages/core/test/parse/diagram.test.ts` (reserved syntax: DL0408, DL0409) ✓, `packages/core/test/render/diagram.test.ts` (`layout=tree`/`grid` and `at` draw the same SVG as the plain diagram) ✓, diagnostic snapshot `diagram-edge-cases.txt` ✓ |
| FR-55 | M | 5.3.2 | `packages/core/test/render/diagram.test.ts` (generated description of the reference sample, containment and values) ✓; screen-reader text: `e2e/diagram.spec.ts` (name and description as computed by Chromium, Firefox and WebKit) ✓; axe on the card and the gallery in both themes ✓ |
| FR-56 | M | 5.3.1 | start-state badges: `packages/core/test/render/diagram.test.ts` (reference sample: a badge `0` on PC only; empty values draw no badge) ✓, `e2e/diagram.spec.ts` (the same in the card, all engines, both themes) ✓; flash on arrival: 6.2.x |
| FR-57 | M | 1.2.2, 2.2.4, 5.4.2 | `packages/core/test/parse/diagram.test.ts` (`name[index]`: DL0410) ✓, `packages/core/test/render/diagram.test.ts` (drawn as the element) ✓, diagnostic snapshot `diagram-edge-cases.txt` ✓; DL0510 in `animation.test.ts` and `animation-edge-cases.txt` ✓ |
| FR-58 | M | 5.2.3 | `packages/core/test/diagram/labels.test.ts` (wrap, break, cut with "…", system-font margin; property: every line fits, text is lost only when marked) ✓; `place.test.ts` and `bus.test.ts` (drawn lines fit every box in every fixture and random diagram, with and without `--system-fonts`; long container and bus labels cut, full text kept) ✓; `e2e/diagram.spec.ts` (every drawn line inside its box in all engines) ✓; visual baselines `diagram-edge-cases-{light,dark}` ✓ |
| FR-59 | M | 5.3.3 | `e2e/lazy-diagrams.spec.ts` (30 diagrams: painted and upgraded only near the viewport, each as it arrives, no layout movement, all drawn and scaled to the page in print; all engines) ✓; stress document: 8.1.1 |
| FR-60 | M | 1.2.3, 2.2.5, 6.1.3 | `packages/core/test/parse/animation.test.ts` (parsing) ✓, `packages/core/test/animation/timeline.test.ts` (an empty step: no tokens, state kept, caption "pause") ✓ |
| FR-61 | M | 6.2.3 | `e2e/animation-tabs.spec.ts` (the fetch-decode-execute sample: a tab per animation named by `name=`, one panel of controls shown; each plays from its own start state; switching mid-play stops the other; ARIA tabs keyboard; the drawing plays the chosen one; axe) ✓, `demo/fixtures/fetch-decode-execute.md` ✓ |
| FR-62 | M | 6.1.2 | `packages/core/test/animation/route.test.ts` (reference sample: wire and bus routes from source to destination along the drawing, length = drawn length; network sample needs `via` (DL0602 lists both routes) and routes correctly with it; one-way links (DL0603 names the wire or bus); no route (DL0601); `via` order and an ignored `via` (DL0604); drawn length beats hop count; undrawn diagrams count hops; dense mesh under 1 s; 200-run property: every hop follows an allowed arc, simple, deterministic) ✓, diagnostic snapshot `routing.txt` ✓ |
| FR-63 | M | 6.1.1 | `packages/core/test/animation/state.test.ts` (copy semantics; reference sample: PC = 0 and MAR = 0 after step 1; swap in one step; empty source DL0605; set, clear, highlight; 300-run property: pure, deterministic, signals change nothing) ✓, `e2e/animation-player.spec.ts` (each arrival writes the state to badges and the text alternative; the swap and the reference sample end in the timeline's final state) ✓ |
| FR-64 | M | 6.1.1 | `packages/core/test/animation/state.test.ts` (reference step 2: Main Memory holds `0`, both tokens arrive, one DL0606; signals do not compete; set/clear override with DL0607) ✓, diagnostic snapshots `aqa-7517.txt`, `animation-state.txt` ✓ |
| FR-65 | M | 6.1.3, 6.2.1, 6.3.2 | `packages/core/test/animation/timeline.test.ts` (one duration per step, every token's keyframe offsets 0 → 1 along its corners) ✓, `e2e/animation-player.spec.ts` (every token in a step has one start time and one duration, in Chromium, Firefox and WebKit; the reference sample's step 2 sends `0` and `read` together and both arrive at Main Memory) ✓, `e2e/animation-timing.spec.ts` (Chromium, Firefox, WebKit, measured: the two tokens of each step arrive within 17 ms of each other, including step 2, whose routes differ in length; each step lasts 1200 ms ± 5 % by default, and 800 ms ± 5 % in the routing fixture's `duration=600ms hold=200ms`; at `duration=100ms hold=0s`, Chromium and WebKit, phases start exactly 100 ms apart on the animation clock, so no frame is lost per phase (A5-02)) ✓ |
| FR-66 | M | 6.2.2 | `e2e/animation-controls.spec.ts` (play and pause by button and by clicking the drawing; step forward plays one step; step back and reset are instant; replay from the start once finished; every control by keyboard, focus kept as labels change and at the last step; 44 px buttons; axe; a card's Tab loop reaches the controls, A2-11) ✓ |
| FR-67 | S | 6.2.7 | `e2e/animation-speed.spec.ts` (a labelled select of 0.5×, 1×, 2×; a measured step takes about half at 2× and twice at 0.5×; a change mid-step sets one rate on every token, and the next step keeps it; axe) ✓ |
| FR-68 | M | 6.1.3, 6.2.4 | `packages/core/test/animation/state.test.ts` and `timeline.test.ts` (generated and explicit captions in the timeline) ✓, `e2e/animation-live-region.spec.ts` (each step's caption announced once, in order, as it starts, through a polite atomic live region; the step on show's caption under the controls; step back and reset announce where they went; axe) ✓ |
| FR-69 | M | 6.2.5 | `e2e/animation-reduced-motion.spec.ts` (with reduced motion emulated: no pill and no animation with keyframes during a step; the new state and a static ring at once; each step still lasts travel plus hold; the same caption announced; the same final state as with motion; pause and reset unchanged) ✓ |
| FR-70 | M | 6.2.6 | `e2e/animation-offscreen.spec.ts` (scrolling away mid-play stops every animation's clock, scrolling back does not resume it, Play does; closing a card mid-play stops it, and reopening shows a fresh copy at its start) ✓ |
| FR-71 | S | 6.1.3 | `packages/core/test/animation/timeline.test.ts` (timeline serialised as `data-timeline`, under 2 KB for the reference sample, escaped, element keys kept as own data, deterministic) ✓, `packages/core/test/runtime/bundle.test.ts` (no routing code in the runtime) ✓ |
| FR-72 | M | 1.2.4, 2.2.5, 6.1.1 | `packages/core/test/types/value-extensibility.test-d.ts` ✓, `packages/core/test/parse/animation.test.ts` (`{ … }` parses as a reserved label, DL0510) ✓; the state machine reads values only through `displayText` (`packages/core/src/animation/state.ts`) ✓ |
| FR-73 | M | 6.2.1 | `e2e/visual/gallery.spec.ts` ("animation mid-step": token pills and the highlight ring, light and dark) ✓, `pnpm contrast` (`--dl-on-token` on `--dl-token` 15.9:1 light, 14.6:1 dark; ring 3.8:1 or more) ✓, `e2e/animation-player.spec.ts` (the arrival ring lasts the hold, pills above every stroke) ✓ |
| FR-80 | M | 2.1.1 | `scripts/check-lint-rules.mjs` (boundary cases), run by `pnpm check` ✓ |
| FR-81 | M | 7.1.1 | `packages/markdown-it/test/markdown-it.test.ts` (every gallery fixture through `md.use(dialect)` equals the core's HTML snapshot byte for byte; the author's plugins and options apply to the prose; one env, so reference links cross Dialect blocks; `md.parse` and `md.renderInline` unchanged; diagnostics in `env` and `onDiagnostics`; URL corpus, A1-15) ✓ |
| FR-82 | S | 7.1.2 | `packages/remark/test/remark.test.ts` (every gallery fixture: the tree, diagram and animation elements equal markdown-it's byte for byte, the prose is one pass with no fallback, and the output is stable and snapshotted; GFM tables, strikethrough, task lists and autolinks; remark and rehype plugins apply; raw HTML dropped unless allowed; the A1-15 URL corpus, including a URL added by a rehype plugin) ✓ |
| FR-83 | W | — | — |
| FR-84 | M | 7.2.1 | `e2e/single-file-offline.spec.ts` |
| FR-85 | M | 7.2.2 | `e2e/site-csp.spec.ts`, `cli/site.test.ts` |
| FR-86 | S | 7.2.4 | `e2e/watch-reload.spec.ts` |
| FR-87 | M | 4.1.1, 7.2.1 | `packages/core/test/fonts.test.ts` (coverage of each subset, licences beside the fonts) ✓, `e2e/fonts.spec.ts` (same-origin font requests only; `dialect-system-fonts.css` requests none) ✓, `scripts/size-budgets.json` (both stylesheets) ✓; inlining and the CLI flag: `cli/fonts.test.ts` (planned, 7.2.1) |
| FR-88 | M | 2.5.2, 7.3.1–7.3.3 | `e2e/gallery/*.spec.ts`, `ci:pages-deploy` |
| FR-90 | M | 3.1.1, 4.1.2 | `e2e/token-override.spec.ts` (a reader's stylesheet recolours the output) ✓, `docs/theming.md` checked against `tokens.css` by `styles.test.ts` ✓, `scripts/check-colours.mjs` (`pnpm lint:colours`, self-tested) ✓, `packages/core/test/styles.test.ts` ✓ |
| FR-91 | M | 3.1.1, 4.1.2 | `packages/core/test/styles.test.ts` (system dark = forced dark) ✓, `e2e/color-scheme.spec.ts` (three engines) ✓ |
| FR-92 | S | 4.3.1, 6.3.1 | `e2e/print.spec.ts` (three engines: card pages print as sections with their content and the open card does not, the tree prints expanded without chevrons, light colours on a dark system, wide tables fit; Chromium: the PDF of the gallery holds the tree and the card page's text) ✓, `e2e/animation-static.spec.ts` (three engines: printing goes back to the start state, hides the controls and shows the step list with values; Chromium: the PDF holds the steps with their values) ✓ |
| FR-93 | M | 3.2.1, 4.3.2, 6.3.1 | trees: `e2e/tree.spec.ts` (JavaScript off) ✓; every gallery fixture, three engines: `e2e/no-js.spec.ts` (every text node has a box once native `<details>` are opened, no `<template>` left, the reference sample's tree, page and table shown) ✓, `e2e/animation-static.spec.ts` (JavaScript off: the start-state SVG with its badges, the animation's name, start and numbered steps, each with the value that moves and the state after; no controls) ✓ |

## Non-functional requirements

| Req | P | Work packages | Tests |
|-----|---|---------------|-------|
| NFR-01 | M | 3.1.3, 7.2.1 | `e2e/support/harness.ts` guard: every browser test blocks and fails on requests to other origins ✓ (self-test in `e2e/harness.spec.ts` ✓); CLI output in 7.2.1 |
| NFR-02 | M | 2.1.2, 3.1.2, 4.1.1, 8.1.2 | `scripts/check-size.mjs` in CI ✓ (at the M5 gate: runtime JS 12.3 KB of 30 KB, CSS 4.9 KB of 12 KB gzipped, fonts 99.2 KB of 120 KB; `pnpm check:size` prints the current figures) |
| NFR-03 | M | 1.2.5, 3.1.2 | `scripts/build-runtime.mjs` (bundle may only contain `src/runtime/`; no eval, HTML strings or inline styles) with `packages/core/test/runtime/bundle.test.ts` ✓, ADR 006 |
| NFR-04 | M | 5.3.3, 8.1.1, 8.1.2 | `e2e/perf/stress.spec.ts` (smoke version from M4) |
| NFR-05 | M | 3.1.3, every UI package, 8.2.2 | axe-core WCAG 2.2 AA in `e2e/gallery.spec.ts` (every fixture, light and dark) ✓, self-test in `e2e/harness.spec.ts` ✓; `audit:M5, M7 screen reader` |
| NFR-06 | M | 2.1.1, 2.5.1, 7.2.3, 8.2.1 | `core/security/xss-corpus.test.ts`, `e2e/csp.spec.ts`, `scripts/check-lint-rules.mjs` (eval, new Function, HTML sinks, inline styles) ✓, `pnpm audit --audit-level high` in CI ✓ |
| NFR-07 | M | 3.1.3, 8.2.2 | CI job `e2e` (Chromium, Firefox, WebKit) ✓, visual baselines `e2e/visual/` ✓; `audit:M5, M7 Safari/iOS` |
| NFR-08 | M | 2.4.2 | `packages/core/test/robustness/fuzz.test.ts` (10 000 mutated fixtures; no throw, balanced HTML, spans in range) ✓ |
| NFR-09 | M | 2.5.1 | `packages/core/test/snapshots.test.ts` (every fixture parsed and compiled twice; AST and HTML snapshots compared again in fresh CI runs on Node 24 and 26) ✓ |
| NFR-10 | M | 2.1.1, 2.1.2 | `pnpm typecheck` ✓, `pnpm lint` ✓, `pnpm check:exports` (`scripts/check-dead-exports.mjs`, with a self-test; in `pnpm check`) ✓ |
| NFR-11 | M | 2.1.1, 2.1.2 | `.github/workflows/ci.yml` Node 24 + 26 matrix ✓ |
| NFR-12 | M | 3.1.3, every UI package | `e2e/visual/**` at 320, 768 and 1280 px ✓ |
| NFR-13 | M | 2.1.2, 4.1.1, 8.3.2 | `scripts/check-licences.mjs` in CI ✓ |
| NFR-14 | M | 8.3.1, every package | `ci:docs-links`, this matrix |
| NFR-15 | M | 1.2.6, 1.2.7, 4.4.1 | M3: `docs/design/review/M3/` (light and dark screenshots of every component, notes, fixes DR3-01 and DR3-02; made by `scripts/design-review.mjs`) ✓; M4, M5: screenshot reviews |

## Coverage check

- Every Must and Should requirement maps to at least one work package and one test.
- FR-83 (Won't) has no package.
- FR-54 (Could) is covered only for its reserved syntax.
