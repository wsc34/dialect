# Changelog

All notable changes to Dialect. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - release date set when it is published

The first release: `@dialect-md/core`, `@dialect-md/markdown-it`, `@dialect-md/remark` and `@dialect-md/cli`. Collapsible trees and tree charts, pop-out page cards, tables, bus diagrams and click-to-play animations, written in fenced blocks that stay readable as plain Markdown; a browser runtime of about 12 KB compressed that works under a strict Content Security Policy; keyboard, screen-reader, print, reduced-motion and no-JavaScript support; and a command-line tool that builds single pages or a whole folder. See the [guide](docs/guide.md).

The entries below record how it was built.

### Fixed
- `--allow-html`: author HTML shaped like Dialect's internal placeholder is sanitised too (M7 audit A7-01).
- Bundlers no longer drop `@dialect-md/core/dialect.js` and the stylesheets: the package declares them as side effects (A7-02).
- Site mode cleans SVG images before copying them, and the preview server serves non-page files under a sandbox policy (A7-03).
- A line separator (U+2028) in a fence or page line no longer hides the block from Dialect, and in an animation's token text no longer crashes WebKit (WBS 8.2.1).
- Site mode stops when two files would become one page ignoring letter case, warns about links whose case differs from their file, leaves links with an encoded slash alone; the watch preview serves a page's images, and nothing through a link out of its folder (A6-11, A6-01).
- Site mode no longer follows symbolic links or junctions out of the input folder (M6 audit A6-01), and `-o` cannot overwrite the input under another spelling of its name (A6-02).
- With `--allow-html`, author HTML left open no longer wraps a tree, card or diagram (A6-03).
- The CLI links `www.` addresses as GFM does (A6-04); the `--dev` panel names files the same on every machine (A6-05).
- The adapters' URL checks are stricter (A6-08, A6-09), and the Pages workflow deploys only after CI passes (A6-10).
- Two values swapped between neighbouring boxes no longer hide each other on the wire: each token keeps to its own side (DR5-01).
- Animation steps no longer lose a frame per phase: each phase starts at the exact end of the one before, so short paces keep time (M5 audit A5-02).
- An animation in a page bound to a diagram outside it (or the reverse) added another set of controls each time the card opened; it now gives the warning DL0513 and shows its step list (M5 audit A5-01).
- Generated step captions are numbered by position, so they match the step counter after a gap in the written numbers (A5-03).
- Printing shows a diagram's first animation at its start, whichever animation tab was open (A5-06); the static "Start:" line leaves out elements the diagram lacks (A5-07).
- M4 remediation: closing a card opened from a `#page=` link returns focus to the page's node in the tree chart, starting the chart or moving it to the node if needed (A4-01); a tree chart inside a card is one tab stop (A4-03); wires that go over the top run clear of value badges, and a long value is cut with "…" at its element's width, with the full value as a tooltip (A4-02).
- M3 remediation: tables keep their alignment and styles when embedded without the `.dl-document` wrapper; the focus ring and the prose line length follow a forced theme; printing with a card open no longer duplicates an id; a table is a tab stop only while it scrolls; empty table cells never become headers, and table labels are capped; a malformed link fragment cannot stop a tree from upgrading.
- The card icon after a short tree label no longer sits apart from the text, and a collapsed page section uses the tree's chevron instead of the browser's marker (design review, WBS 4.4.1).
- M2 audit remediation: selecting text in a card and releasing over the backdrop no longer closes the card (A2-01); the tree chevron is a 24 px target, 44 px on touch screens (A2-02); a card page the runtime fails to take stays visible inline (A2-03); ordinary `#<page id>` links and fragments open the page's card (A2-04). Tree rows lose a stray 2 px gap below each row.
- Plain-text titles: an emphasis opener that took the place of a matched one on the delimiter stack could be skipped, so `.*(a**,***&lt;**` kept literal asterisks where markdown-it renders emphasis (found by the differential property test).

### Changed
- Two-way buses show a drawn two-way mark after their label instead of the ⇄ character, which no bundled font has (D-107).
- Tree chart connector lines are darker, at 3:1 contrast like diagram wires (DR4-02, D-107).
- Value badges are at most five characters wide (longer values are cut, with the full value as a tooltip), and lines never leave or enter an element's top edge under its badge (DR4-01).

### Added
- Packaging: the packages publish `dist` with type declarations, the runtime files are exported from `@dialect-md/core`, and each package has its licence and metadata; `THIRD_PARTY_NOTICES.md` lists the bundled fonts and the CLI's dependencies (WBS 8.3.2).
- Documentation: a guide to writing with Dialect, an API reference generated from the types, a real README, and a check that every Must requirement is documented and every link between the docs resolves (WBS 8.3.1).
- Accessibility checks below the DOM: the tree as a screen reader receives it, and swiping a card away with real touch input; and a script for the manual screen-reader and iPhone checks (WBS 8.2.2).
- Security tests: an XSS corpus across every syntax position, checked on the compiled HTML and in three browsers with and without the CSP (WBS 8.2.1).
- Trees and card pages start in about their final shape before the runtime runs, so the page no longer shifts as it starts (CLS 0.2 to 0.05 on the stress document; WBS 8.1.2).
- A performance suite on a generated stress document (`pnpm perf`, WBS 8.1.1): every NFR-04 budget is measured in Chromium with the CPU slowed 4×, in CI too; see `docs/performance.md`.
- Diagram styles (FR-94): `diagram-style: blueprint` in front matter, or `--diagram-style blueprint` on the CLI, draws diagrams and tree charts as white lines on a deep-blue sheet; `classic` stays the default.
- Three gallery styles to choose from (Notebook, Workbench, Showcase); `pnpm gallery:styles` builds all three into `dist/gallery-styles/` (D-119).
- A GitHub Pages workflow for the gallery (WBS 7.3.3), off until the repository variable `DEPLOY_PAGES` is set.
- Edge cases in the gallery (WBS 7.3.2): each of the brief's edge cases built with `--dev`, so its diagnostics show, and the reference sample as a viewer without Dialect shows it. A test checks every fixture still reads in full through plain markdown-it (FR-04).
- The public gallery (WBS 7.3.1): `pnpm build` builds the five samples of the brief with the CLI into `dist/gallery/`, each page showing the sample and then its Markdown source. New samples: a network packet's journey with `via`, and one pass of bubble sort.
- `dialect build notes.md --watch` (WBS 7.2.4): rebuilds on every save and serves a preview on 127.0.0.1 that reloads itself; works with `--site` too. `--port` picks the port.
- CLI options (WBS 7.2.3): `--strict` exits with code 1 when a document has an error; `--dev` shows each page's diagnostics in a panel at its top; `--allow-html` keeps raw HTML, through an allowlist sanitiser.
- `dialect build notes/ --site -o site/` (WBS 7.2.2): a static site with one page per Markdown file, shared runtime files in `_dialect/`, images copied, and links between the Markdown files rewritten to the pages. Works under `script-src 'self'`.
- `dialect build notes.md` (WBS 7.2.1): one self-contained HTML file with the stylesheet, fonts and runtime inlined and a hash-based Content Security Policy; works offline from `file://`. `-o` for the output (`-` for stdout), `--system-fonts` to leave the fonts out. GFM task lists and autolinks. Clear one-line errors and exit code 2 when the input cannot be read or the Markdown engine fails.
- `@dialect-md/remark` (WBS 7.1.2): `dialect(source, { remarkPlugins, rehypePlugins })` compiles a document with unified/remark rendering the prose, GFM included; unsafe URLs are removed after every plugin.
- `@dialect-md/markdown-it` (WBS 7.1.1): `md.use(dialect)` renders trees, page cards, diagrams and animations in `md.render`, with the author's other plugins applied to the prose; diagnostics in `env.dialect` or an `onDiagnostics` callback. It refuses a `validateLink` that lets `javascript:` URLs through.
- Static step lists (WBS 6.3.1): printed and without JavaScript, an animation's steps say which values move and what each step leaves; printing shows the diagram's start state, without controls.
- Speed control (WBS 6.2.7): play an animation at 0.5×, 1× or 2×, changed at any time.
- Off-screen pause (WBS 6.2.6): an animation pauses when its diagram scrolls out of view or its card closes, and waits for Play to continue.
- Reduced motion (WBS 6.2.5): with `prefers-reduced-motion: reduce`, tokens do not travel; each step shows its new values at once with a static highlight, at the same pace and with the same captions.
- Step captions (WBS 6.2.4): the caption of the step on show appears under the controls, and each step's caption is announced to screen readers as it starts; step back and reset say where they went.
- Several animations on one diagram (WBS 6.2.3): a tab for each above the controls; each plays from its own start state, and switching stops the other. A new demo sample shows the fetch and the execution of an instruction on one CPU diagram.
- Playback controls (WBS 6.2.2): under each animated diagram, Play/Pause, Back, Next and Reset buttons and a step count; clicking the drawing plays or pauses. Once finished, Play becomes Replay and starts again from the beginning. On screen the controls replace the written step list.
- Animation player (WBS 6.2.1): tokens travel along their routes as labelled pills, all of a step's tokens setting off and arriving together; each destination shows its new value on arrival with a brief highlight ring, and `highlight` rings an element for the whole step. The diagram's text description keeps its values in step.
- Timeline precompute (WBS 6.1.3): each animation's steps, captions, states and token routes (corner points with keyframe offsets) are worked out at build time and stored in the page as a `data-timeline` attribute, so the browser only replays them.
- Routing (WBS 6.1.2): each transfer's route through the diagram is found at build time, as the shortest along the drawing that respects one-way connections, through any `via` elements in order. Equally short routes, routes only against a one-way connection, no route, and a `via` off every route are reported (DL0601–DL0604). A new demo sample shows each case.
- Animation state rules (WBS 6.1.1): each step's transfers, signals, `set`, `clear` and `highlight` are worked out at build time, with diagnostics for an empty source (DL0605), several values reaching one element (DL0606) and an action overriding a transfer (DL0607). A new demo sample shows a swap and each rule.
- Reserved syntax (WBS 5.4.2): `layout=tree`, `layout=grid`, `at <name>: row, col`, `name[index]` and `{ computed }` values give a "not yet supported" info diagnostic and are drawn as their supported equivalents, so documents that use them keep working when the features arrive.
- Tree chart view (WBS 5.4.3): a tree is now drawn by default as a chart of one node in focus, with its parent above, its children below and a breadcrumb trail; click or use the keyboard to move through it. `layout=outline` keeps the collapsible outline. Printing and pages without JavaScript show the nested list.
- Flow diagrams (WBS 5.4.1): `layout=flow` draws a left-to-right pipeline, with stages in columns and connections that turn once between them. A new demo sample shows the stages of compilation. Containers in a flow diagram are shown as lists, with an info diagnostic (DL0415).
- Lazy diagrams (WBS 5.3.3): off-screen diagrams are not painted until they come near the viewport, without moving the page; printed diagrams are always drawn and scaled to the page width.
- Diagram text alternative (WBS 5.3.2): each drawn diagram is an image named by its caption and described in sentences listing its elements, values and connections.
- Diagrams are drawn as inline SVG in their start state (WBS 5.3.1): containers, components, wires, bus rails and taps with halos and junctions, and value badges from the first bound animation's `start:`. Wide diagrams scroll inside a keyboard-reachable group.
- Diagram label fitting (WBS 5.2.3): long labels wrap inside their element or are cut with "…", keeping the full text; `--system-fonts` layouts measure 15 % wider.
- Bus template routing (WBS 5.2.2): rails in declared order with labels, taps with junctions and arrowheads, and wires that run straight, over the top or under the row, never through an element or a label. A demo sample with wrapped rows (`bus-layout.md`).
- Bus template placement (WBS 5.2.1): components and containers are sized from their labels and placed in aligned rows; labels are measured at build time from the UI font's advance widths.
- Diagram graph model (WBS 5.1.1): elements with containment, directed links and arcs, and buses with taps, shared by layout and routing. `demo/fixtures/network.md`: the two-route network sample.
- No-JS check (WBS 4.3.2): every gallery fixture is tested with JavaScript off in three engines.
- `demo/fixtures/forced-light.md`: a document that forces the light theme.
- Print (WBS 4.3.1): the tree prints fully expanded without controls, card pages print as sections, tables print whole, and colours are always light on paper. An open card no longer prints over the page.
- Tables (WBS 4.2.1): GFM tables get header scopes, row headers (leave the top-left header cell empty), column alignment that works under a strict CSP, and a focusable, labelled area that scrolls sideways with shaded edges when the table is too wide. New `tables.md` fixture.
- Theming (WBS 4.1.2): `theme: light` or `theme: dark` in front matter now forces the scheme for that document and its cards, even inside a page of the other scheme; `docs/theming.md` documents every token. New `forced-theme.md` fixture; visual baseline at 768 px.
- Fonts (WBS 4.1.1): the font subsets are rebuilt reproducibly by `scripts/subset-fonts.py` (99.2 KB, was 109.5 KB, same characters) and checked by a test that reads each font's character map; `pnpm build` also writes `dialect-system-fonts.css`, which loads no font files (`--system-fonts`).
- DL0306 (warning): invisible bidirectional control characters are removed from titles, so a title cannot display in a misleading order (A1-16).
- M1 audit follow-ups: AST and HTML snapshots of every fixture with determinism checks (A1-10); a dead-export check in `pnpm check` (A1-13); edge-case fixtures for diagrams, animations, front matter and attributes (A1-09). The DL0501 suggestion no longer prints a stray fence.
- Inline fallback sections (WBS 3.3.6): duplicate pages show inline as plain sections and orphan pages as collapsed sections where written, with keyboard focus styling; collapsed orphans open for printing.
- Card sizing and transition (WBS 3.3.5): cards with a diagram or table widen to fit it while prose keeps a 72ch measure; the header stays put while the body scrolls. Cards grow from the clicked node and shrink back on close (the sheet slides up on phones); no motion under reduced motion. New `long-page.md` fixture.
- Bottom sheet (WBS 3.3.4): below 640 px a card is a full-height bottom sheet with a grab handle; swipe its header down to dismiss. Touch targets are at least 44 px on touch screens.
- Deep links and history (WBS 3.3.3): `#page=<slug>` opens a card on load; opening a card adds a history entry, so browser Back closes it (or returns to the card below) and Forward reopens it. Links to pages inside cards are copyable `#page=` links.
- Card stack (WBS 3.3.2): nested pages open as cards, from the tree or from links inside their parent card, stacking on top with a Back control; Close and Esc close the whole stack and return focus to the tree item. Tab moves through a card in document order in every engine.
- Card dialog (WBS 3.3.1): a linked tree item opens its page as a modal card (native `<dialog>`): focus moves to the title and stays inside; Esc, the close button or the backdrop close it, and focus returns to the tree item. Card content stays in an inert template until the first open. Browser tests and visual baselines for the open card.
- Tree responsive (WBS 3.2.4): at narrow widths long titles wrap beside their chevron and deep trees scroll inside the tree, never the page; tested at 320 px with visual baselines at 320 and 1280 px.
- Tree collapse and keyboard (WBS 3.2.2, 3.2.3): the WAI-ARIA tree pattern with one tab stop, arrow keys, Home/End and typeahead; items start expanded to the `open=` depth and toggle on click; linked items open their page with click, Enter or Space. New `deep-tree.md` fixture (seven levels, `open=1`, `open=all`, a long title).
- Tree rendering (WBS 3.2.1): linked nodes carry a card icon and become buttons when the runtime loads (click, Enter or Space sends `dl-page-request`); without JavaScript they stay in-page anchors. Browser tests for both modes.
- Browser test harness (WBS 3.1.3): `pnpm e2e` runs Playwright on Chromium, Firefox and WebKit, with guards for CSP violations, off-origin requests and console errors, axe-core WCAG 2.2 AA checks, colour-scheme tests and Linux visual baselines; a CI job runs it on every push. The harness proves itself on deliberate violations.
- Runtime skeleton (WBS 3.1.2): custom elements `dl-tree`, `dl-page`, `dl-diagram` and `dl-animation` upgrade lazily as they near the viewport; `pnpm build` bundles `dist/runtime/dialect.js` (0.7 KB gzipped) with a guard against bundled dependencies, eval, HTML strings and inline styles; the size budget is now enforced for JS and CSS. The gallery loads the runtime under a strict CSP.
- Base token stylesheet (WBS 3.1.1): tokens and fonts now live in `packages/core/styles/`; new `base.css` for the static output; `pnpm build` emits `dist/runtime/dialect.css` (1.8 KB gzipped) with fonts; `pnpm lint:colours` bans hard-coded colours outside the token file (FR-90); light and dark follow the system unless forced (FR-91). The gallery now uses the runtime stylesheet.
- M1 remediation (audit findings A1-01 to A1-08, A1-14): value display through one resolver (`displayText`) with a compiler test for FR-72; lines a diagram or animation cannot use are shown as written (D-059); DL0902 when prose is rendered in pieces, and the placeholder resists entity spelling (D-061); NUL becomes U+FFFD in output; near-linear emphasis processing and bounded suggestions (hostile-input timing tests); animations are a `div` with a visible name (no landmark); gallery focus ring now visible and headings nested correctly; stale docs refreshed.
- Dev gallery (WBS 2.5.2): `pnpm gallery` renders every fixture into `demo/index.html` with source, output and diagnostics, under a strict CSP. New `idPrefix` compile option so several documents can share one page. The static markup no longer creates landmarks (D-057), after an axe-core check.
- Fallback and fuzzing (WBS 2.4.2): a bug in any stage falls back to source with DL0901 (per block, or the whole document as a last resort); fault-injection tests for each stage; a fuzz harness compiling 10 000 mutated fixtures per run (no throw, balanced HTML, spans in range). Fixed: a diagnostic for a missing token at the very end of a file pointed one character past the end.
- `compile(source, host)` (WBS 2.5.1): static HTML for trees (nested lists with `#slug` links), pages (card sections, collapsible orphans, inline duplicates), diagrams (text description) and animations (step list); source fallbacks; one host pass for all prose so reference links work across Dialect blocks (R-18 closed, D-056); every author string escaped; deterministic output.
- Diagnostic formatter (WBS 2.4.1): `file:line:col severity code message` with the suggestion on the next line; deterministic order; control and bidi characters in author text are escaped. Snapshots of every fixture's diagnostics.
- Animation binding (WBS 2.3.3): `for=` resolves to a diagram anywhere in the document (DL0502 with a suggestion), duplicate diagram ids keep the first (DL0412), and unknown element names in animations give DL0503 with a suggestion. New edge-case fixture `animation-binding.md`.
- Duplicate and orphan pages (WBS 2.3.2): DL0302 names both lines and keeps the first page; DL0303 suggests the nearest node title. New edge-case fixtures `duplicate-pages.md` and `orphan-page.md`.
- Link pass, page ↔ node matching (WBS 2.3.1): `link(doc)` links each page to every node with the same matching key in any tree and at any depth, builds unique slugs, and reports repeated linking titles in one tree (DL0304).
- Animation parser (WBS 2.2.5): `start:`, numbered steps and continuation lines; transfers, `~>` signals, `via`, and `set`/`clear`/`highlight`/`caption`; step-order, caption, empty-step and late-start checks (DL0504–DL0512); `{ … }` reserved values; blocks without `for=` render as source (DL0501). A broken item is dropped without losing the rest of its step.
- Diagram parser (WBS 2.2.4): boxes, wires and buses with multi-word and quoted names, containment checks (DL0404, DL0405), connection checks with "did you mean" suggestions (DL0402), and the reserved `layout=tree|grid`, `at` and `name[index]` syntax. New DL0414 (line not understood, D-055).
- Document parser (WBS 2.2.3): `parse(source)` builds the AST with nested pages, page titles (DL0301 when missing) and diagnostics from every stage in source order. New fixture `demo/fixtures/nested-pages.md`.
- Tree parser (WBS 2.2.2): roots, nesting by indent stack, DL0201–DL0205; titles get plain text and matching keys from a small inline reader checked against markdown-it.
- Fence attributes and front matter (WBS 2.2.6): shared `key=value` reader (DL0101–DL0103) and `theme:` (DL0104, DL0105).
- Document scanner (WBS 2.2.1): finds `tree`, `diagram` and `animation` fences, `:::page` containers and front matter with exact positions; checked against markdown-it on generated documents. New diagnostic DL0109 (unclosed code fence).
- CI on GitHub Actions (WBS 2.1.2): checks on Node 24 and 26, size budgets, `pnpm audit` and a licence allowlist.
- Monorepo scaffold (WBS 2.1.1): pnpm workspaces, strict TypeScript, ESLint with project rules, Prettier and Vitest. Node 24+ (D-053).
- `@dialect-md/core` AST, link and timeline types (WBS 1.2.4).
- Specification: grammars, diagnostics catalogue, ADRs 001–006, design system and mock-ups (Phase 2).

[Unreleased]: https://github.com/wsc34/dialect/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/wsc34/dialect/releases/tag/v1.0.0
