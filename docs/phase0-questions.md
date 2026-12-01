# Phase 0: clarifying questions

Status: **answered 2026-12-01: all defaults accepted** (recorded as D-002 to D-045 in `docs/decision-log.md`)

Each question has a recommended default. Reply "accept all", or accept all except the IDs you want to change, e.g. "accept all except C3: floating windows; H2: Apache-2.0".
Answers will be recorded in `docs/decision-log.md` and folded into `docs/requirements.md`.

## A. Targets and delivery

| ID | Question | Recommended default |
|----|----------|---------------------|
| A1 | Which outputs are in the MVP? | **CLI → single self-contained HTML file** and **CLI → static site folder** (shared runtime JS/CSS), plus the **markdown-it adapter**. remark adapter = Should. Obsidian plugin = Could, after v1. |
| A2 | Must output work fully offline (no CDN)? | **Yes.** Everything is inlined or shipped locally. No network requests at view time. |
| A3 | Fonts: self-host a chosen pairing, or use system fonts? | **Self-host three OFL-licensed woff2 subsets** (a prose face, a UI/label face, a monospace for values), about 100 KB total, inlined in single-file mode. CLI flag `--system-fonts` to drop them. |
| A4 | Who are the authors and where do they write? | **Teachers and students writing revision notes in VS Code or Obsidian**, building with the CLI. A `--watch` mode with auto-reload is a Should. |
| A5 | Node and tooling? | **Node 20 LTS+, pnpm workspaces, Vitest, Playwright, ESLint + Prettier.** |

## B. Syntax edge cases

| ID | Question | Recommended default |
|----|----------|---------------------|
| B1 | Multiple trees per document? | **Allowed.** Each renders independently. One page can be linked from nodes in several trees. |
| B2 | Pages nested inside pages (`::::page` inside `:::page`)? | **Allowed, but titles share one global namespace.** Nesting is only for authoring convenience. Opening a page from inside a card stacks the new card on top, with a back control. |
| B3 | Can a node at any depth link to a page? | **Yes, any depth**, including the root. |
| B4 | Two `:::page` blocks with the same title? | **Error diagnostic.** The first one wins; the second renders inline as a plain section so its content isn't lost. |
| B5 | The same title on two tree nodes? | **Allowed** (both open the same page), with an info diagnostic if they are in the same tree. |
| B6 | How strictly must titles match? | **Normalised exact match:** trim, collapse internal whitespace, Unicode NFC, case-insensitive. Numbering is part of the title and must match. No fuzzy linking, but the diagnostic suggests the nearest title ("did you mean …?"). |
| B7 | A `:::page` with no matching node: where does it go? | **Warning diagnostic, and render it inline as a collapsible section** where it was written, so nothing is silently lost. |
| B8 | Trees: collapsible, and how expanded by default? | **Nodes with children are collapsible; expanded to depth 2 by default.** Optional `open=all` / `open=1` on the fence line. |
| B9 | Memory with addresses (`Main Memory[0]`) in the MVP? | **Later (Could).** Reserve the `name[index]` syntax in the grammar now, so it is a non-breaking addition. |
| B10 | Raw HTML inside author Markdown? | **Escaped by default.** Opt-in `--allow-html` passes it through a build-time allowlist sanitiser. |
| B11 | Where are diagnostics shown? | **CLI stderr** (file:line, message, suggestion), with a non-zero exit code on errors under `--strict`. With `--dev`, also an in-page diagnostics panel. Production output never shows them. |

## C. Card behaviour

| ID | Question | Recommended default |
|----|----------|---------------------|
| C1 | Modal or floating/draggable window? | **Modal dialog** (native `<dialog>`, focus trapped, Esc closes, focus returns to the node), opening with a transition from the clicked node. Floating/draggable windows = Could, later. |
| C2 | Several cards open at once? | **One stack:** a card opened from inside a card stacks on top with a back control. No side-by-side cards in the MVP. |
| C3 | Deep-link via URL hash? | **Yes.** `#page=<slug>` opens the card on load. Browser Back closes the card. |
| C4 | Mobile and touch? | **Below 640 px, the card becomes a full-height bottom sheet**, with a close button and swipe-down to dismiss. Touch targets are at least 44 × 44 px. |
| C5 | Card size? | **Max width 72 ch for prose; diagrams may extend to 960 px.** The card body scrolls; the header and close control stay put. |

## D. Diagram and animation semantics

| ID | Question | Recommended default |
|----|----------|---------------------|
| D1 | Does a transfer **copy** or **move** the value? | **Copy.** The source keeps its value (matches registers). A `clear` action empties an element explicitly. |
| D2 | Two transfers arriving at the **same destination in one step** (the reference sample's step 2: `0` and `read` both reach Main Memory). What does it hold? | **Both are shown arriving; the destination holds the first-listed value** (the data, by convention), and an info diagnostic is emitted. A dedicated "signal" arrow that does not change state (e.g. `~>`) is proposed for Phase 2. |
| D3 | Transfer against a one-way bus/wire direction (e.g. `Main Memory -> MAR` over `address: MAR -> Main Memory`)? | **Error diagnostic.** Routing only follows declared directions; `<->` is two-way. |
| D4 | Where is an element's value shown? | **A small monospace value badge on the element**, flashing briefly on arrival. Empty elements show no badge. |
| D5 | Default step duration? | **900 ms of travel + 300 ms hold** for the arrival highlight. Override per animation with `duration=1.5s` on the fence line. Speed control 0.5× / 1× / 2× = Should. |
| D6 | Clicking the diagram: play everything, or one step per click? | **Play all steps.** Clicking again pauses. Step forward and back buttons step one at a time. |
| D7 | Replay and reset? | **When finished, the next click resets to the `start:` state and replays.** A separate Reset button returns to the start state without playing. Step back restores the previous state instantly. |
| D8 | Captions per step? | **Optional `caption` action per step.** With no caption, one is generated ("Step 2: 0 moves MAR → Main Memory; read moves CU → Main Memory"). The caption is shown under the diagram and announced in the live region. |
| D9 | Can one diagram have several animations? | **Yes.** Each `animation for=cpu` gets its own named control group under the same diagram (needed for sample 2, fetch-decode-execute). |

## E. Accessibility, browsers, modes

| ID | Question | Recommended default |
|----|----------|---------------------|
| E1 | Accessibility target? | **WCAG 2.2 AA**, with axe-core clean in CI. |
| E2 | Browser support? | **Last two versions of Chrome, Edge, Firefox and Safari (desktop and iOS), plus Firefox ESR.** No IE or legacy Edge. Without JS, everything degrades to readable static HTML. |
| E3 | Dark mode? | **Follows `prefers-color-scheme`.** Authors can force it with `theme: light|dark` in front matter. |
| E4 | Print / PDF? | **Print expands everything:** the tree is fully open, each page prints as a section after the tree, and diagrams print in the start state followed by a numbered text list of the steps. |
| E5 | Reduced motion? | **Tokens don't travel.** Each step changes values instantly with a highlight, and the live-region text is unchanged. |

## F. Theming

| ID | Question | Recommended default |
|----|----------|---------------------|
| F1 | Can authors customise colours and fonts? | **Yes, via documented CSS custom properties** (the design tokens). Ship one default theme with light and dark variants. No JS theming API. |
| F2 | Per-document theme presets? | **Could, later.** Front matter `theme: <name>` is reserved now. |

## G. Security and dependencies

| ID | Question | Recommended default |
|----|----------|---------------------|
| G1 | Runtime dependency policy? | **Zero runtime dependencies** in the browser bundle (vanilla TS + Web Components). Build-time deps (markdown-it, etc.) are allowed, each justified in an ADR. |
| G2 | Bundle budget? | **≤ 30 KB gzipped JS and ≤ 12 KB gzipped CSS** for the runtime, excluding fonts. |
| G3 | CSP target? | **Works under `script-src 'self'` (static site) or a hash-based policy (single file). No `unsafe-eval`, no `unsafe-inline` for scripts**, and no inline `style=""` attributes in output. |

## H. Project, licence, hosting

| ID | Question | Recommended default |
|----|----------|---------------------|
| H1 | Final name? | **Answered: Dialect** (D-001). npm packages under a scope, e.g. `@dialect/core`, `/markdown-it`, `/cli`; scope availability is checked in Phase 1, with a fallback such as `dialect-md` if it is taken. |
| H2 | Licence? | **MIT.** |
| H3 | Demo hosting? | **GitHub Pages, deployed by GitHub Actions** from `main`. |
| H4 | Repository: this folder is not a git repo yet. Can I run `git init` now and commit the scaffold? | **Yes, init locally now.** Creating a GitHub remote is a separate step you control. |
| H5 | Time/effort expectations for the MVP (M1–M7)? | **No fixed deadline.** Estimates in the WBS are for planning only. |
