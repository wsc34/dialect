# Decision log

| ID | Date | Decision | Source | Notes |
|----|------|----------|--------|-------|
| D-001 | 2026-12-01 | The project and its folder are named **Dialect** (replacing the working name "Interactive Notes"). | User | Answers Phase 0 question H1. npm scope availability (`@dialect/*`) to be checked in Phase 1. |
| D-002 | 2026-12-01 | MVP outputs: CLI → single self-contained HTML file, CLI → static site folder (shared runtime JS/CSS), and the markdown-it adapter. remark adapter = Should. Obsidian plugin = Could, after v1. | User (accepted default) | Phase 0 A1 |
| D-003 | 2026-12-01 | Output works fully offline: everything is inlined or shipped locally, with no network requests at view time. | User (accepted default) | A2 |
| D-004 | 2026-12-01 | Self-host three OFL woff2 subsets (prose, UI/label, monospace), about 100 KB, inlined in single-file mode. `--system-fonts` drops them. | User (accepted default) | A3. Faces are chosen in Phase 2 (design system). |
| D-005 | 2026-12-01 | Primary authors are teachers and students writing revision notes in VS Code or Obsidian and building with the CLI. `--watch` with auto-reload = Should. | User (accepted default) | A4 |
| D-006 | 2026-12-01 | Tooling: Node 20 LTS+, pnpm workspaces, Vitest, Playwright, ESLint + Prettier. | User (accepted default) | A5 |
| D-007 | 2026-12-01 | Multiple trees per document are allowed and render independently. One page can be linked from nodes in several trees. | User (accepted default) | B1 |
| D-008 | 2026-12-01 | Pages may be nested (`::::page` inside `:::page`), but all page titles share one global namespace. A page opened from inside a card stacks on top, with a back control. | User (accepted default) | B2 |
| D-009 | 2026-12-01 | A node at any depth, including the root, can link to a page. | User (accepted default) | B3 |
| D-010 | 2026-12-01 | Duplicate `:::page` title: error diagnostic. The first one wins; later ones render inline as plain sections. | User (accepted default) | B4 |
| D-011 | 2026-12-01 | The same title on several tree nodes is allowed (all open the same page). Info diagnostic if they are in the same tree. | User (accepted default) | B5 |
| D-012 | 2026-12-01 | Title matching is a normalised exact match: trim, collapse whitespace, Unicode NFC, case-insensitive. Numbering is significant. No fuzzy linking; diagnostics suggest the nearest title. | User (accepted default) | B6 |
| D-013 | 2026-12-01 | A page with no matching node: warning diagnostic, rendered inline as a collapsible section where it was written. | User (accepted default) | B7 |
| D-014 | 2026-12-01 | Tree nodes with children are collapsible, expanded to depth 2 by default. `open=all` / `open=<n>` on the fence line. | User (accepted default) | B8 |
| D-015 | 2026-12-01 | Memory with addresses (`name[index]`) is deferred (Could). The syntax is reserved in the grammar now. | User (accepted default) | B9 |
| D-016 | 2026-12-01 | Raw HTML in author Markdown is escaped by default. `--allow-html` passes it through a build-time allowlist sanitiser. | User (accepted default) | B10 |
| D-017 | 2026-12-01 | Diagnostics go to CLI stderr (file:line, message, suggestion). `--strict` gives a non-zero exit on errors. `--dev` adds an in-page panel. Production output never shows diagnostics. | User (accepted default) | B11 |
| D-018 | 2026-12-01 | Cards are modal dialogs (native `<dialog>`, focus trapped, Esc closes, focus returns), opening with a transition from the clicked node. Floating windows = Could, later. | User (accepted default) | C1. Settles the brief's "card / floating window" wording. |
| D-019 | 2026-12-01 | One card stack: a card opened from a card stacks on top with a back control. No side-by-side cards in the MVP. | User (accepted default) | C2 |
| D-020 | 2026-12-01 | Deep links: `#page=<slug>` opens the card on load; browser Back closes it. | User (accepted default) | C3 |
| D-021 | 2026-12-01 | Below 640 px the card is a full-height bottom sheet with a close button and swipe-down to dismiss. Touch targets ≥ 44 × 44 px. | User (accepted default) | C4 |
| D-022 | 2026-12-01 | Card max width 72 ch for prose; diagrams may extend to 960 px. Body scrolls; header and close control stay fixed. | User (accepted default) | C5 |
| D-023 | 2026-12-01 | A transfer copies the value; the source keeps it. `clear` empties an element explicitly. | User (accepted default) | D1 |
| D-024 | 2026-12-01 | Several transfers reaching one destination in one step: all are shown arriving; the destination holds the first-listed value; info diagnostic. A non-state-changing "signal" arrow (e.g. `~>`) is to be proposed in Phase 2. | User (accepted default) | D2. Refines the locked rule "on arrival, the destination holds the value" for the conflict case only. |
| D-025 | 2026-12-01 | A transfer against a one-way bus/wire direction is an error diagnostic. Routing follows declared directions only; `<->` is two-way. | User (accepted default) | D3 |
| D-026 | 2026-12-01 | Element values are shown as a small monospace badge on the element, flashing on arrival. Empty elements show no badge. | User (accepted default) | D4 |
| D-027 | 2026-12-01 | Default step: 900 ms travel + 300 ms hold. `duration=` on the fence line overrides it. Speed control 0.5× / 1× / 2× = Should. | User (accepted default) | D5 |
| D-028 | 2026-12-01 | Clicking the diagram plays all steps; clicking again pauses. Step forward/back buttons move one step at a time. | User (accepted default) | D6 |
| D-029 | 2026-12-01 | After finishing, the next click resets to `start:` and replays. A Reset button returns to the start state without playing. Step back restores the previous state instantly. | User (accepted default) | D7 |
| D-030 | 2026-12-01 | Optional `caption` per step; otherwise a caption is generated. Shown under the diagram and announced in the live region. | User (accepted default) | D8 |
| D-031 | 2026-12-01 | A diagram can have several animations, each with its own named control group. | User (accepted default) | D9 |
| D-032 | 2026-12-01 | Accessibility target: WCAG 2.2 AA, axe-core clean in CI. | User (accepted default) | E1 |
| D-033 | 2026-12-01 | Browsers: last two versions of Chrome, Edge, Firefox, Safari (desktop and iOS), plus Firefox ESR. Without JS, output degrades to readable static HTML. | User (accepted default) | E2 |
| D-034 | 2026-12-01 | Dark mode follows `prefers-color-scheme`; front matter `theme: light` or `theme: dark` forces it. | User (accepted default) | E3 |
| D-035 | 2026-12-01 | Print expands everything: full tree, each page as a section after the tree, diagrams in the start state followed by a numbered list of steps. | User (accepted default) | E4 |
| D-036 | 2026-12-01 | Reduced motion: tokens don't travel; each step changes values instantly with a highlight; live-region text unchanged. | User (accepted default) | E5 |
| D-037 | 2026-12-01 | Theming via documented CSS custom properties (design tokens). One default theme, light and dark. No JS theming API. | User (accepted default) | F1 |
| D-038 | 2026-12-01 | Per-document theme presets = Could, later. Front matter `theme: <name>` is reserved. | User (accepted default) | F2 |
| D-039 | 2026-12-01 | Zero runtime dependencies in the browser bundle (vanilla TS + Web Components). Build-time deps allowed, each justified in an ADR. | User (accepted default) | G1 |
| D-040 | 2026-12-01 | Runtime budget: ≤ 30 KB gzipped JS and ≤ 12 KB gzipped CSS, excluding fonts. | User (accepted default) | G2 |
| D-041 | 2026-12-01 | CSP: works under `script-src 'self'` (site) or a hash-based policy (single file). No `unsafe-eval`, no `unsafe-inline` scripts, no inline `style=""` attributes. | User (accepted default) | G3 |
| D-042 | 2026-12-01 | Licence: MIT. | User (accepted default) | H2 |
| D-043 | 2026-12-01 | Demo hosted on GitHub Pages, deployed by GitHub Actions from `main`. | User (accepted default) | H3 |
| D-044 | 2026-12-01 | Local git repository initialised (first commit `5c54caa`). Creating a GitHub remote is the user's step. | User (accepted default) | H4 |
| D-045 | 2026-12-01 | No fixed deadline for M1–M7. WBS estimates are for planning only. | User (accepted default) | H5 |
| D-046 | 2026-12-02 | **Gate 1 passed.** `docs/requirements.md` approved as drafted, including assumptions AS-1 to AS-8, the NFR-04 performance budgets, NFR-09 (deterministic output) and the FR-15 diagnostic codes. | User ("approve all") | Phase 1 starts. |
| D-047 | 2026-12-02 | npm naming (OQ-2) finding: no packages are published under `@dialect`, but whether the org name is registered cannot be checked without an npm account. Unscoped `dialect` is taken (v1.0.4). `dialect-md` and `@dialect-md/*` are free. Plan: the user tries to create the npm org `dialect`; if refused, use `@dialect-md/*`. Not needed until WBS 8.3.2 (release). | Claude (registry check) | Action for the user before M7; it does not block earlier work. |
| D-048 | 2026-12-02 | **Gate 2 passed.** `docs/wbs.md`, `docs/risks.md` and `docs/traceability.md` approved as drafted, including the milestone order changes (tokens in M2, dev gallery builder in M1). | User ("approve") | Phase 2 starts. The user was advised to claim the npm org soon, ideally before WBS 2.1.1, so package names are settled before they reach code. |
| D-049 | 2026-12-02 | Page nesting convention: the docs recommend making the **outer** fence longer (`::::page` around `:::page`), as `remark-directive` and `markdown-it-container` expect. Dialect's scanner matches closers by exact colon count, so it also accepts the reverse. | Claude (proposed, WBS 1.2.1) | Refines the example in D-008 (which showed the inner fence as longer); D-008's substance (nesting allowed, one global title namespace) is unchanged. Needs approval at Gate 3. |
| D-050 | 2026-12-02 | Signal arrow (OQ-1): adopt `~>` for tokens that travel and highlight their destination without changing state. Keep `demo/fixtures/aqa-7517.md` unchanged; use `~>` in demo sample 2 and recommend it in the syntax guide. | Claude (proposed, WBS 1.2.3) | Needs approval at Gate 3. See `docs/spec/grammar-animation.md` §4. |
| D-051 | 2026-12-02 | **Gate 3 passed.** Approved: grammars and diagnostics catalogue (`docs/spec/`), AST types, ADRs 001–006 (now accepted), D-049 (page nesting), D-050 (`~>` signal arrow), the font choice (Source Serif 4 + Atkinson Hyperlegible Next and Mono, 109.5 KB), the design system and the mock-ups. | User ("approve") | M1 starts at WBS 2.1.1. |
| D-052 | 2026-12-02 | npm packages are published under the scope **`@dialect-md`**: `@dialect-md/core`, `@dialect-md/markdown-it`, `@dialect-md/remark`, `@dialect-md/cli`. The CLI command stays `dialect`. | User (created the npm org `dialect-md`) | Resolves OQ-2 and closes R-14. Supersedes the plan in D-047. |
| D-053 | 2026-12-02 | Minimum Node version is **24** for tooling and the CLI (`engines: >=24`). CI tests Node 24 and 26. Tools move to current versions: ESLint 10, TypeScript 6.0 (the newest typescript-eslint supports), Vitest 5. | User (asked at WBS 2.1.1) | Amends D-006 and NFR-11. Node 20 reached end of life in April 2026, and Vitest 5 needs Node 22.12+. The user chose 24 over 22. |
