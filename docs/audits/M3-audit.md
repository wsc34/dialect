# M3 audit: tables and design system

- **Milestone:** M3 (WBS 4.1.1–4.4.1), plus the M2 remediation (`86a4045`, `af1fc44`, `57af83a`: A2-01 to A2-08)
- **Date:** 2026-12-03
- **Auditor:** independent subagent, no build context
- **Commit audited:** `d117dec` (last code commit), with `ca3b567` (visual baselines only, landed during the audit) at HEAD. The working tree was clean before and after the audit.

## Method

1. Read `CLAUDE.md`, the brief (§1 locked decisions, §6 aesthetic quality), `docs/requirements.md` (FR-05, FR-13, FR-21, FR-40, FR-87, FR-90–FR-93, NFR-02, NFR-05, NFR-12, NFR-15), `docs/wbs.md` (§4.0 and the Definition of Done), `docs/traceability.md`, `docs/decision-log.md` (D-074 to D-081), `docs/theming.md`, `docs/design/design-system.md`, `docs/design/review/M3/README.md` and its screenshots, `docs/risks.md` and `docs/audits/M2-audit.md`.
2. Read the code in scope: `render/tables.ts`, `compile.ts`, `title.ts`, `inline.ts`, `render/blocks.ts`, `runtime/cards.ts`, `runtime/tree.ts`, `runtime/print.ts`, `styles/base.css`, `styles/tokens.css`, `scripts/subset-fonts.py`, `scripts/build-css.mjs`, `scripts/design-review.mjs`, and the new or changed tests (`packages/core/test/**`, `e2e/*.spec.ts`, `e2e/support/pdf-text.ts`).
3. Ran `pnpm check`, `pnpm build`, `pnpm gallery` (then `git diff --stat demo/index.html`), `pnpm contrast`, and the full Playwright suite twice. Checked CI with `gh run list --branch main --limit 30`, `gh run list --workflow "Visual baselines"` and `gh run view` on the red and cancelled runs since the M2 gate.
4. Probes (all deleted): a Node script that compiles odd and hostile tables with the core and markdown-it (HTML in cells, `$&`/`$1`/`` $` ``/`$'`, empty header rows, single-column tables, aligned row headers, header-only tables, `<table>` in code, tables in lists and in pages, a 200-word header, an image-only header, two tables in one chunk); a Node script that reads each WOFF2 subset's `cmap` (the reader from `fonts.test.ts`); and a throwaway Playwright spec (`e2e/_audit_m3.spec.ts`, three engines) that served compiled probe documents on the gallery's origin under the gallery's strict CSP: forced light on a dark system and its card, focus rings inside forced themes, table alignment outside `.dl-document`, a hostile header label, accessible names and tree labels in every fixture, print with an open card from the forced-dark document, overflow at narrow print widths, PDFs of the whole gallery at A4 and A5, and Tab order through a card that holds a table.

Severity scale, as before: **Critical** (must fix before the gate closes), **Major** (fix before the next milestone builds on it), **Minor** (fix during M4), **Note** (record or watch). Every finding is **Open**: this audit changes no code.

## Verdict

**Pass with conditions.**

M3 is solid work. The table enhancer is small, escapes correctly and held against every hostile or odd table I tried: no style attribute reaches the output in any fixture, `$` patterns are inert, raw and code-block `<table>` text stays text, and a hostile header label is read as text in three engines. The forced theme, print and no-JS checks behave as specified. All M2 Minor findings are fixed with tests. `pnpm check`, both local Playwright runs and CI at HEAD are green, and the gallery reproduces byte for byte. I found no Critical or Major problem. The conditions are:

- fix three styling defects that the gallery hides but embedded or CLI output will show: alignment outside `.dl-document` (A3-01), the focus ring inside a forced theme (A3-02) and the prose measure inside a forced theme (A3-03);
- decide the `✗` glyph (A3-04) alongside the two design questions already put to the gate;
- give the M2 Notes a home in the WBS, as was done for the M1 notes (A3-05).

| Severity | Count |
|----------|------:|
| Critical | 0 |
| Major | 0 |
| Minor | 5 |
| Note | 5 |

## What was run

| Check | Result |
|-------|--------|
| `pnpm check` (with `COREPACK_ENABLE_DOWNLOAD_PROMPT=0`) | **Exit 0.** Typecheck, ESLint, lint-rule proofs (9 cases), colour lint (32 files clean, 8 self-tests), dead exports (self-test passes; none), Prettier, Vitest **27 files, 302 tests**, no type errors. Sizes: runtime JS **5.6 KB** of 30 KB gzipped, CSS **3.5 KB** of 12 KB, system-fonts CSS **3.4 KB** of 12 KB, fonts **99.2 KB** of 120 KB. Licences: 0 shipped packages. |
| `pnpm build && pnpm exec playwright test` (Windows; run twice) | Run 1: **295 passed, 0 failed, 44 skipped, 0 flaky.** Run 2: **295 passed, 0 failed, 44 skipped, 0 flaky.** The skips are the visual tests (Linux-only by design, D-064), Chromium-only PDF tests in Firefox and WebKit, and the engine-specific skips recorded at M2. |
| CI at HEAD (`47229375802`, `ca3b567`) | **Green**: check on Node 24 and 26 (302 tests), audit and licences, browser tests **334 passed, 5 skipped**, no flaky. |
| `pnpm gallery`, then `git diff --stat demo/index.html` | No diff: byte-identical to the committed gallery. |
| `pnpm contrast` | All pairings pass, light and dark. |
| `grep -c ' style=' demo/index.html` | **0** (every fixture, every table). `text-align` appears nowhere in the gallery HTML. |
| Font subsets reproducible from `scripts/subset-fonts.py` | **Not checked**: Python 3.15 is installed but fontTools is not, and I did not install it or download the sources. The `cmap` coverage was checked with the reader from `fonts.test.ts` instead (A3-04). |
| Table enhancer probe (Node, 15 inputs) | No style attribute, no live markup, `$` patterns literal. Edge cases in A3-07. |
| Browser probe (`e2e/_audit_m3.spec.ts`, 3 engines, deleted) | No CSP violation, console error or off-origin request in any probe. Forced light on a dark system: wrapper `rgb(251, 250, 247)`, card `rgb(255, 255, 255)`, axe on the card clean. Tree items' accessible names contain no word joiner, and every tree's `aria-label` equals its root label. Defects in A3-01 to A3-03 and A3-05. |

## Findings

| ID | Severity | Area | Finding | Evidence | Recommendation | Status |
|----|----------|------|---------|----------|----------------|--------|
| A3-01 | Minor | Tables (FR-40, D-079) | Column alignment works only inside the optional `.dl-document` wrapper. The enhancer removes the host's `style="text-align:…"` (right for the CSP), but the `dl-align-*` classes are styled only under `.dl-document`, and `base.css` says embedded output (no wrapper) is a supported use. So a table embedded in a host page (the 7.1.1 adapter's case) loses the author's alignment entirely: before 4.2.1, markdown-it's attribute at least aligned it on a page without a strict CSP. The same scoping drops all the cell styles (padding, rules, header shading) from `.dl-table` tables outside the wrapper. The gallery and cards always have the wrapper, so no test sees it. | `base.css:99-127` (`.dl-document :where(th, td).dl-align-right`); `base.css:1-6` (wrapper optional). Probe P3 (3 engines): a `--:` cell has `text-align: start` without the wrapper and `right` inside it. | Style `.dl-table` tables without the wrapper: at least `:where(.dl-table) :where(th, td).dl-align-*`, and the cell rules under `.dl-table` too. Add a browser test with compiled output outside `.dl-document`. | Open |
| A3-02 | Minor | Theming (FR-05, FR-90, NFR-05) | Inside a forced theme the focus ring keeps the page's colours, not the theme's. `--dl-focus-ring` is declared once on `:root` as `0 0 0 2px var(--dl-paper), 0 0 0 4px var(--dl-accent)`, so the colours are resolved at the root and inherited as fixed values. In a forced-dark document on a light system, the ring's accent band is `#1c5aa6` on `#13151a` (about 2.7:1). In a forced-light card on a dark system, it is `#84b4f2` on white (about 2.1:1). The inner paper band still contrasts, so an indicator stays visible, but it is not the designed ring. The same happens to readers who override `--dl-paper` or `--dl-accent` on an element other than `:root`, which `theming.md` invites ("or on any element that contains Dialect output"). | `tokens.css` `:166` (`--dl-focus-ring` in the second `:root` block). Probe P2 (3 engines): a focused item in `#g-forced-theme` on a light system has `box-shadow: rgb(251, 250, 247) 0 0 0 2px, rgb(28, 90, 166) 0 0 0 4px` while its text is `rgb(132, 180, 242)`. Probe P1: the Close button in a forced-light card on a dark system has `rgb(19, 21, 26) …, rgb(132, 180, 242) …`. | Declare `--dl-focus-ring` in each colour block (`:root, .dl-theme-light` and both dark blocks), or write the `box-shadow` with `var()` where it is used. Add a focus check to `theme-forced.spec.ts`, and correct the `theming.md` sentence or make it true. | Open |
| A3-03 | Minor | Theming, typography (FR-05, D-022) | The forced-theme wrapper switches off the prose measure. The 72ch rule is `.dl-document > :where(p, ul, ol, …)`, a child selector, and the wrapper makes prose a grandchild. So a document with `theme:` in its front matter has unbounded line length on a wide page. The gallery's column is narrower than 72ch, so neither the gallery nor its screenshots show it; the CLI page (7.2.1) will. | `base.css:36-38`; `compile.ts` (wrapper). Probe P1, P2 (3 engines): `max-width` of a paragraph is `none` inside `.dl-theme` and `635px` in an unforced fixture. | Add `.dl-document > .dl-theme > :where(…)` (or `.dl-theme > :where(…)`) to the measure rule. Add a test, for example in `theme-forced.spec.ts`. | Open |
| A3-04 | Minor | Fonts (FR-40, FR-87, D-077) | `✗` (U+2717) is in no font subset. FR-40's acceptance criterion names it, and the reference sample's table uses it. It is not in `subset-fonts.py`'s character list, and `design-system.md`'s "known gaps" do not mention it, so it is drawn from whatever system font has it and looks different on every OS. The coverage test checks only characters the renderer itself writes, not the symbols the design promises for tables. Separately, in the design-review screenshots Source Serif's `✓` reads like a radical sign (`√`), which matters in a computer-science text; the review README does not mention it. | `cmap` probe of the four WOFF2 files: U+2713 in both serif faces only, U+2717 in none. `scripts/subset-fonts.py` (`UNICODES` ends at `2713`); `design-system.md:40`, `:132`; `fonts.test.ts` (`SERIF_ONLY`); `docs/design/review/M3/tables-light.png`, `print-from-dark.png`, `card-dark.png`. | Add U+2717 to the subset if Source Serif 4 has it (not checked here), and to the coverage test; otherwise list it as a known gap. Put the `✓`/`✗` rendering to the user with the other two gate questions. | Open |
| A3-05 | Minor | Process (M2 Notes; A2-07 pattern again) | None of the nine M2 Notes (A2-09 to A2-17) is tracked outside the audit: no WBS row, risk or decision names them. A2-13 was addressed to 4.3.1's print test and is still there. With a card open, printing puts the page into its section while the dialog copy keeps its ids. A2-11 and A2-14 ask for work "before M4". At M2 the same pattern for the M1 notes was a finding (A2-07), and the fix was to note each item on its WBS package. | `grep -rn "A2-09\|A2-1[0-7]" docs --exclude-dir=audits` finds nothing. Probe P6 (3 engines): in print view with the forced-theme card open, `forced-theme_4-5-4-binary-number-system-title` exists twice. | Note each of A2-09 to A2-17 on its owning package, as was done for A1-15 to A1-21: A2-11 and A2-14 before 5.3.1 or 6.2.2, A2-13 on 6.3.1 (or fix it now by emptying the dialog body on `beforeprint`), A2-15 on 8.1.1, A2-16 on 5.4.3, A2-17 on 5.4.3. | Open |
| A3-06 | Note | Process (D-075) | The first push after the M2 gate (`86a4045`) went red twice. The visual baselines were stale (expected under D-075, since layout can only be checked on Linux). The Node 24 check also failed: the inline differential property test found a real emphasis bug with a random seed (`-1998502641`) that the local `pnpm check` had not hit. Both were fixed in `af1fc44`, as D-075 allows. Two follow-up commits were not CI fixes: `3043e25` (4.2.1, tables at natural width, after a visual review) and `921f7e9` (4.3.1, a theming-doc fix). So 4.2.1 has three commits and 4.3.1 two. The CI runs of `18f7807` and `d117dec` were cancelled by the next push, so those exact trees have no full CI result; the trees after them are green. | `gh run view 47214452728` (failed `browser tests`: `reference sample` and `deep tree` baselines; failed `check (Node 24)`: `inline.differential.test.ts`, "Property failed after 3854 tests"); runs `47226605419` and `47229092923` cancelled. | Accept, and record the follow-up-commit practice in D-075 (a design fix found in review is also a follow-up), or fold such fixes in before pushing. Consider printing the fast-check seed in CI logs (it already is) and keeping found seeds as regression cases, as `af1fc44` did. | Open |
| A3-07 | Note | Tables (D-079) | The "empty top-left cell" rule tests the cell's text, not its content. So a header cell holding only an image (`![alt](x.png)`) counts as empty: it becomes a `<td>`, and the first column becomes row headers. An all-empty header row gives an empty `<th scope="col">`. An empty first body cell becomes an empty `<th scope="row">`. The group's name joins every header's text with no limit: a 200-word header gives a name of over 1,000 characters. | Probe outputs: `imgHeader` → `<td><img …></td>` plus `<th scope="row">1</th>`; `emptyHeaderRow` → `<th scope="col"></th>`; `rowHeadAligned` → `<th scope="row" class="dl-align-right"></th>`; `longHeader` → `aria-label="Table: word word …"`. `tables.ts:29`, `:53-54`, `:60-65`. | Treat a cell as empty only when its HTML is blank. Keep an empty body cell as `<td>`. Cap the label (for example, the first three headers, then "…"). Add unit cases. | Open |
| A3-08 | Note | Tables, keyboard (FR-40) | Every table is a tab stop, whether or not it scrolls. In the reference card at 360 px the table fits (`scrollWidth` 312 = `clientWidth` 312), yet Tab goes Close → card body → table. That is harmless, but it is one extra stop per table, and long notes have many tables. The static output cannot know the width, so this is a trade-off. | Probe P8 (3 engines). `tables.ts:55`. | Either accept and record it in D-079, or have the runtime drop `tabindex` (and restore it) when a table does not overflow, for example with a `ResizeObserver`. | Open |
| A3-09 | Note | Tests (FR-05, NFR-15) | Only one direction of the forced theme is tested: dark on a light system. Forced light on a dark system has no browser test, no visual baseline and no design-review screenshot. My probe shows that it works (wrapper and card light, axe clean, 3 engines), apart from A3-02 and A3-03. | `e2e/theme-forced.spec.ts` (light system only); `e2e/visual/gallery.spec.ts:52`; `docs/design/review/M3/README.md`. Probe P1. | Add a `theme: light` case (a second fixture, or a served probe page like the audit's) to `theme-forced.spec.ts`. | Open |
| A3-10 | Note | Docs (DoD items 8 and 11) | Minor drift. The traceability NFR-02 row still gives M2-gate sizes (JS 5.5 KB, CSS 3.0 KB); today they are 5.6 KB and 3.5 KB. Its status line says "updated at the M1 gate". 4.3.2 has no CHANGELOG line (it adds only tests, so this may be intended). `design-system.md` §2 gives italic as 24.0 KB and the table "Total" as 99.2 KB, and these match the files. | `docs/traceability.md:3`, NFR-02 row; `CHANGELOG.md` `[Unreleased]`. | Refresh at the gate. | Open |

## Requirements

| Req | Status | Evidence (test that proves it) |
|-----|--------|-------------------------------|
| FR-05 | Met (dark direction tested) | `compile.test.ts` (wrapper only when forced); `theme-forced.spec.ts` (dark document and card on a light system, axe); visual `forced-theme`. Light direction verified by probe only (A3-09). Defects A3-02, A3-03. |
| FR-13 | Met | `inline-pages.spec.ts`; the CSS chevron (DR3-02) shows with and without JavaScript and is hidden in print. |
| FR-21 | Met (D-066, D-074) | `tree.spec.ts`; icon moved inside the label (D-081). Accessible names unchanged (probe P5: no U+2060 in names, exact-name query matches). |
| FR-40 | Met in the gallery; partly when embedded | `tables.test.ts`, `tables.spec.ts` (no style attributes, scopes, row headers, axe in both themes, 12 columns scroll at 320 px, keyboard scroll), visual `tables-320` and `tables-1280`. Alignment outside `.dl-document` fails (A3-01). The `✗` glyph is not in any subset (A3-04). |
| FR-87 (renderer part) | Met | `fonts.test.ts` (cmap coverage, licences), `fonts.spec.ts` (same-origin only; the system-fonts sheet requests none), `build-css.mjs` guard. Reproducibility not re-run (no fontTools). |
| FR-90 | Met | `token-override.spec.ts`; `styles.test.ts` keeps `theming.md` in step with `tokens.css`; colour lint. The focus-ring token does not follow overrides below `:root` (A3-02). |
| FR-91 | Met | `color-scheme.spec.ts`; `styles.test.ts` (system dark equals forced dark; dark is screen-only). |
| FR-92 (prose) | Met | `print.spec.ts` (3 engines; Chromium PDF holds the tree and the card page's text). My A4 and A5 PDFs of the whole gallery rendered; at print widths of 480 px and more nothing overflows. Diagrams: 6.3.1. |
| FR-93 (non-diagram) | Met | `no-js.spec.ts`: every fixture, 3 engines, every text node boxed once native `<details>` are opened. Diagrams' static SVG: 6.3.1. |
| NFR-02 | Met | 5.6 KB JS, 3.5 KB CSS (3.4 KB system fonts), 99.2 KB fonts. |
| NFR-05 (M3 scope) | Met, with A3-02 | axe on every fixture in both themes, on the tables, on the forced theme and its card. Screen reader checks remain for M5 (A2-09). |
| NFR-06 | Met | 0 style attributes in the gallery; the CSP guard is clean in every test and probe; the hostile table label stays text. |
| NFR-12 | Met | Visual baselines at 320, 768 and 1280 px. |
| NFR-15 (M3) | Met, pending the user | `docs/design/review/M3/`: light and dark screenshots of every component built, with notes, two fixes, and two questions for the gate (plus A3-04). |

**Security notes (checked and fine).**
- `enhanceTables` keeps only the host's markup, which is already escaped. The label is built from header text with tags stripped and `"` re-escaped. Entities stay escaped, so `<`, `>`, `&` and `"` reach the attribute as entities. Under the strict CSP, a header of `<img src=x onerror=…>` and `"q" & </div>` became the literal label text, with 0 `img` elements (probe P4, 3 engines).
- Every replacement that inserts captured cell content uses a function or `$n` group references only, so `$&`, `` $` `` and `$'` in cells stay literal (probe `dollar`).
- Only a bare `<table>` is touched, and raw HTML is escaped by default (D-016), so author markup cannot reach the regex as a tag. Tables nested via `--allow-html` (FR-07, later) are skipped by the `inner.includes('<table')` guard.
- The runtime's new document-level click handler runs only for `a[href^="#"]` links whose decoded id is a known card page. It ignores modified clicks and clicks whose default was already prevented. `plainPage` guards `decodeURIComponent`. The tree's own `decodeURIComponent` is still unguarded (A2-10).

## M2 findings (A2-01 to A2-17)

| ID | Status at M3 | Evidence |
|----|--------------|----------|
| A2-01 | **Verified fixed** | `cards.ts:446-453` (press and release both outside the box); `cards.spec.ts:100` "a text selection dragged out onto the backdrop keeps the card open", `:75` backdrop click still closes it; passes in 3 engines, both runs. |
| A2-02 | **Verified fixed** | `base.css` `.dl-disclosure` padding 2 px / margin −2 px (24 px), 12 px under `pointer: coarse` (44 px); `tree.spec.ts:185`, `card-mobile.spec.ts:116` (hasTouch tap on a corner toggles without opening the card); green. |
| A2-03 | **Verified fixed** | `holdCardPage` sets `data-dl-held` last; `base.css` hides only `dl-page[data-dl-held]`; `cards.spec.ts:141` fault injection (failing `importNode`) shows the page inline. |
| A2-04 | **Verified fixed** | Document-level handler and `plainPage` (`cards.ts:82-94`, `:177-181`, `:204-206`, `:504-514`); `cards.spec.ts:116`, `:135`. |
| A2-05 | **Verified fixed** (ratified) | D-074; `requirements.md` FR-21 and FR-32 amended; status line updated; `traceability.md:42` "met with the ratified deviation D-070". |
| A2-06 | **Rule decided**; recurred once | D-075. The first M3-period push (`86a4045`) still went red (A3-06), and was fixed by a follow-up under D-075. |
| A2-07 | **Verified fixed** | DL0306 (`title.ts`, `test/parse/tree.test.ts`); `#id` selector ban (`test/source-hygiene.test.ts`); A1-15, A1-19, A1-20, A1-21 noted on WBS 7.1.1, 8.3.2, 7.2.1, 6.3.1; R-19 in `risks.md`. |
| A2-08 | **Verified fixed** (with new drift, A3-10) | Traceability FR-90 names `token-override.spec.ts` (exists); NFR-12 lists 768 px (baseline `aqa-7517-768.png` exists). |
| A2-09 | Not fixed (Note; M5) | Swipe test still uses `page.mouse` (`card-mobile.spec.ts` swipe test); no screen-reader record. Untracked (A3-05). |
| A2-10 | Not fixed (Note) | `tree.ts:90` `decodeURIComponent` unguarded; `cards.ts:25` `matchMedia` at import. |
| A2-11 | Not fixed (Note; before M4) | `FOCUSABLE` unchanged (`cards.ts:26-27`). |
| A2-12 | Not fixed (Note) | No change to history state. |
| A2-13 | **Not fixed** (was aimed at 4.3.1) | Probe P6: duplicate `…-title` id in print view with a card open (3 engines). `print.spec.ts` does not check ids. |
| A2-14 | Not fixed (Note; before M4) | `build-runtime.mjs:15` still checks only `innerHTML =`, `insertAdjacentHTML` and `document.write`. |
| A2-15 | Not yet due (M4 smoke test) | — |
| A2-16 | Partly | No flaky test in any CI run since the M2 gate. The typeahead's 500 ms buffer is still wall-clock (`tree.ts:210`). |
| A2-17 | Not yet due (5.4.3) | `wbs.md:142` keeps the `layout=outline` option; no note about rewriting the outline fixtures. |

## Definition of Done by package

| Package | Tests | Docs (CHANGELOG, decisions, traceability) | Accessibility | Demo sample | Commits, CI |
|---------|-------|-------------------------------------------|---------------|-------------|-------------|
| M2 remediation | ✓ (one test per finding) | ✓ (D-074 to D-076, R-19, WBS notes) | ✓ | existing fixtures | 3 (first red, A3-06); green |
| 4.1.1 Fonts | ✓ cmap coverage, licences, same-origin requests | ✓ (D-077) | n/a | gallery (all fixtures) | 2 (code, baselines); green |
| 4.1.2 Theming | ✓ (dark direction only, A3-09) | ✓ (D-078, `theming.md` checked by test) | ✓ axe on the forced theme; A3-02 | `forced-theme` | 2 (code, baselines); green |
| 4.2.1 Tables | ✓ unit, browser, visual | ✓ (D-079) | ✓ axe both themes, keyboard scroll | `tables` | **3** (code, layout follow-up, baselines; A3-06); last run cancelled, next green |
| 4.3.1 Print | ✓ 3 engines + Chromium PDF | ✓ (D-080) | n/a | existing fixtures | **2** (code, doc follow-up); green at 4.3.2 |
| 4.3.2 No-JS | ✓ every fixture, 3 engines | traceability ✓; no CHANGELOG line (A3-10) | n/a | existing fixtures | 1; green |
| 4.4.1 Design review | ✓ `tree-responsive.spec.ts` (DR3-01) | ✓ (D-081, review README) | ✓ (names unchanged, probe P5) | `docs/design/review/M3/` | 2 (code, baselines); first run cancelled, HEAD green |

## Strengths worth keeping

- **A careful, small table pass.** It touches only what GFM engines write, keeps the host's escaping, and is safe against regex replacement patterns. The CSP guard in every browser test proves the result, together with the 0 style attributes in the gallery.
- **Print done properly.** Dark is screen-only, so paper is always light. Card content is put back for the printout and taken out again afterwards, and a small in-repo PDF text reader checks it without a dependency.
- **A strong no-JS test.** It checks every text node of every fixture for a box, in three engines, rather than a handful of strings.
- **Honest design review.** The screenshots are regenerated by a script, two real defects were found and fixed with regression tests, and the open questions are put to the user with a recommendation.
- **Fonts are reproducible by design** (pinned commit and SHA-256 checks, fixed timestamps) and smaller (99.2 KB), with a dependency-free coverage test.

## Remediation (2026-12-04, after the gate)

The user approved the gate, kept the slashed zero and the single card width, and narrowed the commit rule (D-082, D-083). Fixes, before M4 (D-084):

| ID | Fix | Test |
|----|-----|------|
| A3-01 | Table cell rules and alignment match `.dl-table` as well as `.dl-document`, on screen and in print. | `tables.spec.ts`: a table in a host page without the wrapper keeps right alignment, padding and header shading (fails before the fix). |
| A3-02 | `--dl-focus-ring` is declared with each colour scheme, so its colours resolve inside a forced theme. `theming.md` says when to set it for a local override. | `theme-forced.spec.ts`: the ring takes the dark theme's colours on a light system and the light theme's on a dark system, in the tree and on the card's Close button (fails before the fix). |
| A3-03 | The prose measure also applies to children of a forced theme's wrapper. | `theme-forced.spec.ts`: a paragraph's `max-width` is set in both forced themes (fails before the fix). |
| A3-04 | No face has `✗`, so it is a recorded known gap (`design-system.md`). Source Serif's `✓` is a real check mark, tall and narrow, not the radical. | `fonts.test.ts`: the table symbols the prose face has, and lacks, are pinned. |
| A3-05 | A2-13 fixed: while printing, an open card's content and its title's id are set aside. A2-10 fixed (fragments decode without throwing; the sheet media query is made on first use). A2-14 fixed (the bundle guard knows every HTML string sink). A2-09, A2-11, A2-15, A2-16 and A2-17 are noted on WBS 8.2.2, 6.2.2, 8.1.1 and 5.4.3. A2-12 is accepted (D-084). | `print.spec.ts`: no duplicate id while printing, and the card gets its content back; `runtime/hash.test.ts`; `runtime/bundle.test.ts` (five new sinks). |
| A3-06 | D-075 narrowed by D-083: a follow-up commit is only for a fix CI finds. | — |
| A3-07 | A cell is empty only when its HTML is blank; empty cells never become headers; an all-empty header row is a headerless table; the label names at most three headers of six words. | `render/tables.test.ts` (three new cases). |
| A3-08 | With the runtime, a table is a tab stop only while it overflows (`ResizeObserver`), in prose and in cards. A narrow table was added to the tables fixture. | `tables.spec.ts`: stop exactly when overflowing at 1280 and 320 px; the reference card's table is not a stop. |
| A3-09 | `demo/fixtures/forced-light.md`, its browser test, visual baseline `forced-light` and design-review screenshot. | `theme-forced.spec.ts`, `no-js.spec.ts` (picks up the fixture). |
| A3-10 | Traceability status line, NFR-02 sizes, FR-05 and FR-40 rows refreshed; CHANGELOG lines for 4.3.2 and the remediation. | — |
| — | Found while reviewing the remediation baselines: a table narrower than its column showed the right edge's scroll shade, because its group was as wide as the column. The group is now `width: fit-content` (capped at 100%). | `tables.spec.ts`: a table that fits has a group no wider than itself (fails before the fix). |
