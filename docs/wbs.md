# Dialect: work breakdown structure and plan

Status: **draft for Gate 2** (2026-12-02)
Inputs: `docs/requirements.md` (approved at Gate 1, D-046), `docs/project-brief.md`.
Related: `docs/risks.md` (risk register), `docs/traceability.md` (requirement → package → test).

Estimates are in ideal engineer-days and are for planning only (D-045).

## 1. Roles

One engineer (Claude) does all of the work. Roles show which kind of skill and review each package needs.

| Code | Role | Responsible for |
|------|------|-----------------|
| TL | Tech lead | Plans, ADRs, gates, audits coordination |
| CE | Core engineer | Parser, AST, link pass, layout, routing, timelines (`packages/core`, build-time) |
| FE | Front-end engineer | Browser runtime, components, CSS |
| DS | Designer | Tokens, type, visual spec, mock-ups, screenshot review |
| QA | Quality and accessibility | Test harnesses, axe-core, keyboard and screen-reader checks, fuzzing, performance |
| RE | Release engineer | Tooling, CI, packaging, CLI distribution, GitHub Pages |

## 2. Milestones

| Milestone | Content | Effort (d) | Exit gate |
|-----------|---------|-----------:|-----------|
| **G2** | Phase 1 plan (this document, risks, traceability) | 1.5 | Gate 2: user approves the plan |
| **G3** | Phase 2 specification: grammars, AST types, ADRs, design system, mock-ups | 10.5 | Gate 3: user approves the spec |
| **M1** | Core parser, AST and link pass, with diagnostics; dev gallery builder | 16 | M1 report and audit |
| **M2** | Tree and page cards (runtime skeleton, browser test harness) | 13.5 | M2 report and audit |
| **M3** | Tables and design system (fonts, full tokens, print for prose) | 5.5 | M3 report, audit, light/dark screenshots |
| **M4** | Diagram language and bus layout (plus flow template) | 14 | M4 report, audit, screenshots |
| **M5** | Animation engine | 13.5 | M5 report, audit, screenshots |
| **M6** | Adapters, CLI and demo site | 12 | M6 report and audit |
| **M7** | Hardening and release | 10.5 | Full release audit, v1.0.0 |
| | Gate reports and audits (1.3.1, spread across M1–M7) | 3.5 | |
| | **Total** | **98** | Add about 15 % contingency → about 113 days |

### Order and float

The M1–M7 order follows the brief, with two changes:

- **The design tokens start in M2 (3.1.1), not M3.** Tree and card components need real tokens to be built and screenshotted properly. M3 then completes the token set, fonts and theming docs.
- **A dev gallery builder comes in M1 (2.5.2).** The Definition of Done requires a demo sample for every package, so samples must be buildable long before the real CLI arrives in M6.

## 3. Critical path

The dependency chain with no float runs through the specification, the core, the diagram and the animation engine:

```
1.2.1–1.2.5 spec → 2.1.1 scaffold → 2.2.1 scanner → 2.2.4 diagram parser → 2.2.5 animation parser
→ 2.3.3 binding → 5.1.1 graph model → 5.2.1 placement → 5.2.2 rails and taps → 5.3.1 SVG renderer
→ 6.1.2 routing → 6.1.3 timeline precompute → 6.2.1 player → 6.2.2 controls → 7.1.1 markdown-it adapter
→ 7.2.1 CLI single file → 7.3.1 gallery samples → 8.1.1 stress tests → 8.1.2 performance fixes
→ 8.4.1 release audit → 8.4.2 release
```

Critical-path effort: about 37 days of the 98.

- **Float:** M2 (tree and cards) and M3 (tables and design system) depend only on M1 and the runtime skeleton. They could be built in parallel with M4, but with one engineer they run in order. That is the safest order: it finds problems with the runtime, CSP and accessibility early, on simpler components.
- **Highest schedule risk:** bus layout (5.2.x) and routing/timing (6.1.2–6.2.1). See R-01, R-02 and R-03 in `docs/risks.md`. Both are prototyped as a spike during Phase 2 (1.2.5), so the ADRs rest on evidence.

## 4. Work breakdown structure

Columns: **Est** = estimate in days; **Deps** = packages that must be done first. "AC" means the acceptance criteria of the named requirements in `docs/requirements.md`. Every package must also meet the Definition of Done (section 6).

### 1.0 Project management and specification

| ID | Package | Deliverable | Owner | Est | Deps | Acceptance criteria |
|----|---------|-------------|-------|----:|------|---------------------|
| 1.1.1 | WBS and plan | `docs/wbs.md` (WBS, dictionary, milestones, critical path, DoD) | TL | 1 | — | Covers every Must and Should FR/NFR; user approves at Gate 2 |
| 1.1.2 | Risks and traceability | `docs/risks.md`, `docs/traceability.md` | TL | 0.5 | 1.1.1 | Includes the 6 risks the brief names; every FR/NFR maps to a package and a test |
| 1.2.1 | Grammar: tree and page | EBNF in `docs/spec/grammar-tree-page.md`, with valid and invalid examples | CE | 1 | G2 | Each example is marked valid or invalid with the expected diagnostic; covers FR-02, FR-03, FR-05, FR-20 |
| 1.2.2 | Grammar: diagram | EBNF in `docs/spec/grammar-diagram.md` | CE | 1 | G2 | Covers FR-50, FR-51, the reserved FR-54/FR-57 syntax and `layout=` |
| 1.2.3 | Grammar: animation | EBNF in `docs/spec/grammar-animation.md`, including the signal-arrow proposal (OQ-1) | CE | 1 | 1.2.2 | Covers FR-60 and every item form; OQ-1 is resolved with a recommendation |
| 1.2.4 | AST schema and diagnostics catalogue | `packages/core/src/ast.ts` (types only), `docs/spec/diagnostics.md` | CE | 1.5 | 1.2.1–1.2.3 | Types compile under strict mode; the value union allows a mock `expr` kind (FR-72); every diagnostic code is listed with an example |
| 1.2.5 | ADRs, with spikes | `docs/adr/001`–`006`: parser approach (OQ-5), rendering technology, bus layout engine, animation technology (OQ-4), first adapters, build-time dependencies | TL | 2 | 1.2.4 | Each ADR lists the options, the decision and the consequences; the layout and animation ADRs cite a throwaway spike (Safari included) |
| 1.2.6 | Design system | `docs/design/tokens.md` (colour, type, spacing, radius, elevation, motion), font pairing (OQ-3), visual spec | DS | 2 | G2 | All colour pairs meet AA in both themes (contrast table); fonts are OFL and their subset sizes ≤ 120 KB in total |
| 1.2.7 | Mock-ups | Static HTML/SVG mock-ups of the tree, a card, a table, the bus diagram and a mid-animation frame, in light and dark | DS | 2 | 1.2.6 | User approves at Gate 3 |
| 1.3.1 | Gate reports and audits | A status report and `docs/audits/M<n>-audit.md` for each milestone, run by an independent subagent | TL/QA | 3.5 | each milestone | Each finding has a severity, evidence and fix status; no open high or critical finding at a gate |

### 2.0 M1: core parser, AST and link pass, with diagnostics

| ID | Package | Deliverable | Owner | Est | Deps | Acceptance criteria |
|----|---------|-------------|-------|----:|------|---------------------|
| 2.1.1 | Monorepo scaffold | pnpm workspaces (through corepack), TS strict, ESLint + Prettier, Vitest; lint rules for the core–adapter boundary and for banning `eval`, `Function` and `innerHTML` | RE | 1 | G3 | `pnpm i && pnpm check` passes on a clean clone; a deliberate rule break fails the check (NFR-10, NFR-11) |
| 2.1.2 | CI pipeline | GitHub Actions: lint, types, unit tests, size check, `npm audit`, licence check, on Node 24 and 26 (D-053) | RE | 1 | 2.1.1 | A green run; a failing test makes the run red (NFR-06, NFR-11, NFR-13) |
| 2.2.1 | Document scanner | Finds page directives and Dialect fences in the Markdown, with source positions, without depending on any host | CE | 1.5 | 2.1.1 | Positions are exact for every fixture; nested directives work; parsing the scanner's output back gives the original input (round-trip test) |
| 2.2.2 | Tree parser | Tree AST from `tree` fences | CE | 1 | 2.2.1 | AC of FR-20; node titles stripped of inline Markdown (AS-5) |
| 2.2.3 | Page directive parser | Page AST with nesting and the global namespace | CE | 1 | 2.2.1 | AC of FR-02 |
| 2.2.4 | Diagram parser | Diagram AST: elements, boxes, wires, buses, directions; reserved syntax | CE | 1.5 | 2.2.1 | AC of FR-50; FR-51 parsing; reserved syntax parses (FR-54, FR-57) |
| 2.2.5 | Animation parser | Animation AST: start state, steps, transfers, actions | CE | 1.5 | 2.2.4 | AC of FR-60 (parsing parts) |
| 2.2.6 | Front matter and fence attributes | Attribute parser shared by all fences; front matter | CE | 0.5 | 2.2.1 | AC of FR-03, FR-05 (parsing) |
| 2.3.1 | Tree node link resolution | Title normalisation; page ↔ node links across all trees | CE | 1 | 2.2.2, 2.2.3 | AC of FR-10, FR-11 |
| 2.3.2 | Duplicate and orphan pages | Error and warning handling, with inline fallback marked in the AST | CE | 0.5 | 2.3.1 | AC of FR-12, FR-13 (diagnostics) |
| 2.3.3 | Animation binding and element checks | `for=` resolution, duplicate ids, undeclared elements | CE | 1 | 2.2.4, 2.2.5 | AC of FR-14, FR-51 (diagnostics) |
| 2.4.1 | Diagnostic model | Diagnostic type, codes, edit-distance suggestions, formatter | CE | 1 | 2.1.1 | AC of FR-15; formatter output matches FR-16's format |
| 2.4.2 | Fallback and fuzzing | Each broken block falls back to its source text; property-based fuzz harness | QA | 1.5 | 2.3.x, 2.5.1 | AC of FR-18, NFR-08 |
| 2.5.1 | Render pipeline skeleton | Static HTML renderer for all node types (no interactivity yet); escaping; deterministic output | CE | 1.5 | 2.3.x | AC of FR-06, NFR-09; reference sample renders as readable static HTML |
| 2.5.2 | Dev gallery builder | A script that renders `demo/fixtures/*.md` into `demo/index.html`, with source beside output | RE | 0.5 | 2.5.1 | The gallery shows every fixture; it is replaced by the CLI in 7.3.1 |

### 3.0 M2: tree and page cards

| ID | Package | Deliverable | Owner | Est | Deps | Acceptance criteria |
|----|---------|-------------|-------|----:|------|---------------------|
| 3.1.1 | Base token stylesheet | Token CSS (light and dark) and base layout from 1.2.6 | FE/DS | 1 | 1.2.6, 2.5.1 | AC of FR-91; colour lint rule active (FR-90) |
| 3.1.2 | Runtime skeleton | Custom-element registration, lazy upgrade, runtime bundle build, size check in CI | FE | 1 | 2.5.1 | Bundle budget enforced (NFR-02); no runtime dependencies (NFR-03) |
| 3.1.3 | Browser test harness | Playwright on Chromium, Firefox and WebKit; axe-core; visual-regression baseline; CSP and network-block helpers | QA | 1 | 3.1.2 | Harness runs in CI; a deliberate axe violation fails it (NFR-01, NFR-05, NFR-07) |
| 3.2.1 | Tree rendering and no-JS fallback | Tree HTML; linked nodes as buttons that are anchors without JS | FE | 1 | 3.1.2 | AC of FR-21; FR-93 for trees |
| 3.2.2 | Tree collapse | Collapse and expand, default depth, `open=` | FE | 1 | 3.2.1 | AC of FR-22 |
| 3.2.3 | Tree keyboard | WAI-ARIA tree pattern | FE/QA | 1.5 | 3.2.2 | AC of FR-23 |
| 3.2.4 | Tree responsive | Wrapping and an inner scroll container | FE | 0.5 | 3.2.1 | AC of FR-24 |
| 3.3.1 | Card dialog | `<dialog>` card, focus trap and return, lazy `<template>` content | FE | 1.5 | 3.2.1 | AC of FR-30 (except the transition), FR-35 |
| 3.3.2 | Card stack | Stacked cards, back control | FE | 1 | 3.3.1 | AC of FR-31 |
| 3.3.3 | Deep links | `#page=` slugs, history integration | FE | 1 | 3.3.1 | AC of FR-32 |
| 3.3.4 | Mobile bottom sheet | Bottom-sheet layout, swipe-down, target sizes | FE | 1.5 | 3.3.1 | AC of FR-33 |
| 3.3.5 | Card sizing and transition | Width rules, sticky header, open transition from the node | FE/DS | 1 | 3.3.1 | AC of FR-34; FR-30 transition, skipped under reduced motion |
| 3.3.6 | Inline fallback sections | Duplicate and orphan pages rendered inline (collapsible) | FE | 0.5 | 2.3.2, 3.1.2 | AC of FR-12, FR-13 (rendering) |

### 4.0 M3: tables and design system

| ID | Package | Deliverable | Owner | Est | Deps | Acceptance criteria |
|----|---------|-------------|-------|----:|------|---------------------|
| 4.1.1 | Fonts | Subset woff2 files, licences, `@font-face`, `--system-fonts` handling in the renderer | DS/RE | 1 | 1.2.6 | AC of FR-87 (renderer part); font budget in NFR-02 |
| 4.1.2 | Full token set and theming docs | Every component styled from tokens; `docs/theming.md`; forced theme from front matter | DS/FE | 1.5 | 3.1.1 | AC of FR-90, FR-91, FR-05 |
| 4.2.1 | Tables | Table styling, header scopes, alignment (as classes: the host emits `style="text-align:…"`, which a strict CSP blocks; found in 3.3.5), scroll region | FE | 1 | 3.1.1 | AC of FR-40 |
| 4.3.1 | Print (prose) | Print stylesheet for the tree, pages and tables | FE | 1 | 3.3.x, 4.2.1 | FR-92 for everything except diagrams (diagram part in 6.3.1) |
| 4.3.2 | No-JS check | No-JS tests for every component built so far | QA | 0.5 | 3.x | AC of FR-93 (non-diagram parts) |
| 4.4.1 | Design review | Light and dark screenshots of every component, with design notes | DS | 0.5 | 4.1–4.3 | Shown at the M3 gate (NFR-15) |

### 5.0 M4: diagram language and bus layout

| ID | Package | Deliverable | Owner | Est | Deps | Acceptance criteria |
|----|---------|-------------|-------|----:|------|---------------------|
| 5.1.1 | Diagram graph model | Elements, containment, a directed connection graph (wires and buses) | CE | 1 | 2.3.3 | Graph tests for the reference sample and the network fixture |
| 5.2.1 | Bus layout: placement | Places components inside boxes and sizes the boxes | CE | 2 | 5.1.1, 1.2.5 | Deterministic; no overlapping elements in any fixture |
| 5.2.2 | Bus layout: rails and taps | Bus rails in declared order, taps, arrowheads, labels | CE | 2 | 5.2.1 | AC of FR-52 |
| 5.2.3 | Label fitting | Wrapping and truncation; bounding-box overlap tests; the `--system-fonts` width table with its 15 % margin (ADR 003, D-077) | CE | 1.5 | 5.2.2 | AC of FR-58 |
| 5.3.1 | SVG renderer and value badges | SVG output from the layout; start-state badges | FE | 1.5 | 5.2.2 | AC of FR-56; golden SVG snapshot of the reference sample |
| 5.3.2 | Diagram text alternative | Generated accessible name and description | FE/QA | 1 | 5.3.1 | AC of FR-55 |
| 5.3.3 | Lazy diagrams | Diagram built on visibility or card open | FE | 0.5 | 5.3.1, 3.1.2 | AC of FR-59 |
| 5.4.1 | Flow template | `layout=flow` | CE | 1.5 | 5.2.3 | AC of FR-53 |
| 5.4.3 | Tree chart view | `layout=chart` (default) tree: focus, parent and children as HTML buttons laid out by CSS, with connector lines drawn by the runtime in an SVG behind them (D-092); breadcrumb; drill-down runtime with keyboard and live region; `layout=outline` option. When the default changes, rewrite the FR-21 to FR-24 tests to name `layout=outline` fixtures, so they keep their subject (A2-17); make the typeahead's 500 ms buffer injectable, so its test does not depend on the wall clock (A2-16) | CE/FE | 2.5 | 5.2.3, 5.3.1, 3.2.4, 3.3.2 | AC of FR-25 |
| 5.4.2 | Reserved-syntax diagnostics | "Not yet supported" info diagnostics | CE | 0.5 | 2.2.4 | AC of FR-54, FR-57 |

### 6.0 M5: animation engine

| ID | Package | Deliverable | Owner | Est | Deps | Acceptance criteria |
|----|---------|-------------|-------|----:|------|---------------------|
| 6.1.1 | State model | Value union, step state machine, copy/set/clear, same-destination rule | CE | 1.5 | 2.3.3 | AC of FR-63, FR-64, FR-72 |
| 6.1.2 | Routing | Shortest directed path, `via`, ambiguity and wrong-direction errors | CE | 2 | 5.2.2, 6.1.1 | AC of FR-62 |
| 6.1.3 | Timeline precompute | Route geometry, lengths, per-step states, generated captions, serialised timeline | CE | 2 | 6.1.2 | AC of FR-71; FR-68 caption text; FR-60 (empty step) |
| 6.2.1 | Player | Token motion (per the ADR), shared start time, arrive together, hold, arrival highlight | FE | 2 | 6.1.3, 5.3.1 | AC of FR-65, FR-73 |
| 6.2.2 | Playback controls | Click to play and pause; buttons for play/pause, step forward/back, reset; replay. Before controls go into cards, widen the card's focus list (`FOCUSABLE` in `cards.ts`): `iframe`, `[contenteditable]`, `audio`/`video[controls]`, only a `details`'s first `summary`, and skip natively focusable elements with `tabindex="-1"` (A2-11) | FE/QA | 1.5 | 6.2.1 | AC of FR-66 |
| 6.2.3 | Multiple animations | Named control groups per diagram | FE | 1 | 6.2.2 | AC of FR-61 |
| 6.2.4 | Live-region captions | Caption display and announcement | FE/QA | 0.5 | 6.2.2 | AC of FR-68 |
| 6.2.5 | Reduced motion | Instant step mode | FE | 0.5 | 6.2.1 | AC of FR-69 |
| 6.2.6 | Off-screen pause | IntersectionObserver; pause on card close | FE | 0.5 | 6.2.1 | AC of FR-70 |
| 6.2.7 | Speed control | 0.5×, 1×, 2× | FE | 0.5 | 6.2.2 | AC of FR-67 |
| 6.3.1 | Diagram print and no-JS step list | Start-state SVG plus a numbered list of steps, each showing the value that moves and the state after it (A1-21) | FE | 0.5 | 6.1.3 | FR-92 and FR-93 (diagram parts) |
| 6.3.2 | Timing accuracy tests | Browser tests of arrival times across the 3 engines | QA | 1 | 6.2.1 | Timing AC of FR-65 on Chromium, Firefox and WebKit |

### 7.0 M6: adapters, CLI and demo site

| ID | Package | Deliverable | Owner | Est | Deps | Acceptance criteria |
|----|---------|-------------|-------|----:|------|---------------------|
| 7.1.1 | markdown-it adapter | `packages/markdown-it`; URL validation (`javascript:` and similar) stated in ADR 005's host contract and covered by adapter tests (A1-15) | CE | 1.5 | M5 | AC of FR-81; FR-01 spec examples |
| 7.1.2 | remark adapter (Should) | `packages/remark` | CE | 1.5 | 7.1.1 | AC of FR-82 |
| 7.2.1 | CLI: single file | `dialect build file.md`; inlining; CSP hash; errors thrown by the host's Markdown engine give a clear message and a non-zero exit (A1-20) | RE | 1.5 | 7.1.1 | AC of FR-84; FR-87 (CLI part) |
| 7.2.2 | CLI: site mode | `--site`; shared assets; link rewriting | RE | 1.5 | 7.2.1 | AC of FR-85 |
| 7.2.3 | CLI options | `--strict`, `--dev` panel, `--allow-html` sanitiser | RE/FE | 1.5 | 7.2.1 | AC of FR-16, FR-17, FR-07 |
| 7.2.4 | Watch mode (Should) | `--watch` with a preview server and auto-reload | RE | 1 | 7.2.2 | AC of FR-86 |
| 7.3.1 | Gallery samples 1–5 | AQA 7517, fetch-decode-execute, network packet, bubble sort, pipeline; gallery built by the CLI | DS/CE | 2 | 7.2.1 | AC of FR-88 for samples 1–5 |
| 7.3.2 | Edge-case and degradation samples | Every edge case in brief §8, plus the library-disabled view | QA | 1 | 7.3.1 | AC of FR-04; FR-88 for the edge cases |
| 7.3.3 | Pages deployment | GitHub Actions workflow to GitHub Pages | RE | 0.5 | 7.3.1 | Gallery deploys from `main` (needs the user to create the GitHub remote) |

### 8.0 M7: hardening and release

| ID | Package | Deliverable | Owner | Est | Deps | Acceptance criteria |
|----|---------|-------------|-------|----:|------|---------------------|
| 8.1.1 | Stress and performance suite | Stress-document generator; automated measurements; CLS and TBT of a long document while the deferred runtime holds its card pages, also in M4's smoke test (A2-15) | QA | 1.5 | M6 | Measures every NFR-04 figure and records it in the audit |
| 8.1.2 | Performance fixes | Fixes for any missed budget (time-boxed) | FE/CE | 2 | 8.1.1 | AC of NFR-04, NFR-02 |
| 8.2.1 | Security hardening | XSS corpus across every syntax position; CSP tests for both output modes | QA | 1.5 | M6 | AC of NFR-06 |
| 8.2.2 | Accessibility and browser audit | Screen-reader pass (NVDA; VoiceOver if available), including the tree's `aria-owns` structure (D-066); real Safari and iOS check, including swipe-to-dismiss with real touch input (A2-09) | QA | 1.5 | M6 | AC of NFR-05, NFR-07 |
| 8.3.1 | Documentation | Syntax guide, diagnostics reference, API, theming, CLI, CHANGELOG | TL | 2 | M6 | AC of NFR-14 |
| 8.3.2 | Licences and packaging | `THIRD_PARTY_NOTICES`, package metadata, npm name (D-047); `exports` point at `dist` with types, not `src` (A1-19) | RE | 0.5 | 8.3.1 | AC of NFR-13; package names confirmed |
| 8.4.1 | Release audit | Full independent audit against every requirement (brief §7) | QA | 1 | 8.1–8.3 | No open high or critical findings |
| 8.4.2 | Release v1.0.0 | Tag, CHANGELOG, `npm publish --dry-run`, user approval to publish | RE | 0.5 | 8.4.1 | User approves publishing |

## 5. WBS dictionary

One entry per package: its scope, and what it leaves out.

**1.0 Project management and specification**
- **1.1.1** Builds the WBS, milestones, critical path and DoD. Excludes the risk register and traceability matrix (1.1.2).
- **1.1.2** The risk register, plus the traceability matrix mapping each FR/NFR to packages and planned tests. Updated at every gate.
- **1.2.1** A formal grammar for `:::page`, the tree mini-language, fence attributes and front matter. Excludes parser code.
- **1.2.2** A formal grammar for diagrams, including reserved `layout=` values, `at:` placement and `name[index]`.
- **1.2.3** A formal grammar for animations, plus a recommendation on a signal arrow (OQ-1).
- **1.2.4** The TypeScript AST types (no logic) and the diagnostics catalogue. This is the contract between parser, link pass and renderer.
- **1.2.5** Six ADRs. Bus layout and token motion are prototyped as throwaway spikes, which are deleted after the decision.
- **1.2.6** Design tokens, the font pairing and the visual spec. Excludes CSS implementation (3.1.1, 4.1.2).
- **1.2.7** Static mock-ups for Gate 3. These are reference images, not production code.
- **1.3.1** At each milestone: a status report, the gallery update and the independent audit. A recurring package.

**2.0 M1: core**
- **2.1.1** Workspace and tooling only; no product code. Adds the lint rules that enforce the engineering conventions.
- **2.1.2** CI for checks that exist by M1. Browser jobs are added in 3.1.3, deployment in 7.3.3.
- **2.2.1** Finds extension blocks in Markdown and keeps exact positions for diagnostics. Does not parse prose: hosts or the CLI handle prose.
- **2.2.2** Parses tree fences. Excludes linking (2.3.1).
- **2.2.3** Parses `:::page` containers and nesting.
- **2.2.4** Parses diagram structure. Excludes layout (5.2.x).
- **2.2.5** Parses animation steps and actions. Excludes routing and state (6.1.x).
- **2.2.6** Parses fence attributes and YAML front matter.
- **2.3.1** Normalises titles and links pages to tree nodes.
- **2.3.2** Detects duplicate and orphan pages and marks them for inline rendering.
- **2.3.3** Binds animations to diagrams and checks every element reference.
- **2.4.1** The shared diagnostic type, the codes, suggestions and the stderr formatter.
- **2.4.2** Fallback behaviour for broken blocks, and the fuzz harness that guards it.
- **2.5.1** Renders the linked AST to static, escaped, deterministic HTML. Interactivity comes later.
- **2.5.2** A temporary gallery builder so every package can add a demo sample. Retired by 7.3.1.

**3.0 M2: tree and cards**
- **3.1.1** First real stylesheet, built from the tokens. Excludes fonts (4.1.1).
- **3.1.2** The shared browser runtime: custom elements, lazy upgrade, bundling and the size check.
- **3.1.3** The Playwright, axe-core and visual-regression harness, used by every later package.
- **3.2.1** Tree markup with plain and linked nodes; the no-JS anchors.
- **3.2.2** Collapsing and the default expansion depth.
- **3.2.3** Full keyboard support for the tree.
- **3.2.4** Small-screen tree layout.
- **3.3.1** The card dialog and its focus management; lazy content.
- **3.3.2** The card stack for nested pages.
- **3.3.3** URL hash deep links and history behaviour.
- **3.3.4** The bottom-sheet card on small screens.
- **3.3.5** Card dimensions, scrolling and the open transition.
- **3.3.6** Inline rendering of duplicate and orphan pages.

**4.0 M3: tables and design system**
- **4.1.1** Font subsets, licences and the system-font option.
- **4.1.2** Completes the token set across components; theming documentation.
- **4.2.1** Accessible, responsive tables.
- **4.3.1** Print stylesheet for everything except diagrams.
- **4.3.2** No-JS checks for every component built so far.
- **4.4.1** Screenshot review for the M3 gate.

**5.0 M4: diagrams**
- **5.1.1** The graph that layout and routing share.
- **5.2.1** Placement of components and boxes. Excludes buses.
- **5.2.2** Bus rails, taps, arrowheads and bus labels.
- **5.2.3** Label wrapping and truncation, with overlap tests.
- **5.3.1** The SVG renderer and value badges.
- **5.3.2** Text alternatives for diagrams.
- **5.3.3** Lazy diagram building.
- **5.4.1** The flow (pipeline) template.
- **5.4.2** Diagnostics for reserved syntax that is not implemented yet.
- **5.4.3** The tree chart view (D-069, D-092): the brief's planned "tree" template. Nodes are HTML buttons laid out by CSS, so titles wrap at any width without build-time measurement; the runtime draws the parent-to-children connectors (stem, rails, spine, taps) in an SVG behind them and redraws them on resize. Children sit in wrapping rows, or a column at narrow widths.

**6.0 M5: animation**
- **6.1.1** The pure state machine that steps apply to. No timing.
- **6.1.2** Route finding over the directed graph.
- **6.1.3** Build-time timeline: routes, lengths, states and captions, serialised for the runtime.
- **6.2.1** The runtime player that moves tokens and enforces the timing rule.
- **6.2.2** The playback controls and their keyboard behaviour.
- **6.2.3** Several animations on one diagram.
- **6.2.4** Captions and the live region.
- **6.2.5** The reduced-motion mode.
- **6.2.6** Pausing off-screen and in closed cards.
- **6.2.7** The speed control.
- **6.3.1** Diagram output for print and no-JS.
- **6.3.2** Cross-engine timing tests.

**7.0 M6: adapters, CLI, demo**
- **7.1.1** The markdown-it plugin.
- **7.1.2** The remark plugin (Should).
- **7.2.1** The CLI's single-file build.
- **7.2.2** The CLI's static-site build.
- **7.2.3** The CLI's strict, dev and allow-html options.
- **7.2.4** Watch mode and preview server (Should).
- **7.3.1** Gallery samples 1–5, now built by the CLI.
- **7.3.2** Edge-case samples and the library-disabled view.
- **7.3.3** Automatic deployment to GitHub Pages.

**8.0 M7: hardening and release**
- **8.1.1** The stress document and performance measurements.
- **8.1.2** A time-boxed buffer for performance fixes.
- **8.2.1** Final security pass.
- **8.2.2** Final accessibility and real-browser pass.
- **8.3.1** User and API documentation.
- **8.3.2** Licence notices, package metadata and names.
- **8.4.1** The full independent release audit.
- **8.4.2** The release itself, after the user approves.

## 6. Definition of Done

A work package is done only when all of these are true:

1. **Acceptance criteria met:** every AC listed for the package passes.
2. **Tests:** new code has unit tests. AST and HTML changes have snapshot tests. User-facing behaviour has Playwright tests (from 3.1.3 on). The whole suite passes.
3. **Types and lint clean:** `tsc --noEmit` and ESLint report nothing, and no rule is disabled without a comment that gives the reason.
4. **Boundaries kept:** the core imports no adapter; no new runtime dependency (or an ADR exists for it).
5. **Security:** author content reaching output is escaped or sanitised and covered by a test. No `eval`, `new Function`, author `innerHTML` or inline styles.
6. **Accessibility checked:** axe-core reports no violations on the affected samples; keyboard use is tested; reduced motion is respected where motion exists.
7. **Budgets kept:** the bundle size check passes.
8. **Docs updated:** the relevant docs, the decision log (for any decision) and the CHANGELOG.
9. **Demo sample added:** the gallery has a sample showing the package's behaviour, or an existing sample is extended.
10. **Reference sample still correct:** `demo/fixtures/aqa-7517.md` renders and behaves as specified.
11. **Traceability updated:** `docs/traceability.md` names the actual test files.
12. **Committed:** one commit for the package, with its WBS ID in the message.
