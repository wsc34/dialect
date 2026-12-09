# M1 audit: core parser, AST, link pass, diagnostics, render skeleton, fallback and fuzzing, dev gallery

- **Date:** 2026-12-02
- **Auditor:** independent subagent, no build context
- **Scope:** WBS 2.1.1–2.5.2 at commit `5c0d809` (working tree clean)

## Method

1. Read `CLAUDE.md`, the brief (§1 locked decisions, §7 auditing), `docs/requirements.md`, `docs/wbs.md` (M1 packages, Definition of Done), `docs/risks.md`, `docs/decision-log.md`, `docs/traceability.md`, ADRs 005 and 006, and `docs/spec/diagnostics.md`.
2. Ran `pnpm check` with `COREPACK_ENABLE_DOWNLOAD_PROMPT=0`: **exit code 0** (typecheck, ESLint, lint-rule proofs, Prettier, 19 test files with 221 tests and no type errors, size budgets, licences). Ran `pnpm audit --audit-level high`: no known vulnerabilities. Checked CI history with `gh run list`.
3. Read all of `packages/core/src/compile.ts`, `render/html.ts`, `render/blocks.ts`, `format.ts` and `front-matter.ts`, and read the tests behind 14 traceability rows.
4. Built the core with `pnpm build` and ran my own throwaway scripts from a temp folder outside the repo:
   - an XSS probe with 24 hostile documents covering every syntax position;
   - a random fuzz loop: 170 000 documents over 4 seeds, mixing generated lines, random code points and mutated fixtures;
   - pathological-size and deep-nesting inputs;
   - a compile check of the renderer with a mock `expr` value kind;
   - a regeneration of the gallery into the temp folder, diffed against `demo/index.html`;
   - a headless Chrome check of the gallery focus style.
5. Checked `git log --oneline` against the one-commit-per-package rule.

Severity scale: **Blocker** (must fix before the gate closes), **Major** (fix before M2 work builds on it), **Minor** (fix during M2), **Note** (record or watch). Mapped to the brief's scale, Blocker = critical, Major = high, Minor = medium, Note = low. Every finding below is **Open**: this audit changes no code.

## Verdict

**Pass with conditions.**

I found no XSS, no crash, no unbalanced output and no boundary violation, even with adversarial input. `pnpm check` and CI are green. Two Major findings must be fixed before M2 builds on them (A1-01, A1-02). The Minor findings are mostly gaps in evidence and process, plus two build-time performance cliffs.

| Severity | Count |
|----------|------:|
| Blocker | 0 |
| Major | 2 |
| Minor | 12 |
| Note | 7 |

## Findings

| ID | Severity | Area | Finding | Evidence | Recommendation | Status |
|----|----------|------|---------|----------|----------------|--------|
| A1-01 | Major | Locked decision / traceability (FR-72) | The static renderer reads `Value.text` directly, so adding a value kind (the locked "computed expression later" rule) **does** require changing the renderer. The FR-72 type test marked ✓ cannot catch this, because it compiles only `ast.ts` and never the renderer. | `render/blocks.ts:119` (`s.value.text`), `:149` (`i.what.text`), `:155` (`assignment.value.text`). `tsconfig.typetests.json:4` includes only `packages/*/src/ast.ts`. I compiled `src/index.ts` and `render/blocks.ts` with a mock `expr` kind added through `ValueKinds` and got 3 errors, e.g. `blocks.ts(119,97): error TS2339: Property 'text' does not exist on type 'Value'`. | Route all value display through one core function (e.g. a `displayText(value)` resolved before rendering, or the renderer consuming resolved text as the timeline does). Extend the type test so it compiles the **whole** core `src` with the augmentation; FR-72's acceptance criterion says the renderer must compile unchanged. | Open |
| A1-02 | Major | Accessibility (gallery, WCAG 2.4.7) | The gallery removes the visible focus indicator. `:focus-visible` uses `outline: 3px solid var(--dl-focus-ring)`, but `--dl-focus-ring` is a **box-shadow** list, so the declaration is invalid at computed-value time and the outline becomes `none`. This overrides the browser's default ring on every link and on the focusable `<pre>` source panes. | `demo/gallery.css:21-23`; `docs/design/tokens.css:159` (`--dl-focus-ring: 0 0 0 2px var(--dl-paper), 0 0 0 4px var(--dl-accent)`). Headless Chrome 2026 on a link and a `pre[tabindex=0]`: `matches :focus-visible = true`, `outline-style = none`. | Use `box-shadow: var(--dl-focus-ring)` (plus an `outline: 2px solid transparent` for forced-colours mode), or a separate colour token for the outline. Add a test that fails when focus is invisible, using the browser harness (3.1.3). | Open |
| A1-03 | Minor | Accessibility / D-057 | Each animation renders as `<section aria-label="…">`. A `section` with an accessible name is a **region landmark**, which D-057 says the static output must not create. The D-057 test misses it, because it looks only for `nav/main/aside/header/footer` and `aria-labelledby=`. Default names ("Animation 1") repeat across documents on one page, which is the axe problem D-057 meant to avoid. | `render/blocks.ts:130`; `test/compile.test.ts:180`; `demo/index.html` has `<section class="dl-animation" aria-label="Animation 1">`. | Use a `div` with a visible heading or caption instead (the runtime can add `role="group"` later). Extend the test to reject `<section[^>]*aria-label`. | Open |
| A1-04 | Minor | Accessibility (gallery) | The gallery's heading structure is broken. Each fixture's own `<h1>` (and its page `<h2>`s) sits under the gallery's `<h3>Output…</h3>`, so the page has 6 `h1`s and jumps from h3 to h1. | `scripts/build-gallery.mjs:53`, `:76`; `demo/index.html` has `<h1>AQA 7517 reference sample` after `<h3>Output (static, no JavaScript)`. | Shift document headings down in the gallery (a host option, or render each output in its own `iframe`/`article` with a note), or accept it and record the decision with the reason. | Open |
| A1-05 | Minor | Robustness / performance | Title parsing is **quadratic** on emphasis-delimiter runs: a title of `*a_` × 40 000 takes 2.9 s in the core and 46 ms in markdown-it. Orphan-page suggestions are O(pages × nodes × length²): 3 000 orphans against 3 000 nodes takes 31 s. Both are build-time only, but NFR-04 sets a 3 s build budget, and author content is untrusted. | My scripts: `*a_`×5k/10k/20k/40k gives 51/184/721/2913 ms (tree title) against 11/14/23/46 ms (markdown-it). 3 000×3 000 orphan suggestions: 30 811 ms. `src/suggest.ts:30-42` runs a full Levenshtein per candidate, with only a length pre-filter. | Make the inline delimiter pass linear (as CommonMark's `process_emphasis` with openers-bottom), and add a time-budget test with a long hostile title. Cap the suggestion work (e.g. stop after N candidates, or use a bounded Levenshtein that exits once `d > limit`). | Open |
| A1-06 | Minor | Robustness / FR-18 | A broken line inside a diagram or animation is dropped from the output, not shown as source. Production output hides diagnostics (D-017), so readers silently lose content. A step whose only item is broken renders as "pause". | Input `1: <svg onload=1> -> B` renders as `<li>pause</li>` (DL0511). `wire <script>…` gives "Diagram of nothing" (DL0414, D-055). FR-18: "Each broken block falls back to its source text". | Keep the dropped line's text visible in the static output (e.g. a "not understood" list item with the escaped source), or record explicitly that line-level recovery overrides FR-18's wording. | Open |
| A1-07 | Minor | Robustness / R-18 | Authors can defeat the one-pass prose rendering by writing the placeholder with an entity (`d&#108;blockmarker0`). The token check looks at the source, not the rendered output, so the core silently falls back to per-chunk rendering, and reference links across blocks break again (R-18). There is no diagnostic. This is not a security issue, because the fallback is safe. | `src/compile.ts:224`, `:251-256`; my probe `placeholderSpoof` returns `proseFallback: true`. | Choose the token so that it also does not appear in `host.renderBlocks(source)` output, or use a token that cannot survive entity decoding. Emit an info diagnostic whenever `proseFallback` is true. | Open |
| A1-08 | Minor | Output validity / NFR-08 | U+0000 in titles and names is copied raw into the HTML, which is an HTML parse error. markdown-it replaces it with U+FFFD in prose; the core does not. About 2 % of my fuzz documents produced NUL in the output. The fuzz test checks only tag balance, not validity, so it cannot see this. | Probe `rtl`: `<span class="dl-node">\0x</span>`. Fuzz: 999 of 50 000 outputs contained U+0000. | Replace U+0000 with U+FFFD in `text()`/`attr()` (`render/html.ts:10`), or in the scanner as CommonMark does. Add an assertion for this to the fuzz test. | Open |
| A1-09 | Minor | Definition of Done (demo sample) | Several M1 packages have no gallery sample showing their behaviour: 2.2.2 (deep tree, 5+ levels), 2.2.4 (long labels, reserved syntax), 2.2.5 (empty step, `~>`), 2.2.6 (front matter, bad attributes) and 2.4.2 (broken block → source fallback). The gallery has 5 fixtures; brief §8 lists parser-level edge cases that M1 could already show. | `demo/fixtures/` holds `aqa-7517`, `animation-binding`, `duplicate-pages`, `nested-pages` and `orphan-page`. | Add fixtures for these, so each also becomes a diagnostics snapshot and a fuzz seed. | Open |
| A1-10 | Minor | Definition of Done (tests) | There are no AST snapshot tests (DoD item 2: "AST and HTML changes have snapshot tests"); `core/snapshots/aqa-7517.ast.test.ts` is still planned under FR-02. NFR-09's acceptance criterion says "two builds of **every** fixture", but the test checks only `aqa-7517` once, in one process. | `docs/traceability.md:19`, `:96`; `test/compile.test.ts` (`is deterministic (NFR-09)`). `__snapshots__/` has `html/aqa-7517.html` only. | Add an AST snapshot (with spans) for every fixture, and loop the determinism test over all fixtures. | Open |
| A1-11 | Minor | Process (commits) | The "one commit per package" rule was broken 4 times: 2.1.1 (3 commits), 2.1.2 (3), 2.2.1 (2) and 2.4.1 (2). 2.4.1 was first committed with CI red (an ESLint `no-control-regex` failure), so `pnpm check` cannot have passed before that commit. It was fixed 2 minutes later. | `git log --oneline` (`9172731`, `59970fe`, `cb3f629`; `2753f2e`, `3091d7a`, `4259711`; `4ee288e`, `2ad57bb`; `6868406`, `84bbad3`). `gh run view 46800791741`: `45:5 error Unexpected control character(s) in regular expression`. | Amend the rule to allow follow-up fix commits with the same WBS ID, or squash before pushing. Run `pnpm check` immediately before each commit. | Open |
| A1-12 | Minor | Evidence (accessibility) | D-057 and the CHANGELOG say an axe-core check was run on the gallery, but the repo has no script, report or output for it, so DoD item 6 is not reproducible for M1. | `docs/decision-log.md` D-057; `CHANGELOG.md:8`; no axe dependency or script in `package.json` or `scripts/`. | Commit the axe run (even a one-off script with its output), or record the result in the gate report. Automate it in 3.1.3. | Open |
| A1-13 | Minor | Code quality (NFR-10) | The dead-export check (`ci:dead-exports`, NFR-10, owned by M1 packages 2.1.1 and 2.1.2) is not implemented. It is not in `pnpm check` or CI, and no later package is planned for it. | `docs/traceability.md:97`; `package.json` scripts; `.github/workflows/ci.yml`. | Add a dead-export check (e.g. knip or ts-prune) to `pnpm check`, or reassign NFR-10's dead-code criterion to a named package. | Open |
| A1-14 | Minor | Docs consistency | Several docs are stale or contradict each other: `traceability.md` and `risks.md` still say "draft for Gate 2", and traceability says its paths are "planned names". `CLAUDE.md:16` still says "Open risk R-18 … must be solved in 2.5.1", although R-18 is closed. D-057 and the gallery text say the runtime semantics arrive in **M3**, but the WBS puts the tree and cards in **M2**. Catalogue DL0104 means "front matter malformed or never closed", but `front-matter.ts:33` also uses DL0104 for "`theme` has no value". | Lines cited. | Refresh the status lines at the gate; fix the milestone references; give the empty-theme case its own code, or widen the DL0104 text in the catalogue. | Open |
| A1-15 | Note | Security (host contract) | Prose URL safety (`javascript:`, `vbscript:`, `data:`) depends entirely on the host. markdown-it's default `validateLink` blocks them (verified: every variant, including entity-encoded and reference-style, came out as plain text), but `MarkdownHost` and ADR 005 state only the raw-HTML requirement. | `src/compile.ts:30-33`; ADR 005 line 50. | State URL validation as part of the host contract in ADR 005, and cover it in the adapter tests (7.1.x) and the XSS corpus (8.2.1), especially for remark. | Closed in WBS 7.1.1 (ADR 005 amendment, D-108) |
| A1-16 | Note | Security (display spoofing) | Bidi override characters (U+202E and others) in titles reach the HTML unchanged. Terminal output escapes them correctly. In the browser they can visually reorder a node or page title. | Probe `rtl`: `R`U+202E`` in the output. | Consider a DL warning for bidi controls in titles and names, or wrapping titles in `<bdi>` in the runtime. | Open |
| A1-17 | Note | Robustness (depth) | Very deep nesting hits recursion limits: about 3 000 nested pages, 5 000 nested boxes, a 5 000-level tree or 10 000 unclosed pages. The fallback works as designed (DL0901, block shown as source, balanced HTML). | My `deep` script. | Acceptable. Optionally cap nesting depth with a normal diagnostic instead of relying on DL0901. | Open |
| A1-18 | Note | Runtime readiness | Page ids start with a digit (`id="4-7-fundamentals…"`). This is valid HTML, but `querySelector('#4-7…')` throws. | `__snapshots__/html/aqa-7517.html`. | In M2, use `getElementById` or `CSS.escape` everywhere. Add a lint rule or test. | Open |
| A1-19 | Note | Packaging | `packages/core/package.json` `exports` points at `./src/index.ts`, and the gallery imports `dist/` by path. | `packages/core/package.json`. | Fix before 7.x/8.3.2 (exports to `dist`, with types). | Open |
| A1-20 | Note | Robustness (host errors) | `compile` deliberately rethrows errors from the host's Markdown engine. This is documented and tested. | `src/compile.ts:60-62`; `fault-injection.test.ts` "passes on errors thrown by the host itself". | The CLI (7.2.x) must catch these and exit non-zero with a clear message (FR-16). | Closed in WBS 7.2.1 (D-110) |
| A1-21 | Note | Reference sample (static form) | The static step list says "MAR → Main Memory; read: CU → Main Memory" but never shows the value that moves (`0`) or the state after each step. That is expected for M1, since values in motion arrive in M5 and the no-JS step list in 6.3.1. | `__snapshots__/html/aqa-7517.html`. | Make sure 6.3.1 shows the moving value and the resulting state per step. | Closed in WBS 6.3.1 (D-105) |

## Checked and fine

**Scope and Definition of Done**
- All 15 M1 packages (2.1.1–2.5.2) have commits with their WBS ID, CHANGELOG entries and tests. Apart from A1-09 to A1-13, each meets its listed acceptance criteria.
- `pnpm check` exits 0 locally. CI is green on Node 24 and 26 for the last 4 pushes, and the supply-chain job (`pnpm audit --audit-level high`, licence allowlist) is green. Shipped dependencies: 0. Font budget: 109.4 KB of 120 KB.
- `demo/index.html` is current: regenerating it from the committed script and fixtures gives byte-identical output.

**Traceability: spot-checked rows whose tests exist and test the claim**
- FR-10: the NFC/NFD test really uses `é` against `é` (checked the bytes); numbering is significant; there is no fuzzy linking.
- FR-11: root node, depth 5, two trees, and the same title twice in one tree, with exactly one DL0304.
- FR-12: one error naming both lines; the first page wins; the duplicate is rendered inline.
- FR-13: the warning text and suggestion match the acceptance criterion exactly; rendered as `<details>`.
- FR-14: missing `for=` with a suggestion, duplicate id with the first winning, unknown element; unbound animations render as source.
- FR-15 and FR-16: format snapshots of every fixture; catalogue sync of code and severity (over 50 codes); control and bidi characters escaped in terminal output.
- FR-18: fault injection through module mocks for the scanner, tree parser, title, link pass and renderer. Nothing is injected into production code.
- FR-20: 6-level tree, mixed markers, inconsistent indent (DL0204), tabs.
- FR-50 and FR-51: 7 elements, 2 wires and 3 buses; quoted names; long label; typo → DL0402.
- FR-60: the reference sample has 4 steps, and step 2 has 2 transfers; every item form; empty step (DL0508).
- FR-06: the escaping test covers prose, tree and page titles, diagram title and names, wire, animation name, start value and caption.
- NFR-08: the fuzz test really runs `numRuns: 10_000` (about 1 s, because each fixture is under 1.5 KB) and checks no throw, no DL0901, balanced HTML and spans in range.

**Locked decisions and engineering rules**
- Every import in `packages/core/src` is relative and inside the package. There is no markdown-it, sanitize-html, adapter or Node built-in import. `packages/core/package.json` has no dependencies.
- ESLint enforces the boundary, and `scripts/check-lint-rules.mjs` proves each rule fires (adapter by name and by path, markdown-it, `eval`, `new Function`, `innerHTML`, `insertAdjacentHTML`, inline `style`).
- There is no `eval`, `new Function`, `innerHTML`, `style=`, `eslint-disable`, `@ts-ignore` or `any` in `packages/core/src`.
- TypeScript is strict, with `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature` and related flags (`tsconfig.base.json`).

**Security: tried and held**
- Every author string goes through `text()` or `attr()` (`render/html.ts`). Ids and slugs are generated from `[a-z0-9-]` and checked again by `ident()`.
- My 24-case XSS probe found no live tag, no event-handler attribute, no odd quote count inside a tag and no `javascript:`/`vbscript:`/`data:` URL. It covered:
  - tree titles with HTML, code spans and links;
  - page titles in card, orphan and duplicate form;
  - quoted diagram names with `\"`, `&` and `</ul>`;
  - bus labels, `via`, `set`, `highlight` and `clear`, transfer labels, captions and start values;
  - `id=`, `layout=`, `open=`, `duration=` (including `1e400` and `NaN`), `for=`, `name=` and `title=`;
  - fence info strings, front matter, broken blocks, nested-page closers in prose, entity-encoded `javascript:` and reference-style links.
- Attribute values outside the allowed set are rejected to defaults (DL0102) and never echoed.
- Gallery: strict CSP meta (`default-src 'none'`, no script), no inline styles or handlers, source and diagnostics escaped.
- Terminal output: C0, DEL, C1 and bidi controls in file names, messages and suggestions are escaped as `\u{…}`.

**Robustness**
- My own fuzz loop ran 170 000 documents over 4 seeds, mixing random code points, CR/CRLF, NUL, BOM, U+2028, entities, HTML fragments and every construct. Results: 0 throws, 0 unbalanced outputs, 0 spans out of range (diagnostics and the whole AST, including `related`), 0 DL0901.
- The NFR-04-sized stress document (300 nodes, 60 pages, 30 diagrams, 30 animations) compiles in 15 ms.
- Huge single lines (1 MB title, 100 000 quotes, 50 000 brackets or backticks) and 20 000 steps all stay under 200 ms.

**Reference sample**
- `aqa-7517.md` compiles with 0 diagnostics and no prose fallback.
- Exactly one tree node is a link (4.7), and it points at the page's id.
- The page holds the paragraph, the GFM table, the diagram description (CPU containing CU, PC, MAR, MDR and CIR; Main Memory; 2 wires and 3 buses) and the 4-step animation bound to that diagram (900 ms travel, 300 ms hold).
- The output is deterministic and matches the committed HTML snapshot.

**Process**
- Decisions D-049 to D-057 are recorded for every M1 choice I found: page nesting, `~>`, DL0414, one prose pass, the host interface and no landmarks.
- R-18 was found, mitigated and closed with a test (a reference link defined after a Dialect block and inside a page).

**Accessibility (static output)**
- Trees are nested lists, linked nodes are real `<a href>`, orphans use native `<details>`/`<summary>` (keyboard operable), and diagrams are `<figure>` with a `<figcaption>` and text lists.
- Gallery: skip link, `lang`, a labelled `<nav>`, `<main>`, scrollable source panes that are focusable and labelled.
- Gallery-specific colour pairs (`--dl-danger` on `--dl-surface-sunk`: 5.68 light and 6.09 dark) pass AA. `pnpm contrast` reports that all token pairings pass.

## Open risks for M2

- **R-05 (XSS):** escaping holds in the static renderer. The runtime's DOM building (M2) is the next exposure; keep the `innerHTML` ban and add the XSS corpus early.
- **R-09 (CSP):** the static output is clean, and A1-02 shows that CSS token misuse can slip through without browser tests. 3.1.3 should include focus visibility and CSP-violation checks.
- **New (A1-05):** quadratic paths on hostile input, against the NFR-04 build budget. Suggest adding this to the risk register.
- **R-12 (self-review bias):** A1-01 is a ✓ traceability row whose test did not test the claim. Suggest that gate reviews check that each ✓ test exercises the named component, not just the type or module next to it.

## Follow-up (2026-12-02, after the gate)

The user approved the gate on a "fix first, then M2" basis (D-058).

| ID | Status | Resolution |
| --- | --- | --- |
| A1-01 | Fixed | `displayText` in `src/values.ts` is the only code that reads a value's kind; the renderer calls it. `test/types/value-resolver.test.ts` compiles the whole core with a mock `expr` kind and requires errors in `values.ts` only (D-060). |
| A1-02 | Fixed | `demo/gallery.css` draws focus with `box-shadow: var(--dl-focus-ring)` plus a transparent outline for forced colours. A browser test for visible focus comes with the harness (3.1.3). |
| A1-03 | Fixed | Animations render as `<div class="dl-animation">` with a visible `<p class="dl-animation-name">`. The D-057 test now also rejects named sections and `role="region"`, over three fixtures. |
| A1-04 | Fixed | The gallery shifts each document's headings down three levels, so the page has one `h1` and no skipped levels. |
| A1-05 | Fixed | Emphasis uses a delimiter stack with "openers bottom" (`*a_` × 40 000: well under 1 s). Suggestions use a bounded Levenshtein, compare at most 500 candidates each, and share a budget of 50 000 comparisons per pass (3 000 orphans against 3 000 nodes: about 120 ms, was 31 s); after that, diagnostics have no "did you mean". `test/robustness/hostile-input.test.ts` checks timings and agreement with markdown-it. |
| A1-06 | Fixed | Lines dropped by DL0401, DL0402, DL0414, DL0503 or DL0511 are listed as written under "Not understood" in the figure or step list (D-059). |
| A1-07 | Fixed | If the split fails, the placeholder is chosen again to avoid the rendered output too, and DL0902 reports any remaining fallback (D-061). |
| A1-08 | Fixed | `text()` and `attr()` replace U+0000 with U+FFFD; tested. |
| A1-09 | Done | Done in M2: fixtures `deep-tree`, `diagram-edge-cases` (long labels, reserved syntax, DL0401 with dropped lines), `animation-edge-cases` (empty step, `~>`, reversed arrow, gap, computed value), `front-matter-and-attributes` (front matter, DL0101–DL0103, DL0107, DL0501 source fallback), plus `long-page`. |
| A1-10 | Done | Done in M2: `packages/core/test/snapshots.test.ts` snapshots the AST and HTML of every fixture and checks each twice in one run; CI compares the committed snapshots on Node 24 and 26. |
| A1-11 | For the user | Process rule: allow follow-up fix commits with the same WBS ID, or keep strict one-commit packages. `pnpm check` is now run with its real exit code before each commit. |
| A1-12 | Recorded | Gallery check (Playwright, axe-core 4, Chromium): after the fixes, the only rule flagged is `empty-table-header` (minor), from the reference sample's own empty header cell, which must stay unchanged; no dark-theme contrast violations; keyboard reaches the skip link first and every source pane in Chromium, Firefox and WebKit. Automated in 3.1.3. |
| A1-13 | Done | Done in M2: `scripts/check-dead-exports.mjs` (TypeScript compiler API, self-test) in `pnpm check`; 40 unused exports made module-local. |
| A1-14 | Fixed | Status lines in `traceability.md`, `risks.md` and `CLAUDE.md` refreshed; milestone references now say M2 for trees and cards; DL0104 covers a key with no value. |
| A1-15 to A1-21 | M2 plan | Notes carried into the relevant packages: host URL validation in ADR 005 and adapter tests; bidi controls in titles; depth caps; `getElementById` / `CSS.escape` for digit-leading ids; `exports` to `dist`; CLI catches host errors; 6.3.1 shows values in motion. |
| A1-19 | Fixed in WBS 8.3.2 (D-126) | Published `exports` point at `dist`, with type declarations, through `publishConfig` (the workspace keeps `src` for development); the gallery is built by the CLI (D-114). `scripts/pack-smoke.mjs` installs the packed packages and uses them, in CI. |
