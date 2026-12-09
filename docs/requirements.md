# Dialect: requirements

Status: **approved at Gate 1** (D-046, 2026-12-02); FR-21 and FR-32 amended at the M2 gate (D-074, 2026-12-03); FR-25 added (D-069, 2026-12-02), FR-59 amended (D-090) and FR-21–FR-24 narrowed to the outline layout (D-092) in M4, confirmed at the M4 gate (D-093, 2026-12-04); FR-94 added after the M6 gate (D-120, 2026-12-09)
Sources: `docs/project-brief.md` (locked decisions, §1) and `docs/decision-log.md` (Phase 0 answers D-001 to D-045).

Once approved, this document takes precedence over the brief on detail. The brief's locked decisions still govern.

## 1. Purpose and scope

Dialect is a Markdown extension. Authors write notes in plain Markdown, plus two kinds of extension block:

- **container directives**, such as `:::page <title>` … `:::`;
- **fenced mini-languages**: ` ```tree `, ` ```diagram ` and ` ```animation `.

These compile into interactive web elements: collapsible trees, pop-out page cards, styled tables, structured diagrams with buses, and click-to-play animations. The first release (v1, milestones M1–M7) ships:

- a host-independent core;
- a markdown-it adapter;
- a CLI that builds single-file HTML or a static site;
- a demo gallery on GitHub Pages.

### Priority key (MoSCoW)

| Code | Meaning |
|------|---------|
| **M** | Must: v1 is not releasable without it. |
| **S** | Should: planned for v1. It can slip to v1.x only with the user's approval at a gate. |
| **C** | Could: only if time allows, or after v1. It is designed for now (for example, the syntax is reserved). |
| **W** | Won't in v1: recorded so the design does not block it. |

### Glossary

| Term | Meaning |
|------|---------|
| **Node** | One line of a `tree` block. |
| **Page** | A `:::page` block. It is shown as a **card** (a modal dialog). |
| **Element** | A named thing in a diagram: a box, or a child of a box. |
| **Connection** | A `wire` or a `bus`. |
| **Route** | A sequence of connections between two elements. |
| **Token** | The labelled pill that travels along a route during an animation. |
| **Step** | A set of transfers and actions that start together. |
| **Diagnostic** | A build-time message with a severity (error, warning or info), a location, a message and an optional suggestion. |
| **Normalised title** | A title after trimming, collapsing internal whitespace, Unicode NFC and case folding (D-012). |

## 2. Functional requirements

### 2.1 Source format

| ID | P | Requirement | Acceptance criteria | Source |
|----|---|-------------|---------------------|--------|
| FR-01 | M | Base Markdown is CommonMark plus GFM: tables, strikethrough, task lists and autolinks. | The CommonMark and GFM spec examples that cover these features pass through the markdown-it adapter unchanged. | §1 |
| FR-02 | M | `:::page <title>` … `:::` holds ordinary Markdown, including tables, diagrams and animations. Pages can be nested by using a longer fence (`::::page`). All page titles share one global namespace. | The reference sample parses into one page containing a paragraph, a table, a diagram and an animation. A nested page fixture parses into two pages, and both can be opened from tree nodes. | §1, D-008 |
| FR-03 | M | The fenced languages `tree`, `diagram` and `animation` accept attributes on the fence line (`id=`, `for=`, `open=`, `duration=`, `layout=`). An unknown attribute gives a warning and is ignored. | Parser unit tests cover each attribute. An unknown attribute produces a warning diagnostic and the block still renders. | §1, D-014, D-027 |
| FR-04 | M | **Graceful degradation:** every source file reads sensibly as plain Markdown without the library, on GitHub and in Obsidian. | Each demo fixture rendered by plain markdown-it (with no plugin) contains every node title, page heading text, table cell and step line as visible text. This is checked automatically. A manual check on GitHub and in Obsidian is recorded in the M6 audit. | §1 |
| FR-05 | S | YAML front matter is supported. `theme: light` or `theme: dark` forces the colour scheme. `theme: <other name>` is reserved and gives an info diagnostic. | Front matter is not rendered as content. A forced theme overrides `prefers-color-scheme` in a Playwright test. | D-034, D-038 |
| FR-06 | M | Raw HTML in author Markdown is escaped by default. | A fixture containing `<script>`, `<img onerror>` and `<a href="javascript:">` renders all of them as visible text. No script runs, which a Playwright console check confirms. | D-016 |
| FR-07 | S | `--allow-html` passes raw HTML through a build-time allowlist sanitiser that removes scripts, event handlers, `style` attributes and `javascript:` URLs. | An XSS payload corpus (at least 50 vectors) produces no executable output under `--allow-html`. Allowed tags such as `<kbd>`, `<sub>` and `<sup>` survive. | D-016, NFR-06 |

### 2.2 Link pass and diagnostics

| ID | P | Requirement | Acceptance criteria | Source |
|----|---|-------------|---------------------|--------|
| FR-10 | M | Titles match on their normalised form. Numbering is part of the title. There is no fuzzy linking. | Unit tests: `"4.7  Fundamentals…"` matches `"4.7 fundamentals…"`. `"4.7 X"` does not match `"X"`. NFC and NFD forms of an accented title match. | D-012 |
| FR-11 | M | The document-level link pass runs after parsing and before rendering. It links each `:::page` to every tree node with the same normalised title, in any tree and at any depth, including the root. | A fixture with 2 trees, a matching root node and a matching node at depth 5 links all of them. The same title on two nodes of one tree links both and gives one info diagnostic. | §1, D-007, D-009, D-011 |
| FR-12 | M | Two pages with the same title give an error. The first page wins. Later pages render inline as plain sections, so no content is lost. | The duplicate-titles fixture gives 1 error that names both lines. The second page's content is visible inline. | D-010 |
| FR-13 | M | A page with no matching node gives a warning that suggests the nearest title. It renders inline as a collapsible section where it was written. | The orphan fixture gives the warning "no tree node titled 'X'; did you mean 'Y'?". The section is collapsed by default and expands by keyboard. | D-012, D-013 |
| FR-14 | M | `animation for=<id>` attaches to the diagram with that id, anywhere in the document. A missing id gives an error that suggests the nearest id, and the animation renders as its readable source text. Duplicate diagram ids give an error, and the first one wins. | Edge-case fixtures cover a missing `for=` target and a duplicate id. Each gives the expected diagnostic, and the page does not crash. | §1 |
| FR-15 | M | Each diagnostic has a severity, file, line, column, a stable code (e.g. `DL0101`), a message and an optional suggestion. Suggestions use edit distance over the candidate titles or ids. | Snapshot tests of diagnostics for every edge-case fixture. Each code is listed in the docs with an example. | §1, D-017 |
| FR-16 | M | The CLI prints diagnostics to stderr as `file:line:col severity code message`, with the suggestion on the next line. It exits with code 0 when only warnings or info are found. With `--strict` it exits non-zero on any error. Input/output failures always exit non-zero. | CLI integration tests check stderr and exit codes for a clean fixture, a warning fixture and an error fixture, with and without `--strict`. | D-017 |
| FR-17 | S | `--dev` adds an in-page diagnostics panel that is keyboard operable. Production builds never include diagnostics in the HTML. | A production build of an error fixture contains no diagnostic text. A dev build shows the panel, and axe-core reports no violations in it. | D-017 |
| FR-18 | M | Malformed input never crashes the build or produces a blank page. Each broken block falls back to its source text plus a diagnostic, and the rest of the document renders. | A fuzz test (NFR-08) passes. Every edge-case fixture renders all of its unaffected content. | §7 Robustness |

### 2.3 Tree

| ID | P | Requirement | Acceptance criteria | Source |
|----|---|-------------|---------------------|--------|
| FR-20 | M | In a `tree` block, the first non-blank line is the root. List items (`-`, `*` or `+`) are its children, and indented lists nest. Several trees per document are allowed. | Parser tests cover flat, nested (6 levels), mixed-marker and inconsistent-indent inputs. Inconsistent indentation gives a warning and a best-effort parse. | §1, D-007 |
| FR-21 | M | In the outline layout (`layout=outline`, D-069), nodes are plain, non-interactive text by default. A node becomes a button only when a page with a matching title exists. Clickable nodes look visibly different (not by colour alone). | Reference sample: exactly 1 interactive control (4.7) among 15 nodes. Activating it with a click, Enter or Space opens the card. Every node is a focusable tree item, as the tree pattern (FR-23) requires; "interactive control" here means an item that opens a page (D-066). | §1 |
| FR-22 | M | In the outline layout, nodes with children can collapse. By default the tree is expanded to depth 2. `open=all` or `open=<n>` overrides this. | Playwright tests check the expanded state for the default, `open=1` and `open=all`. | D-014 |
| FR-23 | M | The outline layout follows the WAI-ARIA tree view pattern: arrow keys move and expand or collapse, Home and End jump, and Enter or Space opens a linked page. There is a single tab stop. | A keyboard-only Playwright test visits every node in the deep-tree fixture and opens a page. axe-core reports no violations. | NFR-05 |
| FR-24 | M | The outline layout stays usable at a 320 px viewport width. Long titles wrap, and deep trees (5+ levels) scroll horizontally inside the tree, never the page. | Visual regression screenshots at 320 px and 1280 px. The page itself has no horizontal scroll. | §6 |
| FR-25 | M | **Tree chart view** (D-069). By default a tree is drawn as a node-link chart showing one focused node, its parent above and its direct children below, joined by connector lines (children hang from a shared rail). A breadcrumb trail of ancestors above the chart jumps up any number of levels. Clicking a child or the parent moves the focus there (animated; instant under reduced motion); clicking the focused node, or a leaf, opens its page if it has one. `layout=outline` keeps the collapsible outline of FR-22–FR-24. Keyboard: arrow keys move among the shown nodes, Enter or Space activates; each change of focus is announced in a live region. At 320 px the children stack in a column and the page never scrolls sideways. No-JS and print show the nested list (FR-93). | Playwright: the reference tree starts focused on the root with 14 children; drilling into a child and back via the parent and the breadcrumb; a node with children and a page (nested-pages 4.7) focuses first, then opens; keyboard-only run; live-region text; axe; visual baselines at 320 and 1280 px; `layout=outline` still passes the FR-22–FR-24 tests. | D-069 |

### 2.4 Page cards

| ID | P | Requirement | Acceptance criteria | Source |
|----|---|-------------|---------------------|--------|
| FR-30 | M | A page opens as a modal card using a native `<dialog>`. Focus moves to the card title and is trapped inside. Esc and a visible close control both close it, and focus returns to the node that opened it. The card opens and closes with a transition from the clicked node. | Playwright: open, Tab cycles inside, Esc closes, focus is back on the node. The transition is skipped under reduced motion. | §1, §6, D-018 |
| FR-31 | M | Opening a page from inside a card stacks the new card on top, with a back control. Back returns to the previous card. Close closes the whole stack. | The nested-page fixture: open A, then B; Back shows A; Close returns focus to the tree node. | D-008, D-019 |
| FR-32 | M | `#page=<slug>` opens that card on load. Opening a card pushes a history entry, and browser Back closes the card. Slugs are deterministic, ASCII, built from the normalised title, and suffixed `-2`, `-3` … on collision. | Playwright: loading with the hash opens the card; for a card the reader opened, Back closes it. A card opened by the load itself has no history entry of its own (browsers skip entries added before any user interaction), so Close and Esc remove its fragment instead (D-070). A unit test checks that slugs are stable across builds. | D-020, D-070 |
| FR-33 | M | Below 640 px the card is a full-height bottom sheet with a close button. Touch targets are at least 44 × 44 px. Swipe-down to dismiss is **S**. | Mobile-viewport Playwright test. A target-size audit of every control. | D-021 |
| FR-34 | M | Card prose is at most 72 ch wide, and diagrams may extend to 960 px. The card body scrolls while the header and close control stay in view. | A visual regression test with a long page shows the header still visible after scrolling. | D-022 |
| FR-35 | M | Card content is built lazily on first open, not on page load. | Before any open, the DOM contains no built card content: it is held in an inert `<template>`. | §1 Performance |

### 2.5 Tables

| ID | P | Requirement | Acceptance criteria | Source |
|----|---|-------------|---------------------|--------|
| FR-40 | M | GFM tables are styled by the design system. Header cells get the correct `scope` (`col`, plus `row` when the first column is a header column). Column alignment is honoured. Wide tables scroll horizontally inside a labelled, focusable region. | The reference-sample table passes axe-core. A 12-column fixture scrolls inside its region at 320 px. Symbols such as ✓ and ✗ render in both themes with sufficient contrast. | §6 |

### 2.6 Diagram

| ID | P | Requirement | Acceptance criteria | Source |
|----|---|-------------|---------------------|--------|
| FR-50 | M | The diagram language describes structure. It has three primitives: `box <Name>[: child, child …]` for containment, `wire A -> B` for internal connections, and `bus <label>: A -> B` as a first-class element. Directions are `->`, `<-` and `<->`. A diagram id is given with `id=` on the fence line. | The reference-sample diagram parses to an AST with 7 elements, 2 wires and 3 buses. Grammar tests cover valid and invalid examples (to be defined formally in Phase 2). | §1 |
| FR-51 | M | Element names may contain spaces (`Main Memory`). Names in quotes may contain any characters. Referring to an element that was never declared gives an error that suggests the nearest name. | Unit tests, including a long-label fixture and a typo fixture. | §1 |
| FR-52 | M | **Bus layout template** (the default): buses are drawn as parallel horizontal rails along the bottom, in declared order, with direction arrowheads and labels. Each component drops a vertical tap onto each bus it connects to. Boxes are drawn as outlined regions that contain their children. | Golden SVG snapshot and visual regression of the reference sample in both themes. No label overlaps, which is checked by bounding-box tests. | §1, §6 |
| FR-53 | S | `layout=flow` gives a left-to-right pipeline template (needed for demo sample 5). | The pipeline fixture renders with no overlapping elements. | §1, §8 |
| FR-54 | C | `layout=tree` and `layout=grid` templates, plus manual placement (`at: row 1, col 2`). The syntax is reserved now, and using it before it is implemented gives an info diagnostic. | The grammar accepts the syntax, and the "not yet supported" diagnostic is emitted. | §1 |
| FR-55 | M | Diagrams are inline SVG with a text alternative: `role="img"`, an accessible name, and a generated description listing the elements, the connections and the current values. | axe-core passes. A screen-reader text snapshot exists for the reference sample. | NFR-05 |
| FR-56 | M | Each element that holds a value shows it as a monospace badge. Empty elements show no badge. A badge flashes briefly when a value arrives (not under reduced motion). | The start state of the reference sample shows a badge `0` on PC only. | D-026 |
| FR-57 | M | `name[index]` (memory with addresses) is reserved. It parses, and gives an info diagnostic saying it is not yet supported. The feature itself is **C**. | A grammar test and a diagnostic snapshot. | D-015 |
| FR-58 | M | Long labels wrap or truncate inside their element. Truncated text stays available as the accessible name and in a tooltip. | The long-label fixture shows no overflow outside its element in the visual regression test. | §8 |
| FR-59 | M | Diagrams are laid out at build time and painted lazily: the browser skips drawing one until it comes near the viewport, and its runtime starts only then, or when its card opens. Every diagram is in the page as inline SVG in its start state, so it works without JavaScript and in print (amended by D-090). | A Playwright test on a long document of 30 diagrams shows that only those near the viewport are painted and started at first, that each is painted and started as it scrolls into view, that nothing moves as they appear, and that every diagram is drawn, whole, in print. The full stress document follows in 8.1.1. | §1 Performance |

### 2.7 Animation

| ID | P | Requirement | Acceptance criteria | Source |
|----|---|-------------|---------------------|--------|
| FR-60 | M | Animation syntax: `start: A = v, …`, followed by numbered steps `n: item; item; …`. An item is a transfer `["what":] From -> To [via X]` or an action `set A = v`, `highlight A`, `clear A` or `caption "text"`. Step numbers must increase by 1; gaps or repeats give a warning. An empty step holds for one step duration and gives an info diagnostic. | The reference sample parses to 4 steps; step 2 has 2 transfers. Grammar tests cover every item form. The empty-step fixture behaves as described. | §1, §8 |
| FR-61 | M | A diagram can have several animations. Each animation gets its own named control group under the diagram (named by `name=`, or "Animation 1", "Animation 2" …). | The fetch-decode-execute fixture shows 2 control groups on one diagram, and each plays independently from its own start state. | D-031 |
| FR-62 | M | Routing: a transfer follows the shortest path through the diagram's connections, respecting declared directions. `via X` forces the route through X. Two or more equally short routes without `via` give an "ambiguous route" error that lists them. No route at all, or only a route against a one-way connection, gives an error. | Unit tests on routing graphs. The network fixture needs `via` and routes correctly. The ambiguous-route and wrong-direction fixtures give the expected errors. | §1, D-025 |
| FR-63 | M | A transfer copies the value: the source keeps it. On arrival, the destination holds the transferred value. `what` defaults to the source's current value. `clear` empties an element. | State-machine unit tests. In the reference sample after step 1, PC = 0 and MAR = 0. | §1, D-023 |
| FR-64 | M | When several transfers reach one destination in the same step, all tokens are shown arriving. The destination then holds the first-listed value, and an info diagnostic is emitted. | Reference sample step 2: Main Memory holds `0`, the `read` token is shown arriving, and 1 info diagnostic is emitted. | D-024 |
| FR-65 | M | **Timing:** all transfers in a step start together. Each token's speed = route length ÷ travel time, so all tokens in a step arrive together. The next step starts only when every token has arrived and the hold has ended. Defaults: 900 ms travel and 300 ms hold. `duration=` overrides this per animation. | Playwright records arrival times: the tokens in one step arrive within 1 frame (≤ 17 ms) of each other, and the step's total time is within ±5 % of travel + hold. A unit test checks the timing maths. | §1, D-027 |
| FR-66 | M | Controls: clicking the diagram plays all steps, and clicking again pauses. Accessible buttons are provided for play/pause, step forward, step back and reset. When finished, the next play resets to `start:` and replays. Step back restores the previous state instantly. Reset returns to the start state without playing. | A Playwright test drives each control by mouse and by keyboard. The state is checked after each action. | §1, D-028, D-029 |
| FR-67 | S | A speed control (0.5×, 1×, 2×). | Step durations scale by the chosen factor, which the timing test confirms. | D-027 |
| FR-68 | M | Each step has a caption: the explicit `caption` text, or a generated one (e.g. "Step 2: 0 moves MAR → Main Memory; read moves CU → Main Memory"). It is shown under the diagram and announced through a polite live region once per step. | Playwright reads the live region after each step. Snapshot tests cover the generated captions. | §1, D-030 |
| FR-69 | M | Under `prefers-reduced-motion: reduce`, tokens do not travel. Each step changes the values instantly with a static highlight, and the live-region text is unchanged. | A Playwright test with reduced motion emulated: no running animations during a step, and the final state matches the normal run. | §1, D-036 |
| FR-70 | M | An animation pauses when its diagram leaves the viewport or its card closes. It does not resume by itself. | Playwright: scroll away mid-play, and the current time stops advancing. Close the card, and playback is paused. | §1 Performance |
| FR-71 | S | Timelines (routes, path lengths, per-step states and captions) are precomputed at build time and stored as data. The browser only replays them. | The runtime bundle contains no routing code (checked by bundle analysis). Only layout that depends on the viewport, if any, happens at runtime. | §1 Performance |
| FR-72 | M | The value model is extensible. A value is a tagged union (v1 has only `{ kind: "label" }`), so computed expressions (e.g. `PC + 1`) can be added later without changing the renderer or the animation engine. No expression evaluator is built. | A type-level test adds a mock `expr` kind in a test file and compiles the renderer and engine unchanged. | §1 |
| FR-73 | M | Tokens are small labelled pills that stay readable in motion (monospace, contrast ≥ 4.5:1 against the token fill). The destination is highlighted briefly on arrival. | Visual regression of a mid-animation frame in both themes. A contrast check on the token colours. | §6 |

### 2.8 Adapters, CLI and demo

| ID | P | Requirement | Acceptance criteria | Source |
|----|---|-------------|---------------------|--------|
| FR-80 | M | The core (`packages/core`) exposes a host-independent API: parse → AST → link → render, plus a diagnostics list. It never imports an adapter. | A dependency-boundary lint rule fails CI if it does. API docs are generated from the types. | §1 |
| FR-81 | M | A markdown-it plugin (`@dialect-md/markdown-it`, D-052). | The reference sample rendered through markdown-it matches the CLI output (snapshot). | D-002 |
| FR-82 | S | A remark/unified plugin. | It passes the same fixture snapshot suite as markdown-it. | D-002 |
| FR-83 | W | Obsidian plugin (Could, after v1). | — | D-002 |
| FR-84 | M | `dialect build file.md -o file.html` produces a single self-contained HTML file: runtime, CSS and fonts inlined, plus a hash-based CSP `<meta>`. | The output opens from `file://` with the network blocked and works fully (Playwright). | D-002, D-003, D-041 |
| FR-85 | M | `dialect build <dir> -o <outdir> --site` produces a static site: one HTML file per `.md` file, with shared `dialect.js`, `dialect.css` and fonts, working under `script-src 'self'`. Relative links between `.md` files are rewritten to `.html`. | Integration test: a 3-file site, served locally with a strict CSP header, has no CSP violations and its links work. | D-002, D-041 |
| FR-86 | S | `--watch` rebuilds on change, and a local preview server reloads the page automatically. | Editing a fixture updates the browser in under 1 s (Playwright). | D-005 |
| FR-87 | M | Fonts: three self-hosted OFL woff2 subsets, inlined in single-file mode. `--system-fonts` drops them and uses system font stacks. | Output size with and without the flag. No font requests over the network. The licence files ship with the fonts. | D-004 |
| FR-88 | M | The demo gallery (`demo/index.html`) is built by the CLI and deployed to GitHub Pages by GitHub Actions from `main`. Each sample shows its Markdown source next to the rendered output. It includes every sample in brief §8, and each sample is also a Playwright fixture. | The CI workflow builds and deploys the gallery. Each sample listed in brief §8 has a passing Playwright test. | §8, D-043 |

### 2.9 Theming, print and fallback

| ID | P | Requirement | Acceptance criteria | Source |
|----|---|-------------|---------------------|--------|
| FR-90 | M | All visual values are design tokens exposed as documented CSS custom properties (`--dl-*`). One default theme with light and dark variants. No JS theming API. | Overriding a documented token in a user stylesheet changes the output (visual test). A lint rule bans hard-coded colours outside the token file. | D-037 |
| FR-91 | M | The colour scheme follows `prefers-color-scheme` unless front matter forces one (FR-05). | Playwright with emulated light and dark modes. Screenshots of each component in both modes. | D-034 |
| FR-92 | S | Print stylesheet: the tree is fully expanded; each page prints as a section after the tree; each diagram prints in its start state, followed by a numbered text list of its steps; controls are hidden. | A PDF snapshot of the reference sample made with Playwright `page.pdf()` contains the page content and the steps 1–4 text. | D-035 |
| FR-93 | M | **No-JS fallback:** with JavaScript disabled, all content is readable. The tree shows as a nested list, fully expanded, with linked nodes as in-page anchors to their pages. Pages show as sections. Diagrams show as static SVG in the start state, followed by the step list. | A Playwright test with JS disabled finds every text item of the reference sample visible. | D-033 |
| FR-94 | S | **Diagram styles** (added at the user's request after the M6 gate, D-120): diagrams and tree charts are drawn in the `classic` style by default, or in `blueprint`, chosen per document with `diagram-style:` in front matter or for a whole build with the CLI's `--diagram-style` (the `diagramStyle` option of the core and adapters). Front matter wins. An unknown value gives an info diagnostic (DL0110). Print and forced colours use the classic style. | Unit tests for parsing, the option and the wrapper; a Playwright test shows the blue sheet on a diagram, a tree chart and a card, and the classic style in print, in forced colours and in other documents; every blueprint colour pairing passes the contrast check; visual baselines in light and dark. | D-120 |

## 3. Non-functional requirements

| ID | P | Requirement | Acceptance criteria | Source |
|----|---|-------------|---------------------|--------|
| NFR-01 | M | **Offline:** no network requests at view time (no CDNs, remote fonts or analytics). | Playwright blocks every origin other than the page's own: there are zero blocked requests and no console errors. | D-003 |
| NFR-02 | M | **Bundle budget:** the runtime is ≤ 30 KB gzipped JS and ≤ 12 KB gzipped CSS. Fonts are ≤ 120 KB woff2 in total. | A CI size check fails the build if any budget is exceeded. | D-040, D-004 |
| NFR-03 | M | **Zero runtime dependencies** in the browser bundle. Every build-time dependency has an ADR. | `packages/*` runtime entry points have no `dependencies` that reach the bundle (bundle analysis). Each build-time dependency is listed in an ADR. | D-039 |
| NFR-04 | M | **Performance** on the stress document (300 tree nodes, 60 pages, 30 diagrams, 30 animations). These budgets are proposed here; see AS-6. They are measured on GitHub Actions `ubuntu-latest`, Chromium, with a 4× CPU slowdown for the runtime figures: (a) CLI build ≤ 3 s; (b) LCP ≤ 1.5 s and Total Blocking Time ≤ 200 ms on load; (c) click to card visible ≤ 100 ms, excluding the transition, and INP ≤ 200 ms; (d) median frame rate during animation ≥ 55 fps, with no long task over 50 ms; (e) no card, diagram or animation is built before it is needed (FR-35, FR-59). | An automated performance test writes the figures into the milestone audit and fails if any budget is exceeded. | §7 Performance |
| NFR-05 | M | **Accessibility:** WCAG 2.2 AA. Everything is keyboard operable, focus is visible, colour contrast meets AA (text 4.5:1, UI and graphics 3:1), targets are ≥ 24 px (≥ 44 px on touch layouts), diagrams have text alternatives, animation steps are announced, and reduced motion is respected. | axe-core reports 0 violations on every demo sample in CI, in both themes. A manual check with a screen reader (NVDA, plus VoiceOver if available) is recorded in the M5 and M7 audits. | D-032 |
| NFR-06 | M | **Security:** all author content is untrusted and escaped or sanitised (titles, labels, ids, attributes, captions and URLs). No `eval`, `new Function` or `innerHTML` with author data at runtime. No inline `style=""` attributes and no inline event handlers in the output. Output works under the CSPs in FR-84 and FR-85. `npm audit` reports no high or critical issues. Dependency licences are on a permissive allowlist. | An XSS corpus test across every syntax position. A lint rule bans `eval`, `Function` and `innerHTML`. A Playwright test reports no CSP violations. `npm audit` and a licence check run in CI. | §7 Security, D-041 |
| NFR-07 | M | **Browsers:** last two versions of Chrome, Edge, Firefox and Safari (desktop and iOS), plus Firefox ESR. No IE or legacy Edge. | The Playwright matrix covers Chromium, Firefox and WebKit. Real Safari and iOS are checked manually at M5 and M7 and recorded in the audit. | D-033 |
| NFR-08 | M | **Robustness:** no input crashes the build. | A property-based fuzz test (10 000 generated documents, mutating the valid fixtures) never throws. Every result is valid HTML with diagnostics. | §7 Robustness |
| NFR-09 | M | **Determinism:** the same input and options produce byte-identical output. This is needed for snapshot tests and CSP hashes. | Two builds of every fixture produce identical bytes. | Derived |
| NFR-10 | M | **Code quality:** TypeScript strict, ESLint and Prettier clean, no dead code, small modules with clear boundaries, and the core–adapter boundary enforced. | CI runs `tsc --noEmit`, lint, a dead-export check and the boundary rule. | §7 Code quality |
| NFR-11 | M | **Tooling:** Node 24+ (D-053), pnpm workspaces, Vitest, Playwright. | CI runs on Node 24 and Node 26. | D-006, D-053 |
| NFR-12 | M | **Responsive:** every component works from 320 px to 1920 px wide. | Visual regression at 320, 768 and 1280 px. | §6 |
| NFR-13 | M | **Licensing:** the project is MIT. Fonts are OFL, and their licence texts ship with them. Every dependency licence is compatible with MIT. | Licence check in CI. A `THIRD_PARTY_NOTICES` file exists. | D-042 |
| NFR-14 | M | **Documentation:** a syntax guide (with the formal grammar), a diagnostics reference, an API reference, theming tokens, CLI usage and a CHANGELOG. | Each Must FR is referenced from at least one docs page, which the traceability matrix checks. | §5 |
| NFR-15 | M | **Design quality:** the output looks deliberately designed. It meets brief §6: tokens, a type pairing, consistent diagram strokes, distinct buses, and calm motion. | Screenshots of each component in light and dark modes are presented at the M3, M4 and M5 gates for the user's approval. | §6 |

## 4. Assumptions

These are my working assumptions. Approving this document approves them; any can be changed at the gate.

- **AS-1** UI strings (button labels, generated captions, diagnostics) are English only in v1. They are kept in one module so they can be localised later.
- **AS-2** An empty step holds for one step duration, so authors can add a pause (FR-60).
- **AS-3** Step back while playing pauses first, then steps back.
- **AS-4** A route's length is the drawn path length in SVG units after layout. Taps and rails count as part of a bus route.
- **AS-5** A tree node's title is its text after inline Markdown is stripped. For example, `**4.7** Foo` matches the page `4.7 Foo`.
- **AS-6** The performance budgets in NFR-04 are my proposal. The brief asked for these to be measured but did not set numbers.
- **AS-7** ~~The npm scope `@dialect` may be taken.~~ Resolved: packages are published under `@dialect-md` (D-052).
- **AS-8** A diagram with no `id=` is still rendered. Animations simply cannot target it.

## 5. Constraints

- The locked decisions in brief §1 apply: a Markdown extension, not a language; core plus thin adapters; a link pass with diagnostics; the tree and page model; diagram primitives and the bus template; the animation state model and timing rule; lazy building; precomputed timelines.
- The browser runtime has no dependencies (D-039) and must stay within its size budgets (D-040).
- Output must work under a strict CSP (D-041) and offline (D-003).
- No production code is written before Gate 2. Work is committed once per work package, with its WBS ID.
- `demo/fixtures/aqa-7517.md` must always render correctly.

## 6. Out of scope for v1

- A full simulator or an expression evaluator (computed values are only designed for; FR-72).
- Memory with addresses, `name[index]` (reserved; FR-57).
- Floating or draggable cards, and side-by-side cards (D-018, D-019).
- The Obsidian plugin (D-002); theme presets (D-038); a JS theming API (D-037).
- `layout=tree` or `grid`, and manual placement (FR-54, Could).
- A WYSIWYG editor, live collaborative editing, a hosting service and analytics.
- Internet Explorer and legacy Edge.

## 7. Open questions

These do not block Gate 1. Each is resolved in the phase shown.

| ID | Question | Resolved in |
|----|----------|-------------|
| OQ-1 | A non-state-changing "signal" arrow (e.g. `~>`) for control signals such as `read` (D-024). Should the reference sample use it once it exists? | Phase 2 (grammar) |
| OQ-2 | ~~Is the `@dialect` npm scope available?~~ **Resolved:** `@dialect-md` (D-052). | Phase 1 |
| OQ-3 | Which font pairing: prose, UI/label and monospace faces? | Phase 2 (design system) |
| OQ-4 | Token motion technology: CSS `offset-path` or the Web Animations API along SVG paths? | Phase 2 (ADR) |
| OQ-5 | Parser approach: a hand-written recursive-descent parser for the mini-languages, or a parser generator at build time? | Phase 2 (ADR) |
